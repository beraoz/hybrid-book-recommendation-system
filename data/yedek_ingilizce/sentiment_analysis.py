import pandas as pd
import csv
import re
import sys
import nltk

# NLTK ve VADER Kütüphanelerini Kurulum ve İçe Aktarma
try:
    from nltk.sentiment.vader import SentimentIntensityAnalyzer
    # VADER sözlüğünü indirir (Sadece ilk çalışmada indirir, sonra atlar)
    nltk.download('vader_lexicon', quiet=True) 
    analyzer = SentimentIntensityAnalyzer()
    
except ImportError:
    print("❌ HATA: NLTK kütüphanesi kurulu değil. Lütfen terminalde 'pip install nltk' komutunu çalıştırın.")
    sys.exit(1)

# Dosya Yolları
file_path_reviews = "data/Book Reviews.csv"
file_path_books = "data/books.csv"

# =========================================================
# 1. VERİ YÜKLEME VE TEMİZLİK
# =========================================================

try:
    # 1.1 NLP Yorum Verisini Yükleme (Önceki hataları çözen parametrelerle)
    df_nlp_reviews = pd.read_csv(
        file_path_reviews,
        sep=',',  # Virgül ayırıcısı (çalışan ayırıcınız)
        engine='python', 
        on_bad_lines='skip'  # Hatalı satırları atla
    )

    # 1.2 Sütun Temizliği (Boşluk ve Karakter Kaldırma)
    df_nlp_reviews.columns = df_nlp_reviews.columns.str.strip()
    df_nlp_reviews.dropna(inplace=True)

    # Metin temizliği ve standartlaştırma
    if "Review" in df_nlp_reviews.columns:
        df_nlp_reviews["Review"] = (
            df_nlp_reviews["Review"]
            .astype(str)
            .str.replace(r'\s*\|\s*', ' ', regex=True) 
            .str.replace(r'\\n', ' ', regex=True)
            .str.replace(r'\n', ' ', regex=True) 
            .str.replace(r'^[/|]+', '', regex=True) 
            .str.replace(r'\s+', ' ', regex=True) 
            .str.strip()
        )
    
    # 1.3 Gerekli Sütunları Standartlaştırma
    df_nlp_reviews.rename(columns={'Book': 'book_title', 'Review': 'review_text'}, inplace=True)
    df_nlp_reviews['title_cleaned'] = df_nlp_reviews['book_title'].astype(str).str.strip().str.lower()
    
    print("✅ NLP Veri Seti Başarıyla Yüklendi ve Temizlendi.")
    
    # =========================================================
    # 2. TEMEL KİTAP VERİSİYLE EŞLEŞTİRME (MERGE)
    # =========================================================

    # 2.1 Temel Kitap Veri Setini Yükleme
    try:
        df_books = pd.read_csv(file_path_books) 
        df_books = df_books[['book_id', 'title']]
        df_books['title_cleaned'] = df_books['title'].astype(str).str.strip().str.lower()
        print("✅ Temel Kitap Verisi Yüklendi.")

    except FileNotFoundError:
        print(f"❌ HATA: {file_path_books} bulunamadı. Lütfen yolunu kontrol edin.")
        sys.exit(1) 

    # 2.2 Veri Setlerini Birleştirme (Merging)
    df_merged_nlp = df_nlp_reviews.merge(
        df_books[['book_id', 'title_cleaned']],
        left_on='title_cleaned',  # NLP setindeki temizlenmiş başlık
        right_on='title_cleaned', # Temel setindeki temizlenmiş başlık
        how='inner'               # Yalnızca eşleşenleri alıyoruz
    )

    print(f"\n✅ NLP Yorumları ve Temel Kitap Verisi Eşleştirildi. Toplam Eşleşen Yorum: {len(df_merged_nlp)}")
    
    # =========================================================
    # 3. DUYGU ANALİZİ (VADER) VE SONUÇ ÇIKARIMI
    # =========================================================
    
    # 3.1 Duygu Skoru Hesaplama Fonksiyonu
    def get_compound_score(text):
        text = str(text) 
        vs = analyzer.polarity_scores(text)
        return vs['compound']

    # 3.2 Duygu Skorlarını Uygulama
    df_merged_nlp['sentiment_score'] = df_merged_nlp['review_text'].apply(get_compound_score)

    print("✅ Tüm Yorumlar İçin Duygu Skorları Hesaplandı.")

    # 3.3 Kitap Bazında Nihai Skoru Hesaplama
    book_sentiment_summary = df_merged_nlp.groupby('book_id').agg(
        average_sentiment=('sentiment_score', 'mean'),
        review_count=('sentiment_score', 'count')
    ).reset_index()

    # 3.4 Sonuçları En Pozitif Olandan En Negatif Olana Doğru Sırala
    book_sentiment_summary = book_sentiment_summary.sort_values(
        by='average_sentiment', ascending=False
    )

    print("\n\n🌟 KİTAP BAZINDA DUYGU ANALİZİ SONUÇLARI (NLP PROJESİ ÇIKTISI) 🌟")
    print("-------------------------------------------------------------------")
    print(book_sentiment_summary.head(10).merge(df_books[['book_id', 'title']], on='book_id').drop(columns=['book_id']))
    
    print("\nProje Başarılı! Duygu Analizi tamamlandı.")
    
    # =========================================================
    # 🌟 MODEL ÇIKTISINI API İÇİN KAYDETME KODU 🌟
    # =========================================================
    
    # Sadece book_id ve average_sentiment sütunlarını kaydedelim
    book_sentiment_summary.to_csv('data/sentiment_scores.csv', index=False)
    print("✅ Duygu Analizi Sonuçları 'data/sentiment_scores.csv' olarak kaydedildi.")
    
except Exception as e:
    print(f"❌ KRİTİK HATA OLUŞTU: Program çalışmayı durdurdu. Hata detayı: {e}")