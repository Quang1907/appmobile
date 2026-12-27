import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { EntityCommentsSection } from '../../community/components/EntityCommentsSection';
import { JlptBadge, PosBadge } from '../../../components/PosBadge';
import { LessonSlideshowModal } from '../components/LessonSlideshowModal';
import { ReadingPassageCard, type BilingualReadingPassage } from '../../practice/components/ReadingPassageCard';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../../components/SakuraPrimitives';
import { VisibilityToggleBar } from '../../../components/VisibilityToggleBar';
import { apiRequest } from '../../../lib/api';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface LessonKeyCaveats {
  objectives?: string[];
  grammarComparisons?: Array<{ pair: string; differenceVi: string }>;
  commonMistakes?: Array<{ wrongVi: string; rightVi: string; reasonVi: string }>;
  studyTips?: string[];
}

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
    studyNotesVi: string | null;
    keyCaveats: LessonKeyCaveats | null;
    estimatedMinutes: number;
    prevLessonId: number | null;
    nextLessonId: number | null;
    vocabCount: number;
    grammarCount: number;
    kanjiCount: number;
    sentenceCount: number;
    readingCount?: number;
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
    detailed_explanation_vi: string | null;
    nuance_vi: string | null;
    following_clause_rule_vi: string;
    exceptions_vi: string | null;
    ruleCount: number;
    patterns: Array<{ formulaJa: string; formulaVi: string; notesVi?: string | null }>;
    compatibilityRules?: Array<{
      wordTypeCode: string;
      requiredConjugation: string;
      transformationRuleVi: string;
      exampleBaseJa: string | null;
      exampleTransformedJa: string | null;
    }>;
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
  readings?: BilingualReadingPassage[];
}

type LessonTab = 'grammar' | 'vocabulary' | 'kanji' | 'sentences' | 'readings';
type PosCategoryFilter = 'ALL' | 'verb' | 'noun' | 'adjective' | 'other';
const VOCAB_PAGE_SIZE = 25;
const SENTENCE_PAGE_SIZE = 20;

