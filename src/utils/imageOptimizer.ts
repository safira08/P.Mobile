/**
 * =========================================================================
 * [WEEK 13 - SLIDE 9] : IMAGE OPTIMIZATION, RESIZING & CACHE UTILITY
 * =========================================================================
 * - Mengatur preset dimensi & kualitas gambar sesuai kebutuhan UI
 *   (thumbnail kartu 480px, pratinjau dokumen 720px, avatar 360px).
 * - Mengompresi & mengubah ukuran gambar yang dipilih di Web (HTML5 Canvas)
 *   sehingga file 1920x1080 (~1.8 MB) diperkecil ke <=720px (~150-250 KB).
 * - Menyediakan helper pembersihan cache memori & disk expo-image.
 * =========================================================================
 */

import { Image as ExpoImage } from 'expo-image';
import { Platform } from 'react-native';

export type ImageOptimizationPreset = 'avatar' | 'thumbnail' | 'detail';

export const IMAGE_PRESETS: Record<
  ImageOptimizationPreset,
  { maxWidth: number; quality: number; urlQuality: number }
> = {
  avatar: {
    maxWidth: 360,
    quality: 0.65,
    urlQuality: 65,
  },
  thumbnail: {
    maxWidth: 480,
    quality: 0.68,
    urlQuality: 68,
  },
  detail: {
    maxWidth: 720,
    quality: 0.72,
    urlQuality: 75,
  },
};

export const OPTIMIZED_IMAGE_CACHE_POLICY = 'memory-disk' as const;

export function formatBytes(bytes?: number): string | undefined {
  if (bytes === undefined || Number.isNaN(bytes)) {
    return undefined;
  }
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Menyesuaikan parameter resolusi & kompresi untuk URL gambar remote
 * (seperti Unsplash) agar tidak mengunduh resolusi melebihi ukuran UI.
 */
export function getOptimizedImageUrl(
  uri?: string | null,
  preset: ImageOptimizationPreset = 'thumbnail'
): string | undefined {
  if (!uri) return undefined;
  const config = IMAGE_PRESETS[preset];

  try {
    if (!uri.startsWith('http://') && !uri.startsWith('https://')) {
      return uri;
    }
    const parsed = new URL(uri);
    if (parsed.hostname.includes('images.unsplash.com')) {
      parsed.searchParams.set('w', String(config.maxWidth));
      parsed.searchParams.set('q', String(config.urlQuality));
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('fit', 'crop');
      return parsed.toString();
    }
    return uri;
  } catch {
    return uri;
  }
}

export interface WebCompressedImageResult {
  blob: Blob;
  uri: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  savingsPct: number;
}

/**
 * Mengubah ukuran & mengompresi file gambar di platform Web menggunakan
 * HTML5 Canvas agar ukuran payload & penggunaan RAM tetap ringan.
 */
export async function compressWebImageFile(
  file: File,
  preset: ImageOptimizationPreset = 'detail'
): Promise<WebCompressedImageResult | null> {
  if (
    Platform.OS !== 'web' ||
    typeof document === 'undefined' ||
    typeof window === 'undefined' ||
    typeof window.Image === 'undefined'
  ) {
    return null;
  }

  if (!file.type.startsWith('image/')) {
    return null;
  }

  const { maxWidth, quality } = IMAGE_PRESETS[preset];
  const sourceUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Gagal memuat gambar untuk kompresi.'));
      element.src = sourceUrl;
    });

    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const compressedBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
    });

    if (!compressedBlob) {
      return null;
    }

    // Jika hasil kompresi kebetulan lebih besar dari asli (mis. gambar sangat kecil), pakai asli
    const finalBlob = compressedBlob.size < file.size ? compressedBlob : file;
    const finalUri = URL.createObjectURL(finalBlob);
    const savingsPct =
      file.size > 0 ? Math.max(0, Math.round(((file.size - finalBlob.size) / file.size) * 100)) : 0;

    return {
      blob: finalBlob,
      uri: finalUri,
      originalBytes: file.size,
      compressedBytes: finalBlob.size,
      width: targetWidth,
      height: targetHeight,
      savingsPct,
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export async function clearExpoImageCache(): Promise<boolean> {
  try {
    const clearedMem = await ExpoImage.clearMemoryCache();
    const clearedDisk = await ExpoImage.clearDiskCache();
    return Boolean(clearedMem || clearedDisk);
  } catch {
    return false;
  }
}
