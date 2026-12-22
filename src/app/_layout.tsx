/**
 * =========================================================================
 * ROOT NAVIGATION & GLOBAL LAYOUT
 * =========================================================================
 * [WEEK 2] : Inisialisasi Stack Navigation (Expo Router), ThemeProvider, dan SplashScreen.
 * [WEEK 6] : Global Offline Blocker & Network State Monitoring (Sprint 05).
 *            Memblokir semua fitur aplikasi secara menyeluruh jika koneksi/Wi-Fi mati.
 * [WEEK 11 - TASK 01] : Implement Global State (AuthProvider di Root Layout) dan
 *            pendaftaran rute halaman Settings (Pengaturan) yang tersinkronisasi
 *            dengan Home (Beranda) dan Profile (Profil).
 * =========================================================================
 */

import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import ErrorBoundary from '../components/ErrorBoundary';
import { AuthProvider, useAuth } from '../context/AuthContext';
import '../utils/performanceMonitor';

// [WEEK 12 - TASK 02] StatusBar sinkron dengan preferensi tema hasil rehydration AsyncStorage
function PersistedStatusBar() {
  const { preferences } = useAuth();
  return <StatusBar style={preferences.theme === 'Gelap' ? 'light' : 'dark'} />;
}

try {
  SplashScreen.preventAutoHideAsync();
} catch {}

// Ikon Wifi Off SVG
function WifiOffIcon({ size = 52, color = '#DC2626' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="2" y1="2" x2="22" y2="22" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <Path
        d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <Path
        d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <Path
        d="M10.71 5.05A16 16 0 0 1 22.58 9"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <Path
        d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <Path
        d="M8.53 16.11a6 6 0 0 1 6.95 0"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <Circle cx="12" cy="19.5" r="1.5" fill={color} />
    </Svg>
  );
}

