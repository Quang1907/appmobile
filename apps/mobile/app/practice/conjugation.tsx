import type { ConjugationCheckResult } from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChibiMascot } from '../../src/components/ChibiMascot';
import { JlptBadge, PosBadge } from '../../src/components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

const FORMS = [
  { code: 'ta', label: 'Thể た (Quá khứ)' },
  { code: 'te', label: 'Thể て (Nối câu)' },
  { code: 'nai', label: 'Thể ない (Phủ định)' },
  { code: 'masu', label: 'Thể ます (Lịch sự)' },
  { code: 'potential', label: 'Thể Khả năng' },
  { code: 'volitional', label: 'Thể Ý chí' },
  { code: 'passive', label: 'Thể Bị động' },
  { code: 'causative', label: 'Thể Sai khiến' },
  { code: 'conditional_ba', label: 'Thể Điều kiện ば' },
  { code: 'adj_adverb', label: 'Trạng từ hóa (Tính từ)' },
];

interface DrillItem {
  vocabularyId: number;
  kanji: string | null;
  hiragana: string;
  romaji: string;
  meaningVi: string;
  jlptCode: string;
  wordTypeCode: string;
  wordTypeNameVi: string;
  targetForm: string;
  targetFormNameVi: string;
  targetFormNameJa: string;
  hintVi: string | null;
}

