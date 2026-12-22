/**
 * =========================================================================
 * MODAL PEMBAYARAN QRIS SIMAK (STANDAR QRIS KAMPUS UMM)
 * =========================================================================
 * Menampilkan rincian harga materi, kode QRIS vektor tajam (SVG),
 * identitas merchant (SIMAK — Kampus UMM), NMID, nomor invoice unik,
 * hitung mundur batas waktu bayar 05:00, serta verifikasi pembayaran.
 * =========================================================================
 */

import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { BerandaNoteData, DifficultyBadgeConfig } from './BerandaNoteCard';

const QRIS_DURATION_SECONDS = 300; // 5 menit
const QR_GRID_SIZE = 21;
const QR_MERCHANT_NMID = 'ID102410370110233';

interface PaymentQrisModalProps {
  note: BerandaNoteData | null;
  diffConfig?: DifficultyBadgeConfig;
  onClose: () => void;
  onPaymentSuccess: (note: BerandaNoteData, invoiceId: string) => void;
}

function formatRupiah(amount: number): string {
  return 'Rp' + amount.toLocaleString('id-ID');
}

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function generateInvoiceId(noteId: string): string {
  const suffix = String(Date.now()).slice(-6);
  const cleanId = noteId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-4);
  return `QRIS-UMM-${cleanId}-${suffix}`;
}

/**
 * Menghasilkan matriks pola QR 21x21 deterministik dengan 3 finder pattern
 * standar QR di sudut kiri atas, kanan atas, dan kiri bawah.
 */
function buildQrMatrix(seed: string): boolean[][] {
  const matrix: boolean[][] = Array.from({ length: QR_GRID_SIZE }, () =>
    Array(QR_GRID_SIZE).fill(false)
  );

  const isFinderZone = (r: number, c: number) =>
    (r < 8 && c < 8) ||
    (r < 8 && c >= QR_GRID_SIZE - 8) ||
    (r >= QR_GRID_SIZE - 8 && c < 8);

  const placeFinder = (top: number, left: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        matrix[top + r][left + c] = isBorder || isCenter;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, QR_GRID_SIZE - 7);
  placeFinder(QR_GRID_SIZE - 7, 0);

  // Timing patterns
  for (let i = 8; i < QR_GRID_SIZE - 8; i++) {
    matrix[6][i] = i % 2 === 0;
    matrix[i][6] = i % 2 === 0;
  }

  // Deterministic pseudo-random data modules from seed
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < QR_GRID_SIZE; r++) {
    for (let c = 0; c < QR_GRID_SIZE; c++) {
      if (isFinderZone(r, c) || r === 6 || c === 6) continue;
      // Kosongkan kotak tengah 5x5 untuk lencana QRIS
      if (r >= 8 && r <= 12 && c >= 8 && c <= 12) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      matrix[r][c] = (hash >>> 0) % 10 < 5;
    }
  }

  return matrix;
}

function QrisSvgGraphic({ seed, size = 196 }: { seed: string; size?: number }) {
  const matrix = useMemo(() => buildQrMatrix(seed), [seed]);
  const cell = size / QR_GRID_SIZE;

  return (
    <View style={styles.qrFrame}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Rect x={0} y={0} width={size} height={size} fill="#FFFFFF" />
        {matrix.map((row, r) =>
          row.map((filled, c) =>
            filled ? (
              <Rect
                key={`${r}-${c}`}
                x={c * cell}
                y={r * cell}
                width={cell + 0.25}
                height={cell + 0.25}
                fill="#0F172A"
              />
            ) : null
          )
        )}
      </Svg>
      <View style={styles.qrCenterBadge} pointerEvents="none">
        <Text style={styles.qrCenterBadgeText}>QRIS</Text>
      </View>
    </View>
  );
}

