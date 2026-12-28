import { Ionicons } from "@expo/vector-icons";
import {
  buildGrammarPosPrefixLabel,
  filterCompatibleVocabulary,
  POS_COLORS,
  validateGrammarVocabExercise,
  type GrammarCompatibilityRule,
  type GrammarCompositionPlan,
  type GrammarExerciseCheckResult,
  type GrammarItem,
  type JlptCode,
  type VocabularyItem,
} from "@sakura/shared";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { ChibiMascot } from "../../../components/ChibiMascot";
import { JlptBadge, PosBadge } from "../../../components/PosBadge";
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from "../../../components/SakuraPrimitives";
import { apiRequest, submitOrQueueReview } from "../../../lib/api";
import { offlineDb } from "../../../lib/offlineDb";
import { sakuraAlert } from "../../../store/useAlertStore";
import { useAppStore } from "../../../store/useAppStore";
import { useSakuraTheme } from "../../../theme/sakuraTheme";

interface LessonOption {
  id: number;
  code: string;
  jlptCode: JlptCode;
  lessonNumber: number;
  titleVi: string;
  vocabCount: number;
  grammarCount: number;
}

interface GrammarShort {
  id: number;
  slug: string;
  titleJa: string;
  meaningVi: string;
  jlptCode: JlptCode;
  lessonId: number | null;
  lessonNumber: number | null;
  posPrefixLabelVi?: string;
}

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
  expectedSegmentMeaningVi?: string;
  composition?: GrammarCompositionPlan;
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
  targetSegmentKana?: string;
  conjugationSummaryVi: string;
  examples: AiExampleItem[];
  referenceExamples?: AiExampleItem[];
  verificationSummary?: {
    totalExamples: number;
    allMatchTargetWord: boolean;
    referenceCount: number;
  };
}

type PosSubFilter =
  | "ALL"
  | "verb_g1"
  | "verb_g2"
  | "verb_g3"
  | "noun"
  | "adj_i"
  | "adj_na";

const JLPT_LIST: Array<"ALL" | JlptCode> = [
  "ALL",
  "N5",
  "N4",
  "N3",
  "N2",
  "N1",
];

function getPosHex(wordTypeCode: string): string {
  return (
    (POS_COLORS as Record<string, { hex: string }>)[wordTypeCode]?.hex ??
    "#6B7280"
  );
}

function getCompactPosLabel(
  wordTypeCode: string,
  verbGroupNumber: number | null,
): string {
  if (wordTypeCode === "verb_group1" || verbGroupNumber === 1) return "Đ.từ N1";
  if (wordTypeCode === "verb_group2" || verbGroupNumber === 2) return "Đ.từ N2";
  if (wordTypeCode === "verb_group3" || verbGroupNumber === 3) return "Đ.từ N3";
  if (wordTypeCode === "noun_suru") return "D.từ する";
  if (wordTypeCode.startsWith("noun_")) return "Danh từ";
  if (wordTypeCode === "adj_i") return "T.từ い";
  if (wordTypeCode === "adj_na") return "T.từ な";
  return "Từ loại";
}

