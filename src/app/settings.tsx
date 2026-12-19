/**
 * =========================================================================
 * [WEEK 11 - TASK 01] : HALAMAN PENGATURAN (SETTINGS) - GLOBAL STATE SYNC
 * [WEEK 12 - TASK 02] : IMPLEMENT PERSISTENCE (ASYNCSTORAGE)
 * [WEEK 12 - TASK 03] : HANDLE APP LIFECYCLE (REACT NATIVE APPSTATE)
 * =========================================================================
 * Halaman Settings yang membaca dan memperbarui data pengguna & preferensi
 * dari sumber Global State tunggal (AuthContext / Context API) serta
 * mempertahankannya menggunakan AsyncStorage agar nilai tetap pulih setelah
 * aplikasi ditutup dan dibuka kembali (Hydration & Rehydration).
 *
 * Konsistensi lintas halaman (Task 01):
 * - Home / Beranda (src/app/dashboard.tsx)
 * - Profile / Profil (src/app/dashboard.tsx)
 * - Settings / Pengaturan (src/app/settings.tsx)
 *
 * Persistensi data (Task 02):
 * - Persistent State: Profil non-sensitif, Mode Tema, Notifikasi Akademik,
 *   dan Filter Kesulitan Catatan Default.
 * - Temporary State (tidak disimpan): Teks pencarian & status modal.
 * =========================================================================
 */

import { Image as ExpoImage } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import PerformanceMonitorCard from '../components/PerformanceMonitorCard';
import {
  AppThemePreference,
  DifficultyFilterPreference,
  useAuth,
} from '../context/AuthContext';
import { OPTIMIZED_IMAGE_CACHE_POLICY } from '../utils/imageOptimizer';