export default function RootLayout() {
  const [isAppOffline, setIsAppOffline] = useState(false);
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);

  // Verifikasi Aktif Koneksi Internet
  const checkIsOnline = useCallback(async (): Promise<boolean> => {
    // Pada Web, gunakan navigator.onLine (NetInfo.isInternetReachable sering false-positive karena CORS browser)
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
        return navigator.onLine;
      }
      return true;
    }

    try {
      const state = await NetInfo.fetch();
      const offline = state.isConnected === false || state.isInternetReachable === false;
      return !offline;
    } catch {
      return false;
    }
  }, []);

  // Handler Coba Lagi Koneksi Internet
  const retryHandlerRef = useRef<() => void>(() => {});
  const handleRetryConnection = useCallback(async () => {
    setIsCheckingConnection(true);
    // Beri sedikit jeda visual pemeriksaan jaringan
    await new Promise((resolve) => setTimeout(resolve, 600));

    const online = await checkIsOnline();
    setIsCheckingConnection(false);

    if (!online) {
      setIsAppOffline(true);
      Alert.alert(
        'Tidak Ada Koneksi Internet',
        'Tidak ada koneksi internet. Periksa koneksi Anda dan coba lagi.',
        [
          {
            text: 'Coba Lagi',
            onPress: () => retryHandlerRef.current(),
          },
          {
            text: 'Tutup',
            style: 'cancel',
          },
        ]
      );
    } else {
      setIsAppOffline(false);
      Alert.alert(
        'Koneksi Berhasil Terhubung ✓',
        'Perangkat Anda telah terhubung kembali ke internet. Semua fitur SIMAK kini dapat digunakan.'
      );
    }
  }, [checkIsOnline]);

  useEffect(() => {
    retryHandlerRef.current = () => {
      void handleRetryConnection();
    };
  }, [handleRetryConnection]);

  useEffect(() => {
    // Khusus Web: andalkan navigator.onLine + event browser online/offline agar tidak false-positive oleh CORS NetInfo
    if (Platform.OS === 'web') {
      const syncWebOnline = () => {
        const online =
          typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
            ? navigator.onLine
            : true;
        setIsAppOffline(!online);
      };

      syncWebOnline();

      if (typeof window !== 'undefined') {
        window.addEventListener('online', syncWebOnline);
        window.addEventListener('offline', syncWebOnline);
        return () => {
          window.removeEventListener('online', syncWebOnline);
          window.removeEventListener('offline', syncWebOnline);
        };
      }
      return;
    }

    // Android / iOS Native: gunakan NetInfo
    const updateConnectionState = (state: NetInfoState) => {
      const offline = state.isConnected === false || state.isInternetReachable === false;
      setIsAppOffline(offline);
    };

    NetInfo.fetch().then(updateConnectionState).catch(() => {});
    const unsubscribe = NetInfo.addEventListener(updateConnectionState);

    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    try {
      SplashScreen.hideAsync();
    } catch {}
  }, []);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <ThemeProvider value={DefaultTheme}>
        <PersistedStatusBar />
        <View style={styles.appShell}>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="login" options={{ headerShown: false }} />
            <Stack.Screen name="admin" options={{ headerShown: false }} />
            <Stack.Screen name="dashboard" options={{ headerShown: false }} />
            <Stack.Screen name="lokasi" options={{ headerShown: false }} />
            <Stack.Screen name="unggah" options={{ headerShown: false }} />
            <Stack.Screen name="todo" options={{ headerShown: false }} />
            {/* [WEEK 11 - TASK 01] Halaman Pengaturan (Settings) terhubung ke Global State */}
            <Stack.Screen name="settings" options={{ headerShown: false }} />
          </Stack>

          {/* ========================================================================= */}
          {/* OFFLINE BLOCKER MODAL & OVERLAY (SPRINT 05)                               */}
          {/* Menghalangi SEMUA fitur aplikasi jika Wi-Fi mati / tidak ada koneksi        */}
          {/* ========================================================================= */}
          {isAppOffline && (
            <View style={styles.globalOfflineOverlay} pointerEvents="auto">
              <SafeAreaView style={styles.offlineSafeArea}>
                <View style={styles.offlineCard}>
                  {/* Status Badge */}
                  <View style={styles.offlineBadge}>
                    <View style={styles.offlineRedDot} />
                    <Text style={styles.offlineBadgeText}>OFFLINE • SEMUA FITUR DIKUNCI</Text>
                  </View>

                  {/* Icon Wifi Disconnected */}
                  <View style={styles.offlineIconWrap}>
                    <WifiOffIcon size={54} color="#DC2626" />
                  </View>

                  {/* Title & Desc */}
                  <Text style={styles.offlineTitle}>Tidak Ada Koneksi Internet</Text>
                  <Text style={styles.offlineDesc}>
                    Semua fitur SIMAK (Login, Peta LBS & Koordinat GPS, Catatan Kuliah, Unggah Materi, dan Profil) tidak dapat digunakan tanpa koneksi internet aktif.
                  </Text>

                  {/* Petunjuk Checklist */}
                  <View style={styles.offlineTipsCard}>
                    <Text style={styles.offlineTipsTitle}>Panduan Pemeriksaan:</Text>
                    <Text style={styles.offlineTipsItem}>1. Pastikan Wi-Fi atau Data Seluler ponsel Anda aktif.</Text>
                    <Text style={styles.offlineTipsItem}>2. Pastikan paket data / akses hotspot memiliki kuota.</Text>
                    <Text style={styles.offlineTipsItem}>3. Tekan tombol di bawah untuk memeriksa koneksi kembali.</Text>
                  </View>

                  {/* Tombol Coba Lagi */}
                  <Pressable
                    style={({ pressed }) => [
                      styles.retryButton,
                      pressed && styles.retryButtonPressed,
                    ]}
                    onPress={handleRetryConnection}
                    disabled={isCheckingConnection}
                    accessibilityRole="button"
                    accessibilityLabel="Coba Lagi Memeriksa Koneksi"
                  >
                    {isCheckingConnection ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.retryButtonText}>🔄 Coba Lagi</Text>
                    )}
                  </Pressable>
                </View>
              </SafeAreaView>
            </View>
          )}

          {/* Modal cadangan untuk memastikan overlay berada di atas Native Modal lain */}
          <Modal
            visible={isAppOffline}
            transparent={false}
            animationType="fade"
            statusBarTranslucent
            onRequestClose={handleRetryConnection}
          >
            <SafeAreaView style={styles.offlineModalFull}>
              <View style={styles.offlineCard}>
                <View style={styles.offlineBadge}>
                  <View style={styles.offlineRedDot} />
                  <Text style={styles.offlineBadgeText}>OFFLINE • SEMUA FITUR DIKUNCI</Text>
                </View>

                <View style={styles.offlineIconWrap}>
                  <WifiOffIcon size={54} color="#DC2626" />
                </View>

                <Text style={styles.offlineTitle}>Tidak Ada Koneksi Internet</Text>
                <Text style={styles.offlineDesc}>
                  Semua fitur SIMAK (Login, Peta LBS & Koordinat GPS, Catatan Kuliah, Unggah Materi, dan Profil) tidak dapat digunakan tanpa koneksi internet aktif.
                </Text>

                <View style={styles.offlineTipsCard}>
                  <Text style={styles.offlineTipsTitle}>Panduan Pemeriksaan:</Text>
                  <Text style={styles.offlineTipsItem}>1. Pastikan Wi-Fi atau Data Seluler ponsel Anda aktif.</Text>
                  <Text style={styles.offlineTipsItem}>2. Pastikan paket data / akses hotspot memiliki kuota.</Text>
                  <Text style={styles.offlineTipsItem}>3. Tekan tombol di bawah untuk memeriksa koneksi kembali.</Text>
                </View>

                <Pressable
                  style={({ pressed }) => [
                    styles.retryButton,
                    pressed && styles.retryButtonPressed,
                  ]}
                  onPress={handleRetryConnection}
                  disabled={isCheckingConnection}
                  accessibilityRole="button"
                  accessibilityLabel="Coba Lagi Memeriksa Koneksi"
                >
                  {isCheckingConnection ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.retryButtonText}>🔄 Coba Lagi</Text>
                  )}
                </Pressable>
              </View>
            </SafeAreaView>
          </Modal>
        </View>
        </ThemeProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  appShell: {
    flex: 1,
  },
  globalOfflineOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.96)',
    zIndex: 999999,
    elevation: 999999,
    justifyContent: 'center',
    alignItems: 'center',
  },
  offlineSafeArea: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  offlineModalFull: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  offlineCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingVertical: 32,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
    borderWidth: 1,
    borderColor: '#FEE2E2',
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
    marginBottom: 20,
  },
  offlineRedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#DC2626',
  },
  offlineBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#DC2626',
    letterSpacing: 0.6,
  },
  offlineIconWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: '#FEE2E2',
  },
  offlineTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 10,
  },
  offlineDesc: {
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 20,
  },
  offlineTipsCard: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 24,
  },
  offlineTipsTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 6,
  },
  offlineTipsItem: {
    fontSize: 11.5,
    color: '#64748B',
    lineHeight: 18,
    marginBottom: 2,
  },
  retryButton: {
    width: '100%',
    height: 48,
    backgroundColor: '#0B2146',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0B2146',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  retryButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  retryButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
