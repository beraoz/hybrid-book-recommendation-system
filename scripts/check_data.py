import pandas as pd
import warnings
warnings.filterwarnings('ignore')

def check_file(filename):
    print(f"\n--- {filename} ---")
    try:
        df = pd.read_csv(filename, nrows=3, on_bad_lines='skip')
        print("Columns:", df.columns.tolist())
        return df.columns.tolist()
    except Exception as e:
        print("Error:", e)
        return []

books_cols = check_file("data/books.csv")
old_cols = check_file("data/old_books.csv")
check_file("data/ratings.csv")

isbn_col_books = [c for c in books_cols if 'isbn' in str(c).lower()]
isbn_col_old = [c for c in old_cols if 'isbn' in str(c).lower()]

print("\n--- Overlap Check ---")
if isbn_col_books and isbn_col_old:
    tr_col = isbn_col_books[-1] # Usually isbn13 is preferable if both exist
    en_col = isbn_col_old[-1]
    print(f"Using columns -> TR Dataset: '{tr_col}', EN Dataset: '{en_col}'")
    try:
        df_tr = pd.read_csv("data/books.csv", usecols=[tr_col], dtype=str, on_bad_lines='skip')
        df_en = pd.read_csv("data/old_books.csv", usecols=[en_col], dtype=str, on_bad_lines='skip')
        
        df_tr_clean = df_tr[tr_col].astype(str).str.strip().str.replace(r'\.0$', '', regex=True)
        df_en_clean = df_en[en_col].astype(str).str.strip().str.replace(r'\.0$', '', regex=True)
        
        tr_isbns = set(df_tr_clean.dropna())
        en_isbns = set(df_en_clean.dropna())
        
        print(f"Total Lines TR Dataset ({tr_col}): {len(df_tr_clean)}")
        print(f"Total Unique Valid TR ISBNs: {len(tr_isbns)}")
        
        print(f"Total Lines EN Dataset ({en_col}): {len(df_en_clean)}")
        print(f"Total Unique Valid EN ISBNs: {len(en_isbns)}")
        
        intersect = tr_isbns.intersection(en_isbns)
        print(f"Total EXACT Matches: {len(intersect)}")
    except Exception as e:
        print("Error during overlap check:", e)
else:
    print("Could not find ISBN columns in both files.")
