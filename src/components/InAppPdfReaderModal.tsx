/**
 * =========================================================================
 * IN-APP PDF & DOCUMENT READER MODAL (BACA PDF LANGSUNG DI APLIKASI)
 * =========================================================================
 * - Membuka file PDF (web blob/URL iframe), gambar lampiran (expo-image),
 *   atau pembaca halaman dokumen terstruktur (navigasi halaman + zoom teks)
 *   langsung di dalam aplikasi tanpa keluar ke aplikasi eksternal.
 * =========================================================================
 */

import { Image as ExpoImage } from 'expo-image';
import React, { memo, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getOptimizedImageUrl, OPTIMIZED_IMAGE_CACHE_POLICY } from '../utils/imageOptimizer';
import { BerandaNoteData } from './BerandaNoteCard';

interface InAppPdfReaderModalProps {
  note: BerandaNoteData | null;
  allowFullAccess?: boolean;
  onClose: () => void;
}

interface PdfPageContent {
  pageNumber: number;
  heading: string;
  body: string;
  keyPoints: string[];
}

function buildDocumentPages(note: BerandaNoteData, allowFullAccess = false): PdfPageContent[] {
  const isLockedPreview = !note.purchased && !allowFullAccess;
  const pages: PdfPageContent[] = [
    {
      pageNumber: 1,
      heading: `Ringkasan Materi: ${note.course}`,
      body: note.description,
      keyPoints: [
        `Kode Mata Kuliah: ${note.courseCode} (${note.semester})`,
        `Dosen Pengampu: ${note.lecturer || 'Tim Dosen Pengampu'}`,
        `Total Halaman Dokumen: ${note.pages} halaman`,
      ],
    },
    {
      pageNumber: 2,
      heading: 'Konsep Inti & Pembahasan Utama',
      body: `Catatan lengkap "${note.title}" disusun oleh ${note.author} untuk membantu pemahaman konsep inti perkuliahan ${note.course}, lengkap dengan contoh soal dan rangkuman definisi penting.`,
      keyPoints: [
        'Struktur materi mengikuti silabus pertemuan 1–14.',
        'Dilengkapi poin ringkas yang sering diujikan saat UTS dan UAS.',
        'Dapat diakses langsung secara offline di aplikasi SIMAK.',
      ],
    },
    {
      pageNumber: 3,
      heading: 'Latihan Soal & Tips Ujian',
      body: `Gunakan bagian ini untuk mengevaluasi pemahaman materi ${note.course}. Fokus pada langkah penyelesaian sistematis dan istilah kunci yang diajarkan oleh ${note.lecturer || 'dosen pengampu'}.`,
      keyPoints: [
        'Kerjakan ulang latihan studi kasus tanpa melihat kunci jawaban.',
        'Catat rumus atau langkah algoritma utama di lembar ringkasan.',
        'Tandai catatan ini dengan Bookmark agar mudah dibuka kembali.',
      ],
    },
  ];

  return isLockedPreview ? pages.slice(0, 1) : pages;
}

