import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, TextInput, Dimensions, ActivityIndicator, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const { width } = Dimensions.get('window');

const QUOTES = [
  { text: "Kelime kelime yaşıyoruz, geri kalanı sadece boşluk.", author: "José Saramago, Körlük" },
  { text: "Bütün mutlu aileler birbirine benzer; her mutsuz ailenin mutsuzluğu kendine özgüdür.", author: "Lev Tolstoy, Anna Karenina" },
  { text: "Bir kitap, içimizdeki donmuş denize indirilmiş bir baltadır.", author: "Franz Kafka" },
  { text: "Okumadan geçen bir gün, yitirilmiş bir gündür.", author: "Jean-Paul Sartre" },
  { text: "İyi kitaplar okumak, geçmiş yüzyılların en iyi insanlarıyla sohbet etmek gibidir.", author: "Descartes" }
];

export default function LoginScreen({ navigation }) {
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setQuoteIdx(Math.floor(Math.random() * QUOTES.length));
  }, []);

  const handleAuth = () => {
    setErrorMsg('');
    if (!username.trim() || !password.trim()) {
      setErrorMsg('Lütfen kullanıcı adı ve şifre girin.');
      return;
    }
    setLoading(true);
    const endpoint = isLoginMode ? '/api/login' : '/api/register';
    
    fetch(`http://localhost:5000${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.trim(), password: password.trim() })
    })
    .then(res => res.json())
    .then(data => {
      setLoading(false);
      if (data.user_id) {
        navigation.replace('MainTabs', { userId: data.user_id, username: data.username });
      } else {
        setErrorMsg(data.error || 'İşlem başarısız.');
      }
    })
    .catch(err => {
      setLoading(false);
      console.error(err);
      setErrorMsg('Bağlantı Hatası: Sunucuya ulaşılamadı. Python backend açık mı?');
    });
  };

  return (
    <LinearGradient colors={['#0F172A', '#064E3B', '#022C22']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.quoteContainer}>
          <Text style={styles.quoteText}>"{QUOTES[quoteIdx].text}"</Text>
          <Text style={styles.quoteAuthor}>— {QUOTES[quoteIdx].author}</Text>
        </View>

        <View style={styles.formContainer}>
          <Text style={styles.title}>{isLoginMode ? "Hoş Geldiniz" : "Hesap Oluşturun"}</Text>
          <Text style={styles.subtitle}>{isLoginMode ? "Kitap dünyanıza giriş yapın." : "Kişisel listeler ve öneriler için katılın."}</Text>
          
          <TextInput 
            style={styles.input}
            placeholder="Kullanıcı Adı"
            placeholderTextColor="#94A3B8"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />
          <TextInput 
            style={styles.input}
            placeholder="Şifre"
            placeholderTextColor="#94A3B8"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          <TouchableOpacity 
            style={styles.loginButton} 
            onPress={handleAuth} 
            activeOpacity={0.8}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.loginButtonText}>{isLoginMode ? "Giriş Yap" : "Kayıt Ol"}</Text>
            )}
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.toggleButton} 
            onPress={() => setIsLoginMode(!isLoginMode)}
          >
            <Text style={styles.toggleText}>
              {isLoginMode ? "Hesabın yok mu? Kayıt Ol" : "Zaten hesabın var mı? Giriş Yap"}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, justifyContent: 'space-between', paddingVertical: 40, paddingHorizontal: 25 },
  quoteContainer: { marginTop: 60, alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.05)', padding: 20, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.2)' },
  quoteText: { color: '#34D399', fontSize: 18, fontStyle: 'italic', textAlign: 'center', lineHeight: 28, marginBottom: 15 },
  quoteAuthor: { color: '#94A3B8', fontSize: 14, fontWeight: 'bold' },
  formContainer: { marginBottom: 40 },
  title: { color: '#F8FAFC', fontSize: 32, fontWeight: 'bold', marginBottom: 5 },
  subtitle: { color: '#94A3B8', fontSize: 16, marginBottom: 30 },
  input: { backgroundColor: '#1E293B', borderRadius: 12, padding: 15, color: '#F8FAFC', marginBottom: 15, borderWidth: 1, borderColor: '#334155' },
  errorText: { color: '#EF4444', fontSize: 14, textAlign: 'center', marginBottom: 10, fontWeight: 'bold' },
  loginButton: { backgroundColor: '#10B981', paddingVertical: 15, borderRadius: 12, alignItems: 'center', marginTop: 5, shadowColor: '#10B981', shadowOffset: { width:0, height:4 }, shadowOpacity: 0.3, shadowRadius: 5 },
  loginButtonText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  toggleButton: { marginTop: 20, alignItems: 'center' },
  toggleText: { color: '#34D399', fontSize: 14, fontWeight: '500' }
});
