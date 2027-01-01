import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';
import { TopicItemVisual } from '../components/TopicItemVisual';

interface LessonDetailData {
  lesson: {
    id: number;
    title: string;
    japanese_title: string | null;
    description: string | null;
    topic_name: string;
    category_name: string;
    estimated_duration: number;
  };
  contents: Array<{
    id: number;
    content_type: string;
    title: string | null;
    japanese_text: string;
    reading: string | null;
    romaji: string | null;
    han_viet: string | null;
    vietnamese_meaning: string;
    explanation: string | null;
    metadata?: { imageUrl?: string } | null;
  }>;
  examples: Array<{
    id: number;
    japanese_sentence: string;
    hiragana: string | null;
    romaji: string | null;
    vietnamese_translation: string;
    explanation: string | null;
  }>;
  exercises: Array<{
    id: number;
    exercise_type: string;
    question: string;
    options: string[];
    correct_answer: string;
    explanation: string | null;
  }>;
  vocabulary: Array<{
    id: number;
    kanji: string | null;
    hiragana: string;
    primary_meaning_vi: string;
  }>;
  kanji: Array<{
    id: number;
    character_ja: string;
    han_viet: string;
    meaning_vi: string;
  }>;
  grammar: Array<{
    id: number;
    title_ja: string;
    meaning_vi: string;
  }>;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export default function TopicLessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useSakuraTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const accessToken = useAppStore((s) => s.accessToken);
  const completedTopicLessonIds = useAppStore((s) => s.completedTopicLessonIds);
  const markTopicLessonCompleted = useAppStore((s) => s.markTopicLessonCompleted);

