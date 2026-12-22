/**
 * =========================================================================
 * HALAMAN DASHBOARD ADMIN SIMAK (VERIFIKASI MAHASISWA & MODERASI CATATAN)
 * =========================================================================
 * Diakses khusus oleh akun Admin melalui halaman Login (peran Admin).
 * Fitur:
 * 1. Verifikasi akun mahasiswa S1 Informatika UMM (Setujui / Tolak).
 * 2. Tinjau berkas/tugas yang diunggah mahasiswa (Buka File PDF / Gambar)
 *    lalu Setujui agar terbit di Beranda atau Tolak.
 * 3. Hapus catatan bermasalah/spam dari SIMAK.
 * =========================================================================
 */

import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BerandaNoteData } from '../components/BerandaNoteCard';
import InAppPdfReaderModal from '../components/InAppPdfReaderModal';
import {
  DEFAULT_USER,
  isUmmInformatikaNim,
  RegisteredAccountSummary,
  useAuth,
} from '../context/AuthContext';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import {
  appendNotificationItem,
  loadPersistedDashboardData,
  savePersistedNotes,
} from '../utils/appDataPersistence';

interface ModeratedNoteItem extends BerandaNoteData {
  verified?: boolean;
  downloads?: string | number;
  timeAgo?: string;
  difficulty?: string;
  difficultyLabel?: string;
  color?: string;
}

