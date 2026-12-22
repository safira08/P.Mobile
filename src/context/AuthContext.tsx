/**
 * =========================================================================
 * [WEEK 11 - TASK 01] : IMPLEMENT GLOBAL STATE (CONTEXT API)
 * [WEEK 12 - TASK 02] : IMPLEMENT STATE PERSISTENCE (ASYNCSTORAGE)
 * [WEEK 12 - TASK 03] : HANDLE APP LIFECYCLE (REACT NATIVE APPSTATE)
 * =========================================================================
 * Sumber state tunggal (Single Source of Truth) untuk data pengguna,
 * preferensi aplikasi, dan respons lifecycle lintas halaman:
 * - Home / Beranda (src/app/dashboard.tsx)
 * - Profile / Profil (src/app/dashboard.tsx)
 * - Settings / Pengaturan (src/app/settings.tsx)
 * - Unggah Catatan (src/components/UnggahScreen.tsx)
 *
 * Alur Task 02 (State Persistence — AsyncStorage):
 * 1. Hydration saat aplikasi dimulai (useEffect di AuthProvider) memuat data
 *    profil non-sensitif & preferensi dari AsyncStorage.
 * 2. Rehydration memulihkan nilai Global State & UI (nama profil, tema
 *    Terang/Gelap, status notifikasi, dan filter kesulitan catatan default).
 * 3. Setiap pembaruan profil / preferensi otomatis disimpan ke AsyncStorage,
 *    serta tersedia aksi Simpan Manual, Muat Ulang (Rehydrate), dan Hapus Simpanan.
 *
 * Alur Task 03 (App Lifecycle — AppState):
 * 1. Subscribe listener AppState.addEventListener('change', ...) di AuthProvider.
 * 2. Saat aplikasi berpindah ke background / inactive, otomatis amankan
 *    Global State & preferensi ke AsyncStorage sebelum proses dijeda OS.
 * 3. Saat aplikasi kembali ke active (foreground), verifikasi & sinkronkan
 *    ulang konsistensi state agar UI tetap berada pada kondisi yang benar.
 * 4. Cleanup wajib memanggil subscription.remove() saat provider unmount.
 * =========================================================================
 */

import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_DATA_STORAGE_KEYS } from '../utils/appDataPersistence';
import {
  clearAllPersistedState,
  clearSessionOnLogout,
  formatPersistenceTimestamp,
  HydratedAppState,
  hydratePersistedState,
  PersistedDifficultyFilter,
  PersistedThemePreference,
  saveAllPersistedState,
  savePersistedPreferences,
  savePersistedUserProfile,
} from '../utils/statePersistence';

// ==========================================
// TIPE DATA GLOBAL STATE (TASK 01 & TASK 02)
// ==========================================
export type UserRole = 'mahasiswa' | 'admin';
export type AccountVerificationStatus = 'approved' | 'pending' | 'rejected';

export interface UserData {
  nama: string;
  nim: string;
  semester: string;
  jurusan: string;
  email: string;
  role?: UserRole;
  profileImageUri?: string;
}

export interface RegisteredAccountSummary {
  nim: string;
  nama: string;
  semester: string;
  jurusan: string;
  email: string;
  status: AccountVerificationStatus;
  registeredAt: string;
}

// [WEEK 11 - TASK 01] Tipe payload pembaruan profil pengguna pada Global State
export type UpdateUserProfilePayload = Partial<
  Pick<UserData, 'nama' | 'jurusan' | 'semester' | 'email' | 'profileImageUri'>
>;

// [WEEK 12 - TASK 02] Preferensi global aplikasi yang dipertahankan di AsyncStorage
export type AppThemePreference = PersistedThemePreference;
export type DifficultyFilterPreference = PersistedDifficultyFilter;

export interface UserPreferences {
  theme: AppThemePreference;
  notificationsEnabled: boolean;
  defaultDifficultyFilter: DifficultyFilterPreference;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: 'Terang',
  notificationsEnabled: true,
  defaultDifficultyFilter: 'semua',
};

export type HydrationStatus = 'loading' | 'restored' | 'default';

// [WEEK 12 - TASK 03] Catatan log transisi AppState untuk verifikasi lifecycle SIMAK
export interface LifecycleLogEntry {
  id: string;
  from: AppStateStatus;
  to: AppStateStatus;
  timestamp: string;
  action: string;
}

