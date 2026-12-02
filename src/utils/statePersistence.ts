/**
 * =========================================================================
 * [WEEK 12 - TASK 02] : STATE PERSISTENCE HELPER (ASYNCSTORAGE)
 * =========================================================================
 * Mengelola penyimpanan persisten (key-value lokal) menggunakan AsyncStorage
 * untuk aplikasi SIMAK agar data penting & preferensi pengguna tetap pulih
 * setelah aplikasi ditutup dan dibuka kembali (Hydration & Rehydration).
 *
 * Pemisahan Cakupan Data (Slide 6 - Persistence):
 * 1. PERSISTENT STATE (disimpan di AsyncStorage):
 *    - Data profil pengguna non-sensitif (nama, nim, jurusan, semester, email, avatar)
 *    - Preferensi aplikasi (mode tema Terang/Gelap, notifikasi akademik,
 *      filter kesulitan catatan default di Beranda)
 *    - Metadata waktu terakhir penyimpanan
 * 2. TEMPORARY STATE (TIDAK disimpan di AsyncStorage):
 *    - Teks pencarian sementara (searchQuery / courseSearchQuery)
 *    - Status modal terbuka/tertutup
 * 3. KEAMANAN:
 *    - Password / passwordHash dan rahasia sensitif TIDAK pernah disimpan di sini.
 * =========================================================================
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export type PersistedThemePreference = 'Terang' | 'Gelap';
export type PersistedDifficultyFilter =
  | 'semua'
  | 'dasar'
  | 'menengah'
  | 'sulit'
  | 'eksklusif';

export interface PersistedUserProfile {
  nama: string;
  nim: string;
  semester: string;
  jurusan: string;
  email: string;
  profileImageUri?: string;
}

export interface PersistedUserPreferences {
  theme: PersistedThemePreference;
  notificationsEnabled: boolean;
  defaultDifficultyFilter: PersistedDifficultyFilter;
}

interface PersistedProfileRecord {
  profile: PersistedUserProfile;
  lastProfileUpdatedAt: string | null;
}

interface PersistedMetaRecord {
  lastPersistedAt: string | null;
  schemaVersion: number;
}

export interface PersistedUploadDraft {
  judulCatatan: string;
  mataKuliah: string;
  semester: string;
  tingkatKesulitan: string;
  deskripsi: string;
  savedAt: string;
}

export interface HydratedAppState {
  profile: PersistedUserProfile | null;
  preferences: PersistedUserPreferences | null;
  lastProfileUpdatedAt: string | null;
  lastPersistedAt: string | null;
  hasPersistedData: boolean;
  hasActiveSession: boolean;
}

// Kunci AsyncStorage khusus Task 02 State Persistence
export const STORAGE_KEYS = {
  USER_PROFILE: '@simak:persisted_user_profile',
  USER_PREFERENCES: '@simak:persisted_preferences',
  PERSISTENCE_META: '@simak:persisted_meta',
  // [WEEK 12 - TASK 03] Draft unggah catatan yang otomatis disimpan saat aplikasi ke background
  UPLOAD_DRAFT: '@simak:upload_draft',
  // Kunci sesi/legacy yang sudah digunakan di modul login & dashboard sebelumnya
  LEGACY_TOKEN: 'user_token',
  LEGACY_NIM: 'user_nim',
  LEGACY_NAMA: 'user_nama',
  LEGACY_AVATAR: 'profile_avatar_uri',
} as const;

const SCHEMA_VERSION = 1;

const VALID_THEMES: PersistedThemePreference[] = ['Terang', 'Gelap'];
const VALID_DIFFICULTIES: PersistedDifficultyFilter[] = [
  'semua',
  'dasar',
  'menengah',
  'sulit',
  'eksklusif',
];

export function formatPersistenceTimestamp(date: Date = new Date()): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function isValidTheme(value: unknown): value is PersistedThemePreference {
  return typeof value === 'string' && VALID_THEMES.includes(value as PersistedThemePreference);
}

function isValidDifficulty(value: unknown): value is PersistedDifficultyFilter {
  return (
    typeof value === 'string' &&
    VALID_DIFFICULTIES.includes(value as PersistedDifficultyFilter)
  );
}

function sanitizeProfile(raw: unknown): PersistedUserProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.nama !== 'string' ||
    typeof candidate.nim !== 'string' ||
    typeof candidate.semester !== 'string' ||
    typeof candidate.jurusan !== 'string' ||
    typeof candidate.email !== 'string'
  ) {
    return null;
  }

  return {
    nama: candidate.nama,
    nim: candidate.nim,
    semester: candidate.semester,
    jurusan: candidate.jurusan,
    email: candidate.email,
    profileImageUri:
      typeof candidate.profileImageUri === 'string' && candidate.profileImageUri.length > 0
        ? candidate.profileImageUri
        : undefined,
  };
}

function sanitizePreferences(raw: unknown): PersistedUserPreferences | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;

  return {
    theme: isValidTheme(candidate.theme) ? candidate.theme : 'Terang',
    notificationsEnabled:
      typeof candidate.notificationsEnabled === 'boolean'
        ? candidate.notificationsEnabled
        : true,
    defaultDifficultyFilter: isValidDifficulty(candidate.defaultDifficultyFilter)
      ? candidate.defaultDifficultyFilter
      : 'semua',
  };
}

function safeJsonParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Menyimpan profil non-sensitif pengguna ke AsyncStorage.
 */
