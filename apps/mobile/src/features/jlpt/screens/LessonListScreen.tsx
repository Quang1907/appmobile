import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { JlptBadge } from '../../../components/PosBadge';
import { SakuraCard, SakuraScreen, SakuraStateView } from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface LessonGrammarPreview {
  id: number;
  slug: string;
  titleJa: string;
  meaningVi: string;
}

interface LessonApi {
  id: number;
  code: string;
  jlptCode: string;
  textbookTitle: string;
  lessonNumber: number;
  titleVi: string;
  titleJa: string;
  summaryVi: string;
  studyNotesVi?: string | null;
  estimatedMinutes: number;
  isFree: boolean;
  vocabCount: number;
  grammarCount: number;
  kanjiCount: number;
  sentenceCount: number;
  grammarList: LessonGrammarPreview[];
}

const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const;

export default function LessonListScreen() {
  const { level } = useLocalSearchParams<{ level: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();
  const completedLessonIds = useAppStore((s) => s.completedLessonIds);

  const [activeLevel, setActiveLevel] = useState<string>(
    level && LEVELS.includes(level.toUpperCase() as (typeof LEVELS)[number]) ? level.toUpperCase() : 'N5'
  );
  const [search, setSearch] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['lessons', activeLevel],
    queryFn: () => apiRequest<{ lessons: LessonApi[] }>(`/jlpt/lessons?jlpt=${activeLevel}`),
  });

  const filteredLessons = useMemo(() => {
    const list = data?.lessons ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (ls) =>
        ls.titleVi.toLowerCase().includes(q) ||
        ls.titleJa.toLowerCase().includes(q) ||
        ls.code.toLowerCase().includes(q) ||
        (ls.grammarList ?? []).some(
          (g) => g.titleJa.toLowerCase().includes(q) || g.meaningVi.toLowerCase().includes(q)
        )
    );
  }, [data, search]);

  return (
    <SakuraScreen>
      <View style={styles.headerRow}>
        <JlptBadge level={activeLevel} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>Lộ trình bài học {activeLevel}</Text>
          <Text style={{ fontSize: 12, color: theme.textMuted }}>
            {data?.lessons.length ?? 0} bài · Mỗi bài gồm Ngữ pháp, Từ vựng, Kanji & Câu ví dụ
          </Text>
        </View>
      </View>

      {/* Quick JLPT Level Switcher */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
        {LEVELS.map((lvl) => {
          const active = activeLevel === lvl;
          return (
            <Pressable
              key={lvl}
              onPress={() => setActiveLevel(lvl)}
              style={[
                styles.levelPill,
                {
                  backgroundColor: active ? theme.primary : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '900', color: active ? '#FFF' : theme.text }}>
                JLPT {lvl}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Search Lessons or Grammar */}
      <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Ionicons name="search" size={16} color={theme.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Tìm theo tên bài hoặc mẫu ngữ pháp (vd: あとで, ば, のに)..."
          placeholderTextColor={theme.textMuted}
          style={{ flex: 1, fontSize: 13.5, color: theme.text, paddingVertical: 4 }}
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch('')} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color={theme.textMuted} />
          </Pressable>
        )}
      </View>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && filteredLessons.length === 0}
        emptyTitle="Không tìm thấy bài học phù hợp"
        onRetry={() => refetch()}
      >
        {filteredLessons.map((ls) => {
          const isCompleted = completedLessonIds.includes(ls.id);
          return (
          <SakuraCard
            key={ls.id}
            onPress={() => router.push(`/lessons/detail/${ls.id}`)}
            style={{
              marginBottom: 11,
              padding: 13,
              ...(isCompleted
                ? {
                    backgroundColor: theme.successSoft,
                    borderColor: theme.success,
                    borderWidth: 1.5,
                  }
                : {}),
            }}
          >
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Text
                  style={[
                    styles.codePill,
                    {
                      backgroundColor: isCompleted ? theme.success : theme.primarySoft,
                      color: isCompleted ? '#FFF' : theme.primary,
                    },
                  ]}
                >
                  {isCompleted ? `✓ ${ls.code}` : ls.code}
                </Text>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textMuted }} numberOfLines={1}>
                  {ls.textbookTitle}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {isCompleted && (
                  <View
                    style={{
                      backgroundColor: theme.success,
                      borderRadius: 999,
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                    }}
                  >
                    <Text style={{ fontSize: 10.5, fontWeight: '900', color: '#FFF' }}>Đã học</Text>
                  </View>
                )}
                <Text style={{ fontSize: 11.5, color: theme.textMuted }}>⏱ {ls.estimatedMinutes}p</Text>
              </View>
            </View>

            <Text style={[styles.lessonTitle, { color: theme.text }]}>{ls.titleVi}</Text>
            <Text style={{ fontSize: 12.5, color: theme.secondary, fontWeight: '700', marginTop: 2 }}>
              {ls.titleJa}
            </Text>

            {/* Grammar points inside this lesson (cap preview to 6 chips for readability) */}
            {(ls.grammarList ?? []).length > 0 && (
              <View style={styles.grammarPreviewWrap}>
                {ls.grammarList.slice(0, 6).map((g) => (
                  <View
                    key={g.id}
                    style={[
                      styles.grammarChip,
                      { backgroundColor: theme.secondarySoft, borderColor: theme.secondary + '44' },
                    ]}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '900', color: theme.secondary }} numberOfLines={1}>
                      {g.titleJa}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: theme.textSecondary }} numberOfLines={1}>
                      · {g.meaningVi}
                    </Text>
                  </View>
                ))}
                {ls.grammarList.length > 6 && (
                  <View
                    style={[
                      styles.grammarChip,
                      { backgroundColor: theme.primarySoft, borderColor: theme.primary + '55' },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '900', color: theme.primary }}>
                      +{ls.grammarList.length - 6} mẫu nữa
                    </Text>
                  </View>
                )}
              </View>
            )}

            {ls.studyNotesVi && (
              <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 6, lineHeight: 16.5 }} numberOfLines={2}>
                📌 {ls.studyNotesVi}
              </Text>
            )}

            {/* 4 real lesson counts */}
            <View style={[styles.countsRow, { borderTopColor: theme.border }]}>
              <Text style={[styles.countItem, { color: theme.primary }]}>🧩 {ls.grammarCount} ngữ pháp</Text>
              <Text style={[styles.countItem, { color: theme.textSecondary }]}>🔤 {ls.vocabCount} từ vựng</Text>
              <Text style={[styles.countItem, { color: theme.textSecondary }]}>漢 {ls.kanjiCount} Kanji</Text>
              <Text style={[styles.countItem, { color: theme.textSecondary }]}>💬 {ls.sentenceCount} câu</Text>
            </View>
          </SakuraCard>
          );
        })}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  title: { fontSize: 19, fontWeight: '900' },
  levelPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 7,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 6,
    marginBottom: 12,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  codePill: {
    fontSize: 11,
    fontWeight: '900',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  lessonTitle: { fontSize: 15.5, fontWeight: '900', marginTop: 6 },
  grammarPreviewWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  grammarChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: '100%',
  },
  countsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  countItem: { fontSize: 11.5, fontWeight: '800' },
});