export default function AdminDashboardScreen() {
  const router = useRouter();
  const {
    isAdmin,
    registeredAccounts,
    approveAccount,
    rejectAccount,
    logout,
  } = useAuth();
  const { contentMaxWidth, horizontalPadding } = useResponsiveLayout();

  const [activeTab, setActiveTab] = useState<'accounts' | 'notes'>('notes');
  const [notes, setNotes] = useState<ModeratedNoteItem[]>([]);
  const [previewNote, setPreviewNote] = useState<ModeratedNoteItem | null>(null);

  // Proteksi rute: jika bukan admin, arahkan kembali ke halaman login
  useEffect(() => {
    if (!isAdmin) {
      router.replace('/login');
    }
  }, [isAdmin, router]);

  // Muat ulang daftar catatan tersimpan setiap kali halaman Admin dibuka/fokus
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadPersistedDashboardData<ModeratedNoteItem>()
        .then((persisted) => {
          if (!cancelled && persisted.notes) {
            setNotes(persisted.notes);
          }
        })
        .catch(() => {});

      return () => {
        cancelled = true;
      };
    }, [])
  );

  const pendingAccounts = useMemo(
    () => registeredAccounts.filter((acc) => acc.status === 'pending'),
    [registeredAccounts]
  );

  const approvedAccounts = useMemo(
    () => registeredAccounts.filter((acc) => acc.status === 'approved'),
    [registeredAccounts]
  );

  const rejectedAccounts = useMemo(
    () => registeredAccounts.filter((acc) => acc.status === 'rejected'),
    [registeredAccounts]
  );

  const pendingNotes = useMemo(
    () => notes.filter((n) => n.approvalStatus === 'pending'),
    [notes]
  );

  const approvedNotes = useMemo(
    () =>
      notes.filter(
        (n) => n.approvalStatus !== 'pending' && n.approvalStatus !== 'rejected'
      ),
    [notes]
  );

  const rejectedNotes = useMemo(
    () => notes.filter((n) => n.approvalStatus === 'rejected'),
    [notes]
  );

  const handleApproveAccount = (account: RegisteredAccountSummary) => {
    approveAccount(account.nim);
    Alert.alert(
      'Akun Disetujui',
      `${account.nama} (${account.nim}) kini dapat login ke SIMAK.`
    );
  };

  const handleRejectAccount = (account: RegisteredAccountSummary) => {
    const confirmAction = () => rejectAccount(account.nim);

    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      typeof window.confirm === 'function'
    ) {
      if (window.confirm(`Tolak / nonaktifkan akun ${account.nama} (${account.nim})?`)) {
        confirmAction();
      }
      return;
    }

    Alert.alert(
      'Tolak Akun',
      `Tolak / nonaktifkan akun ${account.nama} (${account.nim})?`,
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Tolak', style: 'destructive', onPress: confirmAction },
      ]
    );
  };

  const handleApproveNote = (note: ModeratedNoteItem) => {
    setNotes((prev) => {
      const updated = prev.map((item) =>
        item.id === note.id
          ? { ...item, approvalStatus: 'approved' as const, verified: true }
          : item
      );
      void savePersistedNotes(updated);
      return updated;
    });

    void appendNotificationItem({
      title: 'Unggahan Disetujui Admin ✅',
      message: `Catatan "${note.title}" (${note.courseCode}) telah disetujui Admin dan kini tampil di Beranda SIMAK.`,
      type: 'upload',
    });

    Alert.alert(
      'Catatan Disetujui',
      `"${note.title}" telah disetujui dan langsung tampil di Beranda mahasiswa.`
    );
  };

  const handleRejectNote = (note: ModeratedNoteItem) => {
    const performReject = () => {
      setNotes((prev) => {
        const updated = prev.map((item) =>
          item.id === note.id
            ? { ...item, approvalStatus: 'rejected' as const, verified: false }
            : item
        );
        void savePersistedNotes(updated);
        return updated;
      });

      void appendNotificationItem({
        title: 'Unggahan Ditolak Admin',
        message: `Catatan "${note.title}" belum memenuhi kriteria dan ditolak oleh Admin.`,
        type: 'system',
      });
    };

    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      typeof window.confirm === 'function'
    ) {
      if (window.confirm(`Tolak unggahan "${note.title}" oleh ${note.author}?`)) {
        performReject();
      }
      return;
    }

    Alert.alert(
      'Tolak Unggahan',
      `Tolak unggahan "${note.title}" oleh ${note.author}?`,
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Tolak', style: 'destructive', onPress: performReject },
      ]
    );
  };

  const handleDeleteNote = (note: ModeratedNoteItem) => {
    const performDelete = () => {
      setNotes((prev) => {
        const updated = prev.filter((item) => item.id !== note.id);
        void savePersistedNotes(updated);
        return updated;
      });
    };

    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      typeof window.confirm === 'function'
    ) {
      if (window.confirm(`Hapus catatan "${note.title}" dari SIMAK?`)) {
        performDelete();
      }
      return;
    }

    Alert.alert('Hapus Catatan', `Hapus catatan "${note.title}" dari SIMAK?`, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Hapus', style: 'destructive', onPress: performDelete },
    ]);
  };

  const handleLogout = () => {
    logout();
    router.replace('/login');
  };

  if (!isAdmin) {
    return null;
  }

  return (
    <View style={styles.outerContainer}>
      <View style={[styles.screenWrapper, { maxWidth: contentMaxWidth }]}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
          {/* Header Admin */}
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle}>SIMAK ADMIN</Text>
              <Text style={styles.headerSub}>Verifikasi Mahasiswa & Unggahan Materi</Text>
            </View>
            <Pressable style={styles.logoutBtn} onPress={handleLogout}>
              <Text style={styles.logoutBtnText}>Keluar</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingHorizontal: horizontalPadding }]}
            showsVerticalScrollIndicator={false}
          >
            {/* Ringkasan Statistik */}
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={[styles.statNumber, { color: '#D97706' }]}>
                  {pendingAccounts.length}
                </Text>
                <Text style={styles.statLabel}>Akun Pending</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={[styles.statNumber, { color: '#EA580C' }]}>
                  {pendingNotes.length}
                </Text>
                <Text style={styles.statLabel}>Unggahan Baru</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={[styles.statNumber, { color: '#059669' }]}>
                  {approvedNotes.length}
                </Text>
                <Text style={styles.statLabel}>Terbit</Text>
              </View>
            </View>

            {/* Tab Admin */}
            <View style={styles.tabRow}>
              <Pressable
                style={[styles.tabBtn, activeTab === 'notes' && styles.tabBtnActive]}
                onPress={() => setActiveTab('notes')}
              >
                <Text style={[styles.tabBtnText, activeTab === 'notes' && styles.tabBtnTextActive]}>
                  Moderasi Catatan ({pendingNotes.length})
                </Text>
              </Pressable>
              <Pressable
                style={[styles.tabBtn, activeTab === 'accounts' && styles.tabBtnActive]}
                onPress={() => setActiveTab('accounts')}
              >
                <Text
                  style={[styles.tabBtnText, activeTab === 'accounts' && styles.tabBtnTextActive]}
                >
                  Verifikasi Akun ({pendingAccounts.length})
                </Text>
              </Pressable>
            </View>

            {activeTab === 'accounts' ? (
              <>
                {/* Antrean Verifikasi Akun */}
                <Text style={styles.sectionTitle}>
                  Menunggu Verifikasi ({pendingAccounts.length})
                </Text>
                {pendingAccounts.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>Tidak ada pendaftar menunggu verifikasi.</Text>
                  </View>
                ) : (
                  pendingAccounts.map((acc) => {
                    const validIf = isUmmInformatikaNim(acc.nim);
                    const validWebmail = acc.email.endsWith('@webmail.umm.ac.id');
                    return (
                      <View key={acc.nim} style={styles.card}>
                        <View style={styles.cardTopRow}>
                          <Text style={styles.cardTitle}>{acc.nama}</Text>
                          <View style={styles.pendingPill}>
                            <Text style={styles.pendingPillText}>Pending</Text>
                          </View>
                        </View>
                        <Text style={styles.cardMeta}>NIM: {acc.nim}</Text>
                        <Text style={styles.cardMeta}>{acc.email}</Text>
                        <View style={styles.checkRow}>
                          <Text
                            style={[
                              styles.checkBadge,
                              validIf ? styles.checkBadgeOk : styles.checkBadgeFail,
                            ]}
                          >
                            {validIf ? '✓ NIM Informatika UMM' : '✕ Bukan NIM Informatika'}
                          </Text>
                          <Text
                            style={[
                              styles.checkBadge,
                              validWebmail ? styles.checkBadgeOk : styles.checkBadgeFail,
                            ]}
                          >
                            {validWebmail ? '✓ Webmail UMM' : '✕ Non-Webmail'}
                          </Text>
                        </View>

                        <View style={styles.actionRow}>
                          <Pressable
                            style={styles.rejectBtn}
                            onPress={() => handleRejectAccount(acc)}
                          >
                            <Text style={styles.rejectBtnText}>Tolak</Text>
                          </Pressable>
                          <Pressable
                            style={styles.approveBtn}
                            onPress={() => handleApproveAccount(acc)}
                          >
                            <Text style={styles.approveBtnText}>Setujui</Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })
                )}

                {/* Mahasiswa Aktif */}
                <Text style={[styles.sectionTitle, { marginTop: 14 }]}>
                  Mahasiswa Terverifikasi ({approvedAccounts.length})
                </Text>
                {approvedAccounts.map((acc) => (
                  <View key={acc.nim} style={styles.card}>
                    <View style={styles.cardTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{acc.nama}</Text>
                        <Text style={styles.cardMeta}>
                          {acc.nim} • {acc.jurusan}
                        </Text>
                        <Text style={styles.cardMeta}>{acc.email}</Text>
                      </View>
                      <View style={styles.approvedCol}>
                        <View style={styles.approvedPill}>
                          <Text style={styles.approvedPillText}>Aktif</Text>
                        </View>
                        {acc.nim !== DEFAULT_USER.nim && (
                          <Pressable
                            style={styles.miniRejectBtn}
                            onPress={() => handleRejectAccount(acc)}
                          >
                            <Text style={styles.miniRejectText}>Nonaktifkan</Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  </View>
                ))}

                {/* Ditolak */}
                {rejectedAccounts.length > 0 && (
                  <>
                    <Text style={[styles.sectionTitle, { marginTop: 14 }]}>
                      Ditolak / Nonaktif ({rejectedAccounts.length})
                    </Text>
                    {rejectedAccounts.map((acc) => (
                      <View key={acc.nim} style={styles.card}>
                        <View style={styles.cardTopRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.cardTitle}>{acc.nama}</Text>
                            <Text style={styles.cardMeta}>{acc.nim}</Text>
                          </View>
                          <Pressable
                            style={styles.restoreBtn}
                            onPress={() => handleApproveAccount(acc)}
                          >
                            <Text style={styles.restoreBtnText}>Setujui</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </>
                )}
              </>
            ) : (
              <>
                {/* 1. Unggahan Menunggu Persetujuan Admin */}
                <Text style={styles.sectionTitle}>
                  Unggahan Menunggu Persetujuan ({pendingNotes.length})
                </Text>
                {pendingNotes.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>
                      Belum ada unggahan baru dari mahasiswa yang menunggu persetujuan.
                    </Text>
                  </View>
                ) : (
                  pendingNotes.map((note) => (
                    <View key={note.id} style={[styles.card, styles.pendingNoteCard]}>
                      <View style={styles.cardTopRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.noteCode}>
                            {note.courseCode} • {note.course} ({note.semester})
                          </Text>
                          <Text style={styles.cardTitle}>{note.title}</Text>
                        </View>
                        <View style={styles.pendingPill}>
                          <Text style={styles.pendingPillText}>Pending</Text>
                        </View>
                      </View>

                      <Text style={styles.noteDesc} numberOfLines={3}>
                        {note.description}
                      </Text>

                      <Text style={styles.cardMeta}>
                        Pengunggah: {note.author}
                        {note.authorNim ? ` (${note.authorNim})` : ''} • Rp
                        {note.price.toLocaleString('id-ID')}
                      </Text>
                      <Text style={styles.fileBadgeText}>
                        📄 {note.fileName || `${note.courseCode}_catatan.pdf`}
                      </Text>

                      {/* Tombol Buka File untuk Diperiksa Admin */}
                      <Pressable
                        style={styles.openFileBtn}
                        onPress={() => setPreviewNote(note)}
                      >
                        <Text style={styles.openFileBtnText}>
                          👁️ Buka & Periksa File Unggahan
                        </Text>
                      </Pressable>

                      {/* Tombol Setujui / Tolak */}
                      <View style={styles.actionRow}>
                        <Pressable
                          style={styles.rejectBtn}
                          onPress={() => handleRejectNote(note)}
                        >
                          <Text style={styles.rejectBtnText}>Tolak</Text>
                        </Pressable>
                        <Pressable
                          style={styles.approveBtn}
                          onPress={() => handleApproveNote(note)}
                        >
                          <Text style={styles.approveBtnText}>Setujui & Terbitkan</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))
                )}

                {/* 2. Catatan Sudah Terbit */}
                <Text style={[styles.sectionTitle, { marginTop: 14 }]}>
                  Catatan Terbit ({approvedNotes.length})
                </Text>
                {approvedNotes.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>Belum ada catatan terbit.</Text>
                  </View>
                ) : (
                  approvedNotes.map((note) => (
                    <View key={note.id} style={styles.card}>
                      <View style={styles.cardTopRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.noteCode}>
                            {note.courseCode} • {note.semester}
                          </Text>
                          <Text style={styles.cardTitle} numberOfLines={2}>
                            {note.title}
                          </Text>
                          <Text style={styles.cardMeta}>
                            Oleh {note.author} • Rp{note.price.toLocaleString('id-ID')}
                          </Text>
                        </View>
                        <View style={styles.approvedCol}>
                          <Pressable
                            style={styles.miniOpenBtn}
                            onPress={() => setPreviewNote(note)}
                          >
                            <Text style={styles.miniOpenText}>Buka</Text>
                          </Pressable>
                          <Pressable
                            style={styles.miniRejectBtn}
                            onPress={() => handleDeleteNote(note)}
                          >
                            <Text style={styles.miniRejectText}>Hapus</Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  ))
                )}

                {/* 3. Catatan Ditolak */}
                {rejectedNotes.length > 0 && (
                  <>
                    <Text style={[styles.sectionTitle, { marginTop: 14 }]}>
                      Catatan Ditolak ({rejectedNotes.length})
                    </Text>
                    {rejectedNotes.map((note) => (
                      <View key={note.id} style={styles.card}>
                        <View style={styles.cardTopRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.noteCode}>{note.courseCode}</Text>
                            <Text style={styles.cardTitle} numberOfLines={2}>
                              {note.title}
                            </Text>
                            <Text style={styles.cardMeta}>Oleh {note.author}</Text>
                          </View>
                          <View style={styles.approvedCol}>
                            <Pressable
                              style={styles.miniOpenBtn}
                              onPress={() => setPreviewNote(note)}
                            >
                              <Text style={styles.miniOpenText}>Buka</Text>
                            </Pressable>
                            <Pressable
                              style={styles.restoreBtn}
                              onPress={() => handleApproveNote(note)}
                            >
                              <Text style={styles.restoreBtnText}>Setujui</Text>
                            </Pressable>
                            <Pressable
                              style={styles.miniRejectBtn}
                              onPress={() => handleDeleteNote(note)}
                            >
                              <Text style={styles.miniRejectText}>Hapus</Text>
                            </Pressable>
                          </View>
                        </View>
                      </View>
                    ))}
                  </>
                )}
              </>
            )}
          </ScrollView>

          {/* Modal Tinjauan File Unggahan (PDF / Gambar / Ringkasan) */}
          <InAppPdfReaderModal
            note={previewNote}
            allowFullAccess
            onClose={() => setPreviewNote(null)}
          />
        </SafeAreaView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  screenWrapper: {
    flex: 1,
    width: '100%',
    backgroundColor: '#F8FAFC',
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#0F2850',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  headerSub: {
    fontSize: 11.5,
    color: '#93C5FD',
    marginTop: 2,
  },
  logoutBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  logoutBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  scrollContent: {
    paddingVertical: 16,
    paddingBottom: 32,
    gap: 10,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 2,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
    gap: 4,
    marginTop: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  tabBtnTextActive: {
    color: '#0F2850',
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F2850',
    marginTop: 6,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  pendingNoteCard: {
    borderColor: '#FCD34D',
    backgroundColor: '#FFFDF5',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  noteDesc: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18,
  },
  cardMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  fileBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369A1',
  },
  noteCode: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0284C7',
    marginBottom: 2,
  },
  pendingPill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  pendingPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#B45309',
  },
  approvedCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  approvedPill: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  approvedPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
  },
  checkRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  checkBadge: {
    fontSize: 10.5,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  checkBadgeOk: {
    backgroundColor: '#ECFDF5',
    color: '#047857',
  },
  checkBadgeFail: {
    backgroundColor: '#FEF2F2',
    color: '#DC2626',
  },
  openFileBtn: {
    marginTop: 4,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#E0F2FE',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    alignItems: 'center',
  },
  openFileBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0369A1',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  rejectBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
  },
  rejectBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#DC2626',
  },
  approveBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#059669',
    alignItems: 'center',
  },
  approveBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  miniOpenBtn: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  miniOpenText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0369A1',
  },
  miniRejectBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  miniRejectText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  restoreBtn: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  restoreBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
  },
});