export default function LessonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();
  const vis = useAppStore((s) => s.settings);

  const [activeTab, setActiveTab] = useState<LessonTab>('grammar');
  const [grammarSearch, setGrammarSearch] = useState('');
  const [notesExpanded, setNotesExpanded] = useState(true);
  const [vocabSearch, setVocabSearch] = useState('');
  const [posFilter, setPosFilter] = useState<PosCategoryFilter>('ALL');
  const [vocabPage, setVocabPage] = useState(1);
  const [sentenceSearch, setSentenceSearch] = useState('');
  const [sentenceGrammarFilter, setSentenceGrammarFilter] = useState<number | 'ALL'>('ALL');
  const [sentencePage, setSentencePage] = useState(1);
  const [showSlideshow, setShowSlideshow] = useState(false);

  useEffect(() => {
    setGrammarSearch('');
    setNotesExpanded(true);
    setVocabSearch('');
    setPosFilter('ALL');
    setVocabPage(1);
    setSentenceSearch('');
    setSentenceGrammarFilter('ALL');
    setSentencePage(1);
    setActiveTab('grammar');
  }, [id]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['lesson-detail', id],
    queryFn: () => apiRequest<LessonDetailResponse>(`/jlpt/lessons/${id}`),
  });

  const filteredGrammar = useMemo(() => {
    const list = data?.grammar ?? [];
    const q = grammarSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (g) =>
        g.title_ja.toLowerCase().includes(q) ||
        g.title_romaji.toLowerCase().includes(q) ||
        g.meaning_vi.toLowerCase().includes(q) ||
        (g.summary_vi ?? '').toLowerCase().includes(q) ||
        (g.nuance_vi ?? '').toLowerCase().includes(q) ||
        (g.exceptions_vi ?? '').toLowerCase().includes(q)
    );
  }, [data, grammarSearch]);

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

  const sentenceGrammarOptions = useMemo(() => {
    const counts = new Map<number, { id: number; titleJa: string; count: number }>();
    for (const s of data?.sentences ?? []) {
      if (s.grammarId && s.grammarTitleJa) {
        const cur = counts.get(s.grammarId);
        if (cur) cur.count++;
        else counts.set(s.grammarId, { id: s.grammarId, titleJa: s.grammarTitleJa, count: 1 });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count);
  }, [data?.sentences]);

  const filteredSentences = useMemo(() => {
    const list = data?.sentences ?? [];
    const q = sentenceSearch.trim().toLowerCase();
    return list.filter((s) => {
      if (sentenceGrammarFilter !== 'ALL' && s.grammarId !== sentenceGrammarFilter) return false;
      if (!q) return true;
      return (
        s.textJa.toLowerCase().includes(q) ||
        s.readingKana.toLowerCase().includes(q) ||
        s.romaji.toLowerCase().includes(q) ||
        s.meaningVi.toLowerCase().includes(q) ||
        (s.grammarTitleJa ?? '').toLowerCase().includes(q)
      );
    });
  }, [data?.sentences, sentenceSearch, sentenceGrammarFilter]);

  const totalSentencePages = Math.max(1, Math.ceil(filteredSentences.length / SENTENCE_PAGE_SIZE));
  const pagedSentences = filteredSentences.slice(
    (sentencePage - 1) * SENTENCE_PAGE_SIZE,
    sentencePage * SENTENCE_PAGE_SIZE
  );

  useEffect(() => {
    setSentencePage(1);
  }, [sentenceSearch, sentenceGrammarFilter]);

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

              {/* Interactive Lesson Slideshow & Mini-Games Launcher */}
              <SakuraButton
                title="🎬 Trình chiếu bài học tương tác & Mini-Game"
                icon="play-circle"
                onPress={() => setShowSlideshow(true)}
                style={{ marginTop: 12, paddingVertical: 11 }}
              />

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

            {/* Lesson Study Guide & Important Caveats ("Nội dung cần lưu ý cho bài học") */}
            {(data.lesson.studyNotesVi || data.lesson.keyCaveats) && (
              <SakuraCard
                style={{
                  marginTop: 12,
                  padding: 14,
                  borderColor: theme.warning + '66',
                  backgroundColor: theme.card,
                }}
              >
                <Pressable
                  onPress={() => setNotesExpanded((v) => !v)}
                  style={styles.rowBetween}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <View style={[styles.notesIconBadge, { backgroundColor: theme.warningSoft }]}>
                      <Ionicons name="bulb" size={16} color={theme.warning} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14.5, fontWeight: '900', color: theme.text }}>
                        📌 Trọng tâm & Nội dung cần lưu ý của bài học
                      </Text>
                      <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                        Mục tiêu, phân biệt mẫu dễ nhầm, lỗi người Việt hay mắc & mẹo ghi nhớ
                      </Text>
                    </View>
                  </View>
                  <Ionicons
                    name={notesExpanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={theme.textSecondary}
                  />
                </Pressable>

                {notesExpanded && (
                  <View style={{ marginTop: 10, gap: 10 }}>
                    {data.lesson.studyNotesVi && (
                      <Text style={{ fontSize: 13, color: theme.textSecondary, lineHeight: 19.5 }}>
                        {data.lesson.studyNotesVi}
                      </Text>
                    )}

                    {(data.lesson.keyCaveats?.objectives?.length ?? 0) > 0 && (
                      <View style={[styles.caveatSection, { backgroundColor: theme.secondarySoft }]}>
                        <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.secondary, marginBottom: 4 }}>
                          🎯 Mục tiêu cần nắm vững sau bài học
                        </Text>
                        {data.lesson.keyCaveats!.objectives!.map((obj, oi) => (
                          <Text key={oi} style={{ fontSize: 12.5, color: theme.text, lineHeight: 18.5, marginTop: 2 }}>
                            • {obj}
                          </Text>
                        ))}
                      </View>
                    )}

                    {(data.lesson.keyCaveats?.grammarComparisons?.length ?? 0) > 0 && (
                      <View style={[styles.caveatSection, { backgroundColor: theme.primarySoft }]}>
                        <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.primary, marginBottom: 4 }}>
                          ⚖️ Phân biệt các mẫu dễ nhầm trong bài
                        </Text>
                        {data.lesson.keyCaveats!.grammarComparisons!.map((cmp, ci) => (
                          <View key={ci} style={{ marginTop: ci > 0 ? 6 : 2 }}>
                            <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.text }}>
                              ▸ {cmp.pair}
                            </Text>
                            <Text style={{ fontSize: 12, color: theme.textSecondary, lineHeight: 17.5, marginTop: 1 }}>
                              {cmp.differenceVi}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}

                    {(data.lesson.keyCaveats?.commonMistakes?.length ?? 0) > 0 && (
                      <View style={[styles.caveatSection, { backgroundColor: theme.warningSoft }]}>
                        <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.warning, marginBottom: 4 }}>
                          ⚠️ Lỗi sai thường gặp & Cách khắc phục
                        </Text>
                        {data.lesson.keyCaveats!.commonMistakes!.map((m, mi) => (
                          <View
                            key={mi}
                            style={{
                              marginTop: mi > 0 ? 7 : 2,
                              paddingTop: mi > 0 ? 7 : 0,
                              borderTopWidth: mi > 0 ? 1 : 0,
                              borderTopColor: theme.warning + '33',
                            }}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.danger }}>
                              ❌ {m.wrongVi}
                            </Text>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.success, marginTop: 2 }}>
                              ✅ {m.rightVi}
                            </Text>
                            <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 2, lineHeight: 16.5 }}>
                              → {m.reasonVi}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}

                    {(data.lesson.keyCaveats?.studyTips?.length ?? 0) > 0 && (
                      <View style={[styles.caveatSection, { backgroundColor: theme.successSoft }]}>
                        <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.success, marginBottom: 4 }}>
                          ✨ Mẹo ghi nhớ & Ứng dụng thực tế
                        </Text>
                        {data.lesson.keyCaveats!.studyTips!.map((tip, ti) => (
                          <Text key={ti} style={{ fontSize: 12.5, color: theme.text, lineHeight: 18.5, marginTop: 2 }}>
                            ✓ {tip}
                          </Text>
                        ))}
                      </View>
                    )}
                  </View>
                )}
              </SakuraCard>
            )}

            {/* 5 Clean Section Tabs */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginBottom: 10 }}>
              {(
                [
                  { k: 'grammar', l: `🧩 Ngữ pháp (${data.grammar.length})` },
                  { k: 'readings', l: `📖 Đọc hiểu (${data.readings?.length ?? 0})` },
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
                {data.grammar.length >= 5 && (
                  <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                    <Ionicons name="search" size={15} color={theme.textMuted} />
                    <TextInput
                      value={grammarSearch}
                      onChangeText={setGrammarSearch}
                      placeholder={`Tìm nhanh trong ${data.grammar.length} mẫu ngữ pháp của bài...`}
                      placeholderTextColor={theme.textMuted}
                      style={{ flex: 1, fontSize: 13, color: theme.text, paddingVertical: 4 }}
                    />
                    {grammarSearch.length > 0 && (
                      <Pressable onPress={() => setGrammarSearch('')} hitSlop={8}>
                        <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                      </Pressable>
                    )}
                  </View>
                )}

                {filteredGrammar.length === 0 ? (
                  <SakuraCard>
                    <Text style={{ color: theme.textMuted }}>
                      {grammarSearch.trim()
                        ? 'Không tìm thấy mẫu ngữ pháp khớp từ khóa trong bài học này.'
                        : 'Bài học này chưa có mẫu ngữ pháp gán riêng.'}
                    </Text>
                  </SakuraCard>
                ) : (
                  filteredGrammar.map((g, idx) => (
                    <SakuraCard key={g.id} style={{ marginBottom: 12, padding: 14 }}>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.orderTag, { backgroundColor: theme.primarySoft, color: theme.primary }]}>
                          Mẫu {idx + 1}/{filteredGrammar.length} · {g.ruleCount} quy tắc ghép từ
                        </Text>
                        <Pressable onPress={() => router.push(`/grammar/${g.id}`)}>
                          <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary }}>
                            Xem chi tiết →
                          </Text>
                        </Pressable>
                      </View>

                      <Text style={{ fontSize: 20, fontWeight: '900', color: theme.text, marginTop: 6 }}>
                        {g.title_ja}
                      </Text>
                      {vis.showRomaji && (
                        <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 1 }}>{g.title_romaji}</Text>
                      )}
                      <Text style={{ fontSize: 14.5, fontWeight: '800', color: theme.primary, marginTop: 2 }}>
                        {g.meaning_vi}
                      </Text>

                      {/* Formula chips from grammar_patterns */}
                      {g.patterns.length > 0 && (
                        <View style={[styles.formulaBox, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}>
                          {g.patterns.map((p, pi) => (
                            <View key={pi} style={{ marginBottom: pi < g.patterns.length - 1 ? 5 : 0 }}>
                              <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.secondary }}>
                                📐 {p.formulaJa}
                              </Text>
                              <Text style={{ fontSize: 12, color: theme.textSecondary }}>{p.formulaVi}</Text>
                              {p.notesVi && (
                                <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 1 }}>
                                  ↳ {p.notesVi}
                                </Text>
                              )}
                            </View>
                          ))}
                        </View>
                      )}

                      {/* Detailed explanation */}
                      <Text style={{ fontSize: 13, color: theme.text, marginTop: 8, lineHeight: 19.5 }}>
                        {g.detailed_explanation_vi || g.summary_vi}
                      </Text>

                      {/* Nuance & Comparison */}
                      {g.nuance_vi && (
                        <View style={[styles.detailMiniBox, { backgroundColor: theme.secondarySoft }]}>
                          <Text style={{ fontSize: 11.5, fontWeight: '900', color: theme.secondary }}>
                            💡 Sắc thái & Phân biệt:
                          </Text>
                          <Text style={{ fontSize: 12.5, color: theme.text, marginTop: 2, lineHeight: 18 }}>
                            {g.nuance_vi}
                          </Text>
                        </View>
                      )}

                      {/* Following Clause Rule */}
                      {g.following_clause_rule_vi && (
                        <View style={[styles.detailMiniBox, { backgroundColor: theme.bgSoft }]}>
                          <Text style={{ fontSize: 11.5, fontWeight: '900', color: theme.textSecondary }}>
                            📌 Cấu trúc vế sau:
                          </Text>
                          <Text style={{ fontSize: 12.5, color: theme.text, marginTop: 2, lineHeight: 18 }}>
                            {g.following_clause_rule_vi}
                          </Text>
                        </View>
                      )}

                      {/* Important Exceptions & Caveats */}
                      {g.exceptions_vi && (
                        <View style={[styles.detailMiniBox, { backgroundColor: theme.warningSoft }]}>
                          <Text style={{ fontSize: 11.5, fontWeight: '900', color: theme.warning }}>
                            ⚠️ Ngoại lệ & Lưu ý quan trọng:
                          </Text>
                          <Text style={{ fontSize: 12.5, color: theme.text, marginTop: 2, lineHeight: 18 }}>
                            {g.exceptions_vi}
                          </Text>
                        </View>
                      )}

                      {/* Official examples from grammar_examples */}
                      {g.examples.length > 0 && (
                        <View style={{ marginTop: 10, gap: 6 }}>
                          {g.examples.slice(0, 4).map((ex, ei) => (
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
                          {g.examples.length > 4 && (
                            <Pressable
                              onPress={() => {
                                setSentenceGrammarFilter(g.id);
                                setActiveTab('sentences');
                              }}
                              style={{ alignSelf: 'flex-start', paddingVertical: 3 }}
                            >
                              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary }}>
                                +{g.examples.length - 4} câu ví dụ khác cho mẫu này → Xem trong tab Câu ví dụ
                              </Text>
                            </Pressable>
                          )}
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
                <VisibilityToggleBar />
                <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <Ionicons name="search" size={15} color={theme.textMuted} />
                  <TextInput
                    value={sentenceSearch}
                    onChangeText={setSentenceSearch}
                    placeholder={`Tìm trong ${data.sentences.length} câu ví dụ (tiếng Nhật, Kana, nghĩa Việt)...`}
                    placeholderTextColor={theme.textMuted}
                    style={{ flex: 1, fontSize: 13, color: theme.text, paddingVertical: 4 }}
                  />
                  {sentenceSearch.length > 0 && (
                    <Pressable onPress={() => setSentenceSearch('')} hitSlop={8}>
                      <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                    </Pressable>
                  )}
                </View>

                {sentenceGrammarOptions.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                    <Pressable
                      onPress={() => setSentenceGrammarFilter('ALL')}
                      style={[
                        styles.posFilterPill,
                        {
                          backgroundColor: sentenceGrammarFilter === 'ALL' ? theme.secondary : theme.bgSoft,
                          borderColor: sentenceGrammarFilter === 'ALL' ? theme.secondary : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '800',
                          color: sentenceGrammarFilter === 'ALL' ? '#FFF' : theme.text,
                        }}
                      >
                        Tất cả ({data.sentences.length})
                      </Text>
                    </Pressable>
                    {sentenceGrammarOptions.map((opt) => {
                      const active = sentenceGrammarFilter === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => setSentenceGrammarFilter(opt.id)}
                          style={[
                            styles.posFilterPill,
                            {
                              backgroundColor: active ? theme.primary : theme.bgSoft,
                              borderColor: active ? theme.primary : theme.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFF' : theme.text }}>
                            {opt.titleJa} ({opt.count})
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}

                {pagedSentences.length === 0 ? (
                  <SakuraCard>
                    <Text style={{ color: theme.textMuted }}>
                      {sentenceSearch.trim() || sentenceGrammarFilter !== 'ALL'
                        ? 'Không tìm thấy câu ví dụ khớp bộ lọc.'
                        : 'Chưa có câu ví dụ cho bài học này.'}
                    </Text>
                  </SakuraCard>
                ) : (
                  <>
                    {pagedSentences.map((s) => (
                      <SakuraCard key={s.id} style={{ marginBottom: 9, padding: 13 }}>
                        {s.grammarTitleJa && (
                          <Pressable
                            onPress={() => s.grammarId && router.push(`/grammar/${s.grammarId}`)}
                            style={{ alignSelf: 'flex-start', marginBottom: 4 }}
                          >
                            <Text style={{ fontSize: 11.5, fontWeight: '900', color: theme.secondary }}>
                              🧩 Mẫu: {s.grammarTitleJa} →
                            </Text>
                          </Pressable>
                        )}
                        <View style={styles.rowBetween}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 16.5, fontWeight: '900', color: theme.text }}>{s.textJa}</Text>
                            {vis.showHiragana && (
                              <Text style={{ fontSize: 12.5, color: theme.primary, marginTop: 2 }}>{s.readingKana}</Text>
                            )}
                            {vis.showRomaji && (
                              <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 1 }}>{s.romaji}</Text>
                            )}
                            {vis.showMeaningVi && (
                              <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.textSecondary, marginTop: 4 }}>
                                {s.meaningVi}
                              </Text>
                            )}
                          </View>
                          <SpeakButton text={s.textJa} size="sm" />
                        </View>
                      </SakuraCard>
                    ))}

                    {totalSentencePages > 1 && (
                      <View style={styles.pagerRow}>
                        <SakuraButton
                          title="← Trang trước"
                          variant="outline"
                          disabled={sentencePage <= 1}
                          onPress={() => setSentencePage((p) => Math.max(1, p - 1))}
                          style={{ paddingVertical: 7, paddingHorizontal: 12 }}
                        />
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.textSecondary }}>
                          Trang {sentencePage}/{totalSentencePages} ({filteredSentences.length} câu)
                        </Text>
                        <SakuraButton
                          title="Trang sau →"
                          variant="outline"
                          disabled={sentencePage >= totalSentencePages}
                          onPress={() => setSentencePage((p) => Math.min(totalSentencePages, p + 1))}
                          style={{ paddingVertical: 7, paddingHorizontal: 12 }}
                        />
                      </View>
                    )}
                  </>
                )}
              </View>
            )}

            {/* ==================== TAB 5: READING PASSAGES IN LESSON ==================== */}
            {activeTab === 'readings' && (
              <View>
                <VisibilityToggleBar />
                <Text style={{ fontSize: 12, color: theme.textMuted, marginBottom: 10 }}>
                  💡 Câu hỏi & đáp án hiển thị chính bằng tiếng Nhật. Bật/tắt Hiragana hoặc Tiếng Việt ngay ở thanh trên hoặc trong Cài đặt.
                </Text>
                {(data.readings?.length ?? 0) === 0 ? (
                  <SakuraCard>
                    <Text style={{ color: theme.textMuted }}>Bài học này chưa có bài đọc hiểu riêng.</Text>
                  </SakuraCard>
                ) : (
                  (data.readings ?? []).map((rp, rIdx) => (
                    <ReadingPassageCard
                      key={rp.id}
                      passage={{ ...rp, jlptCode: data.lesson.jlptCode }}
                      indexLabel={`Bài đọc ${rIdx + 1}/${data.readings?.length ?? 0}`}
                    />
                  ))
                )}
              </View>
            )}

            {/* Interactive Lesson Discussion & Notes */}
            <EntityCommentsSection
              targetType="lesson"
              targetId={data.lesson.id}
              targetLabel={`${data.lesson.code} — ${data.lesson.titleVi}`}
            />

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
            {/* Interactive Lesson Slideshow Modal */}
            <LessonSlideshowModal
              visible={showSlideshow}
              onClose={() => setShowSlideshow(false)}
              data={data}
            />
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
  notesIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caveatSection: {
    padding: 10,
    borderRadius: 10,
  },
  detailMiniBox: {
    marginTop: 8,
    padding: 9,
    borderRadius: 10,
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
