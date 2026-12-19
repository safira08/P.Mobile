/**
 * =========================================================================
 * [WEEK 14 - TASK 03] : RESPONSIVE LAYOUT HOOK (SMARTPHONE, TABLET & ORIENTATION)
 * =========================================================================
 * Menyesuaikan tata letak SIMAK secara dinamis berdasarkan dimensi jendela
 * (width, height), orientasi (portrait/landscape), dan kategori perangkat:
 * - Small smartphone (< 360px)
 * - Standard smartphone (360px – 767px)
 * - Tablet / layar lebar (>= 768px)
 * =========================================================================
 */

import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

export type DeviceCategory = 'small-phone' | 'phone' | 'tablet';

export interface ResponsiveLayoutMetrics {
  width: number;
  height: number;
  deviceCategory: DeviceCategory;
  isSmallPhone: boolean;
  isTablet: boolean;
  isLandscape: boolean;
  /** Lebar maksimum container utama untuk halaman konten (Dashboard, Settings, Todo, Lokasi) */
  contentMaxWidth: number;
  /** Lebar maksimum container form (Login, Splash) agar tetap proporsional di tablet */
  formMaxWidth: number;
  /** Padding horizontal adaptif */
  horizontalPadding: number;
  /** Tinggi adaptif area peta agar tidak meluap di layar kecil atau landscape */
  mapHeight: number;
}

export function useResponsiveLayout(): ResponsiveLayoutMetrics {
  const { width, height } = useWindowDimensions();

  return useMemo(() => {
    const isSmallPhone = width < 360;
    const isTablet = width >= 768;
    const isLandscape = width > height;

    const deviceCategory: DeviceCategory = isTablet
      ? 'tablet'
      : isSmallPhone
        ? 'small-phone'
        : 'phone';

    const contentMaxWidth = isTablet ? 720 : 480;
    const formMaxWidth = isTablet ? 520 : 440;
    const horizontalPadding = isSmallPhone ? 12 : isTablet ? 24 : 16;
    const mapHeight = isLandscape
      ? Math.max(200, Math.min(280, Math.round(height * 0.45)))
      : Math.max(240, Math.min(360, Math.round(height * 0.38)));

    return {
      width,
      height,
      deviceCategory,
      isSmallPhone,
      isTablet,
      isLandscape,
      contentMaxWidth,
      formMaxWidth,
      horizontalPadding,
      mapHeight,
    };
  }, [width, height]);
}
