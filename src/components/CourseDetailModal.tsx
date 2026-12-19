/**
 * =========================================================================
 * MODAL DETAIL MATA KULIAH (INFO DOSEN + PENGALAMAN KULIAH + CATATAN TERKAIT)
 * =========================================================================
 * Alur: Cari MK (Semester 1-8) -> Detail Mata Kuliah -> Detail Catatan -> Baca PDF
 * =========================================================================
 */

import React, { memo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CourseExperience, CourseInfo } from '../data/coursesData';
import { BerandaNoteData } from './BerandaNoteCard';

interface CourseDetailModalProps {
  course: CourseInfo | null;
  relatedNotes: BerandaNoteData[];
  currentUserName: string;
  onClose: () => void;
  onSelectNote: (note: any) => void;
  onAddExperience: (courseCode: string, experience: CourseExperience) => void;
}

function CourseDetailModalComponent({
  course,
  relatedNotes,
  currentUserName,
  onClose,
  onSelectNote,
  onAddExperience,
}: CourseDetailModalProps) {
  const [commentInput, setCommentInput] = useState('');
  const [tipsInput, setTipsInput] = useState('');
  const [rating, setRating] = useState<number>(5);

  if (!course) {
    return null;
  }

  const handleSubmitExperience = () => {
    const trimmedComment = commentInput.trim();
    if (!trimmedComment) {
      Alert.alert('Perhatian', 'Tulis pengalaman kuliah kamu terlebih dahulu.');
      return;
    }

    onAddExperience(course.code, {
      id: `exp-${Date.now()}`,
      studentName: currentUserName || 'Mahasiswa',
      angkatan: '2024',
      rating,
      comment: trimmedComment,
      tips: tipsInput.trim() || 'Pelajari rangkuman materi dan latihan soal secara rutin.',
    });

    setCommentInput('');
    setTipsInput('');
    setRating(5);
    Alert.alert('Berhasil', 'Pengalaman kuliah kamu telah ditambahkan.');
  };

  return (
    <Modal
      visible={!!course}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable style={styles.backBtn} onPress={onClose}>
            <Text style={styles.backBtnText}>← Kembali</Text>
          </Pressable>
          <View style={styles.topBarTitles}>
            <Text style={styles.topBarTitle} numberOfLines={1}>
              Detail Mata Kuliah
            </Text>
            <Text style={styles.topBarSub}>
              {course.code} • Semester {course.semester} • {course.credits} SKS
            </Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Kartu Informasi Mata Kuliah & Dosen */}
          <View style={styles.heroCard}>
            <View style={styles.heroBadges}>
              <View style={styles.codeBadge}>
                <Text style={styles.codeBadgeText}>{course.code}</Text>
              </View>
              <View style={styles.semBadge}>
                <Text style={styles.semBadgeText}>Semester {course.semester}</Text>
              </View>
              <View style={styles.sksBadge}>
                <Text style={styles.sksBadgeText}>{course.credits} SKS</Text>
              </View>
            </View>

            <Text style={styles.courseTitle}>{course.name}</Text>
            <Text style={styles.courseOverview}>{course.overview}</Text>

            <View style={styles.lecturerBox}>
              <Text style={styles.lecturerLabel}>DOSEN PENGAMPU</Text>
              <Text style={styles.lecturerName}>👨‍🏫 {course.lecturer}</Text>
            </View>
          </View>

          {/* Daftar Catatan Terkait Mata Kuliah */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Catatan Terkait ({relatedNotes.length})</Text>
              <Text style={styles.sectionHint}>Urut upvote tertinggi</Text>
            </View>

            {relatedNotes.length === 0 ? (
              <Text style={styles.emptyText}>
                Belum ada catatan khusus untuk mata kuliah ini. Kamu bisa mengunggah catatan baru lewat tombol +.
              </Text>
            ) : (
              relatedNotes.map((note) => (
                <Pressable
                  key={note.id}
                  style={styles.noteRow}
                  onPress={() => onSelectNote(note)}
                >
                  <View style={styles.noteRowTop}>
                    <Text style={styles.noteRowTitle} numberOfLines={2}>
                      {note.title}
                    </Text>
                    <View style={styles.upvotePill}>
                      <Text style={styles.upvotePillText}>▲ {note.upvotes ?? 0}</Text>
                    </View>
                  </View>
                  <Text style={styles.noteRowMeta}>
                    Oleh {note.author} • {note.pages} Halaman • Rp{note.price.toLocaleString('id-ID')}
                  </Text>
                </Pressable>
              ))
            )}
          </View>

          {/* Pengalaman Kuliah Mahasiswa */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>
              Pengalaman Kuliah ({course.experiences.length})
            </Text>

            {course.experiences.map((exp) => (
              <View key={exp.id} style={styles.expCard}>
                <View style={styles.expHeader}>
                  <Text style={styles.expAuthor}>
                    {exp.studentName} (Angkatan {exp.angkatan})
                  </Text>
                  <Text style={styles.expRating}>{'★'.repeat(exp.rating)}</Text>
                </View>
                <Text style={styles.expComment}>{exp.comment}</Text>
                <View style={styles.expTipsBox}>
                  <Text style={styles.expTipsText}>💡 Tips: {exp.tips}</Text>
                </View>
              </View>
            ))}

            {/* Form Bagikan Pengalaman */}
            <View style={styles.addExpBox}>
              <Text style={styles.addExpTitle}>Bagikan Pengalaman Kuliah Kamu</Text>
              <View style={styles.ratingRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable
                    key={star}
                    style={[styles.starBtn, rating >= star && styles.starBtnActive]}
                    onPress={() => setRating(star)}
                  >
                    <Text style={[styles.starText, rating >= star && styles.starTextActive]}>
                      ★
                    </Text>
                  </Pressable>
                ))}
              </View>

              <TextInput
                style={styles.input}
                placeholder="Bagaimana pengalaman mengambil mata kuliah ini?"
                placeholderTextColor="#94A3B8"
                multiline
                value={commentInput}
                onChangeText={setCommentInput}
              />

              <TextInput
                style={styles.input}
                placeholder="Tips untuk adik tingkat (opsional)..."
                placeholderTextColor="#94A3B8"
                value={tipsInput}
                onChangeText={setTipsInput}
              />

              <Pressable style={styles.submitBtn} onPress={handleSubmitExperience}>
                <Text style={styles.submitBtnText}>Kirim Pengalaman</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const CourseDetailModal = memo(CourseDetailModalComponent);
CourseDetailModal.displayName = 'CourseDetailModal';

export default CourseDetailModal;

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
    marginTop: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  heroBadges: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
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
  semBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  semBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  sksBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  sksBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
  },
  courseTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  courseOverview: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
    marginBottom: 12,
  },
  lecturerBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  lecturerLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  lecturerName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F2850',
    marginTop: 3,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F2850',
  },
  sectionHint: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
  },
  noteRow: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 5,
  },
  noteRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  noteRowTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  upvotePill: {
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  upvotePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#EA580C',
  },
  noteRowMeta: {
    fontSize: 11.5,
    color: '#64748B',
  },
  expCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  expHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  expAuthor: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E293B',
  },
  expRating: {
    fontSize: 12,
    color: '#F59E0B',
  },
  expComment: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
  },
  expTipsBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    padding: 8,
  },
  expTipsText: {
    fontSize: 11.5,
    color: '#1D4ED8',
    fontWeight: '600',
  },
  addExpBox: {
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 8,
  },
  addExpTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F2850',
  },
  ratingRow: {
    flexDirection: 'row',
    gap: 6,
  },
  starBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  starBtnActive: {
    backgroundColor: '#FEF3C7',
  },
  starText: {
    fontSize: 16,
    color: '#94A3B8',
  },
  starTextActive: {
    color: '#D97706',
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 12.5,
    color: '#0F172A',
  },
  submitBtn: {
    backgroundColor: '#0F2850',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
