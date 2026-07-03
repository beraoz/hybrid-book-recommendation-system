import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, SafeAreaView, Image, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export default function ListsScreen({ route }) {
  const { userId, username } = route.params || {};
  const [activeTab, setActiveTab] = useState('to_read'); // 'to_read' veya 'favorites'
  const [toReadList, setToReadList] = useState([]);
  const [favoritesList, setFavoritesList] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadLists();
  }, [activeTab]);

  const loadLists = () => {
    if (!userId) return;
    setLoading(true);
    fetch(`http://localhost:5000/api/lists/${userId}`)
      .then(res => res.json())
      .then(data => {
        setToReadList(data.to_read || []);
        setFavoritesList(data.favorites || []);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  };

  const removeFromList = (bookTitle) => {
    fetch('http://localhost:5000/api/lists/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, list_type: activeTab, book_title: bookTitle })
    })
    .then(res => res.json())
    .then(data => {
      loadLists(); // Yenile
    });
  };

  const currentList = activeTab === 'to_read' ? toReadList : favoritesList;

  const renderBook = ({ item }) => (
    <View style={styles.cardContainer}>
      <View style={styles.bookCoverContainer}>
         {item.isbn13 ? (
             <Image source={{ uri: `https://covers.openlibrary.org/b/isbn/${String(item.isbn13).replace('.0','')}-M.jpg` }} style={StyleSheet.absoluteFill} />
         ) : item.cover_url ? (
             <Image source={{ uri: item.cover_url }} style={StyleSheet.absoluteFill} />
         ) : (
             <Image source={{ uri: `https://ui-avatars.com/api/?name=${encodeURIComponent(item.book_title)}&background=064e3b&color=10B981` }} style={StyleSheet.absoluteFill} />
         )}
      </View>
      <View style={styles.bookInfo}>
        <Text style={styles.bookTitle} numberOfLines={2}>{item.book_title}</Text>
        <Text style={styles.bookAuthor} numberOfLines={1}>{item.authors}</Text>
        <TouchableOpacity style={styles.removeBtn} onPress={() => removeFromList(item.book_title)}>
            <Text style={styles.removeBtnText}>Listeden Çıkar</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <LinearGradient colors={['#0F172A', '#064E3B', '#022C22']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <Text style={styles.headerTitle}>{username} - Listelerim</Text>
        
        <View style={styles.tabContainer}>
            <TouchableOpacity 
                style={[styles.tab, activeTab === 'to_read' && styles.activeTab]} 
                onPress={() => setActiveTab('to_read')}
            >
                <Text style={[styles.tabText, activeTab === 'to_read' && styles.activeTabText]}>📚 Okunacaklar</Text>
            </TouchableOpacity>
            <TouchableOpacity 
                style={[styles.tab, activeTab === 'favorites' && styles.activeTab]} 
                onPress={() => setActiveTab('favorites')}
            >
                <Text style={[styles.tabText, activeTab === 'favorites' && styles.activeTabText]}>❤️ Favoriler</Text>
            </TouchableOpacity>
        </View>

        {loading ? (
            <ActivityIndicator size="large" color="#10B981" style={{marginTop: 50}}/>
        ) : (
            <FlatList
                data={currentList}
                keyExtractor={(item, index) => index.toString()}
                renderItem={renderBook}
                contentContainerStyle={styles.listContainer}
                ListEmptyComponent={<Text style={styles.emptyText}>Bu liste şu an boş.</Text>}
            />
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, paddingTop: 40 },
  headerTitle: { color: '#F8FAFC', fontSize: 24, fontWeight: 'bold', marginHorizontal: 25, marginBottom: 20 },
  tabContainer: { flexDirection: 'row', marginHorizontal: 25, marginBottom: 20, backgroundColor: '#1E293B', borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 8 },
  activeTab: { backgroundColor: '#10B981' },
  tabText: { color: '#94A3B8', fontWeight: 'bold', fontSize: 14 },
  activeTabText: { color: '#FFF' },
  listContainer: { paddingHorizontal: 25, paddingBottom: 20 },
  cardContainer: { flexDirection: 'row', backgroundColor: 'rgba(255, 255, 255, 0.05)', borderRadius: 12, padding: 15, marginBottom: 15, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.1)' },
  bookCoverContainer: { width: 60, height: 90, borderRadius: 6, backgroundColor: '#064e3b', overflow: 'hidden' },
  bookInfo: { flex: 1, marginLeft: 15, justifyContent: 'center' },
  bookTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  bookAuthor: { color: '#94A3B8', fontSize: 13, marginBottom: 10 },
  removeBtn: { alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 10, backgroundColor: 'rgba(239, 68, 68, 0.2)', borderRadius: 6, borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.4)' },
  removeBtnText: { color: '#FCA5A5', fontSize: 12, fontWeight: 'bold' },
  emptyText: { color: '#64748B', textAlign: 'center', marginTop: 50, fontSize: 16 }
});
