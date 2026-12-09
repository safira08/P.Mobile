/**
 * =========================================================================
 * [WEEK 13 - TASK 01] : REAL-TIME PERFORMANCE MONITOR HOOK
 * =========================================================================
 * Mengukur FPS, rata-rata waktu frame, jumlah jank frame (>24ms), estimasi
 * beban JS thread (CPU), dan memori runtime secara real-time menggunakan
 * requestAnimationFrame dengan cleanup otomatis (cancelAnimationFrame).
 * =========================================================================
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearPerformanceSnapshots,
  comparePerformanceSnapshots,
  estimateJsThreadLoadPct,
  formatPerfTimestamp,
  getMeasuredStartupTimeMs,
  loadPerformanceSnapshots,
  PerformanceComparison,
  PerformanceSnapshot,
  readRuntimeMemoryInfo,
  RuntimeMemoryInfo,
  savePerformanceSnapshot,
} from '../utils/performanceMonitor';

export interface LivePerformanceMetrics {
  fps: number;
  avgFrameTimeMs: number;
  jankFrames: number;
  estimatedCpuPct: number;
  memory: RuntimeMemoryInfo;
  startupTimeMs: number;
}

export interface UsePerformanceMonitorResult {
  metrics: LivePerformanceMetrics;
  isMonitoring: boolean;
  setIsMonitoring: (active: boolean) => void;
  baselineSnapshot: PerformanceSnapshot | null;
  optimizedSnapshot: PerformanceSnapshot | null;
  comparison: PerformanceComparison | null;
  captureBaseline: () => Promise<PerformanceSnapshot>;
  captureOptimized: () => Promise<PerformanceSnapshot>;
  resetSnapshots: () => Promise<void>;
}

export function usePerformanceMonitor(initialEnabled = true): UsePerformanceMonitorResult {
  const [isMonitoring, setIsMonitoring] = useState<boolean>(initialEnabled);
  const [metrics, setMetrics] = useState<LivePerformanceMetrics>(() => ({
    fps: 60,
    avgFrameTimeMs: 16.7,
    jankFrames: 0,
    estimatedCpuPct: 24,
    memory: readRuntimeMemoryInfo(),
    startupTimeMs: getMeasuredStartupTimeMs(),
  }));

  const [baselineSnapshot, setBaselineSnapshot] = useState<PerformanceSnapshot | null>(null);
  const [optimizedSnapshot, setOptimizedSnapshot] = useState<PerformanceSnapshot | null>(null);
  const latestMetricsRef = useRef<LivePerformanceMetrics>(metrics);

  useEffect(() => {
    latestMetricsRef.current = metrics;
  }, [metrics]);

  // Muat snapshot baseline & hasil optimasi tersimpan dari AsyncStorage
  useEffect(() => {
    let isMounted = true;
    loadPerformanceSnapshots()
      .then(({ baseline, optimized }) => {
        if (!isMounted) return;
        setBaselineSnapshot(baseline);
        setOptimizedSnapshot(optimized);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  // Sampling FPS & durasi frame menggunakan requestAnimationFrame (interval 1 detik)
  useEffect(() => {
    if (!isMonitoring) {
      return;
    }

    let rafId: number | null = null;
    let isCancelled = false;
    let frameCount = 0;
    let jankCount = 0;
    let totalFrameDelta = 0;
    let windowStart = Date.now();
    let lastFrameTime = windowStart;

    const tick = () => {
      if (isCancelled) return;

      const now = Date.now();
      const delta = now - lastFrameTime;
      lastFrameTime = now;

      if (delta > 0 && delta < 1000) {
        frameCount += 1;
        totalFrameDelta += delta;
        if (delta > 24) {
          jankCount += 1;
        }
      }

      const elapsed = now - windowStart;
      if (elapsed >= 1000) {
        const computedFps = Math.min(60, Math.max(1, Math.round((frameCount * 1000) / elapsed)));
        const avgMs =
          frameCount > 0 ? Number((totalFrameDelta / frameCount).toFixed(1)) : 16.7;
        const cpuPct = estimateJsThreadLoadPct(avgMs, computedFps);
        const memory = readRuntimeMemoryInfo();

        setMetrics({
          fps: computedFps,
          avgFrameTimeMs: avgMs,
          jankFrames: jankCount,
          estimatedCpuPct: cpuPct,
          memory,
          startupTimeMs: getMeasuredStartupTimeMs(),
        });

        frameCount = 0;
        jankCount = 0;
        totalFrameDelta = 0;
        windowStart = now;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      isCancelled = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [isMonitoring]);

  const buildSnapshot = useCallback(
    (label: 'baseline' | 'optimized'): PerformanceSnapshot => {
      const current = latestMetricsRef.current;
      return {
        label,
        fps: current.fps,
        avgFrameTimeMs: current.avgFrameTimeMs,
        jankFrames: current.jankFrames,
        estimatedCpuPct: current.estimatedCpuPct,
        memoryUsedMB: current.memory.usedMB,
        memoryLimitMB: current.memory.limitMB,
        memorySource: current.memory.source,
        startupTimeMs: current.startupTimeMs,
        capturedAt: formatPerfTimestamp(),
      };
    },
    []
  );

  const captureBaseline = useCallback(async () => {
    const snap = buildSnapshot('baseline');
    await savePerformanceSnapshot(snap);
    setBaselineSnapshot(snap);
    return snap;
  }, [buildSnapshot]);

  const captureOptimized = useCallback(async () => {
    const snap = buildSnapshot('optimized');
    await savePerformanceSnapshot(snap);
    setOptimizedSnapshot(snap);
    return snap;
  }, [buildSnapshot]);

  const resetSnapshots = useCallback(async () => {
    await clearPerformanceSnapshots();
    setBaselineSnapshot(null);
    setOptimizedSnapshot(null);
  }, []);

  const comparison =
    baselineSnapshot && optimizedSnapshot
      ? comparePerformanceSnapshots(baselineSnapshot, optimizedSnapshot)
      : null;

  return {
    metrics,
    isMonitoring,
    setIsMonitoring,
    baselineSnapshot,
    optimizedSnapshot,
    comparison,
    captureBaseline,
    captureOptimized,
    resetSnapshots,
  };
}
