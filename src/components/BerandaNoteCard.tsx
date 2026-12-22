/**
 * =========================================================================
 * [WEEK 13 - TASK 02] : MEMOIZED BERANDA NOTE CARD (REACT.MEMO)
 * =========================================================================
 * Pemisahan komponen (Component Separation) + React.memo untuk kartu materi
 * pada FlatList Beranda SIMAK.
 *
 * Manfaat optimasi rendering:
 * - Item yang props-nya (note, badgeConfig, handler stabil) tidak berubah
 *   tidak akan di-render ulang saat user mengetik pencarian, membuka modal,
 *   top-up saldo, atau memuat halaman pagination berikutnya.
 * =========================================================================
 */

import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type NoteApprovalStatus = 'approved' | 'pending' | 'rejected';

export interface BerandaNoteData {
  id: string;
  title: string;
  description: string;
  course: string;
  courseCode: string;
  semester: string;
  lecturer?: string;
  pages: number;
  author: string;
  authorNim?: string;
  upvotes?: number;
  price: number;
  purchased?: boolean;
  bookmarked?: boolean;
  approvalStatus?: NoteApprovalStatus;
  isUserUploaded?: boolean;
  createdAt?: number;
  fileUri?: string;
  fileName?: string;
  fileType?: string;
  imageUrl?: string;
}

export interface DifficultyBadgeConfig {
  label: string;
  color: string;
  badgeBg: string;
}

interface BerandaNoteCardProps {
  note: BerandaNoteData;
  diffConfig: DifficultyBadgeConfig;
  isUpvoted: boolean;
  isOwnNote?: boolean;
  onOpenDetail: (note: any) => void;
  onToggleUpvote: (noteId: string) => void;
  onToggleBookmark: (noteId: string) => void;
  onDownload: (note: any) => void;
}

function VerifiedCheckIcon({ size = 13, color = '#059669' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth="2" fill="none" />
      <Path
        d="M8 12L11 15L16 9"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function LockIcon({ size = 13, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="11" width="18" height="11" rx="2" stroke={color} strokeWidth="2" fill="none" />
      <Path d="M7 11V7A5 5 0 0 1 17 7V11" stroke={color} strokeWidth="2" />
    </Svg>
  );
}

function formatRupiah(amount: number): string {
  return 'Rp' + amount.toLocaleString('id-ID');
}

function BerandaNoteCardComponent({
  note,
  diffConfig,
  isUpvoted,
  isOwnNote = false,
  onOpenDetail,
  onToggleUpvote,
  onToggleBookmark,
  onDownload,
}: BerandaNoteCardProps) {
  const formattedPrice = useMemo(() => formatRupiah(note.price), [note.price]);
  const isUnlocked = Boolean(note.purchased || isOwnNote);

  const handleOpenDetailPress = useCallback(() => {
    onOpenDetail(note);
  }, [onOpenDetail, note]);

  const handleUpvotePress = useCallback(() => {
    onToggleUpvote(note.id);
  }, [onToggleUpvote, note.id]);

  const handleBookmarkPress = useCallback(() => {
    onToggleBookmark(note.id);
  }, [onToggleBookmark, note.id]);

  const handleDownloadPress = useCallback(() => {
    onDownload(note);
  }, [onDownload, note]);

  return (
    <View style={styles.noteItemCard}>
      <Pressable onPress={handleOpenDetailPress}>
        <View style={styles.noteCardTopRow}>
          <View style={styles.badgesGroup}>
            <View style={styles.codeBadge}>
              <Text style={styles.codeBadgeText}>{note.courseCode}</Text>
            </View>
            {note.isUserUploaded && (
              <View style={styles.newUploadBadge}>
                <Text style={styles.newUploadBadgeText}>Baru</Text>
              </View>
            )}
            <View style={[styles.difficultyBadge, { backgroundColor: diffConfig.badgeBg }]}>
              <Text style={[styles.difficultyBadgeText, { color: diffConfig.color }]}>
                {diffConfig.label} • {formattedPrice}
              </Text>
            </View>
          </View>
          <Text style={styles.timeAgoText}>{note.semester}</Text>
        </View>

        <Text style={styles.noteItemTitle}>{note.title}</Text>
        <Text style={styles.noteItemDesc} numberOfLines={2}>
          {note.description}
        </Text>
        <Text style={styles.noteAuthorLabel}>
          Oleh: {note.author} • {note.lecturer || note.course} ({note.pages} Hal.)
        </Text>
      </Pressable>

      <View style={styles.noteCardBottomRow}>
        <View style={styles.quickActionsGroup}>
          <Pressable
            style={[styles.upvotePillBtn, isUpvoted && styles.upvotePillBtnActive]}
            onPress={handleUpvotePress}
            accessibilityRole="button"
            accessibilityLabel="Upvote catatan"
          >
            <Text style={[styles.upvotePillText, isUpvoted && styles.upvotePillTextActive]}>
              ▲ {note.upvotes ?? 0}
            </Text>
          </Pressable>

          <Pressable
            style={[styles.bookmarkPillBtn, note.bookmarked && styles.bookmarkPillBtnActive]}
            onPress={handleBookmarkPress}
            accessibilityRole="button"
            accessibilityLabel="Simpan bookmark"
          >
            <Text style={[styles.bookmarkPillText, note.bookmarked && styles.bookmarkPillTextActive]}>
              {note.bookmarked ? '★' : '☆'}
            </Text>
          </Pressable>
        </View>

        <Pressable
          style={[
            styles.paidDownloadBtn,
            isUnlocked ? styles.paidDownloadBtnPurchased : styles.paidDownloadBtnActive,
          ]}
          onPress={handleDownloadPress}
        >
          {isUnlocked ? (
            <>
              <VerifiedCheckIcon size={13} color="#059669" />
              <Text style={styles.paidDownloadPurchasedText}>
                {isOwnNote ? 'Milik Anda • Baca' : 'Baca PDF'}
              </Text>
            </>
          ) : (
            <>
              <LockIcon size={13} color="#FFFFFF" />
              <Text style={styles.paidDownloadText}>Bayar QRIS ({formattedPrice})</Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const BerandaNoteCard = memo(BerandaNoteCardComponent);
BerandaNoteCard.displayName = 'BerandaNoteCard';

export default BerandaNoteCard;

const styles = StyleSheet.create({
  noteItemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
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
  newUploadBadge: {
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  newUploadBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#EA580C',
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
    marginTop: 10,
  },
  noteAuthorLabel: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  quickActionsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  upvotePillBtn: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
  },
  upvotePillBtnActive: {
    backgroundColor: '#FFF7ED',
    borderColor: '#FB923C',
  },
  upvotePillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
  },
  upvotePillTextActive: {
    color: '#EA580C',
  },
  bookmarkPillBtn: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
  },
  bookmarkPillBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#38BDF8',
  },
  bookmarkPillText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#64748B',
  },
  bookmarkPillTextActive: {
    color: '#0284C7',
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
});
