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

import { Image as ExpoImage } from 'expo-image';
import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  getOptimizedImageUrl,
  OPTIMIZED_IMAGE_CACHE_POLICY,
} from '../utils/imageOptimizer';

export interface BerandaNoteData {
  id: string;
  title: string;
  description: string;
  course: string;
  courseCode: string;
  semester: string;
  pages: number;
  author: string;
  price: number;
  purchased?: boolean;
  fileUri?: string;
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
  isDark?: boolean;
  onPreview: (note: any) => void;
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
  isDark = false,
  onPreview,
  onDownload,
}: BerandaNoteCardProps) {
  // Memoize resolusi URL thumbnail agar tidak dihitung ulang setiap render
  const thumbUri = useMemo(() => {
    const rawImageSource = note.fileType?.startsWith('image/')
      ? note.fileUri || note.imageUrl
      : !note.fileUri
        ? note.imageUrl
        : undefined;
    return getOptimizedImageUrl(rawImageSource, 'thumbnail');
  }, [note.fileType, note.fileUri, note.imageUrl]);

  const formattedPrice = useMemo(() => formatRupiah(note.price), [note.price]);

  const handlePreviewPress = useCallback(() => {
    onPreview(note);
  }, [onPreview, note]);

  const handleDownloadPress = useCallback(() => {
    onDownload(note);
  }, [onDownload, note]);

  return (
    <View style={[styles.noteItemCard, isDark && styles.noteItemCardDark]}>
      {thumbUri && (
        <Pressable
          style={styles.noteThumbContainer}
          onPress={handlePreviewPress}
          accessibilityRole="button"
          accessibilityLabel={`Lihat pratinjau ${note.title}`}
        >
          <ExpoImage
            source={{ uri: thumbUri }}
            style={styles.noteThumbImage}
            contentFit="cover"
            cachePolicy={OPTIMIZED_IMAGE_CACHE_POLICY}
            transition={200}
            recyclingKey={note.id}
          />
        </Pressable>
      )}

      <View style={styles.noteCardTopRow}>
        <View style={styles.badgesGroup}>
          <View style={styles.codeBadge}>
            <Text style={styles.codeBadgeText}>{note.courseCode}</Text>
          </View>
          <View style={[styles.difficultyBadge, { backgroundColor: diffConfig.badgeBg }]}>
            <Text style={[styles.difficultyBadgeText, { color: diffConfig.color }]}>
              {diffConfig.label} • {formattedPrice}
            </Text>
          </View>
        </View>
        <Text style={styles.timeAgoText}>{note.semester}</Text>
      </View>

      <Text style={[styles.noteItemTitle, isDark && styles.textLight]}>{note.title}</Text>
      <Text style={[styles.noteItemDesc, isDark && styles.textMutedDark]} numberOfLines={2}>
        {note.description}
      </Text>

      <View style={styles.noteCardBottomRow}>
        <Text style={[styles.noteAuthorLabel, isDark && styles.textMutedDark]}>
          Oleh: {note.author} ({note.pages} Halaman)
        </Text>

        <Pressable
          style={[
            styles.paidDownloadBtn,
            note.purchased ? styles.paidDownloadBtnPurchased : styles.paidDownloadBtnActive,
          ]}
          onPress={handleDownloadPress}
        >
          {note.purchased ? (
            <>
              <VerifiedCheckIcon size={13} color="#059669" />
              <Text style={styles.paidDownloadPurchasedText}>Unduh (Milik Anda)</Text>
            </>
          ) : (
            <>
              <LockIcon size={13} color="#FFFFFF" />
              <Text style={styles.paidDownloadText}>Beli & Unduh ({formattedPrice})</Text>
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
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  noteItemCardDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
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
  noteAuthorLabel: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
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
  textLight: {
    color: '#F8FAFC',
  },
  textMutedDark: {
    color: '#94A3B8',
  },
});
