/**
 * =========================================================================
 * MODAL RIWAYAT UNDUHAN (PROFIL -> RIWAYAT UNDUHAN -> BACA PDF)
 * =========================================================================
 */

import React, { memo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BerandaNoteData } from './BerandaNoteCard';

interface DownloadHistoryModalProps {
  visible: boolean;
  downloadedNotes: BerandaNoteData[];
  onClose: () => void;
  onReadPdf: (note: any) => void;
}

function DownloadHistoryModalComponent({
  visible,
  downloadedNotes,
  onClose,
  onReadPdf,
}: DownloadHistoryModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable style={styles.backBtn} onPress={onClose}>
            <Text style={styles.backBtnText}>← Kembali</Text>
          </Pressable>
          <View style={styles.titleCol}>
            <Text style={styles.title}>Riwayat Unduhan</Text>
            <Text style={styles.subTitle}>{downloadedNotes.length} dokumen tersimpan</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {downloadedNotes.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Belum Ada Riwayat Unduhan</Text>
              <Text style={styles.emptyDesc}>
                Catatan yang kamu beli dan unduh dari Beranda akan otomatis tercatat di sini untuk dibaca kapan saja.
              </Text>
            </View>
          ) : (
            downloadedNotes.map((note) => (
              <View key={note.id} style={styles.itemCard}>
                <View style={styles.itemHeader}>
                  <View style={styles.codeBadge}>
                    <Text style={styles.codeBadgeText}>{note.courseCode}</Text>
                  </View>
                  <Text style={styles.pagesText}>{note.pages} Halaman</Text>
                </View>

                <Text style={styles.itemTitle}>{note.title}</Text>
                <Text style={styles.itemMeta}>
                  {note.course} • {note.lecturer || note.author}
                </Text>

                <Pressable style={styles.readBtn} onPress={() => onReadPdf(note)}>
                  <Text style={styles.readBtnText}>📄 Baca PDF di Aplikasi</Text>
                </Pressable>
              </View>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const DownloadHistoryModal = memo(DownloadHistoryModalComponent);
DownloadHistoryModal.displayName = 'DownloadHistoryModal';

export default DownloadHistoryModal;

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
  titleCol: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F2850',
  },
  subTitle: {
    fontSize: 11,
    color: '#64748B',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F2850',
    marginBottom: 6,
  },
  emptyDesc: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  pagesText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 20,
  },
  itemMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  readBtn: {
    marginTop: 4,
    backgroundColor: '#059669',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  readBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
