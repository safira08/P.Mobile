/**
 * =========================================================================
 * DASHBOARD UTAMA APLIKASI SIMAK
 * =========================================================================
 * [WEEK 2] : Tampilan Dashboard, Bottom Navigation Tabs, Beranda, & Search.
 * [WEEK 4] : Integrasi REST API Catatan Kuliah & Dynamic State Management.
 * [WEEK 6] : Error Handling & Offline State Banner (Sprint 05).
 * [WEEK 7] : Akses Hardware & Runtime Permissions (Kamera / Galeri Ubah Foto Profil).
 * [WEEK 9] : Location-Based Services (LBS):
 *            - Dialog pernyataan izin akses lokasi pasca-login (myBCA style).
 *            - Pengambilan koordinat GPS Device nyata & Reverse Geocoding.
 *            - Kartu lokasi kondisional di Tab Profil setelah izin disetujui.
 * [WEEK 11 - TASK 01] : Implement Global State (Context API):
 *            - Menggunakan AuthContext sebagai Single Source of Truth lintas halaman.
 *            - Sinkronisasi data profil pengguna (nama, NIM, jurusan, semester, foto)
 *              secara real-time antara Beranda (Home), Profil, dan Pengaturan (Settings).
 *            - Modal Edit Profil di Tab Profil untuk menguji perubahan global state.
 * [WEEK 12 - TASK 02] : Implement Persistence (AsyncStorage):
 *            - Memulihkan profil pengguna, tema (Terang/Gelap), status notifikasi,
 *              dan filter kesulitan catatan default setelah aplikasi dimulai ulang.
 * [WEEK 12 - TASK 03] : Handle App Lifecycle (React Native AppState):
 *            - Mendeteksi perpindahan foreground (active), inactive, dan background.
 *            - Menyinkronkan kembali koneksi NetInfo & izin lokasi saat kembali aktif
 *              tanpa menghilangkan state tab, pencarian, maupun draft pengguna.
 *            - Membersihkan listener dengan subscription.remove() saat unmount.
 * [WEEK 13 - TASK 02] : Optimize Application Rendering:
 *            - Pemisahan komponen (BerandaNoteCard & BerandaListHeader) + React.memo.
 *            - useMemo untuk penyaringan daftar materi, pagination, statistik profil,
 *              pencarian mata kuliah, dan daftar bookmark.
 *            - useCallback untuk menstabilkan handler & renderItem FlatList.
 * =========================================================================
 */

import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image as ExpoImage } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

let ImagePicker: typeof import('expo-image-picker') | null = null;
if (Platform.OS !== 'web') {
  ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
}
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useAuth } from '../context/AuthContext';
import { useAppLifecycle } from '../hooks/useAppLifecycle';
import BerandaListHeader from '../components/BerandaListHeader';
import BerandaNoteCard from '../components/BerandaNoteCard';
import UnggahScreen from '../components/UnggahScreen';
import {
  pickDocumentFile,
  pickImageFromGallery,
  PickedMediaResult,
  showMediaPickerError,
  takePhotoWithCamera,
} from '../utils/mediaPicker';
import {
  compressWebImageFile,
  getOptimizedImageUrl,
  IMAGE_PRESETS,
  OPTIMIZED_IMAGE_CACHE_POLICY,
} from '../utils/imageOptimizer';
import { markDashboardReady } from '../utils/performanceMonitor';
import * as Location from 'expo-location';
import {
  calculateHaversineDistance,
  GEOFENCE_INFORMATIKA,
  getGeofenceNotification,
  getSavedDeviceLocation,
  performReverseGeocode,
  saveDeviceLocation,
} from '../utils/lbsService';
import {
  registerForPushNotificationsAsync,
  sendDownloadSuccessNotification,
  setupNotificationResponseListener,
} from '../utils/notificationService';

// ==========================================
// TIPE DATA & TINGKAT KESULITAN MATERI
// ==========================================
export type DifficultyLevel = 'dasar' | 'menengah' | 'sulit' | 'eksklusif';

export interface NoteItem {
  id: string;
  title: string;
  description: string;
  course: string;
  courseCode: string;
  semester: string;
  pages: number;
  downloads: string | number;
  upvotes: number;
  author: string;
  authorNim?: string;
  verified: boolean;
  timeAgo: string;
  difficulty: DifficultyLevel;
  difficultyLabel: string;
  price: number; // Minimal Rp10.000,00 sesuai permintaan user
  color: string;
  purchased?: boolean;
  bookmarked?: boolean;
  fileUri?: string;
  fileName?: string;
  fileType?: string;
  imageUrl?: string;
}

// Konfigurasi Tarif Sesuai Tingkat Kesulitan (Paling Murah Rp10.000,00)
export const DIFFICULTY_CONFIG: Record<
  DifficultyLevel,
  { label: string; price: number; color: string; badgeBg: string; description: string }
> = {
  dasar: {
    label: 'Tingkat Dasar',
    price: 10000, // Tarif terendah Rp10.000,00
    color: '#059669',
    badgeBg: '#D1FAE5',
    description: 'Konsep dasar, pengantar materi, dan catatan fundamental perkuliahan.',
  },
  menengah: {
    label: 'Tingkat Menengah',
    price: 15000,
    color: '#0284C7',
    badgeBg: '#E0F2FE',
    description: 'Rangkuman praktikum, tutorial studi kasus, dan query/sintaks lengkap.',
  },
  sulit: {
    label: 'Tingkat Sulit',
    price: 25000,
    color: '#D97706',
    badgeBg: '#FEF3C7',
    description: 'Algoritma kompleks, struktur data mendalam, dan analisis matematis.',
  },
  eksklusif: {
    label: 'Tingkat Eksklusif',
    price: 35000,
    color: '#7C3AED',
    badgeBg: '#EDE9FE',
    description: 'Paket komprehensif persiapan UAS, kisi-kisi teruji & master cheat sheet.',
  },
};

// ==========================================
// SVG ICONS & AVATAR ILLUSTRATION (TANPA FOTO ORANG)
// ==========================================

// 1. Clean Stylized Student Vector Avatar (Bisa diganti dengan foto profil user)
function StudentVectorAvatar({ size = 70, imageUri }: { size?: number; imageUri?: string | null }) {
  if (imageUri) {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#E2E8F0' }}>
        <ExpoImage
          source={{ uri: imageUri }}
          style={{ width: size, height: size }}
          contentFit="cover"
          cachePolicy={OPTIMIZED_IMAGE_CACHE_POLICY}
          transition={150}
        />
      </View>
    );
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Defs>
        <LinearGradient id="avatarBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#1E3A5F" />
          <Stop offset="100%" stopColor="#0F2850" />
        </LinearGradient>
      </Defs>
      {/* Background Bulat */}
      <Circle cx="50" cy="50" r="48" fill="url(#avatarBgGrad)" stroke="#E0E7FF" strokeWidth="3" />
      {/* Efek Cahaya Halus */}
      <Circle cx="50" cy="50" r="45" fill="#3B82F6" opacity="0.15" />
      {/* Baju Polo Navy Mahasiswa */}
      <Path
        d="M20 95 C 22 75, 35 68, 50 68 C 65 68, 78 75, 80 95 Z"
        fill="#1E293B"
      />
      {/* Kerah Baju */}
      <Path d="M42 68 L50 78 L58 68 Z" fill="#F8FAFC" />
      {/* Tali Lanyard UMM Biru */}
      <Path d="M45 68 L48 95" stroke="#38BDF8" strokeWidth="2.5" />
      <Path d="M55 68 L52 95" stroke="#38BDF8" strokeWidth="2.5" />
      {/* Badge Mahasiswa Mini */}
      <Rect x="46" y="82" width="8" height="11" rx="1.5" fill="#F8FAFC" stroke="#0284C7" strokeWidth="0.8" />
      {/* Leher */}
      <Rect x="44" y="54" width="12" height="16" rx="4" fill="#FCD34D" />
      {/* Wajah / Kepala */}
      <Circle cx="50" cy="44" r="18" fill="#FDE68A" />
      {/* Rambut Mahasiswa Rapi */}
      <Path
        d="M32 40 C 32 26, 68 26, 68 40 C 68 36, 66 30, 50 30 C 36 30, 32 35, 32 40 Z"
        fill="#0F172A"
      />
      {/* Kacamata Mahasiswa Keren */}
      <Rect x="38" y="41" width="9" height="7" rx="2" stroke="#1E293B" strokeWidth="1.8" fill="#E2E8F0" opacity="0.6" />
      <Rect x="53" y="41" width="9" height="7" rx="2" stroke="#1E293B" strokeWidth="1.8" fill="#E2E8F0" opacity="0.6" />
      <Path d="M47 44 L53 44" stroke="#1E293B" strokeWidth="1.5" />
      {/* Senyuman */}
      <Path d="M46 53 Q50 56 54 53" stroke="#B45309" strokeWidth="1.5" strokeLinecap="round" />
    </Svg>
  );
}

// 2. Mini Header Avatar
function MiniHeaderAvatar({ imageUri }: { imageUri?: string | null }) {
  return (
    <View style={styles.miniAvatarWrapper}>
      <StudentVectorAvatar size={34} imageUri={imageUri} />
    </View>
  );
}

// 3. Icon Dokumen SIMAK Mini
function SimakMiniIcon() {
  return (
    <Svg width={24} height={28} viewBox="0 0 30 36" fill="none">
      <Rect x="1" y="2" width="26" height="32" rx="5.5" fill="#1E3A5F" />
      <Rect x="16" y="0" width="8.5" height="11" rx="2.2" fill="#F97316" />
      <Rect x="6" y="13" width="13" height="2.2" rx="1.1" fill="#FFFFFF" />
      <Rect x="6" y="18" width="13" height="2.2" rx="1.1" fill="#FFFFFF" />
      <Rect x="6" y="23" width="9.5" height="2.2" rx="1.1" fill="#FFFFFF" />
    </Svg>
  );
}

