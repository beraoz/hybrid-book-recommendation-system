import pandas as pd

def author_match_analysis():
    print("Veri setleri yükleniyor...")
    
    # 1. Veri setlerini okuma
    tr_books = pd.read_csv('data/books.csv') # Türkçe
    en_books = pd.read_csv('data/old_books.csv') # İngilizce
    
    # NaN değerleri temizleme
    tr_books['Yazar'] = tr_books['Yazar'].fillna('').astype(str).str.strip().str.lower()
    en_books['authors'] = en_books['authors'].fillna('').astype(str).str.strip().str.lower()
    
    print(f"\\nTürkçe veri: {len(tr_books)} kitap")
    print(f"İngilizce veri: {len(en_books)} kitap")
    
    # Türkçe verideki yazarlar (unique)
    tr_authors = set(tr_books['Yazar'].unique())
    # İngilizce verideki yazarlar (GoodReads verisinde birden fazla yazar virgülle ayrılır, ilk yazarı veya hepsini alalım)
    en_authors = set()
    for author_str in en_books['authors']:
        names = [name.strip() for name in author_str.split(',')]
        for name in names:
            en_authors.add(name)
            
    print(f"\\nEşsiz (Unique) Türk Verisi Yazar Sayısı: {len(tr_authors)}")
    print(f"Eşsiz (Unique) İngilizce Veri Yazar Sayısı: {len(en_authors)}")
    
    common_authors = tr_authors.intersection(en_authors)
    print(f"\\nTAM EŞLEŞEN ORTAK YAZAR SAYISI: {len(common_authors)}")
    
    if len(common_authors) > 0:
        print("\\nÖrnek Eşleşen Yazarlar:")
        print(list(common_authors)[:10])
        
        # O yazarlara ait kitap sayıları
        tr_matching_books = tr_books[tr_books['Yazar'].isin(common_authors)]
        en_books_first_author = en_books['authors'].apply(lambda x: [n.strip() for n in x.split(',')][0])
        en_matching_books = en_books[en_books_first_author.isin(common_authors)]
        
        print(f"\\nBu yazarlara ait Türkçe verideki kitap sayısı: {len(tr_matching_books)}")
        print(f"Bu yazarlara ait İngilizce verideki kitap sayısı: {len(en_matching_books)}")
        
if __name__ == '__main__':
    author_match_analysis()
