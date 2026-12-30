import { Ionicons } from "@expo/vector-icons";
import type { JlptCode } from "@sakura/shared";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { LinearTransition, ZoomIn } from "react-native-reanimated";
import { ChibiMascot } from "../../../components/ChibiMascot";
import { JlptBadge } from "../../../components/PosBadge";
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from "../../../components/SakuraPrimitives";
import { apiRequest } from "../../../lib/api";
import { useAppStore } from "../../../store/useAppStore";
import { useSakuraTheme } from "../../../theme/sakuraTheme";

interface SentenceToken {
  token_order: number;
  surface_ja: string;
  reading_kana: string;
  grammatical_role_vi: string;
  is_grammar_target?: number | boolean;
}

interface SentenceItem {
  id: number;
  textJa: string;
  readingKana: string;
  meaningVi: string;
  jlptCode: string;
  lessonId?: number | null;
  lessonNumber?: number | null;
  lessonTitleVi?: string | null;
  grammarTitleJa: string | null;
  grammarMeaningVi?: string | null;
  grammarSummaryVi?: string | null;
  tokens: SentenceToken[];
}

interface TileItem {
  key: string;
  text: string;
  readingKana: string;
  isDistractor: boolean;
}

type BuilderDifficulty = "basic" | "advanced";

const JLPT_FILTERS: Array<"ALL" | JlptCode> = [
  "ALL",
  "N5",
  "N4",
  "N3",
  "N2",
  "N1",
];

const FALLBACK_DECOYS: Array<{ text: string; readingKana: string }> = [
  { text: "だから、", readingKana: "だから、" },
  { text: "しかし", readingKana: "しかし" },
  { text: "昨日", readingKana: "きのう" },
  { text: "あまり", readingKana: "あまり" },
  { text: "いつも", readingKana: "いつも" },
  { text: "けれど、", readingKana: "けれど、" },
  { text: "ために", readingKana: "ために" },
  { text: "ません。", readingKana: "ません。" },
  { text: "ながら、", readingKana: "ながら、" },
  { text: "とても", readingKana: "とても" },
];

