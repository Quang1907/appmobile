import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChibiMascot } from '../../src/components/ChibiMascot';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { useAppStore } from '../../src/store/useAppStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

interface GameRound {
  roundId: number;
  vocabularyId: number;
  promptJa: string;
  promptReading: string;
  promptVi: string;
  correctAnswer: string;
  options: string[];
}

export default function MiniGameScreen() {
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);
  const [mode, setMode] = useState<'vocab_match' | 'conjugation'>('conjugation');
  const [roundIdx, setRoundIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['minigame', mode],
    queryFn: () => apiRequest<{ rounds: GameRound[] }>(`/reviews/minigame?mode=${mode}`),
  });

  const rounds = data?.rounds ?? [];
  const current = rounds[roundIdx];

  const handlePick = (opt: string) => {
    if (!current || picked !== null) return;
    const isRight = opt === current.correctAnswer;
    setPicked(opt);
    if (isRight) {
      setScore((s) => s + 10 + combo * 2);
      setCombo((c) => c + 1);
    } else {
      setCombo(0);
    }

    if (accessToken) {
      apiRequest('/progress/record', {
        method: 'POST',
        body: {
          skillDomain: mode === 'conjugation' ? 'conjugation' : 'vocabulary',
          itemId: current.vocabularyId,
          isCorrect: isRight,
          activityType: `minigame_${mode}`,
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
    }, 750);
  };

  const restart = (newMode?: 'vocab_match' | 'conjugation') => {
    if (newMode) setMode(newMode);
    setRoundIdx(0);
    setScore(0);
    setCombo(0);
    setPicked(null);
    setFinished(false);
    refetch();
  };

  return (
    <SakuraScreen>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
        <SakuraChip label="⚡ Phản xạ Chia thể" active={mode === 'conjugation'} onPress={() => restart('conjugation')} />
        <SakuraChip label="🌸 Ghép nghĩa Từ vựng" active={mode === 'vocab_match'} onPress={() => restart('vocab_match')} />
      </View>

      <ChibiMascot
        mood={finished ? 'celebrate' : combo >= 2 ? 'cheer' : 'guide'}
        size={64}
        message={
          finished
            ? `Hoàn thành Sakura Mini-Game với ${score} điểm! Tuyệt đỉnh!`
            : `Điểm: ${score} · Combo liên tiếp: 🔥 ${combo}x`
        }
      />

      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} empty={!isLoading && rounds.length === 0} onRetry={() => refetch()}>
        {finished ? (
          <SakuraCard style={{ marginTop: 16, alignItems: 'center', padding: 24 }}>
            <Text style={{ fontSize: 34, fontWeight: '900', color: theme.primary }}>{score} điểm</Text>
            <Text style={{ fontSize: 15, color: theme.textSecondary, marginTop: 6 }}>
              Bạn đã hoàn thành toàn bộ {rounds.length} vòng thử thách Sakura!
            </Text>
            <SakuraButton title="Chơi ván mới" icon="refresh" onPress={() => restart()} style={{ marginTop: 16, width: '100%' }} />
          </SakuraCard>
        ) : (
          current && (
            <SakuraCard style={{ marginTop: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.secondary }}>
                  Vòng {roundIdx + 1} / {rounds.length}
                </Text>
                <SpeakButton text={current.promptJa} size="sm" />
              </View>

              <Text style={{ fontSize: 38, fontWeight: '900', color: theme.text, textAlign: 'center', marginTop: 12 }}>
                {current.promptJa}
              </Text>
              <Text style={{ fontSize: 14, color: theme.primary, textAlign: 'center', fontWeight: '700' }}>
                {current.promptReading}
              </Text>
              <Text style={{ fontSize: 15, color: theme.textSecondary, textAlign: 'center', marginTop: 8, fontWeight: '700' }}>
                {current.promptVi}
              </Text>

              <View style={styles.optGrid}>
                {current.options.map((opt) => {
                  const isCorrect = opt === current.correctAnswer;
                  const isChosen = picked === opt;
                  let bg = theme.cardElevated;
                  let border = theme.borderStrong;
                  if (picked !== null) {
                    if (isCorrect) { bg = theme.successSoft; border = theme.success; }
                    else if (isChosen) { bg = theme.dangerSoft; border = theme.danger; }
                  }
                  return (
                    <Pressable
                      key={opt}
                      onPress={() => handlePick(opt)}
                      style={[styles.optCard, { backgroundColor: bg, borderColor: border }]}
                    >
                      <Text style={{ fontSize: 16, fontWeight: '800', color: theme.text, textAlign: 'center' }}>{opt}</Text>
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
  optGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 18 },
  optCard: { width: '48%', paddingVertical: 16, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
