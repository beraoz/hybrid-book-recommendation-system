import pandas as pd
from transformers import pipeline
import os

# Dosya yolları
DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'data')
BOOKS_FILE = os.path.join(DATA_DIR, 'books.csv')
OUTPUT_FILE = os.path.join(DATA_DIR, 'books_with_sentiment.csv')

def duygu_analizi_yap():
    print("⏳ Türkçe NLP Modeli Yükleniyor... (Lütfen bekleyin)")
    
    try:
        # 1. Alternatif: Savaş Yıldırım'ın en stabil Türkçe modeli
        model_name = "savasy/bert-base-turkish-sentiment-analysis"
        classifier = pipeline("sentiment-analysis", model=model_name, tokenizer=model_name)
    except Exception as e:
        print(f"⚠️ İlk modelde sorun çıktı: {e}")
        print("🔄 2. Alternatif model deneniyor (dbmdz/bert-base-turkish-cased)...")
        # 2. Alternatif: Çok popüler bir Türkçe BERT modeli
        model_name = "dbmdz/bert-base-turkish-128k-cased"
        classifier = pipeline("sentiment-analysis", model=model_name)

    # Veriyi oku
    try:
        df = pd.read_csv(BOOKS_FILE, low_memory=False).head(200) 
        df['Kitap Açıklaması'] = df['Kitap Açıklaması'].fillna("")
        
        print(f"🚀 {len(df)} kitap analizi başlıyor...")
        
        sentiments = []
        for i, text in enumerate(df['Kitap Açıklaması']):
            if not text.strip():
                sentiments.append("NEUTRAL")
                continue
            
            # 512 karakter sınırı
            res = classifier(text[:512])[0]
            sentiments.append(res['label'])
            
            if (i+1) % 20 == 0:
                print(f"✅ {i+1} kitap tamamlandı...")

        df['sentiment'] = sentiments
        df.to_csv(OUTPUT_FILE, index=False)
        print(f"🎉 Analiz bitti! '{OUTPUT_FILE}' hazır.")
        
    except Exception as e:
        print(f"❌ Veri işleme hatası: {e}")

if __name__ == "__main__":
    duygu_analizi_yap()