from flask import Flask, jsonify, request
import pandas as pd
import numpy as np
import os
import sqlite3
import hashlib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from flask_cors import CORS

app = Flask(__name__)
CORS(app) # React Native'den gelen isteklere izin ver

# --- DOSYA YOLLARI ---
DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'data')
BOOKS_FILE = os.path.join(DATA_DIR, 'books.csv')       
SENTIMENT_TR_FILE = os.path.join(DATA_DIR, 'books_with_sentiment.csv')
RATINGS_FILE = os.path.join(DATA_DIR, 'ratings.csv')
OLD_BOOKS_FILE = os.path.join(DATA_DIR, 'old_books.csv')
MAPPED_BOOKS_FILE = os.path.join(DATA_DIR, 'sample_matched_books.csv')
SENTIMENT_FILE = os.path.join(DATA_DIR, 'yedek_ingilizce', 'sentiment_scores.csv')
USERS_DB_FILE = os.path.join(DATA_DIR, 'users.db')

# --- VERİTABANI BAŞLATMA ---
def init_db():
    conn = sqlite3.connect(USERS_DB_FILE)
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, password TEXT)''')
    c.execute('''CREATE TABLE IF NOT EXISTS lists (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, list_type TEXT, book_title TEXT, authors TEXT, cover_url TEXT, isbn13 TEXT)''')
    c.execute('''CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, book_title TEXT, comment TEXT, rating REAL)''')
    c.execute('''CREATE TABLE IF NOT EXISTS pending_books (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, title TEXT, author TEXT, description TEXT, status TEXT DEFAULT 'bekliyor')''')
    conn.commit()
    conn.close()

init_db()

def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()

# --- GLOBAL DEĞİŞKENLER ---
df_books = None
tfidf_matrix = None
tfidf_vectorizer = None

map_dict = {}         # tr_title_clean -> en_book_id
en_rating_dict = {}   # en_book_id -> average_rating
en_cover_dict = {}    # en_book_id -> image_url
sentiment_dict = {}   # en_book_id -> normalized_sentiment [0, 1]
cf_similarity_df = pd.DataFrame()

def load_models():
    global df_books, tfidf_matrix, tfidf_vectorizer
    global map_dict, en_rating_dict, sentiment_dict, cf_similarity_df

    print("Final Hibrit Modu Yukleniyor (Bu islem 3-5 saniye surebilir)...")
    try:
        # 1. Türkçe NLP Verisini Oku (TAMAMI: 6500+ Kitap)
        df_books = pd.read_csv(BOOKS_FILE, encoding='utf-8', low_memory=False)
        df_books = df_books.rename(columns={
            'Kitap Adı': 'title', 'Yazar': 'authors', 
            'Kitap Açıklaması': 'content', 'Puan': 'average_rating', 
            'ISBN': 'isbn13'
        })
        
        # Eğer eskiden yapılan 200 kitaplık küçük NLP denemesi varsa onun verilerini dev listeye lehimle
        if 'sentiment' not in df_books.columns:
            if os.path.exists(SENTIMENT_TR_FILE):
                df_ts = pd.read_csv(SENTIMENT_TR_FILE)
                ts_dict = df_ts.set_index('Kitap Adı')['sentiment'].to_dict()
                df_books['sentiment'] = df_books['title'].map(ts_dict)
            else:
                df_books['sentiment'] = 'Bekliyor'

        # Türkçe karakter normalizasyonu (arama kolaylığı için)
        def normalize_tr(text):
            if not isinstance(text, str): return ""
            text = text.lower()
            return text.replace('ü', 'u').replace('ö', 'o').replace('ç', 'c').replace('ş', 's').replace('ğ', 'g').replace('ı', 'i').replace('i̇', 'i')

        df_books['content'] = df_books['content'].fillna('')
        df_books['title_clean'] = df_books['title'].fillna('').str.lower()
        df_books['title_search'] = df_books['title'].apply(normalize_tr)
        
        # ISBN resim hatası düzeltmesi (.0 ve null onarımı)
        df_books['isbn13'] = df_books['isbn13'].fillna(0).astype('Int64').astype(str).replace('0', '')
        df_books['average_rating'] = pd.to_numeric(df_books['average_rating'], errors='coerce').fillna(4.0)
        if 'Yorum Sayısı' in df_books.columns:
            df_books['Yorum Sayısı'] = pd.to_numeric(df_books['Yorum Sayısı'], errors='coerce').fillna(0)
        else:
            df_books['Yorum Sayısı'] = 0
        
        df_books['sentiment'] = df_books['sentiment'].fillna('NLP Analizi Sırasında').replace({
            'LABEL_1': 'Pozitif (TR Yorumları)', 
            'LABEL_0': 'Negatif (TR Yorumları)'
        })

        tr_stopwords = [
            "acaba", "ama", "aslında", "az", "bazı", "belki", "biri", "birkaç", "birşey", "biz", "bu", 
            "çok", "çünkü", "da", "daha", "de", "defa", "diye", "eğer", "en", "gibi", "hem", "hep", 
            "hepsi", "her", "hiç", "için", "ile", "ise", "kez", "ki", "kim", "mı", "mu", "mü", "nasıl", 
            "ne", "neden", "nerde", "nerede", "nereye", "niçin", "niye", "o", "sanki", "şey", "siz", 
            "şu", "tüm", "ve", "veya", "ya", "yani", "bir", "kadar", "olan", "olarak", "sonra", "önce",
            "kendi", "böyle", "üzere", "göre", 
            "roman", "kitap", "hikaye", "yazar", "eser", "sayfa", "edebiyat", "hayat", "zaman", 
            "dünya", "insan", "kadın", "adam", "kız", "erkek", "büyük", "yeni", "ilk", "kendi", 
            "birlikte", "iki", "tarih", "yaşam", "yıl", "gün", "tek", "aynı", "başka", "gerçek"
        ]

        # Yazar ve İçeriği Birleştirerek Daha Güçlü TF-IDF Matrisi Oluşturma
        df_books['combined_features'] = (df_books['authors'].fillna('') + " " + df_books['content'].fillna('')).apply(normalize_tr)

        # 2. İçerik Skoru (TF-IDF) - Stopwords genişletildi ve Sublinear TF eklendi
        tfidf_vectorizer = TfidfVectorizer(stop_words=tr_stopwords, dtype=np.float32, max_df=0.70, sublinear_tf=True)
        tfidf_matrix = tfidf_vectorizer.fit_transform(df_books['combined_features'])

        # 3. Haritalama (Mapping) ve İngilizce Verileri Çekme
        if os.path.exists(MAPPED_BOOKS_FILE):
            df_map = pd.read_csv(MAPPED_BOOKS_FILE, encoding='utf-8')
            # 1. Karakter bozulmalarını aşmak için ISBN üzerinden kesin İngilizce ID eşleştirmesi
            df_map['tr_isbn_clean'] = df_map['tr_isbn'].fillna(0).astype('Int64').astype(str).replace('0', '')
            isbn_to_en = df_map.set_index('tr_isbn_clean')['en_book_id'].to_dict()
            
            # 2. Ana veri setinde bu ISBN'lerin karşılık geldiği İngilizce ID'leri geçici olarak tut
            df_books['temp_en_id'] = df_books['isbn13'].map(isbn_to_en)
            
            # 3. Son olarak, haritayı temizlenmiş orijinal Türkçe İSİMLER üzerinden kur
            # Böylece "1984"ün 15 farklı ISBN'li baskısı da aynı İngilizce ID'ye sahip olur!
            df_mapped = df_books.dropna(subset=['temp_en_id']).copy()
            df_mapped['temp_en_id'] = df_mapped['temp_en_id'].astype(int)
            map_dict = df_mapped.set_index('title_clean')['temp_en_id'].to_dict()
        
        if os.path.exists(OLD_BOOKS_FILE):
            df_old_books = pd.read_csv(OLD_BOOKS_FILE)
            en_rating_dict = df_old_books.set_index('book_id')['average_rating'].to_dict()
            if 'image_url' in df_old_books.columns:
                en_cover_dict = df_old_books.set_index('book_id')['image_url'].to_dict()

        if os.path.exists(SENTIMENT_FILE):
            df_sentiment = pd.read_csv(SENTIMENT_FILE)
            # Sentiment skorlarını [-1, 1]'den [0, 1]'e normalize et (Yüzdelik uyum için)
            df_sentiment['norm_sentiment'] = (df_sentiment['average_sentiment'] + 1) / 2
            sentiment_dict = df_sentiment.set_index('book_id')['norm_sentiment'].to_dict()

        # 4. İşbirlikçi Filtreleme (Collaborative Filtering - CF) Matrisi
        if os.path.exists(RATINGS_FILE) and map_dict:
            mapped_en_ids = list(set(map_dict.values()))
            print(f"Eslesen {len(mapped_en_ids)} elit kitap icin Kullanici CF matrisi ozetleniyor...")
            df_ratings = pd.read_csv(RATINGS_FILE)
            df_ratings_filtered = df_ratings[df_ratings['book_id'].isin(mapped_en_ids)]
            df_ratings_filtered = df_ratings_filtered.drop_duplicates(subset=['user_id', 'book_id'], keep='last')
            
            user_book_matrix = df_ratings_filtered.pivot(index='user_id', columns='book_id', values='rating').fillna(0)
            book_sim_array = cosine_similarity(user_book_matrix.T)
            cf_similarity_df = pd.DataFrame(book_sim_array, index=user_book_matrix.columns, columns=user_book_matrix.columns)

        print(f"{len(df_books)} Turkce Kitap ve {len(map_dict)} Ingilizce Baglanti Yuklendi! Sistem Hazir.")

    except Exception as e:
        print(f"Yukleme Hatasi: {e}")

load_models()

# --- KULLANICI KİMLİĞİ (AUTH) ENDPOINTLERİ ---

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    if not username or not password:
        return jsonify({"error": "Kullanıcı adı ve şifre zorunludur."}), 400
        
    conn = sqlite3.connect(USERS_DB_FILE)
    c = conn.cursor()
    try:
        c.execute("INSERT INTO users (username, password) VALUES (?, ?)", (username, hash_password(password)))
        conn.commit()
        user_id = c.lastrowid
        conn.close()
        return jsonify({"user_id": user_id, "username": username})
    except sqlite3.IntegrityError:
        conn.close()
        return jsonify({"error": "Bu kullanıcı adı zaten kullanılıyor."}), 400

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    if not username or not password:
        return jsonify({"error": "Kullanıcı adı ve şifre zorunludur."}), 400
        
    conn = sqlite3.connect(USERS_DB_FILE)
    c = conn.cursor()
    c.execute("SELECT id, username FROM users WHERE username=? AND password=?", (username, hash_password(password)))
    user = c.fetchone()
    conn.close()
    
    if user:
        return jsonify({"user_id": user[0], "username": user[1]})
    else:
        return jsonify({"error": "Hatalı kullanıcı adı veya şifre."}), 401

# --- LİSTE VE YORUM ENDPOINTLERİ ---

@app.route('/api/lists/add', methods=['POST'])
def add_to_list():
    data = request.json
    user_id = data.get('user_id')
    list_type = data.get('list_type')
    book_title = data.get('book_title')
    authors = data.get('authors', '')
    cover_url = data.get('cover_url', '')
    isbn13 = data.get('isbn13', '')
    
    if not user_id or not book_title or not list_type:
        return jsonify({"error": "Eksik bilgi"}), 400
        
    conn = sqlite3.connect(USERS_DB_FILE)
    c = conn.cursor()
    # Aynı kitap o listede var mı kontrol et
    c.execute("SELECT id FROM lists WHERE user_id=? AND list_type=? AND book_title=?", (user_id, list_type, book_title))
    if c.fetchone():
        conn.close()
        return jsonify({"message": "Bu kitap zaten listenizde var!"})
        
    c.execute("INSERT INTO lists (user_id, list_type, book_title, authors, cover_url, isbn13) VALUES (?, ?, ?, ?, ?, ?)",
              (user_id, list_type, book_title, authors, cover_url, isbn13))
    conn.commit()
    conn.close()
    return jsonify({"message": "Kitap başarıyla eklendi!"})

@app.route('/api/lists/remove', methods=['POST'])
def remove_from_list():
    data = request.json
    user_id = data.get('user_id')
    list_type = data.get('list_type')
    book_title = data.get('book_title')
    
    conn = sqlite3.connect(USERS_DB_FILE)
    c = conn.cursor()
    c.execute("DELETE FROM lists WHERE user_id=? AND list_type=? AND book_title=?", (user_id, list_type, book_title))
    conn.commit()
    conn.close()
    return jsonify({"message": "Kitap listeden çıkarıldı."})

@app.route('/api/lists/<int:user_id>', methods=['GET'])
def get_lists(user_id):
    conn = sqlite3.connect(USERS_DB_FILE)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    
    c.execute("SELECT * FROM lists WHERE user_id=? AND list_type='to_read'", (user_id,))
    to_read = [dict(row) for row in c.fetchall()]
    
    c.execute("SELECT * FROM lists WHERE user_id=? AND list_type='favorites'", (user_id,))
    favorites = [dict(row) for row in c.fetchall()]
    
    conn.close()
    return jsonify({"to_read": to_read, "favorites": favorites})

@app.route('/api/comments/add', methods=['POST'])
def add_comment():
    data = request.json
    user_id = data.get('user_id')
    book_title = data.get('book_title')
    comment = data.get('comment')
    rating = data.get('rating', 5)
    
    if not user_id or not book_title or not comment:
        return jsonify({"error": "Eksik bilgi"}), 400
        
    conn = sqlite3.connect(USERS_DB_FILE)
    c = conn.cursor()
    c.execute("INSERT INTO comments (user_id, book_title, comment, rating) VALUES (?, ?, ?, ?)",
              (user_id, book_title, comment, rating))
    conn.commit()
    conn.close()
    return jsonify({"message": "Yorum eklendi!"})

@app.route('/api/comments/<string:book_title>', methods=['GET'])
def get_comments(book_title):
    conn = sqlite3.connect(USERS_DB_FILE)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    
    # Yorumları kullanıcı adlarıyla birlikte çek
    query = '''
        SELECT c.comment, c.rating, u.username 
        FROM comments c 
        JOIN users u ON c.user_id = u.id 
        WHERE c.book_title = ?
        ORDER BY c.id DESC
    '''
    c.execute(query, (book_title,))
    comments = [dict(row) for row in c.fetchall()]
    conn.close()
    return jsonify({"comments": comments})

@app.route('/api/books/propose', methods=['POST'])
def propose_book():
    data = request.json
    user_id = data.get('user_id')
    title = data.get('title')
    author = data.get('author')
    description = data.get('description', '')
    
    if not user_id or not title or not author:
        return jsonify({"error": "Eksik bilgi: Kullanıcı ID, Kitap Adı ve Yazar zorunludur."}), 400
        
    conn = sqlite3.connect(USERS_DB_FILE)
    c = conn.cursor()
    c.execute("INSERT INTO pending_books (user_id, title, author, description, status) VALUES (?, ?, ?, ?, 'bekliyor')",
              (user_id, title, author, description))
    conn.commit()
    conn.close()
    return jsonify({"message": "Kitap öneriniz editör onayına gönderilmiştir. Teşekkürler!"})

# --- ÖNERİ SİSTEMİ ENDPOINTİ ---

@app.route('/api/recommend/popular')
def recommend_popular():
    try:
        # Puanı 5.0 olup sadece 1 kişinin oyladığı kitapları engellemek için
        # Yorum sayısı en az 10 olan kitaplar arasından puanı en yüksek olanları filtrele
        filtered_books = df_books[df_books['Yorum Sayısı'] >= 10]
        
        # Eğer veri setinde yorum sayısı 10'dan büyük yeterli kitap yoksa, 
        # mecburen yorum sayısı en yüksek olan 5.0'ları üste al (Bayesian yaklaşımı)
        if len(filtered_books) < 10:
            popular_df = df_books.sort_values(by=['average_rating', 'Yorum Sayısı'], ascending=[False, False]).head(15)
        else:
            popular_df = filtered_books.sort_values(by='average_rating', ascending=False).head(15)
            
        res_list = []
        for _, row in popular_df.iterrows():
            t_clean = row['title_clean']
            en_i_id = map_dict.get(t_clean)
            en_cover = en_cover_dict.get(en_i_id, '') if en_i_id else ''
            
            # Sadece kapak fotoğrafı olanları önceliklendirebiliriz, ama şimdilik hepsini alalım
            if len(res_list) >= 10: break
            
            res_list.append({
                "title": row['title'],
                "authors": row['authors'],
                "average_rating": float(row['average_rating']),
                "sentiment": row['sentiment'],
                "isbn13": str(row['isbn13']),
                "engine": "Popüler Kitap 🔥",
                "content": str(row.get('content', '')),
                "cover_url": en_cover,
                "publisher": str(row.get('Yayınevi', 'Bilinmiyor')),
                "pages": str(row.get('Sayfa Sayısı', 'Bilinmiyor')).replace('.0', '')
            })
            
        return jsonify({
            "popular_books": res_list
        })
    except Exception as e:
        return jsonify({"error": str(e)})

@app.route('/api/recommend/content/<string:book_title>')
def recommend_content(book_title):
    try:
        def normalize_tr(text):
            if not isinstance(text, str): return ""
            text = text.lower()
            return text.replace('ü', 'u').replace('ö', 'o').replace('ç', 'c').replace('ş', 's').replace('ğ', 'g').replace('ı', 'i').replace('i̇', 'i')

        normalized_query = normalize_tr(book_title).strip()
        search_words = [word for word in normalized_query.split() if word]
        
        # Tüm kitaplar için başlangıçta True olan bir maske
        mask = pd.Series([True] * len(df_books), index=df_books.index)
        
        # Aranan her bir kelimenin, kitabın adında VEYA yazarında geçip geçmediğini kontrol et
        author_norm = df_books['authors'].fillna('').apply(normalize_tr)
        for word in search_words:
            word_mask = df_books['title_search'].str.contains(word, na=False) | author_norm.str.contains(word, na=False)
            mask = mask & word_mask
            
        idx_list = df_books.index[mask].tolist()
        
        if not idx_list: 
            return jsonify({"message": f"'{book_title}' içeren bir kitap bulunamadı.", "recommendations": []})
        
        # Kullanıcı arama yaptığında (örn: 1984), eğer birden fazla 1984 varsa
        # HİBRİT listesinde (Haritada) olanı öncelikli olarak seç


        idx = idx_list[0]
        for i in idx_list:
            if map_dict.get(df_books.iloc[i]['title_clean']):
                idx = i
                break
                
        searched_author = df_books.iloc[idx]['authors']
                
        query_tfidf = tfidf_matrix[idx]
        content_scores = cosine_similarity(query_tfidf, tfidf_matrix).flatten()
        
        query_tr_title = df_books.iloc[idx]['title_clean']
        en_req_id = map_dict.get(query_tr_title)

        content_results = []
        collaborative_results = []
        
        for i in range(len(df_books)):
            c_score = content_scores[i]
            t_title = df_books.iloc[i]['title_clean']
            en_i_id = map_dict.get(t_title)

            sent_score = sentiment_dict.get(en_i_id, 0.5) if en_i_id else 0.0
            
            # İçerik Skoru (Çarpımsal Formül: Benzerlik * (1 + Duygu Skoru))
            # Hubness problemini çözmek için sadece içerik benzerliği olanlara duygu bonusu verilir.
            cb_score = c_score * (1 + (sent_score * 0.30)) if c_score > 0 else 0
            content_results.append((i, cb_score, c_score))
            
            # Kullanıcı Zevki Skoru (İşbirlikçi Filtreleme için benzer çarpımsal ağırlık)
            if en_req_id and en_i_id and en_req_id in cf_similarity_df.columns and en_i_id in cf_similarity_df.columns:
                cf_sim = cf_similarity_df.at[en_req_id, en_i_id]
                cf_final = cf_sim * (1 + (sent_score * 0.30)) if cf_sim > 0 else 0
                collaborative_results.append((i, cf_final, cf_sim))
            
        content_results = sorted(content_results, key=lambda x: x[1], reverse=True)
        collaborative_results = sorted(collaborative_results, key=lambda x: x[1], reverse=True)
        
        def is_duplicate(new_title, new_author, seen_list):
            nt = str(new_title).replace('(ciltsiz)', '').replace('(ciltli)', '').strip()
            for st, sa in seen_list:
                if str(new_author) == str(sa) and (nt in str(st) or str(st) in nt):
                    return True
            return False

        def build_list(results, engine_name):
            res_list = []
            seen_books = []
            count = 0
            for i, score, raw_score in results:
                if count >= 5:
                    break
                    
                # Aranan kitabın kendisini önermemek için atla
                if i == idx:
                    continue
                    
                row = df_books.iloc[i]
                t_clean = row['title_clean']
                author = row['authors']
                
                if is_duplicate(t_clean, author, seen_books):
                    continue
                    
                if count > 0 and str(author) == str(searched_author):
                    continue
                    
                seen_books.append((t_clean, author))
                count += 1
                
                en_i_id = map_dict.get(t_clean)
                try:
                    avg_rating = float(en_rating_dict.get(en_i_id, row['average_rating'])) if en_i_id else float(row['average_rating'])
                except:
                    avg_rating = 4.0
                
                if en_i_id and en_i_id in sentiment_dict:
                    vader_val = sentiment_dict[en_i_id]
                    sent_text = "Pozitif (Global Okur Yorumları)" if vader_val >= 0.5 else "Negatif / Eleştiri (Global Okur Yorumları)"
                else:
                    sent_text = row['sentiment']
                    
                en_cover = en_cover_dict.get(en_i_id, '') if en_i_id else ''

                res_list.append({
                    "title": row['title'],
                    "authors": row['authors'],
                    "average_rating": float(avg_rating),
                    "sentiment": sent_text,
                    "isbn13": str(row['isbn13']),
                    "engine": engine_name,
                    "hybrid_score_print": float(round(score, 3)),
                    "raw_math_score": float(round(raw_score, 3)), # Sentimentsiz salt matematiksel bağ
                    "content": str(row.get('content', '')),
                    "cover_url": en_cover,
                    "publisher": str(row.get('Yayınevi', 'Bilinmiyor')),
                    "pages": str(row.get('Sayfa Sayısı', 'Bilinmiyor')).replace('.0', '')
                })
            return res_list

        content_final_list = build_list(content_results, "Content-Based NLP")
        collaborative_final_list = build_list(collaborative_results, "Collaborative Filtering")

        # Hedef kitabı ayrı bir obje olarak hazırla
        target_row = df_books.iloc[idx]
        t_en_id = map_dict.get(target_row['title_clean'])
        t_cover = en_cover_dict.get(t_en_id, '') if t_en_id else ''
        try:
            t_rating = float(en_rating_dict.get(t_en_id, target_row['average_rating'])) if t_en_id else float(target_row['average_rating'])
        except:
            t_rating = 4.0
            
        searched_book_status = {
            "found": True,
            "book": {
                "title": target_row['title'],
                "authors": target_row['authors'],
                "average_rating": t_rating,
                "sentiment": "Sorgulanan Kitap",
                "isbn13": str(target_row['isbn13']),
                "engine": "Aranan Kitap (Bulundu) ✅",
                "hybrid_score_print": 100.0,
                "raw_math_score": 100.0,
                "content": str(target_row.get('content', '')),
                "cover_url": t_cover,
                "publisher": str(target_row.get('Yayınevi', 'Bilinmiyor')),
                "pages": str(target_row.get('Sayfa Sayısı', 'Bilinmiyor')).replace('.0', '')
            }
        }

        return jsonify({
            "searching_for": df_books.iloc[idx]['title'],
            "is_query_mapped": bool(en_req_id),
            "searched_book_status": searched_book_status,
            "content_based": content_final_list,
            "collaborative_based": collaborative_final_list
        })
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)})



if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)