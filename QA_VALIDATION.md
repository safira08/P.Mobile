# Final QA Validation & Release Readiness — SIMAK (Week 14 / Sprint 12)

## 1. Identitas Release Candidate
- **Nama Aplikasi:** SIMAK
- **Slug / Scheme:** `simak` / `simak://`
- **Application ID (Android):** `com.umm.simak` (`versionCode: 1`)
- **Bundle Identifier (iOS):** `com.umm.simak` (`buildNumber: "1"`)
- **Versi Aplikasi:** `1.0.0`
- **Build Configuration:** `eas.json` (`development`, `preview` APK, `production` AAB)

---

## 2. Security & Production Configuration Audit (Slide 5 & 6)
- [x] Tidak ada API secret, private key, atau credential sensitif di source code maupun `EXPO_PUBLIC_*`.
- [x] Konfigurasi Development, Preview, dan Production dipisahkan melalui `src/config/env.ts`, `.env.example`, dan `eas.json`.
- [x] Debug mode otomatis nonaktif pada build `production` (`ENV.debugMode === false`).
- [x] Logging terkontrol melalui `src/utils/logger.ts` (menyaring `token`, `password`, `Bearer`, `JWT`).
- [x] Endpoint API production dipaksa menggunakan `HTTPS`.
- [x] Permission pada `app.json` dibatasi sesuai kebutuhan fitur (`expo-location` foreground-only, kamera & galeri dengan deskripsi jelas, mikrofon dinonaktifkan).

---

## 3. Final QA Validation Checklist (Slide 9)

| No | Area Pengujian | Skenario Uji | Status |
|---|---|---|---|
| 1 | Fitur Utama | Splash → Login/Register → Beranda (Search MK/Dosen, Upvote & Auto-Sort, Bookmark, Filter Kesulitan, Pagination) → Cari MK (Semester 1–8 → Detail MK → Pengalaman Kuliah → Detail Catatan → Baca PDF) → Upload → Profil → Riwayat Unduhan → Baca PDF → Todo → Pengaturan | Terverifikasi |
| 2 | Navigasi Antarhalaman | Pindah 5 tab bottom nav, masuk/kembali halaman Settings, Todo, Lokasi, serta seluruh modal (Detail MK, Detail Catatan, Baca PDF, Riwayat Unduhan, Pembayaran, Unggah) | Terverifikasi |
| 3 | API & Konektivitas | Fetch Beranda, Todo, dan Unggah memakai `safeFetchJson` dengan timeout 10 detik, validasi JSON, penanganan offline/error + tombol Coba Lagi | Terverifikasi |
| 4 | Permission Perangkat | Izin Lokasi foreground (GPS), Kamera, Galeri, dan Notifikasi diminta pada konteks yang tepat beserta pesan penolakan yang jelas | Terverifikasi |
| 5 | Notifikasi | Registrasi perangkat, notifikasi unggah materi, unduh catatan, tambah tugas, serta toggle Notifikasi Akademik di Pengaturan | Terverifikasi |
| 6 | Lokasi, Kamera & Sensor | GPS real-time & reverse geocoding (`lokasi.tsx`), kamera/galeri terkompresi (`mediaPicker.ts`, `UnggahScreen.tsx`), serta cleanup resource saat unmount | Terverifikasi |
| 7 | Kompatibilitas Ukuran Layar | Responsif menggunakan `useResponsiveLayout` & `SafeAreaView` pada smartphone kecil (`<360px`), smartphone standar, tablet (`>=768px`), serta portrait/landscape | Terverifikasi |
| 8 | Stabilitas & Error Handling | Global `ErrorBoundary` aktif di root `_layout.tsx`; `tsc --noEmit` lolos 0 error; tidak ada crash kritis pada alur utama | Terverifikasi |

---

## 4. Langkah Build & Verifikasi Perangkat Fisik (EAS Build)
1. Login akun Expo EAS:
   ```bash
   npx eas-cli login
   ```
2. Buat APK pengujian internal (`preview` — Android APK):
   ```bash
   npm run build:android:preview
   ```
3. Atau buat binary produksi (`production` — Android AAB):
   ```bash
   npm run build:android:prod
   ```
4. Unduh file APK dari dashboard Expo EAS, install pada perangkat Android fisik, lalu jalankan seluruh skenario pada tabel QA di atas.
