import pandas as pd
from deep_translator import GoogleTranslator
from thefuzz import fuzz
from thefuzz import process
import time
import os

def build_matcher():
    print("Veri setleri yükleniyor (Bu işlem birkaç saniye sürebilir)...")
    tr_books = pd.read_csv('data/books.csv')
    en_books = pd.read_csv('data/old_books.csv')
    
    # Yazar sütunlarını temizle
    tr_books['Yazar'] = tr_books['Yazar'].fillna('').astype(str).str.strip().str.lower()
    en_books['authors'] = en_books['authors'].fillna('').astype(str).str.strip().str.lower()
    
    # Eşleşen yazarları bul
    tr_authors = set(tr_books['Yazar'].unique())
    en_authors = set()
    for author_str in en_books['authors']:
        names = [n.strip() for n in author_str.split(',')]
        for name in names: en_authors.add(name)
            
    common_authors = tr_authors.intersection(en_authors)
    
    # Sadece ortak yazarların kitaplarını filtrele (Performans için havuzu daraltıyoruz)
    tr_subset = tr_books[tr_books['Yazar'].isin(common_authors)].copy()
    
    def get_first_author(author_str):
        return [n.strip() for n in author_str.split(',')][0]
    
    en_books['first_author'] = en_books['authors'].apply(get_first_author)
    en_subset = en_books[en_books['first_author'].isin(common_authors)].copy()
    
    translator = GoogleTranslator(source='tr', target='en')
    matched_data = []
    
    print(f"Toplam kesişim TR kitap havuzu: {len(tr_subset)}")
    print("BİLGİ: Tüm kitaplar için 'Machine Translation + Fuzzy Matching' algoritması başlıyor...")
    print("NOT: Bu işlem yaklaşık 30-40 dakika sürebilir (API engeli yememek adına yavaş çalışır).\n")
    print("-" * 70)
    
    # Tüm liste üzerinden dönüyoruz
    for idx, tr_row in tr_subset.iterrows():
        tr_title = str(tr_row['Kitap Adı'])
        author = str(tr_row['Yazar'])
        tr_isbn = str(tr_row['ISBN'])
        
        # 1. Aynı yazarın ingilizce kitaplarını listele
        author_en_books = en_subset[en_subset['first_author'] == author]
        
        if author_en_books.empty:
            continue
            
        en_titles = author_en_books['title'].tolist()
        
        # 2. Türkçe Başlığı -> İngilizceye Çevir
        try:
            translated_title = translator.translate(tr_title)
        except Exception as e:
            translated_title = tr_title # API hatası olursa kendisini kullan
            
        # 3. Yüzdesel Metin Benzerliği (Fuzzy Matching)
        best_match = process.extractOne(translated_title, en_titles, scorer=fuzz.token_sort_ratio)
        
        if best_match:
            match_title, match_score = best_match[0], best_match[1]
            if match_score >= 65: # %65 ve üzeri benzerlik (toleranslı)
                en_matched_row = author_en_books[author_en_books['title'] == match_title].iloc[0]
                matched_data.append({
                    'tr_isbn': tr_isbn,
                    'tr_title': tr_title,
                    'tr_author': author,
                    'translated_title': translated_title,
                    'en_book_id': en_matched_row['book_id'],
                    'en_title': match_title,
                    'fuzzy_score': match_score
                })
                print(f"[BAŞARILI] %{match_score} Uyuma: {tr_title} -> {translated_title} === {match_title}")
            else:
                print(f"[ZAYIF]    %{match_score} Uyum : {tr_title} -> {translated_title} (En yakın: {match_title})")
                
        time.sleep(0.2) # API Block yememek için mini gecikme
        
    df_matches = pd.DataFrame(matched_data)
    df_matches.to_csv('data/sample_matched_books.csv', index=False)
    print("-" * 70)
    print(f"\\nİşlem tamamlandı! 50 denemede {len(df_matches)} kitap mükemmel eşleşti ve arka planda data/sample_matched_books.csv dosyasına kaydedildi.")

if __name__ == '__main__':
    build_matcher()