  const [quizSeed, setQuizSeed] = useState(0);
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [completing, setCompleting] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['learning-topic-lesson', id],
    queryFn: () => apiRequest<LessonDetailData>(`/learning-topics/lessons/${id}`),
    enabled: Boolean(id),
  });

  // Randomize BOTH question order AND options order on load & every retry!
  const randomizedExercises = useMemo(() => {
    if (!data?.exercises?.length) return [];
    return shuffleArray(data.exercises).map((ex) => ({
      ...ex,
      options: shuffleArray(ex.options ?? []),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.exercises, quizSeed]);

  const isLessonCompleted = Boolean(data && completedTopicLessonIds.includes(data.lesson.id));

  const handleComplete = async (overrideScore?: number) => {
    if (!data) return;
    const totalQ = randomizedExercises.length;
    const finalScore = overrideScore ?? quizScore;
    setCompleting(true);
    try {
      markTopicLessonCompleted(data.lesson.id);
      if (accessToken) {
        await apiRequest(`/learning-topics/lessons/${data.lesson.id}/progress`, {
          method: 'POST',
          body: { status: 'COMPLETED', score: finalScore, totalQuestions: totalQ },
        });
        queryClient.invalidateQueries({ queryKey: ['learning-topics-categories'] });
        queryClient.invalidateQueries({ queryKey: ['learning-topics-list'] });
        queryClient.invalidateQueries({ queryKey: ['learning-topic-detail'] });
      }
      sakuraAlert.success(
        '🎉 Hoàn thành bài học!',
        totalQ > 0
          ? `Bạn trả lời đúng ${finalScore}/${totalQ} câu bài tập. Tiến độ đã được lưu!`
          : 'Tiến độ học tập của bạn đã được ghi nhận!'
      );
    } catch (e) {
      sakuraAlert.error('Không thể lưu tiến độ', (e as Error).message);
    } finally {
      setCompleting(false);
    }
  };

  return (
    <SakuraScreen>
      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && !data}
        emptyTitle="Không tìm thấy bài học"
        onRetry={() => refetch()}
      >
        {data && (
          <View style={{ gap: 14 }}>
            <SakuraCard
              style={{
                padding: 15,
                ...(isLessonCompleted
                  ? { backgroundColor: theme.successSoft, borderColor: theme.success, borderWidth: 1.5 }
                  : {}),
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>
                  {data.lesson.category_name} › {data.lesson.topic_name}
                </Text>
                {isLessonCompleted && (
                  <View style={{ backgroundColor: theme.success, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
                    <Text style={{ fontSize: 11, fontWeight: '900', color: '#FFF' }}>✓ Đã hoàn thành</Text>
                  </View>
                )}
              </View>
              <Text style={{ fontSize: 20, fontWeight: '900', color: theme.text, marginTop: 4 }}>
                {data.lesson.title}
              </Text>
              {data.lesson.japanese_title && (
                <Text style={{ fontSize: 14, fontWeight: '800', color: theme.secondary, marginTop: 2 }}>
                  {data.lesson.japanese_title}
                </Text>
              )}
              {data.lesson.description && (
                <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginTop: 6, lineHeight: 20 }}>
                  {data.lesson.description}
                </Text>
              )}
            </SakuraCard>

            {/* Learning Contents (with Reading Exceptions highlighted) */}
            {data.contents.length > 0 && (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 14, fontWeight: '900', color: theme.primary }}>
                  📚 NỘI DUNG KIẾN THỨC & QUY TẮC ĐỌC ({data.contents.length})
                </Text>
                {data.contents.map((c) => {
                  const isException = c.content_type === 'EXCEPTION';
                  return (
                    <SakuraCard
                      key={c.id}
                      style={{
                        padding: 13,
                        ...(isException
                          ? { backgroundColor: theme.warningSoft, borderColor: theme.warning, borderWidth: 1.5 }
                          : {}),
                      }}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                        <TopicItemVisual
                          japaneseText={c.japanese_text}
                          meaningVi={c.vietnamese_meaning}
                          imageUrl={c.metadata?.imageUrl}
                          size={52}
                        />
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 6, flex: 1 }}>
                          <Text style={{ fontSize: 19, fontWeight: '900', color: theme.text }}>
                            {c.japanese_text}
                          </Text>
                          {c.reading && (
                            <Text style={{ fontSize: 14.5, fontWeight: '800', color: theme.primary }}>
                              {c.reading}
                            </Text>
                          )}
                          {c.romaji && (
                            <Text style={{ fontSize: 12, color: theme.textMuted }}>({c.romaji})</Text>
                          )}
                        </View>
                        <SpeakButton text={c.reading || c.japanese_text} size="sm" />
                      </View>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: theme.text, marginTop: 4 }}>
                        🇻🇳 {c.vietnamese_meaning}
                        {c.han_viet ? ` · 【${c.han_viet}】` : ''}
                      </Text>
                      {c.explanation && (
                        <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 4, lineHeight: 18 }}>
                          {c.explanation}
                        </Text>
                      )}
                    </SakuraCard>
                  );
                })}
              </View>
            )}

            {/* Examples */}
            {data.examples.length > 0 && (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 14, fontWeight: '900', color: theme.secondary }}>
                  💬 VÍ DỤ THỰC TẾ ({data.examples.length})
                </Text>
                {data.examples.map((ex) => (
                  <SakuraCard key={ex.id} style={{ padding: 13 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Text style={{ fontSize: 16.5, fontWeight: '900', color: theme.text, flex: 1 }}>
                        {ex.japanese_sentence}
                      </Text>
                      <SpeakButton text={ex.japanese_sentence} size="sm" />
                    </View>
                    {ex.hiragana && (
                      <Text style={{ fontSize: 13, color: theme.primary, fontWeight: '700', marginTop: 2 }}>
                        {ex.hiragana}
                      </Text>
                    )}
                    <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.text, marginTop: 4 }}>
                      🇻🇳 {ex.vietnamese_translation}
                    </Text>
                    {ex.explanation && (
                      <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 3 }}>
                        💡 {ex.explanation}
                      </Text>
                    )}
                  </SakuraCard>
                ))}
              </View>
            )}

            {/* Linked Existing Vocabulary & Kanji (Zero duplication!) */}
            {(data.vocabulary.length > 0 || data.kanji.length > 0) && (
              <SakuraCard style={{ padding: 13 }}>
                <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.primary, marginBottom: 8 }}>
                  🔗 TỪ VỰNG & KANJI LIÊN QUAN TRONG HỆ THỐNG
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {data.vocabulary.map((v) => (
                    <Pressable
                      key={`v-${v.id}`}
                      onPress={() => router.push(`/vocabulary/${v.id}`)}
                      style={[styles.linkPill, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '800', color: theme.primary }}>
                        {v.kanji || v.hiragana} · {v.primary_meaning_vi}
                      </Text>
                    </Pressable>
                  ))}
                  {data.kanji.map((k) => (
                    <Pressable
                      key={`k-${k.id}`}
                      onPress={() => router.push(`/kanji/${k.id}`)}
                      style={[styles.linkPill, { backgroundColor: theme.secondarySoft, borderColor: theme.secondary }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '900', color: theme.secondary }}>
                        {k.character_ja} ({k.han_viet})
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </SakuraCard>
            )}

            {/* Interactive Step-by-Step Randomized Exercises (Pick -> Check -> Next) */}
            {randomizedExercises.length > 0 && (() => {
              const totalQ = randomizedExercises.length;
              const currentEx = randomizedExercises[quizIdx] ?? randomizedExercises[0]!;
              const isLastQ = quizIdx >= totalQ - 1;
              const isRight = selectedOption === currentEx.correct_answer;

              return (
                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontSize: 14, fontWeight: '900', color: theme.primary }}>
                      ✍️ BÀI TẬP KIỂM TRA ({Math.min(quizIdx + 1, totalQ)}/{totalQ})
                    </Text>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.success }}>
                      Điểm: {quizScore}/{totalQ}
                    </Text>
                  </View>

                  {quizFinished ? (
                    <SakuraCard style={{ padding: 16, alignItems: 'center', gap: 10, borderColor: theme.success, borderWidth: 1.5 }}>
                      <Text style={{ fontSize: 18, fontWeight: '900', color: theme.success }}>
                        🎉 Đã hoàn thành {totalQ}/{totalQ} câu hỏi!
                      </Text>
                      <Text style={{ fontSize: 14.5, fontWeight: '800', color: theme.text }}>
                        Kết quả của bạn: {quizScore} / {totalQ} câu đúng
                      </Text>
                      <SakuraButton
                        title="Làm lại bài tập"
                        icon="refresh"
                        variant="outline"
                        onPress={() => {
                          setQuizSeed((s) => s + 1);
                          setQuizIdx(0);
                          setSelectedOption(null);
                          setChecked(false);
                          setQuizScore(0);
                          setQuizFinished(false);
                        }}
                      />
                    </SakuraCard>
                  ) : (
                    <SakuraCard style={{ padding: 14, gap: 10, borderColor: theme.primary, borderWidth: 1.5 }}>
                      <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text }}>
                        Câu {quizIdx + 1}: {currentEx.question}
                      </Text>
                      <View style={{ gap: 7 }}>
                        {currentEx.options.map((opt, oi) => {
                          const isOptRight = opt === currentEx.correct_answer;
                          const isOptPicked = selectedOption === opt;
                          let bg = theme.bgSoft;
                          let border = theme.border;
                          if (checked) {
                            if (isOptRight) {
                              bg = theme.successSoft;
                              border = theme.success;
                            } else if (isOptPicked) {
                              bg = theme.dangerSoft;
                              border = theme.danger;
                            }
                          } else if (isOptPicked) {
                            bg = theme.primarySoft;
                            border = theme.primary;
                          }
                          return (
                            <Pressable
                              key={oi}
                              disabled={checked}
                              onPress={() => setSelectedOption(opt)}
                              style={[styles.optBtn, { backgroundColor: bg, borderColor: border }]}
                            >
                              <Text style={{ fontSize: 14.5, fontWeight: '800', color: theme.text }}>{opt}</Text>
                              {checked && isOptRight && (
                                <Ionicons name="checkmark-circle" size={19} color={theme.success} />
                              )}
                              {checked && isOptPicked && !isOptRight && (
                                <Ionicons name="close-circle" size={19} color={theme.danger} />
                              )}
                            </Pressable>
                          );
                        })}
                      </View>

                      {checked && (
                        <View
                          style={{
                            backgroundColor: isRight ? theme.successSoft : theme.warningSoft,
                            borderColor: isRight ? theme.success : theme.warning,
                            borderWidth: 1,
                            borderRadius: 10,
                            padding: 10,
                          }}
                        >
                          <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text }}>
                            {isRight ? '✅ Chính xác!' : `❌ Chưa đúng. Đáp án đúng: ${currentEx.correct_answer}`}
                          </Text>
                          {currentEx.explanation && (
                            <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 3 }}>
                              💡 {currentEx.explanation}
                            </Text>
                          )}
                        </View>
                      )}

                      {!checked ? (
                        <SakuraButton
                          title="Kiểm tra đáp án"
                          icon="checkmark-circle"
                          disabled={selectedOption === null}
                          onPress={() => {
                            setChecked(true);
                            if (selectedOption === currentEx.correct_answer) {
                              setQuizScore((s) => s + 1);
                            }
                          }}
                        />
                      ) : (
                        <SakuraButton
                          title={isLastQ ? 'Hoàn tất bài tập ✓' : 'Câu tiếp theo →'}
                          icon={isLastQ ? 'checkmark-done-circle' : 'arrow-forward'}
                          onPress={() => {
                            if (isLastQ) {
                              setQuizFinished(true);
                              handleComplete(quizScore);
                            } else {
                              setQuizIdx((i) => i + 1);
                              setSelectedOption(null);
                              setChecked(false);
                            }
                          }}
                        />
                      )}
                    </SakuraCard>
                  )}
                </View>
              );
            })()}

            <SakuraButton
              title="Hoàn thành bài học ✓"
              icon="checkmark-done-circle"
              loading={completing}
              onPress={() => handleComplete()}
            />
          </View>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  linkPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  optBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
