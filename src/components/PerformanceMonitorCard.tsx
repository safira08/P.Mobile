/**
 * =========================================================================
 * [WEEK 13 - TASK 01 & SLIDE 9] : PERFORMANCE MONITOR & CACHE CONTROL CARD
 * =========================================================================
 * Menampilkan metrik performa secara langsung (FPS, beban JS/CPU, RAM/Heap,
 * Startup Time), pencatatan Baseline vs Sesudah Optimasi, serta kontrol
 * pembersihan cache expo-image.
 * =========================================================================
 */

import React, { memo, useCallback, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePerformanceMonitor } from '../hooks/usePerformanceMonitor';
import { clearExpoImageCache } from '../utils/imageOptimizer';

interface PerformanceMonitorCardProps {
  isDark?: boolean;
}

function PerformanceMonitorCardComponent({
  isDark = false,
}: PerformanceMonitorCardProps) {
  const {
    metrics,
    isMonitoring,
    setIsMonitoring,
    baselineSnapshot,
    optimizedSnapshot,
    comparison,
    captureBaseline,
    captureOptimized,
    resetSnapshots,
  } = usePerformanceMonitor(true);

  const [cacheNotice, setCacheNotice] = useState<string | null>(null);

  const fpsColor =
    metrics.fps >= 55 ? '#059669' : metrics.fps >= 40 ? '#D97706' : '#DC2626';

  const handleCaptureBaseline = useCallback(async () => {
    const snap = await captureBaseline();
    Alert.alert(
      'Baseline Tercatat ✓',
      `Kondisi awal disimpan pada ${snap.capturedAt}:\n• FPS: ${snap.fps} fps\n• Beban JS/CPU: ${snap.estimatedCpuPct}%\n• Memori: ${snap.memoryUsedMB !== null ? `${snap.memoryUsedMB} MB` : 'Pantau via Android Studio / Xcode Profiler'}\n• Startup: ${snap.startupTimeMs} ms`
    );
  }, [captureBaseline]);

  const handleCaptureOptimized = useCallback(async () => {
    const snap = await captureOptimized();
    Alert.alert(
      'Hasil Optimasi Tercatat ✓',
      `Kondisi sesudah optimasi disimpan pada ${snap.capturedAt}:\n• FPS: ${snap.fps} fps\n• Beban JS/CPU: ${snap.estimatedCpuPct}%\n• Memori: ${snap.memoryUsedMB !== null ? `${snap.memoryUsedMB} MB` : 'Pantau via Android Studio / Xcode Profiler'}`
    );
  }, [captureOptimized]);

  const handleClearImageCache = useCallback(async () => {
    const ok = await clearExpoImageCache();
    setCacheNotice(
      ok
        ? 'Cache memori & disk expo-image berhasil dibersihkan.'
        : 'Cache gambar dibersihkan (mode web menggunakan cache browser).'
    );
  }, []);

  const handleToggleMonitoring = useCallback(() => {
    setIsMonitoring(!isMonitoring);
  }, [isMonitoring, setIsMonitoring]);

  return (
    <View style={[styles.card, isDark && styles.cardDark]}>
      <View style={styles.badgeRow}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>WEEK 13 • TASK 01 • PERFORMANCE MONITOR</Text>
        </View>
        <Pressable
          style={[styles.togglePill, !isMonitoring && styles.togglePillPaused]}
          onPress={handleToggleMonitoring}
        >
          <Text style={[styles.togglePillText, !isMonitoring && styles.togglePillTextPaused]}>
            {isMonitoring ? '● LIVE' : '⏸ JEDA'}
          </Text>
        </Pressable>
      </View>

      <Text style={[styles.title, isDark && styles.textLight]}>
        Monitoring Performa & Optimasi Media
      </Text>
      <Text style={[styles.subtitle, isDark && styles.textMutedDark]}>
        Pantau FPS, estimasi beban JS thread (CPU), penggunaan memori, dan waktu startup untuk
        mencatat baseline sebelum dan sesudah optimasi.
      </Text>

      {/* Grid 4 Indikator Utama */}
      <View style={styles.metricsGrid}>
        <View style={[styles.metricBox, isDark && styles.metricBoxDark]}>
          <Text style={[styles.metricLabel, isDark && styles.textMutedDark]}>FRAME RATE</Text>
          <Text style={[styles.metricValue, { color: fpsColor }]}>{metrics.fps} FPS</Text>
          <Text style={[styles.metricSub, isDark && styles.textMutedDark]}>
            {metrics.avgFrameTimeMs} ms/frame
          </Text>
        </View>

        <View style={[styles.metricBox, isDark && styles.metricBoxDark]}>
          <Text style={[styles.metricLabel, isDark && styles.textMutedDark]}>JS / CPU LOAD</Text>
          <Text style={[styles.metricValue, isDark && styles.textLight]}>
            {metrics.estimatedCpuPct}%
          </Text>
          <Text style={[styles.metricSub, isDark && styles.textMutedDark]}>
            Jank: {metrics.jankFrames} frame
          </Text>
        </View>

        <View style={[styles.metricBox, isDark && styles.metricBoxDark]}>
          <Text style={[styles.metricLabel, isDark && styles.textMutedDark]}>MEMORY / RAM</Text>
          <Text style={[styles.metricValue, isDark && styles.textLight]}>
            {metrics.memory.usedMB !== null ? `${metrics.memory.usedMB} MB` : 'Native'}
          </Text>
          <Text style={[styles.metricSub, isDark && styles.textMutedDark]}>
            {metrics.memory.source === 'js-heap'
              ? 'JS Heap (Browser)'
              : metrics.memory.source === 'hermes'
                ? 'Hermes Heap'
                : 'Cek Profiler OS'}
          </Text>
        </View>

        <View style={[styles.metricBox, isDark && styles.metricBoxDark]}>
          <Text style={[styles.metricLabel, isDark && styles.textMutedDark]}>STARTUP TIME</Text>
          <Text style={[styles.metricValue, isDark && styles.textLight]}>
            {metrics.startupTimeMs} ms
          </Text>
          <Text style={[styles.metricSub, isDark && styles.textMutedDark]}>
            Platform: {Platform.OS}
          </Text>
        </View>
      </View>

      {/* Status Optimasi Data & Gambar */}
      <View style={[styles.infoBox, isDark && styles.infoBoxDark]}>
        <Text style={[styles.infoTitle, isDark && styles.textLight]}>
          Optimasi Data & Gambar Aktif (Slide 9)
        </Text>
        <Text style={[styles.infoLine, isDark && styles.textMutedDark]}>
          • Rendering Gambar: expo-image (memory-disk cache, thumbnail 480px, detail 720px)
        </Text>
        <Text style={[styles.infoLine, isDark && styles.textMutedDark]}>
          • Kompresi Upload: Resize maks 720px & kualitas kompresi 65–70%
        </Text>
        <Text style={[styles.infoLine, isDark && styles.textMutedDark]}>
          • Daftar Materi & Tugas: FlatList virtualized + Pagination bertahap
        </Text>
        <Text style={[styles.infoLine, isDark && styles.textMutedDark]}>
          • Optimasi Rendering (Task 02): React.memo, useMemo, useCallback & pemisahan komponen
        </Text>
      </View>

      {/* Kontrol Rekam Baseline & Hasil Optimasi */}
      <View style={styles.actionsCol}>
        <View style={styles.actionsRow}>
          <Pressable style={styles.primaryBtn} onPress={handleCaptureBaseline}>
            <Text style={styles.primaryBtnText}>📊 Catat Baseline</Text>
          </Pressable>
          <Pressable style={styles.successBtn} onPress={handleCaptureOptimized}>
            <Text style={styles.successBtnText}>⚡ Catat Sesudah</Text>
          </Pressable>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            style={[styles.secondaryBtn, isDark && styles.secondaryBtnDark]}
            onPress={handleClearImageCache}
          >
            <Text style={[styles.secondaryBtnText, isDark && styles.textLight]}>
              🧹 Bersihkan Cache Gambar
            </Text>
          </Pressable>
          <Pressable style={styles.dangerBtn} onPress={resetSnapshots}>
            <Text style={styles.dangerBtnText}>↺ Reset</Text>
          </Pressable>
        </View>
      </View>

      {cacheNotice && (
        <Text style={[styles.cacheNotice, isDark && styles.textMutedDark]}>{cacheNotice}</Text>
      )}

      {/* Tabel Ringkas Perbandingan Sebelum vs Sesudah */}
      {(baselineSnapshot || optimizedSnapshot) && (
        <View style={[styles.compareBox, isDark && styles.compareBoxDark]}>
          <Text style={[styles.compareTitle, isDark && styles.textLight]}>
            Catatan Pengukuran (Sebelum vs Sesudah)
          </Text>

          <View style={styles.compareRow}>
            <View style={[styles.compareCol, isDark && styles.compareColDark]}>
              <Text style={styles.compareTag}>SEBELUM (BASELINE)</Text>
              {baselineSnapshot ? (
                <>
                  <Text style={[styles.compareMain, isDark && styles.textLight]}>
                    {baselineSnapshot.fps} FPS
                  </Text>
                  <Text style={[styles.compareMeta, isDark && styles.textMutedDark]}>
                    CPU {baselineSnapshot.estimatedCpuPct}% •{' '}
                    {baselineSnapshot.memoryUsedMB !== null
                      ? `${baselineSnapshot.memoryUsedMB} MB`
                      : 'Profiler OS'}
                  </Text>
                  <Text style={[styles.compareTime, isDark && styles.textMutedDark]}>
                    {baselineSnapshot.capturedAt}
                  </Text>
                </>
              ) : (
                <Text style={[styles.compareMeta, isDark && styles.textMutedDark]}>
                  Belum dicatat
                </Text>
              )}
            </View>

            <View style={[styles.compareCol, styles.compareColAfter, isDark && styles.compareColDark]}>
              <Text style={[styles.compareTag, { color: '#059669' }]}>SESUDAH (OPTIMIZED)</Text>
              {optimizedSnapshot ? (
                <>
                  <Text style={[styles.compareMain, { color: '#059669' }]}>
                    {optimizedSnapshot.fps} FPS
                  </Text>
                  <Text style={[styles.compareMeta, isDark && styles.textMutedDark]}>
                    CPU {optimizedSnapshot.estimatedCpuPct}% •{' '}
                    {optimizedSnapshot.memoryUsedMB !== null
                      ? `${optimizedSnapshot.memoryUsedMB} MB`
                      : 'Profiler OS'}
                  </Text>
                  <Text style={[styles.compareTime, isDark && styles.textMutedDark]}>
                    {optimizedSnapshot.capturedAt}
                  </Text>
                </>
              ) : (
                <Text style={[styles.compareMeta, isDark && styles.textMutedDark]}>
                  Belum dicatat
                </Text>
              )}
            </View>
          </View>

          {comparison && (
            <Text style={[styles.deltaSummary, isDark && styles.textMutedDark]}>
              Selisih: FPS {comparison.fpsDelta >= 0 ? `+${comparison.fpsDelta}` : comparison.fpsDelta}{' '}
              • CPU {comparison.cpuDelta >= 0 ? `+${comparison.cpuDelta}%` : `${comparison.cpuDelta}%`}
              {comparison.memoryDeltaMB !== null
                ? ` • RAM ${comparison.memoryDeltaMB >= 0 ? `+${comparison.memoryDeltaMB}` : comparison.memoryDeltaMB} MB`
                : ''}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const PerformanceMonitorCard = memo(PerformanceMonitorCardComponent);
PerformanceMonitorCard.displayName = 'PerformanceMonitorCard';

export default PerformanceMonitorCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  badge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  badgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#1D4ED8',
    letterSpacing: 0.4,
  },
  togglePill: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  togglePillPaused: {
    backgroundColor: '#E2E8F0',
  },
  togglePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
  },
  togglePillTextPaused: {
    color: '#475569',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F2850',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
    marginBottom: 12,
  },
  textLight: {
    color: '#F8FAFC',
  },
  textMutedDark: {
    color: '#94A3B8',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  metricBox: {
    width: '48.5%',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
  },
  metricBoxDark: {
    backgroundColor: '#0F172A',
    borderColor: '#334155',
  },
  metricLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F2850',
    marginTop: 3,
  },
  metricSub: {
    fontSize: 10.5,
    color: '#64748B',
    marginTop: 2,
  },
  infoBox: {
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 12,
    padding: 11,
    marginBottom: 12,
    gap: 3,
  },
  infoBoxDark: {
    backgroundColor: '#0F172A',
    borderColor: '#334155',
  },
  infoTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0369A1',
    marginBottom: 2,
  },
  infoLine: {
    fontSize: 11,
    color: '#334155',
    lineHeight: 16,
  },
  actionsCol: {
    gap: 8,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: '#0F2850',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  successBtn: {
    flex: 1,
    backgroundColor: '#059669',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  successBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  secondaryBtn: {
    flex: 2,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  secondaryBtnDark: {
    backgroundColor: '#0F172A',
    borderColor: '#475569',
  },
  secondaryBtnText: {
    color: '#1E293B',
    fontSize: 11.5,
    fontWeight: '700',
  },
  dangerBtn: {
    flex: 1,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  dangerBtnText: {
    color: '#DC2626',
    fontSize: 11.5,
    fontWeight: '700',
  },
  cacheNotice: {
    marginTop: 8,
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
  },
  compareBox: {
    marginTop: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 11,
  },
  compareBoxDark: {
    backgroundColor: '#0F172A',
    borderColor: '#334155',
  },
  compareTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F2850',
    marginBottom: 8,
  },
  compareRow: {
    flexDirection: 'row',
    gap: 8,
  },
  compareCol: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 9,
  },
  compareColAfter: {
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
  },
  compareColDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  compareTag: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  compareMain: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0F2850',
    marginTop: 3,
  },
  compareMeta: {
    fontSize: 10.5,
    color: '#475569',
    marginTop: 2,
  },
  compareTime: {
    fontSize: 9.5,
    color: '#94A3B8',
    marginTop: 2,
  },
  deltaSummary: {
    marginTop: 8,
    fontSize: 11,
    fontWeight: '700',
    color: '#0F2850',
  },
});
