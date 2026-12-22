/**
 * =========================================================================
 * MODAL PUSAT NOTIFIKASI SIMAK (DINAMIS & REAL-TIME)
 * =========================================================================
 * Menampilkan riwayat notifikasi nyata dari aktivitas pengguna:
 * pembayaran QRIS, unggah catatan, tugas kuliah, serta status geofence.
 * =========================================================================
 */

import React, { memo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppNotificationItem } from '../utils/appDataPersistence';

interface NotificationsModalProps {
  visible: boolean;
  notifications: AppNotificationItem[];
  notificationsEnabled: boolean;
  geofenceBanner?: { title: string; message: string; timestamp: string } | null;
  onClose: () => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

function getTypeEmoji(type: AppNotificationItem['type']): string {
  switch (type) {
    case 'qris':
      return '💳';
    case 'upload':
      return '📤';
    case 'task':
      return '📝';
    default:
      return '🔔';
  }
}

function NotificationsModalComponent({
  visible,
  notifications,
  notificationsEnabled,
  geofenceBanner,
  onClose,
  onMarkAllRead,
  onClearAll,
}: NotificationsModalProps) {
  const unreadCount = notifications.filter((n) => !n.read).length;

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
          <View style={styles.topBarTitles}>
            <Text style={styles.topBarTitle}>Notifikasi</Text>
            <Text style={styles.topBarSub}>
              {unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua sudah dibaca'}
            </Text>
          </View>
          {notifications.length > 0 && (
            <Pressable style={styles.markReadBtn} onPress={onMarkAllRead}>
              <Text style={styles.markReadBtnText}>Tandai Dibaca</Text>
            </Pressable>
          )}
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {!notificationsEnabled && (
            <View style={styles.mutedBanner}>
              <Text style={styles.mutedBannerText}>
                Notifikasi akademik sedang dimatikan di Pengaturan.
              </Text>
            </View>
          )}

          {geofenceBanner && (
            <View style={styles.geofenceCard}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardTitle}>📍 {geofenceBanner.title}</Text>
                <Text style={styles.cardTime}>{geofenceBanner.timestamp}</Text>
              </View>
              <Text style={styles.cardMessage}>{geofenceBanner.message}</Text>
            </View>
          )}

          {notifications.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyIcon}>🔔</Text>
              <Text style={styles.emptyTitle}>Belum Ada Notifikasi</Text>
              <Text style={styles.emptyDesc}>
                Aktivitas pembayaran QRIS, unggah catatan, dan tugas kuliah akan muncul di sini.
              </Text>
            </View>
          ) : (
            <>
              {notifications.map((item) => (
                <View
                  key={item.id}
                  style={[styles.notifCard, !item.read && styles.notifCardUnread]}
                >
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.titleRow}>
                      <Text style={styles.emoji}>{getTypeEmoji(item.type)}</Text>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                    </View>
                    <View style={styles.timeRow}>
                      {!item.read && <View style={styles.unreadDot} />}
                      <Text style={styles.cardTime}>{item.timestamp}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardMessage}>{item.message}</Text>
                </View>
              ))}

              <Pressable style={styles.clearBtn} onPress={onClearAll}>
                <Text style={styles.clearBtnText}>Bersihkan Semua Notifikasi</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const NotificationsModal = memo(NotificationsModalComponent);
NotificationsModal.displayName = 'NotificationsModal';

export default NotificationsModal;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  markReadBtn: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  markReadBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0284C7',
  },
  scrollContent: {
    padding: 16,
    gap: 10,
    paddingBottom: 32,
  },
  mutedBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  mutedBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  geofenceCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 4,
  },
  notifCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 5,
  },
  notifCardUnread: {
    borderColor: '#93C5FD',
    backgroundColor: '#F0F9FF',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  emoji: {
    fontSize: 15,
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#F97316',
  },
  cardTime: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  cardMessage: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18,
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
    marginTop: 12,
  },
  emptyIcon: {
    fontSize: 32,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptyDesc: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  clearBtn: {
    marginTop: 8,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
  },
  clearBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#DC2626',
  },
});