function hasKanji(text: string): boolean {
  return /[\u4E00-\u9FFF]/.test(text);
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function pickDistractors(
  current: SentenceItem,
  allItems: SentenceItem[],
  count: number,
): TileItem[] {
  const existingSurfaces = new Set(current.tokens.map((t) => t.surface_ja));
  const candidates: Array<{ text: string; readingKana: string }> = [];

  // Pull realistic decoy tokens from other sentences at the same JLPT level first
  const peerPool = allItems.filter(
    (s) => s.id !== current.id && s.jlptCode === current.jlptCode,
  );
  const sourcePool =
    peerPool.length >= 3
      ? peerPool
      : allItems.filter((s) => s.id !== current.id);

  for (const s of shuffleArray(sourcePool).slice(0, 14)) {
    for (const tok of s.tokens) {
      if (
        tok.surface_ja &&
        tok.surface_ja.length <= 12 &&
        !existingSurfaces.has(tok.surface_ja) &&
        !candidates.some((c) => c.text === tok.surface_ja)
      ) {
        candidates.push({
          text: tok.surface_ja,
          readingKana: tok.reading_kana || tok.surface_ja,
        });
      }
    }
  }

  for (const fb of FALLBACK_DECOYS) {
    if (
      !existingSurfaces.has(fb.text) &&
      !candidates.some((c) => c.text === fb.text)
    ) {
      candidates.push(fb);
    }
  }

  return shuffleArray(candidates)
    .slice(0, count)
    .map((d, i) => ({
      key: `${current.id}-decoy-${i}-${d.text}`,
      text: d.text,
      readingKana: d.readingKana,
      isDistractor: true,
    }));
}

export default function SentenceBuilderScreen() {
  const theme = useSakuraTheme();
  const globalShowHiragana = useAppStore((s) => s.settings.showHiragana);
  const completedSentenceIds = useAppStore((s) => s.completedSentenceIds);
  const markSentenceCompleted = useAppStore((s) => s.markSentenceCompleted);

  const [jlpt, setJlpt] = useState<"ALL" | JlptCode>("ALL");
  const [studyMode, setStudyMode] = useState<"new" | "review">("new");
  const [difficulty, setDifficulty] = useState<BuilderDifficulty>("basic");
  const [showFurigana, setShowFurigana] = useState<boolean>(globalShowHiragana);
  const [idx, setIdx] = useState(0);
  const [deckSeed, setDeckSeed] = useState(0);
  const [available, setAvailable] = useState<TileItem[]>([]);
  const [selected, setSelected] = useState<TileItem[]>([]);
  const [activeDecoys, setActiveDecoys] = useState<TileItem[]>([]);
  const [result, setResult] = useState<{
    isCorrect: boolean;
    explanationVi: string;
    xpEarned: number;
    sentence: SentenceItem;
  } | null>(null);
  const [checking, setChecking] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["sentences-builder", jlpt],
    queryFn: () => {
      const qs = new URLSearchParams({
        limit: "120",
        tokenizedOnly: "1",
        preferLong: "1",
      });
      if (jlpt !== "ALL") qs.set("jlpt", jlpt);
      return apiRequest<{ total: number; items: SentenceItem[] }>(
        `/sentences?${qs.toString()}`,
      );
    },
  });

  const allValidItems = useMemo(
    () =>
      (data?.items ?? []).filter(
        (s) => Array.isArray(s.tokens) && s.tokens.length >= 3,
      ),
    [data?.items],
  );

  // Shuffled deck split by studyMode:
  // - 'new': excludes sentences already answered (completedSentenceIds)
  // - 'review': only sentences already answered (completedSentenceIds)
  const items = useMemo(() => {
    const completedSet = new Set(completedSentenceIds);
    const filtered =
      studyMode === "review"
        ? allValidItems.filter((s) => completedSet.has(s.id))
        : allValidItems.filter((s) => !completedSet.has(s.id));
    return shuffleArray(filtered);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allValidItems, studyMode, jlpt, deckSeed]);

  const newCount = useMemo(() => {
    const completedSet = new Set(completedSentenceIds);
    return allValidItems.filter((s) => !completedSet.has(s.id)).length;
  }, [allValidItems, completedSentenceIds]);

  const reviewCount = useMemo(() => {
    const completedSet = new Set(completedSentenceIds);
    return allValidItems.filter((s) => completedSet.has(s.id)).length;
  }, [allValidItems, completedSentenceIds]);

  const totalAvailable = items.length;
  const current = items[idx % Math.max(1, items.length)];

  useEffect(() => {
    setIdx(0);
  }, [jlpt, studyMode]);

  useEffect(() => {
    if (!current) return;
    const realTiles: TileItem[] = current.tokens.map((t, i) => ({
      key: `${current.id}-${i}`,
      text: t.surface_ja,
      readingKana: t.reading_kana || t.surface_ja,
      isDistractor: false,
    }));
    const decoyCount =
      difficulty === "advanced" ? (current.tokens.length >= 5 ? 3 : 2) : 0;
    const decoys =
      decoyCount > 0 ? pickDistractors(current, allValidItems, decoyCount) : [];
    setActiveDecoys(decoys);
    setAvailable(shuffleArray([...realTiles, ...decoys]));
    setSelected([]);
  }, [current?.id, idx, difficulty, allValidItems.length]);

  const pickTile = (tile: TileItem) => {
    setAvailable((prev) => prev.filter((t) => t.key !== tile.key));
    setSelected((prev) => [...prev, tile]);
    setResult(null);
  };

  const removeTile = (tile: TileItem) => {
    setSelected((prev) => prev.filter((t) => t.key !== tile.key));
    setAvailable((prev) => [...prev, tile]);
    setResult(null);
  };

  const handleReset = () => {
    if (!current) return;
    const all = [...available, ...selected];
    setAvailable(shuffleArray(all));
    setSelected([]);
    setResult(null);
  };

  const handleRandom = () => {
    if (items.length <= 1) return;
    let next = Math.floor(Math.random() * items.length);
    if (next === idx % items.length) next = (idx + 1) % items.length;
    setIdx(next);
  };

  const handleCheck = async () => {
    if (!current || selected.length === 0) return;
    setChecking(true);
    try {
      const res = await apiRequest<{
        evaluation?: { isCorrect: boolean; explanationVi: string };
        result?: { isCorrect: boolean; explanationVi: string };
        xpEarned?: number;
      }>("/sentences/check-order", {
        method: "POST",
        body: {
          sentenceId: current.id,
          selectedTokens: selected.map((s) => s.text),
          expectedTokens: current.tokens.map((t) => t.surface_ja),
        },
      });
      const ev = res.evaluation ?? res.result;
      const pickedDecoys = selected.filter((t) => t.isDistractor);
      let explanation = ev?.explanationVi ?? "";
      if (pickedDecoys.length > 0 && !ev?.isCorrect) {
        explanation += ` Lưu ý: Bạn đã chọn nhầm mảnh gây nhiễu (${pickedDecoys.map((d) => `「${d.text}」`).join(", ")}).`;
      }
      const isCorrect = Boolean(ev?.isCorrect);
      const xpEarned =
        res.xpEarned ??
        (isCorrect ? (difficulty === "advanced" ? 20 : 12) : 0);
      markSentenceCompleted(current.id);
      setResult({
        isCorrect,
        explanationVi: explanation,
        xpEarned,
        sentence: current,
      });
    } finally {
      setChecking(false);
    }
  };

  const renderTileContent = (tile: TileItem, isSelectedStyle: boolean) => {
    const showKanaLine =
      showFurigana &&
      hasKanji(tile.text) &&
      tile.readingKana &&
      tile.readingKana !== tile.text;
    return (
      <View style={{ alignItems: "center" }}>
        {showKanaLine && (
          <Text
            style={{
              fontSize: 10.5,
              fontWeight: "700",
              color: isSelectedStyle ? "rgba(255,255,255,0.92)" : theme.primary,
              marginBottom: 1,
            }}
          >
            {tile.readingKana}
          </Text>
        )}
        <Text
          style={{
            color: isSelectedStyle ? "#FFF" : theme.text,
            fontSize: 15.5,
            fontWeight: "800",
          }}
        >
          {tile.text}
        </Text>
      </View>
    );
  };

  return (
    <SakuraScreen>
      <ChibiMascot
        mood={result?.isCorrect ? "celebrate" : "guide"}
        size={60}
        message={`Kho ${totalAvailable} câu thực tế theo bài học (${jlpt === "ALL" ? "N5–N1" : jlpt})! Chọn chế độ Nâng cao để thử sức lọc mảnh gây nhiễu nhé.`}
      />

      {/* JLPT Filter Row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginTop: 10 }}
      >
        {JLPT_FILTERS.map((lv) => (
          <SakuraChip
            key={lv}
            label={lv === "ALL" ? "Tất cả JLPT" : lv}
            active={jlpt === lv}
            onPress={() => setJlpt(lv)}
          />
        ))}
      </ScrollView>

      {/* Study Mode Toggle: Học mới vs Ôn tập */}
      <View style={[styles.controlsBar, { marginBottom: 8 }]}>
        <View
          style={[
            styles.modeSwitch,
            { backgroundColor: theme.card, borderColor: theme.border, flex: 1 },
          ]}
        >
          <Pressable
            onPress={() => setStudyMode("new")}
            style={[
              styles.modeBtn,
              { flex: 1, alignItems: "center" },
              studyMode === "new" && { backgroundColor: theme.primary },
            ]}
          >
            <Text
              style={[
                styles.modeBtnText,
                { color: studyMode === "new" ? "#FFF" : theme.textSecondary },
              ]}
            >
              ✨ Học mới ({newCount})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setStudyMode("review")}
            style={[
              styles.modeBtn,
              { flex: 1, alignItems: "center" },
              studyMode === "review" && { backgroundColor: theme.secondary },
            ]}
          >
            <Text
              style={[
                styles.modeBtnText,
                { color: studyMode === "review" ? "#FFF" : theme.textSecondary },
              ]}
            >
              🔁 Ôn tập ({reviewCount})
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Difficulty & Furigana Quick Bar */}
      <View style={styles.controlsBar}>
        <View
          style={[
            styles.modeSwitch,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <Pressable
            onPress={() => setDifficulty("basic")}
            style={[
              styles.modeBtn,
              difficulty === "basic" && { backgroundColor: theme.primary },
            ]}
          >
            <Text
              style={[
                styles.modeBtnText,
                {
                  color: difficulty === "basic" ? "#FFF" : theme.textSecondary,
                },
              ]}
            >
              Cơ bản
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setDifficulty("advanced")}
            style={[
              styles.modeBtn,
              difficulty === "advanced" && { backgroundColor: theme.secondary },
            ]}
          >
            <Text
              style={[
                styles.modeBtnText,
                {
                  color:
                    difficulty === "advanced" ? "#FFF" : theme.textSecondary,
                },
              ]}
            >
              Nâng cao (+Nhiễu)
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => setShowFurigana((v) => !v)}
          style={[
            styles.furiToggle,
            {
              backgroundColor: showFurigana ? theme.primarySoft : theme.card,
              borderColor: showFurigana ? theme.primary : theme.border,
            },
          ]}
        >
          <Ionicons
            name={showFurigana ? "eye" : "eye-off-outline"}
            size={14}
            color={showFurigana ? theme.primary : theme.textMuted}
          />
          <Text
            style={{
              fontSize: 12,
              fontWeight: "800",
              color: showFurigana ? theme.primary : theme.textSecondary,
            }}
          >
            Hiragana: {showFurigana ? "Bật" : "Tắt"}
          </Text>
        </Pressable>
      </View>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && !current}
        onRetry={() => refetch()}
      >
        {current && (
          <SakuraCard style={{ marginTop: 8 }}>
            {/* Top meta: JLPT + Lesson + Counter */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 6,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  gap: 6,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <JlptBadge level={current.jlptCode} />
                {current.lessonNumber != null && (
                  <View
                    style={[
                      styles.lessonPill,
                      {
                        backgroundColor: theme.bgSoft,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "800",
                        color: theme.textSecondary,
                      }}
                    >
                      📘 Bài {current.lessonNumber}
                      {current.lessonTitleVi
                        ? ` · ${current.lessonTitleVi.replace(/^Bài \d+:\s*/i, "")}`
                        : ""}
                    </Text>
                  </View>
                )}
              </View>
              <Text
                style={{
                  fontSize: 12,
                  color: theme.textMuted,
                  fontWeight: "700",
                }}
              >
                Câu {(idx % items.length) + 1}/{items.length} ·{" "}
                {current.tokens.length} mảnh
              </Text>
            </View>

            {/* Grammar Pattern + Meaning Box */}
            {current.grammarTitleJa && (
              <View
                style={[
                  styles.grammarBanner,
                  {
                    backgroundColor: theme.secondarySoft,
                    borderColor: theme.secondary + "55",
                  },
                ]}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "900",
                      color: theme.secondary,
                      textTransform: "uppercase",
                    }}
                  >
                    🧩 Ngữ pháp:
                  </Text>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "900",
                      color: theme.secondary,
                    }}
                  >
                    {current.grammarTitleJa}
                  </Text>
                </View>
                {current.grammarMeaningVi && (
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: "700",
                      color: theme.text,
                      marginTop: 3,
                      lineHeight: 18,
                    }}
                  >
                    Ý nghĩa: {current.grammarMeaningVi}
                  </Text>
                )}
              </View>
            )}

            <Text
              style={{
                fontSize: 12.5,
                color: theme.textMuted,
                marginTop: 12,
                fontWeight: "700",
              }}
            >
              Dịch câu sau sang tiếng Nhật:
            </Text>
            <Text
              style={{
                fontSize: 18,
                fontWeight: "900",
                color: theme.text,
                marginTop: 4,
                lineHeight: 25,
              }}
            >
              {current.meaningVi}
            </Text>

            {/* Drop zone */}
            <View
              style={[
                styles.dropZone,
                { backgroundColor: theme.bgSoft, borderColor: theme.primary },
              ]}
            >
              {selected.length === 0 ? (
                <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                  Chạm các mảnh từ bên dưới theo đúng trật tự câu (
                  {current.tokens.length} mảnh)...
                </Text>
              ) : (
                <View style={styles.tileWrap}>
                  {selected.map((t) => (
                    <Animated.View
                      key={t.key}
                      entering={ZoomIn.duration(180)}
                      layout={LinearTransition.springify()}
                    >
                      <Pressable
                        onPress={() => removeTile(t)}
                        style={[
                          styles.tile,
                          { backgroundColor: theme.primary },
                        ]}
                      >
                        {renderTileContent(t, true)}
                      </Pressable>
                    </Animated.View>
                  ))}
                </View>
              )}
            </View>

            {/* Available word bank */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginTop: 14,
                marginBottom: 8,
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: "800",
                  color: theme.textSecondary,
                }}
              >
                Kho mảnh từ (
                {difficulty === "advanced"
                  ? `Nâng cao · chọn ${current.tokens.length}/${current.tokens.length + activeDecoys.length} mảnh`
                  : "Cơ bản"}
                ):
              </Text>
              {selected.length > 0 && (
                <Pressable onPress={handleReset} hitSlop={8}>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "800",
                      color: theme.primary,
                    }}
                  >
                    Đặt lại ↺
                  </Text>
                </Pressable>
              )}
            </View>
            <View style={styles.tileWrap}>
              {available.map((t) => (
                <Animated.View
                  key={t.key}
                  layout={LinearTransition.springify()}
                >
                  <Pressable
                    onPress={() => pickTile(t)}
                    style={[
                      styles.tile,
                      {
                        backgroundColor: theme.card,
                        borderWidth: 1.5,
                        borderColor: theme.borderStrong,
                      },
                    ]}
                  >
                    {renderTileContent(t, false)}
                  </Pressable>
                </Animated.View>
              ))}
            </View>

            <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
              <SakuraButton
                title="Kiểm tra câu"
                icon="checkmark-circle"
                loading={checking}
                disabled={selected.length === 0}
                onPress={handleCheck}
                style={{ flex: 1.3 }}
              />
              <SakuraButton
                title="Ngẫu nhiên"
                icon="shuffle"
                variant="outline"
                onPress={handleRandom}
                style={{ flex: 0.9 }}
              />
              <SakuraButton
                title="Câu tiếp"
                icon="arrow-forward"
                variant="outline"
                onPress={() => setIdx((i) => i + 1)}
                style={{ flex: 0.9 }}
              />
            </View>

            {/* Result Modal Alert Popup (replaces inline grading box below) */}
            <Modal
              visible={Boolean(result)}
              transparent
              animationType="fade"
              onRequestClose={() => {
                setResult(null);
              }}
            >
              <View
                style={{
                  flex: 1,
                  backgroundColor: "rgba(15, 23, 42, 0.58)",
                  justifyContent: "center",
                  alignItems: "center",
                  padding: 16,
                }}
              >
                {result && (
                  <View
                    style={{
                      width: "100%",
                      maxWidth: 520,
                      maxHeight: "86%",
                      borderRadius: 18,
                      borderWidth: 2,
                      backgroundColor: result.isCorrect
                        ? theme.successSoft
                        : theme.dangerSoft,
                      borderColor: result.isCorrect
                        ? theme.success
                        : theme.danger,
                      overflow: "hidden",
                    }}
                  >
                    <ScrollView contentContainerStyle={{ padding: 16 }}>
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
                            fontSize: 16,
                            fontWeight: "900",
                            color: theme.text,
                            flex: 1,
                          }}
                        >
                          {result.isCorrect
                            ? `🎉 Chính xác tuyệt đối! ${result.xpEarned ? `(+${result.xpEarned} XP)` : ""}`
                            : "❌ Trật tự câu chưa chuẩn"}
                        </Text>
                        <SpeakButton text={result.sentence.textJa} size="sm" />
                      </View>

                      <Text
                        style={{
                          fontSize: 13.5,
                          color: theme.text,
                          marginTop: 6,
                          lineHeight: 19,
                        }}
                      >
                        {result.explanationVi}
                      </Text>

                      {/* Standard Answer Box */}
                      <View
                        style={[
                          styles.explainBox,
                          { backgroundColor: theme.card, borderColor: theme.border },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: "900",
                            color: theme.primary,
                          }}
                        >
                          ✅ CÂU HOÀN CHỈNH CHUẨN:
                        </Text>
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: "900",
                            color: theme.text,
                            marginTop: 3,
                          }}
                        >
                          {result.sentence.textJa}
                        </Text>
                        <Text
                          style={{
                            fontSize: 12.5,
                            color: theme.primary,
                            marginTop: 2,
                          }}
                        >
                          {result.sentence.readingKana}
                        </Text>
                        <Text
                          style={{
                            fontSize: 13,
                            color: theme.textSecondary,
                            marginTop: 3,
                            fontWeight: "700",
                          }}
                        >
                          🇻🇳 {result.sentence.meaningVi}
                        </Text>

                        {/* Token-by-token concise explanation */}
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "900",
                            color: theme.secondary,
                            marginTop: 10,
                            marginBottom: 4,
                          }}
                        >
                          💡 Giải thích ngắn cấu trúc câu:
                        </Text>
                        {result.sentence.tokens.map((tok, ti) => {
                          const isTarget = Boolean(tok.is_grammar_target);
                          return (
                            <View
                              key={`exp-${ti}`}
                              style={[
                                styles.breakdownRow,
                                isTarget && {
                                  backgroundColor: theme.secondarySoft,
                                  borderRadius: 8,
                                  paddingHorizontal: 6,
                                  paddingVertical: 4,
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  fontSize: 12.5,
                                  color: theme.text,
                                  lineHeight: 18,
                                }}
                              >
                                <Text
                                  style={{
                                    fontWeight: "900",
                                    color: isTarget ? theme.secondary : theme.text,
                                  }}
                                >
                                  {ti + 1}. {tok.surface_ja}
                                </Text>
                                {hasKanji(tok.surface_ja) &&
                                tok.reading_kana &&
                                tok.reading_kana !== tok.surface_ja ? (
                                  <Text
                                    style={{
                                      color: theme.primary,
                                      fontWeight: "700",
                                    }}
                                  >
                                    {" "}
                                    ({tok.reading_kana})
                                  </Text>
                                ) : null}
                                {" — "}
                                <Text style={{ color: theme.textSecondary }}>
                                  {tok.grammatical_role_vi || "Thành phần câu"}
                                </Text>
                                {isTarget ? (
                                  <Text
                                    style={{
                                      color: theme.secondary,
                                      fontWeight: "900",
                                    }}
                                  >
                                    {" "}
                                    ★ Ngữ pháp chính
                                  </Text>
                                ) : null}
                              </Text>
                            </View>
                          );
                        })}

                        {/* Show decoys in Advanced Mode */}
                        {difficulty === "advanced" && activeDecoys.length > 0 && (
                          <View
                            style={{
                              marginTop: 8,
                              paddingTop: 8,
                              borderTopWidth: 1,
                              borderTopColor: theme.border,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11.5,
                                fontWeight: "800",
                                color: theme.warning,
                              }}
                            >
                              🎭 Mảnh gây nhiễu (không dùng trong câu này):{" "}
                              {activeDecoys.map((d) => `「${d.text}」`).join(" · ")}
                            </Text>
                          </View>
                        )}
                      </View>

                      <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
                        <SakuraButton
                          title="Đóng"
                          variant="outline"
                          onPress={() => {
                            setResult(null);
                          }}
                          style={{ flex: 0.9 }}
                        />
                        <SakuraButton
                          title="Câu tiếp theo →"
                          icon="arrow-forward"
                          onPress={() => {
                            setResult(null);
                            if (studyMode === "new") {
                              setDeckSeed((s) => s + 1);
                              setIdx(0);
                            } else {
                              setIdx((i) => i + 1);
                            }
                          }}
                          style={{ flex: 1.3 }}
                        />
                      </View>
                    </ScrollView>
                  </View>
                )}
              </View>
            </Modal>
          </SakuraCard>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  controlsBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 10,
    flexWrap: "wrap",
  },
  modeSwitch: {
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  modeBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
  },
  modeBtnText: {
    fontSize: 12,
    fontWeight: "800",
  },
  furiToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  lessonPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  grammarBanner: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  dropZone: {
    marginTop: 12,
    minHeight: 74,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: "dashed",
    padding: 10,
    justifyContent: "center",
  },
  tileWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tile: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  resBox: {
    marginTop: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 12,
  },
  explainBox: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
  },
  breakdownRow: {
    marginTop: 4,
  },
});