function InAppPdfReaderModalComponent({
  note,
  allowFullAccess = false,
  onClose,
}: InAppPdfReaderModalProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const [fontScale, setFontScale] = useState(1);

  const pages = useMemo(
    () => (note ? buildDocumentPages(note, allowFullAccess) : []),
    [note, allowFullAccess]
  );

  if (!note) {
    return null;
  }

  const safeIndex = Math.min(pageIndex, Math.max(0, pages.length - 1));
  const currentPage = pages[safeIndex];

  const isWebNativePdf =
    Platform.OS === 'web' &&
    Boolean(note.fileUri) &&
    (note.fileType === 'application/pdf' || note.fileUri?.toLowerCase().endsWith('.pdf')) &&
    (note.fileUri?.startsWith('blob:') ||
      note.fileUri?.startsWith('https://') ||
      note.fileUri?.startsWith('data:application/pdf'));

  const isLocalImageAttachment =
    Boolean(note.fileUri) &&
    (Boolean(note.fileType?.startsWith('image/')) || Boolean(note.fileUri?.startsWith('data:image/')));

  const handleClose = () => {
    setPageIndex(0);
    setFontScale(1);
    onClose();
  };

  return (
    <Modal
      visible={!!note}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Top Toolbar Pembaca PDF */}
        <View style={styles.topBar}>
          <Pressable style={styles.closeBtn} onPress={handleClose}>
            <Text style={styles.closeBtnText}>✕ Tutup</Text>
          </Pressable>
          <View style={styles.titleCol}>
            <Text style={styles.mainTitle} numberOfLines={1}>
              {note.fileName || `${note.courseCode}_${note.title}.pdf`}
            </Text>
            <Text style={styles.subTitle}>
              {allowFullAccess
                ? 'Tinjauan Dokumen Admin'
                : note.purchased
                  ? 'Baca PDF di Aplikasi'
                  : 'Pratinjau Halaman 1'}
            </Text>
          </View>
          <View style={styles.zoomGroup}>
            <Pressable
              style={styles.zoomBtn}
              onPress={() => setFontScale((prev) => Math.max(0.85, Number((prev - 0.1).toFixed(2))))}
            >
              <Text style={styles.zoomBtnText}>A-</Text>
            </Pressable>
            <Pressable
              style={styles.zoomBtn}
              onPress={() => setFontScale((prev) => Math.min(1.3, Number((prev + 0.1).toFixed(2))))}
            >
              <Text style={styles.zoomBtnText}>A+</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {isWebNativePdf ? (
            <View style={styles.pdfFrameWrap}>
              {/* @ts-ignore iframe valid di React Native Web */}
              <iframe
                title={note.title}
                src={note.fileUri}
                style={{ width: '100%', height: 540, border: 'none', borderRadius: 12 }}
              />
            </View>
          ) : isLocalImageAttachment ? (
            <View style={styles.imageCard}>
              <ExpoImage
                source={{ uri: getOptimizedImageUrl(note.fileUri, 'detail') }}
                style={styles.previewImage}
                contentFit="contain"
                cachePolicy={OPTIMIZED_IMAGE_CACHE_POLICY}
                transition={200}
              />
            </View>
          ) : (
            <View style={styles.paperSheet}>
              <View style={styles.paperHeader}>
                <Text style={styles.paperCourse}>
                  {note.courseCode} • {note.course}
                </Text>
                <Text style={styles.paperPageTag}>
                  Hal {currentPage.pageNumber} / {pages.length}
                </Text>
              </View>

              <Text style={[styles.paperTitle, { fontSize: 18 * fontScale }]}>{note.title}</Text>
              <View style={styles.divider} />

              <Text style={[styles.paperHeading, { fontSize: 15 * fontScale }]}>
                {currentPage.heading}
              </Text>
              <Text
                style={[
                  styles.paperBody,
                  { fontSize: 13.5 * fontScale, lineHeight: 21 * fontScale },
                ]}
              >
                {currentPage.body}
              </Text>

              <View style={styles.pointsBox}>
                {currentPage.keyPoints.map((point, idx) => (
                  <Text
                    key={idx}
                    style={[
                      styles.pointItem,
                      { fontSize: 12.5 * fontScale, lineHeight: 19 * fontScale },
                    ]}
                  >
                    • {point}
                  </Text>
                ))}
              </View>

              {!note.purchased && (
                <View style={styles.previewNotice}>
                  <Text style={styles.previewNoticeText}>
                    Ini adalah pratinjau halaman pertama. Beli & unduh catatan ini untuk membuka seluruh {note.pages} halaman penuh.
                  </Text>
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {/* Bottom Page Navigation Bar */}
        {!isWebNativePdf && !isLocalImageAttachment && (
          <View style={styles.bottomBar}>
            <Pressable
              style={[styles.pageBtn, safeIndex === 0 && styles.pageBtnDisabled]}
              disabled={safeIndex === 0}
              onPress={() => setPageIndex((prev) => Math.max(0, prev - 1))}
            >
              <Text style={styles.pageBtnText}>← Sebelumnya</Text>
            </Pressable>
            <Text style={styles.pageCounter}>
              Halaman {safeIndex + 1} dari {pages.length}
            </Text>
            <Pressable
              style={[styles.pageBtn, safeIndex >= pages.length - 1 && styles.pageBtnDisabled]}
              disabled={safeIndex >= pages.length - 1}
              onPress={() => setPageIndex((prev) => Math.min(pages.length - 1, prev + 1))}
            >
              <Text style={styles.pageBtnText}>Berikutnya →</Text>
            </Pressable>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const InAppPdfReaderModal = memo(InAppPdfReaderModalComponent);
InAppPdfReaderModal.displayName = 'InAppPdfReaderModal';

export default InAppPdfReaderModal;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#1E293B',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  closeBtn: {
    backgroundColor: '#334155',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  closeBtnText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
  },
  titleCol: {
    flex: 1,
  },
  mainTitle: {
    color: '#F8FAFC',
    fontSize: 13.5,
    fontWeight: '800',
  },
  subTitle: {
    color: '#94A3B8',
    fontSize: 10.5,
    marginTop: 1,
  },
  zoomGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  zoomBtn: {
    backgroundColor: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
  },
  zoomBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
  },
  pdfFrameWrap: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    overflow: 'hidden',
  },
  imageCard: {
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
  },
  previewImage: {
    width: '100%',
    height: 460,
    borderRadius: 10,
  },
  paperSheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    minHeight: 480,
    gap: 12,
  },
  paperHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paperCourse: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0369A1',
    textTransform: 'uppercase',
  },
  paperPageTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  paperTitle: {
    fontWeight: '800',
    color: '#0F172A',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  paperHeading: {
    fontWeight: '800',
    color: '#0F2850',
  },
  paperBody: {
    color: '#334155',
  },
  pointsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    borderLeftWidth: 3,
    borderLeftColor: '#0284C7',
    gap: 6,
  },
  pointItem: {
    color: '#1E293B',
  },
  previewNotice: {
    marginTop: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    padding: 12,
  },
  previewNoticeText: {
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
    lineHeight: 18,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#1E293B',
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  pageBtn: {
    backgroundColor: '#0284C7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  pageBtnDisabled: {
    opacity: 0.4,
  },
  pageBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  pageCounter: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },
});