export async function savePersistedUserProfile(
  profile: PersistedUserProfile,
  lastProfileUpdatedAt: string | null
): Promise<string> {
  const savedAt = formatPersistenceTimestamp();
  const record: PersistedProfileRecord = {
    profile: {
      nama: profile.nama,
      nim: profile.nim,
      semester: profile.semester,
      jurusan: profile.jurusan,
      email: profile.email,
      profileImageUri: profile.profileImageUri,
    },
    lastProfileUpdatedAt,
  };
  const meta: PersistedMetaRecord = {
    lastPersistedAt: savedAt,
    schemaVersion: SCHEMA_VERSION,
  };

  const pairs: [string, string][] = [
    [STORAGE_KEYS.USER_PROFILE, JSON.stringify(record)],
    [STORAGE_KEYS.PERSISTENCE_META, JSON.stringify(meta)],
    [STORAGE_KEYS.LEGACY_NIM, profile.nim],
    [STORAGE_KEYS.LEGACY_NAMA, profile.nama],
  ];

  if (profile.profileImageUri) {
    pairs.push([STORAGE_KEYS.LEGACY_AVATAR, profile.profileImageUri]);
  }

  await AsyncStorage.multiSet(pairs);
  return savedAt;
}

/**
 * Menyimpan preferensi aplikasi SIMAK (tema, notifikasi, filter default) ke AsyncStorage.
 */
export async function savePersistedPreferences(
  preferences: PersistedUserPreferences
): Promise<string> {
  const savedAt = formatPersistenceTimestamp();
  const meta: PersistedMetaRecord = {
    lastPersistedAt: savedAt,
    schemaVersion: SCHEMA_VERSION,
  };

  await AsyncStorage.multiSet([
    [STORAGE_KEYS.USER_PREFERENCES, JSON.stringify(preferences)],
    [STORAGE_KEYS.PERSISTENCE_META, JSON.stringify(meta)],
  ]);

  return savedAt;
}

/**
 * Menyimpan seluruh persistent state (profil + preferensi) sekaligus secara atomik.
 */
export async function saveAllPersistedState(
  profile: PersistedUserProfile | null,
  preferences: PersistedUserPreferences,
  lastProfileUpdatedAt: string | null
): Promise<string> {
  const savedAt = formatPersistenceTimestamp();
  const meta: PersistedMetaRecord = {
    lastPersistedAt: savedAt,
    schemaVersion: SCHEMA_VERSION,
  };

  const pairs: [string, string][] = [
    [STORAGE_KEYS.USER_PREFERENCES, JSON.stringify(preferences)],
    [STORAGE_KEYS.PERSISTENCE_META, JSON.stringify(meta)],
  ];

  if (profile) {
    const record: PersistedProfileRecord = {
      profile: {
        nama: profile.nama,
        nim: profile.nim,
        semester: profile.semester,
        jurusan: profile.jurusan,
        email: profile.email,
        profileImageUri: profile.profileImageUri,
      },
      lastProfileUpdatedAt,
    };
    pairs.push([STORAGE_KEYS.USER_PROFILE, JSON.stringify(record)]);
    pairs.push([STORAGE_KEYS.LEGACY_NIM, profile.nim]);
    pairs.push([STORAGE_KEYS.LEGACY_NAMA, profile.nama]);
    if (profile.profileImageUri) {
      pairs.push([STORAGE_KEYS.LEGACY_AVATAR, profile.profileImageUri]);
    }
  }

  await AsyncStorage.multiSet(pairs);
  return savedAt;
}

/**
 * HYDRATION: Memuat kembali data persisten dari AsyncStorage saat aplikasi dimulai.
 */
