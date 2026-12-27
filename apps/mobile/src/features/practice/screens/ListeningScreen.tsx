import { normalizeJapaneseInput, type JlptCode } from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { FuriganaText } from '../../../components/FuriganaText';
import { JlptBadge } from '../../../components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
} from '../../../components/SakuraPrimitives';
import { SakuraSelect } from '../../../components/SakuraSelect';
import { apiRequest } from '../../../lib/api';
import { speakJapanese, stopSpeaking } from '../../../lib/speech';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface LessonOption {
  id: number;
  jlptCode: string;
  lessonNumber: number;
  titleVi: string;
}

interface ListeningDrill {
  id: number;
  textJa: string;
  readingKana: string;
  romaji: string;
  meaningVi: string;
  jlptCode: string;
  lessonId?: number | null;
  lessonNumber?: number | null;
  lessonTitleVi?: string | null;
  grammarTitleJa?: string | null;
  grammarMeaningVi?: string | null;
  blankAnswer: string;
  blankAnswerKana: string;
  maskedTextJa: string;
}

const JLPT_FILTERS: Array<'ALL' | JlptCode> = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];

export default function ListeningPracticeScreen() {
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);

  const [jlpt, setJlpt] = useState<'ALL' | JlptCode>('ALL');
  const [lessonId, setLessonId] = useState<number | null>(null);
  const [speed, setSpeed] = useState(0.85);
  const [idx, setIdx] = useState(0);
  const [input, setInput] = useState('');
  const [checked, setChecked] = useState<{ passed: boolean; message: string } | null>(null);

  useEffect(() => {
    setIdx(0);
    setInput('');
    setChecked(null);
  }, [jlpt, lessonId]);

  const lessonsQuery = useQuery({
    queryKey: ['listening-lessons', jlpt],
    queryFn: () =>
      apiRequest<{ lessons: LessonOption[] }>(
        `/jlpt/lessons${jlpt !== 'ALL' ? `?jlpt=${jlpt}` : ''}`
      ),
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['listening-drills', jlpt, lessonId],
    queryFn: () => {
      const qs = new URLSearchParams({ limit: '80', preferLong: '1' });
      if (jlpt !== 'ALL') qs.set('jlpt', jlpt);
      if (lessonId) qs.set('lessonId', String(lessonId));
      return apiRequest<{ total?: number; drills: ListeningDrill[] }>(`/audio/listening-drills?${qs.toString()}`);
    },
  });

  const lessonOptions = lessonsQuery.data?.lessons ?? [];
  const drills = data?.drills ?? [];
  const current = drills[idx % Math.max(1, drills.length)];

  const handleCheck = async () => {
    if (!current || !input.trim()) return;
    const u = normalizeJapaneseInput(input);
    const ok =
      u === normalizeJapaneseInput(current.blankAnswer) ||
      u === normalizeJapaneseInput(current.blankAnswerKana) ||
      u === normalizeJapaneseInput(current.textJa);

    const msg = ok
      ? `✅ Chuẩn xác! Đáp án: ${current.blankAnswer} (${current.blankAnswerKana})`
      : `❌ Chưa khớp. Cụm từ còn thiếu là "${current.blankAnswer}" (${current.blankAnswerKana}).`;

    setChecked({
      passed: ok,
      message: msg,
    });

    sakuraAlert.show({
      title: ok ? '🎉 Chính xác!' : '📝 Chưa khớp',
      message: `${msg}\n\nCâu đầy đủ: ${current.textJa}\n🇻🇳 ${current.meaningVi}`,
      tone: ok ? 'success' : 'error',
    });

    if (accessToken) {
      apiRequest('/progress/record', {
        method: 'POST',
        body: { skillDomain: 'listening', itemId: current.id, isCorrect: ok, activityType: 'listening_dictation' },
      }).catch(() => {});
    }
  };

  const goNext = (random = false) => {
    stopSpeaking();
    if (random && drills.length > 1) {
      let next = Math.floor(Math.random() * drills.length);
      if (next === idx % drills.length) next = (idx + 1) % drills.length;
      setIdx(next);
    } else {
      setIdx((i) => i + 1);
    }
    setInput('');
    setChecked(null);
  };

  return (
    <SakuraScreen>
      <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginBottom: 8 }}>
        Chọn cấp độ JLPT & từng bài học để luyện nghe câu dài bám sát ngữ pháp (tốc độ 0.65x → 1.2x, nghe lặp 3 lần và điền từ còn thiếu).
      </Text>

      {/* JLPT & Lesson Select Dropdowns (compact, no horizontal scroll on Web) */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <SakuraSelect
          label="Cấp độ JLPT"
          value={jlpt}
          searchable={false}
          options={JLPT_FILTERS.map((lv) => ({
            value: lv,
            label: lv === 'ALL' ? 'Tất cả JLPT' : `JLPT ${lv}`,
          }))}
          onChange={(val) => {
            setJlpt(val as typeof jlpt);
            setLessonId(null);
          }}
        />
        <SakuraSelect
          label={`Bài học (${lessonOptions.length} bài)`}
          value={lessonId === null ? 'ALL' : String(lessonId)}
          searchPlaceholder="Tìm số bài hoặc tên bài..."
          options={[
            { value: 'ALL', label: 'Mọi bài học' },
            ...lessonOptions.map((ls) => ({
              value: String(ls.id),
              label: `${ls.jlptCode} · Bài ${ls.lessonNumber}`,
              sublabel: ls.titleVi,
            })),
          ]}
          onChange={(val) => setLessonId(val === 'ALL' ? null : Number(val))}
        />
      </View>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && !current}
        emptyTitle="Chưa có bài nghe cho bộ lọc này"
        onRetry={() => refetch()}
      >
        {current && (
          <SakuraCard>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <JlptBadge level={current.jlptCode} />
                {current.lessonNumber != null && (
                  <View style={[styles.lessonPill, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}>
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textSecondary }}>
                      📘 Bài {current.lessonNumber}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={{ fontSize: 12, color: theme.textMuted, fontWeight: '700' }}>
                Bài nghe {(idx % drills.length) + 1}/{drills.length}
              </Text>
            </View>

            {current.grammarTitleJa && (
              <View style={[styles.grammarBanner, { backgroundColor: theme.secondarySoft, borderColor: theme.secondary + '55' }]}>
                <Text style={{ fontSize: 13, fontWeight: '900', color: theme.secondary }}>
                  🧩 Ngữ pháp: {current.grammarTitleJa}
                </Text>
                {current.grammarMeaningVi && (
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text, marginTop: 2 }}>
                    Ý nghĩa: {current.grammarMeaningVi}
                  </Text>
                )}
              </View>
            )}

            <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textMuted, marginTop: 12, marginBottom: 6 }}>
              Tốc độ phát âm:
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {[0.65, 0.85, 1.0, 1.2].map((sp) => (
                <SakuraChip key={sp} label={`${sp}x`} active={speed === sp} onPress={() => setSpeed(sp)} />
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <SakuraButton
                title="Nghe 1 lần"
                icon="volume-high"
                onPress={() => speakJapanese(current.textJa, { rate: speed, repeat: 1 })}
                style={{ flex: 1 }}
              />
              <SakuraButton
                title="Lặp 3 lần"
                icon="repeat"
                variant="secondary"
                onPress={() => speakJapanese(current.textJa, { rate: speed, repeat: 3 })}
                style={{ flex: 1 }}
              />
            </View>

            <View style={[styles.maskedBox, { backgroundColor: theme.bgSoft }]}>
              <FuriganaText
                textJa={current.maskedTextJa}
                readingKana=""
                showFurigana={false}
                fontSize={20}
                rubySize={11}
                textColor={theme.text}
                rubyColor={theme.primary}
                highlightParticles
                highlightPattern={current.grammarTitleJa}
              />
              <Text style={{ fontSize: 13.5, color: theme.textSecondary, textAlign: 'center', marginTop: 8 }}>
                Nghĩa gợi ý: {current.meaningVi}
              </Text>
            </View>

            <TextInput
              value={input}
              onChangeText={setInput}
              onSubmitEditing={handleCheck}
              placeholder="Điền cụm từ bạn nghe được (Kanji hoặc Hiragana)..."
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
            />

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <SakuraButton title="Kiểm tra" icon="checkmark" disabled={!input.trim()} onPress={handleCheck} style={{ flex: 1.2 }} />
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

            {checked && (
              <View
                style={[
                  styles.resBox,
                  {
                    backgroundColor: checked.passed ? theme.successSoft : theme.dangerSoft,
                    borderColor: checked.passed ? theme.success : theme.danger,
                  },
                ]}
              >
                <Text style={{ fontSize: 14, fontWeight: '800', color: theme.text, marginBottom: 6 }}>{checked.message}</Text>
                <FuriganaText
                  textJa={current.textJa}
                  readingKana={current.readingKana}
                  showFurigana={Boolean(current.readingKana)}
                  fontSize={19}
                  rubySize={11}
                  textColor={theme.primary}
                  rubyColor={theme.secondary}
                  highlightParticles
                  highlightPattern={current.grammarTitleJa}
                />
              </View>
            )}
          </SakuraCard>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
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
  maskedBox: { padding: 16, borderRadius: 14, marginTop: 14 },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15.5, marginTop: 14 },
  resBox: { padding: 12, borderRadius: 12, borderWidth: 1.5, marginTop: 14 },
});