export default function GrammarVocabCombinerScreen() {
  const params = useLocalSearchParams<{
    grammarId?: string;
    vocabularyId?: string;
    lessonId?: string;
    jlpt?: string;
  }>();
  const router = useRouter();
  const theme = useSakuraTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const accessToken = useAppStore((s) => s.accessToken);

  const initialJlpt: "ALL" | JlptCode =
    params.jlpt &&
    ["N5", "N4", "N3", "N2", "N1"].includes(params.jlpt.toUpperCase())
      ? (params.jlpt.toUpperCase() as JlptCode)
      : "ALL";
  const initialLessonId =
    params.lessonId && /^\d+$/.test(params.lessonId)
      ? Number(params.lessonId)
      : null;

  // Step 1 UI & filter state
  const [grammarScopeMode, setGrammarScopeMode] = useState<"level" | "lesson">(
    initialLessonId ? "lesson" : "level",
  );
  const [grammarJlpt, setGrammarJlpt] = useState<"ALL" | JlptCode>(initialJlpt);
  const [grammarLessonId, setGrammarLessonId] = useState<number | null>(
    initialLessonId,
  );
  const [grammarSearch, setGrammarSearch] = useState("");
  const [grammarVisibleCount, setGrammarVisibleCount] = useState(36);
  const [step1Expanded, setStep1Expanded] = useState(!params.grammarId);

  // Step 2 UI & filter state
  const [vocabScopeMode, setVocabScopeMode] = useState<"level" | "lesson">(
    initialLessonId ? "lesson" : "level",
  );
  const [vocabJlpt, setVocabJlpt] = useState<"ALL" | JlptCode>(initialJlpt);
  const [vocabLessonId, setVocabLessonId] = useState<number | null>(
    initialLessonId,
  );
  const [vocabSearch, setVocabSearch] = useState("");
  const [posFilter, setPosFilter] = useState<PosSubFilter>("ALL");
  const [vocabVisibleCount, setVocabVisibleCount] = useState(24);
  const [step2Expanded, setStep2Expanded] = useState(
    Boolean(params.grammarId && !params.vocabularyId),
  );
  const [completedVocabIds, setCompletedVocabIds] = useState<
    Record<number, boolean>
  >({});
  const phraseInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Selection & Exercise state
  const [selectedGrammarId, setSelectedGrammarId] = useState<number | null>(
    params.grammarId ? Number(params.grammarId) : null,
  );
  const [selectedVocabId, setSelectedVocabId] = useState<number | null>(
    params.vocabularyId ? Number(params.vocabularyId) : null,
  );
  const [userGrammarPhrase, setUserGrammarPhrase] = useState("");
  const [userFullSentence, setUserFullSentence] = useState("");
  const [showFormulaHint, setShowFormulaHint] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    result: GrammarExerciseCheckResult;
    xpEarned: number;
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiExamples, setAiExamples] = useState<AiExampleResult | null>(null);

  // Load lessons for Step 1 & Step 2
  const grammarLessonsQuery = useQuery({
    queryKey: ["lessons-for-grammar", grammarJlpt],
    staleTime: 5 * 60 * 1000,
    queryFn: () =>
      apiRequest<{ lessons: LessonOption[] }>(
        `/jlpt/lessons${grammarJlpt !== "ALL" ? `?jlpt=${grammarJlpt}` : ""}`,
      ),
  });

  const vocabLessonsQuery = useQuery({
    queryKey: ["lessons-for-vocab", vocabJlpt],
    staleTime: 5 * 60 * 1000,
    queryFn: () =>
      apiRequest<{ lessons: LessonOption[] }>(
        `/jlpt/lessons${vocabJlpt !== "ALL" ? `?jlpt=${vocabJlpt}` : ""}`,
      ),
  });

  // Load Grammar list
  const grammarsQuery = useQuery({
    queryKey: ["grammars-for-combiner", grammarJlpt, grammarLessonId],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (grammarJlpt !== "ALL") qs.set("jlpt", grammarJlpt);
      if (grammarLessonId) qs.set("lessonId", String(grammarLessonId));
      try {
        return await apiRequest<{ items: GrammarShort[] }>(
          `/grammar?${qs.toString()}`,
        );
      } catch {
        const offlineG = await offlineDb.getAllOfflineGrammar();
        if (offlineG.length > 0) {
          const filtered = offlineG.filter((g) => {
            if (grammarJlpt !== "ALL" && g.jlptCode !== grammarJlpt)
              return false;
            if (grammarLessonId && Number(g.lesson_id) !== grammarLessonId)
              return false;
            return true;
          });
          return {
            items: filtered.map(
              (g): GrammarShort => ({
                id: Number(g.id),
                slug: String(g.slug),
                titleJa: String(g.title_ja),
                meaningVi: String(g.meaning_vi),
                jlptCode: String(g.jlptCode ?? "N5") as JlptCode,
                lessonId: g.lesson_id ? Number(g.lesson_id) : null,
                lessonNumber: null,
                posPrefixLabelVi: buildGrammarPosPrefixLabel(
                  (
                    (g.compatibilityRules as Array<Record<string, unknown>>) ??
                    []
                  ).map((r) => String(r.word_type_code ?? "")),
                ),
              }),
            ),
          };
        }
        throw new Error("Không thể tải danh sách ngữ pháp.");
      }
    },
  });

  const visibleGrammars = useMemo(() => {
    const items = grammarsQuery.data?.items ?? [];
    const q = grammarSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (g) =>
        g.titleJa.toLowerCase().includes(q) ||
        g.meaningVi.toLowerCase().includes(q) ||
        g.jlptCode.toLowerCase().includes(q),
    );
  }, [grammarsQuery.data, grammarSearch]);

  useEffect(() => {
    const items = grammarsQuery.data?.items ?? [];
    if (items.length === 0) {
      setSelectedGrammarId(null);
      return;
    }
    if (!selectedGrammarId || !items.some((g) => g.id === selectedGrammarId)) {
      const flagship = items.find((g) => g.slug === "ta-ato-de") ?? items[0]!;
      setSelectedGrammarId(flagship.id);
    }
  }, [grammarsQuery.data, selectedGrammarId]);

  useEffect(() => {
    setGrammarVisibleCount(36);
  }, [grammarJlpt, grammarLessonId, grammarSearch]);

  // Load Compatible Vocabulary
  const compatQuery = useQuery({
    queryKey: ["compatible-vocab", selectedGrammarId, vocabJlpt, vocabLessonId],
    enabled: Boolean(selectedGrammarId),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const qs = new URLSearchParams();
      qs.set("limit", "200");
      if (vocabJlpt !== "ALL") qs.set("jlpt", vocabJlpt);
      if (vocabLessonId) qs.set("lessonId", String(vocabLessonId));
      try {
        return await apiRequest<{
          grammarId: number;
          grammarTitleJa: string;
          grammarMeaningVi: string;
          formulaJa?: string;
          posPrefixLabelVi?: string;
          totalCompatible: number;
          items: CompatibleEntry[];
        }>(
          `/grammar/${selectedGrammarId}/compatible-vocabulary?${qs.toString()}`,
        );
      } catch {
        const [offG, offV] = await Promise.all([
          offlineDb.getAllOfflineGrammar(),
          offlineDb.getAllOfflineVocabulary(),
        ]);
        const gRaw = offG.find(
          (g) => Number(g.id) === Number(selectedGrammarId),
        );
        if (!gRaw)
          throw new Error("Chưa tải gói Offline chứa mẫu ngữ pháp này.");
        const rules = (
          (gRaw.compatibilityRules as Array<Record<string, unknown>>) ?? []
        ).map(
          (r): GrammarCompatibilityRule => ({
            id: Number(r.id),
            grammarId: Number(r.grammar_id),
            wordTypeCode:
              r.word_type_code as GrammarCompatibilityRule["wordTypeCode"],
            verbGroupCode:
              (r.verb_group_code as GrammarCompatibilityRule["verbGroupCode"]) ??
              null,
            requiredConjugation:
              r.required_conjugation as GrammarCompatibilityRule["requiredConjugation"],
            prefixJa: String(r.prefix_ja ?? ""),
            suffixJa: String(r.suffix_ja ?? ""),
            suffixKana: String(r.suffix_kana ?? ""),
            requiredTag: r.required_tag ? String(r.required_tag) : null,
            excludedTag: r.excluded_tag ? String(r.excluded_tag) : null,
            transitivityFilter:
              (r.transitivity_filter as
                | "any"
                | "transitive"
                | "intransitive") ?? "any",
            followingClauseType: String(
              r.following_clause_type ?? "after_action",
            ),
            followingClauseHintVi: String(r.following_clause_hint_vi ?? ""),
            transformationRuleVi: String(r.transformation_rule_vi ?? ""),
          }),
        );
        const vocabPool: VocabularyItem[] = offV
          .filter((v) => {
            if (vocabJlpt !== "ALL" && v.jlptCode !== vocabJlpt) return false;
            if (vocabLessonId && Number(v.lesson_id) !== vocabLessonId)
              return false;
            return true;
          })
          .map((v) => ({
            id: Number(v.id),
            canonicalKey: String(v.canonical_key ?? ""),
            kanji: v.kanji ? String(v.kanji) : null,
            hiragana: String(v.hiragana ?? ""),
            katakana: v.katakana ? String(v.katakana) : null,
            romaji: String(v.romaji ?? ""),
            hanViet: v.han_viet ? String(v.han_viet) : null,
            primaryMeaningVi: String(v.primary_meaning_vi ?? ""),
            primaryMeaningEn: String(v.primary_meaning_en ?? ""),
            wordTypeCode: v.word_type_code as VocabularyItem["wordTypeCode"],
            wordTypeNameVi: String(v.word_type_name_vi ?? ""),
            wordParentCategory:
              (v.word_parent_category as VocabularyItem["wordParentCategory"]) ??
              "noun",
            verbGroupCode:
              (v.verb_group_code as VocabularyItem["verbGroupCode"]) ?? null,
            verbGroupNumber:
              v.verb_group_code === "group1"
                ? 1
                : v.verb_group_code === "group2"
                  ? 2
                  : v.verb_group_code === "group3"
                    ? 3
                    : null,
            transitivity:
              (v.transitivity as VocabularyItem["transitivity"]) ?? "none",
            jlptCode: (v.jlptCode as JlptCode) ?? "N5",
            lessonId: v.lesson_id ? Number(v.lesson_id) : null,
            tags: (v.tags as string[]) ?? [],
          }));
        const matched = filterCompatibleVocabulary(
          {
            id: Number(gRaw.id),
            slug: String(gRaw.slug ?? ""),
            titleJa: String(gRaw.title_ja ?? ""),
            meaningVi: String(gRaw.meaning_vi ?? ""),
            summaryVi: String(gRaw.summary_vi ?? ""),
            detailedExplanationVi: String(gRaw.detailed_explanation_vi ?? ""),
            nuanceVi: gRaw.nuance_vi ? String(gRaw.nuance_vi) : null,
            compatibilityRules: rules,
          },
          vocabPool,
        );
        return {
          grammarId: Number(gRaw.id),
          grammarTitleJa: String(gRaw.title_ja),
          grammarMeaningVi: String(gRaw.meaning_vi),
          formulaJa: String(
            (gRaw.patterns as Array<Record<string, unknown>>)?.[0]
              ?.formula_ja ?? "",
          ),
          posPrefixLabelVi: buildGrammarPosPrefixLabel(
            rules.map((r) => r.wordTypeCode),
          ),
          totalCompatible: matched.length,
          items: matched.map((m) => ({
            vocabulary: {
              id: m.vocabulary.id,
              kanji: m.vocabulary.kanji,
              hiragana: m.vocabulary.hiragana,
              romaji: m.vocabulary.romaji,
              primaryMeaningVi: m.vocabulary.primaryMeaningVi,
              wordTypeCode: m.vocabulary.wordTypeCode,
              wordTypeNameVi: m.vocabulary.wordTypeNameVi,
              verbGroupNumber: m.vocabulary.verbGroupNumber ?? null,
              jlptCode: m.vocabulary.jlptCode,
              lessonId: m.vocabulary.lessonId,
              lessonNumber: m.vocabulary.lessonNumber ?? null,
            },
            rule: {
              id: m.rule.id,
              requiredConjugation: m.rule.requiredConjugation,
              prefixJa: m.rule.prefixJa,
              suffixJa: m.rule.suffixJa,
              suffixKana: m.rule.suffixKana,
              followingClauseType: m.rule.followingClauseType,
              transformationRuleVi: m.rule.transformationRuleVi,
              followingClauseHintVi: m.rule.followingClauseHintVi,
            },
            expectedConjugatedKanji: m.expectedConjugatedKanji,
            expectedSegmentKanji: m.expectedSegmentKanji,
            composition: m.composition,
          })),
        };
      }
    },
  });

  // Compute dynamic POS bucket counts strictly from currently compatible items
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
      if (wt === "verb_group1" || vg === 1) counts.verb_g1++;
      else if (wt === "verb_group2" || vg === 2) counts.verb_g2++;
      else if (wt === "verb_group3" || vg === 3) counts.verb_g3++;
      else if (wt.startsWith("noun_")) counts.noun++;
      else if (wt === "adj_i") counts.adj_i++;
      else if (wt === "adj_na") counts.adj_na++;
    }
    const defs: Array<{
      key: PosSubFilter;
      label: string;
      color: string;
      count: number;
    }> = [
      {
        key: "ALL",
        label: "Tất cả",
        color: theme.secondary,
        count: counts.ALL,
      },
      {
        key: "verb_g1",
        label: "Đ.từ N1",
        color: getPosHex("verb_group1"),
        count: counts.verb_g1,
      },
      {
        key: "verb_g2",
        label: "Đ.từ N2",
        color: getPosHex("verb_group2"),
        count: counts.verb_g2,
      },
      {
        key: "verb_g3",
        label: "Đ.từ N3",
        color: getPosHex("verb_group3"),
        count: counts.verb_g3,
      },
      {
        key: "noun",
        label: "Danh từ",
        color: getPosHex("noun_common"),
        count: counts.noun,
      },
      {
        key: "adj_i",
        label: "Tính từ い",
        color: getPosHex("adj_i"),
        count: counts.adj_i,
      },
      {
        key: "adj_na",
        label: "Tính từ な",
        color: getPosHex("adj_na"),
        count: counts.adj_na,
      },
    ];
    return defs.filter((d) => d.key === "ALL" || d.count > 0);
  }, [compatQuery.data, theme.secondary]);

  // Reset posFilter if switching grammar invalidates the active bucket
  useEffect(() => {
    if (posFilter !== "ALL" && !posBuckets.some((b) => b.key === posFilter)) {
      setPosFilter("ALL");
    }
  }, [posBuckets, posFilter]);

  const filteredCompatible = useMemo(() => {
    const items = compatQuery.data?.items ?? [];
    const q = vocabSearch.trim().toLowerCase();
    return items.filter((item) => {
      const wt = item.vocabulary.wordTypeCode;
      const vg = item.vocabulary.verbGroupNumber;
      if (posFilter === "verb_g1" && wt !== "verb_group1" && vg !== 1)
        return false;
      if (posFilter === "verb_g2" && wt !== "verb_group2" && vg !== 2)
        return false;
      if (posFilter === "verb_g3" && wt !== "verb_group3" && vg !== 3)
        return false;
      if (posFilter === "noun" && !wt.startsWith("noun_")) return false;
      if (posFilter === "adj_i" && wt !== "adj_i") return false;
      if (posFilter === "adj_na" && wt !== "adj_na") return false;
      if (!q) return true;
      return (
        (item.vocabulary.kanji ?? "").toLowerCase().includes(q) ||
        item.vocabulary.hiragana.toLowerCase().includes(q) ||
        item.vocabulary.romaji.toLowerCase().includes(q) ||
        item.vocabulary.primaryMeaningVi.toLowerCase().includes(q)
      );
    });
  }, [compatQuery.data, posFilter, vocabSearch]);

  useEffect(() => {
    setVocabVisibleCount(24);
  }, [selectedGrammarId, vocabJlpt, vocabLessonId, posFilter, vocabSearch]);

  useEffect(() => {
    if (filteredCompatible.length === 0) {
      setSelectedVocabId(null);
      return;
    }
    if (
      !selectedVocabId ||
      !filteredCompatible.some((i) => i.vocabulary.id === selectedVocabId)
    ) {
      setSelectedVocabId(filteredCompatible[0]!.vocabulary.id);
    }
  }, [filteredCompatible, selectedVocabId]);

  const currentGrammar = grammarsQuery.data?.items.find(
    (g) => g.id === selectedGrammarId,
  );
  const currentMatch = filteredCompatible.find(
    (c) => c.vocabulary.id === selectedVocabId,
  );

  // Ensure the active word is always visible in Step 3's inline compatible strip
  const step3StripWords = useMemo(() => {
    const base = filteredCompatible.slice(0, 40);
    if (
      currentMatch &&
      !base.some((e) => e.vocabulary.id === currentMatch.vocabulary.id)
    ) {
      return [currentMatch, ...base];
    }
    return base;
  }, [filteredCompatible, currentMatch]);

  const grammarLessonsWithItems = (
    grammarLessonsQuery.data?.lessons ?? []
  ).filter((l) => l.grammarCount > 0);
  const vocabLessonsWithItems = (vocabLessonsQuery.data?.lessons ?? []).filter(
    (l) => l.vocabCount > 0,
  );
  const selectedGrammarLesson = grammarLessonsWithItems.find(
    (l) => l.id === grammarLessonId,
  );
  const selectedVocabLesson = vocabLessonsWithItems.find(
    (l) => l.id === vocabLessonId,
  );

  const totalCompatibleDisplay =
    posFilter === "ALL" && !vocabSearch.trim()
      ? (compatQuery.data?.totalCompatible ?? filteredCompatible.length)
      : filteredCompatible.length;

  const step2Ref = useRef<React.ComponentRef<typeof View>>(null);
  const step3Ref = useRef<React.ComponentRef<typeof View>>(null);

  const scrollToSection = (
    ref: React.RefObject<React.ComponentRef<typeof View> | null>,
  ) => {
    setTimeout(() => {
      if (Platform.OS === "web") {
        const el = ref.current as unknown as HTMLElement | null;
        if (el && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    }, 90);
  };

  const showCheckResultAlert = (
    result: GrammarExerciseCheckResult,
    xpEarned: number,
  ) => {
    const submitted =
      result.userInputAnalysis?.submittedInput ||
      userGrammarPhrase.trim() ||
      userFullSentence.trim();
    const headerLine = result.overallPassed
      ? `🎉 Chính xác: 「${submitted}」 (+${xpEarned} XP)`
      : `🔍 Phân tích nội dung bạn đã nhập: 「${submitted}」`;
    const summaryLines = [
      `Cụm chuẩn: ${result.expectedSegmentKanji} (${result.expectedSegmentKana})`,
      result.expectedSegmentMeaningVi
        ? `👉 Nghĩa cụm ghép: "${result.expectedSegmentMeaningVi}"`
        : "",
      `Câu mẫu: ${result.suggestedFullSentenceJa}`,
      `🇻🇳 ${result.suggestedFullSentenceVi}`,
    ].filter(Boolean);

    sakuraAlert.show({
      tone: result.overallPassed ? "success" : "warning",
      title: headerLine,
      badge: result.overallPassed ? `+${xpEarned} XP` : "Xem phân tích",
      message: summaryLines.join("\n"),
      details: result.feedbackVi.slice(0, 6),
    });
  };

  const resetAttempt = () => {
    setUserGrammarPhrase("");
    setUserFullSentence("");
    setShowFormulaHint(false);
    setCheckResult(null);
    setAiExamples(null);
    setAiError(null);
  };

  const handlePickRandomVocab = (collapseAfter = false) => {
    if (filteredCompatible.length === 0) return;
    if (filteredCompatible.length === 1) {
      setSelectedVocabId(filteredCompatible[0]!.vocabulary.id);
      resetAttempt();
      if (collapseAfter) setStep2Expanded(false);
      setTimeout(() => phraseInputRef.current?.focus(), 60);
      return;
    }
    // Prefer compatible words not yet completed in this grammar session
    const uncompleted = filteredCompatible.filter(
      (c) =>
        c.vocabulary.id !== selectedVocabId &&
        !completedVocabIds[c.vocabulary.id],
    );
    const pool =
      uncompleted.length > 0
        ? uncompleted
        : filteredCompatible.filter((c) => c.vocabulary.id !== selectedVocabId);
    const chosen =
      pool[Math.floor(Math.random() * pool.length)] ?? filteredCompatible[0]!;
    setSelectedVocabId(chosen.vocabulary.id);
    resetAttempt();
    if (collapseAfter) setStep2Expanded(false);
    setTimeout(() => phraseInputRef.current?.focus(), 60);
  };

  const handleNextVocab = () => {
    if (filteredCompatible.length <= 1) return;
    const idx = filteredCompatible.findIndex(
      (c) => c.vocabulary.id === selectedVocabId,
    );
    const next = filteredCompatible[(idx + 1) % filteredCompatible.length]!;
    setSelectedVocabId(next.vocabulary.id);
    resetAttempt();
    setTimeout(() => phraseInputRef.current?.focus(), 60);
  };

  const handleCheck = async () => {
    if (
      !selectedGrammarId ||
      !currentMatch ||
      (!userGrammarPhrase.trim() && !userFullSentence.trim())
    )
      return;
    setChecking(true);
    try {
      const res = await apiRequest<{
        result: GrammarExerciseCheckResult;
        xpEarned: number;
      }>(`/grammar/${selectedGrammarId}/check-exercise`, {
        method: "POST",
        body: {
          vocabularyId: currentMatch.vocabulary.id,
          userConjugatedInput: userGrammarPhrase.trim(),
          userFullSentence: userFullSentence.trim() || undefined,
        },
      });
      setCheckResult(res);
      showCheckResultAlert(res.result, res.xpEarned);
      if (res.result.overallPassed) {
        setCompletedVocabIds((prev) => ({
          ...prev,
          [currentMatch.vocabulary.id]: true,
        }));
      }
    } catch {
      const localGrammar: GrammarItem = {
        id: selectedGrammarId,
        slug: currentGrammar?.slug ?? "offline",
        titleJa: currentGrammar?.titleJa ?? "",
        titleRomaji: "",
        meaningVi: currentGrammar?.meaningVi ?? "",
        meaningEn: "",
        jlptCode: currentGrammar?.jlptCode ?? "N5",
        lessonId: null,
        summaryVi: "",
        detailedExplanationVi: "",
        followingClauseRuleVi: currentMatch.rule.followingClauseHintVi,
        patterns: [],
        compatibilityRules: [],
      };
      const localRule: GrammarCompatibilityRule = {
        id: currentMatch.rule.id,
        grammarId: selectedGrammarId,
        wordTypeCode: currentMatch.vocabulary
          .wordTypeCode as GrammarCompatibilityRule["wordTypeCode"],
        verbGroupCode:
          currentMatch.vocabulary.verbGroupNumber === 1
            ? "group1"
            : currentMatch.vocabulary.verbGroupNumber === 2
              ? "group2"
              : currentMatch.vocabulary.verbGroupNumber === 3
                ? "group3"
                : null,
        requiredConjugation: currentMatch.rule
          .requiredConjugation as GrammarCompatibilityRule["requiredConjugation"],
        prefixJa: currentMatch.rule.prefixJa ?? "",
        suffixJa: currentMatch.rule.suffixJa,
        suffixKana: currentMatch.rule.suffixKana ?? currentMatch.rule.suffixJa,
        requiredTag: null,
        excludedTag: null,
        transitivityFilter: "any",
        followingClauseType:
          (currentMatch.rule
            .followingClauseType as GrammarCompatibilityRule["followingClauseType"]) ??
          (currentMatch.rule.suffixJa === "あとで"
            ? "after_action"
            : "sentence_end"),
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
        primaryMeaningEn: "",
        wordTypeCode: currentMatch.vocabulary
          .wordTypeCode as VocabularyItem["wordTypeCode"],
        wordTypeNameVi: currentMatch.vocabulary.wordTypeNameVi,
        wordParentCategory: currentMatch.vocabulary.wordTypeCode.startsWith(
          "verb_",
        )
          ? "verb"
          : currentMatch.vocabulary.wordTypeCode.startsWith("adj_")
            ? "adjective"
            : "noun",
        verbGroupCode: localRule.verbGroupCode,
        transitivity: "none",
        jlptCode: (currentMatch.vocabulary.jlptCode as JlptCode) ?? "N5",
        lessonId: null,
        tags: [],
      };
      const result = validateGrammarVocabExercise({
        grammar: localGrammar,
        rule: localRule,
        vocabulary: localVocab,
        userConjugatedInput: userGrammarPhrase.trim(),
        userFullSentence: userFullSentence.trim() || undefined,
        requireFullGrammarSegment: true,
      });
      await submitOrQueueReview({
        skillDomain: "grammar",
        itemId: selectedGrammarId,
        quality: result.overallPassed ? 5 : 1,
      }).catch(() => {});
      const earned = result.overallPassed ? 15 : 3;
      setCheckResult({ result, xpEarned: earned });
      showCheckResultAlert(result, earned);
      if (result.overallPassed) {
        setCompletedVocabIds((prev) => ({
          ...prev,
          [currentMatch.vocabulary.id]: true,
        }));
      }
    } finally {
      setChecking(false);
    }
  };

  const handleGenerateAiExamples = async () => {
    if (!selectedGrammarId || !currentMatch) return;
    setAiError(null);
    setAiLoading(true);
    try {
      const prevSentences = (aiExamples?.examples ?? [])
        .map((ex) => ex.sentenceJa)
        .slice(0, 12);
      const gen = await apiRequest<{
        status: "APPROVED" | "NEEDS_REVIEW" | "REJECTED";
        source: "AI_GENERATED";
        japanese: string;
        hiragana: string;
        romaji: string;
        vietnamese: string;
        grammarUsed: string;
        vocabularyUsed: string;
        conjugatedForm: string;
        grammarExplanation: string;
        vocabularyExplanation: string;
        sentenceExplanation: string;
        usageContext: string;
        naturalness: string;
        additionalExamples: Array<{
          japanese: string;
          hiragana: string;
          vietnamese: string;
        }>;
        validatorPassed: boolean;
        validatorErrors: string[];
        modelUsed: string;
      }>(`/grammar/${selectedGrammarId}/generate-sentence`, {
        method: "POST",
        body: {
          vocabularyId: currentMatch.vocabulary.id,
          userConjugatedAnswer:
            userGrammarPhrase.trim() || currentMatch.expectedSegmentKanji,
          learningLevel: currentGrammar?.jlptCode ?? "N4",
          previousSentences: prevSentences,
        },
      });

      if (!gen.validatorPassed) {
        const reason =
          gen.validatorErrors.join(" ") ||
          gen.sentenceExplanation ||
          "Câu AI tạo ra chưa vượt qua kiểm định độc lập (NEEDS_REVIEW).";
        setAiError(`⚠️ Chưa xác minh (${gen.status}): ${reason}`);
        return;
      }

      const primaryExample: AiExampleItem = {
        sentenceJa: gen.japanese,
        readingKana: gen.hiragana,
        romaji: gen.romaji,
        meaningVi: gen.vietnamese,
        naturalnessNoteVi: `${gen.naturalness || gen.sentenceExplanation}${gen.usageContext ? ` · Ngữ cảnh: ${gen.usageContext}` : ""}`,
        containsTargetWord: true,
        matchedTargetSegment: gen.conjugatedForm,
        breakdown: [
          {
            part: gen.conjugatedForm,
            explanationVi:
              gen.vocabularyExplanation || `Từ vựng ${gen.vocabularyUsed}`,
          },
          { part: gen.grammarUsed, explanationVi: gen.grammarExplanation },
        ],
      };

      const extraExamples: AiExampleItem[] = (gen.additionalExamples ?? []).map(
        (ex) => ({
          sentenceJa: ex.japanese,
          readingKana: ex.hiragana,
          romaji: "",
          meaningVi: ex.vietnamese,
          naturalnessNoteVi: `Nguồn: AI_GENERATED (${gen.modelUsed}) · Đã qua Validator độc lập`,
          containsTargetWord: true,
          matchedTargetSegment: gen.conjugatedForm,
          breakdown: [],
        }),
      );

      setAiExamples({
        isOfficial: false,
        provider: `AI_GENERATED · ${gen.modelUsed}`,
        targetSegmentJa: gen.conjugatedForm,
        targetSegmentKana: gen.hiragana,
        conjugationSummaryVi: `${gen.vocabularyUsed} + ${gen.grammarUsed} → ${gen.conjugatedForm}`,
        examples: [primaryExample, ...extraExamples],
        verificationSummary: {
          totalExamples: 1 + extraExamples.length,
          allMatchTargetWord: true,
          referenceCount: 0,
        },
      });
    } catch (e) {
      const msg = (e as Error).message;
      setAiError(msg);
      sakuraAlert.error("AI Sakura Sensei chưa thể tạo ví dụ", msg);
    } finally {
      setAiLoading(false);
    }
  };

  const cardWidth = isWide ? "31.8%" : "48.2%";

  return (
    <SakuraScreen>
      <ChibiMascot
        mood={
          checkResult?.result.overallPassed
            ? "celebrate"
            : checkResult
              ? "sensei"
              : "guide"
        }
        size={60}
        message={
          checkResult?.result.overallPassed
            ? `Xuất sắc! Bạn đã chia thể và gõ trọn cụm "${checkResult.result.expectedSegmentKanji}" chuẩn xác!`
            : "Chọn mẫu ngữ pháp → chọn từ tương thích → tự gõ trọn cụm chia thể + ngữ pháp để nhớ sâu!"
        }
      />

      {/* ===================================================================== */}
      {/* BƯỚC 1 · CHỌN MẪU NGỮ PHÁP (TRỰC QUAN · GỌN · CÓ TÌM KIẾM & LƯỚI)     */}
      {/* ===================================================================== */}
      <SakuraCard style={styles.stepCard}>
        <Pressable
          onPress={() => setStep1Expanded((v) => !v)}
          style={styles.stepHeaderRow}
        >
          <View style={styles.stepTitleGroup}>
            <View
              style={[styles.stepNumBadge, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.stepNumText}>1</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.stepTitleLine}>
                <Text style={[styles.stepTitle, { color: theme.text }]}>
                  Chọn mẫu ngữ pháp
                </Text>
                <View
                  style={[
                    styles.countPill,
                    { backgroundColor: theme.primarySoft },
                  ]}
                >
                  <Text
                    style={[styles.countPillText, { color: theme.primary }]}
                  >
                    {visibleGrammars.length} mẫu
                  </Text>
                </View>
              </View>
              <Text
                style={[styles.stepCaption, { color: theme.textMuted }]}
                numberOfLines={1}
              >
                {grammarScopeMode === "lesson" && selectedGrammarLesson
                  ? `${selectedGrammarLesson.jlptCode} · Bài ${selectedGrammarLesson.lessonNumber}: ${selectedGrammarLesson.titleVi}`
                  : grammarJlpt === "ALL"
                    ? "Giáo trình JLPT N5–N1"
                    : `Toàn bộ giáo trình ${grammarJlpt}`}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.togglePill,
              { backgroundColor: theme.bgSoft, borderColor: theme.border },
            ]}
          >
            <Text
              style={[styles.togglePillText, { color: theme.textSecondary }]}
            >
              {step1Expanded ? "Thu gọn" : "Mở rộng / Đổi mẫu"}
            </Text>
            <Ionicons
              name={step1Expanded ? "chevron-up" : "chevron-down"}
              size={14}
              color={theme.textSecondary}
            />
          </View>
        </Pressable>

        {/* Compact Selected Grammar Summary Bar (tap to expand/collapse) */}
        {currentGrammar && (
          <Pressable
            onPress={() => setStep1Expanded((v) => !v)}
            style={[
              styles.selectedSummaryBar,
              {
                backgroundColor: theme.primarySoft,
                borderColor: theme.primary + "44",
              },
            ]}
          >
            <JlptBadge level={currentGrammar.jlptCode} />
            {currentGrammar.lessonNumber && (
              <View style={[styles.miniTag, { backgroundColor: theme.card }]}>
                <Text style={[styles.miniTagText, { color: theme.secondary }]}>
                  B{currentGrammar.lessonNumber}
                </Text>
              </View>
            )}
            {currentGrammar.posPrefixLabelVi ? (
              <View
                style={[
                  styles.miniTag,
                  { backgroundColor: theme.secondarySoft },
                ]}
              >
                <Text
                  style={[styles.miniTagText, { color: theme.secondary }]}
                  numberOfLines={1}
                >
                  {currentGrammar.posPrefixLabelVi}
                </Text>
              </View>
            ) : null}
            <Text
              style={[styles.selectedMainText, { color: theme.text }]}
              numberOfLines={1}
            >
              {currentGrammar.titleJa}
            </Text>
            <Text
              style={[styles.selectedSubText, { color: theme.primary }]}
              numberOfLines={1}
            >
              · {currentGrammar.meaningVi}
            </Text>
          </Pressable>
        )}

        {step1Expanded && (
          <View style={styles.pickerBody}>
            {/* Row 1: Segmented Scope Switch + Inline Search */}
            <View style={styles.toolbarRow}>
              <View
                style={[
                  styles.segmentWrap,
                  { backgroundColor: theme.bgSoft, borderColor: theme.border },
                ]}
              >
                <Pressable
                  onPress={() => {
                    setGrammarScopeMode("level");
                    setGrammarLessonId(null);
                  }}
                  style={[
                    styles.segmentBtn,
                    grammarScopeMode === "level" && {
                      backgroundColor: theme.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      {
                        color:
                          grammarScopeMode === "level"
                            ? "#FFFFFF"
                            : theme.textSecondary,
                      },
                    ]}
                  >
                    Cấp N
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setGrammarScopeMode("lesson")}
                  style={[
                    styles.segmentBtn,
                    grammarScopeMode === "lesson" && {
                      backgroundColor: theme.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      {
                        color:
                          grammarScopeMode === "lesson"
                            ? "#FFFFFF"
                            : theme.textSecondary,
                      },
                    ]}
                  >
                    Từng bài
                  </Text>
                </Pressable>
              </View>

              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: theme.inputBg, borderColor: theme.border },
                ]}
              >
                <Ionicons name="search" size={14} color={theme.textMuted} />
                <TextInput
                  value={grammarSearch}
                  onChangeText={setGrammarSearch}
                  placeholder="Tìm mẫu hoặc nghĩa..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.searchInput, { color: theme.text }]}
                />
                {grammarSearch.length > 0 && (
                  <Pressable onPress={() => setGrammarSearch("")} hitSlop={8}>
                    <Ionicons
                      name="close-circle"
                      size={15}
                      color={theme.textMuted}
                    />
                  </Pressable>
                )}
              </View>
            </View>

            {/* Row 2: Compact Level Pills (always 1 clean row) */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.pillRow}
            >
              {JLPT_LIST.map((lvl) => {
                const active = grammarJlpt === lvl;
                return (
                  <Pressable
                    key={`g-lvl-${lvl}`}
                    onPress={() => {
                      setGrammarJlpt(lvl);
                      setGrammarLessonId(null);
                      resetAttempt();
                    }}
                    style={[
                      styles.compactPill,
                      {
                        backgroundColor: active ? theme.primary : theme.bgSoft,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.compactPillText,
                        { color: active ? "#FFFFFF" : theme.textSecondary },
                      ]}
                    >
                      {lvl === "ALL" ? "Tất cả" : lvl}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Conditional Row: Lesson pills ONLY when user selects "Từng bài" */}
            {grammarScopeMode === "lesson" && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.pillRow}
              >
                <Pressable
                  onPress={() => {
                    setGrammarLessonId(null);
                    resetAttempt();
                  }}
                  style={[
                    styles.compactPill,
                    {
                      backgroundColor:
                        grammarLessonId === null
                          ? theme.secondary
                          : theme.bgSoft,
                      borderColor:
                        grammarLessonId === null
                          ? theme.secondary
                          : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.compactPillText,
                      {
                        color:
                          grammarLessonId === null
                            ? "#FFFFFF"
                            : theme.textSecondary,
                      },
                    ]}
                  >
                    Mọi bài
                  </Text>
                </Pressable>
                {grammarLessonsWithItems.map((ls) => {
                  const active = grammarLessonId === ls.id;
                  return (
                    <Pressable
                      key={`g-ls-${ls.id}`}
                      onPress={() => {
                        setGrammarLessonId(ls.id);
                        resetAttempt();
                      }}
                      style={[
                        styles.compactPill,
                        {
                          backgroundColor: active
                            ? theme.secondary
                            : theme.bgSoft,
                          borderColor: active ? theme.secondary : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.compactPillText,
                          { color: active ? "#FFFFFF" : theme.textSecondary },
                        ]}
                      >
                        {ls.jlptCode}·B{ls.lessonNumber} ({ls.grammarCount})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {/* Structured Compact Grammar Cards Grid */}
            <SakuraStateView
              loading={grammarsQuery.isLoading}
              error={
                grammarsQuery.error
                  ? (grammarsQuery.error as Error).message
                  : null
              }
              empty={!grammarsQuery.isLoading && visibleGrammars.length === 0}
              emptyTitle="Không tìm thấy mẫu ngữ pháp phù hợp"
              emptySubtitle="Thử đổi cấp độ JLPT hoặc xóa từ khóa tìm kiếm."
              onRetry={() => grammarsQuery.refetch()}
            >
              <ScrollView
                nestedScrollEnabled
                showsVerticalScrollIndicator
                style={[styles.gridScroll, { maxHeight: 220 }]}
                contentContainerStyle={styles.cardGrid}
              >
                {visibleGrammars.slice(0, grammarVisibleCount).map((g) => {
                  const active = g.id === selectedGrammarId;
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => {
                        setSelectedGrammarId(g.id);
                        setSelectedVocabId(null);
                        setCompletedVocabIds({});
                        resetAttempt();
                        setStep1Expanded(false);
                        setStep2Expanded(true);
                        scrollToSection(step2Ref);
                      }}
                      style={[
                        styles.choiceCard,
                        {
                          width: cardWidth,
                          backgroundColor: active
                            ? theme.primarySoft
                            : theme.bgSoft,
                          borderColor: active ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <View style={styles.choiceTopRow}>
                        <View style={styles.choiceMetaLeft}>
                          <Text
                            style={[
                              styles.microBadge,
                              {
                                backgroundColor: active
                                  ? theme.primary
                                  : theme.card,
                                color: active ? "#FFFFFF" : theme.primary,
                              },
                            ]}
                          >
                            {g.jlptCode}
                          </Text>
                          {g.lessonNumber && (
                            <Text
                              style={[
                                styles.microLesson,
                                { color: theme.textMuted },
                              ]}
                            >
                              B{g.lessonNumber}
                            </Text>
                          )}
                        </View>
                        {active && (
                          <Ionicons
                            name="checkmark-circle"
                            size={16}
                            color={theme.primary}
                          />
                        )}
                      </View>
                      {g.posPrefixLabelVi ? (
                        <Text
                          style={{
                            fontSize: 10.5,
                            fontWeight: "800",
                            color: theme.secondary,
                            marginTop: 3,
                          }}
                          numberOfLines={1}
                        >
                          [{g.posPrefixLabelVi}] +
                        </Text>
                      ) : null}
                      <Text
                        style={[styles.choiceTitleJa, { color: theme.text }]}
                        numberOfLines={1}
                      >
                        {g.titleJa}
                      </Text>
                      <Text
                        style={[
                          styles.choiceMeaningVi,
                          {
                            color: active ? theme.primary : theme.textSecondary,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {g.meaningVi}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {visibleGrammars.length > grammarVisibleCount && (
                <Pressable
                  onPress={() => setGrammarVisibleCount((c) => c + 36)}
                  style={[
                    styles.loadMoreBtn,
                    {
                      borderColor: theme.border,
                      backgroundColor: theme.bgSoft,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "800",
                      color: theme.primary,
                    }}
                  >
                    Xem thêm mẫu ngữ pháp (đang hiện{" "}
                    {Math.min(grammarVisibleCount, visibleGrammars.length)} /{" "}
                    {visibleGrammars.length} mẫu)
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={14}
                    color={theme.primary}
                  />
                </Pressable>
              )}
            </SakuraStateView>
          </View>
        )}
      </SakuraCard>

      {/* ===================================================================== */}
      {/* BƯỚC 2 · CHỌN TỪ VỰNG TƯƠNG THÍCH (TRỰC QUAN · PHÂN LOẠI RÕ · GỌN)    */}
      {/* ===================================================================== */}
      <View ref={step2Ref}>
        <SakuraCard style={styles.stepCard}>
          <View style={styles.stepHeaderRow}>
            <Pressable
              onPress={() => setStep2Expanded((v) => !v)}
              style={styles.stepTitleGroup}
            >
              <View
                style={[
                  styles.stepNumBadge,
                  { backgroundColor: theme.secondary },
                ]}
              >
                <Text style={styles.stepNumText}>2</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.stepTitleLine}>
                  <Text style={[styles.stepTitle, { color: theme.text }]}>
                    Từ vựng tương thích
                  </Text>
                  <View
                    style={[
                      styles.countPill,
                      { backgroundColor: theme.secondarySoft },
                    ]}
                  >
                    <Text
                      style={[styles.countPillText, { color: theme.secondary }]}
                    >
                      {totalCompatibleDisplay} từ hợp lệ
                    </Text>
                  </View>
                </View>
                <Text
                  style={[styles.stepCaption, { color: theme.textMuted }]}
                  numberOfLines={1}
                >
                  {vocabScopeMode === "lesson" && selectedVocabLesson
                    ? `${selectedVocabLesson.jlptCode} · Bài ${selectedVocabLesson.lessonNumber}`
                    : vocabJlpt === "ALL"
                      ? "Chỉ hiện từ ghép được với mẫu ngữ pháp trên"
                      : `Lọc từ tương thích cấp ${vocabJlpt}`}
                </Text>
              </View>
            </Pressable>

            <View style={styles.headerActions}>
              <Pressable
                onPress={() => handlePickRandomVocab(true)}
                disabled={filteredCompatible.length === 0}
                style={[
                  styles.iconActionBtn,
                  {
                    backgroundColor: theme.secondarySoft,
                    borderColor: theme.secondary + "44",
                    opacity: filteredCompatible.length === 0 ? 0.45 : 1,
                  },
                ]}
              >
                <Ionicons name="shuffle" size={14} color={theme.secondary} />
                <Text
                  style={[styles.iconActionText, { color: theme.secondary }]}
                >
                  Ngẫu nhiên
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setStep2Expanded((v) => !v)}
                style={[
                  styles.togglePill,
                  { backgroundColor: theme.bgSoft, borderColor: theme.border },
                ]}
              >
                <Text
                  style={[
                    styles.togglePillText,
                    { color: theme.textSecondary },
                  ]}
                >
                  {step2Expanded ? "Thu gọn" : "Mở rộng / Đổi từ"}
                </Text>
                <Ionicons
                  name={step2Expanded ? "chevron-up" : "chevron-down"}
                  size={15}
                  color={theme.textSecondary}
                />
              </Pressable>
            </View>
          </View>

          {/* Compact Selected Vocab Summary Bar (tap to expand/collapse) */}
          {currentMatch && (
            <Pressable
              onPress={() => setStep2Expanded((v) => !v)}
              style={[
                styles.selectedSummaryBar,
                {
                  backgroundColor: theme.secondarySoft,
                  borderColor: theme.secondary + "44",
                },
              ]}
            >
              <Text
                style={[styles.selectedMainText, { color: theme.text }]}
                numberOfLines={1}
              >
                {currentMatch.vocabulary.kanji ||
                  currentMatch.vocabulary.hiragana}
              </Text>
              {currentMatch.vocabulary.kanji && (
                <Text
                  style={{
                    fontSize: 12,
                    color: theme.secondary,
                    fontWeight: "700",
                  }}
                >
                  ({currentMatch.vocabulary.hiragana})
                </Text>
              )}
              <Text
                style={[styles.selectedSubText, { color: theme.textSecondary }]}
                numberOfLines={1}
              >
                · {currentMatch.vocabulary.primaryMeaningVi}
              </Text>
              <View
                style={[
                  styles.miniPosPill,
                  {
                    backgroundColor:
                      getPosHex(currentMatch.vocabulary.wordTypeCode) + "22",
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 10.5,
                    fontWeight: "800",
                    color: getPosHex(currentMatch.vocabulary.wordTypeCode),
                  }}
                >
                  {getCompactPosLabel(
                    currentMatch.vocabulary.wordTypeCode,
                    currentMatch.vocabulary.verbGroupNumber,
                  )}
                </Text>
              </View>
            </Pressable>
          )}

          {step2Expanded && (
            <View style={styles.pickerBody}>
              {/* Row 1: Segmented Scope Switch + Inline Vocab Search */}
              <View style={styles.toolbarRow}>
                <View
                  style={[
                    styles.segmentWrap,
                    {
                      backgroundColor: theme.bgSoft,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      setVocabScopeMode("level");
                      setVocabLessonId(null);
                    }}
                    style={[
                      styles.segmentBtn,
                      vocabScopeMode === "level" && {
                        backgroundColor: theme.secondary,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color:
                            vocabScopeMode === "level"
                              ? "#FFFFFF"
                              : theme.textSecondary,
                        },
                      ]}
                    >
                      Cấp N
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setVocabScopeMode("lesson")}
                    style={[
                      styles.segmentBtn,
                      vocabScopeMode === "lesson" && {
                        backgroundColor: theme.secondary,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color:
                            vocabScopeMode === "lesson"
                              ? "#FFFFFF"
                              : theme.textSecondary,
                        },
                      ]}
                    >
                      Từng bài
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.searchBox,
                    {
                      backgroundColor: theme.inputBg,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Ionicons name="search" size={14} color={theme.textMuted} />
                  <TextInput
                    value={vocabSearch}
                    onChangeText={setVocabSearch}
                    placeholder="Tìm Kanji, Kana, nghĩa..."
                    placeholderTextColor={theme.textMuted}
                    style={[styles.searchInput, { color: theme.text }]}
                  />
                  {vocabSearch.length > 0 && (
                    <Pressable onPress={() => setVocabSearch("")} hitSlop={8}>
                      <Ionicons
                        name="close-circle"
                        size={15}
                        color={theme.textMuted}
                      />
                    </Pressable>
                  )}
                </View>
              </View>

              {/* Row 2: Compact JLPT Level Pills */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.pillRow}
              >
                {JLPT_LIST.map((lvl) => {
                  const active = vocabJlpt === lvl;
                  return (
                    <Pressable
                      key={`v-lvl-${lvl}`}
                      onPress={() => {
                        setVocabJlpt(lvl);
                        setVocabLessonId(null);
                        resetAttempt();
                      }}
                      style={[
                        styles.compactPill,
                        {
                          backgroundColor: active
                            ? theme.secondary
                            : theme.bgSoft,
                          borderColor: active ? theme.secondary : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.compactPillText,
                          { color: active ? "#FFFFFF" : theme.textSecondary },
                        ]}
                      >
                        {lvl === "ALL" ? "Mọi cấp" : lvl}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Conditional Row: Lesson pills ONLY when "Từng bài" is active */}
              {vocabScopeMode === "lesson" && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.pillRow}
                >
                  <Pressable
                    onPress={() => {
                      setVocabLessonId(null);
                      resetAttempt();
                    }}
                    style={[
                      styles.compactPill,
                      {
                        backgroundColor:
                          vocabLessonId === null ? theme.sky : theme.bgSoft,
                        borderColor:
                          vocabLessonId === null ? theme.sky : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.compactPillText,
                        {
                          color:
                            vocabLessonId === null
                              ? "#FFFFFF"
                              : theme.textSecondary,
                        },
                      ]}
                    >
                      Mọi bài
                    </Text>
                  </Pressable>
                  {vocabLessonsWithItems.map((ls) => {
                    const active = vocabLessonId === ls.id;
                    return (
                      <Pressable
                        key={`v-ls-${ls.id}`}
                        onPress={() => {
                          setVocabLessonId(ls.id);
                          resetAttempt();
                        }}
                        style={[
                          styles.compactPill,
                          {
                            backgroundColor: active ? theme.sky : theme.bgSoft,
                            borderColor: active ? theme.sky : theme.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.compactPillText,
                            { color: active ? "#FFFFFF" : theme.textSecondary },
                          ]}
                        >
                          {ls.jlptCode}·B{ls.lessonNumber}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}

              {/* Row 3: Dynamic POS compatibility breakdown (with real counts & colors) */}
              {posBuckets.length > 2 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.pillRow}
                >
                  {posBuckets.map((b) => {
                    const active = posFilter === b.key;
                    return (
                      <Pressable
                        key={b.key}
                        onPress={() => setPosFilter(b.key)}
                        style={[
                          styles.posPill,
                          {
                            backgroundColor: active ? b.color : theme.bgSoft,
                            borderColor: active ? b.color : b.color + "55",
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.posDot,
                            { backgroundColor: active ? "#FFFFFF" : b.color },
                          ]}
                        />
                        <Text
                          style={[
                            styles.compactPillText,
                            { color: active ? "#FFFFFF" : theme.text },
                          ]}
                        >
                          {b.label} ({b.count})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}

              {/* Structured Compact Vocabulary Cards Grid */}
              <SakuraStateView
                loading={compatQuery.isLoading}
                error={
                  compatQuery.error
                    ? (compatQuery.error as Error).message
                    : null
                }
                empty={
                  !compatQuery.isLoading && filteredCompatible.length === 0
                }
                emptyTitle="Không có từ tương thích trong bộ lọc này"
                emptySubtitle="Hãy chọn 'Mọi cấp', 'Mọi bài' hoặc xóa từ khóa tìm kiếm để xem đầy đủ danh sách."
                onRetry={() => compatQuery.refetch()}
              >
                <ScrollView
                  nestedScrollEnabled
                  showsVerticalScrollIndicator
                  style={[styles.gridScroll, { maxHeight: 248 }]}
                  contentContainerStyle={styles.cardGrid}
                >
                  {filteredCompatible
                    .slice(0, vocabVisibleCount)
                    .map((item) => {
                      const v = item.vocabulary;
                      const active = v.id === selectedVocabId;
                      const done = Boolean(completedVocabIds[v.id]);
                      const posHex = getPosHex(v.wordTypeCode);
                      return (
                        <Pressable
                          key={v.id}
                          onPress={() => {
                            setSelectedVocabId(v.id);
                            resetAttempt();
                            setStep2Expanded(false);
                            scrollToSection(step3Ref);
                            setTimeout(
                              () => phraseInputRef.current?.focus(),
                              140,
                            );
                          }}
                          style={[
                            styles.choiceCard,
                            {
                              width: cardWidth,
                              backgroundColor: active
                                ? theme.primarySoft
                                : done
                                  ? theme.successSoft
                                  : theme.bgSoft,
                              borderColor: active
                                ? theme.primary
                                : done
                                  ? theme.success
                                  : theme.border,
                            },
                          ]}
                        >
                          <View style={styles.choiceTopRow}>
                            <Text
                              style={[
                                styles.vocabWordJa,
                                { color: theme.text },
                              ]}
                              numberOfLines={1}
                            >
                              {v.kanji || v.hiragana}
                            </Text>
                            {active ? (
                              <Ionicons
                                name="checkmark-circle"
                                size={16}
                                color={theme.primary}
                              />
                            ) : done ? (
                              <Ionicons
                                name="checkmark-done-circle"
                                size={16}
                                color={theme.success}
                              />
                            ) : null}
                          </View>
                          {v.kanji && (
                            <Text
                              style={[
                                styles.vocabKana,
                                { color: theme.primary },
                              ]}
                              numberOfLines={1}
                            >
                              {v.hiragana}
                            </Text>
                          )}
                          <Text
                            style={[
                              styles.choiceMeaningVi,
                              { color: theme.textSecondary, marginTop: 2 },
                            ]}
                            numberOfLines={1}
                          >
                            {v.primaryMeaningVi}
                          </Text>
                          <View style={styles.vocabMetaFooter}>
                            <Text
                              style={[
                                styles.vocabPosMini,
                                {
                                  backgroundColor: posHex + "20",
                                  color: posHex,
                                },
                              ]}
                            >
                              {getCompactPosLabel(
                                v.wordTypeCode,
                                v.verbGroupNumber,
                              )}
                            </Text>
                            <Text
                              style={[
                                styles.microLesson,
                                { color: theme.textMuted },
                              ]}
                            >
                              {v.jlptCode}
                              {v.lessonNumber ? `·B${v.lessonNumber}` : ""}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                </ScrollView>

                {filteredCompatible.length > vocabVisibleCount && (
                  <Pressable
                    onPress={() => setVocabVisibleCount((c) => c + 24)}
                    style={[
                      styles.loadMoreBtn,
                      {
                        borderColor: theme.border,
                        backgroundColor: theme.bgSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "800",
                        color: theme.secondary,
                      }}
                    >
                      Xem thêm từ (đang hiện{" "}
                      {Math.min(vocabVisibleCount, filteredCompatible.length)} /{" "}
                      {filteredCompatible.length} từ)
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={14}
                      color={theme.secondary}
                    />
                  </Pressable>
                )}
              </SakuraStateView>
            </View>
          )}
        </SakuraCard>
      </View>

      {/* ===================================================================== */}
      {/* BƯỚC 3 · TỰ CHIA THỂ & NHẬP TRỌN MẪU NGỮ PHÁP ĐỂ GHI NHỚ SÂU          */}
      {/* ===================================================================== */}
      <View ref={step3Ref}>
        {currentMatch && (
          <SakuraCard style={styles.stepCard}>
            <View style={styles.stepHeaderRow}>
              <View style={styles.stepTitleGroup}>
                <View
                  style={[
                    styles.stepNumBadge,
                    { backgroundColor: theme.primary },
                  ]}
                >
                  <Text style={styles.stepNumText}>3</Text>
                </View>
                <Text style={[styles.stepTitle, { color: theme.text }]}>
                  Chia thể & ghép ngữ pháp
                </Text>
              </View>
              {filteredCompatible.length > 1 && (
                <View style={styles.headerActions}>
                  <Pressable
                    onPress={() => handlePickRandomVocab(false)}
                    style={[
                      styles.iconActionBtn,
                      {
                        backgroundColor: theme.secondarySoft,
                        borderColor: theme.secondary + "44",
                      },
                    ]}
                  >
                    <Ionicons
                      name="shuffle"
                      size={13}
                      color={theme.secondary}
                    />
                    <Text
                      style={[
                        styles.iconActionText,
                        { color: theme.secondary },
                      ]}
                    >
                      Ngẫu nhiên
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleNextVocab}
                    style={[
                      styles.iconActionBtn,
                      {
                        backgroundColor: theme.primarySoft,
                        borderColor: theme.primary + "44",
                      },
                    ]}
                  >
                    <Text
                      style={[styles.iconActionText, { color: theme.primary }]}
                    >
                      Từ tiếp
                    </Text>
                    <Ionicons
                      name="arrow-forward"
                      size={13}
                      color={theme.primary}
                    />
                  </Pressable>
                </View>
              )}
            </View>

            {/* Inline Compatible Vocabulary Strip right inside Step 3 for fast typing practice */}
            {filteredCompatible.length > 0 && (
              <View style={{ marginTop: 10 }}>
                <View style={styles.inlineCompatHead}>
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: "800",
                      color: theme.textMuted,
                    }}
                  >
                    Từ vựng tương thích để gõ ({filteredCompatible.length} từ
                    {Object.keys(completedVocabIds).length > 0
                      ? ` · ✓ ${Object.keys(completedVocabIds).length} đạt`
                      : ""}
                    ):
                  </Text>
                  {!step2Expanded && (
                    <Pressable
                      onPress={() => setStep2Expanded(true)}
                      hitSlop={6}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: "800",
                          color: theme.secondary,
                        }}
                      >
                        Mở bộ lọc đầy đủ ▾
                      </Text>
                    </Pressable>
                  )}
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginTop: 6 }}
                >
                  {step3StripWords.map((entry) => {
                    const v = entry.vocabulary;
                    const isCurrent = v.id === selectedVocabId;
                    const isDone = Boolean(completedVocabIds[v.id]);
                    return (
                      <Pressable
                        key={`s3-v-${v.id}`}
                        onPress={() => {
                          setSelectedVocabId(v.id);
                          resetAttempt();
                          setTimeout(() => phraseInputRef.current?.focus(), 60);
                        }}
                        style={[
                          styles.inlineWordChip,
                          {
                            backgroundColor: isCurrent
                              ? theme.primary
                              : isDone
                                ? theme.successSoft
                                : theme.bgSoft,
                            borderColor: isCurrent
                              ? theme.primary
                              : isDone
                                ? theme.success
                                : theme.border,
                          },
                        ]}
                      >
                        {isDone && (
                          <Ionicons
                            name="checkmark-circle"
                            size={13}
                            color={isCurrent ? "#FFFFFF" : theme.success}
                          />
                        )}
                        <Text
                          style={{
                            fontSize: 12.5,
                            fontWeight: isCurrent ? "900" : "800",
                            color: isCurrent ? "#FFFFFF" : theme.text,
                          }}
                        >
                          {v.kanji || v.hiragana}
                        </Text>
                        {v.kanji && (
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: "700",
                              color: isCurrent
                                ? "rgba(255,255,255,0.9)"
                                : theme.primary,
                            }}
                          >
                            ({v.hiragana})
                          </Text>
                        )}
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "600",
                            color: isCurrent
                              ? "rgba(255,255,255,0.88)"
                              : theme.textMuted,
                          }}
                          numberOfLines={1}
                        >
                          · {v.primaryMeaningVi.slice(0, 14)}
                        </Text>
                      </Pressable>
                    );
                  })}
                  {filteredCompatible.length > step3StripWords.length && (
                    <Pressable
                      onPress={() => setStep2Expanded(true)}
                      style={[
                        styles.inlineWordChip,
                        {
                          backgroundColor: theme.secondarySoft,
                          borderColor: theme.secondary + "55",
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: "800",
                          color: theme.secondary,
                        }}
                      >
                        +{filteredCompatible.length - step3StripWords.length} từ
                        nữa ▾
                      </Text>
                    </Pressable>
                  )}
                </ScrollView>
              </View>
            )}

            <View
              style={[
                styles.targetBox,
                { backgroundColor: theme.bgSoft, borderColor: theme.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "baseline",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 26,
                      fontWeight: "900",
                      color: theme.text,
                    }}
                  >
                    {currentMatch.vocabulary.kanji ||
                      currentMatch.vocabulary.hiragana}
                  </Text>
                  <Text
                    style={{
                      fontSize: 14,
                      color: theme.primary,
                      fontWeight: "700",
                    }}
                  >
                    ({currentMatch.vocabulary.hiragana})
                  </Text>
                  {currentGrammar && (
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: "900",
                        color: theme.secondary,
                      }}
                    >
                      + {currentGrammar.titleJa}
                    </Text>
                  )}
                </View>
                <Text
                  style={{
                    fontSize: 13.5,
                    color: theme.textSecondary,
                    fontWeight: "700",
                    marginTop: 2,
                  }}
                >
                  {currentMatch.vocabulary.primaryMeaningVi}
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    gap: 6,
                    marginTop: 6,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <JlptBadge level={currentMatch.vocabulary.jlptCode} />
                  <PosBadge
                    wordTypeCode={currentMatch.vocabulary.wordTypeCode}
                    short
                  />
                  {currentMatch.composition?.positionLabelVi && (
                    <View
                      style={{
                        backgroundColor: theme.secondarySoft,
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                        borderRadius: 8,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "800",
                          color: theme.secondary,
                        }}
                      >
                        📍 {currentMatch.composition.positionLabelVi}
                      </Text>
                    </View>
                  )}
                  {currentMatch.composition?.socialContext &&
                    currentMatch.composition.socialContext.register !==
                      "teineigo" && (
                      <View
                        style={{
                          backgroundColor: theme.primarySoft,
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: 8,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "800",
                            color: theme.primary,
                          }}
                        >
                          {currentMatch.composition.socialContext.register ===
                          "sonkeigo"
                            ? "🎩 "
                            : currentMatch.composition.socialContext
                                  .register === "kenjougo"
                              ? "🙇 "
                              : currentMatch.composition.socialContext
                                    .register === "formal_written"
                                ? "📜 "
                                : "💬 "}
                          {
                            currentMatch.composition.socialContext
                              .registerLabelVi
                          }
                        </Text>
                      </View>
                    )}
                  {currentMatch.vocabulary.lessonNumber && (
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: theme.textMuted,
                      }}
                    >
                      Bài {currentMatch.vocabulary.lessonNumber}
                    </Text>
                  )}
                </View>
                {compatQuery.data?.formulaJa ? (
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "800",
                      color: theme.primary,
                      marginTop: 6,
                    }}
                  >
                    📐 Quy tắc ghép: {compatQuery.data.formulaJa}
                  </Text>
                ) : null}
                {currentMatch.composition?.needsVerification &&
                  currentMatch.composition.verificationReasonVi && (
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: theme.warning,
                        marginTop: 6,
                      }}
                    >
                      🔎 Cần xác minh ngữ cảnh:{" "}
                      {currentMatch.composition.verificationReasonVi}
                    </Text>
                  )}
              </View>
              <SpeakButton
                text={
                  currentMatch.vocabulary.kanji ||
                  currentMatch.vocabulary.hiragana
                }
                size="sm"
              />
            </View>

            {/* Toggleable formula hint */}
            <View style={{ marginTop: 8 }}>
              <SakuraButton
                title={
                  showFormulaHint
                    ? "Ẩn gợi ý quy tắc"
                    : "Xem gợi ý quy tắc chia & ghép"
                }
                icon={showFormulaHint ? "eye-off-outline" : "bulb-outline"}
                variant="ghost"
                onPress={() => setShowFormulaHint((v) => !v)}
                style={{
                  alignSelf: "flex-start",
                  paddingVertical: 4,
                  paddingHorizontal: 8,
                }}
              />
              {showFormulaHint && (
                <View
                  style={[styles.ruleHint, { backgroundColor: theme.bgSoft }]}
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: "800",
                      color: theme.secondary,
                    }}
                  >
                    Quy tắc: {currentMatch.rule.transformationRuleVi}
                  </Text>
                  {currentMatch.composition?.analysisStepsVi?.map((step, i) => (
                    <Text
                      key={`step-${i}`}
                      style={{
                        fontSize: 12,
                        color: theme.textSecondary,
                        marginTop: 3,
                      }}
                    >
                      • {step}
                    </Text>
                  ))}
                  <Text
                    style={{
                      fontSize: 12,
                      color: theme.textMuted,
                      marginTop: 3,
                    }}
                  >
                    Vế sau: {currentMatch.rule.followingClauseHintVi}
                  </Text>
                </View>
              )}
            </View>

            <Text style={[styles.inputLbl, { color: theme.text }]}>
              1. Nhập đầy đủ cả dạng chia thể VÀ mẫu ngữ pháp (Kanji hoặc
              Hiragana):
            </Text>
            <TextInput
              ref={phraseInputRef}
              value={userGrammarPhrase}
              onChangeText={setUserGrammarPhrase}
              onSubmitEditing={handleCheck}
              placeholder="Tự gõ trọn cụm (từ đã chia + mẫu ngữ pháp) để nhớ lâu..."
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: theme.inputBg,
                  borderColor: theme.borderStrong,
                  color: theme.text,
                },
              ]}
            />

            <Text
              style={[styles.inputLbl, { color: theme.text, marginTop: 10 }]}
            >
              2. (Tùy chọn) Tự đặt cả câu hoàn chỉnh chứa cụm ngữ pháp trên:
            </Text>
            <TextInput
              value={userFullSentence}
              onChangeText={setUserFullSentence}
              onSubmitEditing={handleCheck}
              placeholder="Nhập câu tiếng Nhật đầy đủ (có ngữ cảnh & vế sau tự nhiên)..."
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: theme.inputBg,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
            />

            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <SakuraButton
                title="Kiểm tra đáp án"
                icon="checkmark-circle"
                loading={checking}
                disabled={!userGrammarPhrase.trim() && !userFullSentence.trim()}
                onPress={handleCheck}
                style={{ flex: 1 }}
              />
              <SakuraButton
                title="AI tạo ví dụ"
                icon="sparkles"
                variant="secondary"
                loading={aiLoading}
                onPress={handleGenerateAiExamples}
                style={{ flex: 1 }}
              />
            </View>
          </SakuraCard>
        )}

        {/* Rule-Based Verification Feedback */}
        {/* {checkResult && (
          <SakuraCard
            style={{
              marginTop: 12,
              backgroundColor: checkResult.result.overallPassed
                ? theme.successSoft
                : theme.dangerSoft,
              borderColor: checkResult.result.overallPassed
                ? theme.success
                : theme.danger,
            }}
          >
            <Text
              style={{ fontSize: 16, fontWeight: "900", color: theme.text }}
            >
              {checkResult.result.overallPassed
                ? `🎉 Chính xác: 「${checkResult.result.userInputAnalysis?.submittedInput || checkResult.result.expectedSegmentKanji}」! ${checkResult.xpEarned ? `(+${checkResult.xpEarned} XP)` : ""}`
                : `🔍 Phân tích nội dung bạn đã nhập: 「${checkResult.result.userInputAnalysis?.submittedInput || userGrammarPhrase || userFullSentence}」`}
            </Text>

            {checkResult.result.userInputAnalysis && (
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 6,
                  marginTop: 8,
                }}
              >
                <View
                  style={{
                    backgroundColor: theme.card,
                    borderRadius: 999,
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "800",
                      color: theme.secondary,
                    }}
                  >
                    ✍️ Dạng chữ:{" "}
                    {checkResult.result.userInputAnalysis.inputScript ===
                    "hiragana"
                      ? "Hiragana"
                      : checkResult.result.userInputAnalysis.inputScript ===
                          "kanji_mixed"
                        ? "Kanji / Hỗn hợp"
                        : checkResult.result.userInputAnalysis.inputScript ===
                            "katakana"
                          ? "Katakana"
                          : "Romaji"}
                  </Text>
                </View>
                <View
                  style={{
                    backgroundColor: checkResult.result.userInputAnalysis
                      .isSemanticallyPlausible
                      ? theme.successSoft
                      : theme.dangerSoft,
                    borderRadius: 999,
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "800",
                      color: checkResult.result.userInputAnalysis
                        .isSemanticallyPlausible
                        ? theme.success
                        : theme.danger,
                    }}
                  >
                    {checkResult.result.userInputAnalysis
                      .isSemanticallyPlausible
                      ? "✓ Hợp nghĩa & đúng thực tế"
                      : "✕ Chưa hợp nghĩa thực tế"}
                  </Text>
                </View>
                {checkResult.result.userInputAnalysis.isCustomWordAccepted &&
                  checkResult.result.userInputAnalysis
                    .matchedAlternativeWord && (
                    <View
                      style={{
                        backgroundColor: theme.primarySoft,
                        borderRadius: 999,
                        paddingHorizontal: 9,
                        paddingVertical: 3,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "800",
                          color: theme.primary,
                        }}
                      >
                        ✨ Duyệt từ bạn tự ghép:{" "}
                        {checkResult.result.userInputAnalysis
                          .matchedAlternativeWord.kanji ||
                          checkResult.result.userInputAnalysis
                            .matchedAlternativeWord.hiragana}
                      </Text>
                    </View>
                  )}
              </View>
            )}

            {checkResult.result.feedbackVi.map((fb, idx) => (
              <Text
                key={idx}
                style={{
                  fontSize: 13.5,
                  color: theme.text,
                  marginTop: 6,
                  lineHeight: 20,
                }}
              >
                {fb}
              </Text>
            ))}

            {checkResult.result.sentenceEvaluation && (
              <View
                style={[
                  styles.suggestBox,
                  {
                    backgroundColor: theme.card,
                    borderWidth: 1,
                    borderColor:
                      checkResult.result.sentenceEvaluation.status ===
                      "excellent"
                        ? theme.success
                        : checkResult.result.sentenceEvaluation.status ===
                            "good"
                          ? theme.warning
                          : theme.danger,
                  },
                ]}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: "900",
                      color: theme.secondary,
                      flex: 1,
                    }}
                  >
                    📝 PHÂN TÍCH CÂU HOÀN CHỈNH BẠN TỰ ĐẶT
                  </Text>
                  <View
                    style={{
                      backgroundColor:
                        checkResult.result.sentenceEvaluation.status ===
                        "excellent"
                          ? theme.successSoft
                          : checkResult.result.sentenceEvaluation.status ===
                              "good"
                            ? theme.warningSoft
                            : theme.dangerSoft,
                      borderRadius: 999,
                      paddingHorizontal: 9,
                      paddingVertical: 3,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "900",
                        color:
                          checkResult.result.sentenceEvaluation.status ===
                          "excellent"
                            ? theme.success
                            : checkResult.result.sentenceEvaluation.status ===
                                "good"
                              ? theme.warning
                              : theme.danger,
                      }}
                    >
                      {checkResult.result.sentenceEvaluation.status ===
                      "excellent"
                        ? "Xuất sắc"
                        : checkResult.result.sentenceEvaluation.status ===
                            "good"
                          ? "Khá tốt"
                          : "Cần sửa"}{" "}
                      · {checkResult.result.sentenceEvaluation.score}/100
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    marginTop: 6,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight: "900",
                      color: theme.text,
                      flex: 1,
                    }}
                  >
                    「{checkResult.result.sentenceEvaluation.submittedSentence}
                    」
                  </Text>
                  <SpeakButton
                    text={
                      checkResult.result.sentenceEvaluation.submittedSentence
                    }
                    size="sm"
                  />
                </View>

                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 6,
                    marginTop: 8,
                  }}
                >
                  {[
                    {
                      ok: checkResult.result.sentenceEvaluation
                        .hasTargetSegment,
                      label: "Đúng cụm ngữ pháp",
                    },
                    {
                      ok: checkResult.result.sentenceEvaluation
                        .hasContextBefore,
                      label: "Có ngữ cảnh trước",
                    },
                    {
                      ok: checkResult.result.sentenceEvaluation
                        .hasFollowingClause,
                      label: "Đủ vế sau",
                    },
                    {
                      ok: checkResult.result.sentenceEvaluation.hasProperEnding,
                      label: "Kết câu tự nhiên",
                    },
                  ].map((chk, ci) => (
                    <View
                      key={ci}
                      style={{
                        backgroundColor: chk.ok
                          ? theme.successSoft
                          : theme.bgSoft,
                        borderRadius: 999,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "800",
                          color: chk.ok ? theme.success : theme.textMuted,
                        }}
                      >
                        {chk.ok ? "✓" : "○"} {chk.label}
                      </Text>
                    </View>
                  ))}
                </View>

                {checkResult.result.sentenceEvaluation.feedbackVi.map(
                  (line, si) => (
                    <Text
                      key={`sf-${si}`}
                      style={{
                        fontSize: 12.5,
                        color: theme.text,
                        marginTop: 5,
                        lineHeight: 18,
                      }}
                    >
                      {line}
                    </Text>
                  ),
                )}

                {checkResult.result.sentenceEvaluation.suggestionsVi.length >
                  0 && (
                  <View
                    style={{
                      marginTop: 6,
                      paddingTop: 6,
                      borderTopWidth: 1,
                      borderTopColor: theme.border,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "800",
                        color: theme.primary,
                      }}
                    >
                      💡 Gợi ý hoàn thiện:
                    </Text>
                    {checkResult.result.sentenceEvaluation.suggestionsVi.map(
                      (sug, sgi) => (
                        <Text
                          key={`ss-${sgi}`}
                          style={{
                            fontSize: 12.5,
                            color: theme.textSecondary,
                            marginTop: 3,
                          }}
                        >
                          • {sug}
                        </Text>
                      ),
                    )}
                  </View>
                )}
              </View>
            )}

            <View style={[styles.suggestBox, { backgroundColor: theme.card }]}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "800",
                    color: theme.primary,
                  }}
                >
                  TRỌN CỤM & CÂU MẪU CHUẨN:
                </Text>
                <SpeakButton
                  text={checkResult.result.suggestedFullSentenceJa}
                  label="Nghe"
                  size="sm"
                />
              </View>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "900",
                  color: theme.secondary,
                  marginTop: 4,
                }}
              >
                Cụm chuẩn: {checkResult.result.expectedSegmentKanji} (
                {checkResult.result.expectedSegmentKana})
              </Text>
              {(checkResult.result.expectedSegmentMeaningVi ||
                checkResult.result.composition?.expectedSegmentMeaningVi) && (
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: "800",
                    color: theme.primary,
                    marginTop: 3,
                  }}
                >
                  👉 Nghĩa cụm ghép: "
                  {checkResult.result.expectedSegmentMeaningVi ||
                    checkResult.result.composition?.expectedSegmentMeaningVi}
                  "
                </Text>
              )}
              <Text
                style={{
                  fontSize: 17,
                  fontWeight: "900",
                  color: theme.text,
                  marginTop: 4,
                }}
              >
                {checkResult.result.suggestedFullSentenceJa}
              </Text>
              <Text style={{ fontSize: 13, color: theme.primary }}>
                {checkResult.result.suggestedFullSentenceKana}
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  color: theme.textSecondary,
                  marginTop: 4,
                }}
              >
                {checkResult.result.suggestedFullSentenceVi}
              </Text>

              <View style={{ marginTop: 10, gap: 4 }}>
                {checkResult.result.breakdownVi.map((b, idx) => (
                  <Text
                    key={idx}
                    style={{ fontSize: 12.5, color: theme.textSecondary }}
                  >
                    •{" "}
                    <Text style={{ fontWeight: "800", color: theme.text }}>
                      {b.segment}:
                    </Text>{" "}
                    {b.roleVi}
                  </Text>
                ))}
              </View>
            </View>

            {filteredCompatible.length > 1 && (
              <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                <SakuraButton
                  title="Từ tiếp theo →"
                  icon="arrow-forward-circle"
                  onPress={handleNextVocab}
                  style={{ flex: 1.2 }}
                />
                <SakuraButton
                  title="Ngẫu nhiên"
                  icon="shuffle"
                  variant="outline"
                  onPress={() => handlePickRandomVocab(false)}
                  style={{ flex: 1 }}
                />
              </View>
            )}
          </SakuraCard>
        )} */}

        {/* AI Generated Grounded Examples */}
        {aiError && (
          <SakuraCard style={{ marginTop: 12, borderColor: theme.danger }}>
            <Text style={{ color: theme.danger, fontWeight: "700" }}>
              ⚠️ {aiError}
            </Text>
          </SakuraCard>
        )}

        {aiExamples && (
          <SakuraCard style={{ marginTop: 12, borderColor: theme.secondary }}>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 6,
                marginBottom: 8,
              }}
            >
              <Text
                style={{
                  fontSize: 14.5,
                  fontWeight: "900",
                  color: theme.secondary,
                  flexShrink: 1,
                }}
              >
                ✨ Ví dụ tạo bởi AI Sakura Sensei
              </Text>
              <View
                style={{
                  backgroundColor: theme.secondarySoft,
                  borderRadius: 999,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                }}
              >
                <Text
                  style={{
                    fontSize: 10.5,
                    fontWeight: "700",
                    color: theme.secondary,
                  }}
                >
                  AI Generated · Không phải từ điển chính thức
                </Text>
              </View>
            </View>
            <Text
              style={{
                fontSize: 13,
                color: theme.textSecondary,
                marginBottom: 10,
                lineHeight: 19,
              }}
            >
              {aiExamples.conjugationSummaryVi}
            </Text>

            {aiExamples.examples.map((ex, idx) => (
              <View
                key={idx}
                style={[
                  styles.aiExCard,
                  { backgroundColor: theme.bgSoft, borderColor: theme.border },
                ]}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 8,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    {(ex.containsTargetWord ?? true) &&
                    (ex.matchedTargetSegment || aiExamples.targetSegmentJa) ? (
                      <View
                        style={{
                          alignSelf: "flex-start",
                          backgroundColor: theme.successSoft,
                          borderRadius: 999,
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          marginBottom: 5,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 10.5,
                            fontWeight: "800",
                            color: theme.success,
                          }}
                        >
                          ✓ Khớp đúng cụm:{" "}
                          {ex.matchedTargetSegment ||
                            aiExamples.targetSegmentJa}
                        </Text>
                      </View>
                    ) : null}
                    <Text
                      style={{
                        fontSize: 17,
                        fontWeight: "900",
                        color: theme.text,
                      }}
                    >
                      {ex.sentenceJa}
                    </Text>
                    <Text
                      style={{
                        fontSize: 12.5,
                        color: theme.primary,
                        marginTop: 2,
                      }}
                    >
                      {ex.readingKana}
                    </Text>
                    <Text
                      style={{
                        fontSize: 13.5,
                        fontWeight: "700",
                        color: theme.text,
                        marginTop: 4,
                      }}
                    >
                      {ex.meaningVi}
                    </Text>
                  </View>
                  <SpeakButton text={ex.sentenceJa} size="sm" />
                </View>
                <View style={{ marginTop: 8, gap: 4 }}>
                  {ex.breakdown.map((b, bi) => (
                    <Text
                      key={bi}
                      style={{
                        fontSize: 12,
                        color: theme.textSecondary,
                        lineHeight: 17,
                      }}
                    >
                      •{" "}
                      <Text style={{ fontWeight: "800", color: theme.text }}>
                        {b.part}:
                      </Text>{" "}
                      {b.explanationVi}
                    </Text>
                  ))}
                </View>
              </View>
            ))}

            {aiExamples.referenceExamples &&
              aiExamples.referenceExamples.length > 0 && (
                <View
                  style={{
                    marginTop: 10,
                    paddingTop: 10,
                    borderTopWidth: 1,
                    borderTopColor: theme.border,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "800",
                      color: theme.textMuted,
                      marginBottom: 6,
                    }}
                  >
                    📚 Câu tham khảo khác cùng mẫu ngữ pháp (từ vựng khác để đối
                    chiếu):
                  </Text>
                  {aiExamples.referenceExamples.map((ex, idx) => (
                    <View
                      key={`ref-${idx}`}
                      style={[
                        styles.aiExCard,
                        {
                          backgroundColor: theme.cardElevated,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 8,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              fontSize: 15,
                              fontWeight: "800",
                              color: theme.text,
                            }}
                          >
                            {ex.sentenceJa}
                          </Text>
                          <Text
                            style={{
                              fontSize: 11.5,
                              color: theme.primary,
                              marginTop: 2,
                            }}
                          >
                            {ex.readingKana}
                          </Text>
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: "600",
                              color: theme.textSecondary,
                              marginTop: 3,
                            }}
                          >
                            {ex.meaningVi}
                          </Text>
                        </View>
                        <SpeakButton text={ex.sentenceJa} size="sm" />
                      </View>
                    </View>
                  ))}
                </View>
              )}
          </SakuraCard>
        )}
      </View>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  stepCard: { marginTop: 12, padding: 13 },
  stepHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  stepTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    flex: 1,
  },
  stepNumBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "900" },
  stepTitleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  stepTitle: { fontSize: 14.5, fontWeight: "900" },
  stepCaption: { fontSize: 11.5, marginTop: 1 },
  countPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  countPillText: { fontSize: 11, fontWeight: "800" },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  iconActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  iconActionText: { fontSize: 11.5, fontWeight: "800" },
  togglePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  togglePillText: { fontSize: 11.5, fontWeight: "700" },
  selectedSummaryBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 9,
    flexWrap: "nowrap",
  },
  selectedMainText: { fontSize: 14.5, fontWeight: "900", flexShrink: 0 },
  selectedSubText: { fontSize: 12.5, fontWeight: "700", flex: 1 },
  miniTag: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 6 },
  miniTagText: { fontSize: 10.5, fontWeight: "800" },
  miniPosPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  pickerBody: { marginTop: 10, gap: 8 },
  toolbarRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  segmentWrap: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: 1,
    padding: 2,
  },
  segmentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  segmentText: { fontSize: 11.5, fontWeight: "800" },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  searchInput: { flex: 1, fontSize: 12.5, paddingVertical: 1 },
  pillRow: { flexGrow: 0 },
  compactPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  posPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  posDot: { width: 7, height: 7, borderRadius: 3.5 },
  compactPillText: { fontSize: 11.5, fontWeight: "800" },
  gridScroll: { width: "100%" },
  cardGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    paddingVertical: 2,
  },
  choiceCard: {
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  choiceTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  choiceMetaLeft: { flexDirection: "row", alignItems: "center", gap: 4 },
  microBadge: {
    fontSize: 10,
    fontWeight: "900",
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    overflow: "hidden",
  },
  microLesson: { fontSize: 10.5, fontWeight: "700" },
  choiceTitleJa: { fontSize: 14, fontWeight: "900", marginTop: 4 },
  choiceMeaningVi: { fontSize: 11.5, fontWeight: "600", marginTop: 1 },
  vocabWordJa: { fontSize: 15, fontWeight: "900", flex: 1 },
  vocabKana: { fontSize: 11, fontWeight: "700", marginTop: 1 },
  vocabMetaFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 5,
    gap: 4,
  },
  vocabPosMini: {
    fontSize: 10,
    fontWeight: "800",
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    overflow: "hidden",
  },
  loadMoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 6,
  },
  targetBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 10,
    gap: 10,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  inlineCompatHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  inlineWordChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  ruleHint: { padding: 10, borderRadius: 10, marginTop: 6 },
  inputLbl: {
    fontSize: 12.5,
    fontWeight: "700",
    marginTop: 10,
    marginBottom: 5,
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  suggestBox: { padding: 12, borderRadius: 12, marginTop: 12 },
  aiExCard: { padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 10 },
});
