import { Ionicons } from '@expo/vector-icons';
import {
  getFormMetadata,
  POS_COLORS,
  validateGrammarVocabExercise,
  type ConjugationFormCode,
  type GrammarCompatibilityRule,
  type GrammarExerciseCheckResult,
  type GrammarItem,
  type JlptCode,
  type VocabularyItem,
} from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { EntityCommentsSection } from '../../community/components/EntityCommentsSection';
import { FuriganaText } from '../../../components/FuriganaText';
import { JlptBadge, PosBadge } from '../../../components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SectionHeader,
  SpeakButton,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface CompatibleEntry {
  vocabulary: {
    id: number;
    kanji: string | null;
    hiragana: string;
    romaji: string;
    primaryMeaningVi: string;
    wordTypeCode: string;
    wordTypeNameVi: string;
    verbGroupNumber: number | null;
    jlptCode: string;
    lessonId?: number | null;
    lessonNumber?: number | null;
  };
  rule: {
    id: number;
    requiredConjugation: string;
    prefixJa?: string;
    suffixJa: string;
    suffixKana?: string;
    followingClauseType?: string;
    transformationRuleVi: string;
    followingClauseHintVi: string;
  };
  expectedConjugatedKanji: string;
  expectedSegmentKanji: string;
}

interface AiExampleItem {
  sentenceJa: string;
  readingKana: string;
  romaji: string;
  meaningVi: string;
  naturalnessNoteVi: string;
  containsTargetWord?: boolean;
  matchedTargetSegment?: string;
  breakdown: Array<{ part: string; explanationVi: string }>;
}

interface AiExampleResult {
  isOfficial: false;
  provider: string;
  targetSegmentJa?: string;
  conjugationSummaryVi: string;
  examples: AiExampleItem[];
  referenceExamples?: AiExampleItem[];
}

type PosSubFilter = 'ALL' | 'verb_g1' | 'verb_g2' | 'verb_g3' | 'noun' | 'adj_i' | 'adj_na';
const JLPT_SCOPES: Array<'ALL' | JlptCode> = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];

function getPosHex(wordTypeCode: string): string {
  return (POS_COLORS as Record<string, { hex: string }>)[wordTypeCode]?.hex ?? '#6B7280';
}

function getCompactPosLabel(wordTypeCode: string, verbGroupNumber: number | null): string {
  if (wordTypeCode === 'verb_group1' || verbGroupNumber === 1) return 'Đ.từ N1';
  if (wordTypeCode === 'verb_group2' || verbGroupNumber === 2) return 'Đ.từ N2';
  if (wordTypeCode === 'verb_group3' || verbGroupNumber === 3) return 'Đ.từ N3';
  if (wordTypeCode === 'noun_suru') return 'D.từ する';
  if (wordTypeCode.startsWith('noun_')) return 'Danh từ';
  if (wordTypeCode === 'adj_i') return 'T.từ い';
  if (wordTypeCode === 'adj_na') return 'T.từ な';
  return 'Từ loại';
}

