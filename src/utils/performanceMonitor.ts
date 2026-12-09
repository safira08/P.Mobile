/**
 * =========================================================================
 * [WEEK 13 - TASK 01] : PERFORMANCE MONITORING & BASELINE UTILITY
 * =========================================================================
 * Mengukur dan menyimpan indikator performa aplikasi SIMAK:
 * - Frame Rate (FPS) & rata-rata durasi frame (ms)
 * - Beban JS Thread / estimasi CPU utilization (%)
 * - Penggunaan Memori / JS Heap (MB) bila tersedia di runtime
 * - Startup Time (waktu dari inisialisasi modul hingga Dashboard siap)
 * - Penyimpanan Baseline (Sebelum) & Optimized (Sesudah) di AsyncStorage
 * =========================================================================
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export const PERF_BASELINE_STORAGE_KEY = 'simak_week13_perf_baseline_v1';
export const PERF_OPTIMIZED_STORAGE_KEY = 'simak_week13_perf_optimized_v1';

const APP_INIT_TIMESTAMP = Date.now();
let dashboardReadyTimestamp: number | null = null;

export function markDashboardReady(): number {
  if (dashboardReadyTimestamp === null) {
    dashboardReadyTimestamp = Date.now();
  }
  return Math.max(0, dashboardReadyTimestamp - APP_INIT_TIMESTAMP);
}

export function getMeasuredStartupTimeMs(): number {
  const end = dashboardReadyTimestamp ?? Date.now();
  return Math.max(0, end - APP_INIT_TIMESTAMP);
}

export interface PerformanceSnapshot {
  label: 'baseline' | 'optimized';
  fps: number;
  avgFrameTimeMs: number;
  jankFrames: number;
  estimatedCpuPct: number;
  memoryUsedMB: number | null;
  memoryLimitMB: number | null;
  memorySource: 'js-heap' | 'hermes' | 'profiler-external';
  startupTimeMs: number;
  capturedAt: string;
}

export interface PerformanceComparison {
  fpsDelta: number;
  cpuDelta: number;
  memoryDeltaMB: number | null;
  startupDeltaMs: number;
}

export interface RuntimeMemoryInfo {
  usedMB: number | null;
  limitMB: number | null;
  source: 'js-heap' | 'hermes' | 'profiler-external';
}

export function readRuntimeMemoryInfo(): RuntimeMemoryInfo {
  try {
    const perfAny = globalThis?.performance as
      | (Performance & {
          memory?: {
            usedJSHeapSize?: number;
            jsHeapSizeLimit?: number;
          };
        })
      | undefined;

    if (perfAny?.memory && typeof perfAny.memory.usedJSHeapSize === 'number') {
      const usedMB = Number((perfAny.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1));
      const limitMB =
        typeof perfAny.memory.jsHeapSizeLimit === 'number'
          ? Number((perfAny.memory.jsHeapSizeLimit / (1024 * 1024)).toFixed(0))
          : null;
      return { usedMB, limitMB, source: 'js-heap' };
    }

    const hermesAny = (globalThis as Record<string, unknown>)?.HermesInternal as
      | {
          getInstrumentedStats?: () => Record<string, number>;
        }
      | undefined;

    if (hermesAny && typeof hermesAny.getInstrumentedStats === 'function') {
      const stats = hermesAny.getInstrumentedStats();
      const heapBytes =
        stats?.js_allocatedBytes ?? stats?.js_heapSize ?? stats?.js_externalBytes;
      if (typeof heapBytes === 'number' && heapBytes > 0) {
        return {
          usedMB: Number((heapBytes / (1024 * 1024)).toFixed(1)),
          limitMB: null,
          source: 'hermes',
        };
      }
    }
  } catch {
    // Abaikan jika runtime tidak mengekspos info memori JS
  }

  return {
    usedMB: null,
    limitMB: null,
    source: 'profiler-external',
  };
}

/**
 * Menghitung estimasi beban JS thread (%) berdasarkan rata-rata waktu frame
 * relatif terhadap anggaran 60 FPS (16.67 ms per frame).
 */
export function estimateJsThreadLoadPct(avgFrameTimeMs: number, fps: number): number {
  if (avgFrameTimeMs <= 0) return 0;
  const frameBudgetRatio = Math.min(avgFrameTimeMs / 16.67, 2.5);
  const fpsDropPenalty = Math.max(0, (60 - Math.min(fps, 60)) * 0.9);
  const rawPct = Math.round(frameBudgetRatio * 24 + fpsDropPenalty);
  return Math.max(5, Math.min(100, rawPct));
}

export function formatPerfTimestamp(date: Date = new Date()): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export async function savePerformanceSnapshot(snapshot: PerformanceSnapshot): Promise<void> {
  const key =
    snapshot.label === 'baseline' ? PERF_BASELINE_STORAGE_KEY : PERF_OPTIMIZED_STORAGE_KEY;
  await AsyncStorage.setItem(key, JSON.stringify(snapshot));
}

export async function loadPerformanceSnapshots(): Promise<{
  baseline: PerformanceSnapshot | null;
  optimized: PerformanceSnapshot | null;
}> {
  try {
    const [rawBase, rawOpt] = await AsyncStorage.multiGet([
      PERF_BASELINE_STORAGE_KEY,
      PERF_OPTIMIZED_STORAGE_KEY,
    ]);
    return {
      baseline: rawBase[1] ? (JSON.parse(rawBase[1]) as PerformanceSnapshot) : null,
      optimized: rawOpt[1] ? (JSON.parse(rawOpt[1]) as PerformanceSnapshot) : null,
    };
  } catch {
    return { baseline: null, optimized: null };
  }
}

export async function clearPerformanceSnapshots(): Promise<void> {
  await AsyncStorage.multiRemove([PERF_BASELINE_STORAGE_KEY, PERF_OPTIMIZED_STORAGE_KEY]);
}

export function comparePerformanceSnapshots(
  baseline: PerformanceSnapshot,
  optimized: PerformanceSnapshot
): PerformanceComparison {
  return {
    fpsDelta: optimized.fps - baseline.fps,
    cpuDelta: optimized.estimatedCpuPct - baseline.estimatedCpuPct,
    memoryDeltaMB:
      baseline.memoryUsedMB !== null && optimized.memoryUsedMB !== null
        ? Number((optimized.memoryUsedMB - baseline.memoryUsedMB).toFixed(1))
        : null,
    startupDeltaMs: optimized.startupTimeMs - baseline.startupTimeMs,
  };
}
