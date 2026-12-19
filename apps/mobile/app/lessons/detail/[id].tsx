import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { JlptBadge, PosBadge } from '../../../src/components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../../src/components/SakuraPrimitives';
import { VisibilityToggleBar } from '../../../src/components/VisibilityToggleBar';
import { apiRequest } from '../../../src/services/api';
import { useAppStore } from '../../../src/store/useAppStore';
import { useSakuraTheme } from '../../../src/theme/sakuraTheme';

interface LessonDetailResponse {
  lesson: {
    id: number;
    code: string;
    jlptCode: string;
    textbookTitle: string;
    lessonNumber: number;
    titleVi: string;
    titleJa: string;
    summaryVi: string;
    estimatedMinutes: number;
    prevLessonId: number | null;
    nextLessonId: number | null;
    vocabCount: number;
    grammarCount: number;
    kanjiCount: number;
    sentenceCount: number;
  };
  vocabulary: Array<{
    id: number;
    kanji: string | null;
    hiragana: string;
    katakana: string | null;
    romaji: string;
    han_viet: string | null;
    primary_meaning_vi: string;
    word_type_code: string;
    word_type_name_vi: string;
    word_parent_category: string;
    verb_group_number: number | null;
  }>;
  grammar: Array<{
    id: number;
    slug: string;
    title_ja: string;
    title_romaji: string;
    meaning_vi: string;
    summary_vi: string;
    following_clause_rule_vi: string;
    ruleCount: number;
    patterns: Array<{ formulaJa: string; formulaVi: string }>;
    examples: Array<{
      textJa: string;
      readingKana: string;
      meaningVi: string;
      conjugatedSegmentJa: string;
      explanationVi: string;
    }>;
  }>;
  kanji: Array<{
    id: number;
    character_ja: string;
    han_viet: string;
    meaning_vi: string;
    stroke_count: number;
    jlpt_code?: string;
  }>;
  sentences: Array<{
    id: number;
    textJa: string;
    readingKana: string;
    romaji: string;
    meaningVi: string;
    grammarId: number | null;
    grammarTitleJa: string | null;
  }>;
}

type LessonTab = 'grammar' | 'vocabulary' | 'kanji' | 'sentences';
type PosCategoryFilter = 'ALL' | 'verb' | 'noun' | 'adjective' | 'other';
const VOCAB_PAGE_SIZE = 25;