// Data yang disimpan di penyimpanan akun (per sesi + AsyncStorage)
interface StoredAccount {
  nim: string;
  passwordHash: string;
  nama: string;
  semester: string;
  jurusan: string;
  email: string;
  status: AccountVerificationStatus;
  registeredAt: string;
  profileImageUri?: string;
}

export function isUmmInformatikaNim(nim: string): boolean {
  return /^20\d{2}1037\d{7}$/.test(nim.trim());
}

export const ADMIN_ACCOUNT_ID = 'admin';
const ADMIN_PASSWORD_HASH = simpleHash('admin123');

export const ADMIN_USER: UserData = {
  nama: 'Admin Informatika UMM',
  nim: ADMIN_ACCOUNT_ID,
  semester: 'Administrator',
  jurusan: 'Prodi S1 Informatika UMM',
  email: 'admin.informatika@umm.ac.id',
  role: 'admin',
};

// Hasil register
export type RegisterResult =
  | { success: true }
  | { success: false; error: string };

// Hasil login
export type LoginResult =
  | { success: true; user?: UserData }
  | { success: false; error: string };

interface AuthContextType {
  user: UserData | null;
  isLoggedIn: boolean;
  isAdmin: boolean;
  registeredAccounts: RegisteredAccountSummary[];
  // [WEEK 11 - TASK 01] Global State preferensi & aksi pembaruan profil lintas halaman
  preferences: UserPreferences;
  lastProfileUpdatedAt: string | null;
  // [WEEK 12 - TASK 02] Status & aksi State Persistence (AsyncStorage)
  isHydrated: boolean;
  hydrationStatus: HydrationStatus;
  hasPersistedData: boolean;
  hasActiveSession: boolean;
  lastPersistedAt: string | null;
  // [WEEK 12 - TASK 03] Status & metrik App Lifecycle (React Native AppState)
  appState: AppStateStatus;
  previousAppState: AppStateStatus;
  lastBackgroundAt: string | null;
  lastForegroundAt: string | null;
  backgroundCount: number;
  lastLifecycleAction: string;
  lifecycleEvents: LifecycleLogEntry[];
  isLifecycleListenerActive: boolean;
  login: (nim: string, password: string, roleMode?: UserRole) => LoginResult;
  logout: () => void;
  approveAccount: (nim: string) => void;
  rejectAccount: (nim: string) => void;
  deleteAccount: (nim: string) => void;
  updateProfilePhoto: (uri: string) => void;
  updateUserProfile: (updates: UpdateUserProfilePayload) => void;
  updatePreferences: (updates: Partial<UserPreferences>) => void;
  persistStateNow: () => Promise<boolean>;
  rehydrateFromStorage: () => Promise<boolean>;
  clearPersistedState: () => Promise<void>;
  register: (params: {
    nim: string;
    nama: string;
    email: string;
    password: string;
  }) => RegisterResult;
}

// ==========================================
// HELPER: Hash password sederhana
// ==========================================
function simpleHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return hash.toString(36);
}

// ==========================================
// DATA PROFIL DEFAULT MAHASISWA SIMAK
// Nama: safira
// NIM: 202410370110233
// Prodi: S1 Informatika • Semester 5
// ==========================================
export const DEFAULT_USER: UserData = {
  nama: 'safira',
  nim: '202410370110233',
  semester: 'Semester 5',
  jurusan: 'S1 Informatika',
  email: 'safira@webmail.umm.ac.id',
  role: 'mahasiswa',
};

const INITIAL_SEEDED_ACCOUNTS: StoredAccount[] = [
  {
    nim: '202410370110233',
    passwordHash: simpleHash('12345678'),
    nama: 'safira',
    semester: 'Semester 5',
    jurusan: 'S1 Informatika',
    email: 'safira@webmail.umm.ac.id',
    status: 'approved',
    registeredAt: 'Terverifikasi',
  },
  {
    nim: '202410370110241',
    passwordHash: simpleHash('12345678'),
    nama: 'Zalda Safriza',
    semester: 'Semester 5',
    jurusan: 'S1 Informatika',
    email: 'zalda@webmail.umm.ac.id',
    status: 'pending',
    registeredAt: 'Hari ini',
  },
  {
    nim: '202410370110255',
    passwordHash: simpleHash('12345678'),
    nama: 'Anggun Octa',
    semester: 'Semester 5',
    jurusan: 'S1 Informatika',
    email: 'anggun@webmail.umm.ac.id',
    status: 'pending',
    registeredAt: 'Hari ini',
  },
];