export async function hydratePersistedState(): Promise<HydratedAppState> {
  const entries = await AsyncStorage.multiGet([
    STORAGE_KEYS.USER_PROFILE,
    STORAGE_KEYS.USER_PREFERENCES,
    STORAGE_KEYS.PERSISTENCE_META,
    STORAGE_KEYS.LEGACY_TOKEN,
    STORAGE_KEYS.LEGACY_NIM,
    STORAGE_KEYS.LEGACY_NAMA,
    STORAGE_KEYS.LEGACY_AVATAR,
  ]);

  const map = new Map<string, string | null>(entries);

  const rawProfileRecord = safeJsonParse<PersistedProfileRecord>(
    map.get(STORAGE_KEYS.USER_PROFILE) ?? null
  );
  const rawPreferences = safeJsonParse<PersistedUserPreferences>(
    map.get(STORAGE_KEYS.USER_PREFERENCES) ?? null
  );
  const rawMeta = safeJsonParse<PersistedMetaRecord>(
    map.get(STORAGE_KEYS.PERSISTENCE_META) ?? null
  );

  const parsedProfile = rawProfileRecord ? sanitizeProfile(rawProfileRecord.profile) : null;
  const parsedPreferences = rawPreferences ? sanitizePreferences(rawPreferences) : null;

  const legacyToken = map.get(STORAGE_KEYS.LEGACY_TOKEN);
  const legacyAvatar = map.get(STORAGE_KEYS.LEGACY_AVATAR);

  // Gabungkan avatar legacy jika belum ada pada objek profil tersimpan
  const hydratedProfile =
    parsedProfile && !parsedProfile.profileImageUri && legacyAvatar
      ? { ...parsedProfile, profileImageUri: legacyAvatar }
      : parsedProfile;

  const hasPersistedData = Boolean(hydratedProfile || parsedPreferences);

  return {
    profile: hydratedProfile,
    preferences: parsedPreferences,
    lastProfileUpdatedAt:
      rawProfileRecord && typeof rawProfileRecord.lastProfileUpdatedAt === 'string'
        ? rawProfileRecord.lastProfileUpdatedAt
        : null,
    lastPersistedAt:
      rawMeta && typeof rawMeta.lastPersistedAt === 'string' ? rawMeta.lastPersistedAt : null,
    hasPersistedData,
    hasActiveSession: Boolean(legacyToken),
  };
}

/**
 * Menghapus data persisten (reset ke nilai default) tanpa mengeluarkan sesi login secara paksa.
 */
export async function clearAllPersistedState(): Promise<void> {
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.USER_PROFILE,
    STORAGE_KEYS.USER_PREFERENCES,
    STORAGE_KEYS.PERSISTENCE_META,
    STORAGE_KEYS.LEGACY_AVATAR,
  ]);
}

/**
 * Membersihkan sesi login saat pengguna menekan Keluar Akun.
 * Preferensi aplikasi (tema, notifikasi, filter) tetap dipertahankan di AsyncStorage.
 */
export async function clearSessionOnLogout(): Promise<void> {
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.LEGACY_TOKEN,
    STORAGE_KEYS.LEGACY_NIM,
    STORAGE_KEYS.LEGACY_NAMA,
    STORAGE_KEYS.LEGACY_AVATAR,
  ]);
}

/**
 * [WEEK 12 - TASK 03] Menyimpan draft unggah catatan ke AsyncStorage
 * saat aplikasi berpindah ke background / inactive.
 */
export async function saveUploadDraft(
  draft: Omit<PersistedUploadDraft, 'savedAt'>
): Promise<string> {
  const savedAt = formatPersistenceTimestamp();
  const payload: PersistedUploadDraft = {
    ...draft,
    savedAt,
  };
  await AsyncStorage.setItem(STORAGE_KEYS.UPLOAD_DRAFT, JSON.stringify(payload));
  return savedAt;
}

/**
 * [WEEK 12 - TASK 03] Memuat draft unggah catatan yang tersimpan di AsyncStorage.
 */
export async function loadUploadDraft(): Promise<PersistedUploadDraft | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.UPLOAD_DRAFT);
  const parsed = safeJsonParse<PersistedUploadDraft>(raw);
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }
  const hasContent =
    (typeof parsed.judulCatatan === 'string' && parsed.judulCatatan.trim().length > 0) ||
    (typeof parsed.deskripsi === 'string' && parsed.deskripsi.trim().length > 0);
  if (!hasContent) {
    return null;
  }
  return {
    judulCatatan: typeof parsed.judulCatatan === 'string' ? parsed.judulCatatan : '',
    mataKuliah: typeof parsed.mataKuliah === 'string' ? parsed.mataKuliah : '',
    semester: typeof parsed.semester === 'string' ? parsed.semester : '',
    tingkatKesulitan:
      typeof parsed.tingkatKesulitan === 'string' ? parsed.tingkatKesulitan : 'Tingkat Dasar',
    deskripsi: typeof parsed.deskripsi === 'string' ? parsed.deskripsi : '',
    savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : formatPersistenceTimestamp(),
  };
}

/**
 * [WEEK 12 - TASK 03] Menghapus draft unggah catatan setelah dipublikasikan atau dibersihkan.
 */
export async function clearUploadDraft(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEYS.UPLOAD_DRAFT);
}

