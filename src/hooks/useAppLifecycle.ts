/**
 * =========================================================================
 * [WEEK 12 - TASK 03] : APP LIFECYCLE HOOK (REACT NATIVE APPSTATE)
 * =========================================================================
 * Hook reusable untuk mendeteksi perpindahan status aplikasi:
 * - active     : Aplikasi berada di foreground dan siap menerima interaksi.
 * - inactive   : Transisi sementara / interupsi sistem (mis. panel notifikasi).
 * - background : Aplikasi berada di belakang layar (pengguna pindah ke app lain).
 *
 * Pola Implementasi (Slide 8 & Task 03):
 * 1. Subscribe  : AppState.addEventListener('change', ...)
 * 2. Receive    : Pantau nextAppState & bandingkan dengan state sebelumnya
 * 3. Respond    : Jalankan callback onForeground / onBackground / onInactive
 * 4. Cleanup    : Panggil subscription.remove() saat komponen unmount
 * =========================================================================
 */

import { useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';

export interface UseAppLifecycleOptions {
  /** Dipanggil saat aplikasi kembali ke foreground (dari background/inactive -> active) */
  onForeground?: (previousState: AppStateStatus) => void;
  /** Dipanggil saat aplikasi masuk ke background (active/inactive -> background) */
  onBackground?: (previousState: AppStateStatus) => void;
  /** Dipanggil saat aplikasi mengalami transisi sementara (active -> inactive) */
  onInactive?: (previousState: AppStateStatus) => void;
  /** Dipanggil pada setiap perubahan status AppState */
  onChange?: (nextState: AppStateStatus, previousState: AppStateStatus) => void;
}

export interface UseAppLifecycleResult {
  appState: AppStateStatus;
  previousAppState: AppStateStatus;
  isActive: boolean;
  isBackground: boolean;
  isInactive: boolean;
}

export function useAppLifecycle(
  options: UseAppLifecycleOptions = {}
): UseAppLifecycleResult {
  const rawCurrent = AppState.currentState;
  const initialState: AppStateStatus =
    rawCurrent === 'active' || rawCurrent === 'background' || rawCurrent === 'inactive'
      ? rawCurrent
      : 'active';
  const [appState, setAppState] = useState<AppStateStatus>(initialState);
  const [previousAppState, setPreviousAppState] = useState<AppStateStatus>(initialState);
  const appStateRef = useRef<AppStateStatus>(initialState);

  // Simpan callback terbaru pada ref melalui useEffect (aman untuk React Compiler)
  const callbacksRef = useRef<UseAppLifecycleOptions>(options);
  useEffect(() => {
    callbacksRef.current = options;
  }, [options]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      const prev = appStateRef.current;
      if (prev === nextAppState) {
        return;
      }

      appStateRef.current = nextAppState;
      setPreviousAppState(prev);
      setAppState(nextAppState);

      callbacksRef.current.onChange?.(nextAppState, prev);

      if ((prev === 'background' || prev === 'inactive') && nextAppState === 'active') {
        callbacksRef.current.onForeground?.(prev);
      } else if (nextAppState === 'background') {
        callbacksRef.current.onBackground?.(prev);
      } else if (nextAppState === 'inactive') {
        callbacksRef.current.onInactive?.(prev);
      }
    });

    // Cleanup wajib: lepaskan listener ketika komponen tidak lagi digunakan
    return () => {
      subscription.remove();
    };
  }, []);

  return {
    appState,
    previousAppState,
    isActive: appState === 'active',
    isBackground: appState === 'background',
    isInactive: appState === 'inactive',
  };
}