function toAccountSummaries(accounts: StoredAccount[]): RegisteredAccountSummary[] {
  return accounts.map((acc) => ({
    nim: acc.nim,
    nama: acc.nama,
    semester: acc.semester,
    jurusan: acc.jurusan,
    email: acc.email,
    status: acc.status ?? 'approved',
    registeredAt: acc.registeredAt ?? 'Terdaftar',
  }));
}

// ==========================================
// HELPER: Derive semester & jurusan dari NIM UMM
// ==========================================
function deriveSemesterFromNim(nim: string): string {
  if (nim === '202410370110233') {
    return 'Semester 5';
  }
  try {
    const tahunMasuk = parseInt(nim.substring(0, 4), 10);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const yearDiff = currentYear - tahunMasuk;
    const monthOffset = currentMonth >= 8 ? 1 : 0;
    const semesterNum = Math.min(Math.max(yearDiff * 2 + monthOffset, 1), 14);
    return `Semester ${semesterNum}`;
  } catch {
    return 'Semester 5';
  }
}

const KODE_JURUSAN: Record<string, string> = {
  '37': 'S1 Informatika',
  '38': 'S1 Sistem Informasi',
  '36': 'S1 Teknik Elektro',
  '35': 'S1 Teknik Mesin',
  '34': 'S1 Teknik Sipil',
  '01': 'S1 Pendidikan Agama Islam',
  '02': 'S1 Pendidikan Bahasa Arab',
  '10': 'S1 Informatika',
  '11': 'S1 Akuntansi',
  '12': 'S1 Ekonomi Pembangunan',
  '20': 'S1 Ilmu Hukum',
  '30': 'S1 Kedokteran',
  '31': 'S1 Keperawatan',
  '32': 'S1 Farmasi',
  '40': 'S1 Psikologi',
  '50': 'S1 Ilmu Komunikasi',
  '51': 'S1 Hubungan Internasional',
  '60': 'S1 Agribisnis',
  '61': 'S1 Agroteknologi',
};

function deriveJurusanFromNim(nim: string): string {
  try {
    // Khusus NIM safira: 202410370110233 -> S1 Informatika (digit 6-7 adalah 37)
    if (nim.includes('37') || nim === '202410370110233') {
      return 'S1 Informatika';
    }
    const kode = nim.substring(4, 6);
    return KODE_JURUSAN[kode] ?? 'S1 Informatika';
  } catch {
    return 'S1 Informatika';
  }
}

