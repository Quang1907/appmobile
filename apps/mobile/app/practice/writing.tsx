import { Ionicons } from '@expo/vector-icons';
import type { JlptCode } from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { ChibiMascot } from '../../src/components/ChibiMascot';
import { JlptBadge } from '../../src/components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { sakuraAlert } from '../../src/store/useAlertStore';
import { useAppStore } from '../../src/store/useAppStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

interface SuggestedVocabItem {
  jp: string;
  kana: string;
  vi: string;
}

interface GrammarCatalogEntry {
  id: number;
  slug: string;
  titleJa: string;
  meaningVi: string;
  jlptCode: JlptCode;
  lessonId: number | null;
  lessonNumber: number | null;
  lessonCode: string | null;
  formulaJa: string;
  promptCount: number;
}

interface WritingPromptItem {
  id: number;
  slug: string;
  jlptCode: JlptCode;
  lessonId: number | null;
  lessonNumber: number | null;
  lessonCode: string | null;
  grammarId: number | null;
  grammarSlug: string | null;
  grammarTitleJa: string;
  grammarMeaningVi: string;
  category: string;
  difficulty: number;
  topicVi: string;
  scenarioVi: string | null;
  targetPatternJa: string;
  formulaJa: string;
  hintStarterJa: string;
  suggestedVocab: SuggestedVocabItem[];
  modelAnswerJa: string;
  modelAnswerKana: string;
  modelAnswerVi: string;
  commonMistakeJa: string | null;
  mistakeExplanationVi: string | null;
}

interface WritingPromptsResponse {
  total: number;
  totalAll: number;
  page: number;
  limit: number;
  jlptCounts: Record<string, number>;
  categories: Array<{ category: string; count: number }>;
  grammarCatalog: GrammarCatalogEntry[];
  items: WritingPromptItem[];
}

interface CorrectionFeedback {
  provider: string;
  score: number;
  isNatural: boolean;
  targetGrammarMatched: boolean | null;
  replyVi: string;
  correctedSentence: string;
  detectedIssues: string[];
  detectedGrammars: Array<{ id: number; titleJa: string; meaningVi: string; jlptCode: string }>;
  breakdown: Array<{ token: string; infoVi: string }>;
  tipsVi: string[];
  promptContext: {
    id: number;
    targetPatternJa: string;
    formulaJa: string;
    modelAnswerJa: string;
    modelAnswerKana: string;
    modelAnswerVi: string;
    commonMistakeJa: string | null;
    mistakeExplanationVi: string | null;
  } | null;
}

const JLPT_TABS: Array<'ALL' | JlptCode> = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];

const CATEGORY_LABELS: Record<string, string> = {
  daily_life: 'Đời sống',
  work_business: 'Công việc',
  travel_culture: 'Du lịch & Văn hóa',
  study_exam: 'Học tập & Thi cử',
  emotion_opinion: 'Cảm xúc & Quan điểm',
  error_fix: 'Bẫy sửa lỗi',
  grammar_composition: 'Đặt câu ngữ pháp',
};

function getCategoryLabel(cat: string): string {
  return CATEGORY_LABELS[cat] ?? cat.replace(/_/g, ' ');
}

function getDifficultyStars(diff: number): string {
  if (diff >= 3) return '★★★ Nâng cao';
  if (diff === 2) return '★★☆ Trung bình';
  return '★☆☆ Cơ bản';
}

