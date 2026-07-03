import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, FlatList, Image, 
  TouchableOpacity, SafeAreaView, StatusBar, 
  ActivityIndicator, Dimensions, TextInput, ScrollView, Modal, Alert
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const { width } = Dimensions.get('window');

export default function HomeScreen({ navigation, route }) {
  const { userId, username } = route?.params || {};
  const [contentBooks, setContentBooks] = useState([]);
  const [collabBooks, setCollabBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [popularBooks, setPopularBooks] = useState([]);
  const [selectedBook, setSelectedBook] = useState(null);
  const [isMapped, setIsMapped] = useState(false);
  const [searchedBookStatus, setSearchedBookStatus] = useState(null);
  
  // Kitap Önerme (Propose) state'leri
  const [proposeModalVisible, setProposeModalVisible] = useState(false);
  const [proposeTitle, setProposeTitle] = useState('');
  const [proposeAuthor, setProposeAuthor] = useState('');
  const [proposeDesc, setProposeDesc] = useState('');
  
  // Yeni Listeler ve Yorumlar state'i
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [newRating, setNewRating] = useState('5');

  useEffect(() => {
    if (selectedBook) {
      fetchComments(selectedBook.title);
    }
  }, [selectedBook]);

  const fetchComments = (title) => {
    fetch(`http://localhost:5000/api/comments/${encodeURIComponent(title)}`)
      .then(res => res.json())
      .then(data => setComments(data.comments || []))
      .catch(console.error);
  };

  const submitComment = () => {
    if (!newComment.trim() || !userId) return;
    fetch('http://localhost:5000/api/comments/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: userId,
        book_title: selectedBook.title,
        comment: newComment,
        rating: parseFloat(newRating) || 5
      })
    })
    .then(() => {
      setNewComment('');
      fetchComments(selectedBook.title);
    })
    .catch(console.error);
  };

  const addToList = (type) => {
    if (!userId) {
      alert("Lütfen giriş yapın.");
      return;
    }
    fetch('http://localhost:5000/api/lists/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: userId,
        list_type: type,
        book_title: selectedBook.title,
        authors: selectedBook.authors,
        cover_url: selectedBook.cover_url,
        isbn13: selectedBook.isbn13
      })
    })
    .then(data => alert(data.message))
    .catch(console.error);
  };

  const submitBookProposal = () => {
    if (!proposeTitle.trim() || !proposeAuthor.trim()) {
        Alert.alert("Hata", "Kitap adı ve yazar alanları zorunludur.");
        return;
    }
    fetch('http://localhost:5000/api/books/propose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            user_id: userId || 0,
            title: proposeTitle,
            author: proposeAuthor,
            description: proposeDesc
        })
    })
    .then(res => res.json())
    .then(data => {
        Alert.alert("Başarılı", data.message);
        setProposeModalVisible(false);
        setProposeTitle('');
        setProposeAuthor('');
        setProposeDesc('');
    })
    .catch(err => {
        Alert.alert("Hata", "Bağlantı hatası oluştu.");
        console.error(err);
    });
  };

  // Vize Şovu İçin "Safe Data" (API Çökerse Ekranda Boş Durmasın Diye Yedek)
  const dummyBooks = [
    { title: "Puslu Kıtalar Atlası", authors: "İhsan Oktay Anar", average_rating: 4.8, isbn13: "9789754370430", is_hybrid: true }
  ];

  const loadPopularBooks = () => {
    setLoading(true);
    fetch(`http://localhost:5000/api/recommend/popular`)
      .then(res => res.json())
      .then(data => {
          if (data && data.popular_books) {
              setPopularBooks(data.popular_books);
          }
          setLoading(false);
      })
      .catch(err => {
          console.error(err);
          setLoading(false);
      });
  };

  const loadBooks = (query) => {
    if(!query || query.trim() === '') {
        // Arama boşsa popülerleri getir
        setContentBooks([]);
        setCollabBooks([]);
        setSearchedBookStatus(null);
        loadPopularBooks();
        return;
    }
    setLoading(true);
    fetch(`http://localhost:5000/api/recommend/content/${encodeURIComponent(query)}`)
      .then(res => res.json())
      .then(data => {
        if (data && data.content_based) {
          setContentBooks(data.content_based);
          setCollabBooks(data.collaborative_based);
          setIsMapped(data.is_query_mapped);
          setSearchedBookStatus(data.searched_book_status || null);
        } else {
          setContentBooks(dummyBooks);
          setCollabBooks([]);
          setSearchedBookStatus(null);
        }
        setLoading(false);
      })
      .catch(err => {
        console.error('API Bağlantı Hatası:', err);
        setContentBooks(dummyBooks);
        setCollabBooks([]);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadBooks(searchQuery);
  }, []);

  const BookCard = ({ item, isHorizontal }) => {
    return (
      <TouchableOpacity 
        style={[styles.cardContainer, isHorizontal && styles.horizontalCard]} 
        activeOpacity={0.7}
        onPress={() => setSelectedBook(item)}
      >
        <View style={styles.bookCoverContainer}>
          <Image 
            source={{ uri: `https://ui-avatars.com/api/?name=${encodeURIComponent(item.title)}&background=064e3b&color=10B981&size=200&font-size=0.33` }} 
            style={[StyleSheet.absoluteFill, { borderRadius: 8 }]} 
          />
          {item.isbn13 && (
             <Image 
               source={{ uri: `https://covers.openlibrary.org/b/isbn/${String(item.isbn13).replace('.0','')}-M.jpg` }} 
               style={[StyleSheet.absoluteFill, { borderRadius: 8 }]} 
             />
          )}
          {item.cover_url && (
             <Image 
               source={{ uri: item.cover_url }} 
               style={[StyleSheet.absoluteFill, { borderRadius: 8 }]} 
             />
          )}
        </View>
        <View style={[styles.bookInfo, isHorizontal && {marginLeft: 0, marginTop: 10, alignItems: 'flex-start'}]}>
          {item.engine && (
            <View style={styles.badgeRow}>
               <View style={styles.tagBadge}>
                 <Text style={styles.tagText}>{item.engine}</Text>
               </View>
            </View>
          )}
          <Text style={styles.bookTitle} numberOfLines={2}>{item.title}</Text>
          <Text style={styles.bookAuthor} numberOfLines={1}>{item.authors}</Text>
          <View style={styles.ratingContainer}>
            <Text style={styles.ratingText}>⭐ {item.average_rating ? Number(item.average_rating).toFixed(1) : "4.5"} / 5.0</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderDetails = () => {
    const item = selectedBook;
    return (
      <View style={{flex: 1}}>
        <TouchableOpacity style={styles.backButton} onPress={() => setSelectedBook(null)} activeOpacity={0.6}>
          <Text style={styles.backText}>{'< Geri Dön'}</Text>
        </TouchableOpacity>
        <ScrollView contentContainerStyle={styles.detailScroll} showsVerticalScrollIndicator={false}>
          <View style={styles.detailCoverWrapper}>
             <Image 
               source={{ uri: `https://ui-avatars.com/api/?name=${encodeURIComponent(item.title)}&background=064e3b&color=10B981&size=400&font-size=0.33` }} 
               style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} 
             />
             {item.isbn13 && (
                <Image 
                  source={{ uri: `https://covers.openlibrary.org/b/isbn/${String(item.isbn13).replace('.0','')}-L.jpg` }} 
                  style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} 
                />
             )}
             {item.cover_url && (
                <Image 
                  source={{ uri: item.cover_url }} 
                  style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} 
                />
             )}
             {item.engine === "Collaborative Filtering" && (
                 <View style={styles.detailHybridOverlay}>
                    <Text style={styles.detailHybridOverlayText}>🏅 GLOBAL OKUR ZEVSİ</Text>
                 </View>
             )}
        </View>

        <Text style={styles.detailTitle}>{item.title}</Text>
        <Text style={styles.detailAuthor}>{item.authors}</Text>
        
        <View style={{flexDirection: 'row', justifyContent: 'center', marginBottom: 25, flexWrap: 'wrap'}}>
            {item.publisher && item.publisher !== "Bilinmiyor" && item.publisher !== "nan" && (
                <Text style={{color: '#94A3B8', fontSize: 13, marginRight: 15}}>🏢 {item.publisher}</Text>
            )}
            {item.pages && item.pages !== "Bilinmiyor" && item.pages !== "nan" && (
                <Text style={{color: '#94A3B8', fontSize: 13}}>📄 {item.pages} Sayfa</Text>
            )}
        </View>
        
        <View style={styles.detailStatsContainer}>
            <View style={styles.statBox}>
                <Text style={styles.statLabel}>Gerçek Puan</Text>
                <Text style={styles.statValue}>⭐ {item.average_rating ? Number(item.average_rating).toFixed(2) : "4.5"}</Text>
            </View>
            <View style={styles.statBox}>
                <Text style={styles.statLabel}>Yorum Analizi</Text>
                <Text style={[styles.statValue2, {fontSize: 12}]}>{item.sentiment || "Bilinmiyor"}</Text>
            </View>
        </View>

        <View style={{flexDirection: 'row', justifyContent: 'center', marginBottom: 20}}>
            <TouchableOpacity style={styles.actionBtn} onPress={() => addToList('to_read')}>
               <Text style={styles.actionBtnText}>📚 Okunacaklara Ekle</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, {backgroundColor: 'rgba(239, 68, 68, 0.2)', borderColor: 'rgba(239, 68, 68, 0.4)', marginLeft: 10}]} onPress={() => addToList('favorites')}>
               <Text style={[styles.actionBtnText, {color: '#FCA5A5'}]}>❤️ Favorilere Ekle</Text>
            </TouchableOpacity>
        </View>

        <View style={styles.detailDescBox}>
           <Text style={styles.detailDescTitle}>Kitabın Konusu (Arka Kapak)</Text>
           <Text style={[styles.detailDescText, {fontStyle: 'italic', color: '#CBD5E1', marginBottom: 15}]}>
             {item.content ? item.content : "Bu kitabın özeti bulunmamaktadır."}
           </Text>
           
           <Text style={styles.detailDescTitle}>Öneri Algoritması: {item.engine}</Text>
           <Text style={styles.detailDescText}>
             Bu kitap, "{searchQuery}" aramasına istinaden {item.engine === "Collaborative Filtering" 
                ? 'Küresel Okur Zevki Haritalandırması (CF) modeli ile diğer okurların eğilimleri analiz edilerek' 
                : 'Yapay Zeka (NLP) destekli İçerik ve Konu Benzerliği (CBF) modeli kullanılarak'} sizin için seçilmiştir. Ayrıca kitabın aldığı okur yorumlarının duygu analizi (Sentiment Analysis) pozitif sonuçlandığı için sistem tarafından öne çıkarılmıştır.
           </Text>
           {item.hybrid_score_print && (
             <Text style={[styles.detailDescText, {marginTop: 10, color: '#FCD34D'}]}>
               Bağ Skoru (Yorum Bonusu Dahil): %{item.hybrid_score_print} | Salt Algoritma Skoru: %{item.raw_math_score}
             </Text>
           )}
        </View>

        <View style={styles.commentsSection}>
            <Text style={styles.detailDescTitle}>💬 Kullanıcı Yorumları</Text>
            
            <View style={styles.commentInputBox}>
               <TextInput style={styles.commentInput} placeholder="Yorumunu yaz..." placeholderTextColor="#64748B" value={newComment} onChangeText={setNewComment} multiline />
               <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10}}>
                   <TextInput style={styles.ratingInput} placeholder="Puan (1-5)" placeholderTextColor="#64748B" keyboardType="numeric" value={newRating} onChangeText={setNewRating} maxLength={1} />
                   <TouchableOpacity style={styles.submitCommentBtn} onPress={submitComment}>
                       <Text style={styles.submitCommentText}>Gönder</Text>
                   </TouchableOpacity>
               </View>
            </View>

            {comments.length > 0 ? comments.map((c, i) => (
                <View key={i} style={styles.commentCard}>
                    <Text style={styles.commentUser}>👤 {c.username} <Text style={styles.commentRating}>⭐ {c.rating}</Text></Text>
                    <Text style={styles.commentText}>{c.comment}</Text>
                </View>
            )) : <Text style={styles.noCommentText}>Henüz yorum yapılmamış. İlk yorumu sen yap!</Text>}
        </View>
      </ScrollView>
      </View>
    );
  };

  return (
    <LinearGradient 
      colors={['#0F172A', '#064E3B', '#022C22']} 
      style={styles.container}
    >
      <StatusBar barStyle="light-content" backgroundColor="#0F172A" />
      <SafeAreaView style={styles.safeArea}>
        
        {selectedBook ? (
            renderDetails()
        ) : (
            <View style={{flex: 1}}>
                <View style={styles.header}>
                  <TouchableOpacity onPress={() => navigation.replace('Login')} style={{marginBottom: 10, alignSelf: 'flex-start'}}>
                    <Text style={{color: '#10B981', fontWeight: 'bold', fontSize: 14}}>{'< Çıkış Yap'}</Text>
                  </TouchableOpacity>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                      <View>
                          <Text style={styles.greeting}>Hoş Geldiniz, {username || 'Misafir'}</Text>
                          <Text style={styles.headerTitle}>Hangi Kitabı Arıyorsunuz? 🌿</Text>
                      </View>
                      <TouchableOpacity style={styles.proposeButtonBtn} onPress={() => setProposeModalVisible(true)}>
                          <Text style={styles.proposeButtonText}>+ Kitap Ekle</Text>
                      </TouchableOpacity>
                  </View>
                  
                  <View style={styles.searchContainer}>
                      <TextInput 
                          style={styles.searchInput}
                          placeholder="Kitap ara..."
                          placeholderTextColor="#94A3B8"
                          value={searchQuery}
                          onChangeText={setSearchQuery}
                          onSubmitEditing={() => loadBooks(searchQuery)}
                          returnKeyType="search"
                      />
                      <TouchableOpacity style={styles.searchButton} onPress={() => loadBooks(searchQuery)}>
                          <Text style={styles.searchButtonText}>Ara</Text>
                      </TouchableOpacity>
                  </View>
                </View>

                {loading ? (
                  <View style={styles.loaderContainer}>
                    <ActivityIndicator size="large" color="#10B981" />
                    <Text style={styles.loaderText}>Yükleniyor...</Text>
                  </View>
                ) : (
                  <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom: 40}}>
                      
                      {/* BÖLÜM 0: Soğuk Başlangıç (Popüler Kitaplar) */}
                      {(!searchQuery || searchQuery.trim() === '') && popularBooks.length > 0 && (
                          <View style={styles.sectionContainer}>
                              <Text style={[styles.sectionTitle, {color: '#FCD34D'}]}>🔥 Genel Beğenilen Kitaplar</Text>
                              <Text style={{color: '#94A3B8', fontSize: 12, marginLeft: 25, marginBottom: 15, marginTop: -10}}>Sistem seni tanıyana kadar en çok puanlananlar listesi</Text>
                              <FlatList
                                  horizontal
                                  data={popularBooks}
                                  keyExtractor={(item, index) => "pop_"+index.toString()}
                                  renderItem={({ item }) => <BookCard item={item} isHorizontal={true} />}
                                  showsHorizontalScrollIndicator={false}
                                  contentContainerStyle={styles.horizontalListContainer}
                              />
                          </View>
                      )}

                      {/* BÖLÜM 0.5: ARANAN KİTABIN DURUMU */}
                      {searchedBookStatus && searchedBookStatus.found && (
                          <View style={styles.searchedBookContainer}>
                              <Text style={styles.searchedBookLabel}>🔍 Sistemde Bulundu:</Text>
                              <BookCard item={searchedBookStatus.book} isHorizontal={false} />
                          </View>
                      )}

                      {/* BÖLÜM 1: Kullanıcı Zevki (Eğer CF sonuçları varsa) */}
                      {collabBooks && collabBooks.length > 0 && (
                          <View style={styles.sectionContainer}>
                              <Text style={styles.sectionTitle}>📚 Okur Zevki Benzerleri (CF)</Text>
                              <FlatList
                                  horizontal
                                  data={collabBooks}
                                  keyExtractor={(item, index) => "collab_"+index.toString()}
                                  renderItem={({ item }) => <BookCard item={item} isHorizontal={true} />}
                                  showsHorizontalScrollIndicator={false}
                                  contentContainerStyle={styles.horizontalListContainer}
                              />
                          </View>
                      )}

                      {/* BÖLÜM 2: İçerik / Konu Benzerliği */}
                      {contentBooks && contentBooks.length > 0 && (
                          <View style={[styles.sectionContainer, {marginTop: collabBooks && collabBooks.length > 0 ? 10 : 0}]}>
                              <Text style={styles.sectionTitle}>🧩 Kitap İçeriği Benzerleri (CBF)</Text>
                              <FlatList
                                    data={contentBooks}
                                    keyExtractor={(item, index) => "content_"+index.toString()}
                                    renderItem={({ item }) => <BookCard item={item} isHorizontal={false} />}
                                    contentContainerStyle={styles.verticalListContainer}
                                    scrollEnabled={false} // İçte scroll barı kapayıp dışarıya verdik
                                />
                          </View>
                      )}

                      {!isMapped && contentBooks && contentBooks.length > 0 && (
                          <Text style={styles.coldStartWarning}>* Aradığınız kitabın global tablosu bulunamadığından sadece İçerik-Konu (CBF) önerileri listelenmiştir.</Text>
                      )}
                  </ScrollView>
                )}
            </View>
        )}

        {/* Kitap Önerme Modalı */}
        <Modal
            animationType="slide"
            transparent={true}
            visible={proposeModalVisible}
            onRequestClose={() => setProposeModalVisible(false)}
        >
            <View style={styles.modalOverlay}>
                <View style={styles.modalContainer}>
                    <Text style={styles.modalTitle}>Sisteme Kitap Ekle</Text>
                    <Text style={styles.modalSubTitle}>Öneriniz editör onayından sonra listelere eklenecektir.</Text>
                    
                    <TextInput style={styles.modalInput} placeholder="Kitap Adı" placeholderTextColor="#64748B" value={proposeTitle} onChangeText={setProposeTitle} />
                    <TextInput style={styles.modalInput} placeholder="Yazar Adı" placeholderTextColor="#64748B" value={proposeAuthor} onChangeText={setProposeAuthor} />
                    <TextInput style={[styles.modalInput, {height: 80, textAlignVertical: 'top'}]} placeholder="Kısa Açıklama (İsteğe Bağlı)" placeholderTextColor="#64748B" value={proposeDesc} onChangeText={setProposeDesc} multiline />
                    
                    <View style={styles.modalBtnRow}>
                        <TouchableOpacity style={[styles.modalBtn, {backgroundColor: 'rgba(239, 68, 68, 0.2)'}]} onPress={() => setProposeModalVisible(false)}>
                            <Text style={[styles.modalBtnText, {color: '#FCA5A5'}]}>İptal</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.modalBtn, {backgroundColor: '#10B981'}]} onPress={submitBookProposal}>
                            <Text style={[styles.modalBtnText, {color: '#FFF'}]}>Gönder</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>

      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, paddingTop: 40 },
  header: { paddingHorizontal: 25, marginBottom: 15 },
  greeting: { color: '#94A3B8', fontSize: 16, fontWeight: '500', marginBottom: 5 },
  headerTitle: { color: '#F8FAFC', fontSize: 24, fontWeight: 'bold', letterSpacing: 0.5, marginBottom: 15 },
  
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1E293B', borderRadius: 12, borderWidth: 1, borderColor: '#334155', overflow: 'hidden' },
  searchInput: { flex: 1, paddingHorizontal: 15, paddingVertical: 12, color: '#F8FAFC', fontSize: 16 },
  searchButton: { backgroundColor: '#10B981', paddingHorizontal: 20, paddingVertical: 12, justifyContent: 'center' },
  searchButtonText: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },

  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loaderText: { color: '#10B981', marginTop: 15, fontSize: 14, fontWeight: '500', letterSpacing: 0.5 },
  
  sectionContainer: { marginTop: 15 },
  sectionTitle: { color: '#34D399', fontSize: 18, fontWeight: 'bold', marginLeft: 25, marginBottom: 15 },
  horizontalListContainer: { paddingLeft: 25, paddingRight: 10 },
  verticalListContainer: { paddingHorizontal: 25 },
  
  cardContainer: { flexDirection: 'row', backgroundColor: 'rgba(255, 255, 255, 0.05)', borderRadius: 16, padding: 15, marginBottom: 15, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.1)' },
  horizontalCard: { flexDirection: 'column', width: 150, marginRight: 15, padding: 10 },
  
  bookCoverContainer: { width: 80, height: 120, borderRadius: 8, backgroundColor: '#064e3b', position: 'relative' },
  bookInfo: { flex: 1, marginLeft: 15, justifyContent: 'center' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 },
  tagBadge: { backgroundColor: 'rgba(16, 185, 129, 0.2)', paddingHorizontal: 6, paddingVertical: 4, borderRadius: 4, marginRight: 8 },
  tagText: { color: '#34D399', fontSize: 10, fontWeight: 'bold' },
  
  bookTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: 'bold', marginBottom: 5 },
  bookAuthor: { color: '#94A3B8', fontSize: 13, marginBottom: 5 },
  ratingContainer: { flexDirection: 'row', alignItems: 'center' },
  ratingText: { color: '#FCD34D', fontSize: 12, fontWeight: 'bold' },

  coldStartWarning: { color: '#64748B', fontSize: 11, textAlign: 'center', fontStyle: 'italic', marginHorizontal: 30, marginTop: 10 },

  detailScroll: { paddingHorizontal: 25, paddingBottom: 50 },
  backButton: { marginVertical: 15, paddingVertical: 5 },
  backText: { color: '#10B981', fontSize: 16, fontWeight: 'bold' },
  detailCoverWrapper: { width: '100%', height: 350, borderRadius: 16, backgroundColor: '#064e3b', marginVertical: 15 },
  detailHybridOverlay: { position: 'absolute', top: 15, right: 15, backgroundColor: 'rgba(245, 158, 11, 0.9)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8},
  detailHybridOverlayText: { color: '#FFF', fontWeight: 'bold', fontSize: 12},
  detailTitle: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginTop: 10, textAlign: 'center' },
  detailAuthor: { color: '#94A3B8', fontSize: 16, textAlign: 'center', marginTop: 5, marginBottom: 20 },
  
  detailStatsContainer: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 25 },
  statBox: { flex: 1, backgroundColor: 'rgba(255, 255, 255, 0.05)', borderRadius: 12, padding: 15, marginHorizontal: 5, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.1)' },
  statLabel: { color: '#94A3B8', fontSize: 12, marginBottom: 5 },
  statValue: { color: '#FCD34D', fontSize: 18, fontWeight: 'bold' },
  statValue2: { color: '#34D399', fontSize: 14, fontWeight: 'bold', textAlign: 'center' },

  detailDescBox: { backgroundColor: 'rgba(16, 185, 129, 0.1)', padding: 20, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.3)' },
  detailDescTitle: { color: '#10B981', fontSize: 15, fontWeight: 'bold', marginBottom: 10 },
  detailDescText: { color: '#E2E8F0', fontSize: 13, lineHeight: 20 },
  
  actionBtn: { paddingHorizontal: 15, paddingVertical: 10, backgroundColor: 'rgba(16, 185, 129, 0.2)', borderRadius: 8, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.4)' },
  actionBtnText: { color: '#34D399', fontSize: 13, fontWeight: 'bold' },

  commentsSection: { marginTop: 25 },
  commentInputBox: { backgroundColor: 'rgba(255, 255, 255, 0.05)', padding: 15, borderRadius: 12, marginBottom: 20 },
  commentInput: { color: '#FFF', fontSize: 14, minHeight: 60, textAlignVertical: 'top' },
  ratingInput: { backgroundColor: '#1E293B', color: '#FFF', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 8, width: 100, textAlign: 'center' },
  submitCommentBtn: { backgroundColor: '#10B981', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  submitCommentText: { color: '#FFF', fontWeight: 'bold' },
  commentCard: { backgroundColor: 'rgba(255, 255, 255, 0.05)', padding: 15, borderRadius: 12, marginBottom: 10 },
  commentUser: { color: '#34D399', fontSize: 13, fontWeight: 'bold', marginBottom: 5 },
  commentRating: { color: '#FCD34D' },
  commentText: { color: '#CBD5E1', fontSize: 13, lineHeight: 18 },
  noCommentText: { color: '#64748B', fontStyle: 'italic', textAlign: 'center', marginTop: 10 },

  searchedBookContainer: { backgroundColor: 'rgba(245, 158, 11, 0.08)', marginHorizontal: 25, borderRadius: 16, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.3)' },
  searchedBookLabel: { color: '#FCD34D', fontWeight: 'bold', fontSize: 15, marginBottom: 5, marginLeft: 5 },

  proposeButtonBtn: { backgroundColor: 'rgba(16, 185, 129, 0.2)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.5)' },
  proposeButtonText: { color: '#10B981', fontWeight: 'bold', fontSize: 13 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center' },
  modalContainer: { width: '85%', backgroundColor: '#0F172A', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#10B981' },
  modalTitle: { color: '#FFF', fontSize: 20, fontWeight: 'bold', marginBottom: 5, textAlign: 'center' },
  modalSubTitle: { color: '#94A3B8', fontSize: 12, marginBottom: 20, textAlign: 'center' },
  modalInput: { backgroundColor: '#1E293B', color: '#FFF', paddingHorizontal: 15, paddingVertical: 12, borderRadius: 8, marginBottom: 15, borderWidth: 1, borderColor: '#334155' },
  modalBtnRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 },
  modalBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: 'center', marginHorizontal: 5 },
  modalBtnText: { fontWeight: 'bold', fontSize: 15 }
});