export default function LessonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();
  const vis = useAppStore((s) => s.settings);

  const [activeTab, setActiveTab] = useState<LessonTab>('grammar');
  const [vocabSearch, setVocabSearch] = useState('');
  const [posFilter, setPosFilter] = useState<PosCategoryFilter>('ALL');
  const [vocabPage, setVocabPage] = useState(1);

  useEffect(() => {
    setVocabSearch('');
    setPosFilter('ALL');
    setVocabPage(1);
    setActiveTab('grammar');
  }, [id]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['lesson-detail', id],
    queryFn: () => apiRequest<LessonDetailResponse>(`/jlpt/lessons/${id}`),
  });

  const filteredVocab = useMemo(() => {
    const list = data?.vocabulary ?? [];
    const q = vocabSearch.trim().toLowerCase();
    return list.filter((v) => {
      if (posFilter !== 'ALL' && v.word_parent_category !== posFilter) return false;
      if (!q) return true;
      return (
        (v.kanji ?? '').toLowerCase().includes(q) ||
        v.hiragana.toLowerCase().includes(q) ||
        v.romaji.toLowerCase().includes(q) ||
        (v.han_viet ?? '').toLowerCase().includes(q) ||
        v.primary_meaning_vi.toLowerCase().includes(q)
      );
    });
  }, [data, vocabSearch, posFilter]);

  const totalVocabPages = Math.max(1, Math.ceil(filteredVocab.length / VOCAB_PAGE_SIZE));
  const pagedVocab = filteredVocab.slice((vocabPage - 1) * VOCAB_PAGE_SIZE, vocabPage * VOCAB_PAGE_SIZE);

  useEffect(() => {
    setVocabPage(1);
  }, [vocabSearch, posFilter]);

  const firstGrammarId = data?.grammar[0]?.id;

  return (
    <SakuraScreen>
      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} onRetry={() => refetch()}>
        {data && (
          <>
            {/* Lesson Summary Header Card */}
            <SakuraCard style={{ padding: 14 }}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <JlptBadge level={data.lesson.jlptCode} />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>{data.lesson.code}</Text>
                </View>
                <Text style={{ fontSize: 11.5, color: theme.textMuted }}>⏱ {data.lesson.estimatedMinutes} phút</Text>
              </View>
              <Text style={[styles.title, { color: theme.text }]}>{data.lesson.titleVi}</Text>
              <Text style={{ fontSize: 13, color: theme.secondary, fontWeight: '700', marginTop: 2 }}>
                {data.lesson.titleJa}
              </Text>
              <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 6, lineHeight: 19 }}>
                {data.lesson.summaryVi}
              </Text>

              {/* Quick Practice Shortcuts for THIS lesson */}
              <View style={styles.quickActionRow}>
                {firstGrammarId && (
                  <SakuraButton
                    title="Ghép NP + TV bài này"
                    icon="git-merge"
                    onPress={() =>
                      router.push(
                        `/practice/grammar-vocab?grammarId=${firstGrammarId}&lessonId=${data.lesson.id}&jlpt=${data.lesson.jlptCode}`
                      )
                    }
                    style={{ flex: 1, paddingVertical: 8 }}
                  />
                )}
                <SakuraButton
                  title="Luyện chia thể"
                  icon="flash"
                  variant="secondary"
                  onPress={() => router.push('/practice/conjugation')}
                  style={{ flex: 1, paddingVertical: 8 }}
                />
              </View>
            </SakuraCard>

            {/* 4 Clean Section Tabs */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginBottom: 10 }}>
              {(
                [
                  { k: 'grammar', l: `🧩 Ngữ pháp (${data.grammar.length})` },
                  { k: 'vocabulary', l: `🔤 Từ vựng (${data.vocabulary.length})` },
                  { k: 'kanji', l: `漢 Kanji (${data.kanji.length})` },
                  { k: 'sentences', l: `💬 Câu ví dụ (${data.sentences.length})` },
                ] as Array<{ k: LessonTab; l: string }>
              ).map((tab) => {
                const active = activeTab === tab.k;
                return (
                  <Pressable
                    key={tab.k}
                    onPress={() => setActiveTab(tab.k)}
                    style={[
                      styles.tabPill,
                      {
                        backgroundColor: active ? theme.primary : theme.card,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '900', color: active ? '#FFF' : theme.text }}>
                      {tab.l}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* ==================== TAB 1: GRAMMAR IN LESSON ==================== */}
            {activeTab === 'grammar' && (
              <View>
                {data.grammar.length === 0 ? (
                  <SakuraCard>
                    <Text style={{ color: theme.textMuted }}>Bài học này chưa có mẫu ngữ pháp gán riêng.</Text>
                  </SakuraCard>
                ) : (
                  data.grammar.map((g, idx) => (
                    <SakuraCard key={g.id} style={{ marginBottom: 12, padding: 14 }}>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.orderTag, { backgroundColor: theme.primarySoft, color: theme.primary }]}>
                          Mẫu {idx + 1} · {g.ruleCount} quy tắc tương thích
                        </Text>
                        <Pressable onPress={() => router.push(`/grammar/${g.id}`)}>
                          <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary }}>
                            Xem lý thuyết →
                          </Text>
                        </Pressable>
                      </View>

                      <Text style={{ fontSize: 20, fontWeight: '900', color: theme.text, marginTop: 6 }}>
                        {g.title_ja}
                      </Text>
                      <Text style={{ fontSize: 14.5, fontWeight: '800', color: theme.primary, marginTop: 2 }}>
                        {g.meaning_vi}
                      </Text>

                      {/* Formula chips from grammar_patterns */}
                      {g.patterns.length > 0 && (
                        <View style={[styles.formulaBox, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}>
                          {g.patterns.map((p, pi) => (
                            <View key={pi} style={{ marginBottom: pi < g.patterns.length - 1 ? 4 : 0 }}>
                              <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.secondary }}>
                                📐 {p.formulaJa}
                              </Text>
                              <Text style={{ fontSize: 12, color: theme.textSecondary }}>{p.formulaVi}</Text>
                            </View>
                          ))}
                        </View>
                      )}

                      <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 8, lineHeight: 19 }}>
                        {g.summary_vi}
                      </Text>

                      {/* Official examples from grammar_examples */}
                      {g.examples.length > 0 && (
                        <View style={{ marginTop: 10, gap: 6 }}>
                          {g.examples.map((ex, ei) => (
                            <View
                              key={ei}
                              style={[styles.exBox, { backgroundColor: theme.primarySoft + '55', borderColor: theme.border }]}
                            >
                              <View style={styles.rowBetween}>
                                <View style={{ flex: 1 }}>
                                  <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text }}>{ex.textJa}</Text>
                                  <Text style={{ fontSize: 12, color: theme.primary, marginTop: 1 }}>{ex.readingKana}</Text>
                                  <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary, marginTop: 3 }}>
                                    {ex.meaningVi}
                                  </Text>
                                </View>
                                <SpeakButton text={ex.textJa} size="sm" />
                              </View>
                              <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 4 }}>
                                💡 {ex.explanationVi}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}

                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                        <SakuraButton
                          title="Chi tiết ngữ pháp"
                          variant="outline"
                          onPress={() => router.push(`/grammar/${g.id}`)}
                          style={{ flex: 1, paddingVertical: 8 }}
                        />
                        <SakuraButton
                          title="Ghép từ bài này"
                          icon="git-merge"
                          onPress={() =>
                            router.push(
                              `/practice/grammar-vocab?grammarId=${g.id}&lessonId=${data.lesson.id}&jlpt=${data.lesson.jlptCode}`
                            )
                          }
                          style={{ flex: 1.2, paddingVertical: 8 }}
                        />
                      </View>
                    </SakuraCard>
                  ))
                )}
              </View>
            )}

            {/* ==================== TAB 2: VOCABULARY IN LESSON ==================== */}
            {activeTab === 'vocabulary' && (
              <View>
                <VisibilityToggleBar />
                <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <Ionicons name="search" size={15} color={theme.textMuted} />
                  <TextInput
                    value={vocabSearch}
                    onChangeText={setVocabSearch}
                    placeholder="Tìm từ trong bài (Kanji, Hiragana, Hán Việt, nghĩa)..."
                    placeholderTextColor={theme.textMuted}
                    style={{ flex: 1, fontSize: 13, color: theme.text, paddingVertical: 4 }}
                  />
                  {vocabSearch.length > 0 && (
                    <Pressable onPress={() => setVocabSearch('')} hitSlop={8}>
                      <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                    </Pressable>
                  )}
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                  {(
                    [
                      { k: 'ALL', l: `Tất cả (${data.vocabulary.length})` },
                      { k: 'verb', l: 'Động từ' },
                      { k: 'noun', l: 'Danh từ' },
                      { k: 'adjective', l: 'Tính từ' },
                      { k: 'other', l: 'Khác' },
                    ] as Array<{ k: PosCategoryFilter; l: string }>
                  ).map((p) => {
                    const active = posFilter === p.k;
                    return (
                      <Pressable
                        key={p.k}
                        onPress={() => setPosFilter(p.k)}
                        style={[
                          styles.posFilterPill,
                          {
                            backgroundColor: active ? theme.secondary : theme.bgSoft,
                            borderColor: active ? theme.secondary : theme.border,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFF' : theme.text }}>
                          {p.l}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {pagedVocab.map((v) => (
                  <SakuraCard
                    key={v.id}
                    onPress={() => router.push(`/vocabulary/${v.id}`)}
                    style={{ marginBottom: 8, padding: 12 }}
                  >
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                          {vis.showKanji && (
                            <Text style={{ fontSize: 18, fontWeight: '900', color: theme.text }}>
                              {v.kanji || v.hiragana}
                            </Text>
                          )}
                          {vis.showHiragana && v.kanji && (
                            <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.primary }}>
                              ({v.hiragana})
                            </Text>
                          )}
                          {vis.showHanViet && v.han_viet && (
                            <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.secondary }}>
                              [{v.han_viet}]
                            </Text>
                          )}
                        </View>
                        {vis.showRomaji && (
                          <Text style={{ fontSize: 11.5, color: theme.textMuted }}>{v.romaji}</Text>
                        )}
                        {vis.showMeaningVi && (
                          <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginTop: 3, fontWeight: '600' }}>
                            {v.primary_meaning_vi}
                          </Text>
                        )}
                        <View style={{ marginTop: 6 }}>
                          <PosBadge wordTypeCode={v.word_type_code} short />
                        </View>
                      </View>
                      {vis.showAudio && <SpeakButton text={v.kanji || v.hiragana} size="sm" />}
                    </View>
                  </SakuraCard>
                ))}

                {totalVocabPages > 1 && (
                  <View style={styles.pagerRow}>
                    <SakuraButton
                      title="Trang trước"
                      variant="outline"
                      disabled={vocabPage <= 1}
                      onPress={() => setVocabPage((p) => Math.max(1, p - 1))}
                      style={{ paddingVertical: 7, paddingHorizontal: 14 }}
                    />
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.textSecondary }}>
                      Trang {vocabPage} / {totalVocabPages} ({filteredVocab.length} từ)
                    </Text>
                    <SakuraButton
                      title="Trang sau"
                      variant="outline"
                      disabled={vocabPage >= totalVocabPages}
                      onPress={() => setVocabPage((p) => Math.min(totalVocabPages, p + 1))}
                      style={{ paddingVertical: 7, paddingHorizontal: 14 }}
                    />
                  </View>
                )}
              </View>
            )}

            {/* ==================== TAB 3: KANJI IN LESSON ==================== */}
            {activeTab === 'kanji' && (
              <View>
                {data.kanji.length === 0 ? (
                  <SakuraCard>
                    <Text style={{ color: theme.textMuted }}>Bài này chủ yếu sử dụng từ Kana nền tảng.</Text>
                  </SakuraCard>
                ) : (
                  <View style={styles.kanjiRow}>
                    {data.kanji.map((k) => (
                      <SakuraCard
                        key={k.id}
                        onPress={() => router.push(`/kanji/${k.id}`)}
                        style={styles.kanjiMini}
                      >
                        <Text style={{ fontSize: 28, fontWeight: '900', color: theme.text }}>{k.character_ja}</Text>
                        <Text style={{ fontSize: 11.5, fontWeight: '900', color: theme.primary }} numberOfLines={1}>
                          {k.han_viet}
                        </Text>
                        <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 1 }} numberOfLines={1}>
                          {k.meaning_vi}
                        </Text>
                        <Pressable
                          onPress={() => router.push(`/kanji/write/${k.id}`)}
                          style={[styles.writeMiniBtn, { backgroundColor: theme.secondarySoft }]}
                        >
                          <Text style={{ fontSize: 10, fontWeight: '800', color: theme.secondary }}>
                            ✍️ {k.stroke_count} nét
                          </Text>
                        </Pressable>
                      </SakuraCard>
                    ))}
                  </View>
                )}
              </View>
            )}

            {/* ==================== TAB 4: SENTENCES IN LESSON ==================== */}
            {activeTab === 'sentences' && (
              <View>
                {data.sentences.length === 0 ? (
                  <SakuraCard>
                    <Text style={{ color: theme.textMuted }}>Chưa có câu ví dụ cho bài học này.</Text>
                  </SakuraCard>
                ) : (
                  data.sentences.map((s) => (
                    <SakuraCard key={s.id} style={{ marginBottom: 9, padding: 13 }}>
                      {s.grammarTitleJa && (
                        <Text style={{ fontSize: 11, fontWeight: '900', color: theme.secondary, marginBottom: 4 }}>
                          🧩 Mẫu: {s.grammarTitleJa}
                        </Text>
                      )}
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 16.5, fontWeight: '900', color: theme.text }}>{s.textJa}</Text>
                          <Text style={{ fontSize: 12.5, color: theme.primary, marginTop: 2 }}>{s.readingKana}</Text>
                          {vis.showRomaji && (
                            <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 1 }}>{s.romaji}</Text>
                          )}
                          <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.textSecondary, marginTop: 4 }}>
                            {s.meaningVi}
                          </Text>
                        </View>
                        <SpeakButton text={s.textJa} size="sm" />
                      </View>
                    </SakuraCard>
                  ))
                )}
              </View>
            )}

            {/* Prev / Next Lesson Footer Navigation */}
            <View style={styles.lessonNavRow}>
              <SakuraButton
                title="← Bài trước"
                variant="outline"
                disabled={!data.lesson.prevLessonId}
                onPress={() => data.lesson.prevLessonId && router.replace(`/lessons/detail/${data.lesson.prevLessonId}`)}
                style={{ flex: 1, paddingVertical: 9 }}
              />
              <SakuraButton
                title="Bài tiếp theo →"
                disabled={!data.lesson.nextLessonId}
                onPress={() => data.lesson.nextLessonId && router.replace(`/lessons/detail/${data.lesson.nextLessonId}`)}
                style={{ flex: 1, paddingVertical: 9 }}
              />
            </View>
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 18.5, fontWeight: '900', marginTop: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  quickActionRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  tabPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 7,
  },
  orderTag: {
    fontSize: 11,
    fontWeight: '900',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  formulaBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  exBox: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 5,
    marginBottom: 8,
  },
  posFilterPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  pagerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 12,
  },
  kanjiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kanjiMini: { width: '31%', alignItems: 'center', padding: 10 },
  writeMiniBtn: {
    marginTop: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  lessonNavRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    marginBottom: 18,
  },
});
