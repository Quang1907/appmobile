import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../../../lib/api';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';
import { JlptBadge } from '../../../components/PosBadge';
import { SakuraCard, SpeakButton } from '../../../components/SakuraPrimitives';

export interface BilingualReadingQuestion {
  id?: number;
  questionOrder?: number;
  questionJa: string;
  questionKana?: string | null;
  questionVi: string;
  optionsJa: string[];
  optionsKana?: string[];
  optionsVi?: string[];
  correctIndex: number;
  explanationVi: string;
}

export interface BilingualReadingPassage {
  id: number;
  slug?: string;
  jlptCode?: string;
  lessonId?: number | null;
  lessonCode?: string | null;
  lessonNumber?: number | null;
  lessonTitleVi?: string | null;
  titleJa: string;
  titleVi: string;
  textJa: string;
  readingKana: string;
  translationVi: string;
  questions: BilingualReadingQuestion[];
}

export function ReadingPassageCard({
  passage,
  indexLabel,
}: {
  passage: BilingualReadingPassage;
  indexLabel?: string;
}) {
  const theme = useSakuraTheme();
  const router = useRouter();
  const accessToken = useAppStore((s) => s.accessToken);
  const showHiragana = useAppStore((s) => s.settings.showHiragana);
  const showMeaningVi = useAppStore((s) => s.settings.showMeaningVi);

  const [answers, setAnswers] = useState<Record<number, number>>({});

  const handleChoose = (qIdx: number, optIdx: number, isCorrect: boolean) => {
    setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
    if (accessToken) {
      apiRequest('/progress/record', {
        method: 'POST',
        body: { skillDomain: 'reading', itemId: passage.id, isCorrect, activityType: 'reading_quiz' },
      }).catch(() => {});
    }
  };

  const answeredCount = Object.keys(answers).length;
  const correctCount = passage.questions.filter((q, idx) => answers[idx] === q.correctIndex).length;

  return (
    <SakuraCard style={{ marginBottom: 14, padding: 14 }}>
      {/* Top Badges & Audio */}
      <View style={styles.topRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
          {passage.jlptCode && <JlptBadge level={passage.jlptCode} />}
          {indexLabel && (
            <View style={[styles.tagPill, { backgroundColor: theme.primarySoft }]}>
              <Text style={{ fontSize: 11, fontWeight: '900', color: theme.primary }}>{indexLabel}</Text>
            </View>
          )}
          {passage.lessonId && passage.lessonNumber && (
            <Pressable
              onPress={() => router.push(`/lessons/detail/${passage.lessonId}`)}
              style={[styles.tagPill, { backgroundColor: theme.secondarySoft }]}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: theme.secondary }}>
                📚 Bài {passage.lessonNumber}
              </Text>
            </Pressable>
          )}
        </View>
        <SpeakButton text={passage.textJa} label="Nghe bài đọc" size="sm" />
      </View>

      {/* Passage Title */}
      <Text style={{ fontSize: 18.5, fontWeight: '900', color: theme.text, marginTop: 8 }}>{passage.titleJa}</Text>
      {showMeaningVi && (
        <Text style={{ fontSize: 13.5, color: theme.primary, fontWeight: '700', marginTop: 2 }}>
          🇻🇳 {passage.titleVi}
        </Text>
      )}

      {/* Passage Text Box */}
      <View style={[styles.textBox, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}>
        <Text style={{ fontSize: 16, lineHeight: 27, color: theme.text, fontWeight: '600' }}>{passage.textJa}</Text>
        {showHiragana && (
          <View style={[styles.subBlock, { borderTopColor: theme.border }]}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.secondary, marginBottom: 2 }}>
              あ Hiragana:
            </Text>
            <Text style={{ fontSize: 13.5, lineHeight: 22, color: theme.secondary }}>{passage.readingKana}</Text>
          </View>
        )}
        {showMeaningVi && (
          <View style={[styles.subBlock, { borderTopColor: theme.border }]}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.textMuted, marginBottom: 2 }}>
              🇻🇳 Dịch tiếng Việt:
            </Text>
            <Text style={{ fontSize: 13.5, lineHeight: 21, color: theme.textSecondary }}>{passage.translationVi}</Text>
          </View>
        )}
      </View>

      {/* Score Summary once all questions answered */}
      {passage.questions.length > 0 && answeredCount === passage.questions.length && (
        <View
          style={[
            styles.scoreBar,
            {
              backgroundColor: correctCount === passage.questions.length ? theme.successSoft : theme.primarySoft,
              borderColor: correctCount === passage.questions.length ? theme.success : theme.primary,
            },
          ]}
        >
          <Ionicons
            name={correctCount === passage.questions.length ? 'trophy' : 'checkmark-circle'}
            size={16}
            color={correctCount === passage.questions.length ? theme.success : theme.primary}
          />
          <Text
            style={{
              fontSize: 13,
              fontWeight: '900',
              color: correctCount === passage.questions.length ? theme.success : theme.primary,
            }}
          >
            Kết quả bài đọc: Đúng {correctCount}/{passage.questions.length} câu!
          </Text>
        </View>
      )}

      {/* Questions (Japanese Primary + Settings-controlled Hiragana & Vietnamese) */}
      {passage.questions.map((q, qIdx) => {
        const chosen = answers[qIdx];
        const optionsJa = q.optionsJa && q.optionsJa.length > 0 ? q.optionsJa : q.optionsVi ?? [];

        return (
          <View key={q.id ?? qIdx} style={[styles.questionBlock, { borderTopColor: theme.border }]}>
            <View style={styles.topRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text, lineHeight: 22 }}>
                  問題 {qIdx + 1}：{q.questionJa}
                </Text>
                {showHiragana && q.questionKana && (
                  <Text style={{ fontSize: 12.5, color: theme.secondary, marginTop: 2, lineHeight: 19 }}>
                    {q.questionKana}
                  </Text>
                )}
                {showMeaningVi && q.questionVi && (
                  <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2, lineHeight: 18 }}>
                    🇻🇳 {q.questionVi}
                  </Text>
                )}
              </View>
              <SpeakButton text={q.questionJa} size="sm" />
            </View>

            <View style={{ marginTop: 9, gap: 6 }}>
              {optionsJa.map((optJa, optIdx) => {
                const isPicked = chosen === optIdx;
                const isRight = optIdx === q.correctIndex;
                const optKana = q.optionsKana?.[optIdx];
                const optVi = q.optionsVi?.[optIdx];

                let bg = theme.cardElevated;
                let border = theme.border;
                if (chosen !== undefined) {
                  if (isRight) {
                    bg = theme.successSoft;
                    border = theme.success;
                  } else if (isPicked) {
                    bg = theme.dangerSoft;
                    border = theme.danger;
                  }
                }

                return (
                  <Pressable
                    key={optIdx}
                    onPress={() => handleChoose(qIdx, optIdx, isRight)}
                    style={[styles.optBtn, { backgroundColor: bg, borderColor: border }]}
                  >
                    <View style={styles.optRow}>
                      <View
                        style={[
                          styles.optNum,
                          {
                            backgroundColor:
                              chosen !== undefined && isRight
                                ? theme.success
                                : chosen !== undefined && isPicked
                                  ? theme.danger
                                  : theme.primarySoft,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '900',
                            color:
                              chosen !== undefined && (isRight || isPicked) ? '#FFFFFF' : theme.primary,
                          }}
                        >
                          {optIdx + 1}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: theme.text, lineHeight: 20 }}>
                          {optJa}
                        </Text>
                        {showHiragana && optKana && (
                          <Text style={{ fontSize: 12, color: theme.secondary, marginTop: 1 }}>{optKana}</Text>
                        )}
                        {showMeaningVi && optVi && optVi !== optJa && (
                          <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 1 }}>
                            🇻🇳 {optVi}
                          </Text>
                        )}
                      </View>
                      {chosen !== undefined && isRight && (
                        <Ionicons name="checkmark-circle" size={18} color={theme.success} />
                      )}
                      {chosen !== undefined && isPicked && !isRight && (
                        <Ionicons name="close-circle" size={18} color={theme.danger} />
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {chosen !== undefined && (
              <View style={[styles.explainBox, { backgroundColor: theme.secondarySoft }]}>
                <Text style={{ fontSize: 12.5, color: theme.text, lineHeight: 19 }}>
                  💡 {q.explanationVi}
                </Text>
              </View>
            )}
          </View>
        );
      })}
    </SakuraCard>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  tagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  textBox: {
    padding: 13,
    borderRadius: 13,
    borderWidth: 1,
    marginTop: 10,
  },
  subBlock: {
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
  },
  scoreBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 12,
  },
  questionBlock: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  optBtn: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  optNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  explainBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
  },
});
