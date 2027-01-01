import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface ReviewExercise {
  id: number;
  lessonId: number;
  exerciseType: string;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string | null;
  difficulty: string;
  lessonTitle: string;
  topicName: string;
  categoryId: number;
  categoryName: string;
  categoryColor: string;
}

interface CategoryItem {
  id: number;
  name: string;
  color_hex: string;
}

type PlayMode = 'review' | 'reflex';
type ReflexSpeed = 'easy' | 'medium' | 'hard';
const SPEED_MS: Record<ReflexSpeed, number> = {
  easy: 10000,
  medium: 6000,
  hard: 3500,
};
const COUNT_OPTIONS = ['10', '20', '30', '50', '100', 'ALL'] as const;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export default function TopicReviewGameScreen() {
  const theme = useSakuraTheme();

  // Setup / Filter state
  const [phase, setPhase] = useState<'setup' | 'playing' | 'summary'>('setup');
  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);
  const [countLimit, setCountLimit] = useState<(typeof COUNT_OPTIONS)[number]>('20');
  const [playMode, setPlayMode] = useState<PlayMode>('reflex');
  const [reflexSpeed, setReflexSpeed] = useState<ReflexSpeed>('medium');

  // Active game state
  const [deck, setDeck] = useState<ReviewExercise[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [mistakes, setMistakes] = useState<Array<{ q: ReviewExercise; userAns: string }>>([]);
  const [timeLeftMs, setTimeLeftMs] = useState<number>(SPEED_MS.medium);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const catQuery = useQuery({
    queryKey: ['learning-topics-categories'],
    queryFn: () => apiRequest<{ total: number; items: CategoryItem[] }>('/learning-topics/categories'),
  });

  const exQuery = useQuery({
    queryKey: ['learning-topics-review-exercises', selectedCatId, countLimit],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (selectedCatId) qs.set('categoryId', String(selectedCatId));
      qs.set('limit', countLimit);
      return apiRequest<{ total: number; items: ReviewExercise[] }>(
        `/learning-topics/exercises?${qs.toString()}`
      );
    },
  });

  const categories = catQuery.data?.items ?? [];
  const availableCount = exQuery.data?.total ?? 0;
  const currentQ = deck[idx];

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startSession = () => {
    const raw = exQuery.data?.items ?? [];
    if (raw.length === 0) return;
    const prepared = shuffle(raw).map((q) => ({
      ...q,
      options: shuffle(q.options ?? []),
    }));
    setDeck(prepared);
    setIdx(0);
    setPicked(null);
    setChecked(false);
    setTimedOut(false);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setMistakes([]);
    setTimeLeftMs(SPEED_MS[reflexSpeed]);
    setPhase('playing');
  };

  // Countdown timer for Reflex Game mode
  useEffect(() => {
    clearTimer();
    if (phase !== 'playing' || playMode !== 'reflex' || checked || !currentQ) return;

    const totalMs = SPEED_MS[reflexSpeed];
    setTimeLeftMs(totalMs);
    const startedAt = Date.now();

    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const remain = Math.max(0, totalMs - elapsed);
      setTimeLeftMs(remain);
      if (remain <= 0) {
        clearTimer();
        setTimedOut(true);
        setChecked(true);
        setStreak(0);
        setMistakes((prev) => [...prev, { q: currentQ, userAns: '⏱ Hết giờ' }]);
      }
    }, 80);

    return clearTimer;
  }, [phase, playMode, idx, checked, reflexSpeed, currentQ]);

  const handleSelectOption = (opt: string) => {
    if (checked || !currentQ) return;
    if (playMode === 'reflex') {
      // Instant check in Reflex mode!
      clearTimer();
      setPicked(opt);
      setChecked(true);
      const ok = opt === currentQ.correctAnswer;
      if (ok) {
        setScore((s) => s + 1);
        setStreak((st) => {
          const next = st + 1;
          setBestStreak((b) => Math.max(b, next));
          return next;
        });
      } else {
        setStreak(0);
        setMistakes((prev) => [...prev, { q: currentQ, userAns: opt }]);
      }
    } else {
      setPicked(opt);
    }
  };

  const handleCheckReview = () => {
    if (!currentQ || picked === null || checked) return;
    setChecked(true);
    const ok = picked === currentQ.correctAnswer;
    if (ok) {
      setScore((s) => s + 1);
      setStreak((st) => {
        const next = st + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
      setMistakes((prev) => [...prev, { q: currentQ, userAns: picked }]);
    }
  };

  const handleNext = () => {
    clearTimer();
    if (idx + 1 >= deck.length) {
      setPhase('summary');
    } else {
      setIdx((i) => i + 1);
      setPicked(null);
      setChecked(false);
      setTimedOut(false);
    }
  };

  const accuracy = useMemo(
    () => (deck.length > 0 ? Math.round((score / deck.length) * 100) : 0),
    [score, deck.length]
  );

  return (
    <SakuraScreen>
      {/* PHASE 1: SETUP & FILTERS */}
      {phase === 'setup' && (
        <View style={{ gap: 12 }}>
          <View>
            <Text style={{ fontSize: 20, fontWeight: '900', color: theme.text }}>
              ⚡ Ôn Tập & Game Phản Xạ Chủ Đề
            </Text>
            <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}>
              Tùy chọn nhóm kiến thức, số lượng câu hỏi & tốc độ phản xạ để luyện trí nhớ tức thì!
            </Text>
          </View>

          {/* Play Mode Selector */}
          <SakuraCard style={{ padding: 13, gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '900', color: theme.primary }}>1. Chọn chế độ</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => setPlayMode('reflex')}
                style={[
                  styles.modeCard,
                  {
                    backgroundColor: playMode === 'reflex' ? theme.primarySoft : theme.bgSoft,
                    borderColor: playMode === 'reflex' ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 14, fontWeight: '900', color: playMode === 'reflex' ? theme.primary : theme.text }}>
                  ⚡ Phản xạ nhanh
                </Text>
                <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 2 }}>
                  Đếm ngược từng câu · Combo 🔥
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setPlayMode('review')}
                style={[
                  styles.modeCard,
                  {
                    backgroundColor: playMode === 'review' ? theme.secondarySoft : theme.bgSoft,
                    borderColor: playMode === 'review' ? theme.secondary : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 14, fontWeight: '900', color: playMode === 'review' ? theme.secondary : theme.text }}>
                  📝 Ôn tập kỹ
                </Text>
                <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 2 }}>
                  Không giới hạn giờ · Xem giải thích
                </Text>
              </Pressable>
            </View>

            {playMode === 'reflex' && (
              <View style={{ marginTop: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textSecondary, marginBottom: 6 }}>
                  Tốc độ phản xạ:
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(
                    [
                      ['easy', '🐢 Dễ (10s)'],
                      ['medium', '⚡ Vừa (6s)'],
                      ['hard', '🔥 Siêu tốc (3.5s)'],
                    ] as const
                  ).map(([sp, label]) => {
                    const active = reflexSpeed === sp;
                    return (
                      <Pressable
                        key={sp}
                        onPress={() => setReflexSpeed(sp)}
                        style={[
                          styles.pill,
                          {
                            flex: 1,
                            alignItems: 'center',
                            backgroundColor: active ? theme.primary : theme.card,
                            borderColor: active ? theme.primary : theme.border,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFF' : theme.text }}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </SakuraCard>

          {/* Count Selector */}
          <SakuraCard style={{ padding: 13, gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '900', color: theme.primary }}>
              2. Số lượng câu hỏi
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {COUNT_OPTIONS.map((cnt) => {
                const active = countLimit === cnt;
                return (
                  <Pressable
                    key={cnt}
                    onPress={() => setCountLimit(cnt)}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active ? theme.secondary : theme.bgSoft,
                        borderColor: active ? theme.secondary : theme.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: active ? '#FFF' : theme.text }}>
                      {cnt === 'ALL' ? 'Tất cả' : `${cnt} câu`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </SakuraCard>

          {/* Category Filter */}
          <SakuraCard style={{ padding: 13, gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '900', color: theme.primary }}>
              3. Lọc theo nhóm kiến thức
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Pressable
                onPress={() => setSelectedCatId(null)}
                style={[
                  styles.pill,
                  {
                    marginRight: 8,
                    backgroundColor: selectedCatId === null ? theme.primary : theme.bgSoft,
                    borderColor: selectedCatId === null ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: selectedCatId === null ? '#FFF' : theme.text }}>
                  Tất cả 17 nhóm
                </Text>
              </Pressable>
              {categories.map((c) => {
                const active = selectedCatId === c.id;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setSelectedCatId(c.id)}
                    style={[
                      styles.pill,
                      {
                        marginRight: 8,
                        backgroundColor: active ? c.color_hex : theme.bgSoft,
                        borderColor: active ? c.color_hex : theme.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFF' : theme.text }}>
                      {c.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </SakuraCard>

          <SakuraStateView
            loading={exQuery.isLoading}
            error={exQuery.error ? (exQuery.error as Error).message : null}
            empty={!exQuery.isLoading && availableCount === 0}
            emptyTitle="Chưa có câu hỏi trong bộ lọc này"
            onRetry={() => exQuery.refetch()}
          >
            <SakuraButton
              title={
                playMode === 'reflex'
                  ? `⚡ Bắt đầu Game Phản Xạ (${availableCount} câu)`
                  : `📝 Bắt đầu Ôn tập (${availableCount} câu)`
              }
              icon={playMode === 'reflex' ? 'flash' : 'play'}
              onPress={startSession}
            />
          </SakuraStateView>
        </View>
      )}

      {/* PHASE 2: PLAYING */}
      {phase === 'playing' && currentQ && (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.primary }}>
              Câu {idx + 1} / {deck.length}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Text style={{ fontSize: 13, fontWeight: '900', color: theme.success }}>✅ {score}</Text>
              <Text style={{ fontSize: 13, fontWeight: '900', color: theme.warning }}>🔥 {streak}</Text>
              <Pressable onPress={() => { clearTimer(); setPhase('setup'); }}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.textMuted }}>Thoát</Text>
              </Pressable>
            </View>
          </View>

          {/* Reflex Countdown Bar */}
          {playMode === 'reflex' && (
            <View style={{ gap: 4 }}>
              <View style={{ height: 8, borderRadius: 999, backgroundColor: theme.border, overflow: 'hidden' }}>
                <View
                  style={{
                    height: '100%',
                    width: `${Math.max(0, Math.min(100, (timeLeftMs / SPEED_MS[reflexSpeed]) * 100))}%`,
                    backgroundColor: timeLeftMs < 2000 ? theme.danger : theme.primary,
                  }}
                />
              </View>
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: timeLeftMs < 2000 ? theme.danger : theme.textMuted, textAlign: 'right' }}>
                ⏱ {(timeLeftMs / 1000).toFixed(1)}s
              </Text>
            </View>
          )}

          <SakuraCard style={{ padding: 15, gap: 10, borderColor: currentQ.categoryColor, borderWidth: 1.5 }}>
            <Text style={{ fontSize: 11.5, fontWeight: '900', color: currentQ.categoryColor }}>
              {currentQ.categoryName.toUpperCase()} · {currentQ.topicName}
            </Text>
            <Text style={{ fontSize: 17, fontWeight: '900', color: theme.text, lineHeight: 24 }}>
              {currentQ.question}
            </Text>

            <View style={{ gap: 8, marginTop: 4 }}>
              {currentQ.options.map((opt, oi) => {
                const isRight = opt === currentQ.correctAnswer;
                const isPicked = picked === opt;
                let bg = theme.bgSoft;
                let border = theme.border;
                if (checked) {
                  if (isRight) {
                    bg = theme.successSoft;
                    border = theme.success;
                  } else if (isPicked) {
                    bg = theme.dangerSoft;
                    border = theme.danger;
                  }
                } else if (isPicked) {
                  bg = theme.primarySoft;
                  border = theme.primary;
                }
                return (
                  <Pressable
                    key={oi}
                    disabled={checked}
                    onPress={() => handleSelectOption(opt)}
                    style={[styles.optBtn, { backgroundColor: bg, borderColor: border }]}
                  >
                    <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text }}>{opt}</Text>
                    {checked && isRight && <Ionicons name="checkmark-circle" size={20} color={theme.success} />}
                    {checked && isPicked && !isRight && <Ionicons name="close-circle" size={20} color={theme.danger} />}
                  </Pressable>
                );
              })}
            </View>

            {checked && (
              <View
                style={{
                  backgroundColor: picked === currentQ.correctAnswer ? theme.successSoft : theme.warningSoft,
                  borderColor: picked === currentQ.correctAnswer ? theme.success : theme.warning,
                  borderWidth: 1,
                  borderRadius: 10,
                  padding: 10,
                }}
              >
                <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.text }}>
                  {timedOut
                    ? `⏱ Hết giờ! Đáp án đúng: ${currentQ.correctAnswer}`
                    : picked === currentQ.correctAnswer
                      ? '✅ Chính xác tuyệt đối!'
                      : `❌ Chưa đúng. Đáp án đúng: ${currentQ.correctAnswer}`}
                </Text>
                {currentQ.explanation && (
                  <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 3 }}>
                    💡 {currentQ.explanation}
                  </Text>
                )}
              </View>
            )}

            {playMode === 'review' && !checked ? (
              <SakuraButton
                title="Kiểm tra đáp án"
                icon="checkmark-circle"
                disabled={picked === null}
                onPress={handleCheckReview}
              />
            ) : checked ? (
              <SakuraButton
                title={idx + 1 >= deck.length ? 'Xem kết quả ✓' : 'Câu tiếp theo →'}
                icon={idx + 1 >= deck.length ? 'trophy' : 'arrow-forward'}
                onPress={handleNext}
              />
            ) : null}
          </SakuraCard>
        </View>
      )}

      {/* PHASE 3: SUMMARY */}
      {phase === 'summary' && (
        <View style={{ gap: 12 }}>
          <SakuraCard style={{ padding: 18, alignItems: 'center', gap: 8, borderColor: theme.success, borderWidth: 2 }}>
            <Text style={{ fontSize: 22, fontWeight: '900', color: theme.primary }}>
              🏆 Hoàn thành phiên ôn tập!
            </Text>
            <Text style={{ fontSize: 16, fontWeight: '900', color: theme.text }}>
              Đúng {score} / {deck.length} câu ({accuracy}%) · Combo cao nhất: 🔥 {bestStreak}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, width: '100%' }}>
              <SakuraButton title="Đổi cài đặt" variant="outline" onPress={() => setPhase('setup')} style={{ flex: 1 }} />
              <SakuraButton title="Chơi lại (Trộn mới)" icon="refresh" onPress={startSession} style={{ flex: 1 }} />
            </View>
          </SakuraCard>

          {mistakes.length > 0 && (
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '900', color: theme.danger }}>
                📌 CÁC CÂU CẦN ÔN LẠI ({mistakes.length})
              </Text>
              {mistakes.map((m, mi) => (
                <SakuraCard key={mi} style={{ padding: 12, gap: 4 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.text }}>{m.q.question}</Text>
                  <Text style={{ fontSize: 12.5, color: theme.danger }}>Bạn chọn: {m.userAns}</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.success }}>
                    Đáp án đúng: {m.q.correctAnswer}
                  </Text>
                  {m.q.explanation && (
                    <Text style={{ fontSize: 12, color: theme.textSecondary }}>💡 {m.q.explanation}</Text>
                  )}
                </SakuraCard>
              ))}
            </View>
          )}
        </View>
      )}
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  modeCard: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 12,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  optBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
});