export default function GrammarDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);
  const phraseInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Inline compatible-vocabulary conjugation practice state
  const [vocabJlpt, setVocabJlpt] = useState<'ALL' | JlptCode>('ALL');
  const [posFilter, setPosFilter] = useState<PosSubFilter>('ALL');
  const [vocabSearch, setVocabSearch] = useState('');
  const [selectedVocabId, setSelectedVocabId] = useState<number | null>(null);
  const [completedVocabIds, setCompletedVocabIds] = useState<Record<number, boolean>>({});
  const [userPhrase, setUserPhrase] = useState('');
  const [userFullSentence, setUserFullSentence] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<{ result: GrammarExerciseCheckResult; xpEarned: number } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiExamples, setAiExamples] = useState<AiExampleResult | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['grammar-detail', id],
    queryFn: () =>
      apiRequest<{
        grammar: {
          id: number;
          slug: string;
          titleJa: string;
          titleRomaji: string;
          meaningVi: string;
          meaningEn: string;
          jlptCode: string;
          lessonId?: number | null;
          lessonNumber?: number | null;
          summaryVi: string;
          detailedExplanationVi: string;
          nuanceVi: string | null;
          followingClauseRuleVi: string;
          exceptionsVi: string | null;
          patterns: Array<{ id: number; formulaJa: string; formulaVi: string; notesVi?: string }>;
          compatibilityRules: Array<{
            id: number;
            wordTypeCode: string;
            requiredConjugation: string;
            transformationRuleVi: string;
            exampleBaseJa?: string;
            exampleTransformedJa?: string;
          }>;
        };
        examples: Array<{
          id: number;
          textJa: string;
          readingKana: string;
          romaji: string;
          meaningVi: string;
          explanationVi: string;
          tokens: Array<{ token_order: number; surface_ja: string; word_type_code: string; grammatical_role_vi: string; is_grammar_target: number }>;
        }>;
      }>(`/grammar/${id}`),
  });

  const g = data?.grammar;

  // Fetch strictly compatible vocabulary for THIS grammar pattern
  const compatQuery = useQuery({
    queryKey: ['grammar-detail-compat', id, vocabJlpt],
    enabled: Boolean(id),
    queryFn: () => {
      const qs = new URLSearchParams({ limit: '160' });
      if (vocabJlpt !== 'ALL') qs.set('jlpt', vocabJlpt);
      return apiRequest<{
        grammarId: number;
        grammarTitleJa: string;
        grammarMeaningVi: string;
        totalCompatible: number;
        items: CompatibleEntry[];
      }>(`/grammar/${id}/compatible-vocabulary?${qs.toString()}`);
    },
  });

  // Dynamic POS buckets from compatible items
  const posBuckets = useMemo(() => {
    const items = compatQuery.data?.items ?? [];
    const counts: Record<PosSubFilter, number> = {
      ALL: items.length,
      verb_g1: 0,
      verb_g2: 0,
      verb_g3: 0,
      noun: 0,
      adj_i: 0,
      adj_na: 0,
    };
    for (const it of items) {
      const wt = it.vocabulary.wordTypeCode;
      const vg = it.vocabulary.verbGroupNumber;
      if (wt === 'verb_group1' || vg === 1) counts.verb_g1++;
      else if (wt === 'verb_group2' || vg === 2) counts.verb_g2++;
      else if (wt === 'verb_group3' || vg === 3) counts.verb_g3++;
      else if (wt.startsWith('noun_')) counts.noun++;
      else if (wt === 'adj_i') counts.adj_i++;
      else if (wt === 'adj_na') counts.adj_na++;
    }
    return [
      { key: 'ALL' as PosSubFilter, label: 'Tất cả', color: theme.secondary, count: counts.ALL },
      { key: 'verb_g1' as PosSubFilter, label: 'Đ.từ N1', color: getPosHex('verb_group1'), count: counts.verb_g1 },
      { key: 'verb_g2' as PosSubFilter, label: 'Đ.từ N2', color: getPosHex('verb_group2'), count: counts.verb_g2 },
      { key: 'verb_g3' as PosSubFilter, label: 'Đ.từ N3', color: getPosHex('verb_group3'), count: counts.verb_g3 },
      { key: 'noun' as PosSubFilter, label: 'Danh từ', color: getPosHex('noun_common'), count: counts.noun },
      { key: 'adj_i' as PosSubFilter, label: 'Tính từ い', color: getPosHex('adj_i'), count: counts.adj_i },
      { key: 'adj_na' as PosSubFilter, label: 'Tính từ な', color: getPosHex('adj_na'), count: counts.adj_na },
    ].filter((b) => b.key === 'ALL' || b.count > 0);
  }, [compatQuery.data, theme.secondary]);

  useEffect(() => {
    if (posFilter !== 'ALL' && !posBuckets.some((b) => b.key === posFilter)) {
      setPosFilter('ALL');
    }
  }, [posBuckets, posFilter]);

  const filteredCompatible = useMemo(() => {
    const items = compatQuery.data?.items ?? [];
    const q = vocabSearch.trim().toLowerCase();
    return items.filter((item) => {
      const wt = item.vocabulary.wordTypeCode;
      const vg = item.vocabulary.verbGroupNumber;
      if (posFilter === 'verb_g1' && wt !== 'verb_group1' && vg !== 1) return false;
      if (posFilter === 'verb_g2' && wt !== 'verb_group2' && vg !== 2) return false;
      if (posFilter === 'verb_g3' && wt !== 'verb_group3' && vg !== 3) return false;
      if (posFilter === 'noun' && !wt.startsWith('noun_')) return false;
      if (posFilter === 'adj_i' && wt !== 'adj_i') return false;
      if (posFilter === 'adj_na' && wt !== 'adj_na') return false;
      if (!q) return true;
      return (
        (item.vocabulary.kanji ?? '').toLowerCase().includes(q) ||
        item.vocabulary.hiragana.toLowerCase().includes(q) ||
        item.vocabulary.romaji.toLowerCase().includes(q) ||
        item.vocabulary.primaryMeaningVi.toLowerCase().includes(q)
      );
    });
  }, [compatQuery.data, posFilter, vocabSearch]);

  useEffect(() => {
    if (filteredCompatible.length === 0) {
      setSelectedVocabId(null);
      return;
    }
    if (!selectedVocabId || !filteredCompatible.some((i) => i.vocabulary.id === selectedVocabId)) {
      setSelectedVocabId(filteredCompatible[0]!.vocabulary.id);
    }
  }, [filteredCompatible, selectedVocabId]);

  const currentMatch = filteredCompatible.find((c) => c.vocabulary.id === selectedVocabId) ?? null;
  const completedCount = Object.keys(completedVocabIds).length;

  const resetAttempt = () => {
    setUserPhrase('');
    setUserFullSentence('');
    setShowHint(false);
    setCheckResult(null);
    setAiExamples(null);
    setAiError(null);
  };

  const handleSelectVocab = (vid: number) => {
    setSelectedVocabId(vid);
    resetAttempt();
  };

  const handleNextVocab = () => {
    if (filteredCompatible.length <= 1) return;
    const curIdx = filteredCompatible.findIndex((c) => c.vocabulary.id === selectedVocabId);
    const next = filteredCompatible[(curIdx + 1) % filteredCompatible.length]!;
    handleSelectVocab(next.vocabulary.id);
    setTimeout(() => phraseInputRef.current?.focus(), 60);
  };

  const handleRandomVocab = () => {
    if (filteredCompatible.length === 0) return;
    const uncompleted = filteredCompatible.filter(
      (c) => c.vocabulary.id !== selectedVocabId && !completedVocabIds[c.vocabulary.id]
    );
    const pool =
      uncompleted.length > 0
        ? uncompleted
        : filteredCompatible.filter((c) => c.vocabulary.id !== selectedVocabId);
    const picked = pool[Math.floor(Math.random() * pool.length)] ?? filteredCompatible[0]!;
    handleSelectVocab(picked.vocabulary.id);
    setTimeout(() => phraseInputRef.current?.focus(), 60);
  };

  const handleCheckConjugation = async () => {
    if (!g || !currentMatch || (!userPhrase.trim() && !userFullSentence.trim())) return;
    setChecking(true);
    try {
      const res = await apiRequest<{ result: GrammarExerciseCheckResult; xpEarned: number }>(
        `/grammar/${g.id}/check-exercise`,
        {
          method: 'POST',
          body: {
            vocabularyId: currentMatch.vocabulary.id,
            userConjugatedInput: userPhrase.trim(),
            userFullSentence: userFullSentence.trim() || undefined,
          },
        }
      );
      setCheckResult(res);
      if (res.result.overallPassed) {
        setCompletedVocabIds((prev) => ({ ...prev, [currentMatch.vocabulary.id]: true }));
      }
    } catch {
      // Offline / local deterministic fallback using shared @sakura/shared engine
      const localGrammar: GrammarItem = {
        id: g.id,
        slug: g.slug || 'grammar',
        titleJa: g.titleJa,
        titleRomaji: g.titleRomaji,
        meaningVi: g.meaningVi,
        meaningEn: g.meaningEn,
        jlptCode: (g.jlptCode as JlptCode) || 'N5',
        lessonId: null,
        summaryVi: g.summaryVi,
        detailedExplanationVi: g.detailedExplanationVi,
        followingClauseRuleVi: g.followingClauseRuleVi,
        patterns: [],
        compatibilityRules: [],
      };
      const localRule: GrammarCompatibilityRule = {
        id: currentMatch.rule.id,
        grammarId: g.id,
        wordTypeCode: currentMatch.vocabulary.wordTypeCode as GrammarCompatibilityRule['wordTypeCode'],
        verbGroupCode:
          currentMatch.vocabulary.verbGroupNumber === 1
            ? 'group1'
            : currentMatch.vocabulary.verbGroupNumber === 2
              ? 'group2'
              : currentMatch.vocabulary.verbGroupNumber === 3
                ? 'group3'
                : null,
        requiredConjugation: currentMatch.rule.requiredConjugation as GrammarCompatibilityRule['requiredConjugation'],
        prefixJa: currentMatch.rule.prefixJa ?? '',
        suffixJa: currentMatch.rule.suffixJa,
        suffixKana: currentMatch.rule.suffixKana ?? currentMatch.rule.suffixJa,
        requiredTag: null,
        excludedTag: null,
        transitivityFilter: 'any',
        followingClauseType:
          (currentMatch.rule.followingClauseType as GrammarCompatibilityRule['followingClauseType']) ??
          (currentMatch.rule.suffixJa === 'あとで' ? 'after_action' : 'sentence_end'),
        followingClauseHintVi: currentMatch.rule.followingClauseHintVi,
        transformationRuleVi: currentMatch.rule.transformationRuleVi,
      };
      const localVocab: VocabularyItem = {
        id: currentMatch.vocabulary.id,
        canonicalKey: currentMatch.vocabulary.hiragana,
        kanji: currentMatch.vocabulary.kanji,
        hiragana: currentMatch.vocabulary.hiragana,
        katakana: null,
        romaji: currentMatch.vocabulary.romaji,
        hanViet: null,
        primaryMeaningVi: currentMatch.vocabulary.primaryMeaningVi,
        primaryMeaningEn: '',
        wordTypeCode: currentMatch.vocabulary.wordTypeCode as VocabularyItem['wordTypeCode'],
        wordTypeNameVi: currentMatch.vocabulary.wordTypeNameVi,
        wordParentCategory: currentMatch.vocabulary.wordTypeCode.startsWith('verb_')
          ? 'verb'
          : currentMatch.vocabulary.wordTypeCode.startsWith('adj_')
            ? 'adjective'
            : 'noun',
        verbGroupCode: localRule.verbGroupCode,
        verbGroupNumber: currentMatch.vocabulary.verbGroupNumber,
        transitivity: 'none',
        jlptCode: (currentMatch.vocabulary.jlptCode as JlptCode) || 'N5',
        lessonId: null,
        tags: [],
      };
      const localResult = validateGrammarVocabExercise({
        grammar: localGrammar,
        rule: localRule,
        vocabulary: localVocab,
        userConjugatedInput: userPhrase.trim(),
        userFullSentence: userFullSentence.trim() || undefined,
      });
      setCheckResult({ result: localResult, xpEarned: 0 });
      if (localResult.overallPassed) {
        setCompletedVocabIds((prev) => ({ ...prev, [currentMatch.vocabulary.id]: true }));
      }
    } finally {
      setChecking(false);
    }
  };

  const handleGenerateAi = async () => {
    if (!g || !currentMatch) return;
    if (!accessToken) {
      sakuraAlert.confirm(
        'Đăng nhập để dùng AI Sakura Sensei',
        'Đăng nhập tài khoản Sakura miễn phí để AI tạo câu ví dụ chuẩn mẫu ngữ pháp và giải thích từng thành phần.',
        () => router.push('/(auth)/login'),
        { primaryLabel: 'Đăng nhập ngay', secondaryLabel: 'Để sau' }
      );
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiRequest<{ data: AiExampleResult }>('/ai/generate-example', {
        method: 'POST',
        body: {
          grammarId: g.id,
          vocabularyId: currentMatch.vocabulary.id,
          jlptCode: g.jlptCode,
        },
      });
      setAiExamples(res.data);
    } catch (e) {
      const msg = (e as Error).message;
      setAiError(msg);
      sakuraAlert.error('AI Sakura Sensei chưa thể tạo ví dụ', msg);
    } finally {
      setAiLoading(false);
    }
  };

  const requiredFormMeta = currentMatch
    ? getFormMetadata(currentMatch.rule.requiredConjugation as ConjugationFormCode)
    : null;

  return (
    <SakuraScreen maxWidth={1020}>
      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} onRetry={() => refetch()}>
        {g && (
          <>
            {/* 1. Grammar Overview Card */}
            <SakuraCard>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 }}>
                  <JlptBadge level={g.jlptCode} />
                  {g.lessonId && g.lessonNumber && (
                    <Pressable
                      onPress={() => router.push(`/lessons/detail/${g.lessonId}`)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor: theme.secondarySoft,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary }}>
                        📚 Bài {g.lessonNumber} ({g.jlptCode}) →
                      </Text>
                    </Pressable>
                  )}
                </View>
                <SpeakButton text={g.titleJa.replace(/[～〜N/]/g, '')} size="sm" />
              </View>
              <Text style={[styles.titleJa, { color: theme.text }]}>{g.titleJa}</Text>
              <Text style={{ fontSize: 13.5, color: theme.textMuted }}>{g.titleRomaji}</Text>
              <Text style={[styles.meaning, { color: theme.primary }]}>{g.meaningVi}</Text>
              <Text style={{ fontSize: 14, color: theme.textSecondary, marginTop: 8, lineHeight: 21 }}>
                {g.detailedExplanationVi}
              </Text>

              {g.nuanceVi && (
                <View style={[styles.infoBox, { backgroundColor: theme.primarySoft }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.primary }}>
                    💡 Sắc thái & Phân biệt:
                  </Text>
                  <Text style={{ fontSize: 13, color: theme.text, marginTop: 3, lineHeight: 19 }}>
                    {g.nuanceVi}
                  </Text>
                </View>
              )}

              <View style={[styles.infoBox, { backgroundColor: theme.secondarySoft }]}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.secondary }}>📌 Cấu trúc vế sau:</Text>
                <Text style={{ fontSize: 13, color: theme.text, marginTop: 3, lineHeight: 19 }}>
                  {g.followingClauseRuleVi}
                </Text>
              </View>

              {g.exceptionsVi && (
                <View style={[styles.infoBox, { backgroundColor: theme.warningSoft }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.warning }}>
                    ⚠️ Ngoại lệ & Lưu ý quan trọng:
                  </Text>
                  <Text style={{ fontSize: 13, color: theme.text, marginTop: 3, lineHeight: 19 }}>
                    {g.exceptionsVi}
                  </Text>
                </View>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
                <SakuraButton
                  title="Luyện Viết Câu & Sửa Lỗi AI"
                  icon="create-outline"
                  onPress={() => router.push(`/practice/writing?grammarId=${g.id}&jlpt=${g.jlptCode}`)}
                  style={{ flex: 1, minWidth: 190 }}
                />
                <SakuraButton
                  title="Mở Studio Ghép Từ Đầy Đủ"
                  icon="git-merge"
                  variant="outline"
                  onPress={() => router.push(`/practice/grammar-vocab?grammarId=${g.id}&jlpt=${g.jlptCode}`)}
                  style={{ flex: 1, minWidth: 190 }}
                />
              </View>
            </SakuraCard>

            {/* 2. INLINE VOCABULARY CONJUGATION PRACTICE FOR THIS EXACT GRAMMAR */}
            <SectionHeader
              title="Thực hành chia từ vựng cho ngữ pháp này"
              subtitle={`Chỉ lọc các từ vựng tương thích quy tắc của 「${g.titleJa}」 để bạn tự chia thể và ghép câu ngay tại đây`}
            />

            <SakuraCard style={{ borderColor: theme.primary, borderWidth: 1.5 }}>
              {/* Top header + session mastery badge */}
              <View style={styles.practiceHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <Ionicons name="sparkles" size={16} color={theme.primary} />
                  <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.primary }}>
                    {compatQuery.data?.totalCompatible ?? filteredCompatible.length} từ vựng tương thích
                  </Text>
                </View>
                <View style={[styles.donePill, { backgroundColor: theme.successSoft }]}>
                  <Ionicons name="checkmark-circle" size={14} color={theme.success} />
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.success }}>
                    Đã chia đúng: {completedCount}
                  </Text>
                </View>
              </View>

              {/* JLPT scope filter */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
                {JLPT_SCOPES.map((lv) => (
                  <SakuraChip
                    key={lv}
                    label={lv === 'ALL' ? 'Mọi cấp độ' : lv}
                    active={vocabJlpt === lv}
                    onPress={() => {
                      setVocabJlpt(lv);
                      resetAttempt();
                    }}
                  />
                ))}
              </ScrollView>

              {/* POS sub-filter (dynamic to compatible rules) + search */}
              {posBuckets.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 2 }}>
                  {posBuckets.map((b) => (
                    <SakuraChip
                      key={b.key}
                      label={`${b.label} (${b.count})`}
                      active={posFilter === b.key}
                      color={b.color}
                      onPress={() => {
                        setPosFilter(b.key);
                        resetAttempt();
                      }}
                    />
                  ))}
                </ScrollView>
              )}

              <View style={[styles.searchBox, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong }]}>
                <Ionicons name="search" size={15} color={theme.textMuted} />
                <TextInput
                  value={vocabSearch}
                  onChangeText={setVocabSearch}
                  placeholder="Tìm từ tương thích (VD: 食べる, 行く, 仕事, ăn...)"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.searchInput, { color: theme.text }]}
                />
                {vocabSearch.length > 0 && (
                  <Pressable onPress={() => setVocabSearch('')}>
                    <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                  </Pressable>
                )}
              </View>

              <SakuraStateView
                loading={compatQuery.isLoading}
                error={compatQuery.error ? (compatQuery.error as Error).message : null}
                empty={!compatQuery.isLoading && filteredCompatible.length === 0}
                emptyTitle="Chưa có từ vựng tương thích khớp bộ lọc"
                emptySubtitle="Hãy chuyển bộ lọc cấp độ JLPT về 'Mọi cấp độ' hoặc xóa từ khóa tìm kiếm."
                onRetry={() => compatQuery.refetch()}
              >
                {/* Horizontal strip of compatible vocabulary chips */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.vocabStrip}
                  style={{ marginTop: 10 }}
                >
                  {filteredCompatible.slice(0, 40).map((entry) => {
                    const active = entry.vocabulary.id === selectedVocabId;
                    const done = Boolean(completedVocabIds[entry.vocabulary.id]);
                    const posColor = getPosHex(entry.vocabulary.wordTypeCode);
                    return (
                      <Pressable
                        key={entry.vocabulary.id}
                        onPress={() => handleSelectVocab(entry.vocabulary.id)}
                        style={[
                          styles.vocabTile,
                          {
                            backgroundColor: active ? theme.primarySoft : theme.cardElevated,
                            borderColor: active ? theme.primary : done ? theme.success : theme.border,
                          },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <View style={[styles.posDot, { backgroundColor: posColor }]} />
                          <Text style={{ fontSize: 15, fontWeight: '900', color: active ? theme.primaryDark : theme.text }}>
                            {entry.vocabulary.kanji || entry.vocabulary.hiragana}
                          </Text>
                          {done && <Ionicons name="checkmark-circle" size={14} color={theme.success} />}
                        </View>
                        <Text numberOfLines={1} style={{ fontSize: 11, color: theme.textSecondary, marginTop: 2, maxWidth: 120 }}>
                          {entry.vocabulary.primaryMeaningVi}
                        </Text>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: posColor, marginTop: 1 }}>
                          {getCompactPosLabel(entry.vocabulary.wordTypeCode, entry.vocabulary.verbGroupNumber)} · {entry.vocabulary.jlptCode}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {/* Active Word Conjugation Exercise Box */}
                {currentMatch && (
                  <View style={[styles.exerciseBox, { backgroundColor: theme.bgSoft, borderColor: theme.borderStrong }]}>
                    {/* Base word card */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <PosBadge wordTypeCode={currentMatch.vocabulary.wordTypeCode} />
                          <JlptBadge level={currentMatch.vocabulary.jlptCode} />
                          {requiredFormMeta && (
                            <View style={[styles.formTag, { backgroundColor: theme.secondarySoft }]}>
                              <Text style={{ fontSize: 11, fontWeight: '800', color: theme.secondary }}>
                                Yêu cầu: {requiredFormMeta.nameVi}
                                {currentMatch.rule.suffixJa ? ` + ${currentMatch.rule.suffixJa}` : ''}
                              </Text>
                            </View>
                          )}
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                          <Text style={{ fontSize: 26, fontWeight: '900', color: theme.text }}>
                            {currentMatch.vocabulary.kanji || currentMatch.vocabulary.hiragana}
                          </Text>
                          {currentMatch.vocabulary.kanji && (
                            <Text style={{ fontSize: 14.5, fontWeight: '700', color: theme.primary }}>
                              ({currentMatch.vocabulary.hiragana})
                            </Text>
                          )}
                        </View>
                        <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginTop: 2 }}>
                          Nghĩa: <Text style={{ fontWeight: '800', color: theme.text }}>{currentMatch.vocabulary.primaryMeaningVi}</Text>
                        </Text>
                      </View>
                      <SpeakButton text={currentMatch.vocabulary.kanji || currentMatch.vocabulary.hiragana} size="sm" />
                    </View>

                    {/* Input 1: Full conjugated word + grammar suffix */}
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.text, marginTop: 12 }}>
                      1. Nhập dạng chia thể kèm mẫu ngữ pháp ({g.titleJa}):
                    </Text>
                    <TextInput
                      ref={phraseInputRef}
                      value={userPhrase}
                      onChangeText={setUserPhrase}
                      onSubmitEditing={handleCheckConjugation}
                      returnKeyType="done"
                      placeholder={`VD: nhập đủ cả từ đã chia + ${currentMatch.rule.suffixJa || g.titleJa}...`}
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.input,
                        { backgroundColor: theme.card, borderColor: theme.borderStrong, color: theme.text },
                      ]}
                    />

                    {/* Input 2: Optional full sentence */}
                    <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginTop: 10 }}>
                      2. Tự đặt câu hoàn chỉnh (tuỳ chọn — {currentMatch.rule.followingClauseHintVi}):
                    </Text>
                    <TextInput
                      value={userFullSentence}
                      onChangeText={setUserFullSentence}
                      placeholder="Nhập câu hoàn chỉnh bằng tiếng Nhật để Sensei kiểm tra..."
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.input,
                        { backgroundColor: theme.card, borderColor: theme.border, color: theme.text, fontSize: 14 },
                      ]}
                    />

                    {/* Helper toggle & word navigation */}
                    <View style={styles.actionRow}>
                      <SakuraButton
                        title="Kiểm tra đáp án"
                        icon="checkmark-circle"
                        loading={checking}
                        disabled={!userPhrase.trim() && !userFullSentence.trim()}
                        onPress={handleCheckConjugation}
                        style={{ flex: 1, minWidth: 160 }}
                      />
                      <SakuraButton
                        title="Từ ngẫu nhiên"
                        icon="shuffle"
                        variant="secondary"
                        onPress={handleRandomVocab}
                        style={{ minWidth: 135 }}
                      />
                      <SakuraButton
                        title="Từ tiếp"
                        icon="arrow-forward"
                        variant="outline"
                        onPress={handleNextVocab}
                        style={{ minWidth: 110 }}
                      />
                    </View>

                    <View style={styles.secondaryActionRow}>
                      <Pressable
                        onPress={() => setShowHint((v) => !v)}
                        style={[styles.tinyBtn, { backgroundColor: theme.warningSoft, borderColor: theme.warning }]}
                      >
                        <Ionicons name="bulb-outline" size={14} color={theme.warning} />
                        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.text, marginLeft: 4 }}>
                          {showHint ? 'Ẩn gợi ý quy tắc' : 'Xem gợi ý quy tắc'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={handleGenerateAi}
                        disabled={aiLoading}
                        style={[styles.tinyBtn, { backgroundColor: theme.secondarySoft, borderColor: theme.secondary }]}
                      >
                        <Ionicons name="sparkles-outline" size={14} color={theme.secondary} />
                        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary, marginLeft: 4 }}>
                          {aiLoading ? 'AI đang tạo ví dụ...' : 'AI tạo ví dụ với từ này'}
                        </Text>
                      </Pressable>
                    </View>

                    {showHint && (
                      <View style={[styles.hintBox, { backgroundColor: theme.card, borderColor: theme.warning }]}>
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.warning }}>💡 Quy tắc áp dụng:</Text>
                        <Text style={{ fontSize: 13, color: theme.text, marginTop: 3 }}>
                          {currentMatch.rule.transformationRuleVi}
                        </Text>
                        <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 4 }}>
                          • Vế sau phù hợp: {currentMatch.rule.followingClauseHintVi}
                        </Text>
                        <Text style={{ fontSize: 12.5, color: theme.primary, fontWeight: '800', marginTop: 4 }}>
                          • Đáp án chuẩn: {currentMatch.expectedSegmentKanji}
                        </Text>
                      </View>
                    )}

                    {/* Check Result Feedback Box */}
                    {checkResult && (
                      <View
                        style={[
                          styles.resultBox,
                          {
                            backgroundColor: checkResult.result.overallPassed ? theme.successSoft : theme.dangerSoft,
                            borderColor: checkResult.result.overallPassed ? theme.success : theme.danger,
                          },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text, flex: 1 }}>
                            {checkResult.result.overallPassed
                              ? `🎉 Chính xác tuyệt đối! ${checkResult.xpEarned ? `(+${checkResult.xpEarned} XP)` : ''}`
                              : checkResult.result.isConjugationCorrect && !checkResult.result.isGrammarCorrect
                                ? '⚠️ Chia thể đúng, nhưng cần nhập đủ cả mẫu ngữ pháp!'
                                : '❌ Chưa chính xác — xem giải thích chi tiết'}
                          </Text>
                          <SpeakButton text={checkResult.result.expectedSegmentKanji} size="sm" />
                        </View>

                        <Text style={{ fontSize: 14, fontWeight: '900', color: theme.primaryDark, marginTop: 6 }}>
                          👉 Đáp án chuẩn: {checkResult.result.expectedSegmentKanji} ({checkResult.result.expectedSegmentKana})
                        </Text>

                        {checkResult.result.feedbackVi.map((fb, idx) => (
                          <Text key={idx} style={{ fontSize: 13, color: theme.text, marginTop: 4, lineHeight: 19 }}>
                            • {fb}
                          </Text>
                        ))}

                        {checkResult.result.sentenceEvaluation && (
                          <View
                            style={[
                              styles.sampleSentenceBox,
                              {
                                backgroundColor: theme.card,
                                borderColor:
                                  checkResult.result.sentenceEvaluation.status === 'excellent'
                                    ? theme.success
                                    : checkResult.result.sentenceEvaluation.status === 'good'
                                      ? theme.warning
                                      : theme.danger,
                              },
                            ]}
                          >
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                              <Text style={{ fontSize: 12, fontWeight: '900', color: theme.secondary, flex: 1 }}>
                                📝 Đánh giá câu tự đặt ({checkResult.result.sentenceEvaluation.score}/100)
                              </Text>
                              <SpeakButton text={checkResult.result.sentenceEvaluation.submittedSentence} size="sm" />
                            </View>
                            <Text style={{ fontSize: 14.5, fontWeight: '800', color: theme.text, marginTop: 4 }}>
                              「{checkResult.result.sentenceEvaluation.submittedSentence}」
                            </Text>
                            {checkResult.result.sentenceEvaluation.feedbackVi.map((line, si) => (
                              <Text key={`g-sf-${si}`} style={{ fontSize: 12, color: theme.text, marginTop: 3 }}>
                                {line}
                              </Text>
                            ))}
                            {checkResult.result.sentenceEvaluation.suggestionsVi.map((sug, sgi) => (
                              <Text key={`g-ss-${sgi}`} style={{ fontSize: 12, color: theme.primary, marginTop: 2 }}>
                                💡 {sug}
                              </Text>
                            ))}
                          </View>
                        )}

                        {checkResult.result.suggestedFullSentenceJa && (
                          <View style={[styles.sampleSentenceBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.secondary }}>
                                Câu hoàn chỉnh gợi ý:
                              </Text>
                              <SpeakButton text={checkResult.result.suggestedFullSentenceJa} size="sm" />
                            </View>
                            <Text style={{ fontSize: 14.5, fontWeight: '800', color: theme.text, marginTop: 3 }}>
                              {checkResult.result.suggestedFullSentenceJa}
                            </Text>
                            <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                              {checkResult.result.suggestedFullSentenceVi}
                            </Text>
                          </View>
                        )}

                        {checkResult.result.overallPassed && filteredCompatible.length > 1 && (
                          <SakuraButton
                            title="Luyện từ tiếp theo →"
                            icon="arrow-forward"
                            onPress={handleNextVocab}
                            style={{ marginTop: 10 }}
                          />
                        )}
                      </View>
                    )}

                    {/* Grounded AI Examples output */}
                    {aiError && <Text style={{ color: theme.danger, marginTop: 8, fontWeight: '700' }}>⚠️ {aiError}</Text>}
                    {aiExamples && (
                      <View style={[styles.aiBox, { backgroundColor: theme.card, borderColor: theme.secondary }]}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.secondary, flexShrink: 1 }}>
                            ✨ Ví dụ AI cho 「{currentMatch.vocabulary.kanji || currentMatch.vocabulary.hiragana}」 + 「{g.titleJa}」
                          </Text>
                          <View style={{ backgroundColor: theme.secondarySoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                            <Text style={{ fontSize: 10, fontWeight: '700', color: theme.secondary }}>AI Generated</Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 4, lineHeight: 18 }}>
                          {aiExamples.conjugationSummaryVi}
                        </Text>
                        {aiExamples.examples.map((ex, i) => (
                          <View
                            key={i}
                            style={{
                              marginTop: 10,
                              paddingTop: 10,
                              borderTopWidth: 1,
                              borderTopColor: theme.border,
                            }}
                          >
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                              <View style={{ flex: 1 }}>
                                {(ex.containsTargetWord ?? true) && (ex.matchedTargetSegment || aiExamples.targetSegmentJa) ? (
                                  <View
                                    style={{
                                      alignSelf: 'flex-start',
                                      backgroundColor: theme.successSoft,
                                      borderRadius: 999,
                                      paddingHorizontal: 7,
                                      paddingVertical: 2,
                                      marginBottom: 4,
                                    }}
                                  >
                                    <Text style={{ fontSize: 10, fontWeight: '800', color: theme.success }}>
                                      ✓ Khớp đúng cụm: {ex.matchedTargetSegment || aiExamples.targetSegmentJa}
                                    </Text>
                                  </View>
                                ) : null}
                                <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.text }}>{ex.sentenceJa}</Text>
                                <Text style={{ fontSize: 12, color: theme.primary, marginTop: 2 }}>{ex.readingKana}</Text>
                                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary, marginTop: 3 }}>
                                  {ex.meaningVi}
                                </Text>
                              </View>
                              <SpeakButton text={ex.sentenceJa} size="sm" />
                            </View>
                          </View>
                        ))}
                        {aiExamples.referenceExamples && aiExamples.referenceExamples.length > 0 && (
                          <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.border }}>
                            <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textMuted, marginBottom: 4 }}>
                              📚 Câu tham khảo khác cùng mẫu ngữ pháp:
                            </Text>
                            {aiExamples.referenceExamples.map((ex, ri) => (
                              <View key={`ref-${ri}`} style={{ marginTop: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                                <View style={{ flex: 1 }}>
                                  <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text }}>{ex.sentenceJa}</Text>
                                  <Text style={{ fontSize: 12, color: theme.textSecondary }}>{ex.meaningVi}</Text>
                                </View>
                                <SpeakButton text={ex.sentenceJa} size="sm" />
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    )}
                  </View>
                )}
              </SakuraStateView>
            </SakuraCard>

            {/* 3. Formulas & Compatibility Rules */}
            <SectionHeader title="Công thức & Quy tắc kết hợp từ loại" />
            {g.patterns.map((p) => (
              <SakuraCard key={p.id} style={{ marginBottom: 8, padding: 13 }}>
                <Text style={{ fontSize: 16.5, fontWeight: '900', color: theme.primary }}>{p.formulaJa}</Text>
                <Text style={{ fontSize: 13.5, color: theme.text, marginTop: 3 }}>{p.formulaVi}</Text>
                {p.notesVi && <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 3 }}>{p.notesVi}</Text>}
              </SakuraCard>
            ))}

            {g.compatibilityRules.map((r) => (
              <SakuraCard key={r.id} style={{ marginBottom: 8, padding: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <PosBadge wordTypeCode={r.wordTypeCode} />
                  {r.exampleBaseJa && r.exampleTransformedJa && (
                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.primary }}>
                      {r.exampleBaseJa} → {r.exampleTransformedJa}
                    </Text>
                  )}
                </View>
                <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 6 }}>{r.transformationRuleVi}</Text>
              </SakuraCard>
            ))}

            {/* 4. Official Examples with Token Breakdown */}
            <SectionHeader title="Ví dụ phân tích từng thành phần" />
            {(data?.examples ?? []).map((ex) => (
              <SakuraCard key={ex.id} style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <FuriganaText
                      textJa={ex.textJa}
                      readingKana={ex.readingKana}
                      showFurigana={Boolean(ex.readingKana)}
                      fontSize={19}
                      rubySize={11}
                      textColor={theme.text}
                      rubyColor={theme.primary}
                      highlightParticles
                      highlightPattern={g.titleJa}
                    />
                    <Text style={{ fontSize: 14.5, fontWeight: '700', color: theme.text, marginTop: 6 }}>{ex.meaningVi}</Text>
                  </View>
                  <SpeakButton text={ex.textJa} size="sm" />
                </View>
                <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 8 }}>💡 {ex.explanationVi}</Text>

                <View style={{ marginTop: 10, gap: 6 }}>
                  {ex.tokens.map((tk) => (
                    <View
                      key={tk.token_order}
                      style={[
                        styles.tokenRow,
                        {
                          backgroundColor: tk.is_grammar_target ? theme.primarySoft : theme.bgSoft,
                          borderColor: tk.is_grammar_target ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '900', color: theme.text }}>{tk.surface_ja}</Text>
                      <Text style={{ fontSize: 12, color: theme.textSecondary, flex: 1 }}>{tk.grammatical_role_vi}</Text>
                    </View>
                  ))}
                </View>
              </SakuraCard>
            ))}

            {/* Interactive Community Comments & Q&A */}
            <EntityCommentsSection
              targetType="grammar"
              targetId={g.id}
              targetLabel={`${g.titleJa} (${g.jlptCode}) — ${g.meaningVi}`}
            />
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  titleJa: { fontSize: 24, fontWeight: '900', marginTop: 8 },
  meaning: { fontSize: 16.5, fontWeight: '800', marginTop: 4 },
  infoBox: { padding: 12, borderRadius: 12, marginTop: 10 },
  tokenRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 10, borderWidth: 1 },
  practiceHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  donePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 10,
    height: 38,
    gap: 6,
    marginTop: 6,
  },
  searchInput: { flex: 1, fontSize: 13.5, paddingVertical: 4 },
  vocabStrip: { gap: 8, paddingVertical: 2 },
  vocabTile: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    minWidth: 112,
  },
  posDot: { width: 8, height: 8, borderRadius: 4 },
  exerciseBox: {
    marginTop: 12,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  formTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  input: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 6,
  },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  secondaryActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  tinyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  hintBox: {
    marginTop: 10,
    padding: 11,
    borderRadius: 11,
    borderWidth: 1,
  },
  resultBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  sampleSentenceBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  aiBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
});
