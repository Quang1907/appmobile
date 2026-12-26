import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ReadingPassageCard, type BilingualReadingPassage } from '../components/ReadingPassageCard';
import {
  SakuraButton,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
} from '../../../components/SakuraPrimitives';
import { SakuraSelect } from '../../../components/SakuraSelect';
import { VisibilityToggleBar } from '../../../components/VisibilityToggleBar';
import { apiRequest } from '../../../lib/api';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface LessonOption {
  id: number;
  code: string;
  jlptCode: string;
  lessonNumber: number;
  readingCount?: number;
}

const PAGE_SIZE = 6;

export default function ReadingPracticeScreen() {
  const params = useLocalSearchParams<{ jlpt?: string; lessonId?: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();

  const [jlpt, setJlpt] = useState(params.jlpt || 'ALL');
  const [lessonId, setLessonId] = useState<number | null>(
    params.lessonId && /^\d+$/.test(params.lessonId) ? Number(params.lessonId) : null
  );
  const [genre, setGenre] = useState<'ALL' | 'dialogue' | 'exam' | 'essay'>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [jlpt, lessonId, genre, search]);

  const lessonsQuery = useQuery({
    queryKey: ['reading-filter-lessons', jlpt],
    queryFn: () =>
      apiRequest<{ lessons: LessonOption[] }>(`/jlpt/lessons${jlpt !== 'ALL' ? `?jlpt=${jlpt}` : ''}`),
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['reading-passages', jlpt, lessonId, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (jlpt !== 'ALL') qs.set('jlpt', jlpt);
      if (lessonId) qs.set('lessonId', String(lessonId));
      if (search.trim()) qs.set('search', search.trim());
      return apiRequest<{ total: number; passages: BilingualReadingPassage[] }>(
        `/sentences/reading-passages?${qs.toString()}`
      );
    },
  });

  const lessonsWithReadings = (lessonsQuery.data?.lessons ?? []).filter((l) => (l.readingCount ?? 0) > 0);
  const rawPassages = data?.passages ?? [];
  const passages = rawPassages.filter((p) => {
    if (genre === 'ALL') return true;
    const t = `${p.titleJa} ${p.titleVi}`;
    if (genre === 'dialogue') return /【会話】|\[Hội thoại\]|会話/i.test(t);
    if (genre === 'exam') return /【JLPT実戦】|\[Đề JLPT\]|お知らせ|メール|案内/i.test(t);
    return !/【会話】|\[Hội thoại\]|【JLPT実戦】|\[Đề JLPT\]/i.test(t);
  });
  const totalPages = Math.max(1, Math.ceil(passages.length / PAGE_SIZE));
  const pagedPassages = passages.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <SakuraScreen>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>
            📖 Luyện Đọc Hiểu JLPT ({data?.total ?? 0} bài đọc)
          </Text>
          <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
            Câu hỏi & đáp án hiển thị chính bằng tiếng Nhật · Bật/tắt Hiragana & Tiếng Việt ngay bên dưới hoặc trong Cài đặt
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          style={[styles.settingsBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <Ionicons name="settings-outline" size={16} color={theme.primary} />
        </Pressable>
      </View>

      {/* Search bar */}
      <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Ionicons name="search" size={16} color={theme.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Tìm bài đọc theo tiêu đề hoặc nội dung..."
          placeholderTextColor={theme.textMuted}
          style={{ flex: 1, fontSize: 13.5, color: theme.text, paddingVertical: 4 }}
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch('')} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color={theme.textMuted} />
          </Pressable>
        )}
      </View>

      {/* Global Settings-synced Visibility Bar (Hiragana / Nghĩa Việt / Kanji...) */}
      <VisibilityToggleBar />

      {/* Compact Select Dropdowns for JLPT, Genre, and Lesson */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <SakuraSelect
          label="Cấp độ JLPT"
          value={jlpt}
          searchable={false}
          options={[
            { value: 'ALL', label: 'Tất cả JLPT' },
            { value: 'N5', label: 'JLPT N5' },
            { value: 'N4', label: 'JLPT N4' },
            { value: 'N3', label: 'JLPT N3' },
            { value: 'N2', label: 'JLPT N2' },
            { value: 'N1', label: 'JLPT N1' },
          ]}
          onChange={(val) => {
            setJlpt(val);
            setLessonId(null);
          }}
        />
        <SakuraSelect
          label="Thể loại bài đọc"
          value={genre}
          searchable={false}
          options={[
            { value: 'ALL', label: '📚 Mọi thể loại' },
            { value: 'dialogue', label: '💬 Hội thoại đời sống' },
            { value: 'exam', label: '📝 Đề thi JLPT (Email/Thông báo)' },
            { value: 'essay', label: '📖 Đoạn văn & Luận điểm' },
          ]}
          onChange={(val) => setGenre(val as typeof genre)}
        />
        <SakuraSelect
          label={`Bài học (${lessonsWithReadings.length} bài)`}
          value={lessonId === null ? 'ALL' : String(lessonId)}
          searchPlaceholder="Tìm số bài hoặc tên bài..."
          options={[
            { value: 'ALL', label: 'Mọi bài học' },
            ...lessonsWithReadings.map((ls) => ({
              value: String(ls.id),
              label: `${ls.jlptCode} · Bài ${ls.lessonNumber}`,
              badge: `${ls.readingCount} bài`,
            })),
          ]}
          onChange={(val) => setLessonId(val === 'ALL' ? null : Number(val))}
        />
      </View>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && passages.length === 0}
        emptyTitle="Không có bài đọc hiểu phù hợp bộ lọc"
        onRetry={() => refetch()}
      >
        {pagedPassages.map((p, idx) => (
          <ReadingPassageCard
            key={p.id}
            passage={p}
            indexLabel={`Bài đọc ${(page - 1) * PAGE_SIZE + idx + 1}/${passages.length}`}
          />
        ))}

        {totalPages > 1 && (
          <View style={styles.pagerRow}>
            <SakuraButton
              title="← Trang trước"
              variant="outline"
              disabled={page <= 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
              style={{ paddingVertical: 7, paddingHorizontal: 12 }}
            />
            <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.textSecondary }}>
              Trang {page}/{totalPages} ({passages.length} bài)
            </Text>
            <SakuraButton
              title="Trang sau →"
              variant="outline"
              disabled={page >= totalPages}
              onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
              style={{ paddingVertical: 7, paddingHorizontal: 12 }}
            />
          </View>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  title: { fontSize: 19, fontWeight: '900' },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 5,
    marginBottom: 4,
  },
  pagerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 18,
  },
});