export default function WritingPracticeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ jlpt?: string; grammarId?: string }>();
  const theme = useSakuraTheme();
  const { width } = useWindowDimensions();
  const accessToken = useAppStore((s) => s.accessToken);

  const initialJlpt =
    params.jlpt && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(params.jlpt.toUpperCase())
      ? (params.jlpt.toUpperCase() as JlptCode)
      : 'ALL';
  const initialGrammarId = params.grammarId && /^\d+$/.test(params.grammarId) ? Number(params.grammarId) : null;

  const [selectedJlpt, setSelectedJlpt] = useState<'ALL' | JlptCode>(initialJlpt);
  const [selectedGrammarId, setSelectedGrammarId] = useState<number | null>(initialGrammarId);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchText, setSearchText] = useState('');
  const [showAllGrammars, setShowAllGrammars] = useState(false);
  const [promptIdx, setPromptIdx] = useState(0);

  const [text, setText] = useState('');
  const [showModelAnswer, setShowModelAnswer] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<CorrectionFeedback | null>(null);
  const [lastScore, setLastScore] = useState<number | null>(null);
  const [completedCount, setCompletedCount] = useState(0);

  const isWide = width >= 780;
  const gridCols = width >= 920 ? 3 : width >= 540 ? 2 : 1;

  // Query 1: Full Grammar Catalog + global JLPT counts for selected level
  const catalogQuery = useQuery({
    queryKey: ['writing-catalog', selectedJlpt],
    queryFn: () => {
      const qs = new URLSearchParams({ limit: '1' });
      if (selectedJlpt !== 'ALL') qs.set('jlpt', selectedJlpt);
      return apiRequest<WritingPromptsResponse>(`/sentences/writing-prompts?${qs.toString()}`);
    },
  });

  // Query 2: Active prompts list for chosen JLPT / Grammar / Category / Search
  const promptsQuery = useQuery({
    queryKey: ['writing-prompts', selectedJlpt, selectedGrammarId, selectedCategory, searchText.trim()],
    queryFn: () => {
      const qs = new URLSearchParams({ limit: selectedGrammarId ? '40' : '120' });
      if (selectedJlpt !== 'ALL') qs.set('jlpt', selectedJlpt);
      if (selectedGrammarId) qs.set('grammarId', String(selectedGrammarId));
      if (selectedCategory !== 'ALL') qs.set('category', selectedCategory);
      if (searchText.trim()) qs.set('search', searchText.trim());
      return apiRequest<WritingPromptsResponse>(`/sentences/writing-prompts?${qs.toString()}`);
    },
  });

  const grammarCatalog = catalogQuery.data?.grammarCatalog ?? [];
  const jlptCounts = catalogQuery.data?.jlptCounts ?? { ALL: 0, N5: 0, N4: 0, N3: 0, N2: 0, N1: 0 };
  const categories = catalogQuery.data?.categories ?? [];

  const filteredGrammarCatalog = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return grammarCatalog;
    return grammarCatalog.filter(
      (g) =>
        g.titleJa.toLowerCase().includes(q) ||
        g.meaningVi.toLowerCase().includes(q) ||
        g.formulaJa.toLowerCase().includes(q) ||
        g.slug.toLowerCase().includes(q) ||
        (g.lessonCode?.toLowerCase().includes(q) ?? false)
    );
  }, [grammarCatalog, searchText]);

  const visibleGrammarCatalog = useMemo(() => {
    const defaultCap = isWide ? 18 : 12;
    if (showAllGrammars || searchText.trim().length > 0) return filteredGrammarCatalog;
    return filteredGrammarCatalog.slice(0, defaultCap);
  }, [filteredGrammarCatalog, showAllGrammars, searchText, isWide]);

  const prompts = promptsQuery.data?.items ?? [];
  const safePromptIdx = prompts.length > 0 ? promptIdx % prompts.length : 0;
  const current = prompts[safePromptIdx] ?? null;

  // Auto-select first grammar structure if none chosen and catalog loaded (only when user picks one explicitly, keep null for "All" mode)
  useEffect(() => {
    setPromptIdx(0);
    setFeedback(null);
    setShowModelAnswer(false);
    setError(null);
  }, [selectedJlpt, selectedGrammarId, selectedCategory]);

  const handleSelectGrammar = (gid: number | null) => {
    setSelectedGrammarId(gid);
    setPromptIdx(0);
    setText('');
    setFeedback(null);
    setShowModelAnswer(false);
    setError(null);
  };

  const handleRandomGrammar = () => {
    if (filteredGrammarCatalog.length === 0) return;
    const picked = filteredGrammarCatalog[Math.floor(Math.random() * filteredGrammarCatalog.length)]!;
    handleSelectGrammar(picked.id);
  };

  const handleRandomPrompt = () => {
    if (prompts.length <= 1) return;
    let next = Math.floor(Math.random() * prompts.length);
    if (next === safePromptIdx) next = (safePromptIdx + 1) % prompts.length;
    setPromptIdx(next);
    setText('');
    setFeedback(null);
    setShowModelAnswer(false);
    setError(null);
  };

  const handleNextPrompt = () => {
    if (prompts.length === 0) return;
    setPromptIdx((i) => (i + 1) % prompts.length);
    setText('');
    setFeedback(null);
    setShowModelAnswer(false);
    setError(null);
  };

  const insertToken = (snippet: string) => {
    setText((prev) => (prev ? `${prev}${snippet}` : snippet));
  };

  const handleUseStarter = () => {
    if (!current) return;
    const starter = current.hintStarterJa.replace(/[…\.。]+$/, '');
    setText(starter);
    setFeedback(null);
  };

  const handleTryCommonMistake = () => {
    if (!current?.commonMistakeJa) return;
    setText(current.commonMistakeJa);
    setFeedback(null);
  };

  const handleCorrect = async () => {
    if (!text.trim() || !current) return;
    if (!accessToken) {
      sakuraAlert.confirm(
        'Đăng nhập để AI chấm & sửa câu',
        'Đăng nhập tài khoản Sakura để gửi câu cho AI Sakura Sensei chấm điểm, sửa lỗi tự nhiên và lưu lịch sử luyện viết.',
        () => router.push('/(auth)/login'),
        { primaryLabel: 'Đăng nhập ngay', secondaryLabel: 'Để sau' }
      );
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ data: CorrectionFeedback }>('/ai/correct-sentence', {
        method: 'POST',
        body: {
          sentence: text.trim(),
          jlptCode: current.jlptCode,
          writingPromptId: current.id,
          grammarId: current.grammarId ?? undefined,
        },
      });
      setFeedback(res.data);
      setLastScore(res.data.score);
      if (res.data.isNatural) {
        setCompletedCount((c) => c + 1);
      }
      apiRequest('/progress/record', {
        method: 'POST',
        body: {
          skillDomain: 'writing',
          isCorrect: res.data.detectedIssues.length === 0 && res.data.targetGrammarMatched !== false,
          activityType: 'writing_composition',
          metadata: {
            writingPromptId: current.id,
            grammarId: current.grammarId,
            score: res.data.score,
          },
        },
      }).catch(() => {});
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      sakuraAlert.error('Không thể chấm bài viết', msg);
    } finally {
      setLoading(false);
    }
  };

  const scoreColor =
    feedback && feedback.score >= 85
      ? theme.success
      : feedback && feedback.score >= 60
        ? theme.warning
        : theme.danger;

  return (
    <SakuraScreen maxWidth={1080}>
      <ChibiMascot
        mood={feedback?.isNatural ? 'celebrate' : 'sensei'}
        size={64}
        message={
          catalogQuery.data
            ? `Kho ${catalogQuery.data.totalAll} đề luyện viết thực tế phủ ${grammarCatalog.length} cấu trúc ngữ pháp JLPT N5–N1! Chọn 1 cấu trúc bên dưới để đặt câu và để Sakura Sensei chấm điểm, sửa lỗi chi tiết.`
            : 'Studio Luyện Viết Câu & Sửa Lỗi AI — chọn mẫu ngữ pháp và tập viết câu tiếng Nhật chuẩn tự nhiên!'
        }
      />

      {/* Quick live KPI strip */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiPill, { backgroundColor: theme.primarySoft, borderColor: theme.borderStrong }]}>
          <Ionicons name="library-outline" size={15} color={theme.primary} />
          <Text style={[styles.kpiText, { color: theme.primaryDark }]}>
            {grammarCatalog.length} cấu trúc ngữ pháp
          </Text>
        </View>
        <View style={[styles.kpiPill, { backgroundColor: theme.secondarySoft, borderColor: theme.border }]}>
          <Ionicons name="create-outline" size={15} color={theme.secondary} />
          <Text style={[styles.kpiText, { color: theme.secondary }]}>
            {jlptCounts.ALL} đề luyện viết
          </Text>
        </View>
        <View style={[styles.kpiPill, { backgroundColor: theme.successSoft, borderColor: theme.border }]}>
          <Ionicons name="ribbon-outline" size={15} color={theme.success} />
          <Text style={[styles.kpiText, { color: theme.success }]}>
            {lastScore !== null ? `Điểm gần nhất: ${lastScore}/100` : `Hoàn thành: ${completedCount}`}
          </Text>
        </View>
      </View>

      {/* BƯỚC 1: CHỌN CẤU TRÚC NGỮ PHÁP (N5–N1) */}
      <SakuraCard style={{ marginTop: 12 }}>
        <View style={styles.stepHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.stepTag, { color: theme.primary }]}>
              BƯỚC 1 · CHỌN CẤU TRÚC NGỮ PHÁP ({filteredGrammarCatalog.length} MẪU)
            </Text>
            <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}>
              Lọc theo cấp độ JLPT, tìm công thức hoặc chạm trực tiếp vào bất kỳ cấu trúc nào để luyện viết câu.
            </Text>
          </View>
          <Pressable
            onPress={handleRandomGrammar}
            style={[styles.miniActionBtn, { backgroundColor: theme.secondarySoft, borderColor: theme.secondary }]}
          >
            <Ionicons name="shuffle" size={14} color={theme.secondary} />
            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary, marginLeft: 4 }}>
              Ngẫu nhiên
            </Text>
          </Pressable>
        </View>

        {/* JLPT filter pills with real DB prompt counts */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
          {JLPT_TABS.map((lv) => {
            const cnt = jlptCounts[lv] ?? 0;
            const label = lv === 'ALL' ? `Tất cả (${cnt})` : `${lv} (${cnt})`;
            return (
              <SakuraChip
                key={lv}
                label={label}
                active={selectedJlpt === lv}
                onPress={() => {
                  setSelectedJlpt(lv);
                  setSelectedGrammarId(null);
                  setSelectedCategory('ALL');
                }}
              />
            );
          })}
        </ScrollView>

        {/* Search + Category filter row */}
        <View style={styles.filterBarRow}>
          <View style={[styles.searchBox, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong }]}>
            <Ionicons name="search" size={16} color={theme.textMuted} />
            <TextInput
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Tìm cấu trúc (VD: あとで, ために, せいで, にもかかわらず, N3...)"
              placeholderTextColor={theme.textMuted}
              style={[styles.searchInput, { color: theme.text }]}
            />
            {searchText.length > 0 && (
              <Pressable onPress={() => setSearchText('')}>
                <Ionicons name="close-circle" size={17} color={theme.textMuted} />
              </Pressable>
            )}
          </View>
        </View>

        {categories.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
            <SakuraChip
              label="Mọi chủ đề"
              active={selectedCategory === 'ALL'}
              color={theme.secondary}
              onPress={() => setSelectedCategory('ALL')}
            />
            {categories.map((c) => (
              <SakuraChip
                key={c.category}
                label={`${getCategoryLabel(c.category)} (${c.count})`}
                active={selectedCategory === c.category}
                color={theme.secondary}
                onPress={() => setSelectedCategory(c.category)}
              />
            ))}
          </ScrollView>
        )}

        {/* Selected grammar pill or All mode toggle */}
        {selectedGrammarId !== null && (
          <View style={styles.selectedGrammarStrip}>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.primary }}>
              Đang lọc theo 1 cấu trúc ngữ pháp cụ thể
            </Text>
            <Pressable onPress={() => handleSelectGrammar(null)}>
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.secondary }}>
                Xem toàn bộ đề {selectedJlpt} ✕
              </Text>
            </Pressable>
          </View>
        )}

        {/* Visual Grammar Structure Grid */}
        <SakuraStateView
          loading={catalogQuery.isLoading}
          error={catalogQuery.error ? (catalogQuery.error as Error).message : null}
          empty={!catalogQuery.isLoading && filteredGrammarCatalog.length === 0}
          emptyTitle="Không tìm thấy cấu trúc ngữ pháp phù hợp"
          emptySubtitle="Thử đổi cấp độ JLPT hoặc xóa từ khóa tìm kiếm."
          onRetry={() => catalogQuery.refetch()}
        >
          <View style={styles.grammarGrid}>
            {visibleGrammarCatalog.map((g) => {
              const active = selectedGrammarId === g.id || (!selectedGrammarId && current?.grammarId === g.id);
              const basis = gridCols === 3 ? '32%' : gridCols === 2 ? '48.5%' : '100%';
              return (
                <Pressable
                  key={g.id}
                  onPress={() => handleSelectGrammar(selectedGrammarId === g.id ? null : g.id)}
                  style={({ pressed }) => [
                    styles.grammarCard,
                    {
                      width: basis,
                      backgroundColor: active ? theme.primarySoft : theme.cardElevated,
                      borderColor: active ? theme.primary : theme.border,
                      opacity: pressed ? 0.88 : 1,
                    },
                  ]}
                >
                  <View style={styles.grammarCardTop}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <JlptBadge level={g.jlptCode} />
                      {g.lessonNumber && (
                        <Text style={[styles.lessonTag, { color: theme.textMuted }]}>Bài {g.lessonNumber}</Text>
                      )}
                    </View>
                    <View style={[styles.promptCntBadge, { backgroundColor: active ? theme.primary : theme.bgSoft }]}>
                      <Text style={{ fontSize: 10.5, fontWeight: '800', color: active ? '#FFF' : theme.primary }}>
                        {g.promptCount} đề
                      </Text>
                    </View>
                  </View>

                  <Text
                    numberOfLines={1}
                    style={[styles.grammarTitle, { color: active ? theme.primaryDark : theme.text }]}
                  >
                    {g.titleJa}
                  </Text>
                  <Text numberOfLines={1} style={[styles.grammarFormula, { color: theme.secondary }]}>
                    {g.formulaJa}
                  </Text>
                  <Text numberOfLines={2} style={[styles.grammarMeaning, { color: theme.textSecondary }]}>
                    {g.meaningVi}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {filteredGrammarCatalog.length > (isWide ? 18 : 12) && searchText.trim().length === 0 && (
            <Pressable
              onPress={() => setShowAllGrammars((v) => !v)}
              style={[styles.expandBtn, { borderColor: theme.borderStrong, backgroundColor: theme.bgSoft }]}
            >
              <Ionicons
                name={showAllGrammars ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={theme.primary}
              />
              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.primary, marginLeft: 6 }}>
                {showAllGrammars
                  ? 'Thu gọn danh sách cấu trúc ngữ pháp'
                  : `Hiển thị toàn bộ ${filteredGrammarCatalog.length} cấu trúc ngữ pháp (${selectedJlpt})`}
              </Text>
            </Pressable>
          )}
        </SakuraStateView>
      </SakuraCard>

      {/* BƯỚC 2: STUDIO LUYỆN VIẾT CÂU & SỬA LỖI AI */}
      <SakuraStateView
        loading={promptsQuery.isLoading}
        error={promptsQuery.error ? (promptsQuery.error as Error).message : null}
        empty={!promptsQuery.isLoading && !current}
        emptyTitle="Chưa có đề luyện viết khớp bộ lọc"
        emptySubtitle="Hãy chọn cấu trúc ngữ pháp hoặc chủ đề khác để bắt đầu viết câu."
        onRetry={() => promptsQuery.refetch()}
      >
        {current && (
          <SakuraCard style={{ marginTop: 14, borderColor: theme.borderStrong }}>
            <View style={styles.stepHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.stepTag, { color: theme.secondary }]}>
                  BƯỚC 2 · ĐỀ LUYỆN VIẾT #{safePromptIdx + 1}/{prompts.length}
                  {promptsQuery.data && promptsQuery.data.total > prompts.length
                    ? ` (Tổng ${promptsQuery.data.total} đề khớp)`
                    : ''}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable
                  onPress={handleRandomPrompt}
                  style={[styles.miniActionBtn, { backgroundColor: theme.bgSoft, borderColor: theme.borderStrong }]}
                >
                  <Ionicons name="dice-outline" size={14} color={theme.primary} />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary, marginLeft: 4 }}>Đề khác</Text>
                </Pressable>
                <Pressable
                  onPress={handleNextPrompt}
                  style={[styles.miniActionBtn, { backgroundColor: theme.primary, borderColor: theme.primary }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFF', marginRight: 3 }}>Đề tiếp</Text>
                  <Ionicons name="arrow-forward" size={13} color="#FFF" />
                </Pressable>
              </View>
            </View>

            {/* Quick prompt index pills when browsing a grammar structure (or first 8 prompts) */}
            {prompts.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                {prompts.slice(0, 12).map((p, i) => (
                  <SakuraChip
                    key={p.id}
                    label={`Đề ${i + 1} · ${getCategoryLabel(p.category)}`}
                    active={safePromptIdx === i}
                    onPress={() => {
                      setPromptIdx(i);
                      setText('');
                      setFeedback(null);
                      setShowModelAnswer(false);
                      setError(null);
                    }}
                  />
                ))}
              </ScrollView>
            )}

            {/* Target Grammar Formula Banner */}
            <View style={[styles.formulaBanner, { backgroundColor: theme.primarySoft, borderColor: theme.borderStrong }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <JlptBadge level={current.jlptCode} />
                  <Text style={{ fontSize: 16, fontWeight: '900', color: theme.primaryDark }}>
                    {current.targetPatternJa}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[styles.metaChip, { backgroundColor: theme.card }]}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.secondary }}>
                      {getCategoryLabel(current.category)}
                    </Text>
                  </View>
                  <View style={[styles.metaChip, { backgroundColor: theme.card }]}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.warning }}>
                      {getDifficultyStars(current.difficulty)}
                    </Text>
                  </View>
                </View>
              </View>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.secondary, marginTop: 6 }}>
                Công thức: {current.formulaJa}
              </Text>
              {current.grammarMeaningVi ? (
                <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}>
                  Ý nghĩa: {current.grammarMeaningVi}
                </Text>
              ) : null}
            </View>

            {/* Situation & Topic */}
            <View style={{ marginTop: 12 }}>
              <Text style={{ fontSize: 16, fontWeight: '900', color: theme.text, lineHeight: 23 }}>
                ✍️ {current.topicVi}
              </Text>
              {current.scenarioVi && (
                <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 5, lineHeight: 19 }}>
                  🎭 Bối cảnh: {current.scenarioVi}
                </Text>
              )}
              <Pressable
                onPress={handleUseStarter}
                style={[styles.starterPill, { backgroundColor: theme.skySoft, borderColor: theme.sky }]}
              >
                <Ionicons name="bulb-outline" size={15} color={theme.sky} />
                <Text style={{ fontSize: 13, color: theme.text, flex: 1, marginLeft: 6 }}>
                  Gợi ý mở đầu: <Text style={{ fontWeight: '800', color: theme.sky }}>{current.hintStarterJa}</Text>{' '}
                  <Text style={{ fontSize: 11.5, color: theme.textMuted }}>(chạm để chèn)</Text>
                </Text>
              </Pressable>
            </View>

            {/* Tappable Suggested Vocabulary Chips */}
            {current.suggestedVocab.length > 0 && (
              <View style={{ marginTop: 12 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textSecondary, marginBottom: 6 }}>
                  📚 Từ vựng gợi ý (chạm để chèn nhanh vào ô viết):
                </Text>
                <View style={styles.vocabWrap}>
                  {current.suggestedVocab.map((v, idx) => (
                    <Pressable
                      key={`${v.jp}-${idx}`}
                      onPress={() => insertToken(v.jp)}
                      style={({ pressed }) => [
                        styles.vocabChip,
                        {
                          backgroundColor: theme.cardElevated,
                          borderColor: theme.borderStrong,
                          opacity: pressed ? 0.75 : 1,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.text }}>{v.jp}</Text>
                      {v.kana ? (
                        <Text style={{ fontSize: 11, color: theme.primary, marginLeft: 4 }}>({v.kana})</Text>
                      ) : null}
                      {v.vi ? (
                        <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginLeft: 5 }}>· {v.vi}</Text>
                      ) : null}
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {/* Helper actions bar */}
            <View style={styles.helperRow}>
              {current.commonMistakeJa && (
                <Pressable
                  onPress={handleTryCommonMistake}
                  style={[styles.helperBtn, { backgroundColor: theme.warningSoft, borderColor: theme.warning }]}
                >
                  <Ionicons name="bug-outline" size={14} color={theme.warning} />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.text, marginLeft: 4 }}>
                    Thử câu sai mẫu
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => setShowModelAnswer((v) => !v)}
                style={[styles.helperBtn, { backgroundColor: theme.successSoft, borderColor: theme.success }]}
              >
                <Ionicons name={showModelAnswer ? 'eye-off-outline' : 'eye-outline'} size={14} color={theme.success} />
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.text, marginLeft: 4 }}>
                  {showModelAnswer ? 'Ẩn đáp án mẫu' : 'Xem câu mẫu chuẩn'}
                </Text>
              </Pressable>
              {text.length > 0 && (
                <Pressable
                  onPress={() => {
                    setText('');
                    setFeedback(null);
                  }}
                  style={[styles.helperBtn, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}
                >
                  <Ionicons name="trash-outline" size={14} color={theme.textMuted} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginLeft: 4 }}>Xóa</Text>
                </Pressable>
              )}
            </View>

            {/* Writing Textarea */}
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              numberOfLines={4}
              placeholder={`Viết câu tiếng Nhật áp dụng mẫu ${current.targetPatternJa}... (hoặc bấm "Thử câu sai mẫu" để xem Sakura AI bắt lỗi chi tiết!)`}
              placeholderTextColor={theme.textMuted}
              style={[
                styles.textarea,
                { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text },
              ]}
            />

            {error && <Text style={{ color: theme.danger, marginTop: 8, fontWeight: '700' }}>⚠️ {error}</Text>}

            {/* Submit & Linked Practice Buttons */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
              <SakuraButton
                title="AI Chấm điểm & Sửa câu"
                icon="sparkles"
                loading={loading}
                disabled={!text.trim()}
                onPress={handleCorrect}
                style={{ flex: 1, minWidth: 200 }}
              />
              {current.grammarId ? (
                <SakuraButton
                  title="Luyện chia thể mẫu này"
                  icon="git-compare-outline"
                  variant="outline"
                  onPress={() => router.push(`/practice/grammar-vocab?grammarId=${current.grammarId}`)}
                  style={{ flex: 1, minWidth: 180 }}
                />
              ) : (
                <SakuraButton
                  title="Ghép mảnh câu"
                  icon="extension-puzzle-outline"
                  variant="outline"
                  onPress={() => router.push('/practice/sentence-builder')}
                  style={{ flex: 1, minWidth: 180 }}
                />
              )}
            </View>

            {/* Expandable Model Answer & Common Mistake Lab */}
            {showModelAnswer && (
              <View style={[styles.modelBox, { backgroundColor: theme.bgSoft, borderColor: theme.success }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, fontWeight: '900', color: theme.success }}>
                    🌸 Đáp án mẫu chuẩn tự nhiên ({current.jlptCode})
                  </Text>
                  <SpeakButton text={current.modelAnswerJa} label="Nghe mẫu" size="sm" />
                </View>
                <Text style={{ fontSize: 17, fontWeight: '900', color: theme.text, marginTop: 6 }}>
                  {current.modelAnswerJa}
                </Text>
                <Text style={{ fontSize: 13, color: theme.primary, marginTop: 2 }}>{current.modelAnswerKana}</Text>
                <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginTop: 4 }}>
                  🇻🇳 {current.modelAnswerVi}
                </Text>

                {current.commonMistakeJa && (
                  <View style={[styles.mistakeBox, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}>
                    <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.danger }}>
                      ❌ Lỗi hay gặp cần tránh: {current.commonMistakeJa}
                    </Text>
                    {current.mistakeExplanationVi && (
                      <Text style={{ fontSize: 12.5, color: theme.text, marginTop: 4, lineHeight: 18 }}>
                        💡 {current.mistakeExplanationVi}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            )}
          </SakuraCard>
        )}
      </SakuraStateView>

      {/* BƯỚC 3: KẾT QUẢ CHẤM ĐIỂM & PHÂN TÍCH LỖI CỦA SAKURA SENSEI */}
      {feedback && (
        <SakuraCard style={{ marginTop: 14, borderColor: scoreColor, borderWidth: 1.5 }}>
          <View style={styles.scoreHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
              <View style={[styles.scoreCircle, { borderColor: scoreColor, backgroundColor: theme.bgSoft }]}>
                <Text style={{ fontSize: 20, fontWeight: '900', color: scoreColor }}>{feedback.score}</Text>
                <Text style={{ fontSize: 10, fontWeight: '700', color: theme.textMuted }}>/100</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '900', color: theme.text }}>
                  {feedback.isNatural ? '🎉 Xuất sắc! Câu chuẩn tự nhiên' : '✨ Nhận xét & Sửa lỗi từ Sakura Sensei'}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {feedback.targetGrammarMatched !== null && (
                    <View
                      style={[
                        styles.metaChip,
                        {
                          backgroundColor: feedback.targetGrammarMatched ? theme.successSoft : theme.warningSoft,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '800',
                          color: feedback.targetGrammarMatched ? theme.success : theme.warning,
                        }}
                      >
                        {feedback.targetGrammarMatched
                          ? '✓ Đúng cấu trúc mục tiêu'
                          : '⚠ Chưa thấy cấu trúc mục tiêu'}
                      </Text>
                    </View>
                  )}
                  <View style={[styles.metaChip, { backgroundColor: theme.secondarySoft }]}>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.secondary }}>
                      {feedback.detectedIssues.length === 0
                        ? '0 lỗi ngữ pháp'
                        : `${feedback.detectedIssues.length} điểm cần sửa`}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
            <SpeakButton text={feedback.correctedSentence} label="Nghe câu sửa" size="sm" />
          </View>

          {/* Corrected Sentence Box */}
          <View style={[styles.correctedBox, { backgroundColor: theme.successSoft, borderColor: theme.success }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.success }}>CÂU ĐỀ XUẤT CHUẨN:</Text>
              {feedback.correctedSentence !== text.trim() && (
                <Pressable onPress={() => setText(feedback.correctedSentence)}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>Áp dụng câu này →</Text>
                </Pressable>
              )}
            </View>
            <Text style={{ fontSize: 17, fontWeight: '900', color: theme.text, marginTop: 4 }}>
              {feedback.correctedSentence}
            </Text>
          </View>

          {/* Detected Issues list */}
          {feedback.detectedIssues.length > 0 && (
            <View style={{ marginTop: 12, gap: 6 }}>
              <Text style={{ fontSize: 13, fontWeight: '900', color: theme.danger }}>
                🔍 Chi tiết lỗi phát hiện ({feedback.detectedIssues.length}):
              </Text>
              {feedback.detectedIssues.map((issue, idx) => (
                <View
                  key={idx}
                  style={[styles.issueItem, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}
                >
                  <Text style={{ fontSize: 13, color: theme.text, lineHeight: 19 }}>• {issue}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Sensei full Vietnamese commentary */}
          <Text style={{ fontSize: 13.5, color: theme.text, marginTop: 12, lineHeight: 20 }}>
            {feedback.replyVi}
          </Text>

          {/* Detected grammar structures */}
          {feedback.detectedGrammars.length > 0 && (
            <View style={{ marginTop: 12 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.secondary, marginBottom: 6 }}>
                📌 Cấu trúc ngữ pháp nhận diện trong câu:
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {feedback.detectedGrammars.map((g) => (
                  <Pressable
                    key={g.id}
                    onPress={() => router.push(`/grammar/${g.id}`)}
                    style={[styles.detectedGrammarChip, { backgroundColor: theme.secondarySoft, borderColor: theme.secondary }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary }}>
                      [{g.jlptCode}] {g.titleJa}
                    </Text>
                    <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginLeft: 4 }}>— {g.meaningVi}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* Dictionary vocabulary breakdown */}
          {feedback.breakdown.length > 0 && (
            <View style={{ marginTop: 12, gap: 4 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.primary }}>
                📚 Từ vựng nhận diện theo từ điển Sakura:
              </Text>
              {feedback.breakdown.map((b, i) => (
                <Text key={i} style={{ fontSize: 12.5, color: theme.textSecondary, lineHeight: 18 }}>
                  • <Text style={{ fontWeight: '800', color: theme.text }}>{b.token}:</Text> {b.infoVi}
                </Text>
              ))}
            </View>
          )}

          {/* Tips */}
          {feedback.tipsVi.length > 0 && (
            <View style={[styles.tipsBox, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>💡 Mẹo ghi nhớ:</Text>
              {feedback.tipsVi.map((tip, i) => (
                <Text key={i} style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 3 }}>
                  • {tip}
                </Text>
              ))}
            </View>
          )}
        </SakuraCard>
      )}
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  kpiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  kpiText: { fontSize: 12, fontWeight: '800' },
  stepHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  stepTag: { fontSize: 12, fontWeight: '900', letterSpacing: 0.4 },
  miniActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  filterBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 40,
    gap: 6,
  },
  searchInput: { flex: 1, fontSize: 13.5, paddingVertical: 4 },
  selectedGrammarStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingHorizontal: 4,
  },
  grammarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  grammarCard: {
    borderWidth: 1.5,
    borderRadius: 13,
    padding: 10,
  },
  grammarCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  lessonTag: { fontSize: 11, fontWeight: '700' },
  promptCntBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  grammarTitle: { fontSize: 14.5, fontWeight: '900', marginTop: 2 },
  grammarFormula: { fontSize: 11.5, fontWeight: '700', marginTop: 2 },
  grammarMeaning: { fontSize: 11.5, marginTop: 3, lineHeight: 16 },
  expandBtn: {
    marginTop: 10,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  formulaBanner: {
    marginTop: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  metaChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  starterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  vocabWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  vocabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  helperRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  helperBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  textarea: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    fontSize: 15.5,
    minHeight: 98,
    textAlignVertical: 'top',
    marginTop: 10,
  },
  modelBox: {
    marginTop: 14,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  mistakeBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  scoreCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  correctedBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  issueItem: {
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  detectedGrammarChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  tipsBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
});
