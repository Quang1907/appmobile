import { Ionicons } from "@expo/vector-icons";
import type { JlptCode } from "@sakura/shared";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ChibiMascot } from "../../../components/ChibiMascot";
import { FuriganaText } from "../../../components/FuriganaText";
import { JlptBadge } from "../../../components/PosBadge";
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
} from "../../../components/SakuraPrimitives";
import { SakuraSelect } from "../../../components/SakuraSelect";
import { apiRequest } from "../../../lib/api";
import {
  speakJapanese,
  startJapaneseSpeechRecognition,
  stopSpeaking,
  type SpeechRecognitionHandle,
} from "../../../lib/speech";
import { sakuraAlert } from "../../../store/useAlertStore";
import { useAppStore } from "../../../store/useAppStore";
import { useSakuraTheme } from "../../../theme/sakuraTheme";

interface LessonOption {
  id: number;
  jlptCode: string;
  lessonNumber: number;
  titleVi: string;
  sentenceCount?: number;
  readingCount?: number;
}

interface SpeakingItem {
  id: number;
  titleJa?: string;
  titleVi?: string;
  textJa: string;
  readingKana: string;
  romaji?: string;
  meaningVi: string;
  jlptCode: string;
  lessonNumber?: number | null;
  lessonTitleVi?: string | null;
  grammarTitleJa?: string | null;
  grammarMeaningVi?: string | null;
}

type SpeakingMode = "sentence" | "passage";
const JLPT_FILTERS: Array<"ALL" | JlptCode> = [
  "ALL",
  "N5",
  "N4",
  "N3",
  "N2",
  "N1",
];