function PaymentQrisInner({
  note,
  diffConfig,
  onClose,
  onPaymentSuccess,
}: {
  note: BerandaNoteData;
  diffConfig?: DifficultyBadgeConfig;
  onClose: () => void;
  onPaymentSuccess: (note: BerandaNoteData, invoiceId: string) => void;
}) {
  const [invoiceId, setInvoiceId] = useState<string>(() => generateInvoiceId(note.id));
  const [secondsLeft, setSecondsLeft] = useState<number>(QRIS_DURATION_SECONDS);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);

  const verifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => {
      clearInterval(intervalId);
      if (verifyTimerRef.current) {
        clearTimeout(verifyTimerRef.current);
        verifyTimerRef.current = null;
      }
    };
  }, [invoiceId]);

  const isExpired = secondsLeft === 0;
  const qrPayload = `00020101021226580014ID.CO.QRIS.WWW0215${QR_MERCHANT_NMID}5405${note.price}5802ID5915SIMAK KAMPUS UMM6216${invoiceId}`;

  const handleRegenerateQris = () => {
    setInvoiceId(generateInvoiceId(note.id));
    setSecondsLeft(QRIS_DURATION_SECONDS);
  };

  const handleConfirmPaid = () => {
    if (isVerifying || isExpired) return;
    setIsVerifying(true);
    if (verifyTimerRef.current) {
      clearTimeout(verifyTimerRef.current);
    }
    const currentNote = note;
    const currentInvoice = invoiceId;
    verifyTimerRef.current = setTimeout(() => {
      verifyTimerRef.current = null;
      setIsVerifying(false);
      onPaymentSuccess(currentNote, currentInvoice);
    }, 900);
  };

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!isVerifying) onClose();
      }}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Header QRIS */}
            <View style={styles.headerRow}>
              <View style={styles.qrisTag}>
                <Text style={styles.qrisTagText}>QRIS</Text>
              </View>
              <View style={styles.headerTitleCol}>
                <Text style={styles.headerTitle}>Pembayaran QRIS</Text>
                <Text style={styles.headerSub}>SIMAK — Kampus UMM</Text>
              </View>
              <View style={[styles.timerPill, isExpired && styles.timerPillExpired]}>
                <Text style={[styles.timerPillText, isExpired && styles.timerPillTextExpired]}>
                  {isExpired ? 'Kedaluwarsa' : formatCountdown(secondsLeft)}
                </Text>
              </View>
            </View>

            {/* Ringkasan Catatan */}
            <View style={styles.noteBox}>
              <View style={styles.badgeRow}>
                <View style={styles.codeBadge}>
                  <Text style={styles.codeBadgeText}>{note.courseCode}</Text>
                </View>
                {diffConfig && (
                  <View style={[styles.diffBadge, { backgroundColor: diffConfig.badgeBg }]}>
                    <Text style={[styles.diffBadgeText, { color: diffConfig.color }]}>
                      {diffConfig.label}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.noteTitle} numberOfLines={2}>
                {note.title}
              </Text>
              <Text style={styles.noteSub}>
                {note.course} • {note.pages} Halaman
              </Text>
            </View>

            {/* Area Kode QRIS */}
            <View style={styles.qrSection}>
              <Text style={styles.merchantName}>SIMAK KAMPUS UMM</Text>
              <Text style={styles.merchantNmid}>NMID: {QR_MERCHANT_NMID}</Text>

              {isExpired ? (
                <View style={styles.expiredBox}>
                  <Text style={styles.expiredTitle}>Kode QRIS Kedaluwarsa</Text>
                  <Text style={styles.expiredDesc}>
                    Buat ulang kode QRIS baru untuk melanjutkan pembayaran.
                  </Text>
                  <Pressable style={styles.regenerateBtn} onPress={handleRegenerateQris}>
                    <Text style={styles.regenerateBtnText}>Buat Ulang QRIS</Text>
                  </Pressable>
                </View>
              ) : (
                <QrisSvgGraphic seed={qrPayload} size={188} />
              )}

              <Text style={styles.totalNominal}>{formatRupiah(note.price)}</Text>
              <Text style={styles.invoiceText}>Invoice: {invoiceId}</Text>
              <Text style={styles.supportedApps}>
                Scan dengan GoPay • DANA • OVO • ShopeePay • BCA • BRI • BNI • Mandiri
              </Text>
            </View>

            {/* Rincian Singkat */}
            <View style={styles.priceBox}>
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>Biaya Unduh Materi</Text>
                <Text style={styles.priceVal}>{formatRupiah(note.price)}</Text>
              </View>
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>Biaya Admin QRIS</Text>
                <Text style={[styles.priceVal, { color: '#059669' }]}>Rp0 (Gratis)</Text>
              </View>
            </View>

            {/* Tombol Aksi */}
            <View style={styles.actionsRow}>
              <Pressable
                style={styles.cancelBtn}
                onPress={onClose}
                disabled={isVerifying}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.confirmBtn,
                  (isVerifying || isExpired) && styles.confirmBtnDisabled,
                ]}
                onPress={handleConfirmPaid}
                disabled={isVerifying || isExpired}
              >
                {isVerifying ? (
                  <View style={styles.verifyingRow}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.confirmBtnText}>Memverifikasi...</Text>
                  </View>
                ) : (
                  <Text style={styles.confirmBtnText}>Saya Sudah Bayar</Text>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function PaymentQrisModalComponent({
  note,
  diffConfig,
  onClose,
  onPaymentSuccess,
}: PaymentQrisModalProps) {
  if (!note) {
    return null;
  }

  return (
    <PaymentQrisInner
      key={note.id}
      note={note}
      diffConfig={diffConfig}
      onClose={onClose}
      onPaymentSuccess={onPaymentSuccess}
    />
  );
}

const PaymentQrisModal = memo(PaymentQrisModalComponent);
PaymentQrisModal.displayName = 'PaymentQrisModal';

export default PaymentQrisModal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    overflow: 'hidden',
    elevation: 10,
  },
  scrollContent: {
    padding: 18,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  qrisTag: {
    backgroundColor: '#0F2850',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  qrisTagText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1,
  },
  headerTitleCol: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSub: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  timerPill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  timerPillExpired: {
    backgroundColor: '#FEE2E2',
  },
  timerPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
  },
  timerPillTextExpired: {
    color: '#DC2626',
  },
  noteBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  codeBadge: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  codeBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0369A1',
  },
  diffBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  diffBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  noteTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  noteSub: {
    fontSize: 11.5,
    color: '#64748B',
  },
  qrSection: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  merchantName: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#0F2850',
    letterSpacing: 0.5,
  },
  merchantNmid: {
    fontSize: 10.5,
    color: '#64748B',
    fontWeight: '600',
    marginBottom: 4,
  },
  qrFrame: {
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#0F2850',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  qrCenterBadge: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#0F2850',
  },
  qrCenterBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#0F2850',
    letterSpacing: 0.6,
  },
  expiredBox: {
    width: 210,
    height: 188,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 8,
  },
  expiredTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#DC2626',
    textAlign: 'center',
  },
  expiredDesc: {
    fontSize: 11.5,
    color: '#64748B',
    textAlign: 'center',
  },
  regenerateBtn: {
    backgroundColor: '#0F2850',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  regenerateBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  totalNominal: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F2850',
    marginTop: 4,
  },
  invoiceText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  supportedApps: {
    fontSize: 10.5,
    color: '#475569',
    textAlign: 'center',
    marginTop: 2,
  },
  priceBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 5,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  priceVal: {
    fontSize: 12.5,
    color: '#0F172A',
    fontWeight: '800',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  confirmBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  verifyingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  confirmBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
