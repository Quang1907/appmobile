import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { JlptBadge } from '../../src/components/PosBadge';
import {
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { useAppStore } from '../../src/store/useAppStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

interface ReadingPassage {
  id: number;
  jlptCode: string;
  titleJa: string;
  titleVi: string;
  textJa: string;
  readingKana: string;
  translationVi: string;
  questions: Array<{
    questionVi: string;
    options: string[];
    correctIndex: number;
    explanationVi: string;
  }>;
}

export default function ReadingPracticeScreen() {
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);
  const [jlpt, setJlpt] = useState('ALL');
  const [showKana, setShowKana] = useState(true);
  const [showVi, setShowVi] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['reading-passages', jlpt],
    queryFn: () =>
      apiRequest<{ passages: ReadingPassage[] }>(
        `/sentences/reading-passages${jlpt !== 'ALL' ? `?jlpt=${jlpt}` : ''}`
      ),
  });

  const handleChoose = (passageId: number, qIdx: number, optIdx: number, isCorrect: boolean) => {
    setAnswers((prev) => ({ ...prev, [`${passageId}-${qIdx}`]: optIdx }));
    if (accessToken) {
      apiRequest('/progress/record', {
        method: 'POST',
        body: { skillDomain: 'reading', itemId: passageId, isCorrect, activityType: 'reading_quiz' },
      }).catch(() => {});
    }
  };

  return (
    <SakuraScreen>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
        {['ALL', 'N5', 'N4', 'N3', 'N2'].map((lvl) => (
          <SakuraChip key={lvl} label={lvl === 'ALL' ? 'Tất cả' : lvl} active={jlpt === lvl} onPress={() => setJlpt(lvl)} />
        ))}
        <SakuraChip label={showKana ? '👁 Hiragana' : '🙈 Ẩn Kana'} active={showKana} color={theme.secondary} onPress={() => setShowKana((v) => !v)} />
        <SakuraChip label={showVi ? '👁 Bản dịch Việt' : '🙈 Ẩn dịch'} active={showVi} color={theme.sky} onPress={() => setShowVi((v) => !v)} />
      </View>

      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} empty={!isLoading && (data?.passages.length ?? 0) === 0} onRetry={() => refetch()}>
        {(data?.passages ?? []).map((p) => (
          <SakuraCard key={p.id} style={{ marginBottom: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <JlptBadge level={p.jlptCode} />
              <SpeakButton text={p.textJa} label="Nghe đoạn văn" size="sm" />
            </View>
            <Text style={{ fontSize: 19, fontWeight: '900', color: theme.text, marginTop: 8 }}>{p.titleJa}</Text>
            <Text style={{ fontSize: 13.5, color: theme.primary, fontWeight: '700' }}>{p.titleVi}</Text>

            <View style={[styles.textBox, { backgroundColor: theme.bgSoft }]}>
              <Text style={{ fontSize: 16.5, lineHeight: 27, color: theme.text, fontWeight: '600' }}>{p.textJa}</Text>
              {showKana && (
                <Text style={{ fontSize: 13.5, lineHeight: 22, color: theme.secondary, marginTop: 10 }}>{p.readingKana}</Text>
              )}
              {showVi && (
                <Text style={{ fontSize: 13.5, lineHeight: 21, color: theme.textSecondary, marginTop: 10 }}>
                  🇻🇳 {p.translationVi}
                </Text>
              )}
            </View>

            {p.questions.map((q, qIdx) => {
              const key = `${p.id}-${qIdx}`;
              const chosen = answers[key];
              return (
                <View key={key} style={{ marginTop: 14 }}>
                  <Text style={{ fontSize: 14.5, fontWeight: '800', color: theme.text, marginBottom: 8 }}>
                    Câu {qIdx + 1}: {q.questionVi}
                  </Text>
                  {q.options.map((opt, optIdx) => {
                    const isPicked = chosen === optIdx;
                    const isRight = optIdx === q.correctIndex;
                    let bg = theme.cardElevated;
                    let border = theme.border;
                    if (chosen !== undefined) {
                      if (isRight) { bg = theme.successSoft; border = theme.success; }
                      else if (isPicked) { bg = theme.dangerSoft; border = theme.danger; }
                    }
                    return (
                      <Pressable
                        key={optIdx}
                        onPress={() => handleChoose(p.id, qIdx, optIdx, isRight)}
                        style={[styles.optBtn, { backgroundColor: bg, borderColor: border }]}
                      >
                        <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text }}>{opt}</Text>
                      </Pressable>
                    );
                  })}
                  {chosen !== undefined && (
                    <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 6 }}>
                      💡 {q.explanationVi}
                    </Text>
                  )}
                </View>
              );
            })}
          </SakuraCard>
        ))}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  textBox: { padding: 14, borderRadius: 14, marginTop: 12 },
  optBtn: { padding: 11, borderRadius: 12, borderWidth: 1.5, marginBottom: 6 },
});