export default function SpeakingPracticeScreen() {
  const theme = useSakuraTheme();
  const globalShowHiragana = useAppStore((s) => s.settings.showHiragana);

  const [mode, setMode] = useState<SpeakingMode>("sentence");
  const [jlpt, setJlpt] = useState<"ALL" | JlptCode>("ALL");
  const [lessonId, setLessonId] = useState<number | null>(null);
  const [speed, setSpeed] = useState(0.85);
  const [showKana, setShowKana] = useState(globalShowHiragana);
  const [showVi, setShowVi] = useState(true);
  const [idx, setIdx] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [spokenText, setSpokenText] = useState("");
  const [recogNote, setRecogNote] = useState<string | null>(null);
  const [scoring, setScoring] = useState(false);
  const [scoreRes, setScoreRes] = useState<{
    score: number;
    passed: boolean;
    feedbackVi: string;
    xpEarned: number;
  } | null>(null);
  const handleRef = useRef<SpeechRecognitionHandle | null>(null);

  useEffect(() => {
    setIdx(0);
    setSpokenText("");
    setScoreRes(null);
  }, [mode, jlpt, lessonId]);

  const lessonsQuery = useQuery({
    queryKey: ["speaking-lessons", jlpt],
    queryFn: () =>
      apiRequest<{ lessons: LessonOption[] }>(
        `/jlpt/lessons${jlpt !== "ALL" ? `?jlpt=${jlpt}` : ""}`,
      ),
  });

  const sentencesQuery = useQuery({
    queryKey: ["speaking-sentences", jlpt, lessonId],
    enabled: mode === "sentence",
    queryFn: () => {
      const qs = new URLSearchParams({
        limit: "100",
        preferLong: "1",
        tokenizedOnly: "1",
      });
      if (jlpt !== "ALL") qs.set("jlpt", jlpt);
      if (lessonId) qs.set("lessonId", String(lessonId));
      return apiRequest<{ total: number; items: SpeakingItem[] }>(
        `/sentences?${qs.toString()}`,
      );
    },
  });

  const passagesQuery = useQuery({
    queryKey: ["speaking-passages", jlpt, lessonId],
    enabled: mode === "passage",
    queryFn: () => {
      const qs = new URLSearchParams();
      if (jlpt !== "ALL") qs.set("jlpt", jlpt);
      if (lessonId) qs.set("lessonId", String(lessonId));
      return apiRequest<{
        total: number;
        passages: Array<{
          id: number;
          titleJa: string;
          titleVi: string;
          textJa: string;
          readingKana: string;
          translationVi: string;
          jlptCode: string;
          lessonNumber?: number | null;
          lessonTitleVi?: string | null;
        }>;
      }>(`/sentences/reading-passages?${qs.toString()}`);
    },
  });

  const isLoading =
    mode === "sentence" ? sentencesQuery.isLoading : passagesQuery.isLoading;
  const error =
    mode === "sentence" ? sentencesQuery.error : passagesQuery.error;
  const refetch =
    mode === "sentence" ? sentencesQuery.refetch : passagesQuery.refetch;

  const items: SpeakingItem[] =
    mode === "sentence"
      ? (sentencesQuery.data?.items ?? [])
      : (passagesQuery.data?.passages ?? []).map((p) => ({
          id: p.id,
          titleJa: p.titleJa,
          titleVi: p.titleVi,
          textJa: p.textJa,
          readingKana: p.readingKana,
          meaningVi: p.translationVi,
          jlptCode: p.jlptCode,
          lessonNumber: p.lessonNumber,
          lessonTitleVi: p.lessonTitleVi,
        }));

  const current = items[idx % Math.max(1, items.length)];
  const lessonOptions = lessonsQuery.data?.lessons ?? [];

  const toggleMic = () => {
    if (isListening) {
      handleRef.current?.stop();
      setIsListening(false);
      return;
    }
    stopSpeaking();
    setRecogNote(null);
    setIsListening(true);
    handleRef.current = startJapaneseSpeechRecognition({
      onResult: (transcript) => setSpokenText(transcript),
      onError: (msg) => {
        setRecogNote(msg);
        sakuraAlert.warning("Thông báo Micro nhận diện giọng nói", msg);
      },
      onEnd: () => setIsListening(false),
    });
  };

  const handleScore = async () => {
    if (!current || !spokenText.trim()) return;
    setScoring(true);
    try {
      const res = await apiRequest<{
        score: number;
        passed: boolean;
        feedbackVi: string;
        xpEarned: number;
      }>("/audio/pronunciation-check", {
        method: "POST",
        body: {
          targetJa: current.textJa,
          targetKana: current.readingKana,
          spokenText: spokenText.trim(),
          sentenceId: mode === "sentence" ? current.id : undefined,
        },
      });
      setScoreRes(res);
      sakuraAlert.show({
        tone: res.passed ? "success" : "warning",
        badge: `${res.score}/100 điểm${res.xpEarned > 0 ? ` · +${res.xpEarned} XP` : ""}`,
        title: res.passed
          ? "Phát âm rất tự nhiên!"
          : "Cần luyện phát âm thêm một chút",
        message: res.feedbackVi,
        primaryLabel: "Tiếp tục luyện",
      });
    } catch (e) {
      sakuraAlert.error("Không thể chấm điểm phát âm", (e as Error).message);
    } finally {
      setScoring(false);
    }
  };

  const goNext = (random = false) => {
    stopSpeaking();
    if (random && items.length > 1) {
      let next = Math.floor(Math.random() * items.length);
      if (next === idx % items.length) next = (idx + 1) % items.length;
      setIdx(next);
    } else {
      setIdx((i) => i + 1);
    }
    setSpokenText("");
    setScoreRes(null);
  };

  return (
    <SakuraScreen>
      <ChibiMascot
        mood={scoreRes?.passed ? "celebrate" : "sensei"}
        size={60}
        message={
          scoreRes
            ? scoreRes.feedbackVi
            : "Chọn cấp độ JLPT & bài học để luyện đọc câu dài bám sát ngữ pháp hoặc shadowing cả đoạn văn/hội thoại!"
        }
      />

      {/* Mode Switch + Hiragana toggle */}
      <View style={styles.controlsBar}>
        <View
          style={[
            styles.modeSwitch,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <Pressable
            onPress={() => setMode("sentence")}
            style={[
              styles.modeBtn,
              mode === "sentence" && { backgroundColor: theme.primary },
            ]}
          >
            <Text
              style={[
                styles.modeBtnText,
                { color: mode === "sentence" ? "#FFF" : theme.textSecondary },
              ]}
            >
              💬 Câu dài theo ngữ pháp
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode("passage")}
            style={[
              styles.modeBtn,
              mode === "passage" && { backgroundColor: theme.secondary },
            ]}
          >
            <Text
              style={[
                styles.modeBtnText,
                { color: mode === "passage" ? "#FFF" : theme.textSecondary },
              ]}
            >
              📖 Đoạn đọc dài
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => setShowKana((v) => !v)}
          style={[
            styles.furiToggle,
            {
              backgroundColor: showKana ? theme.primarySoft : theme.card,
              borderColor: showKana ? theme.primary : theme.border,
            },
          ]}
        >
          <Ionicons
            name={showKana ? "eye" : "eye-off-outline"}
            size={14}
            color={showKana ? theme.primary : theme.textMuted}
          />
          <Text
            style={{
              fontSize: 12,
              fontWeight: "800",
              color: showKana ? theme.primary : theme.textSecondary,
            }}
          >
            Hiragana: {showKana ? "Bật" : "Tắt"}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setShowVi((v) => !v)}
          style={[
            styles.furiToggle,
            {
              backgroundColor: showVi ? theme.bgSoft : theme.card,
              borderColor: showVi ? theme.secondary : theme.border,
            },
          ]}
        >
          <Ionicons
            name={showVi ? "language" : "eye-off-outline"}
            size={14}
            color={showVi ? theme.secondary : theme.textMuted}
          />
          <Text
            style={{
              fontSize: 12,
              fontWeight: "800",
              color: showVi ? theme.secondary : theme.textSecondary,
            }}
          >
            Tiếng Việt: {showVi ? "Hiện" : "Ẩn"}
          </Text>
        </Pressable>
      </View>

      {/* JLPT & Lesson Select Dropdowns (compact, no horizontal scroll on Web) */}
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 10,
          marginTop: 10,
          marginBottom: 4,
        }}
      >
        <SakuraSelect
          label="Cấp độ JLPT"
          value={jlpt}
          searchable={false}
          options={JLPT_FILTERS.map((lv) => ({
            value: lv,
            label: lv === "ALL" ? "Tất cả JLPT" : `JLPT ${lv}`,
          }))}
          onChange={(val) => {
            setJlpt(val as typeof jlpt);
            setLessonId(null);
          }}
        />
        <SakuraSelect
          label={`Bài học (${lessonOptions.length} bài)`}
          value={lessonId === null ? "ALL" : String(lessonId)}
          searchPlaceholder="Tìm số bài hoặc tên bài..."
          options={[
            { value: "ALL", label: "Mọi bài học" },
            ...lessonOptions.map((ls) => ({
              value: String(ls.id),
              label: `${ls.jlptCode} · Bài ${ls.lessonNumber}`,
              sublabel: ls.titleVi,
            })),
          ]}
          onChange={(val) => setLessonId(val === "ALL" ? null : Number(val))}
        />
      </View>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && !current}
        emptyTitle="Chưa có nội dung luyện nói cho bộ lọc này"
        onRetry={() => refetch()}
      >
        {current && (
          <SakuraCard style={{ marginTop: 10 }}>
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
                  alignItems: "center",
                  gap: 6,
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
                    </Text>
                  </View>
                )}
              </View>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: theme.textMuted,
                }}
              >
                Bài {(idx % items.length) + 1}/{items.length}
              </Text>
            </View>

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
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "900",
                    color: theme.secondary,
                  }}
                >
                  🧩 Ngữ pháp: {current.grammarTitleJa}
                </Text>
                {current.grammarMeaningVi && (
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: theme.text,
                      marginTop: 2,
                    }}
                  >
                    Ý nghĩa: {current.grammarMeaningVi}
                  </Text>
                )}
              </View>
            )}

            {current.titleJa && (
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "900",
                  color: theme.secondary,
                  marginTop: 10,
                }}
              >
                {current.titleJa}{" "}
                {current.titleVi ? `· ${current.titleVi}` : ""}
              </Text>
            )}

            {/* Playback speed + Listen buttons */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: 10,
                flexWrap: "wrap",
                gap: 6,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                {[0.7, 0.85, 1.0].map((sp) => (
                  <SakuraChip
                    key={sp}
                    label={`${sp}x`}
                    active={speed === sp}
                    onPress={() => setSpeed(sp)}
                  />
                ))}
              </View>
              <SakuraButton
                title="Nghe mẫu"
                icon="volume-high"
                variant="secondary"
                onPress={() =>
                  speakJapanese(current.textJa, { rate: speed, repeat: 1 })
                }
                style={{ paddingVertical: 7, paddingHorizontal: 12 }}
              />
            </View>

            <View style={{ marginTop: 14 }}>
              <FuriganaText
                textJa={current.textJa}
                readingKana={current.readingKana}
                showFurigana={showKana}
                fontSize={mode === "passage" ? 23 : 26}
                rubySize={12}
                textColor={theme.text}
                rubyColor={theme.primary}
                highlightParticles
                highlightPattern={current.grammarTitleJa}
              />
            </View>
            {showVi && (
              <Text
                style={{
                  fontSize: 14,
                  color: theme.textSecondary,
                  marginTop: 10,
                  lineHeight: 22,
                }}
              >
                🇻🇳 {current.meaningVi}
              </Text>
            )}

            <SakuraButton
              title={
                isListening
                  ? "Đang nghe giọng nói (Bấm để dừng)..."
                  : "Bắt đầu đọc tiếng Nhật (ja-JP)"
              }
              icon={isListening ? "stop-circle" : "mic"}
              variant={isListening ? "danger" : "primary"}
              onPress={toggleMic}
              style={{ marginTop: 14 }}
            />

            {recogNote && (
              <Text
                style={{ fontSize: 12.5, color: theme.warning, marginTop: 8 }}
              >
                {recogNote}
              </Text>
            )}

            <Text
              style={{
                fontSize: 12.5,
                fontWeight: "700",
                color: theme.textSecondary,
                marginTop: 12,
                marginBottom: 6,
              }}
            >
              Văn bản nhận diện từ giọng nói (hoặc nhập âm bạn đọc):
            </Text>
            <TextInput
              value={spokenText}
              onChangeText={setSpokenText}
              placeholder="Âm tiếng Nhật nhận diện sẽ hiện tại đây..."
              placeholderTextColor={theme.textMuted}
              multiline={mode === "passage"}
              style={[
                styles.input,
                {
                  backgroundColor: theme.inputBg,
                  borderColor: theme.borderStrong,
                  color: theme.text,
                },
              ]}
            />

            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
              <SakuraButton
                title="Chấm phát âm"
                icon="analytics"
                loading={scoring}
                disabled={!spokenText.trim()}
                onPress={handleScore}
                style={{ flex: 1.3 }}
              />
              <SakuraButton
                title="Ngẫu nhiên"
                icon="shuffle"
                variant="outline"
                onPress={() => goNext(true)}
                style={{ flex: 0.9 }}
              />
              <SakuraButton
                title="Tiếp"
                icon="arrow-forward"
                variant="outline"
                onPress={() => goNext(false)}
                style={{ flex: 0.75 }}
              />
            </View>

            {scoreRes && (
              <View
                style={[
                  styles.scoreCard,
                  {
                    backgroundColor: scoreRes.passed
                      ? theme.successSoft
                      : theme.warningSoft,
                    borderColor: scoreRes.passed
                      ? theme.success
                      : theme.warning,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 26,
                    fontWeight: "900",
                    color: scoreRes.passed ? theme.success : theme.warning,
                  }}
                >
                  {scoreRes.score} / 100 điểm
                </Text>
                <Text
                  style={{
                    fontSize: 13.5,
                    color: theme.text,
                    marginTop: 4,
                    textAlign: "center",
                  }}
                >
                  {scoreRes.feedbackVi}
                </Text>
              </View>
            )}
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
    paddingHorizontal: 10,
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
  input: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  scoreCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    marginTop: 14,
    alignItems: "center",
  },
});
