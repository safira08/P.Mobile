/**
 * =========================================================================
 * [WEEK 11 - TASK 01] : HALAMAN PENGATURAN (SETTINGS) - GLOBAL STATE SYNC
 * =========================================================================
 * Halaman Settings yang membaca dan memperbarui data pengguna dari sumber
 * Global State tunggal (AuthContext / Context API).
 *
 * Konsistensi lintas halaman (Task 01):
 * - Home / Beranda (src/app/dashboard.tsx)
 * - Profile / Profil (src/app/dashboard.tsx)
 * - Settings / Pengaturan (src/app/settings.tsx)
 *
 * Catatan untuk tim:
 * - State preferensi (tema & notifikasi) sudah dikelola di Global State
 *   sehingga siap dilanjutkan ke AsyncStorage Persistence pada Task 02.
 * =========================================================================
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { AppThemePreference, useAuth } from '../context/AuthContext';

function ArrowLeftIcon({ size = 20, color = '#0F2850' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M19 12H5M5 12L12 19M5 12L12 5"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default function SettingsScreen() {
  const router = useRouter();

  // [WEEK 11 - TASK 01] Membaca sumber Global State yang sama dengan Home & Profile
  const {
    user,
    isLoggedIn,
    preferences,
    lastProfileUpdatedAt,
    updateUserProfile,
    updatePreferences,
    logout,
  } = useAuth();

  // Local state untuk input form edit cepat di halaman Settings
  const [quickName, setQuickName] = useState(user?.nama ?? '');
  const [quickJurusan, setQuickJurusan] = useState(user?.jurusan ?? '');
  const [quickSemester, setQuickSemester] = useState(user?.semester ?? '');

  // Sinkronkan field form setiap kali Global State user berubah dari halaman lain
  useEffect(() => {
    setQuickName(user?.nama ?? '');
    setQuickJurusan(user?.jurusan ?? '');
    setQuickSemester(user?.semester ?? '');
  }, [user?.nama, user?.jurusan, user?.semester]);

  const handleSaveFromSettings = () => {
    const trimmed = quickName.trim();
    if (!trimmed) {
      Alert.alert('Nama Tidak Boleh Kosong', 'Masukkan nama pengguna terlebih dahulu.');
      return;
    }

    // [WEEK 11 - TASK 01] Perbarui Global State dari halaman Settings
    updateUserProfile({
      nama: trimmed,
      jurusan: quickJurusan.trim() || user?.jurusan || 'S1 Informatika',
      semester: quickSemester.trim() || user?.semester || 'Semester 5',
    });

    Alert.alert(
      'Global State Diperbarui ✓',
      `Data pengguna diperbarui menjadi "${trimmed}".\n\nKembali ke Beranda (Home) atau Profil untuk memverifikasi sinkronisasi data.`
    );
  };

  const handleSelectTheme = (theme: AppThemePreference) => {
    // [WEEK 11 - TASK 01] Update preferensi tema pada Global State
    updatePreferences({ theme });
  };

  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem('user_token');
      await AsyncStorage.removeItem('user_nim');
      await AsyncStorage.removeItem('user_nama');
      await AsyncStorage.removeItem('profile_avatar_uri');
      logout();
      router.replace('/login');
    } catch (err) {
      console.error('Gagal logout dari Settings:', err);
    }
  };

  const isDarkPreview = preferences.theme === 'Gelap';
  const initials = (user?.nama || 'M')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <View style={[styles.outerContainer, isDarkPreview && styles.outerContainerDark]}>
      <View style={[styles.screenWrapper, isDarkPreview && styles.screenWrapperDark]}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
          {/* Top Navigation Header */}
          <View style={[styles.topBar, isDarkPreview && styles.topBarDark]}>
            <Pressable
              style={[styles.backBtn, isDarkPreview && styles.backBtnDark]}
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Kembali"
            >
              <ArrowLeftIcon size={20} color={isDarkPreview ? '#F8FAFC' : '#0F2850'} />
            </Pressable>
            <View style={styles.topBarTitleCol}>
              <Text style={[styles.topBarTitle, isDarkPreview && styles.textLight]}>
                Pengaturan (Settings)
              </Text>
              <Text style={[styles.topBarSub, isDarkPreview && styles.textMutedDark]}>
                Week 11 • Task 01 • Global State Sync
              </Text>
            </View>
          </View>

          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* =============================================================== */}
            {/* [WEEK 11 - TASK 01] KARTU DATA PENGGUNA DARI GLOBAL STATE       */}
            {/* Menampilkan nilai persis sama dengan halaman Home & Profile     */}
            {/* =============================================================== */}
            <View style={[styles.card, isDarkPreview && styles.cardDark]}>
              <View style={styles.cardBadgeRow}>
                <View style={styles.taskBadge}>
                  <Text style={styles.taskBadgeText}>GLOBAL STATE • SINGLE SOURCE OF TRUTH</Text>
                </View>
                <View style={styles.statusPill}>
                  <Text style={styles.statusPillText}>{isLoggedIn ? 'AKTIF' : 'BELUM LOGIN'}</Text>
                </View>
              </View>

              <View style={styles.accountRow}>
                {user?.profileImageUri ? (
                  <Image source={{ uri: user.profileImageUri }} style={styles.avatarImage} />
                ) : (
                  <View style={styles.avatarFallback}>
                    <Text style={styles.avatarFallbackText}>{initials || 'MH'}</Text>
                  </View>
                )}
                <View style={styles.accountTextCol}>
                  <Text style={[styles.accountName, isDarkPreview && styles.textLight]}>
                    {user?.nama || 'Belum Login'}
                  </Text>
                  <Text style={[styles.accountMeta, isDarkPreview && styles.textMutedDark]}>
                    NIM: {user?.nim || '-'}
                  </Text>
                  <Text style={[styles.accountMeta, isDarkPreview && styles.textMutedDark]}>
                    {user?.jurusan || '-'} • {user?.semester || '-'}
                  </Text>
                  <Text style={[styles.accountEmail, isDarkPreview && styles.textMutedDark]}>
                    {user?.email || '-'}
                  </Text>
                </View>
              </View>

              <View style={[styles.syncInfoBox, isDarkPreview && styles.syncInfoBoxDark]}>
                <Text style={[styles.syncInfoText, isDarkPreview && styles.textMutedDark]}>
                  {lastProfileUpdatedAt
                    ? `Terakhir disinkronkan pada pukul ${lastProfileUpdatedAt}.`
                    : 'Data di atas dibaca langsung dari AuthContext (Global State) yang sama dengan Beranda dan Profil.'}
                </Text>
              </View>
            </View>

            {/* =============================================================== */}
            {/* [WEEK 11 - TASK 01] UBAH PROFIL DARI SETTINGS (UJI SINKRONISASI)*/}
            {/* =============================================================== */}
            <View style={[styles.card, isDarkPreview && styles.cardDark]}>
              <Text style={[styles.sectionTitle, isDarkPreview && styles.textLight]}>
                Ubah Data Profil (Global State)
              </Text>
              <Text style={[styles.sectionSub, isDarkPreview && styles.textMutedDark]}>
                Perubahan dari sini akan langsung tercermin di halaman Beranda (Home) dan Profil.
              </Text>

              <Text style={[styles.fieldLabel, isDarkPreview && styles.textMutedDark]}>
                Nama Pengguna
              </Text>
              <TextInput
                style={[styles.input, isDarkPreview && styles.inputDark]}
                value={quickName}
                onChangeText={setQuickName}
                placeholder="Masukkan nama pengguna"
                placeholderTextColor="#94A3B8"
              />

              <Text style={[styles.fieldLabel, isDarkPreview && styles.textMutedDark]}>
                Program Studi
              </Text>
              <TextInput
                style={[styles.input, isDarkPreview && styles.inputDark]}
                value={quickJurusan}
                onChangeText={setQuickJurusan}
                placeholder="Contoh: S1 Informatika"
                placeholderTextColor="#94A3B8"
              />

              <Text style={[styles.fieldLabel, isDarkPreview && styles.textMutedDark]}>
                Semester
              </Text>
              <TextInput
                style={[styles.input, isDarkPreview && styles.inputDark]}
                value={quickSemester}
                onChangeText={setQuickSemester}
                placeholder="Contoh: Semester 5"
                placeholderTextColor="#94A3B8"
              />

              <Pressable
                style={styles.primaryBtn}
                onPress={handleSaveFromSettings}
                accessibilityRole="button"
                accessibilityLabel="Simpan Perubahan Profil Global"
              >
                <Text style={styles.primaryBtnText}>Simpan & Sinkronkan ke Semua Halaman</Text>
              </Pressable>
            </View>

            {/* =============================================================== */}
            {/* [WEEK 11 - TASK 01] PREFERENSI GLOBAL APLIKASI                  */}
            {/* =============================================================== */}
            <View style={[styles.card, isDarkPreview && styles.cardDark]}>
              <Text style={[styles.sectionTitle, isDarkPreview && styles.textLight]}>
                Preferensi Aplikasi (Global State)
              </Text>
              <Text style={[styles.sectionSub, isDarkPreview && styles.textMutedDark]}>
                Preferensi ini tersimpan di Global State dan dibaca oleh Beranda, Profil, dan Pengaturan.
              </Text>

              <Text style={[styles.fieldLabel, isDarkPreview && styles.textMutedDark]}>
                Mode Tema
              </Text>
              <View style={styles.themeToggleRow}>
                {(['Terang', 'Gelap'] as AppThemePreference[]).map((option) => {
                  const selected = preferences.theme === option;
                  return (
                    <Pressable
                      key={option}
                      style={[
                        styles.themeOptionBtn,
                        isDarkPreview && styles.themeOptionBtnDark,
                        selected && styles.themeOptionBtnSelected,
                      ]}
                      onPress={() => handleSelectTheme(option)}
                    >
                      <Text
                        style={[
                          styles.themeOptionText,
                          isDarkPreview && styles.textLight,
                          selected && styles.themeOptionTextSelected,
                        ]}
                      >
                        {option === 'Terang' ? '☀️ Terang' : '🌙 Gelap'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.switchRow, isDarkPreview && styles.switchRowDark]}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.switchTitle, isDarkPreview && styles.textLight]}>
                    Notifikasi Akademik
                  </Text>
                  <Text style={[styles.switchSub, isDarkPreview && styles.textMutedDark]}>
                    Status saat ini: {preferences.notificationsEnabled ? 'Aktif' : 'Nonaktif'}
                  </Text>
                </View>
                <Switch
                  value={preferences.notificationsEnabled}
                  onValueChange={(value) => updatePreferences({ notificationsEnabled: value })}
                  trackColor={{ false: '#CBD5E1', true: '#0284C7' }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>

            {/* =============================================================== */}
            {/* TOMBOL NAVIGASI CEPAT UNTUK VERIFIKASI DEMO TASK 01             */}
            {/* =============================================================== */}
            <View style={[styles.card, isDarkPreview && styles.cardDark]}>
              <Text style={[styles.sectionTitle, isDarkPreview && styles.textLight]}>
                Verifikasi Sinkronisasi Lintas Halaman
              </Text>
              <View style={styles.quickNavRow}>
                <Pressable
                  style={styles.quickNavBtn}
                  onPress={() =>
                    router.navigate({
                      pathname: '/dashboard',
                      params: { tab: 'beranda' },
                    })
                  }
                >
                  <Text style={styles.quickNavBtnText}>🏠 Cek di Beranda</Text>
                </Pressable>
                <Pressable
                  style={[styles.quickNavBtn, styles.quickNavBtnOutline]}
                  onPress={() =>
                    router.navigate({
                      pathname: '/dashboard',
                      params: { tab: 'profil' },
                    })
                  }
                >
                  <Text style={styles.quickNavBtnOutlineText}>👤 Cek di Profil</Text>
                </Pressable>
              </View>
            </View>

            {/* Tombol Keluar Akun */}
            <Pressable style={styles.logoutBtn} onPress={handleLogout}>
              <Text style={styles.logoutBtnText}>Keluar Akun</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  outerContainerDark: {
    backgroundColor: '#0B1324',
  },
  screenWrapper: {
    flex: 1,
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#F8FAFC',
  },
  screenWrapperDark: {
    backgroundColor: '#0F172A',
  },
  safeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  topBarDark: {
    backgroundColor: '#1E293B',
    borderBottomColor: '#334155',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnDark: {
    backgroundColor: '#334155',
  },
  topBarTitleCol: {
    flex: 1,
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F2850',
  },
  topBarSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Platform.select({
      ios: {
        shadowColor: '#0F2850',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: '0 2px 10px rgba(15, 40, 80, 0.05)',
      },
    }),
  },
  cardDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  cardBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  taskBadge: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  taskBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#0369A1',
    letterSpacing: 0.4,
  },
  statusPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  statusPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#15803D',
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#E2E8F0',
  },
  avatarFallback: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#0F2850',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  accountTextCol: {
    flex: 1,
  },
  accountName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 2,
  },
  accountMeta: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
  },
  accountEmail: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  syncInfoBox: {
    marginTop: 14,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  syncInfoBoxDark: {
    backgroundColor: '#0F172A',
    borderColor: '#334155',
  },
  syncInfoText: {
    fontSize: 11.5,
    color: '#475569',
    lineHeight: 17,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F2850',
    marginBottom: 4,
  },
  sectionSub: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
    marginBottom: 12,
  },
  inputDark: {
    backgroundColor: '#0F172A',
    borderColor: '#475569',
    color: '#F8FAFC',
  },
  primaryBtn: {
    backgroundColor: '#0F2850',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  themeToggleRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  themeOptionBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  themeOptionBtnDark: {
    backgroundColor: '#0F172A',
    borderColor: '#475569',
  },
  themeOptionBtnSelected: {
    backgroundColor: '#0F2850',
    borderColor: '#0F2850',
  },
  themeOptionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  themeOptionTextSelected: {
    color: '#FFFFFF',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  switchRowDark: {
    borderTopColor: '#334155',
  },
  switchTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  switchSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  quickNavRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  quickNavBtn: {
    flex: 1,
    backgroundColor: '#0284C7',
    borderRadius: 11,
    paddingVertical: 11,
    alignItems: 'center',
  },
  quickNavBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  quickNavBtnOutline: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  quickNavBtnOutlineText: {
    color: '#0F2850',
    fontSize: 12.5,
    fontWeight: '700',
  },
  logoutBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    paddingVertical: 13,
    alignItems: 'center',
  },
  logoutBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  textLight: {
    color: '#F8FAFC',
  },
  textMutedDark: {
    color: '#94A3B8',
  },
});
