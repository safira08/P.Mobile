/**
 * =========================================================================
 * [WEEK 7 & WEEK 13] : CENTRALIZED MEDIA PICKER WITH IMAGE COMPRESSION
 * =========================================================================
 * - Mengompresi gambar yang dipilih dari kamera/galeri secara terpusat
 *   menggunakan preset kualitas (avatar: 0.65, dokumen: 0.70).
 * - Pada platform Web, gambar otomatis di-resize (maks 720px / 360px) &
 *   dikompresi menggunakan HTML5 Canvas via imageOptimizer.
 * =========================================================================
 */

import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';
import {
  compressWebImageFile,
  formatBytes,
  IMAGE_PRESETS,
  ImageOptimizationPreset,
} from './imageOptimizer';

export interface PickedMediaResult {
  uri: string;
  name: string;
  type: string;
  size?: string;
  originalSize?: string;
  savingsPct?: number;
  dimensions?: { width: number; height: number };
  isImage: boolean;
  rawFile?: Blob;
}

function showPickerError(title: string, message: string): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`${title}\n${message}`);
    return;
  }

  Alert.alert(title, message);
}

async function normalizePickedImageAsset(
  asset: ImagePicker.ImagePickerAsset,
  fallbackPrefix: string,
  preset: ImageOptimizationPreset
): Promise<PickedMediaResult> {
  const defaultName = asset.fileName || `${fallbackPrefix}_${Date.now()}.jpg`;
  const defaultType = asset.mimeType || 'image/jpeg';

  // Pada Web, lakukan resize & kompresi nyata menggunakan Canvas
  if (Platform.OS === 'web' && typeof File !== 'undefined' && asset.file instanceof File) {
    const compressed = await compressWebImageFile(asset.file, preset);
    if (compressed) {
      return {
        uri: compressed.uri,
        name: defaultName.replace(/\.(png|webp)$/i, '.jpg'),
        type: 'image/jpeg',
        size: formatBytes(compressed.compressedBytes),
        originalSize: formatBytes(compressed.originalBytes),
        savingsPct: compressed.savingsPct,
        dimensions: { width: compressed.width, height: compressed.height },
        isImage: true,
        rawFile: compressed.blob,
      };
    }
  }

  return {
    uri: asset.uri,
    name: defaultName,
    type: defaultType,
    size: formatBytes(asset.fileSize),
    dimensions:
      asset.width && asset.height ? { width: asset.width, height: asset.height } : undefined,
    isImage: true,
    rawFile: asset.file,
  };
}

export async function takePhotoWithCamera(
  aspect: [number, number] = [1, 1],
  preset: ImageOptimizationPreset = 'avatar'
): Promise<PickedMediaResult | null> {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      showPickerError(
        'Izin Kamera Ditolak',
        'Aplikasi membutuhkan izin akses kamera untuk mengambil foto secara langsung.'
      );
      return null;
    }
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: IMAGE_PRESETS[preset].quality,
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  return normalizePickedImageAsset(result.assets[0], 'kamera', preset);
}

export async function pickImageFromGallery(
  aspect: [number, number] = [1, 1],
  preset: ImageOptimizationPreset = 'avatar'
): Promise<PickedMediaResult | null> {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showPickerError(
        'Izin Galeri Ditolak',
        'Aplikasi membutuhkan izin akses galeri foto untuk memilih gambar.'
      );
      return null;
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: IMAGE_PRESETS[preset].quality,
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  return normalizePickedImageAsset(result.assets[0], 'galeri', preset);
}

export async function pickDocumentFile(
  type: string | string[] = 'application/pdf'
): Promise<PickedMediaResult | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type,
    copyToCacheDirectory: true,
    base64: false,
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  const asset = result.assets[0];
  const mimeType = asset.mimeType || 'application/octet-stream';
  const isImage = mimeType.startsWith('image/');

  if (isImage && Platform.OS === 'web' && typeof File !== 'undefined' && asset.file instanceof File) {
    const compressed = await compressWebImageFile(asset.file, 'detail');
    if (compressed) {
      return {
        uri: compressed.uri,
        name: asset.name,
        type: 'image/jpeg',
        size: formatBytes(compressed.compressedBytes),
        originalSize: formatBytes(compressed.originalBytes),
        savingsPct: compressed.savingsPct,
        dimensions: { width: compressed.width, height: compressed.height },
        isImage: true,
        rawFile: compressed.blob,
      };
    }
  }

  return {
    uri: asset.uri,
    name: asset.name,
    type: mimeType,
    size: formatBytes(asset.size),
    isImage,
    rawFile: asset.file,
  };
}

export function showMediaPickerError(title: string, error: unknown): void {
  const message =
    error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak diketahui.';
  showPickerError(title, message);
}