// 4. Icon Lonceng Notifikasi
function BellIcon({ size = 20, color = '#1F2937' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M18 8A6 6 0 0 0 6 8C6 15 3 17 3 17H21S18 15 18 8"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M13.73 21A2 2 0 0 1 10.27 21"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// 5. Bottom Nav Icon: Home / Beranda
function HomeNavIcon({ size = 22, color = '#6B7280' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 9.5L12 3L21 9.5V20C21 20.5523 20.5523 21 20 21H15V15H9V21H4C3.44772 21 3 20.5523 3 20V9.5Z"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// 6. Bottom Nav Icon: Cari MK (Topi Wisuda)
function GraduationCapNavIcon({ size = 22, color = '#6B7280' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3L1 9L12 15L21 10.09V17H23V9L12 3Z" fill={color} />
      <Path
        d="M5 13.18V17.5C5 19.99 8.13 22 12 22C15.87 22 19 19.99 19 17.5V13.18L12 17L5 13.18Z"
        fill={color}
      />
    </Svg>
  );
}

// 7. Bottom Nav Icon: Bookmark
function BookmarkNavIcon({ size = 20, color = '#6B7280' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M19 21L12 16L5 21V5C5 3.89543 5.89543 3 7 3H17C18.1046 3 19 3.89543 19 5V21Z"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// 8. Bottom Nav Icon: Profil
function ProfileNavIcon({ size = 22, color = '#6B7280' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20 21V19C20 16.7909 18.2091 15 16 15H8C5.79086 15 4 16.7909 4 19V21"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="12" cy="7" r="4" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// 9. Icon Thumbs Up
function ThumbsUpIcon({ size = 15, color = '#F97316' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M14 9V5A3 3 0 0 0 11 2L7 11V22H18.28A2 2 0 0 0 20.24 20.38L21.84 12.38A2 2 0 0 0 19.88 10H14Z"
        fill={color}
      />
      <Path d="M7 22H4A2 2 0 0 1 2 20V13A2 2 0 0 1 4 11H7" stroke={color} strokeWidth="2" />
    </Svg>
  );
}

// 10. Icon Unduhan / Download
function DownloadIcon({ size = 15, color = '#6B7280' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M21 15V19C21 20.1046 20.1046 21 19 21H5C3.89543 21 3 20.1046 3 19V15"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M7 10L12 15L17 10M12 15V3"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// 11. Icon Catatan (Double Document)
function NotesStackIcon({ size = 20, color = '#0284C7' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="8" y="2" width="13" height="17" rx="2" stroke={color} strokeWidth="2" />
      <Path d="M4 6H3C2.44772 6 2 6.44772 2 7V21C2 21.5523 2.44772 22 3 22H16C16.5523 22 17 21.5523 17 21V20" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <Path d="M12 7H17M12 11H17M12 15H15" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

// 12. Icon Terverifikasi (Checkmark)
function VerifiedCheckIcon({ size = 13, color = '#0284C7' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth="2" fill="none" />
      <Path d="M8 12L11 15L16 9" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// 13. Icon Pencarian / Search
function SearchIcon({ size = 18, color = '#64748B' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="11" cy="11" r="8" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M21 21L16.65 16.65" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// 15. Icon Gembok / Kunci Pembayaran
function LockIcon({ size = 14, color = '#B45309' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="11" width="18" height="11" rx="2" stroke={color} strokeWidth="2" fill="none" />
      <Path d="M7 11V7A5 5 0 0 1 17 7V11" stroke={color} strokeWidth="2" />
    </Svg>
  );
}

// 16. Icon Wifi Terputus (Offline State)
function OfflineWifiVectorIcon({ size = 44, color = '#DC2626' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M1 1L23 23" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <Path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <Path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <Path d="M10.71 15.05A6 6 0 0 1 12 15a5.95 5.95 0 0 1 3.29.98" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <Path d="M1.42 9a16 16 0 0 1 8.58-4.2" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <Path d="M14 4.8A16.03 16.03 0 0 1 22.58 9" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <Circle cx="12" cy="19" r="1.5" fill={color} />
    </Svg>
  );
}

// 17. Icon Peringatan Kesalahan (Error State)
function AlertTriangleVectorIcon({ size = 44, color = '#DC2626' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M10.29 3.86L1.82 18A2 2 0 0 0 3.55 21H20.45A2 2 0 0 0 22.18 18L13.71 3.86A2 2 0 0 0 10.29 3.86Z"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M12 9V13" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <Circle cx="12" cy="17" r="1.2" fill={color} />
    </Svg>
  );
}

// 18. Icon Muat Ulang (Retry / Coba Lagi)
function RetryVectorIcon({ size = 18, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M23 4V10H17"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M20.49 15A9 9 0 1 1 21.21 8L23 10"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// ==========================================
// DATA UTAMA CATATAN & RANGKUMAN KAMPUS
// ==========================================
const INITIAL_NOTES: NoteItem[] = [
  {
    id: 'note-1',
    title: 'Rangkuman Eksklusif: Binary Search Tree, AVL Tree & Graph Traversal',
    description:
      'Catatan komprehensif struktur data pohon seimbang dan implementasi praktis algoritma DFS/BFS beserta studi kasus ujian.',
    course: 'Struktur Data & Algoritma',
    courseCode: 'CS-201',
    semester: 'Semester 3',
    pages: 36,
    downloads: '1.2k',
    upvotes: 342,
    author: 'martin',
    authorNim: '2206812390',
    verified: true,
    timeAgo: '3 hari lalu',
    difficulty: 'sulit',
    difficultyLabel: 'Tingkat Sulit',
    price: 25000,
    color: '#0284C7',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1517842645767-c639042777db?w=800&q=80',
    fileName: 'Rangkuman_BST_AVL_Graph.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-2',
    title: 'Modul Praktikum Pemrograman Mobile: Expo SDK 57 & React Native',
    description:
      'Langkah instalasi, panduan komponen native, state management, file-based routing dan pengujian aplikasi di Android/iOS.',
    course: 'Pemrograman Mobile',
    courseCode: 'CS-302',
    semester: 'Semester 4',
    pages: 28,
    downloads: '452',
    upvotes: 184,
    author: 'martin',
    authorNim: '2206812390',
    verified: true,
    timeAgo: '1 minggu lalu',
    difficulty: 'dasar',
    difficultyLabel: 'Tingkat Dasar (Termurah)',
    price: 10000, // Harga paling murah Rp10.000,00
    color: '#1E3A5F',
    purchased: false,
    bookmarked: true,
    imageUrl: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&q=80',
    fileName: 'Modul_Praktikum_Mobile_Expo.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-3',
    title: 'Panduan Subnetting CIDR, VLSM & Konfigurasi VLAN Cisco Packet Tracer',
    description:
      'Simulasi topologi jaringan komputer lengkap dengan tabel subnetting cepat dan command line interface switch Cisco.',
    course: 'Jaringan Komputer',
    courseCode: 'IF-204',
    semester: 'Semester 4',
    pages: 34,
    downloads: '520',
    upvotes: 219,
    author: 'martin',
    authorNim: '2206812390',
    verified: true,
    timeAgo: '2 minggu lalu',
    difficulty: 'menengah',
    difficultyLabel: 'Tingkat Menengah',
    price: 15000,
    color: '#0D9488',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=800&q=80',
    fileName: 'Subnetting_VLSM_Cisco.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-4',
    title: 'Rangkuman Normalisasi Basis Data 1NF-BCNF & SQL Query Optimization',
    description:
      'Studi kasus perancangan skema database relasional universitas, indexing, serta benchmarking query join berkecepatan tinggi.',
    course: 'Basis Data Terdistribusi',
    courseCode: 'BD-103',
    semester: 'Semester 3',
    pages: 24,
    downloads: '388',
    upvotes: 165,
    author: 'martin',
    authorNim: '2206812390',
    verified: true,
    timeAgo: '3 minggu lalu',
    difficulty: 'menengah',
    difficultyLabel: 'Tingkat Menengah',
    price: 15000,
    color: '#0284C7',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800&q=80',
    fileName: 'Normalisasi_Database_SQL.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-5',
    title: 'Master Cheat Sheet: Machine Learning, CNN, & Deep Neural Network',
    description:
      'Rumus matematis backpropagation, konfigurasi layer konvolusi, loss function, dan source code PyTorch siap pakai.',
    course: 'Kecerdasan Buatan',
    courseCode: 'AI-401',
    semester: 'Semester 5',
    pages: 42,
    downloads: '2.1k',
    upvotes: 610,
    author: 'martin',
    authorNim: '2206812390',
    verified: true,
    timeAgo: '1 bulan lalu',
    difficulty: 'eksklusif',
    difficultyLabel: 'Tingkat Eksklusif',
    price: 35000,
    color: '#7C3AED',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1532012197267-da84d127e765?w=720&q=75',
    fileName: 'Master_CheatSheet_AI_CNN.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-6',
    title: 'Ringkasan Rekayasa Perangkat Lunak: SDLC, Agile Scrum & Diagram UML',
    description:
      'Panduan lengkap penyusunan SRS, Use Case, Sequence Diagram, Class Diagram, serta estimasi sprint untuk proyek perangkat lunak.',
    course: 'Rekayasa Perangkat Lunak',
    courseCode: 'SE-305',
    semester: 'Semester 5',
    pages: 30,
    downloads: '415',
    upvotes: 198,
    author: 'safira',
    authorNim: '202410370110233',
    verified: true,
    timeAgo: '5 hari lalu',
    difficulty: 'dasar',
    difficultyLabel: 'Tingkat Dasar',
    price: 10000,
    color: '#059669',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=720&q=75',
    fileName: 'Ringkasan_RPL_UML_Agile.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-7',
    title: 'Catatan Praktikum Sistem Operasi: Scheduling CPU, Deadlock & Virtual Memory',
    description:
      'Simulasi algoritma Round Robin, SJF, Banker Algorithm, serta perhitungan page fault pada manajemen memori modern.',
    course: 'Sistem Operasi',
    courseCode: 'CS-206',
    semester: 'Semester 4',
    pages: 38,
    downloads: '690',
    upvotes: 287,
    author: 'martin',
    authorNim: '2206812390',
    verified: true,
    timeAgo: '1 minggu lalu',
    difficulty: 'sulit',
    difficultyLabel: 'Tingkat Sulit',
    price: 25000,
    color: '#D97706',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=720&q=75',
    fileName: 'Sistem_Operasi_Memory_Scheduling.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-8',
    title: 'Panduan Pemrograman Web Modern: REST API, React Hooks & Autentikasi JWT',
    description:
      'Rangkuman arsitektur client-server, konsumsi API asynchronous, manajemen state frontend, dan pengamanan endpoint token.',
    course: 'Pemrograman Web',
    courseCode: 'IF-301',
    semester: 'Semester 5',
    pages: 32,
    downloads: '540',
    upvotes: 241,
    author: 'safira',
    authorNim: '202410370110233',
    verified: true,
    timeAgo: '2 minggu lalu',
    difficulty: 'menengah',
    difficultyLabel: 'Tingkat Menengah',
    price: 15000,
    color: '#0284C7',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1461749280684-dccba630e2f6?w=720&q=75',
    fileName: 'Pemrograman_Web_REST_JWT.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-9',
    title: 'Bank Soal & Pembahasan Matematika Diskrit: Graf, Relasi & Induksi',
    description:
      'Kumpulan soal UTS/UAS disertai pembuktian langkah demi langkah untuk himpunan, fungsi, pohon merentang minimum, dan logika.',
    course: 'Matematika Diskrit',
    courseCode: 'MT-102',
    semester: 'Semester 2',
    pages: 26,
    downloads: '810',
    upvotes: 315,
    author: 'martin',
    authorNim: '2206812390',
    verified: true,
    timeAgo: '3 minggu lalu',
    difficulty: 'dasar',
    difficultyLabel: 'Tingkat Dasar',
    price: 10000,
    color: '#059669',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?w=720&q=75',
    fileName: 'Matematika_Diskrit_Graf_Logika.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-10',
    title: 'Modul Keamanan Jaringan & Kriptografi: AES, RSA, TLS & OWASP Top 10',
    description:
      'Ringkasan protokol enkripsi simetris dan asimetris, digital signature, serta mitigasi celah keamanan aplikasi mobile dan web.',
    course: 'Keamanan Informasi',
    courseCode: 'IF-405',
    semester: 'Semester 6',
    pages: 44,
    downloads: '920',
    upvotes: 428,
    author: 'martin',
    authorNim: '2206812390',
    verified: true,
    timeAgo: '1 bulan lalu',
    difficulty: 'eksklusif',
    difficultyLabel: 'Tingkat Eksklusif',
    price: 35000,
    color: '#7C3AED',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=720&q=75',
    fileName: 'Keamanan_Jaringan_OWASP.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-11',
    title: 'Catatan Optimasi Performa Mobile: Profiling FPS, FlatList & Memory Cleanup',
    description:
      'Panduan praktis mengukur FPS/CPU/RAM di React Native, mengurangi re-render, kompresi gambar, serta pencegahan memory leak.',
    course: 'Pemrograman Mobile',
    courseCode: 'CS-302',
    semester: 'Semester 5',
    pages: 22,
    downloads: '615',
    upvotes: 295,
    author: 'safira',
    authorNim: '202410370110233',
    verified: true,
    timeAgo: '1 hari lalu',
    difficulty: 'menengah',
    difficultyLabel: 'Tingkat Menengah',
    price: 15000,
    color: '#0284C7',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=720&q=75',
    fileName: 'Optimasi_Performa_React_Native.pdf',
    fileType: 'image/jpeg',
  },
  {
    id: 'note-12',
    title: 'Kompendium Cloud Computing & Containerization: Docker, Kubernetes & CI/CD',
    description:
      'Catatan arsitektur microservices, Dockerfile multi-stage, deployment pipeline otomatis, dan monitoring resource produksi.',
    course: 'Komputasi Awan',
    courseCode: 'IF-408',
    semester: 'Semester 6',
    pages: 40,
    downloads: '730',
    upvotes: 354,
    author: 'martin',
    authorNim: '2206812390',
    verified: true,
    timeAgo: '2 minggu lalu',
    difficulty: 'sulit',
    difficultyLabel: 'Tingkat Sulit',
    price: 25000,
    color: '#D97706',
    purchased: false,
    bookmarked: false,
    imageUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=720&q=75',
    fileName: 'Cloud_Docker_Kubernetes_CICD.pdf',
    fileType: 'image/jpeg',
  },
];

// [WEEK 13 - SLIDE 9] Jumlah item per halaman untuk Pagination & Lazy Loading
const BERANDA_PAGE_SIZE = 4;

// [WEEK 13 - TASK 02] Hoist data statis mata kuliah agar tidak dialokasikan ulang tiap render
const COURSES_LIST = [
  { code: 'CS-201', name: 'Struktur Data & Algoritma', count: 14, minPrice: 25000, level: 'Sulit' },
  { code: 'CS-302', name: 'Pemrograman Mobile', count: 9, minPrice: 10000, level: 'Dasar (Termurah)' },
  { code: 'IF-204', name: 'Jaringan Komputer', count: 11, minPrice: 15000, level: 'Menengah' },
  { code: 'BD-103', name: 'Basis Data Terdistribusi', count: 8, minPrice: 15000, level: 'Menengah' },
  { code: 'AI-401', name: 'Kecerdasan Buatan & ML', count: 7, minPrice: 35000, level: 'Eksklusif' },
] as const;

// Format Rupiah Indonesia
function formatRupiah(amount: number): string {
  return 'Rp' + amount.toLocaleString('id-ID');
}

export default function DashboardScreen() {
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  // [WEEK 11 - TASK 01 & WEEK 12 - TASK 02] Global State + AsyncStorage Persistence
  const {
    user,
    preferences,
    lastProfileUpdatedAt,
    hydrationStatus,
    hasPersistedData,
    lastPersistedAt,
    appState,
    lastForegroundAt,
    backgroundCount,
    logout,
    updateProfilePhoto,
    updateUserProfile,
    updatePreferences,
  } = useAuth();
  const isDarkTheme = preferences.theme === 'Gelap';
  const [isProfileMediaPickerVisible, setIsProfileMediaPickerVisible] = useState(false);

  // Refs untuk cleanup async effect, AbortController, timer, input DOM, dan blob URL
  const isMountedRef = useRef<boolean>(true);
  const berandaAbortControllerRef = useRef<AbortController | null>(null);
  const purchaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const pendingWebInputsRef = useRef<Set<HTMLInputElement>>(new Set());
  const ownedAvatarBlobUrlsRef = useRef<Set<string>>(new Set());

  const revokeOwnedAvatarBlobUrl = useCallback((uri?: string | null) => {
    if (
      Platform.OS === 'web' &&
      uri &&
      uri.startsWith('blob:') &&
      ownedAvatarBlobUrlsRef.current.has(uri) &&
      typeof URL !== 'undefined' &&
      typeof URL.revokeObjectURL === 'function'
    ) {
      URL.revokeObjectURL(uri);
      ownedAvatarBlobUrlsRef.current.delete(uri);
    }
  }, []);

  const revokeAllOwnedAvatarBlobUrls = useCallback(() => {
    if (
      Platform.OS === 'web' &&
      typeof URL !== 'undefined' &&
      typeof URL.revokeObjectURL === 'function'
    ) {
      ownedAvatarBlobUrlsRef.current.forEach((blobUrl) => {
        URL.revokeObjectURL(blobUrl);
      });
    }
    ownedAvatarBlobUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    const timers = pendingTimersRef.current;
    const webInputs = pendingWebInputsRef.current;

    return () => {
      isMountedRef.current = false;

      berandaAbortControllerRef.current?.abort();
      berandaAbortControllerRef.current = null;

      if (purchaseTimerRef.current) {
        clearTimeout(purchaseTimerRef.current);
        purchaseTimerRef.current = null;
      }

      timers.forEach((timerId) => clearTimeout(timerId));
      timers.clear();

      if (typeof document !== 'undefined') {
        webInputs.forEach((inputEl) => {
          if (document.body.contains(inputEl)) {
            document.body.removeChild(inputEl);
          }
        });
      }
      webInputs.clear();

      revokeAllOwnedAvatarBlobUrls();
    };
  }, [revokeAllOwnedAvatarBlobUrls]);

  // [WEEK 11 - TASK 01] State lokal untuk modal form Edit Profil (local UI state)
  const [isEditProfileModalVisible, setIsEditProfileModalVisible] = useState(false);
  const [editNamaInput, setEditNamaInput] = useState('');
  const [editJurusanInput, setEditJurusanInput] = useState('');
  const [editSemesterInput, setEditSemesterInput] = useState('');
  const [editEmailInput, setEditEmailInput] = useState('');

  // Fallback data akun dari AsyncStorage jika sesi dibuka ulang
  const [storedNim, setStoredNim] = useState<string>('');
  const [storedNama, setStoredNama] = useState<string>('');
  const [profileAvatarUri, setProfileAvatarUri] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  // [WEEK 11 - TASK 01] Single Source of Truth dari Global State (prioritas utama dari AuthContext)
  const globalDisplayName = user?.nama || storedNama || 'Mahasiswa';
  const globalDisplayNim = user?.nim || storedNim || '-';
  const globalDisplayJurusan = user?.jurusan || 'S1 Informatika';
  const globalDisplaySemester = user?.semester || 'Semester 5';
  const globalDisplayEmail = user?.email || '-';
  const globalAvatarUri = user ? (user.profileImageUri ?? null) : profileAvatarUri;

  // [WEEK 11 - TASK 01] Handler membuka & menyimpan perubahan profil ke Global State
  const handleOpenEditProfileModal = () => {
    setEditNamaInput(globalDisplayName);
    setEditJurusanInput(globalDisplayJurusan);
    setEditSemesterInput(globalDisplaySemester);
    setEditEmailInput(globalDisplayEmail);
    setIsEditProfileModalVisible(true);
  };

  const handleSaveProfileChanges = () => {
    const trimmedNama = editNamaInput.trim();
    if (!trimmedNama) {
      Alert.alert('Nama Wajib Diisi', 'Nama pengguna tidak boleh kosong.');
      return;
    }

    // Perbarui sumber Global State tunggal agar Home, Profile, dan Settings langsung sinkron
    updateUserProfile({
      nama: trimmedNama,
      jurusan: editJurusanInput.trim() || globalDisplayJurusan,
      semester: editSemesterInput.trim() || globalDisplaySemester,
      email: editEmailInput.trim() || globalDisplayEmail,
    });
    setStoredNama(trimmedNama);
    setIsEditProfileModalVisible(false);

    Alert.alert(
      'Profil Tersinkronisasi & Disimpan ✓',
      `Nama profil diubah menjadi "${trimmedNama}".\n\nPerubahan otomatis sinkron ke Beranda & Pengaturan serta disimpan di AsyncStorage agar tetap pulih saat aplikasi dibuka kembali.`
    );
  };

  // [WEEK 12 - TASK 03] Respons App Lifecycle (AppState) pada Dashboard SIMAK
  // Saat kembali ke foreground, periksa ulang status koneksi & izin lokasi secara halus
  // sambil mempertahankan tab aktif, pencarian, dan kondisi UI pengguna.
  useAppLifecycle({
    onForeground: () => {
      NetInfo.fetch()
        .then((state) => {
          if (!isMountedRef.current) return;
          const offline = !state.isConnected || state.isInternetReachable === false;
          setIsOffline(offline);
        })
        .catch(() => {});

      Location.getForegroundPermissionsAsync()
        .then(({ status }) => {
          if (!isMountedRef.current) return;
          if (status === 'granted') {
            setLocationPermissionGranted(true);
          }
        })
        .catch(() => {});
    },
  });

  useEffect(() => {
    let isMounted = true;

    const updateConnectionState = (state: NetInfoState) => {
      if (!isMounted) return;
      const offline = !state.isConnected || state.isInternetReachable === false;
      setIsOffline(offline);
    };

    NetInfo.fetch()
      .then(updateConnectionState)
      .catch(() => {});

    const unsubscribe = NetInfo.addEventListener(updateConnectionState);
    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // Ambil nilai 'user_nim' & 'user_nama' dari AsyncStorage saat dashboard dibuka
  useEffect(() => {
    let isMounted = true;

    const loadStoredUserData = async () => {
      try {
        const savedNim = await AsyncStorage.getItem('user_nim');
        const savedNama = await AsyncStorage.getItem('user_nama');
        const savedAvatar = await AsyncStorage.getItem('profile_avatar_uri');
        if (!isMounted) return;
        if (savedNim) setStoredNim(savedNim);
        if (savedNama) setStoredNama(savedNama);
        if (savedAvatar) setProfileAvatarUri(savedAvatar);
      } catch (err) {
        if (isMounted) {
          console.error('Gagal mengambil user_nim dari AsyncStorage:', err);
        }
      }
    };
    void loadStoredUserData();

    return () => {
      isMounted = false;
    };
  }, []);

  // =========================================================================
  // PUSH NOTIFICATION & STATUS PERANGKAT (WEEK 10 - SPRINT 09):
  // Registrasi perangkat di latar belakang dan Deep Linking response listener
  // =========================================================================
  useEffect(() => {
    let isMounted = true;

    // 1. Inisialisasi Push Notification & Registrasi Perangkat (Task 01)
    const initPushNotifications = async () => {
      try {
        await registerForPushNotificationsAsync();
      } catch (err) {
        if (isMounted) {
          console.warn('Inisialisasi Push Notification:', err);
        }
      }
    };

    void initPushNotifications();

    // 2. Setup Notification Response Listener untuk Deep Linking (Task 03)
    const unsubscribeNotif = setupNotificationResponseListener((screen, data) => {
      if (!isMounted) return;
      if (screen === 'todo') {
        router.push('/todo');
      } else if (screen === 'beranda') {
        setActiveTab('beranda');
      } else if (screen === 'detail_catatan') {
        Alert.alert(
          'Membuka Dokumen (Deep Linking)',
          `Notifikasi diketuk: Membuka berkas "${data?.documentTitle || 'Catatan Kuliah'}"`
        );
      }
    });

    return () => {
      isMounted = false;
      unsubscribeNotif();
    };
  }, [router]);

  // =========================================================================
  // ALUR (FLOW) AUTENTIKASI & LBS (WEEK 9):
  // Tepat setelah pengguna berhasil login dan masuk ke halaman utama (dashboard),
  // sistem langsung memicu Location Permission Prompt (dialog izin akses lokasi)
  // secara otomatis. Jika pengguna mengklik 'Izinkan' (Allow), sistem langsung
  // mengambil titik koordinat GPS dan menampilkan nama lokasi atau alamat tempat
  // pengguna berada saat ini di layar.
  // =========================================================================
  const [deviceLocation, setDeviceLocation] = useState<{
    latitude: number;
    longitude: number;
    accuracy?: number | null;
  } | null>(null);
  const [deviceAddress, setDeviceAddress] = useState<string | null>(null);
  const [deviceDistanceToUmm, setDeviceDistanceToUmm] = useState<number | null>(null);
  const [isLoadingLocation, setIsLoadingLocation] = useState<boolean>(false);
  const [locationPermissionGranted, setLocationPermissionGranted] = useState<boolean | null>(null);
  const [isLocationModalVisible, setIsLocationModalVisible] = useState<boolean>(false);

  // =========================================================================
  // ALUR (FLOW) AUTENTIKASI & LBS (WEEK 9):
  // Tepat setelah login selesai, sistem otomatis memicu dialog pernyataan
  // "Izinkan SIMAK untuk mengakses lokasi Anda?" (desain identik myBCA).
  // Saat pengguna mengklik salah satu tombol izin ("Saat Aplikasi Digunakan" atau
  // "Hanya Saat Ini"), sistem langsung mengambil koordinat GPS device dan
  // menampilkan nama alamat/posisi device di tab Profil.
  // =========================================================================
  useEffect(() => {
    let isMounted = true;

    const checkLocationStateAndPrompt = async () => {
      try {
        // 1. Muat cache lokasi terakhir jika tersedia
        const cached = await getSavedDeviceLocation();
        if (cached && isMounted) {
          setDeviceLocation({
            latitude: cached.latitude,
            longitude: cached.longitude,
            accuracy: cached.accuracy,
          });
          setLocationPermissionGranted(true);
          const addr = await performReverseGeocode(cached.latitude, cached.longitude);
          if (isMounted) setDeviceAddress(addr);
        }

        // 2. Cek apakah pengguna baru saja login
        const justLoggedIn = await AsyncStorage.getItem('show_location_prompt_after_login');
        if (justLoggedIn === 'true' && isMounted) {
          setIsLocationModalVisible(true);
          await AsyncStorage.removeItem('show_location_prompt_after_login');
        } else if (!cached && isMounted) {
          // Jika belum ada lokasi tersimpan sama sekali, munculkan dialog izin lokasi
          setIsLocationModalVisible(true);
        }
      } catch (err) {
        console.warn('Gagal cek status prompt lokasi:', err);
      }
    };

    checkLocationStateAndPrompt();

    return () => {
      isMounted = false;
    };
  }, []);

  // Handler saat pengguna menekan "Saat Aplikasi Digunakan" atau "Hanya Saat Ini"
  const handleAllowLocation = async (mode: 'always' | 'once') => {
    setIsLocationModalVisible(false);
    setIsLoadingLocation(true);

    try {
      // 1. Meminta izin akses lokasi foreground ke OS
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!isMountedRef.current) return;

      if (status === 'granted') {
        setLocationPermissionGranted(true);

        // 2. Mengambil titik koordinat GPS secara real-time dari device
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (!isMountedRef.current) return;

        const { latitude, longitude, accuracy } = position.coords;
        setDeviceLocation({ latitude, longitude, accuracy });

        // Simpan koordinat terbaru ke penyimpanan lokal
        await saveDeviceLocation(latitude, longitude, accuracy);
        if (!isMountedRef.current) return;

        // 3. Menerjemahkan koordinat menjadi alamat asli tempat pengguna berada
        const address = await performReverseGeocode(latitude, longitude);
        if (!isMountedRef.current) return;
        setDeviceAddress(address);

        Alert.alert(
          'Lokasi Berhasil Diaktifkan 🎉',
          `SIMAK berhasil mengakses lokasi perangkat Anda:\n\n📍 ${address}\n\nPosisi Anda sekarang tersimpan dan ditampilkan di tab Profil.`,
          [{ text: 'Oke' }]
        );
      } else {
        setLocationPermissionGranted(false);
        Alert.alert(
          'Izin Lokasi Belum Diberikan',
          'Anda dapat mengaktifkan izin lokasi kapan saja melalui tab Profil untuk melihat posisi koordinat Anda.'
        );
      }
    } catch (err) {
      if (isMountedRef.current) {
        console.warn('Gagal membaca lokasi:', err);
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoadingLocation(false);
      }
    }
  };

  // Handler saat pengguna menekan "Tolak"
  const handleDenyLocation = () => {
    setIsLocationModalVisible(false);
    setLocationPermissionGranted(false);
  };

  /// Fungsi Logout: hapus token & session, lalu redirect ke login
  const handleLogout = async () => {
    try {
      revokeAllOwnedAvatarBlobUrls();
      setStoredNim('');
      setStoredNama('');
      setProfileAvatarUri(null);
      logout(); // Membersihkan sesi di AuthContext & AsyncStorage (preferensi UI tetap dipertahankan)
      router.replace('/login');
    } catch (err) {
      console.error('Gagal saat logout:', err);
    }
  };

  const handleProfileImageChange = async (source: 'camera' | 'gallery') => {
    if (Platform.OS === 'web' || !ImagePicker) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      if (source === 'camera') {
        input.setAttribute('capture', 'environment');
      }
      input.style.display = 'none';

      input.onchange = async (event: any) => {
        const pickedFile = event.target?.files?.[0];
        if (!pickedFile) return;

        const compressed = await compressWebImageFile(pickedFile, 'avatar');
        const objectUrl = compressed ? compressed.uri : URL.createObjectURL(pickedFile);
        if (!isMountedRef.current) {
          if (
            objectUrl.startsWith('blob:') &&
            typeof URL !== 'undefined' &&
            typeof URL.revokeObjectURL === 'function'
          ) {
            URL.revokeObjectURL(objectUrl);
          }
          return;
        }
        const prevUri = globalAvatarUri;
        if (objectUrl.startsWith('blob:')) {
          ownedAvatarBlobUrlsRef.current.add(objectUrl);
        }
        if (prevUri && prevUri !== objectUrl) {
          revokeOwnedAvatarBlobUrl(prevUri);
        }
        setProfileAvatarUri(objectUrl);
        updateProfilePhoto(objectUrl);
        await AsyncStorage.setItem('profile_avatar_uri', objectUrl);
        input.value = '';
      };

      pendingWebInputsRef.current.add(input);
      document.body.appendChild(input);
      input.click();
      const timerId = setTimeout(() => {
        pendingTimersRef.current.delete(timerId);
        pendingWebInputsRef.current.delete(input);
        if (document.body.contains(input)) {
          document.body.removeChild(input);
        }
      }, 1000);
      pendingTimersRef.current.add(timerId);
      return;
    }

    if (!ImagePicker) {
      Alert.alert('Tidak Tersedia', 'Pemilih foto tidak tersedia di browser ini.');
      return;
    }

    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Izin Ditolak',
          source === 'camera'
            ? 'Akses kamera dibutuhkan untuk mengganti foto profil.'
            : 'Akses galeri dibutuhkan untuk memilih foto profil.'
        );
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              allowsEditing: true,
              aspect: [1, 1],
              quality: IMAGE_PRESETS.avatar.quality,
              mediaTypes: ['images'],
            })
          : await ImagePicker.launchImageLibraryAsync({
              allowsEditing: true,
              aspect: [1, 1],
              quality: IMAGE_PRESETS.avatar.quality,
              mediaTypes: ['images'],
            });

      if (!result.canceled && result.assets?.[0]?.uri) {
        const nextUri = result.assets[0].uri;
        setProfileAvatarUri(nextUri);
        updateProfilePhoto(nextUri);
        await AsyncStorage.setItem('profile_avatar_uri', nextUri);
      }
    } catch (error) {
      console.warn('Profile image change failed:', error);
      Alert.alert('Gagal Mengganti Foto', 'Foto profil tidak dapat diproses saat ini.');
    }
  };

  const launchProfileImagePicker = () => {
    Alert.alert('Ubah Foto Profil', 'Pilih sumber foto Anda:', [
      { text: 'Ambil Foto', onPress: () => handleProfileImageChange('camera') },
      { text: 'Pilih dari Galeri', onPress: () => handleProfileImageChange('gallery') },
      { text: 'Batal', style: 'cancel' },
    ]);
  };

  const handleProfileMediaPick = async (source: 'camera' | 'gallery' | 'document') => {
    setIsProfileMediaPickerVisible(false);

    try {
      let pickedMedia: PickedMediaResult | null = null;
      if (source === 'camera') {
        pickedMedia = await takePhotoWithCamera();
      } else if (source === 'gallery') {
        pickedMedia = await pickImageFromGallery();
      } else {
        pickedMedia = await pickDocumentFile('image/*');
      }

      if (!pickedMedia) {
        return;
      }
      if (!isMountedRef.current) {
        if (
          Platform.OS === 'web' &&
          pickedMedia.uri.startsWith('blob:') &&
          typeof URL !== 'undefined' &&
          typeof URL.revokeObjectURL === 'function'
        ) {
          URL.revokeObjectURL(pickedMedia.uri);
        }
        return;
      }

      const hasImageExtension = /\.(avif|gif|jpe?g|png|webp)$/i.test(pickedMedia.name);
      if (!pickedMedia.isImage && !hasImageExtension) {
        if (
          Platform.OS === 'web' &&
          pickedMedia.uri.startsWith('blob:') &&
          typeof URL !== 'undefined' &&
          typeof URL.revokeObjectURL === 'function'
        ) {
          URL.revokeObjectURL(pickedMedia.uri);
        }
        showMediaPickerError('Berkas Bukan Gambar', new Error('Pilih berkas gambar untuk foto profil.'));
        return;
      }

      const prevUri = globalAvatarUri;
      if (Platform.OS === 'web' && pickedMedia.uri.startsWith('blob:')) {
        ownedAvatarBlobUrlsRef.current.add(pickedMedia.uri);
      }
      if (prevUri && prevUri !== pickedMedia.uri) {
        revokeOwnedAvatarBlobUrl(prevUri);
      }
      updateProfilePhoto(pickedMedia.uri);
    } catch (error) {
      const title = source === 'camera'
        ? 'Gagal Membuka Kamera'
        : source === 'gallery'
          ? 'Gagal Membuka Galeri'
          : 'Gagal Membuka Dokumen';
      showMediaPickerError(title, error);
    }
  };


  // Active Bottom Navigation Tab: 'beranda' | 'carimk' | 'unggah' | 'bookmark' | 'profil'
  // Default dibuka di 'beranda' untuk menampilkan halaman fetch data materi kuliah
  const [activeTab, setActiveTab] = useState<'beranda' | 'carimk' | 'unggah' | 'bookmark' | 'profil'>('beranda');

  // [WEEK 11 - TASK 01] Mendukung navigasi langsung ke tab tertentu (mis. dari Settings ke Home/Profile)
  useEffect(() => {
    if (
      tab === 'beranda' ||
      tab === 'carimk' ||
      tab === 'unggah' ||
      tab === 'bookmark' ||
      tab === 'profil'
    ) {
      setActiveTab(tab);
    }
  }, [tab]);

  // [WEEK 13 - TASK 01] Catat waktu startup saat Dashboard selesai mount
  useEffect(() => {
    markDashboardReady();
  }, []);

  // State Daftar Catatan & Pagination Beranda (Week 13 - Slide 9)
  const [notes, setNotes] = useState<NoteItem[]>(INITIAL_NOTES);
  const [visibleNotesCount, setVisibleNotesCount] = useState<number>(BERANDA_PAGE_SIZE);

  // State Saldo Mahasiswa SIMAK Pay (bisa dipakai untuk beli unduhan materi)
  const [userBalance, setUserBalance] = useState<number>(65000);

  // State Modal Pembayaran Unduh Materi Berbayar
  const [selectedNoteForPurchase, setSelectedNoteForPurchase] = useState<NoteItem | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'saldo' | 'qris' | 'va'>('saldo');
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);

  // State Modal Unggah Materi Baru (Tombol Tengah Navigasi)
  const [isUploadModalVisible, setIsUploadModalVisible] = useState<boolean>(false);

  // State Modal Penampil Dokumen / Foto Gambar yang Diunggah atau Diunduh
  const [viewingDocumentNote, setViewingDocumentNote] = useState<NoteItem | null>(null);


  // =========================================================================
  // STATE DINAMIS: RIWAYAT UNDUHAN (Download Counter)
  // Nilai awal 0 File — bertambah setiap kali pengguna membeli & mengunduh materi
  // =========================================================================
  const [downloadedNotes, setDownloadedNotes] = useState<NoteItem[]>([]);

  // =========================================================================
  // STATE DINAMIS: DATA BERANDA/EXPLORE (GET API + Loading & Error State)
  // =========================================================================
  const [berandaLoading, setBerandaLoading] = useState<boolean>(true);
  const [berandaError, setBerandaError] = useState<string | null>(null);

  // Filter di Beranda & Cari MK
  // Temporary State (tidak disimpan di AsyncStorage — reset saat restart)
  const [searchQuery, setSearchQuery] = useState('');
  const [courseSearchQuery, setCourseSearchQuery] = useState('');
  // Persistent Preference (langsung membaca & memperbarui Global State + AsyncStorage)
  const difficultyFilter = preferences.defaultDifficultyFilter;

  // [WEEK 13 - TASK 02] Reset pagination langsung di handler (menghindari cascading render dari useEffect)
  const handleSearchChange = useCallback((text: string) => {
    setSearchQuery(text);
    setVisibleNotesCount(BERANDA_PAGE_SIZE);
  }, []);

  const handleSelectDifficultyFilter = useCallback(
    (nextFilter: 'semua' | DifficultyLevel) => {
      // Simpan pilihan filter ke Global State & AsyncStorage agar bertahan setelah restart
      updatePreferences({ defaultDifficultyFilter: nextFilter });
      setVisibleNotesCount(BERANDA_PAGE_SIZE);
    },
    [updatePreferences]
  );

  // [WEEK 13 - TASK 02] Memoize penyaringan, pagination, dan daftar turunan agar tidak dihitung ulang tiap render
  const filteredNotes = useMemo(() => {
    const query = searchQuery.toLowerCase();
    return notes.filter((item) => {
      const matchQuery =
        item.title.toLowerCase().includes(query) ||
        item.course.toLowerCase().includes(query) ||
        item.courseCode.toLowerCase().includes(query);
      const matchDiff = difficultyFilter === 'semua' || item.difficulty === difficultyFilter;
      return matchQuery && matchDiff;
    });
  }, [notes, searchQuery, difficultyFilter]);

  const paginatedNotes = useMemo(
    () => filteredNotes.slice(0, visibleNotesCount),
    [filteredNotes, visibleNotesCount]
  );

  const hasMoreNotes = visibleNotesCount < filteredNotes.length;

  const handleLoadMoreNotes = useCallback(() => {
    if (hasMoreNotes) {
      setVisibleNotesCount((prev) => Math.min(prev + BERANDA_PAGE_SIZE, filteredNotes.length));
    }
  }, [hasMoreNotes, filteredNotes.length]);

  const myNotes = useMemo(
    () => notes.filter((n) => n.authorNim === globalDisplayNim || n.author === globalDisplayName),
    [notes, globalDisplayNim, globalDisplayName]
  );

  const totalUpvotes = useMemo(
    () => myNotes.reduce((sum, n) => sum + n.upvotes, 0),
    [myNotes]
  );

  const filteredCourses = useMemo(() => {
    const query = courseSearchQuery.toLowerCase();
    return COURSES_LIST.filter(
      (c) => c.name.toLowerCase().includes(query) || c.code.toLowerCase().includes(query)
    );
  }, [courseSearchQuery]);

  const purchasedNotes = useMemo(() => notes.filter((n) => n.purchased), [notes]);

  const handleTopUpBalance = useCallback(() => {
    Alert.alert('Top Up SIMAK Pay', 'Pilih nominal top up saldo:', [
      {
        text: '+ Rp25.000',
        onPress: () => {
          setUserBalance((b) => b + 25000);
          Alert.alert('Top Up Berhasil', 'Saldo bertambah Rp25.000');
        },
      },
      {
        text: '+ Rp50.000',
        onPress: () => {
          setUserBalance((b) => b + 50000);
          Alert.alert('Top Up Berhasil', 'Saldo bertambah Rp50.000');
        },
      },
      { text: 'Batal', style: 'cancel' },
    ]);
  }, []);

  const handlePreviewNote = useCallback((note: NoteItem) => {
    setViewingDocumentNote(note);
  }, []);

  const keyExtractorNote = useCallback((item: NoteItem) => item.id, []);

  // =========================================================================
  // GET API BERANDA: Ambil daftar materi dari API
  // Mengimplementasikan Error Handling, Loading State, Offline State, & Retry
  // =========================================================================
  const fetchBerandaNotes = useCallback(async () => {
    berandaAbortControllerRef.current?.abort();
    const controller = new AbortController();
    berandaAbortControllerRef.current = controller;

    setBerandaLoading(true);
    setBerandaError(null);

    try {
      const connectionState = await NetInfo.fetch();
      if (controller.signal.aborted || !isMountedRef.current) return;

      const offline = !connectionState.isConnected || connectionState.isInternetReachable === false;
      setIsOffline(offline);

      if (offline) {
        // Mode offline: tetap tampilkan data materi tanpa memblokir layar aplikasi
        setNotes((prev) => (prev.length > 0 ? prev : INITIAL_NOTES));
        setBerandaError(null);
        return;
      }

      // Ambil token JWT dari AsyncStorage jika ada
      const token = await AsyncStorage.getItem('user_token');
      if (controller.signal.aborted || !isMountedRef.current) return;

      const response = await fetch(
        'https://jsonplaceholder.typicode.com/posts?_limit=4',
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          signal: controller.signal,
        }
      );

      // Periksa response.ok dari fetch. Jika error HTTP (4xx / 5xx), lempar pesan error yang sesuai.
      if (!response.ok) {
        if (response.status >= 500) {
          throw new Error(`Terjadi kesalahan pada server (HTTP ${response.status}). Silakan coba beberapa saat lagi.`);
        } else if (response.status === 404) {
          throw new Error(`Data tidak ditemukan (HTTP 404). Silakan periksa kembali tautan API.`);
        } else if (response.status === 401 || response.status === 403) {
          throw new Error(`Akses ditolak (HTTP ${response.status}). Sesi Anda tidak sah atau telah berakhir.`);
        } else if (response.status >= 400) {
          throw new Error(`Permintaan gagal diproses (HTTP ${response.status}). Periksa izin atau parameter permintaan.`);
        } else {
          throw new Error(`Gagal memuat data (HTTP ${response.status})`);
        }
      }

      await response.json();
      if (controller.signal.aborted || !isMountedRef.current) return;

      // Hilangkan dummy post berbahasa Latin dari placeholder dan tampilkan daftar materi kuliah asli
      setNotes((prev) => {
        const cleaned = prev.filter((n) => !n.id.startsWith('api-'));
        return cleaned.length > 0 ? cleaned : INITIAL_NOTES;
      });
      setBerandaError(null);
    } catch (err: unknown) {
      if (
        (err instanceof Error && err.name === 'AbortError') ||
        controller.signal.aborted ||
        !isMountedRef.current
      ) {
        return;
      }

      const rawMessage = err instanceof Error ? err.message : String(err);
      console.warn('GET API Beranda Error:', rawMessage);
      setIsOffline(false);

      // Tangani Network request failed jika tidak ada koneksi internet (offline)
      const isNetworkError =
        rawMessage.toLowerCase().includes('network request failed') ||
        rawMessage.toLowerCase().includes('failed to fetch') ||
        rawMessage.toLowerCase().includes('networkerror') ||
        rawMessage.toLowerCase().includes('network error') ||
        rawMessage.toLowerCase().includes('enotfound') ||
        rawMessage.toLowerCase().includes('offline');

      if (isNetworkError) {
        setIsOffline(true);
        // Jangan blokir layar dengan error saat offline, tampilkan data yang ada
        setNotes((prev) => (prev.length > 0 ? prev : INITIAL_NOTES));
        setBerandaError(null);
      } else {
        setBerandaError(rawMessage || 'Terjadi kesalahan saat memuat data.');
      }
    } finally {
      if (berandaAbortControllerRef.current === controller) {
        berandaAbortControllerRef.current = null;
        if (isMountedRef.current) {
          setBerandaLoading(false);
        }
      }
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchBerandaNotes();
    }, 0);

    return () => {
      clearTimeout(timer);
      berandaAbortControllerRef.current?.abort();
      berandaAbortControllerRef.current = null;
    };
  }, [fetchBerandaNotes]);

  // ==========================================
  // LOGIKA PEMBAYARAN & UNDUH MATERI BERBAYAR
  // (Harus Berbayar Berdasarkan Tingkat Kesulitan, Paling Murah Rp10.000,00)
  // ==========================================
  const handleInitiateDownload = useCallback((note: NoteItem) => {
    if (note.purchased) {
      // Picu notifikasi push saat proses unduh selesai (Week 10)
      sendDownloadSuccessNotification(note.title, { id: note.id }).catch(() => {});
      Alert.alert(
        'Unduhan Dokumen Selesai! 📄',
        `Materi "${note.title}" sudah Anda beli sebelumnya. Notifikasi telah dikirim dan berkas siap dibaca.`,
        [
          {
            text: 'Buka PDF Sekarang',
            onPress: () => Alert.alert('Sukses', `Berkas PDF "${note.title}.pdf" dibuka di penampil dokumen.`),
          },
          { text: 'Selesai' },
        ]
      );
      return;
    }

    // Tampilkan Modal Pembayaran SIMAK Pay Berbayar
    setSelectedNoteForPurchase(note);
  }, []);

  // [WEEK 13 - TASK 02] Callback stabil untuk renderItem FlatList Beranda (dengan BerandaNoteCard memo)
  const renderBerandaNoteItem = useCallback(
    ({ item }: { item: NoteItem }) => (
      <BerandaNoteCard
        note={item}
        diffConfig={DIFFICULTY_CONFIG[item.difficulty]}
        isDark={isDarkTheme}
        onPreview={handlePreviewNote}
        onDownload={handleInitiateDownload}
      />
    ),
    [isDarkTheme, handlePreviewNote, handleInitiateDownload]
  );

  const handleConfirmPurchase = () => {
    if (!selectedNoteForPurchase) return;

    const price = selectedNoteForPurchase.price;

    if (paymentMethod === 'saldo' && userBalance < price) {
      Alert.alert(
        'Saldo Tidak Mencukupi',
        `Saldo SIMAK Pay Anda (${formatRupiah(userBalance)}) tidak cukup untuk membayar materi ${formatRupiah(price)}. Silakan pilih metode QRIS atau Top Up Saldo.`,
        [
          { text: 'Gunakan QRIS', onPress: () => setPaymentMethod('qris') },
          { text: 'Tutup', style: 'cancel' },
        ]
      );
      return;
    }

    setIsProcessingPayment(true);
    if (purchaseTimerRef.current) {
      clearTimeout(purchaseTimerRef.current);
    }

    const purchasedNote = selectedNoteForPurchase;
    purchaseTimerRef.current = setTimeout(() => {
      purchaseTimerRef.current = null;
      if (!isMountedRef.current) return;

      setIsProcessingPayment(false);

      if (paymentMethod === 'saldo') {
        setUserBalance((prev) => prev - price);
      }

      // Tandai catatan sebagai telah dibeli & tambah unduhan
      setNotes((prevNotes) =>
        prevNotes.map((n) => {
          if (n.id === purchasedNote.id) {
            const currentDl = typeof n.downloads === 'number' ? n.downloads : parseInt(String(n.downloads)) || 0;
            return {
              ...n,
              purchased: true,
              downloads: currentDl + 1,
            };
          }
          return n;
        })
      );
      // Tambahkan ke Riwayat Unduhan (downloadedNotes) — counter bertambah otomatis
      setDownloadedNotes((prev) => {
        const alreadyExists = prev.some((n) => n.id === purchasedNote.id);
        if (alreadyExists) return prev;
        return [...prev, { ...purchasedNote, purchased: true }];
      });

      const boughtTitle = purchasedNote.title;
      const boughtId = purchasedNote.id;
      setSelectedNoteForPurchase(null);

      // Picu notifikasi push saat unduhan dokumen baru selesai (Week 10)
      sendDownloadSuccessNotification(boughtTitle, { id: boughtId }).catch(() => {});

      Alert.alert(
        'Pembayaran & Unduhan Berhasil! 🎉',
        `Anda berhasil membeli dan mengunduh "${boughtTitle}" seharga ${formatRupiah(price)}.\n\nNotifikasi unduhan selesai telah dikirimkan ke status bar perangkat Anda.`,
        [
          {
            text: 'Lihat di Bookmark',
            onPress: () => setActiveTab('bookmark'),
          },
          { text: 'Oke' },
        ]
      );
    }, 1200);
  };



  // =========================================================================
  // RENDER KONTEN TAB: PROFIL (PERSIS SESUAI SCREENSHOT USER)
  // [WEEK 11 - TASK 01] Membaca & memperbarui data pengguna dari Global State
  // =========================================================================
  const renderProfileTab = () => {
    // [WEEK 11 - TASK 01] Data pengguna bersumber langsung dari Global State (AuthContext)
    const displayNim = globalDisplayNim;
    const displayName = globalDisplayName;
    const displayJurusan = globalDisplayJurusan;
    const displaySemester = globalDisplaySemester;

    return (
      <View style={styles.tabContentContainer}>
        {/* 1. Header Profil (Global State Task 01 + AsyncStorage Persistence Task 02) */}
        <View style={[styles.profileHeroCard, isDarkTheme && styles.darkSurfaceCard]}>
          <View style={styles.profileHeroRow}>
            <Pressable onPress={() => setIsProfileMediaPickerVisible(true)}>
              <View style={styles.avatarContainer}>
                <StudentVectorAvatar size={74} imageUri={globalAvatarUri} />
                <View style={styles.semesterAvatarBadge}>
                  <Text style={styles.semesterAvatarText}>{displaySemester.replace('Semester', 'Sem.')}</Text>
                </View>
              </View>
            </Pressable>
            <View style={styles.profileTextCol}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 }}>
                <Text style={[styles.profileName, isDarkTheme && styles.darkTextPrimary]}>{displayName}</Text>
                <VerifiedCheckIcon size={14} color="#3B82F6" />
              </View>
              <Text style={[styles.profileNim, isDarkTheme && styles.darkTextSecondary]}>NIM: {displayNim}</Text>
              <Text style={[styles.profileMajor, isDarkTheme && styles.darkTextSecondary]}>{displayJurusan} • {displaySemester}</Text>
              <View style={styles.profileActionButtonsRow}>
                {/* [WEEK 11 - TASK 01] Tombol Edit Profil untuk mengubah Global State */}
                <Pressable
                  style={styles.profileEditPrimaryButton}
                  onPress={handleOpenEditProfileModal}
                  accessibilityRole="button"
                  accessibilityLabel="Edit Profil Pengguna"
                >
                  <Text style={styles.profileEditPrimaryButtonText}>✏️ Edit Profil</Text>
                </Pressable>
                <Pressable style={styles.profileEditButton} onPress={() => setIsProfileMediaPickerVisible(true)}>
                  <Text style={styles.profileEditButtonText}>Ubah foto</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* [TASK 01 + TASK 02 + TASK 03] Banner status Global State, Persistence & AppState */}
          <View style={[styles.globalStateSyncBanner, isDarkTheme && styles.darkDividerTop]}>
            <View style={styles.globalStateSyncDot} />
            <Text style={[styles.globalStateSyncText, isDarkTheme && styles.darkTextSecondary]}>
              {backgroundCount > 0 && lastForegroundAt
                ? `AppState ${appState.toUpperCase()} • Kembali ${lastForegroundAt} (${backgroundCount}x background)`
                : hydrationStatus === 'restored'
                  ? `AsyncStorage Dipulihkan${lastPersistedAt ? ` • Tersimpan ${lastPersistedAt}` : ''}`
                  : hasPersistedData && lastPersistedAt
                    ? `Tersimpan di AsyncStorage (${lastPersistedAt})`
                    : lastProfileUpdatedAt
                      ? `Global State Diperbarui ${lastProfileUpdatedAt}`
                      : `AppState ${appState.toUpperCase()} • Sinkron lintas halaman`}
            </Text>
          </View>
        </View>

        {/* ========================================================================= */}
        {/* ALUR AUTENTIKASI & LBS (WEEK 9) - TAMPILAN KHUSUS TAB PROFIL:             */}
        {/* Kartu lokasi BARU MUNCUL di profil jika pengguna menyetujui / mengizinkan  */}
        {/* ========================================================================= */}
        {locationPermissionGranted && deviceLocation ? (
          <View style={styles.profileLocationCard}>
            <View style={styles.profileLocationHeader}>
              <View style={styles.profileLocationIconBox}>
                <Text style={{ fontSize: 22 }}>📍</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                  <Text style={styles.profileLocationTag}>POSISI SAYA SEKARANG (DEVICE GPS)</Text>
                  {isLoadingLocation ? (
                    <ActivityIndicator size="small" color="#0284C7" />
                  ) : (
                    <View style={styles.lbsLiveDot} />
                  )}
                </View>
                <Text style={styles.profileLocationAddressText} numberOfLines={2}>
                  {deviceAddress || 'Membaca titik koordinat & alamat GPS...'}
                </Text>
              </View>
            </View>

            <View style={styles.profileLocationDetailsRow}>
              <View style={styles.profileLocationDetailBox}>
                <Text style={styles.profileLocationDetailLabel}>Latitude Device</Text>
                <Text style={styles.profileLocationDetailValue}>{deviceLocation.latitude.toFixed(6)}</Text>
              </View>
              <View style={styles.profileLocationDetailBox}>
                <Text style={styles.profileLocationDetailLabel}>Longitude Device</Text>
                <Text style={styles.profileLocationDetailValue}>{deviceLocation.longitude.toFixed(6)}</Text>
              </View>
            </View>

            <Pressable
              style={styles.profileOpenMapButton}
              onPress={() => router.push('/lokasi')}
              accessibilityRole="button"
              accessibilityLabel="Buka Peta Lokasi"
            >
              <Text style={styles.profileOpenMapButtonText}>🗺️ Buka Peta Lokasi ↗</Text>
            </Pressable>
          </View>
        ) : null}

        <Modal
          visible={isProfileMediaPickerVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setIsProfileMediaPickerVisible(false)}
        >
          <View style={styles.profileMediaPickerOverlay}>
            <View style={styles.profileMediaPickerCard}>
              <Text style={styles.profileMediaPickerTitle}>Pilih Foto Profil</Text>
              <Text style={styles.profileMediaPickerSubtitle}>
                Ambil foto, pilih dari galeri, atau pilih berkas gambar.
              </Text>
              <Pressable
                style={styles.profileMediaPickerOption}
                onPress={() => handleProfileMediaPick('camera')}
              >
                <Text style={styles.profileMediaPickerOptionText}>Kamera</Text>
              </Pressable>
              <Pressable
                style={styles.profileMediaPickerOption}
                onPress={() => handleProfileMediaPick('gallery')}
              >
                <Text style={styles.profileMediaPickerOptionText}>Galeri</Text>
              </Pressable>
              <Pressable
                style={styles.profileMediaPickerOption}
                onPress={() => handleProfileMediaPick('document')}
              >
                <Text style={styles.profileMediaPickerOptionText}>Dokumen Gambar</Text>
              </Pressable>
              <Pressable
                style={styles.profileMediaPickerCancel}
                onPress={() => setIsProfileMediaPickerVisible(false)}
              >
                <Text style={styles.profileMediaPickerCancelText}>Batal</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* 2. Stats Grid 2 Kolom */}
        <View style={styles.statsTwoRow}>
          <View style={styles.statLargeCard}>
            <View style={[styles.statLargeIconBox, { backgroundColor: '#E0F2FE' }]}>
              <NotesStackIcon size={24} color="#0284C7" />
            </View>
            <View style={styles.statLargeTextCol}>
              <Text style={styles.statLargeNumber}>{myNotes.length} Catatan</Text>
              <Text style={styles.statLargeLabel}>Telah Diunggah</Text>
            </View>
          </View>

          <View style={styles.statLargeCard}>
            <View style={[styles.statLargeIconBox, { backgroundColor: '#FFEDD5' }]}>
              <ThumbsUpIcon size={24} color="#F97316" />
            </View>
            <View style={styles.statLargeTextCol}>
              <Text style={styles.statLargeNumber}>{totalUpvotes.toLocaleString('id-ID')} Upvote</Text>
              <Text style={styles.statLargeLabel}>Total Diperoleh</Text>
            </View>
          </View>
        </View>

        {/* 3. Catatan Saya Section */}
        <View style={styles.sectionHeaderRow}>
          <View>
            <Text style={styles.sectionTitleHeaderAlt}>Catatan Saya</Text>
            <Text style={styles.sectionSubHeader}>Daftar materi yang pernah kamu unggah</Text>
          </View>
          <View style={styles.badgeDocCount}>
            <Text style={styles.badgeDocCountText}>{myNotes.length} Dokumen</Text>
          </View>
        </View>

        {/* Daftar Catatan */}
        <View style={styles.feedWrapper}>
          {myNotes.map((note) => (
            <Pressable
              key={note.id}
              style={({ pressed }) => [styles.noteItemCard, pressed && { opacity: 0.9 }]}
              onPress={() => setViewingDocumentNote(note)}
              accessibilityRole="button"
              accessibilityLabel={`Buka dan lihat gambar atau dokumen ${note.title}`}
            >
              <View style={styles.noteCardTopRow}>
                <View style={styles.badgesGroup}>
                  <View style={styles.codeBadge}>
                    <Text style={styles.codeBadgeText}>{note.courseCode} • {note.semester.replace('Semester', 'Sem')}</Text>
                  </View>
                  <View style={styles.verifiedBadge}>
                    <Text style={styles.verifiedBadgeText}>Terbit</Text>
                  </View>
                </View>
                <View style={styles.clickToViewBadge}>
                  <Text style={styles.clickToViewBadgeText}>👁️ Lihat Berkas ↗</Text>
                </View>
              </View>
              <Text style={styles.noteItemTitle}>{note.title}</Text>
              <View style={styles.noteCardBottomRowAlt}>
                <View style={styles.noteStatsGroupAlt}>
                  <View style={styles.noteStatItemAlt}>
                    <ThumbsUpIcon size={14} color="#F97316" />
                    <Text style={[styles.noteStatText, { color: '#F97316' }]}>{note.upvotes} Upvote</Text>
                  </View>
                  <View style={styles.noteStatItemAlt}>
                    <DownloadIcon size={14} color="#94A3B8" />
                    <Text style={styles.noteStatText}>{note.downloads} Unduhan</Text>
                  </View>
                </View>
                <Text style={styles.timeAgoText}>{note.timeAgo}</Text>
              </View>
            </Pressable>
          ))}
        </View>

        {/* 4. Riwayat Unduhan Action Card — Data Dinamis dari state downloadedNotes */}
        <Pressable style={styles.historyDownloadCard} onPress={() => setActiveTab('bookmark')}>
          <View style={styles.historyIconBox}>
            <DownloadIcon size={20} color="#0284C7" />
          </View>
          <View style={styles.historyTextCol}>
            <Text style={styles.historyTitle}>Riwayat Unduhan</Text>
            <Text style={styles.historySub}>
              {downloadedNotes.length === 0
                ? 'Belum ada berkas yang diunduh'
                : `${downloadedNotes.length} berkas tersimpan di perangkat`}
            </Text>
          </View>
          <View style={styles.historyRightBadge}>
            <Text style={styles.historyRightBadgeText}>{downloadedNotes.length} File &gt;</Text>
          </View>
        </Pressable>

        <Pressable style={styles.todoProfileCard} onPress={() => router.push('/todo')}>
          <View style={styles.todoProfileIconBox}>
            <Text style={styles.todoProfileIcon}>✓</Text>
          </View>
          <View style={styles.historyTextCol}>
            <Text style={styles.historyTitle}>Todo List</Text>
            <Text style={styles.historySub}>Kelola dan cek daftar tugasmu</Text>
          </View>
          <Text style={styles.todoProfileArrow}>›</Text>
        </Pressable>

        {/* [TASK 01 + TASK 02] Navigasi ke Halaman Pengaturan (Global State + Persistence) */}
        <Pressable
          style={[styles.settingsProfileCard, isDarkTheme && styles.darkSurfaceCard]}
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Buka Halaman Pengaturan"
        >
          <View style={styles.settingsProfileIconBox}>
            <Text style={styles.settingsProfileIcon}>⚙️</Text>
          </View>
          <View style={styles.historyTextCol}>
            <Text style={[styles.historyTitle, isDarkTheme && styles.darkTextPrimary]}>
              Pengaturan (Settings)
            </Text>
            <Text style={[styles.historySub, isDarkTheme && styles.darkTextSecondary]}>
              {displayName} • Tema {preferences.theme} • AppState {appState.toUpperCase()}
            </Text>
          </View>
          <Text style={styles.todoProfileArrow}>›</Text>
        </Pressable>

        {/* 5. Keluar Akun Button */}
        <Pressable style={styles.logoutButtonAlt} onPress={handleLogout}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
            <Path d="M9 21H5C3.89543 21 3 20.1046 3 19V5C3 3.89543 3.89543 3 5 3H9" stroke="#DC2626" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M16 17L21 12L16 7" stroke="#DC2626" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M21 12H9" stroke="#DC2626" strokeWidth="2" strokeLinecap="round" />
          </Svg>
          <Text style={styles.logoutButtonTextAlt}>Keluar Akun</Text>
        </Pressable>

      </View>
    );
  };

  // =========================================================================
  // RENDER KONTEN TAB: BERANDA (HOME)
  // =========================================================================
  const renderBerandaTab = () => {
    // 1. Loading State: Tampilkan ActivityIndicator dan teks 'Memuat data...' saat loading === true
    if (berandaLoading) {
      return (
        <View style={[styles.mainScrollView, styles.stateCenterContainer]}>
          <ActivityIndicator size="large" color="#0F2850" />
          <Text style={styles.loadingStateText}>Memuat data...</Text>
        </View>
      );
    }

    // 2. Error / Offline State: Jika error/offline, sembunyikan data dan tampilkan UI pesan kesalahan + tombol 'Coba Lagi'
    if (berandaError) {
      const isOffline = berandaError.toLowerCase().includes('koneksi internet') || berandaError.toLowerCase().includes('network request failed') || berandaError.toLowerCase().includes('failed to fetch');
      return (
        <View style={[styles.mainScrollView, styles.stateCenterContainer]}>
          <View style={[styles.errorIconBadge, isOffline ? styles.offlineBadgeBg : styles.errorBadgeBg]}>
            {isOffline ? (
              <OfflineWifiVectorIcon size={46} color="#DC2626" />
            ) : (
              <AlertTriangleVectorIcon size={46} color="#DC2626" />
            )}
          </View>
          <Text style={styles.errorStateTitle}>
            {isOffline ? 'Error & Offline State' : 'Error State'}
          </Text>
          <Text style={styles.errorStateMessage}>{berandaError}</Text>
          <Pressable
            style={({ pressed }) => [styles.retryButton, pressed && styles.retryButtonPressed]}
            onPress={fetchBerandaNotes}
            accessibilityRole="button"
            accessibilityLabel="Coba Lagi"
          >
            <RetryVectorIcon size={18} color="#FFFFFF" />
            <Text style={styles.retryButtonText}>Coba Lagi</Text>
          </Pressable>
        </View>
      );
    }

    return (
      <FlatList
        data={paginatedNotes}
        keyExtractor={keyExtractorNote}
        renderItem={renderBerandaNoteItem}
        ListHeaderComponent={
          <BerandaListHeader
            userBalance={userBalance}
            searchQuery={searchQuery}
            difficultyFilter={difficultyFilter}
            visibleCount={paginatedNotes.length}
            totalCount={filteredNotes.length}
            isDarkTheme={isDarkTheme}
            onTopUpPress={handleTopUpBalance}
            onSearchChange={handleSearchChange}
            onSelectDifficulty={handleSelectDifficultyFilter}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyStateBox}>
            <Text style={styles.emptyStateTitle}>Materi Tidak Ditemukan</Text>
            <Text style={styles.emptyStateDesc}>
              Ubah kata kunci pencarian atau pilih filter tingkat kesulitan lain.
            </Text>
          </View>
        }
        ListFooterComponent={
          filteredNotes.length > 0 ? (
            <View style={styles.paginationFooter}>
              {hasMoreNotes ? (
                <Pressable style={styles.loadMoreBtn} onPress={handleLoadMoreNotes}>
                  <Text style={styles.loadMoreBtnText}>
                    Muat Lebih Banyak ({filteredNotes.length - paginatedNotes.length} tersisa)
                  </Text>
                </Pressable>
              ) : (
                <Text style={[styles.paginationDoneText, isDarkTheme && styles.darkTextSecondary]}>
                  Semua {filteredNotes.length} materi telah dimuat
                </Text>
              )}
            </View>
          ) : undefined
        }
        style={styles.mainScrollView}
        contentContainerStyle={[styles.mainScrollContent, styles.berandaFlatListContent]}
        showsVerticalScrollIndicator={false}
        onEndReached={handleLoadMoreNotes}
        onEndReachedThreshold={0.4}
        initialNumToRender={BERANDA_PAGE_SIZE}
        maxToRenderPerBatch={BERANDA_PAGE_SIZE}
        windowSize={5}
        removeClippedSubviews={Platform.OS !== 'web'}
      />
    );
  };

  // =========================================================================
  // RENDER KONTEN TAB: CARI / MK
  // =========================================================================
  const renderCariMKTab = () => {
    return (
      <View style={styles.tabContentContainer}>
        <View style={styles.pageHeaderBanner}>
          <GraduationCapNavIcon size={26} color="#0284C7" />
          <Text style={styles.pageHeaderTitle}>Eksplorasi Mata Kuliah</Text>
          <Text style={styles.pageHeaderSub}>
            Pilih mata kuliah untuk menemukan catatan dan rangkuman berbayar sesuai tingkat kesulitan.
          </Text>
        </View>

        {/* Kotak Pencarian Cari MK */}
        <View style={styles.searchBoxCariMK}>
          <SearchIcon size={18} color="#94A3B8" />
          <TextInput
            style={styles.searchInputCariMK}
            placeholder="Cari nama mata kuliah atau kode MK..."
            placeholderTextColor="#94A3B8"
            value={courseSearchQuery}
            onChangeText={setCourseSearchQuery}
          />
        </View>

        {filteredCourses.map((c) => (
          <Pressable
            key={c.code}
            style={styles.courseCard}
            onPress={() => {
              handleSearchChange(c.name);
              setActiveTab('beranda');
            }}
          >
            <View style={styles.courseCardHeader}>
              <View style={styles.codeBadge}>
                <Text style={styles.codeBadgeText}>{c.code}</Text>
              </View>
              <Text style={styles.courseCardCount}>{c.count} Materi</Text>
            </View>
            <Text style={styles.courseCardName}>{c.name}</Text>
            <View style={styles.courseCardFooter}>
              <Text style={styles.courseLevelText}>Tingkat: {c.level}</Text>
              <Text style={styles.coursePriceStart}>Mulai dari {formatRupiah(c.minPrice)}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    );
  };

  // =========================================================================
  // RENDER KONTEN TAB: BOOKMARK & KOLEKSI DIBELI
  // =========================================================================
  const renderBookmarkTab = () => {
    return (
      <View style={styles.tabContentContainer}>
        <View style={styles.pageHeaderBanner}>
          <BookmarkNavIcon size={24} color="#0F2850" />
          <Text style={styles.pageHeaderTitle}>Koleksi & Catatan Saya</Text>
          <Text style={styles.pageHeaderSub}>
            Daftar materi yang telah Anda beli dan simpan untuk diakses offline sewaktu-waktu.
          </Text>
        </View>

        <Text style={styles.sectionTitleHeader}>Materi Telah Dibeli (Akses Permanen):</Text>
        {purchasedNotes.length === 0 ? (
          <View style={styles.emptyStateBox}>
            <Text style={styles.emptyStateTitle}>Belum Ada Materi yang Dibeli</Text>
            <Text style={styles.emptyStateDesc}>
              Beli catatan kuliah di tab Beranda atau Profil untuk mengunduh dan membaca materi secara permanen.
            </Text>
          </View>
        ) : (
          purchasedNotes.map((note) => (
            <Pressable
              key={note.id}
              style={({ pressed }) => [styles.noteItemCard, pressed && { opacity: 0.9 }]}
              onPress={() => setViewingDocumentNote(note)}
            >
              <View style={styles.noteCardTopRow}>
                <View style={styles.codeBadge}>
                  <Text style={styles.codeBadgeText}>{note.courseCode}</Text>
                </View>
                <View style={styles.verifiedBadge}>
                  <VerifiedCheckIcon size={12} color="#059669" />
                  <Text style={[styles.verifiedBadgeText, { color: '#059669' }]}>Telah Dibayar & Tersimpan</Text>
                </View>
                <View style={styles.clickToViewBadge}>
                  <Text style={styles.clickToViewBadgeText}>👁️ Lihat Berkas ↗</Text>
                </View>
              </View>

              <Text style={styles.noteItemTitle}>{note.title}</Text>
              <Text style={styles.noteItemDesc}>{note.description}</Text>

              <View style={styles.noteCardBottomRow}>
                <Text style={styles.noteAuthorLabel}>{note.course} • {note.pages} Halaman</Text>
                <Pressable
                  style={[styles.paidDownloadBtn, styles.paidDownloadBtnPurchased]}
                  onPress={() => setViewingDocumentNote(note)}
                >
                  <VerifiedCheckIcon size={13} color="#059669" />
                  <Text style={styles.paidDownloadPurchasedText}>Buka Gambar / Dokumen ↗</Text>
                </Pressable>
              </View>
            </Pressable>
          ))
        )}
      </View>
    );
  };

  return (
    <View style={[styles.outerContainer, isDarkTheme && styles.darkOuterContainer]}>
      <View style={[styles.screenWrapper, isDarkTheme && styles.darkScreenWrapper]}>
        <SafeAreaView
          style={[styles.safeArea, isDarkTheme && styles.darkSafeArea]}
          edges={['top', 'left', 'right']}
        >
          {/* ========================================================================= */}
          {/* HEADER PERSIS DENGAN GAMBAR SCREENSHOT USER */}
          {/* SIMAK Document Logo + SIMAK Text | Bell Icon with Dot | Student Avatar */}
          {/* ========================================================================= */}
          <View style={[styles.headerRow, isDarkTheme && styles.darkHeaderRow]}>
            {/* Sisi Kiri: Logo SIMAK */}
            <Pressable style={styles.headerBrandRow} onPress={() => setActiveTab('profil')}>
              <SimakMiniIcon />
              <Text style={[styles.headerSimakText, isDarkTheme && styles.darkTextPrimary]}>
                SIMAK
              </Text>
            </Pressable>

            {/* Sisi Kanan: Bell Notif & Avatar Stylized Mahasiswa (Bukan foto orang) */}
            <View style={styles.headerRightRow}>
              <Pressable
                style={styles.bellBtn}
                onPress={async () => {
                  const geofenceNotif = await getGeofenceNotification();
                  const geofenceMsg = geofenceNotif
                    ? `\n\n📍 ${geofenceNotif.title} (${geofenceNotif.timestamp}):\n"${geofenceNotif.message}"`
                    : '\n\n📍 Gedung Informatika:\nBuka menu Peta Kampus untuk mendeteksi spot materi terdekat.';

                  Alert.alert(
                    'Notifikasi SIMAK',
                    `• Catatan CS-201 Anda telah diunduh oleh 1.2k mahasiswa.\n• Royalti SIMAK Pay bertambah Rp35.000.\n• Anda meraih lencana Top Kontributor Gold!${geofenceMsg}`
                  );
                }}
              >
                <BellIcon size={22} color={isDarkTheme ? '#F8FAFC' : '#0F2850'} />
                {preferences.notificationsEnabled && <View style={styles.bellOrangeDot} />}
              </Pressable>

              <Pressable onPress={() => setActiveTab('profil')}>
                <MiniHeaderAvatar imageUri={globalAvatarUri} />
              </Pressable>
            </View>
          </View>

          {/* ========================================================================= */}
          {/* KONTEN UTAMA SESUAI TAB AKTIF (FlatList untuk Beranda, ScrollView lainnya) */}
          {/* ========================================================================= */}
          {activeTab === 'beranda' ? (
            renderBerandaTab()
          ) : (
            <ScrollView
              style={styles.mainScrollView}
              contentContainerStyle={styles.mainScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {activeTab === 'profil' && renderProfileTab()}
              {activeTab === 'carimk' && renderCariMKTab()}
              {activeTab === 'unggah' && (
                <UnggahScreen
                  onSuccess={(createdNote?: any) => {
                    // Tambahkan catatan baru yang diunggah ke dalam daftar notes (global state)
                    if (createdNote) {
                      setNotes((prev) => {
                        const alreadyExists = prev.some((n) => n.id === createdNote.id);
                        if (alreadyExists) return prev;
                        return [createdNote, ...prev];
                      });
                    }
                    setActiveTab('profil');
                  }}
                />
              )}
              {activeTab === 'bookmark' && renderBookmarkTab()}
            </ScrollView>
          )}

          {/* ========================================================================= */}
          {/* BOTTOM NAVIGATION BAR PERSIS DENGAN GAMBAR SCREENSHOT */}
          {/* 1. Beranda (Home) */}
          {/* 2. Cari/MK (Graduation Cap) */}
          {/* 3. Unggah (Center Raised Dark Blue Button with White +) */}
          {/* 4. Bookmark (Bookmark Ribbon) */}
          {/* 5. Profil (User Profile) */}
          {/* ========================================================================= */}
          <View style={[styles.bottomNavContainer, isDarkTheme && styles.darkBottomNavContainer]}>
            {/* Tab 1: Beranda */}
            <Pressable
            style={styles.navItem}
            onPress={() => {
              if (!berandaError) {
                setActiveTab('beranda');
              }
            }}
          >
              <HomeNavIcon
                size={22}
                color={
                  activeTab === 'beranda'
                    ? isDarkTheme
                      ? '#38BDF8'
                      : '#0F2850'
                    : isDarkTheme
                      ? '#94A3B8'
                      : '#64748B'
                }
              />
              <Text
                style={[
                  styles.navLabel,
                  isDarkTheme && styles.darkTextSecondary,
                  activeTab === 'beranda' &&
                    (isDarkTheme ? styles.darkNavLabelActive : styles.navLabelActive),
                ]}
              >
                Beranda
              </Text>
            </Pressable>

            {/* Tab 2: Cari/MK */}
            <Pressable
              style={styles.navItem}
              onPress={() => {
                if (!berandaError) {
                  setActiveTab('carimk');
                }
              }}
            >
              <GraduationCapNavIcon
                size={22}
                color={
                  activeTab === 'carimk'
                    ? isDarkTheme
                      ? '#38BDF8'
                      : '#0F2850'
                    : isDarkTheme
                      ? '#94A3B8'
                      : '#64748B'
                }
              />
              <Text
                style={[
                  styles.navLabel,
                  isDarkTheme && styles.darkTextSecondary,
                  activeTab === 'carimk' &&
                    (isDarkTheme ? styles.darkNavLabelActive : styles.navLabelActive),
                ]}
              >
                Cari/MK
              </Text>
            </Pressable>

            {/* Tab 3: UNGGAH (Raised Floating Center Dark Navy Button +) */}
            <Pressable
              style={styles.navRaisedCenterBtn}
              onPress={() => {
                if (!berandaError) {
                  setIsUploadModalVisible(true);
                }
              }}
            >
              <View style={styles.raisedCircleButton}>
                <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                  <Path d="M12 5V19M5 12H19" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
                </Svg>
              </View>
              <Text
                style={[
                  styles.navLabel,
                  styles.navLabelUnggah,
                  isDarkTheme && styles.darkTextPrimary,
                ]}
              >
                Unggah
              </Text>
            </Pressable>

            {/* Tab 4: Bookmark */}
            <Pressable
              style={styles.navItem}
              onPress={() => {
                if (!berandaError) {
                  setActiveTab('bookmark');
                }
              }}
            >
              <BookmarkNavIcon
                size={20}
                color={
                  activeTab === 'bookmark'
                    ? isDarkTheme
                      ? '#38BDF8'
                      : '#0F2850'
                    : isDarkTheme
                      ? '#94A3B8'
                      : '#64748B'
                }
              />
              <Text
                style={[
                  styles.navLabel,
                  isDarkTheme && styles.darkTextSecondary,
                  activeTab === 'bookmark' &&
                    (isDarkTheme ? styles.darkNavLabelActive : styles.navLabelActive),
                ]}
              >
                Bookmark
              </Text>
            </Pressable>

            {/* Tab 5: Profil (Aktif seperti pada screenshot) */}
            <Pressable
              style={styles.navItem}
              onPress={() => {
                if (!berandaError) {
                  setActiveTab('profil');
                }
              }}
            >
              <ProfileNavIcon
                size={22}
                color={
                  activeTab === 'profil'
                    ? isDarkTheme
                      ? '#38BDF8'
                      : '#0F2850'
                    : isDarkTheme
                      ? '#94A3B8'
                      : '#64748B'
                }
              />
              <Text
                style={[
                  styles.navLabel,
                  isDarkTheme && styles.darkTextSecondary,
                  activeTab === 'profil' &&
                    (isDarkTheme ? styles.darkNavLabelActive : styles.navLabelActive),
                ]}
              >
                Profil
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>

        {/* ========================================================================= */}
        {/* MODAL PEMBAYARAN MATERI BERBAYAR (Harus Berbayar Sesuai Tingkat Kesulitan) */}
        {/* ========================================================================= */}
        {selectedNoteForPurchase && (
          <Modal
            transparent
            animationType="fade"
            visible={!!selectedNoteForPurchase}
            onRequestClose={() => setSelectedNoteForPurchase(null)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.paymentModalCard}>
                <View style={styles.paymentModalHeader}>
                  <View style={styles.paymentModalIconBadge}>
                    <LockIcon size={20} color="#0F2850" />
                  </View>
                  <Text style={styles.paymentModalTitle}>Unduh Materi Berbayar</Text>
                  <Text style={styles.paymentModalSubtitle}>
                    Materi ini berbayar sesuai ketentuan tingkat kesulitan dokumen akademik SIMAK.
                  </Text>
                </View>

                {/* Detail Dokumen yang Ingin Diunduh */}
                <View style={styles.paymentDetailBox}>
                  <Text style={styles.paymentDetailTitle}>{selectedNoteForPurchase.title}</Text>
                  <Text style={styles.paymentDetailMeta}>
                    {selectedNoteForPurchase.course} ({selectedNoteForPurchase.courseCode}) • {selectedNoteForPurchase.pages} Halaman
                  </Text>

                  <View style={styles.paymentDifficultyPillRow}>
                    <View
                      style={[
                        styles.difficultyBadge,
                        {
                          backgroundColor:
                            DIFFICULTY_CONFIG[selectedNoteForPurchase.difficulty].badgeBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.difficultyBadgeText,
                          {
                            color:
                              DIFFICULTY_CONFIG[selectedNoteForPurchase.difficulty].color,
                          },
                        ]}
                      >
                        {DIFFICULTY_CONFIG[selectedNoteForPurchase.difficulty].label}
                      </Text>
                    </View>

                    <Text style={styles.paymentRateDesc}>
                      {DIFFICULTY_CONFIG[selectedNoteForPurchase.difficulty].description}
                    </Text>
                  </View>
                </View>

                {/* Rincian Tarif & Ketentuan Harga (Paling Murah Rp10.000) */}
                <View style={styles.priceBreakdownContainer}>
                  <View style={styles.priceRow}>
                    <Text style={styles.priceRowLabel}>Biaya Unduh Materi</Text>
                    <Text style={styles.priceRowValue}>
                      {formatRupiah(selectedNoteForPurchase.price)}
                    </Text>
                  </View>

                  <View style={styles.priceRow}>
                    <Text style={styles.priceRowLabel}>Biaya Layanan Kampus UMM</Text>
                    <Text style={[styles.priceRowValue, { color: '#059669' }]}>Rp0 (Disubsidi)</Text>
                  </View>

                  <View style={styles.priceDivider} />

                  <View style={styles.priceRow}>
                    <Text style={styles.priceTotalLabel}>Total Pembayaran</Text>
                    <Text style={styles.priceTotalValue}>
                      {formatRupiah(selectedNoteForPurchase.price)}
                    </Text>
                  </View>
                  <Text style={styles.minPriceNotice}>
                    *Ketentuan SIMAK: Biaya disesuaikan dengan tingkat kesulitan materi (Paling murah: Rp10.000,00).
                  </Text>
                </View>

                {/* Pilihan Metode Pembayaran */}
                <Text style={styles.selectPaymentTitle}>Pilih Metode Pembayaran:</Text>
                <View style={styles.paymentMethodsCol}>
                  <Pressable
                    style={[
                      styles.methodOption,
                      paymentMethod === 'saldo' && styles.methodOptionSelected,
                    ]}
                    onPress={() => setPaymentMethod('saldo')}
                  >
                    <View style={styles.methodRadioCircle}>
                      {paymentMethod === 'saldo' && <View style={styles.methodRadioDot} />}
                    </View>
                    <View style={styles.methodTextCol}>
                      <Text style={styles.methodName}>Saldo SIMAK Pay</Text>
                      <Text style={styles.methodSub}>
                        Saldo Anda: {formatRupiah(userBalance)}{' '}
                        {userBalance < selectedNoteForPurchase.price ? '(Kurang)' : '(Cukup)'}
                      </Text>
                    </View>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.methodOption,
                      paymentMethod === 'qris' && styles.methodOptionSelected,
                    ]}
                    onPress={() => setPaymentMethod('qris')}
                  >
                    <View style={styles.methodRadioCircle}>
                      {paymentMethod === 'qris' && <View style={styles.methodRadioDot} />}
                    </View>
                    <View style={styles.methodTextCol}>
                      <Text style={styles.methodName}>QRIS Kampus UMM</Text>
                      <Text style={styles.methodSub}>BCA, Mandiri, BRI, BNI, Dana, GoPay, ShopeePay</Text>
                    </View>
                  </Pressable>
                </View>

                {/* Tombol Aksi Konfirmasi & Batal */}
                <View style={styles.modalActionsRow}>
                  <Pressable
                    style={styles.cancelBtn}
                    onPress={() => setSelectedNoteForPurchase(null)}
                    disabled={isProcessingPayment}
                  >
                    <Text style={styles.cancelBtnText}>Batal</Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.confirmPayBtn,
                      isProcessingPayment && styles.confirmPayBtnDisabled,
                    ]}
                    onPress={handleConfirmPurchase}
                    disabled={isProcessingPayment}
                  >
                    <Text style={styles.confirmPayBtnText}>
                      {isProcessingPayment
                        ? 'Memproses...'
                        : `Bayar & Unduh (${formatRupiah(selectedNoteForPurchase.price)})`}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </Modal>
        )}

        {/* ========================================================================= */}
        {/* MODAL PERNYATAAN IZIN AKSES LOKASI (SESUAI GAMBAR myBCA STYLE)            */}
        {/* Muncul otomatis tepat setelah selesai login                               */}
        {/* ========================================================================= */}
        <Modal
          visible={isLocationModalVisible}
          transparent
          animationType="fade"
          onRequestClose={handleDenyLocation}
        >
          <View style={styles.locModalOverlay}>
            <View style={styles.locModalCard}>
              {/* Ikon Pin Lokasi Atas */}
              <View style={styles.locModalPinWrap}>
                <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2ZM12 11.5C10.62 11.5 9.5 10.38 9.5 9C9.5 7.62 10.62 6.5 12 6.5C13.38 6.5 14.5 7.62 14.5 9C14.5 10.38 13.38 11.5 12 11.5Z"
                    fill="#0284C7"
                  />
                </Svg>
              </View>

              {/* Teks Pernyataan Izin */}
              <Text style={styles.locModalTitle}>
                Izinkan <Text style={{ color: '#0F2850', fontWeight: '800' }}>SIMAK</Text> untuk{'\n'}mengakses lokasi Anda?
              </Text>

              {/* Ilustrasi Lingkaran Peta / Radar (Persis Screenshot User) */}
              <View style={styles.locModalCircleMap}>
                <Svg width={116} height={116} viewBox="0 0 116 116">
                  {/* Garis Jalanan Map */}
                  <Line x1="0" y1="36" x2="116" y2="36" stroke="#E2E8F0" strokeWidth="3" />
                  <Line x1="0" y1="78" x2="116" y2="116" stroke="#E2E8F0" strokeWidth="2.5" />
                  <Line x1="28" y1="0" x2="28" y2="116" stroke="#E2E8F0" strokeWidth="2.5" />
                  <Line x1="82" y1="0" x2="82" y2="116" stroke="#E2E8F0" strokeWidth="3.5" />
                  <Line x1="12" y1="96" x2="104" y2="20" stroke="#CBD5E1" strokeWidth="3" />
                  {/* Lingkaran Radius Biru seperti screenshot myBCA */}
                  <Circle cx="58" cy="58" r="36" fill="rgba(59, 130, 246, 0.28)" stroke="#3B82F6" strokeWidth="1.5" />
                  {/* Titik Pusat Device */}
                  <Circle cx="58" cy="58" r="5" fill="#2563EB" />
                  <Circle cx="58" cy="58" r="8" stroke="#FFFFFF" strokeWidth="1.5" />
                </Svg>
              </View>

              {/* Pilihan 1: Saat Aplikasi Digunakan */}
              <View style={styles.locModalDivider} />
              <Pressable
                style={styles.locModalBtn}
                onPress={() => handleAllowLocation('always')}
                accessibilityRole="button"
                accessibilityLabel="Saat Aplikasi Digunakan"
              >
                <Text style={styles.locModalBtnTextPrimary}>Saat Aplikasi Digunakan</Text>
              </Pressable>

              {/* Pilihan 2: Hanya Saat Ini */}
              <View style={styles.locModalDivider} />
              <Pressable
                style={styles.locModalBtn}
                onPress={() => handleAllowLocation('once')}
                accessibilityRole="button"
                accessibilityLabel="Hanya Saat Ini"
              >
                <Text style={styles.locModalBtnTextPrimary}>Hanya Saat Ini</Text>
              </Pressable>

              {/* Pilihan 3: Tolak */}
              <View style={styles.locModalDivider} />
              <Pressable
                style={styles.locModalBtn}
                onPress={handleDenyLocation}
                accessibilityRole="button"
                accessibilityLabel="Tolak"
              >
                <Text style={styles.locModalBtnTextSecondary}>Tolak</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* ========================================================================= */}
        {/* MODAL UNGGAH MATERI BARU (Sesuai Tombol Tengah Navigasi +) */}
        {/* Menggunakan UnggahScreen dengan integrasi GET Dynamic & POST Multipart API */}
        {/* ========================================================================= */}
        <Modal
          animationType="slide"
          visible={isUploadModalVisible}
          onRequestClose={() => setIsUploadModalVisible(false)}
        >
          <UnggahScreen
            isModal
            onClose={() => setIsUploadModalVisible(false)}
            onSuccess={(createdNote?: any) => {
              // Tambahkan catatan baru ke global state saat upload sukses dari modal
              if (createdNote) {
                setNotes((prev) => {
                  const alreadyExists = prev.some((n) => n.id === createdNote.id);
                  if (alreadyExists) return prev;
                  return [createdNote, ...prev];
                });
              }
              setIsUploadModalVisible(false);
              setActiveTab('profil');
            }}
          />
        </Modal>

        {/* ========================================================================= */}
        {/* MODAL PENAMPIL DOKUMEN & FOTO/GAMBAR (Sesuai Permintaan User)             */}
        {/* Menampilkan gambar/dokumen yang diunggah atau diunduh saat diklik         */}
        {/* ========================================================================= */}
        <Modal
          visible={!!viewingDocumentNote}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setViewingDocumentNote(null)}
        >
          <SafeAreaView style={styles.viewerSafeArea}>
            {/* Top Bar Penampil */}
            <View style={styles.viewerTopBar}>
              <Pressable
                style={styles.viewerBackBtn}
                onPress={() => setViewingDocumentNote(null)}
                accessibilityRole="button"
                accessibilityLabel="Tutup Penampil Dokumen"
              >
                <Text style={styles.viewerBackBtnText}>✕ Tutup</Text>
              </Pressable>
              <View style={styles.viewerTitleCol}>
                <Text style={styles.viewerMainTitle} numberOfLines={1}>
                  {viewingDocumentNote?.title || 'Penampil Berkas Catatan'}
                </Text>
                <Text style={styles.viewerSubTitle}>
                  {viewingDocumentNote?.course} • {viewingDocumentNote?.semester}
                </Text>
              </View>
            </View>

            <ScrollView contentContainerStyle={styles.viewerScrollContent} showsVerticalScrollIndicator={false}>
              {/* Card Tampilan Foto / Gambar / Berkas */}
              <View style={styles.viewerMediaCard}>
                <View style={styles.viewerTagRow}>
                  <View style={styles.viewerFilePill}>
                    <Text style={styles.viewerFilePillText} numberOfLines={1}>
                      📎 {viewingDocumentNote?.fileName || `${viewingDocumentNote?.title || 'Catatan'}.pdf`}
                    </Text>
                  </View>
                  <View style={styles.viewerVerifiedBadge}>
                    <Text style={styles.viewerVerifiedText}>✓ Berkas Dibuka</Text>
                  </View>
                </View>

                {/* Tampilan Gambar Asli (Lazy Loaded & Resized 720px via expo-image) */}
                {viewingDocumentNote?.fileUri || viewingDocumentNote?.imageUrl ? (
                  <View style={styles.viewerImageFrame}>
                    <ExpoImage
                      source={{
                        uri: getOptimizedImageUrl(
                          viewingDocumentNote.fileUri || viewingDocumentNote.imageUrl,
                          'detail'
                        ),
                      }}
                      style={styles.viewerMainImage}
                      contentFit="contain"
                      cachePolicy={OPTIMIZED_IMAGE_CACHE_POLICY}
                      transition={200}
                    />
                  </View>
                ) : (
                  /* Stylized Document Sheet jika berupa file dokumen */
                  <View style={styles.viewerDocFrame}>
                    <View style={styles.viewerDocIconCircle}>
                      <Text style={{ fontSize: 44 }}>📄</Text>
                    </View>
                    <Text style={styles.viewerDocTitle}>{viewingDocumentNote?.title}</Text>
                    <Text style={styles.viewerDocPages}>{viewingDocumentNote?.pages || 24} Halaman Dokumen Lengkap</Text>
                    <View style={styles.viewerDocLines}>
                      <View style={styles.viewerDocLineItem} />
                      <View style={[styles.viewerDocLineItem, { width: '85%' }]} />
                      <View style={[styles.viewerDocLineItem, { width: '70%' }]} />
                      <View style={[styles.viewerDocLineItem, { width: '92%' }]} />
                    </View>
                  </View>
                )}

                <Text style={styles.viewerTapHint}>
                  🔍 Gambar / berkas yang Anda unggah berhasil dimuat dan siap dibaca.
                </Text>
              </View>

              {/* Card Detail Metadata Catatan */}
              <View style={styles.viewerMetaCard}>
                <Text style={styles.viewerMetaSectionTitle}>Informasi Catatan</Text>
                <Text style={styles.viewerMetaDesc}>
                  {viewingDocumentNote?.description || 'Rangkuman materi perkuliahan lengkap untuk persiapan ujian dan praktikum.'}
                </Text>

                <View style={styles.viewerMetaGrid}>
                  <View style={styles.viewerMetaBox}>
                    <Text style={styles.viewerMetaLabel}>Pengunggah</Text>
                    <Text style={styles.viewerMetaVal}>
                      {viewingDocumentNote?.author || 'Saya'}
                    </Text>
                  </View>
                  <View style={styles.viewerMetaBox}>
                    <Text style={styles.viewerMetaLabel}>Mata Kuliah</Text>
                    <Text style={styles.viewerMetaVal}>
                      {viewingDocumentNote?.courseCode || 'IF'}
                    </Text>
                  </View>
                  <View style={styles.viewerMetaBox}>
                    <Text style={styles.viewerMetaLabel}>Halaman</Text>
                    <Text style={styles.viewerMetaVal}>
                      {viewingDocumentNote?.pages || 24} Hal.
                    </Text>
                  </View>
                  <View style={styles.viewerMetaBox}>
                    <Text style={styles.viewerMetaLabel}>Akses</Text>
                    <Text style={styles.viewerMetaVal}>
                      {viewingDocumentNote?.purchased ? 'Milik Anda' : 'Terbit'}
                    </Text>
                  </View>
                </View>

                <Pressable
                  style={styles.viewerDismissBtn}
                  onPress={() => setViewingDocumentNote(null)}
                >
                  <Text style={styles.viewerDismissBtnText}>Kembali ke Halaman Sebelumnya</Text>
                </Pressable>
              </View>
            </ScrollView>
          </SafeAreaView>
        </Modal>

        {/* ========================================================================= */}
        {/* [WEEK 11 - TASK 01] MODAL EDIT PROFIL PENGGUNA (GLOBAL STATE)             */}
        {/* Perubahan disimpan ke AuthContext dan langsung tampil di Home & Settings  */}
        {/* ========================================================================= */}
        <Modal
          visible={isEditProfileModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setIsEditProfileModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.editProfileModalCard}>
              <View style={styles.editProfileModalHeader}>
                <View style={styles.editProfileBadge}>
                  <Text style={styles.editProfileBadgeText}>WEEK 11 • TASK 01 • GLOBAL STATE</Text>
                </View>
                <Text style={styles.editProfileModalTitle}>Ubah Data Profil</Text>
                <Text style={styles.editProfileModalSubtitle}>
                  Perubahan di sini memperbarui Global State dan otomatis sinkron ke halaman Beranda (Home), Profil, dan Pengaturan (Settings).
                </Text>
              </View>

              <View style={styles.editProfileFieldGroup}>
                <Text style={styles.editProfileFieldLabel}>Nama Lengkap</Text>
                <TextInput
                  style={styles.editProfileInput}
                  value={editNamaInput}
                  onChangeText={setEditNamaInput}
                  placeholder="Masukkan nama pengguna"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <View style={styles.editProfileFieldGroup}>
                <Text style={styles.editProfileFieldLabel}>Program Studi / Jurusan</Text>
                <TextInput
                  style={styles.editProfileInput}
                  value={editJurusanInput}
                  onChangeText={setEditJurusanInput}
                  placeholder="Contoh: S1 Informatika"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <View style={styles.editProfileFieldGroup}>
                <Text style={styles.editProfileFieldLabel}>Semester</Text>
                <TextInput
                  style={styles.editProfileInput}
                  value={editSemesterInput}
                  onChangeText={setEditSemesterInput}
                  placeholder="Contoh: Semester 5"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <View style={styles.editProfileFieldGroup}>
                <Text style={styles.editProfileFieldLabel}>Email Kampus</Text>
                <TextInput
                  style={styles.editProfileInput}
                  value={editEmailInput}
                  onChangeText={setEditEmailInput}
                  placeholder="nama@webmail.umm.ac.id"
                  placeholderTextColor="#94A3B8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.modalActionsRow}>
                <Pressable
                  style={styles.cancelBtn}
                  onPress={() => setIsEditProfileModalVisible(false)}
                >
                  <Text style={styles.cancelBtnText}>Batal</Text>
                </Pressable>
                <Pressable
                  style={styles.confirmPayBtn}
                  onPress={handleSaveProfileChanges}
                >
                  <Text style={styles.confirmPayBtnText}>Simpan ke Global State</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </View>
  );
}

// =========================================================================
// STYLESHEET RESMI - IDENTIK DENGAN DESAIN SCREENSHOT USER
// =========================================================================
const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: '#F9F9F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenWrapper: {
    flex: 1,
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#F9F9F7',
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  // Header Bar (SIMAK | Bell | Avatar)
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerSimakText: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F2850',
    letterSpacing: 0.8,
  },
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  bellBtn: {
    position: 'relative',
    padding: 4,
  },
  bellOrangeDot: {
    position: 'absolute',
    top: 3,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F97316',
  },
  miniAvatarWrapper: {
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },

  // Main Scroll View
  mainScrollView: {
    flex: 1,
    backgroundColor: '#F9F9F7',
  },
  mainScrollContent: {
    paddingBottom: 24,
  },
  tabContentContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },

  // 1. Profile Hero Card (Martin)
  profileHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
      },
    }),
  },
  profileHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  profileTextCol: {
    flex: 1,
  },
  profileName: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 2,
  },
  profileNim: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 2,
  },
  profileMajor: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  profileEditButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#E0F2FE',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  profileEditButtonText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0F2850',
  },
  profileUniv: {
    fontSize: 12,
    color: '#64748B',
  },
  profileBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  semesterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 12,
    paddingVertical: 5.5,
    borderRadius: 12,
    gap: 6,
  },
  activeDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.5,
    backgroundColor: '#EA580C',
  },
  semesterBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#C2410C',
  },
  regulerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 12,
    paddingVertical: 5.5,
    borderRadius: 12,
    gap: 6,
  },
  regulerBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284C7',
  },

  // 2. Contributor Card (Top Kontributor Gold)
  contributorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
      },
    }),
  },
  contributorHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  contributorTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  medalSquircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  medalEmoji: {
    fontSize: 22,
  },
  contributorTextCol: {
    justifyContent: 'center',
  },
  contributorNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contributorTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  contributorInlineMedal: {
    fontSize: 14,
  },
  contributorSubtitle: {
    fontSize: 12,
    color: '#D97706',
    fontWeight: '600',
    marginTop: 1,
  },
  xpCol: {
    alignItems: 'flex-end',
  },
  xpNumber: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F2850',
  },
  xpLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  progressInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 6,
  },
  progressNextText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  progressCountText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  progressBarTrack: {
    height: 7,
    backgroundColor: '#F1F5F9',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#D97706',
    borderRadius: 4,
  },

  // 3. Stats 3 Row (Catatan, Unduhan, Upvotes)
  statsThreeRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  statMiniCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  statIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statMiniNumber: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 2,
  },
  statMiniLabel: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },

  // 4. Segmented Control / Tabs
  segmentedTabsContainer: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
    gap: 4,
  },
  segmentTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentTabActive: {
    backgroundColor: '#0F2850',
  },
  segmentTabInactive: {
    backgroundColor: 'transparent',
  },
  segmentTabText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  segmentTabTextActive: {
    color: '#FFFFFF',
  },
  segmentTabTextInactive: {
    color: '#64748B',
  },

  // 5. Feed Note Cards
  feedWrapper: {
    gap: 12,
  },
  noteItemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  noteCardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  badgesGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  codeBadge: {
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  codeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0369A1',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 4,
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0369A1',
  },
  difficultyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  difficultyBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  timeAgoText: {
    fontSize: 11.5,
    color: '#94A3B8',
    fontWeight: '500',
  },
  noteItemTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 21,
    marginBottom: 6,
  },
  noteItemDesc: {
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
    marginBottom: 12,
  },
  noteCardBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  noteStatsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  noteStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  noteStatText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  noteAuthorLabel: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  noteActionsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  paidDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  paidDownloadBtnActive: {
    backgroundColor: '#0F2850',
  },
  paidDownloadBtnPurchased: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  paidDownloadText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  paidDownloadPurchasedText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  iconSquareBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  seeMoreBtn: {
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  seeMoreBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F2850',
  },

  // Beranda Wallet Card
  /* ========================================================================= */
  /* PENERAPAN WEEK 9 - LBS & GEOFENCING STYLES (TAB PROFIL)                   */
  /* ========================================================================= */
  profileLocationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginTop: 12,
    marginBottom: 6,
    borderWidth: 1.5,
    borderColor: '#BAE6FD',
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  profileLocationHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  profileLocationIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  profileLocationTag: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#0284C7',
    letterSpacing: 0.5,
  },
  profileLocationAddressText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 18,
    marginTop: 2,
  },
  profileLocationDetailsRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  profileLocationDetailBox: {
    flex: 1,
    alignItems: 'center',
  },
  profileLocationDetailLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
  },
  profileLocationDetailValue: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  profileOpenMapButton: {
    backgroundColor: '#0F2850',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  profileOpenMapButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  profileEnableLocationBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  profileEnableLocationBtnText: {
    color: '#1D4ED8',
    fontSize: 12.5,
    fontWeight: '800',
  },

  /* ========================================================================= */
  /* MODAL PERNYATAAN IZIN AKSES LOKASI (myBCA STYLE) STYLES                  */
  /* ========================================================================= */
  locModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  locModalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingTop: 22,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  locModalPinWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  locModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  locModalCircleMap: {
    width: 116,
    height: 116,
    borderRadius: 58,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  locModalDivider: {
    width: '100%',
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  locModalBtn: {
    width: '100%',
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locModalBtnTextPrimary: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#0284C7',
  },
  locModalBtnTextSecondary: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#64748B',
  },
  mapQuickBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  lbsCampusCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  lbsCampusHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  lbsCampusIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  lbsCampusTextWrap: {
    flex: 1,
  },
  lbsTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lbsTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#2563EB',
    letterSpacing: 0.4,
  },
  lbsLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  lbsCampusTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  lbsCampusSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  lbsCampusFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  lbsSpotInfoText: {
    fontSize: 10.5,
    color: '#475569',
    fontWeight: '600',
    flex: 1,
  },
  lbsOpenBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  lbsOpenBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  walletCard: {
    backgroundColor: '#0F2850',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  walletLeftCol: {
    flex: 1,
  },
  walletLabel: {
    fontSize: 11.5,
    color: '#93C5FD',
    fontWeight: '600',
    marginBottom: 2,
  },
  walletBalance: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  walletSub: {
    fontSize: 10.5,
    color: '#CBD5E1',
  },
  topUpBtn: {
    backgroundColor: '#38BDF8',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  topUpBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },

  // Search Box
  searchBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginBottom: 12,
  },
  searchInput: {
    fontSize: 13,
    color: '#0F172A',
  },
  filterSectionTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
  },
  filterScroll: {
    gap: 8,
    paddingBottom: 8,
  },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  filterChipActive: {
    backgroundColor: '#0F2850',
    borderColor: '#0F2850',
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  // Banner Header Generic (CariMK / Bookmark)
  pageHeaderBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 14,
  },
  pageHeaderTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F2850',
    marginTop: 6,
    marginBottom: 2,
  },
  pageHeaderSub: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  courseCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 10,
  },
  courseCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  courseCardCount: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#0284C7',
  },
  courseCardName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  courseCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  courseLevelText: {
    fontSize: 11.5,
    color: '#64748B',
  },
  coursePriceStart: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
  },
  sectionTitleHeader: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F2850',
    marginBottom: 10,
  },
  emptyStateBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    alignItems: 'center',
    marginVertical: 10,
  },
  emptyStateTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  emptyStateDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },

  // ==========================================
  // BOTTOM NAVIGATION BAR (Sesuai Screenshot)
  // ==========================================
  bottomNavContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingBottom: Platform.OS === 'ios' ? 24 : 10,
    paddingTop: 8,
    paddingHorizontal: 10,
    height: Platform.OS === 'ios' ? 84 : 70,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  navLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#64748B',
  },
  navLabelActive: {
    color: '#0F2850',
    fontWeight: '800',
  },
  navRaisedCenterBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    top: -14,
  },
  raisedCircleButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#0F2850',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    ...Platform.select({
      ios: {
        shadowColor: '#0F2850',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 6,
      },
      android: {
        elevation: 6,
      },
      web: {
        boxShadow: '0 4px 10px rgba(15, 40, 80, 0.25)',
      },
    }),
  },
  navLabelUnggah: {
    marginTop: 2,
    fontWeight: '700',
    color: '#0F2850',
  },

  // ==========================================
  // MODAL PEMBAYARAN & UNGGAH STYLES
  // ==========================================
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  paymentModalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.2)',
      },
    }),
  },
  paymentModalHeader: {
    alignItems: 'center',
    marginBottom: 14,
  },
  paymentModalIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  paymentModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  paymentModalSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 3,
    lineHeight: 16,
  },
  paymentDetailBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  paymentDetailTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 3,
  },
  paymentDetailMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginBottom: 6,
  },
  paymentDifficultyPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  paymentRateDesc: {
    fontSize: 11,
    color: '#64748B',
    flex: 1,
  },
  priceBreakdownContainer: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  priceRowLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  priceRowValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  priceDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 6,
  },
  priceTotalLabel: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F2850',
  },
  priceTotalValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#059669',
  },
  minPriceNotice: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 4,
  },
  selectPaymentTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 6,
  },
  paymentMethodsCol: {
    gap: 8,
    marginBottom: 16,
  },
  methodOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    gap: 10,
  },
  methodOptionSelected: {
    borderColor: '#0284C7',
    backgroundColor: '#F0F9FF',
  },
  methodRadioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#0284C7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  methodRadioDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#0284C7',
  },
  methodTextCol: {
    flex: 1,
  },
  methodName: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  methodSub: {
    fontSize: 10.5,
    color: '#64748B',
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  confirmPayBtn: {
    flex: 2,
    backgroundColor: '#0F2850',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  confirmPayBtnDisabled: {
    opacity: 0.6,
  },
  confirmPayBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Upload Modal Form
  uploadModalCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
  },
  uploadModalHeader: {
    marginBottom: 12,
  },
  uploadModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F2850',
  },
  uploadModalSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  uploadFormScroll: {
    maxHeight: 400,
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 4,
    marginTop: 8,
  },
  textInputStyle: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12.5,
    color: '#0F172A',
  },
  difficultyRadioContainer: {
    gap: 6,
    marginTop: 4,
  },
  diffRadioOption: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 9,
  },
  diffRadioOptionSelected: {
    borderColor: '#0284C7',
    backgroundColor: '#F0F9FF',
  },
  diffRadioRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  diffRadioTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  diffRadioTitleSelected: {
    color: '#0284C7',
  },
  diffRadioPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
  },
  diffRadioDesc: {
    fontSize: 10.5,
    color: '#64748B',
  },
  filePickerBox: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  filePickerTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#15803D',
    marginTop: 4,
  },
  filePickerSub: {
    fontSize: 10.5,
    color: '#16A34A',
  },
  // ─── Logout Button ────────────────────────────────────────────────
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 18,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    gap: 8,
  },
  logoutButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#DC2626',
  },

  // ==========================================
  // NEW STYLES FOR PROFILE TAB
  // ==========================================
  avatarContainer: {
    position: 'relative',
    width: 74,
    height: 74,
    borderRadius: 37,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
  profileAvatarImage: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 3,
    borderColor: '#E0E7FF',
  },
  editProfilePhotoButton: {
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  editProfilePhotoText: {
    color: '#2563EB',
    fontSize: 11,
    fontWeight: '700',
  },
  profileMediaPickerOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  profileMediaPickerCard: {
    width: '100%',
    maxWidth: 360,
    padding: 20,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  profileMediaPickerTitle: {
    color: '#0F2850',
    fontSize: 17,
    fontWeight: '800',
  },
  profileMediaPickerSubtitle: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
    marginBottom: 14,
  },
  profileMediaPickerOption: {
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    marginTop: 8,
  },
  profileMediaPickerOptionText: {
    color: '#1D4ED8',
    fontSize: 13,
    fontWeight: '700',
  },
  profileMediaPickerCancel: {
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 8,
  },
  profileMediaPickerCancelText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
  },
  semesterAvatarBadge: {
    position: 'absolute',
    right: -2,
    bottom: 0,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  semesterAvatarText: {
    color: '#0F2850',
    fontSize: 10,
    fontWeight: '800',
  },
  statsTwoRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  statLargeCard: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  statLargeIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statLargeTextCol: {
    flex: 1,
  },
  statLargeNumber: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  statLargeLabel: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  sectionTitleHeaderAlt: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F2850',
    marginBottom: 4,
  },
  sectionSubHeader: {
    fontSize: 12,
    color: '#64748B',
  },
  badgeDocCount: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  badgeDocCountText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  noteCardBottomRowAlt: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  noteStatsGroupAlt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  noteStatItemAlt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  historyDownloadCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginTop: 24,
    marginBottom: 12,
  },
  todoProfileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginTop: 10,
    gap: 12,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as any } : {}),
  },
  todoProfileIconBox: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#E0F2FE',
  },
  todoProfileIcon: {
    color: '#0284C7',
    fontSize: 22,
    fontWeight: '800',
  },
  todoProfileArrow: {
    color: '#64748B',
    fontSize: 24,
    fontWeight: '500',
  },
  historyIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  historyTextCol: {
    flex: 1,
  },
  historyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  historySub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  historyRightBadge: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  historyRightBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  logoutButtonAlt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 8,
    marginBottom: 20,
  },
  logoutButtonTextAlt: {
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },
  searchBoxCariMK: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    height: 52,
    borderRadius: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInputCariMK: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  stateCenterContainer: {
    paddingVertical: 70,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingStateText: {
    marginTop: 14,
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  errorIconBadge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  errorBadgeBg: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  offlineBadgeBg: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  errorStateTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F2850',
    marginBottom: 8,
    textAlign: 'center',
  },
  errorStateMessage: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
    paddingHorizontal: 12,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F2850',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 8,
    shadowColor: '#0F2850',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  retryButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* ========================================================================= */
  /* MODAL PENAMPIL DOKUMEN & GAMBAR STYLES                                   */
  /* ========================================================================= */
  clickToViewBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  clickToViewBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  viewerSafeArea: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  viewerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#1E293B',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  viewerBackBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#334155',
    borderRadius: 8,
    marginRight: 12,
  },
  viewerBackBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  viewerTitleCol: {
    flex: 1,
  },
  viewerMainTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  viewerSubTitle: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 1,
  },
  viewerScrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  viewerMediaCard: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 16,
  },
  viewerTagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  viewerFilePill: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    maxWidth: '65%',
  },
  viewerFilePillText: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '700',
  },
  viewerVerifiedBadge: {
    backgroundColor: '#064E3B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  viewerVerifiedText: {
    color: '#34D399',
    fontSize: 11,
    fontWeight: '800',
  },
  viewerImageFrame: {
    width: '100%',
    height: 380,
    backgroundColor: '#0F172A',
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  viewerMainImage: {
    width: '100%',
    height: '100%',
  },
  viewerDocFrame: {
    width: '100%',
    minHeight: 280,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerDocIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  viewerDocTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 4,
  },
  viewerDocPages: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
    marginBottom: 16,
  },
  viewerDocLines: {
    width: '100%',
    gap: 8,
  },
  viewerDocLineItem: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
  },
  viewerTapHint: {
    fontSize: 11.5,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 12,
  },
  viewerMetaCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  viewerMetaSectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  viewerMetaDesc: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
    marginBottom: 16,
  },
  viewerMetaGrid: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  viewerMetaBox: {
    flex: 1,
    alignItems: 'center',
  },
  viewerMetaLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
  },
  viewerMetaVal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  viewerDismissBtn: {
    width: '100%',
    backgroundColor: '#0B2146',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerDismissBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  // =========================================================================
  // [WEEK 11 - TASK 01] STYLES: GLOBAL STATE CARD (HOME), EDIT PROFIL & SETTINGS LINK
  // =========================================================================
  homeUserCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Platform.select({
      ios: {
        shadowColor: '#0F2850',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: '0 3px 10px rgba(15, 40, 80, 0.06)',
      },
    }),
  },
  homeUserTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  homeUserIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  homeUserTextCol: {
    flex: 1,
  },
  homeUserGreetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 2,
  },
  homeUserGreeting: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F2850',
    flexShrink: 1,
  },
  homeStatusBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  homeStatusBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#15803D',
    letterSpacing: 0.4,
  },
  homeUserMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  homeUserNim: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  homeUserQuickActions: {
    flexDirection: 'row',
    gap: 8,
  },
  homeQuickActionBtn: {
    flex: 1,
    backgroundColor: '#0F2850',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeQuickActionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  homeQuickActionBtnSecondary: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  homeQuickActionTextSecondary: {
    color: '#0F2850',
    fontSize: 12,
    fontWeight: '700',
  },
  profileActionButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  profileEditPrimaryButton: {
    backgroundColor: '#0F2850',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  profileEditPrimaryButtonText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  globalStateSyncBanner: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  globalStateSyncDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  globalStateSyncText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    flex: 1,
  },
  settingsProfileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  settingsProfileIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsProfileIcon: {
    fontSize: 20,
  },
  editProfileModalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
  },
  editProfileModalHeader: {
    marginBottom: 14,
  },
  editProfileBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
    marginBottom: 8,
  },
  editProfileBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0369A1',
    letterSpacing: 0.5,
  },
  editProfileModalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F2850',
    marginBottom: 4,
  },
  editProfileModalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
  editProfileFieldGroup: {
    marginBottom: 12,
  },
  editProfileFieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 5,
  },
  editProfileInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },

  // =========================================================================
  // [WEEK 12 - TASK 02] STYLES: DARK THEME REHYDRATION (ASYNCSTORAGE)
  // =========================================================================
  darkOuterContainer: {
    backgroundColor: '#0B1324',
  },
  darkScreenWrapper: {
    backgroundColor: '#0F172A',
  },
  darkSafeArea: {
    backgroundColor: '#0F172A',
  },
  darkHeaderRow: {
    backgroundColor: '#1E293B',
    borderBottomColor: '#334155',
  },
  darkBottomNavContainer: {
    backgroundColor: '#1E293B',
    borderTopColor: '#334155',
  },
  darkSurfaceCard: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  darkDividerTop: {
    borderTopColor: '#334155',
  },
  darkTextPrimary: {
    color: '#F8FAFC',
  },
  darkTextSecondary: {
    color: '#94A3B8',
  },
  darkNavLabelActive: {
    color: '#38BDF8',
    fontWeight: '700',
  },

  // =========================================================================
  // [WEEK 13 - SLIDE 9] STYLES: FLATLIST, PAGINATION & IMAGE THUMBNAIL
  // =========================================================================
  berandaFlatListContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  berandaListHeader: {
    marginBottom: 8,
  },
  paginationSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 8,
  },
  paginationSummaryText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  paginationBadge: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  paginationBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0369A1',
  },
  noteThumbContainer: {
    width: '100%',
    height: 118,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
    marginBottom: 10,
  },
  noteThumbImage: {
    width: '100%',
    height: '100%',
  },
  paginationFooter: {
    paddingTop: 6,
    paddingBottom: 16,
    alignItems: 'center',
  },
  loadMoreBtn: {
    backgroundColor: '#0F2850',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  loadMoreBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  paginationDoneText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
});
