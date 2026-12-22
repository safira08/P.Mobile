/**
 * =========================================================================
 * MODAL DETAIL CATATAN (INFO LENGKAP + UPVOTE + BOOKMARK + BACA PDF)
 * =========================================================================
 * Alur: Beranda / Detail MK / Bookmark -> Detail Catatan -> Beli / Baca PDF
 * =========================================================================
 */

import React, { memo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BerandaNoteData, DifficultyBadgeConfig } from './BerandaNoteCard';

interface NoteDetailModalProps {
  note: BerandaNoteData | null;
  diffConfig?: DifficultyBadgeConfig;
  isUpvoted: boolean;
  isOwnNote?: boolean;
  onClose: () => void;
  onToggleUpvote: (noteId: string) => void;
  onToggleBookmark: (noteId: string) => void;
  onDownloadOrBuy: (note: any) => void;
  onReadPdf: (note: any) => void;
}

function NoteDetailModalComponent({
  note,
  diffConfig,
  isUpvoted,
  isOwnNote = false,
  onClose,
  onToggleUpvote,
  onToggleBookmark,
  onDownloadOrBuy,
  onReadPdf,
}: NoteDetailModalProps) {
  if (!note) {
    return null;
  }

  const canReadDirectly = Boolean(note.purchased || isOwnNote);

  return (
    <Modal
      visible={!!note}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable style={styles.backBtn} onPress={onClose}>
            <Text style={styles.backBtnText}>← Kembali</Text>
          </Pressable>
          <View style={styles.topBarTitles}>
            <Text style={styles.topBarTitle} numberOfLines={1}>
              Detail Catatan
            </Text>
            <Text style={styles.topBarSub}>
              {note.courseCode} • {note.semester}
            </Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <View style={styles.badgeRow}>
              <View style={styles.codeBadge}>
                <Text style={styles.codeBadgeText}>{note.courseCode}</Text>
              </View>
              {diffConfig && (
                <View style={[styles.diffBadge, { backgroundColor: diffConfig.badgeBg }]}>
                  <Text style={[styles.diffBadgeText, { color: diffConfig.color }]}>
                    {diffConfig.label} • Rp{note.price.toLocaleString('id-ID')}
                  </Text>
                </View>
              )}
            </View>

            <Text style={styles.title}>{note.title}</Text>
            <Text style={styles.description}>{note.description}</Text>

            <View style={styles.metaGrid}>
              <View style={styles.metaBox}>
                <Text style={styles.metaLabel}>Mata Kuliah</Text>
                <Text style={styles.metaValue}>{note.course}</Text>
              </View>
              <View style={styles.metaBox}>
                <Text style={styles.metaLabel}>Dosen Pengampu</Text>
                <Text style={styles.metaValue}>{note.lecturer || 'Dosen Pengampu UMM'}</Text>
              </View>
              <View style={styles.metaBox}>
                <Text style={styles.metaLabel}>Penulis</Text>
                <Text style={styles.metaValue}>{note.author}</Text>
              </View>
              <View style={styles.metaBox}>
                <Text style={styles.metaLabel}>Jumlah Halaman</Text>
                <Text style={styles.metaValue}>{note.pages} Halaman</Text>
              </View>
            </View>

            {/* Tombol Interaktif Upvote & Bookmark */}
            <View style={styles.interactiveRow}>
              <Pressable
                style={[styles.interactiveBtn, isUpvoted && styles.upvoteBtnActive]}
                onPress={() => onToggleUpvote(note.id)}
              >
                <Text style={[styles.interactiveText, isUpvoted && styles.upvoteTextActive]}>
                  ▲ Upvote ({note.upvotes ?? 0})
                </Text>
              </Pressable>

              <Pressable
                style={[styles.interactiveBtn, note.bookmarked && styles.bookmarkBtnActive]}
                onPress={() => onToggleBookmark(note.id)}
              >
                <Text style={[styles.interactiveText, note.bookmarked && styles.bookmarkTextActive]}>
                  {note.bookmarked ? '★ Tersimpan' : '☆ Bookmark'}
                </Text>
              </Pressable>
            </View>

            {/* Aksi Utama: Baca PDF atau Bayar via QRIS */}
            {canReadDirectly ? (
              <Pressable style={styles.readPdfBtn} onPress={() => onReadPdf(note)}>
                <Text style={styles.readPdfBtnText}>
                  {isOwnNote ? '📄 Catatan Anda — Baca PDF' : '📄 Baca PDF di Aplikasi'}
                </Text>
              </Pressable>
            ) : (
              <View style={styles.actionStack}>
                <Pressable style={styles.buyBtn} onPress={() => onDownloadOrBuy(note)}>
                  <Text style={styles.buyBtnText}>
                    💳 Bayar QRIS & Unduh (Rp{note.price.toLocaleString('id-ID')})
                  </Text>
                </Pressable>
                <Pressable style={styles.previewBtn} onPress={() => onReadPdf(note)}>
                  <Text style={styles.previewBtnText}>👁️ Pratinjau Halaman 1 (PDF)</Text>
                </Pressable>
              </View>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const NoteDetailModal = memo(NoteDetailModalComponent);
NoteDetailModal.displayName = 'NoteDetailModal';

export default NoteDetailModal;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
  },
  backBtn: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  backBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F2850',
  },
  topBarTitles: {
    flex: 1,
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F2850',
  },
  topBarSub: {
    fontSize: 11,
    color: '#64748B',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  codeBadge: {
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  codeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0369A1',
  },
  diffBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  diffBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 24,
  },
  description: {
    fontSize: 13.5,
    color: '#475569',
    lineHeight: 20,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaBox: {
    width: '48.5%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metaLabel: {
    fontSize: 10.5,
    color: '#64748B',
    fontWeight: '700',
  },
  metaValue: {
    fontSize: 12.5,
    color: '#0F172A',
    fontWeight: '800',
    marginTop: 2,
  },
  interactiveRow: {
    flexDirection: 'row',
    gap: 10,
  },
  interactiveBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  upvoteBtnActive: {
    backgroundColor: '#FFF7ED',
    borderColor: '#FB923C',
  },
  bookmarkBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#38BDF8',
  },
  interactiveText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  upvoteTextActive: {
    color: '#EA580C',
  },
  bookmarkTextActive: {
    color: '#0284C7',
  },
  actionStack: {
    gap: 8,
  },
  buyBtn: {
    backgroundColor: '#0F2850',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  buyBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  previewBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  previewBtnText: {
    color: '#0F2850',
    fontSize: 12.5,
    fontWeight: '700',
  },
  readPdfBtn: {
    backgroundColor: '#059669',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  readPdfBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
});
