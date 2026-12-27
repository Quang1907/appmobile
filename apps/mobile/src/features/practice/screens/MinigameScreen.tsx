import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChibiMascot } from '../../../components/ChibiMascot';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../../components/SakuraPrimitives';
import { SakuraSelect } from '../../../components/SakuraSelect';
import { apiRequest } from '../../../lib/api';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';
import {
  MINIGAME_SECTIONS,
  type MinigameModeId,
  type MinigameSectionId,
} from '../minigame/minigameRegistry';

interface GameRound {
  roundId: number;
  itemId: number;
  vocabularyId: number;
  skillDomain: 'vocabulary' | 'conjugation' | 'kanji' | 'grammar';
  promptJa: string;
  promptReading: string;
  promptVi: string;
  hintVi?: string | null;
  correctAnswer: string;
  options: string[];
}

interface LessonOption {
  id: number;
  code: string;
  jlptCode: string;
  lessonNumber: number;
  titleVi: string;
}

export default function MiniGameScreen() {
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);

  // Hub vs Playing state
  const [activeSectionId, setActiveSectionId] = useState<MinigameSectionId>('learn');
  const [selectedMode, setSelectedMode] = useState<MinigameModeId | null>(null);
  const [jlpt, setJlpt] = useState<string>('N5');
  const [lessonId, setLessonId] = useState<string>('ALL');
  const [roundLimit, setRoundLimit] = useState<string>('12');

  // Gameplay state
  const [roundIdx, setRoundIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [finished, setFinished] = useState(false);

  const activeSection = useMemo(
    () => MINIGAME_SECTIONS.find((s) => s.id === activeSectionId) ?? MINIGAME_SECTIONS[0]!,
    [activeSectionId]
  );
  const [timeLeft, setTimeLeft] = useState(activeSection.timerSeconds);

  const lessonsQuery = useQuery({
    queryKey: ['jlpt-lessons-minigame', jlpt],
    staleTime: 60_000,
    queryFn: () =>
      apiRequest<{ lessons: LessonOption[] }>(
        `/jlpt/lessons${jlpt !== 'ALL' ? `?jlpt=${jlpt}` : ''}`
      ),
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['minigame', selectedMode, activeSectionId, jlpt, lessonId, roundLimit],
    enabled: Boolean(selectedMode),
    queryFn: () => {
      const qs = new URLSearchParams({
        mode: selectedMode!,
        section: activeSectionId,
        limit: roundLimit,
      });
      if (jlpt !== 'ALL') qs.set('jlpt', jlpt);
      if (lessonId !== 'ALL') qs.set('lessonId', lessonId);
      return apiRequest<{
        mode: MinigameModeId;
        section: MinigameSectionId;
        timerSeconds: number;
        rounds: GameRound[];
      }>(`/reviews/minigame?${qs.toString()}`);
    },
  });

  const rounds = data?.rounds ?? [];
  const current = rounds[roundIdx];
  const maxTime = data?.timerSeconds ?? activeSection.timerSeconds;

  // Reset timer when moving to a new round
  useEffect(() => {
    if (!selectedMode || finished || !current) return;
    setTimeLeft(maxTime);
    setTimedOut(false);
  }, [roundIdx, selectedMode, finished, current?.roundId, maxTime]);

  // Countdown tick for reflex speed
  useEffect(() => {
    if (!selectedMode || finished || !current || picked !== null || timedOut) return;
    if (timeLeft <= 0) {
      setTimedOut(true);
      setPicked('__TIMEOUT__');
      setCombo(0);
      const t = setTimeout(() => {
        setPicked(null);
        setTimedOut(false);
        if (roundIdx + 1 >= rounds.length) setFinished(true);
        else setRoundIdx((i) => i + 1);
      }, 900);
      return () => clearTimeout(t);
    }
    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, Number((prev - 0.1).toFixed(1))));
    }, 100);
    return () => clearInterval(timer);
  }, [selectedMode, finished, current, picked, timedOut, timeLeft, roundIdx, rounds.length]);

  const startGame = (sectionId: MinigameSectionId, mode: MinigameModeId) => {
    setActiveSectionId(sectionId);
    setSelectedMode(mode);
    setRoundIdx(0);
    setScore(0);
    setCombo(0);
    setCorrectCount(0);
    setPicked(null);
    setTimedOut(false);
    setFinished(false);
  };

  const exitToHub = () => {
    setSelectedMode(null);
    setRoundIdx(0);
    setPicked(null);
    setFinished(false);
  };

  const handlePick = (opt: string) => {
    if (!current || picked !== null) return;
    const isRight = opt === current.correctAnswer;
    setPicked(opt);
    if (isRight) {
      const speedBonus = Math.round(timeLeft * activeSection.speedBonusMultiplier);
      setScore((s) => s + activeSection.basePoints + combo * 2 + speedBonus);
      setCombo((c) => c + 1);
      setCorrectCount((c) => c + 1);
    } else {
      setCombo(0);
    }

    if (accessToken) {
      apiRequest('/progress/record', {
        method: 'POST',
        body: {
          skillDomain: current.skillDomain,
          itemId: current.itemId,
          isCorrect: isRight,
          activityType: `minigame_${activeSectionId}_${selectedMode}`,
        },
      }).catch(() => {});
    }

    setTimeout(() => {
      setPicked(null);
      if (roundIdx + 1 >= rounds.length) {
        setFinished(true);
      } else {
        setRoundIdx((i) => i + 1);
      }
    }, activeSection.id === 'drill' ? 550 : 800);
  };

  // =========================================================================
  // HUB VIEW: 3 SECTIONS (HỌC · ÔN · LUYỆN) + JLPT / LESSON SELECTORS
  // =========================================================================
  if (!selectedMode) {
    return (
      <SakuraScreen>
        <ChibiMascot
          mood="cheer"
          size={62}
          message="Chọn phạm vi JLPT / Bài học và chọn Section Học · Ôn · Luyện phù hợp tốc độ của bạn!"
        />

        {/* Scope Selector Card (Select dropdowns — zero horizontal scroll on Web!) */}
        <SakuraCard style={{ marginTop: 10, marginBottom: 14, padding: 12 }}>
          <Text style={{ fontSize: 13, fontWeight: '900', color: theme.text, marginBottom: 8 }}>
            🎯 Phạm vi nội dung chơi
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <SakuraSelect
              label="Cấp độ JLPT"
              value={jlpt}
              searchable={false}
              options={[
                { value: 'ALL', label: 'Tất cả JLPT (N5–N1)' },
                { value: 'N5', label: 'JLPT N5' },
                { value: 'N4', label: 'JLPT N4' },
                { value: 'N3', label: 'JLPT N3' },
                { value: 'N2', label: 'JLPT N2' },
                { value: 'N1', label: 'JLPT N1' },
              ]}
              onChange={(val) => {
                setJlpt(val);
                setLessonId('ALL');
              }}
            />
            <SakuraSelect
              label={`Theo Bài học (${lessonsQuery.data?.lessons.length ?? 0} bài)`}
              value={lessonId}
              searchPlaceholder="Tìm số bài hoặc tên bài..."
              options={[
                { value: 'ALL', label: 'Tất cả bài trong cấp độ' },
                ...(lessonsQuery.data?.lessons ?? []).map((ls) => ({
                  value: String(ls.id),
                  label: `${ls.jlptCode} · Bài ${ls.lessonNumber}`,
                  sublabel: ls.titleVi,
                })),
              ]}
              onChange={(val) => setLessonId(val)}
            />
            <SakuraSelect
              label="Số câu hỏi"
              value={roundLimit}
              searchable={false}
              options={[
                { value: '10', label: '10 câu' },
                { value: '12', label: '12 câu (Mặc định)' },
                { value: '20', label: '20 câu' },
                { value: '30', label: '30 câu' },
                { value: '50', label: '50 câu' },
                { value: 'ALL', label: 'Toàn bộ (Tối đa 200 câu)' },
              ]}
              onChange={(val) => setRoundLimit(val)}
            />
          </View>
        </SakuraCard>

        {/* Section Tabs (Wrapped cleanly for Web & Mobile) */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {MINIGAME_SECTIONS.map((sec) => {
            const isAct = sec.id === activeSectionId;
            return (
              <Pressable
                key={sec.id}
                onPress={() => setActiveSectionId(sec.id)}
                style={[
                  styles.sectionTab,
                  {
                    backgroundColor: isAct ? sec.color : theme.card,
                    borderColor: isAct ? sec.color : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 13.5, fontWeight: '900', color: isAct ? '#FFF' : theme.text }}>
                  {sec.id === 'learn' ? '🌱 Học' : sec.id === 'review' ? '🔁 Ôn' : '⚡ Luyện'}
                </Text>
                <Text style={{ fontSize: 11, fontWeight: '700', color: isAct ? '#FFF' : theme.textMuted }}>
                  {sec.speedLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Active Section Header & Games Grid */}
        <SakuraCard
          style={{
            marginBottom: 12,
            borderLeftWidth: 4,
            borderLeftColor: activeSection.color,
            padding: 14,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: theme.text }}>
              {activeSection.title}
            </Text>
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: `${activeSection.color}20` }}>
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: activeSection.color }}>
                {activeSection.badge}
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 4 }}>
            {activeSection.description}
          </Text>
        </SakuraCard>

        <View style={styles.gameGrid}>
          {activeSection.games.map((g) => (
            <SakuraCard
              key={g.id}
              onPress={() => startGame(activeSection.id, g.mode)}
              style={[styles.gameCard, { borderTopWidth: 3, borderTopColor: g.accentColor }]}
            >
              <Text style={{ fontSize: 28, marginBottom: 6 }}>{g.emoji}</Text>
              <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text }}>{g.title}</Text>
              <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 4, flex: 1 }}>
                {g.subtitle}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: activeSection.color }}>
                  {activeSection.speedLabel}
                </Text>
                <Ionicons name="play-circle" size={22} color={g.accentColor} />
              </View>
            </SakuraCard>
          ))}
        </View>
      </SakuraScreen>
    );
  }

  // =========================================================================
  // GAMEPLAY VIEW
  // =========================================================================
  const timePct = Math.max(0, Math.min(100, (timeLeft / maxTime) * 100));
  const timerColor = timePct > 50 ? '#10B981' : timePct > 25 ? '#F59E0B' : '#EF4444';

  return (
    <SakuraScreen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <SakuraButton
          title="Đổi game"
          icon="arrow-back"
          variant="outline"
          onPress={exitToHub}
          style={{ paddingVertical: 7, paddingHorizontal: 12 }}
        />
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 12.5, fontWeight: '900', color: activeSection.color }}>
            {activeSection.title} · {jlpt === 'ALL' ? 'N5–N1' : jlpt}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textSecondary }}>
            Điểm: {score} · 🔥 Combo {combo}x
          </Text>
        </View>
      </View>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && rounds.length === 0}
        emptyTitle="Chưa có đủ câu hỏi cho bài học / bộ lọc này"
        emptySubtitle="Hãy thử chọn 'Tất cả bài trong cấp độ' hoặc đổi cấp độ JLPT."
        onRetry={() => refetch()}
      >
        {finished ? (
          <SakuraCard style={{ marginTop: 12, alignItems: 'center', padding: 24 }}>
            <ChibiMascot mood="celebrate" size={76} message={`Hoàn thành xuất sắc với ${score} điểm!`} />
            <Text style={{ fontSize: 34, fontWeight: '900', color: theme.primary, marginTop: 10 }}>
              {score} điểm
            </Text>
            <Text style={{ fontSize: 14.5, fontWeight: '700', color: theme.textSecondary, marginTop: 4 }}>
              Đúng {correctCount} / {rounds.length} câu ({Math.round((correctCount / Math.max(1, rounds.length)) * 100)}%)
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18, width: '100%' }}>
              <SakuraButton
                title="Đổi Section / Game"
                variant="outline"
                onPress={exitToHub}
                style={{ flex: 1 }}
              />
              <SakuraButton
                title="Chơi ván mới"
                icon="refresh"
                onPress={() => {
                  startGame(activeSectionId, selectedMode);
                  refetch();
                }}
                style={{ flex: 1 }}
              />
            </View>
          </SakuraCard>
        ) : (
          current && (
            <SakuraCard style={{ marginTop: 6 }}>
              {/* Top Round + Countdown Bar */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.secondary }}>
                  Vòng {roundIdx + 1} / {rounds.length}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '900', color: timerColor }}>
                    ⏱ {timeLeft.toFixed(1)}s
                  </Text>
                  <SpeakButton text={current.promptJa} size="sm" />
                </View>
              </View>

              <View style={[styles.timerTrack, { backgroundColor: theme.border }]}>
                <View style={[styles.timerFill, { width: `${timePct}%`, backgroundColor: timerColor }]} />
              </View>

              <Text style={{ fontSize: 36, fontWeight: '900', color: theme.text, textAlign: 'center', marginTop: 16 }}>
                {current.promptJa}
              </Text>
              {(activeSection.showHints || picked !== null) && (
                <Text style={{ fontSize: 14, color: theme.primary, textAlign: 'center', fontWeight: '700', marginTop: 2 }}>
                  {current.promptReading}
                </Text>
              )}
              <Text style={{ fontSize: 14.5, color: theme.textSecondary, textAlign: 'center', marginTop: 8, fontWeight: '700' }}>
                {current.promptVi}
              </Text>
              {activeSection.showHints && current.hintVi ? (
                <Text style={{ fontSize: 12, color: theme.textMuted, textAlign: 'center', marginTop: 4 }}>
                  💡 {current.hintVi}
                </Text>
              ) : null}
              {timedOut && (
                <Text style={{ fontSize: 13, fontWeight: '900', color: theme.danger, textAlign: 'center', marginTop: 6 }}>
                  ⏰ Hết giờ! Đáp án đúng: {current.correctAnswer}
                </Text>
              )}

              <View style={styles.optGrid}>
                {current.options.map((opt) => {
                  const isCorrect = opt === current.correctAnswer;
                  const isChosen = picked === opt;
                  let bg = theme.cardElevated;
                  let border = theme.borderStrong;
                  if (picked !== null) {
                    if (isCorrect) {
                      bg = theme.successSoft;
                      border = theme.success;
                    } else if (isChosen) {
                      bg = theme.dangerSoft;
                      border = theme.danger;
                    }
                  }
                  return (
                    <Pressable
                      key={opt}
                      onPress={() => handlePick(opt)}
                      style={[styles.optCard, { backgroundColor: bg, borderColor: border }]}
                    >
                      <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, textAlign: 'center' }}>
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </SakuraCard>
          )
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  sectionTab: {
    flex: 1,
    minWidth: 105,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 2,
  },
  gameGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gameCard: {
    width: '48%',
    minHeight: 152,
    padding: 14,
  },
  timerTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
    width: '100%',
  },
  timerFill: {
    height: '100%',
    borderRadius: 999,
  },
  optGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 18 },
  optCard: {
    width: '48%',
    paddingVertical: 15,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