export default function ConjugationTrainerScreen() {
  const theme = useSakuraTheme();
  const params = useLocalSearchParams<{
    jlpt?: string;
    verbGroup?: string;
    wordType?: string;
    transitivity?: string;
    topic?: string;
    title?: string;
  }>();

  const [targetForm, setTargetForm] = useState('ta');
  const [jlpt, setJlpt] = useState(params.jlpt || 'ALL');
  const [verbGroup, setVerbGroup] = useState(params.verbGroup || 'ALL');
  const [wordType, setWordType] = useState(params.wordType || 'ALL');
  const [transitivity, setTransitivity] = useState(params.transitivity || 'ALL');
  const [topic, setTopic] = useState(params.topic || 'ALL');
  const [idx, setIdx] = useState(0);
  const [answer, setAnswer] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ check: ConjugationCheckResult; xpEarned: number } | null>(null);

  useEffect(() => {
    if (params.jlpt) setJlpt(params.jlpt);
    if (params.verbGroup) setVerbGroup(params.verbGroup);
    if (params.wordType) setWordType(params.wordType);
    if (params.transitivity) setTransitivity(params.transitivity);
    if (params.topic) setTopic(params.topic);
    setIdx(0);
    setAnswer('');
    setResult(null);
  }, [params.jlpt, params.verbGroup, params.wordType, params.transitivity, params.topic]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['conjugation-drill', targetForm, jlpt, verbGroup, wordType, transitivity, topic],
    queryFn: () => {
      const qs = new URLSearchParams({ targetForm, limit: '15' });
      if (jlpt !== 'ALL') qs.set('jlpt', jlpt);
      if (verbGroup !== 'ALL') qs.set('verbGroup', verbGroup);
      if (wordType !== 'ALL') qs.set('wordType', wordType);
      if (transitivity !== 'ALL') qs.set('transitivity', transitivity);
      if (topic !== 'ALL') qs.set('topic', topic);
      return apiRequest<{ drills: DrillItem[] }>(`/conjugation/drill?${qs.toString()}`);
    },
  });

  const drills = data?.drills ?? [];
  const current = drills[idx % Math.max(1, drills.length)];

  const resetProgress = () => {
    setIdx(0);
    setAnswer('');
    setResult(null);
  };

  const handleCheck = async () => {
    if (!current || !answer.trim()) return;
    setChecking(true);
    try {
      const res = await apiRequest<{ check: ConjugationCheckResult; xpEarned: number }>('/conjugation/check', {
        method: 'POST',
        body: {
          vocabularyId: current.vocabularyId,
          targetForm: current.targetForm,
          userAnswer: answer.trim(),
        },
      });
      setResult(res);
    } finally {
      setChecking(false);
    }
  };

  const nextWord = () => {
    setIdx((i) => i + 1);
    setAnswer('');
    setResult(null);
  };

  return (
    <SakuraScreen>
      <ChibiMascot
        mood={result?.check.isCorrect ? 'cheer' : 'sensei'}
        size={64}
        message={
          result
            ? result.check.explanationVi
            : params.title
              ? `Đang luyện chia thể cho: ${params.title}. Tự gõ dạng chia thể để hệ thống chấm và giải thích quy tắc!`
              : 'Chọn thể cần luyện, nhóm động từ (1, 2, 3), tính từ い/な hoặc Tự/Tha động từ để luyện chia thể chuẩn xác!'
        }
      />

      <SakuraCard style={{ marginTop: 12, padding: 12 }}>
        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textMuted, marginBottom: 6 }}>Chọn thể chia:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {FORMS.map((f) => (
            <SakuraChip
              key={f.code}
              label={f.label}
              active={targetForm === f.code}
              onPress={() => {
                setTargetForm(f.code);
                resetProgress();
              }}
            />
          ))}
        </ScrollView>

        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textMuted, marginTop: 6, marginBottom: 6 }}>
          Nhóm động từ & Loại từ:
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {[
            { k: 'ALL', l: 'Tất cả ĐT' },
            { k: '1', l: 'Nhóm 1 (五段)' },
            { k: '2', l: 'Nhóm 2 (一段)' },
            { k: '3', l: 'Nhóm 3 (する/来る)' },
          ].map((g) => (
            <SakuraChip
              key={g.k}
              label={g.l}
              color={theme.secondary}
              active={verbGroup === g.k && wordType === 'ALL'}
              onPress={() => {
                setVerbGroup(g.k);
                setWordType('ALL');
                resetProgress();
              }}
            />
          ))}
          {[
            { k: 'adj_i', l: 'Tính từ い' },
            { k: 'adj_na', l: 'Tính từ な' },
          ].map((wt) => (
            <SakuraChip
              key={wt.k}
              label={wt.l}
              color={theme.success}
              active={wordType === wt.k}
              onPress={() => {
                setWordType(wt.k);
                setVerbGroup('ALL');
                setTransitivity('ALL');
                if (['masu', 'potential', 'volitional', 'passive', 'causative'].includes(targetForm)) {
                  setTargetForm('ta');
                }
                resetProgress();
              }}
            />
          ))}
        </ScrollView>

        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textMuted, marginTop: 6, marginBottom: 6 }}>
          Cấp độ JLPT & Tự/Tha động từ:
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'].map((lvl) => (
            <SakuraChip
              key={lvl}
              label={lvl === 'ALL' ? 'Mọi JLPT' : lvl}
              active={jlpt === lvl}
              onPress={() => {
                setJlpt(lvl);
                resetProgress();
              }}
            />
          ))}
          {[
            { k: 'ALL', l: 'Mọi Tự/Tha' },
            { k: 'transitive', l: 'Tha ĐT (他動詞)' },
            { k: 'intransitive', l: 'Tự ĐT (自動詞)' },
          ].map((tr) => (
            <SakuraChip
              key={tr.k}
              label={tr.l}
              color={theme.sky}
              active={transitivity === tr.k}
              onPress={() => {
                setTransitivity(tr.k);
                resetProgress();
              }}
            />
          ))}
        </ScrollView>
      </SakuraCard>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && !current}
        emptyTitle="Không có từ phù hợp bộ lọc chia thể"
        emptySubtitle="Hãy thử mở rộng cấp độ JLPT hoặc chọn thể chia phù hợp với loại từ."
        onRetry={() => refetch()}
      >
        {current && (
          <SakuraCard style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <JlptBadge level={current.jlptCode} />
                <PosBadge wordTypeCode={current.wordTypeCode} short />
              </View>
              <SpeakButton text={current.kanji || current.hiragana} size="sm" />
            </View>

            <Text style={[styles.bigWord, { color: theme.text }]}>{current.kanji || current.hiragana}</Text>
            <Text style={{ fontSize: 16, fontWeight: '700', color: theme.primary, textAlign: 'center' }}>
              {current.hiragana} · {current.meaningVi}
            </Text>

            <View style={[styles.promptPill, { backgroundColor: theme.secondarySoft }]}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.secondary }}>
                Hãy chia sang: {current.targetFormNameVi} ({current.targetFormNameJa})
              </Text>
            </View>

            <TextInput
              value={answer}
              onChangeText={setAnswer}
              onSubmitEditing={handleCheck}
              placeholder="Gõ Kanji, Hiragana hoặc Romaji..."
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <SakuraButton title="Kiểm tra" icon="checkmark" loading={checking} disabled={!answer.trim()} onPress={handleCheck} style={{ flex: 1 }} />
              <SakuraButton title="Từ tiếp theo" icon="arrow-forward" variant="outline" onPress={nextWord} style={{ flex: 1 }} />
            </View>

            {result && (
              <View
                style={[
                  styles.resBox,
                  {
                    backgroundColor: result.check.isCorrect ? theme.successSoft : theme.dangerSoft,
                    borderColor: result.check.isCorrect ? theme.success : theme.danger,
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text }}>
                    {result.check.isCorrect ? `✅ Chính xác! ${result.xpEarned ? `(+${result.xpEarned} XP)` : ''}` : '❌ Chưa đúng'}
                  </Text>
                  <SpeakButton text={result.check.expectedKanji} label="Nghe đáp án" size="sm" />
                </View>
                <Text style={{ fontSize: 18, fontWeight: '900', color: theme.primary, marginTop: 6 }}>
                  Đáp án: {result.check.expectedKanji} ({result.check.expectedKana})
                </Text>
                <View style={{ marginTop: 8, gap: 4 }}>
                  {result.check.ruleStepsVi.map((s, i) => (
                    <Text key={i} style={{ fontSize: 12.5, color: theme.text }}>{s}</Text>
                  ))}
                </View>
              </View>
            )}
          </SakuraCard>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  bigWord: { fontSize: 38, fontWeight: '900', textAlign: 'center', marginTop: 14 },
  promptPill: { padding: 10, borderRadius: 12, marginTop: 14, alignItems: 'center' },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginTop: 12 },
  resBox: { padding: 14, borderRadius: 14, borderWidth: 1.5, marginTop: 14 },
});