const DIFFICULTY_OPTIONS: { value: DifficultyFilterPreference; label: string }[] = [
  { value: 'semua', label: 'Semua' },
  { value: 'dasar', label: 'Dasar' },
  { value: 'menengah', label: 'Menengah' },
  { value: 'sulit', label: 'Sulit' },
  { value: 'eksklusif', label: 'Eksklusif' },
];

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

  // [WEEK 11 - TASK 01 & WEEK 12 - TASK 02] Global State + AsyncStorage Persistence
  const {
    user,
    isLoggedIn,
    preferences,
    lastProfileUpdatedAt,
    isHydrated,
    hydrationStatus,
    hasPersistedData,
    lastPersistedAt,
    appState,
    previousAppState,
    lastBackgroundAt,
    lastForegroundAt,
    backgroundCount,
    lastLifecycleAction,
    lifecycleEvents,
    isLifecycleListenerActive,
    updateUserProfile,
    updatePreferences,
    persistStateNow,
    rehydrateFromStorage,
    clearPersistedState,
    logout,
  } = useAuth();

  // Local state (temporary UI state) untuk input form edit cepat di halaman Settings.
  // Menggunakan syncKey agar field otomatis ter-reset mengikuti Global State saat user berubah/rehydrate.
  const userSyncKey = `${user?.nama ?? ''}|${user?.jurusan ?? ''}|${user?.semester ?? ''}`;
  const [draftProfile, setDraftProfile] = useState<{
    syncKey: string;
    nama: string;
    jurusan: string;
    semester: string;
  } | null>(null);
  const [isStorageBusy, setIsStorageBusy] = useState(false);

  const isDraftActive = draftProfile?.syncKey === userSyncKey;
  const quickName = isDraftActive ? draftProfile.nama : (user?.nama ?? '');
  const quickJurusan = isDraftActive ? draftProfile.jurusan : (user?.jurusan ?? '');
  const quickSemester = isDraftActive ? draftProfile.semester : (user?.semester ?? '');

  const updateDraftField = (field: 'nama' | 'jurusan' | 'semester', value: string) => {
    setDraftProfile({
      syncKey: userSyncKey,
      nama: field === 'nama' ? value : quickName,
      jurusan: field === 'jurusan' ? value : quickJurusan,
      semester: field === 'semester' ? value : quickSemester,
    });
  };

  const handleSaveFromSettings = () => {
    const trimmed = quickName.trim();
    if (!trimmed) {
      Alert.alert('Nama Tidak Boleh Kosong', 'Masukkan nama pengguna terlebih dahulu.');
      return;
    }

    // [TASK 01 + TASK 02] Perbarui Global State sekaligus simpan ke AsyncStorage
    updateUserProfile({
      nama: trimmed,
      jurusan: quickJurusan.trim() || user?.jurusan || 'S1 Informatika',
      semester: quickSemester.trim() || user?.semester || 'Semester 5',
    });

    Alert.alert(
      'Profil Disimpan & Tersinkronisasi ✓',
      `Data pengguna diperbarui menjadi "${trimmed}" dan langsung disimpan ke AsyncStorage.\n\nNilai ini akan tetap pulih meskipun aplikasi ditutup dan dibuka kembali.`
    );
  };

  const handleSelectTheme = useCallback(
    (theme: AppThemePreference) => {
      // [TASK 01 + TASK 02] Update preferensi tema pada Global State & AsyncStorage
      updatePreferences({ theme });
    },
    [updatePreferences]
  );

  const handleSelectDifficultyFilter = useCallback(
    (defaultDifficultyFilter: DifficultyFilterPreference) => {
      // [TASK 02] Simpan preferensi filter kesulitan catatan default ke AsyncStorage
      updatePreferences({ defaultDifficultyFilter });
    },
    [updatePreferences]
  );

  const handleToggleNotifications = useCallback(
    (value: boolean) => {
      updatePreferences({ notificationsEnabled: value });
    },
    [updatePreferences]
  );

  const handleManualPersist = async () => {
    setIsStorageBusy(true);
    const ok = await persistStateNow();
    setIsStorageBusy(false);

    if (ok) {
      Alert.alert(
        'State Tersimpan di AsyncStorage ✓',
        `Data yang dipertahankan:\n• Nama: ${user?.nama || '-'}\n• Tema: ${preferences.theme}\n• Notifikasi Akademik: ${preferences.notificationsEnabled ? 'Aktif' : 'Nonaktif'}\n• Filter Catatan: ${preferences.defaultDifficultyFilter.toUpperCase()}\n\nUji Task 02: tutup aplikasi sepenuhnya lalu buka kembali untuk memastikan seluruh nilai ini dipulihkan.`
      );
    } else {
      Alert.alert('Gagal Menyimpan', 'Terjadi kesalahan saat menulis ke AsyncStorage.');
    }
  };

  const handleRehydrateCheck = async () => {
    setIsStorageBusy(true);
    const found = await rehydrateFromStorage();
    setIsStorageBusy(false);

    if (found) {
      Alert.alert(
        'Rehydration Berhasil ✓',
        'Data profil dan preferensi berhasil dimuat ulang dari AsyncStorage dan dipulihkan ke UI.'
      );
    } else {
      Alert.alert(
        'Belum Ada Simpanan',
        'AsyncStorage belum memiliki data persisten. Ubah profil/preferensi lalu tekan Simpan State.'
      );
    }
  };

  const handleClearPersisted = () => {
    Alert.alert(
      'Hapus Simpanan AsyncStorage?',
      'Preferensi (tema, notifikasi, filter catatan) dan data profil tersimpan akan dikembalikan ke nilai default.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus Simpanan',
          style: 'destructive',
          onPress: async () => {
            setIsStorageBusy(true);
            await clearPersistedState();
            setIsStorageBusy(false);
            Alert.alert(
              'Simpanan Dihapus',
              'Data persisten di AsyncStorage telah dihapus dan dikembalikan ke nilai default.'
            );
          },
        },
      ]
    );
  };

  const handleLogout = () => {
    logout();
    router.replace('/login');
  };

  const isDarkPreview = preferences.theme === 'Gelap';
  const initials = useMemo(
    () =>
      (user?.nama || 'M')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || '')
        .join(''),
    [user?.nama]
  );

  const persistenceBadgeLabel = !isHydrated
    ? 'MEMUAT...'
    : hydrationStatus === 'restored'
      ? 'DIPULIHKAN DARI STORAGE'
      : hasPersistedData
        ? 'TERSIMPAN'
        : 'NILAI DEFAULT';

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
                Sprint 10–11 • Global State, Persistence, Lifecycle & Performance
              </Text>
            </View>
          </View>

          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* =============================================================== */}
            {/* [TASK 01] KARTU DATA PENGGUNA DARI GLOBAL STATE                 */}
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
                  <ExpoImage
                    source={{ uri: user.profileImageUri }}
                    style={styles.avatarImage}
                    contentFit="cover"
                    cachePolicy={OPTIMIZED_IMAGE_CACHE_POLICY}
                    transition={150}
                  />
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
                    : 'Data di atas dibaca dari AuthContext (Global State) dan otomatis dipertahankan di AsyncStorage.'}
                </Text>
              </View>
            </View>

            {/* =============================================================== */}
            {/* [TASK 01 + TASK 02] UBAH PROFIL DARI SETTINGS                   */}
            {/* =============================================================== */}
            <View style={[styles.card, isDarkPreview && styles.cardDark]}>
              <Text style={[styles.sectionTitle, isDarkPreview && styles.textLight]}>
                Ubah Data Profil (Global State & Persisten)
              </Text>
              <Text style={[styles.sectionSub, isDarkPreview && styles.textMutedDark]}>
                Perubahan langsung sinkron ke Beranda & Profil serta tersimpan di AsyncStorage.
              </Text>

              <Text style={[styles.fieldLabel, isDarkPreview && styles.textMutedDark]}>
                Nama Pengguna
              </Text>
              <TextInput
                style={[styles.input, isDarkPreview && styles.inputDark]}
                value={quickName}
                onChangeText={(val) => updateDraftField('nama', val)}
                placeholder="Masukkan nama pengguna"
                placeholderTextColor="#94A3B8"
              />

              <Text style={[styles.fieldLabel, isDarkPreview && styles.textMutedDark]}>
                Program Studi
              </Text>
              <TextInput
                style={[styles.input, isDarkPreview && styles.inputDark]}
                value={quickJurusan}
                onChangeText={(val) => updateDraftField('jurusan', val)}
                placeholder="Contoh: S1 Informatika"
                placeholderTextColor="#94A3B8"
              />

              <Text style={[styles.fieldLabel, isDarkPreview && styles.textMutedDark]}>
                Semester
              </Text>
              <TextInput
                style={[styles.input, isDarkPreview && styles.inputDark]}
                value={quickSemester}
                onChangeText={(val) => updateDraftField('semester', val)}
                placeholder="Contoh: Semester 5"
                placeholderTextColor="#94A3B8"
              />

              <Pressable
                style={styles.primaryBtn}
                onPress={handleSaveFromSettings}
                accessibilityRole="button"
                accessibilityLabel="Simpan Perubahan Profil Global"
              >
                <Text style={styles.primaryBtnText}>Simpan & Pertahankan ke Semua Halaman</Text>
              </Pressable>
            </View>

            {/* =============================================================== */}
            {/* [TASK 02] PREFERENSI APLIKASI (PERSISTENT STATE - ASYNCSTORAGE) */}
            {/* =============================================================== */}
            <View style={[styles.card, isDarkPreview && styles.cardDark]}>
              <View style={styles.cardBadgeRow}>
                <View style={styles.persistBadge}>
                  <Text style={styles.persistBadgeText}>TASK 02 • ASYNCSTORAGE PERSISTENCE</Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    !hasPersistedData && styles.statusPillNeutral,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      !hasPersistedData && styles.statusPillTextNeutral,
                    ]}
                  >
                    {persistenceBadgeLabel}
                  </Text>
                </View>
              </View>

              <Text style={[styles.sectionTitle, isDarkPreview && styles.textLight]}>
                Preferensi Aplikasi SIMAK
              </Text>
              <Text style={[styles.sectionSub, isDarkPreview && styles.textMutedDark]}>
                Seluruh preferensi di bawah otomatis disimpan ke AsyncStorage dan dipulihkan saat aplikasi dimulai kembali (Hydration & Rehydration).
              </Text>

              <Text style={[styles.fieldLabel, isDarkPreview && styles.textMutedDark]}>
                Mode Tema Tampilan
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

              <Text style={[styles.fieldLabel, isDarkPreview && styles.textMutedDark]}>
                Filter Kesulitan Catatan Default (Beranda)
              </Text>
              <View style={styles.chipWrapRow}>
                {DIFFICULTY_OPTIONS.map((opt) => {
                  const selected = preferences.defaultDifficultyFilter === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      style={[
                        styles.filterChipBtn,
                        isDarkPreview && styles.filterChipBtnDark,
                        selected && styles.filterChipBtnSelected,
                      ]}
                      onPress={() => handleSelectDifficultyFilter(opt.value)}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          isDarkPreview && styles.textLight,
                          selected && styles.filterChipTextSelected,
                        ]}
                      >
                        {opt.label}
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
                    Status tersimpan: {preferences.notificationsEnabled ? 'Aktif' : 'Nonaktif'}
                  </Text>
                </View>
                <Switch
                  value={preferences.notificationsEnabled}
                  onValueChange={handleToggleNotifications}
                  trackColor={{ false: '#CBD5E1', true: '#0284C7' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {/* Status & Kontrol AsyncStorage untuk Verifikasi Demo Task 02 */}
              <View style={[styles.persistencePanel, isDarkPreview && styles.persistencePanelDark]}>
                <Text style={[styles.persistencePanelTitle, isDarkPreview && styles.textLight]}>
                  Status Penyimpanan Lokal (AsyncStorage)
                </Text>
                <Text style={[styles.persistencePanelMeta, isDarkPreview && styles.textMutedDark]}>
                  {lastPersistedAt
                    ? `Terakhir disimpan: pukul ${lastPersistedAt}`
                    : 'Belum ada penyimpanan manual/perubahan tersimpan.'}
                </Text>
                <Text style={[styles.persistencePanelHint, isDarkPreview && styles.textMutedDark]}>
                  • Persistent: Profil non-sensitif, Tema ({preferences.theme}), Notifikasi ({preferences.notificationsEnabled ? 'Aktif' : 'Nonaktif'}), Filter ({preferences.defaultDifficultyFilter}).
                  {'\n'}• Temporary (tidak disimpan): Teks pencarian & modal terbuka.
                </Text>

                {isStorageBusy ? (
                  <View style={styles.busyRow}>
                    <ActivityIndicator size="small" color="#0284C7" />
                    <Text style={[styles.persistencePanelMeta, isDarkPreview && styles.textMutedDark]}>
                      Memproses AsyncStorage...
                    </Text>
                  </View>
                ) : (
                  <View style={styles.persistenceBtnCol}>
                    <Pressable
                      style={styles.persistPrimaryBtn}
                      onPress={handleManualPersist}
                      accessibilityRole="button"
                      accessibilityLabel="Simpan State ke AsyncStorage"
                    >
                      <Text style={styles.persistPrimaryBtnText}>💾 Simpan State ke AsyncStorage</Text>
                    </Pressable>
                    <View style={styles.persistenceSecondaryRow}>
                      <Pressable
                        style={[
                          styles.persistSecondaryBtn,
                          isDarkPreview && styles.persistSecondaryBtnDark,
                        ]}
                        onPress={handleRehydrateCheck}
                      >
                        <Text
                          style={[
                            styles.persistSecondaryBtnText,
                            isDarkPreview && styles.textLight,
                          ]}
                        >
                          🔄 Muat Ulang (Rehydrate)
                        </Text>
                      </Pressable>
                      <Pressable
                        style={styles.persistDangerBtn}
                        onPress={handleClearPersisted}
                      >
                        <Text style={styles.persistDangerBtnText}>🗑️ Hapus Simpanan</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            </View>

            {/* =============================================================== */}
            {/* [TASK 03] APP LIFECYCLE MONITOR (REACT NATIVE APPSTATE)         */}
            {/* =============================================================== */}
            <View style={[styles.card, isDarkPreview && styles.cardDark]}>
              <View style={styles.cardBadgeRow}>
                <View style={styles.lifecycleBadge}>
                  <Text style={styles.lifecycleBadgeText}>TASK 03 • APP LIFECYCLE (APPSTATE)</Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    appState === 'inactive' && styles.statusPillWarn,
                    appState === 'background' && styles.statusPillNeutral,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      appState === 'inactive' && styles.statusPillTextWarn,
                      appState === 'background' && styles.statusPillTextNeutral,
                    ]}
                  >
                    {appState.toUpperCase()}
                  </Text>
                </View>
              </View>

              <Text style={[styles.sectionTitle, isDarkPreview && styles.textLight]}>
                Status Foreground & Background SIMAK
              </Text>
              <Text style={[styles.sectionSub, isDarkPreview && styles.textMutedDark]}>
                SIMAK mendeteksi transisi AppState untuk menyimpan state & draft unggah saat ke background, menjeda sensor, lalu memulihkan konsistensi UI saat kembali aktif.
              </Text>

              <View style={styles.lifecycleMetricsRow}>
                <View style={[styles.lifecycleMetricBox, isDarkPreview && styles.lifecycleMetricBoxDark]}>
                  <Text style={[styles.lifecycleMetricLabel, isDarkPreview && styles.textMutedDark]}>
                    Status Aktif
                  </Text>
                  <Text style={[styles.lifecycleMetricValue, isDarkPreview && styles.textLight]}>
                    {appState.toUpperCase()}
                  </Text>
                  <Text style={[styles.lifecycleMetricSub, isDarkPreview && styles.textMutedDark]}>
                    Prev: {previousAppState}
                  </Text>
                </View>

                <View style={[styles.lifecycleMetricBox, isDarkPreview && styles.lifecycleMetricBoxDark]}>
                  <Text style={[styles.lifecycleMetricLabel, isDarkPreview && styles.textMutedDark]}>
                    Background
                  </Text>
                  <Text style={[styles.lifecycleMetricValue, isDarkPreview && styles.textLight]}>
                    {backgroundCount}x
                  </Text>
                  <Text style={[styles.lifecycleMetricSub, isDarkPreview && styles.textMutedDark]}>
                    {lastBackgroundAt ?? 'Belum ada'}
                  </Text>
                </View>

                <View style={[styles.lifecycleMetricBox, isDarkPreview && styles.lifecycleMetricBoxDark]}>
                  <Text style={[styles.lifecycleMetricLabel, isDarkPreview && styles.textMutedDark]}>
                    Foreground
                  </Text>
                  <Text style={[styles.lifecycleMetricValue, isDarkPreview && styles.textLight]}>
                    {lastForegroundAt ?? '-'}
                  </Text>
                  <Text style={[styles.lifecycleMetricSub, isDarkPreview && styles.textMutedDark]}>
                    Kembali aktif
                  </Text>
                </View>
              </View>

              <View style={[styles.persistencePanel, isDarkPreview && styles.persistencePanelDark]}>
                <Text style={[styles.persistencePanelTitle, isDarkPreview && styles.textLight]}>
                  Listener & Cleanup AppState
                </Text>
                <Text style={[styles.persistencePanelMeta, isDarkPreview && styles.textMutedDark]}>
                  Listener: {isLifecycleListenerActive ? 'Aktif (AppState.addEventListener)' : 'Nonaktif'} • Cleanup: subscription.remove()
                </Text>
                <Text style={[styles.persistencePanelHint, isDarkPreview && styles.textMutedDark]}>
                  Aksi terakhir: {lastLifecycleAction}
                </Text>

                {lifecycleEvents.length > 0 ? (
                  <View style={styles.lifecycleLogList}>
                    {lifecycleEvents.slice(0, 4).map((entry) => (
                      <View
                        key={entry.id}
                        style={[styles.lifecycleLogItem, isDarkPreview && styles.lifecycleLogItemDark]}
                      >
                        <View style={styles.lifecycleLogTop}>
                          <Text style={styles.lifecycleLogTransition}>
                            {entry.from} → {entry.to}
                          </Text>
                          <Text style={[styles.lifecycleLogTime, isDarkPreview && styles.textMutedDark]}>
                            {entry.timestamp}
                          </Text>
                        </View>
                        <Text style={[styles.lifecycleLogAction, isDarkPreview && styles.textMutedDark]}>
                          {entry.action}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={[styles.persistencePanelHint, isDarkPreview && styles.textMutedDark]}>
                    Uji Task 03: Pindah ke aplikasi lain (mis. WhatsApp) atau minimize SIMAK lalu kembali ke aplikasi untuk melihat transisi tercatat otomatis.
                  </Text>
                )}
              </View>
            </View>

            {/* =============================================================== */}
            {/* [WEEK 13 - TASK 01] PERFORMANCE MONITOR & CACHE OPTIMIZATION    */}
            {/* =============================================================== */}
            <PerformanceMonitorCard isDark={isDarkPreview} />

            {/* =============================================================== */}
            {/* TOMBOL NAVIGASI CEPAT UNTUK VERIFIKASI DEMO TASK 01 - TASK 03   */}
            {/* =============================================================== */}
            <View style={[styles.card, isDarkPreview && styles.cardDark]}>
              <Text style={[styles.sectionTitle, isDarkPreview && styles.textLight]}>
                Verifikasi Sinkronisasi & Pemulihan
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
    flexWrap: 'wrap',
    gap: 6,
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
  persistBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  persistBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.4,
  },
  lifecycleBadge: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  lifecycleBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#6D28D9',
    letterSpacing: 0.4,
  },
  statusPillWarn: {
    backgroundColor: '#FEF3C7',
  },
  statusPillTextWarn: {
    color: '#B45309',
  },
  lifecycleMetricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  lifecycleMetricBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
  },
  lifecycleMetricBoxDark: {
    backgroundColor: '#0F172A',
    borderColor: '#334155',
  },
  lifecycleMetricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  lifecycleMetricValue: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F2850',
    marginTop: 3,
  },
  lifecycleMetricSub: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  lifecycleLogList: {
    gap: 6,
    marginTop: 4,
  },
  lifecycleLogItem: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 9,
  },
  lifecycleLogItemDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  lifecycleLogTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  lifecycleLogTransition: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0284C7',
  },
  lifecycleLogTime: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#64748B',
  },
  lifecycleLogAction: {
    fontSize: 11,
    color: '#475569',
    lineHeight: 16,
  },
  statusPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  statusPillNeutral: {
    backgroundColor: '#E2E8F0',
  },
  statusPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#15803D',
  },
  statusPillTextNeutral: {
    color: '#475569',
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
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  filterChipBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#F8FAFC',
  },
  filterChipBtnDark: {
    backgroundColor: '#0F172A',
    borderColor: '#475569',
  },
  filterChipBtnSelected: {
    backgroundColor: '#0284C7',
    borderColor: '#0284C7',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  filterChipTextSelected: {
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
    color: '#0F2850',
  },
  switchSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  persistencePanel: {
    marginTop: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  persistencePanelDark: {
    backgroundColor: '#0F172A',
    borderColor: '#334155',
  },
  persistencePanelTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F2850',
  },
  persistencePanelMeta: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
  },
  persistencePanelHint: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 16.5,
    marginBottom: 4,
  },
  busyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  persistenceBtnCol: {
    gap: 8,
    marginTop: 2,
  },
  persistPrimaryBtn: {
    backgroundColor: '#0284C7',
    borderRadius: 11,
    paddingVertical: 11,
    alignItems: 'center',
  },
  persistPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  persistenceSecondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  persistSecondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  persistSecondaryBtnDark: {
    backgroundColor: '#1E293B',
    borderColor: '#475569',
  },
  persistSecondaryBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0F2850',
  },
  persistDangerBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  persistDangerBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#DC2626',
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