// ==========================================
// CONTEXT (GLOBAL STATE + ASYNCSTORAGE PERSISTENCE)
// ==========================================
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Set default user langsung ke safira (S1 Informatika, Semester 5)
  const [user, setUser] = useState<UserData | null>(DEFAULT_USER);

  // [WEEK 11 - TASK 01 & WEEK 12 - TASK 02] State global preferensi & penanda sinkronisasi
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_USER_PREFERENCES);
  const [lastProfileUpdatedAt, setLastProfileUpdatedAt] = useState<string | null>(null);

  // [WEEK 12 - TASK 02] Status Hydration & Rehydration AsyncStorage
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [hydrationStatus, setHydrationStatus] = useState<HydrationStatus>('loading');
  const [hasPersistedData, setHasPersistedData] = useState<boolean>(false);
  const [hasActiveSession, setHasActiveSession] = useState<boolean>(false);
  const [lastPersistedAt, setLastPersistedAt] = useState<string | null>(null);

  // [WEEK 12 - TASK 03] Status & Log App Lifecycle (React Native AppState)
  const rawCurrentAppState = AppState.currentState;
  const initialAppState: AppStateStatus =
    rawCurrentAppState === 'active' ||
    rawCurrentAppState === 'background' ||
    rawCurrentAppState === 'inactive'
      ? rawCurrentAppState
      : 'active';
  const [appState, setAppState] = useState<AppStateStatus>(initialAppState);
  const [previousAppState, setPreviousAppState] = useState<AppStateStatus>(initialAppState);
  const [lastBackgroundAt, setLastBackgroundAt] = useState<string | null>(null);
  const [lastForegroundAt, setLastForegroundAt] = useState<string | null>(null);
  const [backgroundCount, setBackgroundCount] = useState<number>(0);
  const [lastLifecycleAction, setLastLifecycleAction] = useState<string>(
    'Listener AppState aktif • Aplikasi berada di foreground'
  );
  const [lifecycleEvents, setLifecycleEvents] = useState<LifecycleLogEntry[]>([]);
  const isLifecycleListenerActive = true;
  const appStateRef = useRef<AppStateStatus>(initialAppState);

  // Ref selalu menyimpan snapshot terbaru untuk persistStateNow tanpa stale closure
  const latestUserRef = useRef<UserData | null>(user);
  const latestPreferencesRef = useRef<UserPreferences>(preferences);
  const latestProfileUpdatedAtRef = useRef<string | null>(lastProfileUpdatedAt);

  useEffect(() => {
    latestUserRef.current = user;
  }, [user]);

  useEffect(() => {
    latestPreferencesRef.current = preferences;
  }, [preferences]);

  useEffect(() => {
    latestProfileUpdatedAtRef.current = lastProfileUpdatedAt;
  }, [lastProfileUpdatedAt]);

  // Database akun (pre-seed akun safira + contoh antrean verifikasi + tersimpan di AsyncStorage)
  const accountsDb = useRef<StoredAccount[]>(INITIAL_SEEDED_ACCOUNTS);
  const [registeredAccounts, setRegisteredAccounts] = useState<RegisteredAccountSummary[]>(
    () => toAccountSummaries(INITIAL_SEEDED_ACCOUNTS)
  );

  const persistAccountsDb = useCallback((accounts: StoredAccount[]) => {
    setRegisteredAccounts(toAccountSummaries(accounts));
    AsyncStorage.setItem(
      APP_DATA_STORAGE_KEYS.REGISTERED_ACCOUNTS,
      JSON.stringify(accounts)
    ).catch((err) => {
      console.warn('[AuthContext] Gagal menyimpan daftar akun terdaftar:', err);
    });
  }, []);

  // Pulihkan akun terdaftar dari AsyncStorage saat aplikasi dimulai
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(APP_DATA_STORAGE_KEYS.REGISTERED_ACCOUNTS)
      .then((raw) => {
        if (cancelled || !raw) return;
        const parsed = JSON.parse(raw) as Partial<StoredAccount>[];
        if (!Array.isArray(parsed)) return;

        const merged = [...accountsDb.current];
        for (const acc of parsed) {
          if (!acc || typeof acc.nim !== 'string' || typeof acc.passwordHash !== 'string') {
            continue;
          }
          const normalized: StoredAccount = {
            nim: acc.nim,
            passwordHash: acc.passwordHash,
            nama: acc.nama ?? 'Mahasiswa UMM',
            semester: acc.semester ?? deriveSemesterFromNim(acc.nim),
            jurusan: acc.jurusan ?? deriveJurusanFromNim(acc.nim),
            email: acc.email ?? `${acc.nim}@webmail.umm.ac.id`,
            status:
              acc.status === 'pending' || acc.status === 'rejected' || acc.status === 'approved'
                ? acc.status
                : 'approved',
            registeredAt: acc.registeredAt ?? 'Terdaftar',
            profileImageUri: acc.profileImageUri,
          };
          const idx = merged.findIndex((existing) => existing.nim === normalized.nim);
          if (idx >= 0) {
            merged[idx] = { ...merged[idx], ...normalized };
          } else {
            merged.push(normalized);
          }
        }
        accountsDb.current = merged;
        setRegisteredAccounts(toAccountSummaries(merged));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // Helper internal: sinkronkan profil yang dipulihkan ke daftar akun & AsyncStorage
  const syncProfileToAccountsDb = useCallback(
    (profile: UserData) => {
      accountsDb.current = accountsDb.current.map((account) =>
        account.nim === profile.nim
          ? {
              ...account,
              nama: profile.nama,
              jurusan: profile.jurusan,
              semester: profile.semester,
              email: profile.email,
              profileImageUri: profile.profileImageUri,
            }
          : account
      );
      persistAccountsDb(accountsDb.current);
    },
    [persistAccountsDb]
  );

  // ── [WEEK 12 - TASK 02] HYDRATION & REHYDRATION DARI ASYNCSTORAGE ──
  const applyHydratedState = useCallback(
    (hydrated: HydratedAppState) => {
      if (hydrated.preferences) {
        setPreferences(hydrated.preferences);
        latestPreferencesRef.current = hydrated.preferences;
      }

      if (hydrated.profile) {
        setUser(hydrated.profile);
        latestUserRef.current = hydrated.profile;
        syncProfileToAccountsDb(hydrated.profile);
      }

      if (hydrated.lastProfileUpdatedAt) {
        setLastProfileUpdatedAt(hydrated.lastProfileUpdatedAt);
        latestProfileUpdatedAtRef.current = hydrated.lastProfileUpdatedAt;
      }

      setLastPersistedAt(hydrated.lastPersistedAt);
      setHasPersistedData(hydrated.hasPersistedData);
      setHasActiveSession(hydrated.hasActiveSession);
      setHydrationStatus(hydrated.hasPersistedData ? 'restored' : 'default');
      setIsHydrated(true);
    },
    [syncProfileToAccountsDb]
  );

  const rehydrateFromStorage = useCallback(async (): Promise<boolean> => {
    try {
      const hydrated = await hydratePersistedState();
      applyHydratedState(hydrated);
      return hydrated.hasPersistedData;
    } catch (error) {
      console.warn('[StatePersistence] Gagal memuat data dari AsyncStorage:', error);
      setHydrationStatus('default');
      setIsHydrated(true);
      return false;
    }
  }, [applyHydratedState]);

  // Jalankan Hydration otomatis saat aplikasi pertama kali dimulai
  useEffect(() => {
    let cancelled = false;
    hydratePersistedState()
      .then((hydrated) => {
        if (!cancelled) {
          applyHydratedState(hydrated);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.warn('[StatePersistence] Gagal memuat data dari AsyncStorage:', error);
          setHydrationStatus('default');
          setIsHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyHydratedState]);

  // ── [WEEK 12 - TASK 03] APP LIFECYCLE LISTENER (APPSTATE + CLEANUP) ──
  useEffect(() => {
    let isMounted = true;

    const recordLifecycleEvent = (
      from: AppStateStatus,
      to: AppStateStatus,
      timestamp: string,
      action: string
    ) => {
      if (!isMounted) return;
      setLastLifecycleAction(action);
      setLifecycleEvents((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          from,
          to,
          timestamp,
          action,
        },
        ...prev.slice(0, 7),
      ]);
    };

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const prevState = appStateRef.current;
      if (prevState === nextState) {
        return;
      }

      const timestamp = formatPersistenceTimestamp();
      appStateRef.current = nextState;
      setPreviousAppState(prevState);
      setAppState(nextState);

      if (nextState === 'background') {
        setLastBackgroundAt(timestamp);
        setBackgroundCount((count) => count + 1);

        // Otomatis amankan Global State & preferensi ke AsyncStorage saat aplikasi ke background
        saveAllPersistedState(
          latestUserRef.current,
          latestPreferencesRef.current,
          latestProfileUpdatedAtRef.current
        )
          .then((savedAt) => {
            if (!isMounted) return;
            setLastPersistedAt(savedAt);
            setHasPersistedData(true);
            recordLifecycleEvent(
              prevState,
              nextState,
              timestamp,
              'Masuk background • State profil & preferensi otomatis diamankan ke AsyncStorage'
            );
          })
          .catch((err) => {
            console.warn('[AppLifecycle] Gagal auto-save state saat background:', err);
            recordLifecycleEvent(
              prevState,
              nextState,
              timestamp,
              'Masuk background • Proses foreground dijeda'
            );
          });
      } else if (nextState === 'inactive') {
        // Saat transisi / interupsi sistem (mis. panel notifikasi atau app switcher), simpan snapshot aman
        saveAllPersistedState(
          latestUserRef.current,
          latestPreferencesRef.current,
          latestProfileUpdatedAtRef.current
        )
          .then((savedAt) => {
            if (!isMounted) return;
            setLastPersistedAt(savedAt);
            setHasPersistedData(true);
          })
          .catch(() => {});

        recordLifecycleEvent(
          prevState,
          nextState,
          timestamp,
          'Transisi inactive • Interupsi sementara ditangani dengan aman'
        );
      } else if (
        nextState === 'active' &&
        (prevState === 'background' || prevState === 'inactive')
      ) {
        setLastForegroundAt(timestamp);

        // Saat kembali ke foreground, pastikan Global State konsisten dengan AsyncStorage
        hydratePersistedState()
          .then((hydrated) => {
            if (!isMounted) return;
            if (hydrated.preferences) {
              setPreferences(hydrated.preferences);
              latestPreferencesRef.current = hydrated.preferences;
            }
            if (hydrated.profile && latestUserRef.current !== null) {
              setUser(hydrated.profile);
              latestUserRef.current = hydrated.profile;
              syncProfileToAccountsDb(hydrated.profile);
            }
            if (hydrated.lastPersistedAt) {
              setLastPersistedAt(hydrated.lastPersistedAt);
            }
            setHasPersistedData(hydrated.hasPersistedData);
            recordLifecycleEvent(
              prevState,
              nextState,
              timestamp,
              'Kembali ke foreground (active) • State & UI diverifikasi konsisten'
            );
          })
          .catch((err) => {
            console.warn('[AppLifecycle] Gagal memverifikasi state saat kembali ke active:', err);
            recordLifecycleEvent(
              prevState,
              nextState,
              timestamp,
              'Kembali ke foreground (active) • Melanjutkan sesi aktif'
            );
          });
      }
    });

    // Cleanup wajib: lepaskan listener AppState ketika AuthProvider unmount
    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, [syncProfileToAccountsDb]);

  // ── Register (Khusus Mahasiswa S1 Informatika UMM -> Masuk Antrean Admin) ──
  const register = useCallback(
    ({
      nim,
      nama,
      email,
      password,
    }: {
      nim: string;
      nama: string;
      email: string;
      password: string;
    }): RegisterResult => {
      const cleanNim = nim.trim();
      const cleanEmail = email.trim().toLowerCase();

      if (!isUmmInformatikaNim(cleanNim)) {
        return {
          success: false,
          error:
            'NIM harus 15 digit mahasiswa S1 Informatika UMM (kode prodi 1037, mis. 202410370110xxx).',
        };
      }

      if (!cleanEmail.endsWith('@webmail.umm.ac.id')) {
        return {
          success: false,
          error: 'Gunakan email resmi kampus UMM (@webmail.umm.ac.id).',
        };
      }

      const exists = accountsDb.current.find((acc) => acc.nim === cleanNim);
      if (exists) {
        return { success: false, error: 'Nomor Mahasiswa ini sudah terdaftar. Silakan masuk.' };
      }

      const semester = deriveSemesterFromNim(cleanNim);
      const jurusan = 'S1 Informatika';
      const registeredAt = formatPersistenceTimestamp();

      const nextAccounts: StoredAccount[] = [
        {
          nim: cleanNim,
          passwordHash: simpleHash(password),
          nama: nama.trim(),
          semester,
          jurusan,
          email: cleanEmail,
          status: 'pending',
          registeredAt,
        },
        ...accountsDb.current,
      ];
      accountsDb.current = nextAccounts;
      persistAccountsDb(nextAccounts);

      return { success: true };
    },
    [persistAccountsDb]
  );

  // ── Aksi Admin: Setujui / Tolak / Hapus Akun Mahasiswa ───────────
  const approveAccount = useCallback(
    (nim: string) => {
      const nextAccounts: StoredAccount[] = accountsDb.current.map((acc) =>
        acc.nim === nim ? { ...acc, status: 'approved' } : acc
      );
      accountsDb.current = nextAccounts;
      persistAccountsDb(nextAccounts);
    },
    [persistAccountsDb]
  );

  const rejectAccount = useCallback(
    (nim: string) => {
      if (nim === DEFAULT_USER.nim) return;
      const nextAccounts: StoredAccount[] = accountsDb.current.map((acc) =>
        acc.nim === nim ? { ...acc, status: 'rejected' } : acc
      );
      accountsDb.current = nextAccounts;
      persistAccountsDb(nextAccounts);
    },
    [persistAccountsDb]
  );

  const deleteAccount = useCallback(
    (nim: string) => {
      if (nim === DEFAULT_USER.nim) return;
      const nextAccounts = accountsDb.current.filter((acc) => acc.nim !== nim);
      accountsDb.current = nextAccounts;
      persistAccountsDb(nextAccounts);
    },
    [persistAccountsDb]
  );

  // ── Login (Mendukung Peran Mahasiswa & Admin) ─────────────────────
  const login = useCallback(
    (nim: string, password: string, roleMode: UserRole = 'mahasiswa'): LoginResult => {
      const cleanId = nim.trim();

      // Login sebagai Admin Informatika UMM
      if (roleMode === 'admin' || cleanId.toLowerCase() === ADMIN_ACCOUNT_ID) {
        if (
          cleanId.toLowerCase() !== ADMIN_ACCOUNT_ID ||
          simpleHash(password) !== ADMIN_PASSWORD_HASH
        ) {
          return { success: false, error: 'ID Admin atau kata sandi salah.' };
        }

        setUser(ADMIN_USER);
        latestUserRef.current = ADMIN_USER;
        setHasActiveSession(true);
        return { success: true, user: ADMIN_USER };
      }

      const account = accountsDb.current.find((acc) => acc.nim === cleanId);

      if (!account || account.passwordHash !== simpleHash(password)) {
        return { success: false, error: 'Nomor Mahasiswa atau kata sandi salah' };
      }

      if (account.status === 'pending') {
        return {
          success: false,
          error:
            'Akun Anda sedang menunggu verifikasi Admin Informatika UMM. Silakan tunggu hingga disetujui.',
        };
      }

      if (account.status === 'rejected') {
        return {
          success: false,
          error:
            'Pendaftaran akun Anda ditolak Admin. Pastikan Anda mahasiswa aktif S1 Informatika UMM.',
        };
      }

      const userData: UserData = {
        nama: account.nama,
        nim: account.nim,
        semester: account.semester,
        jurusan: account.jurusan,
        email: account.email,
        role: 'mahasiswa',
        profileImageUri: account.profileImageUri,
      };

      setUser(userData);
      latestUserRef.current = userData;
      setHasActiveSession(true);

      // [WEEK 12 - TASK 02] Pertahankan profil non-sensitif pengguna di AsyncStorage
      savePersistedUserProfile(userData, latestProfileUpdatedAtRef.current)
        .then((savedAt) => {
          setLastPersistedAt(savedAt);
          setHasPersistedData(true);
        })
        .catch((err) => {
          console.warn('[StatePersistence] Gagal menyimpan profil saat login:', err);
        });

      return { success: true, user: userData };
    },
    []
  );

  // ── Logout ────────────────────────────────────────────────────────
  const logout = useCallback(() => {
    setUser(null);
    latestUserRef.current = null;
    setHasActiveSession(false);

    // Hapus kunci sesi login; preferensi UI non-sensitif (tema/notifikasi) tetap aman
    clearSessionOnLogout().catch((err) => {
      console.warn('[StatePersistence] Gagal membersihkan sesi saat logout:', err);
    });
  }, []);

  // ── [WEEK 11 - TASK 01 & WEEK 12 - TASK 02] Update Profil Global + AsyncStorage ──
  // Digunakan di Profile & Settings; perubahan langsung tersinkron & tersimpan permanen.
  const updateUserProfile = useCallback(
    (updates: UpdateUserProfilePayload) => {
      const currentUser = latestUserRef.current;
      if (!currentUser) {
        return;
      }

      const nextNama =
        typeof updates.nama === 'string' && updates.nama.trim().length > 0
          ? updates.nama.trim()
          : currentUser.nama;
      const nextJurusan =
        typeof updates.jurusan === 'string' && updates.jurusan.trim().length > 0
          ? updates.jurusan.trim()
          : currentUser.jurusan;
      const nextSemester =
        typeof updates.semester === 'string' && updates.semester.trim().length > 0
          ? updates.semester.trim()
          : currentUser.semester;
      const nextEmail =
        typeof updates.email === 'string' && updates.email.trim().length > 0
          ? updates.email.trim().toLowerCase()
          : currentUser.email;
      const nextProfileImageUri =
        updates.profileImageUri !== undefined
          ? updates.profileImageUri
          : currentUser.profileImageUri;

      const updatedUser: UserData = {
        ...currentUser,
        nama: nextNama,
        jurusan: nextJurusan,
        semester: nextSemester,
        email: nextEmail,
        profileImageUri: nextProfileImageUri,
      };

      const updatedTimestamp = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      setUser(updatedUser);
      latestUserRef.current = updatedUser;
      syncProfileToAccountsDb(updatedUser);
      setLastProfileUpdatedAt(updatedTimestamp);
      latestProfileUpdatedAtRef.current = updatedTimestamp;

      // [WEEK 12 - TASK 02] Simpan profil terbaru ke AsyncStorage agar pulih setelah restart
      savePersistedUserProfile(updatedUser, updatedTimestamp)
        .then((savedAt) => {
          setLastPersistedAt(savedAt);
          setHasPersistedData(true);
        })
        .catch((err) => {
          console.warn('[StatePersistence] Gagal menyimpan perubahan profil:', err);
        });
    },
    [syncProfileToAccountsDb]
  );

  const updateProfilePhoto = useCallback(
    (uri: string) => {
      updateUserProfile({ profileImageUri: uri });
    },
    [updateUserProfile]
  );

  // ── [WEEK 11 - TASK 01 & WEEK 12 - TASK 02] Update Preferensi Global + AsyncStorage ──
  const updatePreferences = useCallback((updates: Partial<UserPreferences>) => {
    const nextPreferences: UserPreferences = {
      ...latestPreferencesRef.current,
      ...updates,
    };

    setPreferences(nextPreferences);
    latestPreferencesRef.current = nextPreferences;

    // [WEEK 12 - TASK 02] Simpan preferensi (tema, notifikasi, filter) ke AsyncStorage
    savePersistedPreferences(nextPreferences)
      .then((savedAt) => {
        setLastPersistedAt(savedAt);
        setHasPersistedData(true);
      })
      .catch((err) => {
        console.warn('[StatePersistence] Gagal menyimpan preferensi:', err);
      });
  }, []);

  // ── [WEEK 12 - TASK 02] Simpan eksplisit seluruh persistent state ke AsyncStorage ──
  const persistStateNow = useCallback(async (): Promise<boolean> => {
    try {
      const savedAt = await saveAllPersistedState(
        latestUserRef.current,
        latestPreferencesRef.current,
        latestProfileUpdatedAtRef.current
      );
      setLastPersistedAt(savedAt);
      setHasPersistedData(true);
      return true;
    } catch (error) {
      console.warn('[StatePersistence] Gagal menyimpan state secara manual:', error);
      return false;
    }
  }, []);

  // ── [WEEK 12 - TASK 02] Hapus simpanan AsyncStorage & kembalikan nilai default ──
  const clearPersistedState = useCallback(async (): Promise<void> => {
    try {
      await clearAllPersistedState();

      setPreferences(DEFAULT_USER_PREFERENCES);
      latestPreferencesRef.current = DEFAULT_USER_PREFERENCES;

      if (latestUserRef.current && latestUserRef.current.nim === DEFAULT_USER.nim) {
        setUser(DEFAULT_USER);
        latestUserRef.current = DEFAULT_USER;
        syncProfileToAccountsDb(DEFAULT_USER);
      }

      setLastProfileUpdatedAt(null);
      latestProfileUpdatedAtRef.current = null;
      setLastPersistedAt(null);
      setHasPersistedData(false);
      setHydrationStatus('default');
    } catch (error) {
      console.warn('[StatePersistence] Gagal menghapus simpanan AsyncStorage:', error);
    }
  }, [syncProfileToAccountsDb]);

  // [WEEK 13 - TASK 02] Memoize object value AuthContext agar consumer tidak re-render sia-sia
  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      isAdmin: user?.role === 'admin',
      registeredAccounts,
      preferences,
      lastProfileUpdatedAt,
      isHydrated,
      hydrationStatus,
      hasPersistedData,
      hasActiveSession,
      lastPersistedAt,
      appState,
      previousAppState,
      lastBackgroundAt,
      lastForegroundAt,
      backgroundCount,
      lastLifecycleAction,
      lifecycleEvents,
      isLifecycleListenerActive,
      login,
      logout,
      approveAccount,
      rejectAccount,
      deleteAccount,
      updateProfilePhoto,
      updateUserProfile,
      updatePreferences,
      persistStateNow,
      rehydrateFromStorage,
      clearPersistedState,
      register,
      isLoggedIn: user !== null,
    }),
    [
      user,
      registeredAccounts,
      preferences,
      lastProfileUpdatedAt,
      isHydrated,
      hydrationStatus,
      hasPersistedData,
      hasActiveSession,
      lastPersistedAt,
      appState,
      previousAppState,
      lastBackgroundAt,
      lastForegroundAt,
      backgroundCount,
      lastLifecycleAction,
      lifecycleEvents,
      isLifecycleListenerActive,
      login,
      logout,
      approveAccount,
      rejectAccount,
      deleteAccount,
      updateProfilePhoto,
      updateUserProfile,
      updatePreferences,
      persistStateNow,
      rehydrateFromStorage,
      clearPersistedState,
      register,
    ]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

// ==========================================
// HOOKS (WEEK 11 - TASK 01 & WEEK 12 - TASK 02)
// ==========================================
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return context;
}

// [WEEK 11 - TASK 01] Alias semantik untuk membaca & mengubah Global State pengguna
export const useGlobalUserState = useAuth;
