/**
 * =========================================================================
 * [WEEK 13 - TASK 02] : MEMOIZED BERANDA HEADER (COMPONENT SEPARATION + REACT.MEMO)
 * =========================================================================
 * Memisahkan bagian header FlatList Beranda (Wallet SIMAK Pay, SearchBox,
 * Filter Kesulitan, dan Ringkasan Pagination) dan membungkusnya dengan
 * React.memo agar:
 * - Perubahan state modal/profil/daftar catatan lain tidak me-render ulang
 *   header ketika props header tetap sama.
 * - TextInput pencarian tetap stabil dan tidak kehilangan fokus saat mengetik.
 * =========================================================================
 */

import React, { memo, useCallback, useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

export type BerandaDifficultyFilter =
  | 'semua'
  | 'dasar'
  | 'menengah'
  | 'sulit'
  | 'eksklusif';

const DIFFICULTY_CHIPS: { value: BerandaDifficultyFilter; label: string }[] = [
  { value: 'semua', label: 'Semua Materi' },
  { value: 'dasar', label: 'Dasar (Rp10.000 - Termurah)' },
  { value: 'menengah', label: 'Menengah (Rp15.000)' },
  { value: 'sulit', label: 'Sulit (Rp25.000)' },
  { value: 'eksklusif', label: 'Eksklusif (Rp35.000)' },
];

interface BerandaListHeaderProps {
  userBalance: number;
  searchQuery: string;
  difficultyFilter: BerandaDifficultyFilter;
  visibleCount: number;
  totalCount: number;
  isDarkTheme: boolean;
  onTopUpPress: () => void;
  onSearchChange: (text: string) => void;
  onSelectDifficulty: (filter: BerandaDifficultyFilter) => void;
}

function formatRupiah(amount: number): string {
  return 'Rp' + amount.toLocaleString('id-ID');
}

function BerandaListHeaderComponent({
  userBalance,
  searchQuery,
  difficultyFilter,
  visibleCount,
  totalCount,
  isDarkTheme,
  onTopUpPress,
  onSearchChange,
  onSelectDifficulty,
}: BerandaListHeaderProps) {
  const formattedBalance = useMemo(() => formatRupiah(userBalance), [userBalance]);

  const handleChipPress = useCallback(
    (filter: BerandaDifficultyFilter) => {
      onSelectDifficulty(filter);
    },
    [onSelectDifficulty]
  );

  return (
    <View style={styles.berandaListHeader}>
      {/* Wallet / Saldo Card Mahasiswa SIMAK */}
      <View style={styles.walletCard}>
        <View style={styles.walletLeftCol}>
          <Text style={styles.walletLabel}>Saldo SIMAK Pay Mahasiswa</Text>
          <Text style={styles.walletBalance}>{formattedBalance}</Text>
          <Text style={styles.walletSub}>
            Digunakan untuk membeli & mengunduh materi kuliah
          </Text>
        </View>
        <Pressable style={styles.topUpBtn} onPress={onTopUpPress}>
          <Text style={styles.topUpBtnText}>+ Isi Saldo</Text>
        </Pressable>
      </View>

      {/* Kotak Pencarian */}
      <View style={styles.searchBox}>
        <TextInput
          style={styles.searchInput}
          placeholder="Cari materi kuliah, rangkuman, kode MK..."
          placeholderTextColor="#94A3B8"
          value={searchQuery}
          onChangeText={onSearchChange}
        />
      </View>

      {/* Filter Tingkat Kesulitan Berbayar (Disimpan ke AsyncStorage — Task 02) */}
      <Text style={[styles.filterSectionTitle, isDarkTheme && styles.darkTextSecondary]}>
        Filter Biaya & Tingkat Kesulitan (Tersimpan Otomatis):
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterScroll}
      >
        {DIFFICULTY_CHIPS.map((chip) => {
          const isActive = difficultyFilter === chip.value;
          return (
            <Pressable
              key={chip.value}
              style={[styles.filterChip, isActive && styles.filterChipActive]}
              onPress={() => handleChipPress(chip.value)}
            >
              <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                {chip.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* [WEEK 13 - SLIDE 9] Indikator Pagination & Efficient List Rendering */}
      <View style={styles.paginationSummaryRow}>
        <Text style={[styles.paginationSummaryText, isDarkTheme && styles.darkTextSecondary]}>
          Menampilkan {visibleCount} dari {totalCount} materi
        </Text>
        <View style={styles.paginationBadge}>
          <Text style={styles.paginationBadgeText}>FlatList • Memoized</Text>
        </View>
      </View>
    </View>
  );
}

const BerandaListHeader = memo(BerandaListHeaderComponent);
BerandaListHeader.displayName = 'BerandaListHeader';

export default BerandaListHeader;

const styles = StyleSheet.create({
  berandaListHeader: {
    marginBottom: 8,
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
  darkTextSecondary: {
    color: '#94A3B8',
  },
});
