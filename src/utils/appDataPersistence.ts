/**
 * =========================================================================
 * PERSISTENSI DATA APLIKASI SIMAK (ASYNCSTORAGE)
 * =========================================================================
 * Menyimpan data interaksi pengguna secara permanen agar tidak hilang saat
 * aplikasi di-reload atau dibuka ulang:
 * - Catatan (status beli QRIS, bookmark, upvote, unggahan baru, hapus)
 * - Riwayat unduhan
 * - Daftar ID catatan yang sudah di-upvote
 * - Data mata kuliah beserta pengalaman mahasiswa yang ditambahkan
 * - Riwayat notifikasi aktivitas nyata
 * - Daftar Todo List kuliah
 * =========================================================================
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { CourseInfo } from '../data/coursesData';

export interface AppNotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: 'qris' | 'upload' | 'task' | 'system';
}

export interface PersistedTodoItem {
  id: number;
  title: string;
  completed: boolean;
  course?: string;
  userId?: number;
}

export const APP_DATA_STORAGE_KEYS = {
  NOTES: '@simak:notes_state_v1',
  DOWNLOADED_NOTES: '@simak:downloaded_notes_v1',
  UPVOTED_NOTE_IDS: '@simak:upvoted_note_ids_v1',
  COURSES: '@simak:courses_state_v1',
  NOTIFICATIONS: '@simak:notifications_v1',
  TODOS: '@simak:todos_v1',
  REGISTERED_ACCOUNTS: '@simak:registered_accounts_v1',
  USER_PURCHASED_PREFIX: '@simak:purchased_ids_',
  USER_DOWNLOADED_PREFIX: '@simak:downloaded_notes_',
} as const;

export function formatNotifTime(date: Date = new Date()): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function loadPersistedDashboardData<TNote>(): Promise<{
  notes: TNote[] | null;
  downloadedNotes: TNote[] | null;
  upvotedNoteIds: string[] | null;
  courses: CourseInfo[] | null;
  notifications: AppNotificationItem[] | null;
}> {
  try {
    const entries = await AsyncStorage.multiGet([
      APP_DATA_STORAGE_KEYS.NOTES,
      APP_DATA_STORAGE_KEYS.DOWNLOADED_NOTES,
      APP_DATA_STORAGE_KEYS.UPVOTED_NOTE_IDS,
      APP_DATA_STORAGE_KEYS.COURSES,
      APP_DATA_STORAGE_KEYS.NOTIFICATIONS,
    ]);

    const map = new Map<string, string | null>(entries);

    const notes = safeParseJson<TNote[]>(map.get(APP_DATA_STORAGE_KEYS.NOTES) ?? null);
    const downloadedNotes = safeParseJson<TNote[]>(
      map.get(APP_DATA_STORAGE_KEYS.DOWNLOADED_NOTES) ?? null
    );
    const upvotedNoteIds = safeParseJson<string[]>(
      map.get(APP_DATA_STORAGE_KEYS.UPVOTED_NOTE_IDS) ?? null
    );
    const courses = safeParseJson<CourseInfo[]>(
      map.get(APP_DATA_STORAGE_KEYS.COURSES) ?? null
    );
    const notifications = safeParseJson<AppNotificationItem[]>(
      map.get(APP_DATA_STORAGE_KEYS.NOTIFICATIONS) ?? null
    );

    return {
      notes: Array.isArray(notes) ? notes : null,
      downloadedNotes: Array.isArray(downloadedNotes) ? downloadedNotes : null,
      upvotedNoteIds: Array.isArray(upvotedNoteIds) ? upvotedNoteIds : null,
      courses: Array.isArray(courses) && courses.length > 0 ? courses : null,
      notifications: Array.isArray(notifications) ? notifications : null,
    };
  } catch {
    return {
      notes: null,
      downloadedNotes: null,
      upvotedNoteIds: null,
      courses: null,
      notifications: null,
    };
  }
}

export async function savePersistedNotes<TNote>(notes: TNote[]): Promise<void> {
  try {
    await AsyncStorage.setItem(APP_DATA_STORAGE_KEYS.NOTES, JSON.stringify(notes));
  } catch {
    // Abaikan error storage sementara agar tidak mengganggu UI
  }
}

export async function upsertPersistedNote<TNote extends { id: string }>(
  note: TNote
): Promise<TNote[]> {
  try {
    const raw = await AsyncStorage.getItem(APP_DATA_STORAGE_KEYS.NOTES);
    const parsed = safeParseJson<TNote[]>(raw);
    const current = Array.isArray(parsed) ? parsed : [];
    const filtered = current.filter((item) => item.id !== note.id);
    const updated = [note, ...filtered];
    await AsyncStorage.setItem(APP_DATA_STORAGE_KEYS.NOTES, JSON.stringify(updated));
    return updated;
  } catch {
    return [note];
  }
}

export async function savePersistedDownloadedNotes<TNote>(notes: TNote[]): Promise<void> {
  try {
    await AsyncStorage.setItem(
      APP_DATA_STORAGE_KEYS.DOWNLOADED_NOTES,
      JSON.stringify(notes)
    );
  } catch {
    // noop
  }
}

export async function savePersistedUpvotedNoteIds(ids: string[]): Promise<void> {
  try {
    await AsyncStorage.setItem(
      APP_DATA_STORAGE_KEYS.UPVOTED_NOTE_IDS,
      JSON.stringify(ids)
    );
  } catch {
    // noop
  }
}

export async function savePersistedCourses(courses: CourseInfo[]): Promise<void> {
  try {
    await AsyncStorage.setItem(APP_DATA_STORAGE_KEYS.COURSES, JSON.stringify(courses));
  } catch {
    // noop
  }
}

export async function savePersistedNotifications(
  notifications: AppNotificationItem[]
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      APP_DATA_STORAGE_KEYS.NOTIFICATIONS,
      JSON.stringify(notifications.slice(0, 30))
    );
  } catch {
    // noop
  }
}

export async function appendNotificationItem(
  item: Omit<AppNotificationItem, 'id' | 'timestamp' | 'read'>
): Promise<AppNotificationItem[]> {
  try {
    const raw = await AsyncStorage.getItem(APP_DATA_STORAGE_KEYS.NOTIFICATIONS);
    const current = safeParseJson<AppNotificationItem[]>(raw);
    const list = Array.isArray(current) ? current : [];
    const nextItem: AppNotificationItem = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: item.title,
      message: item.message,
      type: item.type,
      timestamp: formatNotifTime(),
      read: false,
    };
    const updated = [nextItem, ...list].slice(0, 30);
    await AsyncStorage.setItem(
      APP_DATA_STORAGE_KEYS.NOTIFICATIONS,
      JSON.stringify(updated)
    );
    return updated;
  } catch {
    return [];
  }
}

export async function loadPersistedTodos(): Promise<PersistedTodoItem[] | null> {
  try {
    const raw = await AsyncStorage.getItem(APP_DATA_STORAGE_KEYS.TODOS);
    const parsed = safeParseJson<PersistedTodoItem[]>(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function savePersistedTodos(todos: PersistedTodoItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(APP_DATA_STORAGE_KEYS.TODOS, JSON.stringify(todos));
  } catch {
    // noop
  }
}

export async function loadUserPurchasedNoteIds(nim: string): Promise<string[]> {
  try {
    const key = `${APP_DATA_STORAGE_KEYS.USER_PURCHASED_PREFIX}${nim || 'default'}`;
    const raw = await AsyncStorage.getItem(key);
    const parsed = safeParseJson<string[]>(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveUserPurchasedNoteIds(nim: string, ids: string[]): Promise<void> {
  try {
    const key = `${APP_DATA_STORAGE_KEYS.USER_PURCHASED_PREFIX}${nim || 'default'}`;
    await AsyncStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // noop
  }
}

export async function loadUserDownloadedNotes<TNote>(nim: string): Promise<TNote[]> {
  try {
    const key = `${APP_DATA_STORAGE_KEYS.USER_DOWNLOADED_PREFIX}${nim || 'default'}`;
    const raw = await AsyncStorage.getItem(key);
    const parsed = safeParseJson<TNote[]>(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveUserDownloadedNotes<TNote>(nim: string, notes: TNote[]): Promise<void> {
  try {
    const key = `${APP_DATA_STORAGE_KEYS.USER_DOWNLOADED_PREFIX}${nim || 'default'}`;
    await AsyncStorage.setItem(key, JSON.stringify(notes));
  } catch {
    // noop
  }
}
