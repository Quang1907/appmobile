import { Ionicons } from '@expo/vector-icons';
import {
  getFormMetadata,
  type ConjugationCheckResult,
  type ConjugationFormCode,
} from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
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

interface FormOption {
  code: ConjugationFormCode;
  label: string;
}

const VERB_FORMS: FormOption[] = [
  { code: 'ta', label: 'Thể た (Quá khứ)' },
  { code: 'te', label: 'Thể て (Nối câu)' },
  { code: 'nai', label: 'Thể ない (Phủ định)' },
  { code: 'masu', label: 'Thể ます (Lịch sự)' },
  { code: 'potential', label: 'Thể Khả năng' },
  { code: 'volitional', label: 'Thể Ý chí' },
  { code: 'passive', label: 'Thể Bị động' },
  { code: 'causative', label: 'Thể Sai khiến' },
  { code: 'conditional_ba', label: 'Điều kiện ば' },
];

const ADJ_I_FORMS: FormOption[] = [
  { code: 'ta', label: 'Quá khứ (～かった)' },
  { code: 'te', label: 'Thể て (～くて)' },
  { code: 'nai', label: 'Phủ định (～くない)' },
  { code: 'nakatta', label: 'Quá khứ PĐ (～くなかった)' },
  { code: 'conditional_ba', label: 'Điều kiện ば (～ければ)' },
  { code: 'conditional_tara', label: 'Điều kiện たら (～かったら)' },
  { code: 'adj_adverb', label: 'Trạng từ (～く)' },
];

const ADJ_NA_FORMS: FormOption[] = [
  { code: 'ta', label: 'Quá khứ (～だった)' },
  { code: 'te', label: 'Thể て (～で)' },
  { code: 'nai', label: 'Phủ định (～ではない)' },
  { code: 'nakatta', label: 'Quá khứ PĐ (～ではなかった)' },
  { code: 'conditional_ba', label: 'Điều kiện ば (～なら)' },
  { code: 'conditional_tara', label: 'Điều kiện たら (～だったら)' },
  { code: 'adj_adverb', label: 'Trạng từ (～に)' },
  { code: 'adj_na_modifier', label: 'Bổ nghĩa DT (～な)' },
];

function getApplicableForms(wordTypeCode?: string): FormOption[] {
  if (wordTypeCode === 'adj_i') return ADJ_I_FORMS;
  if (wordTypeCode === 'adj_na') return ADJ_NA_FORMS;
  return VERB_FORMS;
}

/** Fisher-Yates shuffle guaranteeing a genuinely random, non-sequential order without duplicates */
function shuffleForms(forms: FormOption[]): ConjugationFormCode[] {
  const arr = forms.map((f) => f.code);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  // Avoid accidentally returning the exact sequential order when pool has > 2 items
  if (arr.length > 2 && arr.every((code, idx) => code === forms[idx]?.code)) {
    [arr[0], arr[1]] = [arr[1]!, arr[0]!];
  }
  return arr;
}

interface DrillItem {
  vocabularyId: number;
  kanji: string | null;
  hiragana: string;
  romaji: string;
  meaningVi: string;
  jlptCode: string;
  wordTypeCode: string;
  wordTypeNameVi: string;
  hintVi: string | null;
}

interface CompletedFormEntry {
  isCorrect: boolean;
  expectedKanji: string;
  expectedKana: string;
  order: number;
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

  const [jlpt, setJlpt] = useState(params.jlpt || 'ALL');
  const [verbGroup, setVerbGroup] = useState(params.verbGroup || 'ALL');
  const [wordType, setWordType] = useState(params.wordType || 'ALL');
  const [transitivity, setTransitivity] = useState(params.transitivity || 'ALL');
  const [topic, setTopic] = useState(params.topic || 'ALL');
  const [idx, setIdx] = useState(0);
  const [wordNonce, setWordNonce] = useState(0);

  // Per-word random non-repeating form progression state
  const [formQueue, setFormQueue] = useState<ConjugationFormCode[]>([]);
  const [activeFormCode, setActiveFormCode] = useState<ConjugationFormCode>('ta');
  const [completedForms, setCompletedForms] = useState<Record<string, CompletedFormEntry>>({});

  const [answer, setAnswer] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ check: ConjugationCheckResult; xpEarned: number } | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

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

  // Fetch a rich pool of words matching the selected filters once (no refetch needed between forms of the same word)
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['conjugation-drill-pool', jlpt, verbGroup, wordType, transitivity, topic],
    queryFn: () => {
      const qs = new URLSearchParams({ targetForm: 'ta', limit: '25' });
      if (jlpt !== 'ALL') qs.set('jlpt', jlpt);
      if (verbGroup !== 'ALL') qs.set('verbGroup', verbGroup);
      if (wordType !== 'ALL') qs.set('wordType', wordType);
      if (transitivity !== 'ALL') qs.set('transitivity', transitivity);
      if (topic !== 'ALL') qs.set('topic', topic);
      return apiRequest<{ drills: DrillItem[] }>(`/conjugation/drill?${qs.toString()}`);
    },
  });

  const drills = data?.drills ?? [];
  const current = drills.length > 0 ? drills[idx % drills.length] : undefined;

  const applicableForms = useMemo(
    () => getApplicableForms(current?.wordTypeCode ?? (wordType !== 'ALL' ? wordType : undefined)),
    [current?.wordTypeCode, wordType]
  );

  // Initialize a fresh shuffled non-repeating form queue whenever the active vocabulary word changes
  useEffect(() => {
    if (!current) return;
    const pool = getApplicableForms(current.wordTypeCode);
    const shuffled = shuffleForms(pool);
    setFormQueue(shuffled);
    setActiveFormCode(shuffled[0] ?? pool[0]?.code ?? 'ta');
    setCompletedForms({});
    setAnswer('');
    setResult(null);
  }, [current?.vocabularyId, current?.wordTypeCode, idx, wordNonce]);

  const effectiveActiveFormCode: ConjugationFormCode = useMemo(() => {
    if (applicableForms.some((f) => f.code === activeFormCode)) return activeFormCode;
    return formQueue[0] ?? applicableForms[0]?.code ?? 'ta';
  }, [applicableForms, activeFormCode, formQueue]);

  const completedCount = Object.keys(completedForms).length;
  const totalFormCount = formQueue.length > 0 ? formQueue.length : applicableForms.length;
  const remainingForms = useMemo(
    () => formQueue.filter((code) => !completedForms[code]),
    [formQueue, completedForms]
  );
  const allFormsDoneForWord = formQueue.length > 0 && remainingForms.length === 0;
  const correctFormsCount = useMemo(
    () => Object.values(completedForms).filter((v) => v.isCorrect).length,
    [completedForms]
  );

  const activeFormMeta = useMemo(() => getFormMetadata(effectiveActiveFormCode), [effectiveActiveFormCode]);

  const resetFilterSession = () => {
    setIdx(0);
    setWordNonce((n) => n + 1);
    setAnswer('');
    setResult(null);
  };

  const handleCheck = async () => {
    if (!current || !answer.trim() || checking) return;
    setChecking(true);
    try {
      const res = await apiRequest<{ check: ConjugationCheckResult; xpEarned: number }>('/conjugation/check', {
        method: 'POST',
        body: {
          vocabularyId: current.vocabularyId,
          targetForm: effectiveActiveFormCode,
          userAnswer: answer.trim(),
        },
      });
      setResult(res);
      setCompletedForms((prev) => ({
        ...prev,
        [effectiveActiveFormCode]: {
          isCorrect: res.check.isCorrect,
          expectedKanji: res.check.expectedKanji,
          expectedKana: res.check.expectedKana,
          order: prev[effectiveActiveFormCode]?.order ?? Object.keys(prev).length + 1,
        },
      }));
    } finally {
      setChecking(false);
    }
  };

  // Pick next random uncompleted form for THIS SAME vocabulary word (never repeating!)
  const handleNextRandomForm = () => {
    const unvisited = formQueue.filter((code) => !completedForms[code] && code !== effectiveActiveFormCode);
    if (unvisited.length > 0) {
      const nextRandom = unvisited[Math.floor(Math.random() * unvisited.length)]!;
      setActiveFormCode(nextRandom);
      setAnswer('');
      setResult(null);
      setTimeout(() => inputRef.current?.focus(), 60);
      return;
    }
    // Check if any remaining unvisited (e.g. if user hasn't checked effectiveActiveFormCode yet)
    const fallbackUnvisited = formQueue.filter((code) => !completedForms[code]);
    if (fallbackUnvisited.length > 0) {
      setActiveFormCode(fallbackUnvisited[0]!);
      setAnswer('');
      setResult(null);
      return;
    }
    // All forms done for this word -> advance to the next vocabulary word
    handleNextWord();
  };

  const handleNextWord = () => {
    if (drills.length <= 1) {
      refetch();
      setWordNonce((n) => n + 1);
    } else {
      setIdx((i) => i + 1);
    }
    setAnswer('');
    setResult(null);
  };

  const handleSubmitInput = () => {
    if (result) {
      if (allFormsDoneForWord) handleNextWord();
      else handleNextRandomForm();
    } else {
      handleCheck();
    }
  };

  const progressPct = totalFormCount > 0 ? Math.round((completedCount / totalFormCount) * 100) : 0;

  return (
    <SakuraScreen>
      <ChibiMascot
        mood={
          allFormsDoneForWord
            ? 'celebrate'
            : result?.check.isCorrect
              ? 'cheer'
              : 'sensei'
        }
        size={64}
        message={
          allFormsDoneForWord && current
            ? `Tuyệt vời! Bạn đã luyện hết ${totalFormCount}/${totalFormCount} thể (đúng ${correctFormsCount}/${totalFormCount}) cho từ 「${current.kanji || current.hiragana}」 mà không lặp lại thể nào!`
            : result
              ? result.check.explanationVi
              : params.title
                ? `Đang luyện chia thể cho: ${params.title}. Mỗi từ sẽ đi qua lần lượt toàn bộ các thể theo thứ tự ngẫu nhiên không lặp lại!`
                : 'Mỗi từ vựng sẽ tự động chuyển qua các thể ngẫu nhiên sau khi bạn kiểm tra, đảm bảo không lặp lại thể trong cùng một từ!'
        }
      />

      {/* Filter Bar (Verb Group / Adjective Type / JLPT / Transitivity) */}
      <SakuraCard style={{ marginTop: 12, padding: 12 }}>
        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textMuted, marginBottom: 6 }}>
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
                resetFilterSession();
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
                resetFilterSession();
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
                resetFilterSession();
              }}
            />
          ))}
          {wordType === 'ALL' &&
            [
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
                  resetFilterSession();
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
        emptySubtitle="Hãy thử mở rộng cấp độ JLPT hoặc chọn nhóm từ khác."
        onRetry={() => refetch()}
      >
        {current && (
          <>
            {/* Chọn thể chia: hiển thị tiến độ các thể của từ hiện tại (ngẫu nhiên không lặp) */}
            <SakuraCard style={{ marginTop: 12, padding: 12 }}>
              <View style={styles.formHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '900', color: theme.text }}>
                    🔀 Chọn thể chia (Ngẫu nhiên không lặp trong 1 từ)
                  </Text>
                  <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 2 }}>
                    Từ hiện tại: <Text style={{ fontWeight: '800', color: theme.primary }}>{current.kanji || current.hiragana}</Text> · Đã kiểm tra{' '}
                    <Text style={{ fontWeight: '800', color: theme.secondary }}>{completedCount}/{totalFormCount}</Text> thể
                    {remainingForms.length > 0 ? ` · Còn ${remainingForms.length} thể` : ' · Hoàn tất!'}
                  </Text>
                </View>
                <View style={[styles.pctBadge, { backgroundColor: allFormsDoneForWord ? theme.successSoft : theme.primarySoft }]}>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: allFormsDoneForWord ? theme.success : theme.primary }}>
                    {progressPct}%
                  </Text>
                </View>
              </View>

              <View style={[styles.progressTrack, { backgroundColor: theme.bgSoft }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: allFormsDoneForWord ? theme.success : theme.primary,
                      width: `${Math.max(completedCount > 0 ? 6 : 0, progressPct)}%`,
                    },
                  ]}
                />
              </View>

              <View style={styles.formChipsWrap}>
                {applicableForms.map((f) => {
                  const done = completedForms[f.code];
                  const isActive = effectiveActiveFormCode === f.code && !allFormsDoneForWord;
                  let bg = theme.bgSoft;
                  let border = theme.border;
                  let txtColor = theme.textSecondary;
                  let iconName: keyof typeof Ionicons.glyphMap = 'ellipse-outline';

                  if (isActive) {
                    bg = theme.primary;
                    border = theme.primary;
                    txtColor = '#FFFFFF';
                    iconName = 'play';
                  } else if (done?.isCorrect) {
                    bg = theme.successSoft;
                    border = theme.success;
                    txtColor = theme.success;
                    iconName = 'checkmark-circle';
                  } else if (done && !done.isCorrect) {
                    bg = theme.dangerSoft;
                    border = theme.danger;
                    txtColor = theme.danger;
                    iconName = 'close-circle';
                  }

                  return (
                    <View
                      key={f.code}
                      style={[
                        styles.formPill,
                        {
                          backgroundColor: bg,
                          borderColor: border,
                          opacity: done && !isActive ? 0.9 : 1,
                        },
                      ]}
                    >
                      <Ionicons name={iconName} size={13} color={txtColor} />
                      <Text style={{ fontSize: 12, fontWeight: isActive ? '900' : '700', color: txtColor }}>
                        {f.label}
                      </Text>
                      {done && !isActive && (
                        <Text style={{ fontSize: 10.5, fontWeight: '800', color: txtColor }}>
                          #{done.order}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </View>
            </SakuraCard>

            {/* Main Drill Card */}
            <SakuraCard style={{ marginTop: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <JlptBadge level={current.jlptCode} />
                  <PosBadge wordTypeCode={current.wordTypeCode} short />
                  <View style={[styles.wordStepPill, { backgroundColor: theme.bgSoft }]}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: theme.textMuted }}>
                      Từ {(idx % drills.length) + 1}/{drills.length}
                    </Text>
                  </View>
                </View>
                <SpeakButton text={current.kanji || current.hiragana} size="sm" />
              </View>

              <Text style={[styles.bigWord, { color: theme.text }]}>{current.kanji || current.hiragana}</Text>
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.primary, textAlign: 'center' }}>
                {current.hiragana} · {current.meaningVi}
              </Text>

              {allFormsDoneForWord ? (
                <View style={[styles.wordDoneBox, { backgroundColor: theme.successSoft, borderColor: theme.success }]}>
                  <Text style={{ fontSize: 16, fontWeight: '900', color: theme.success, textAlign: 'center' }}>
                    🎉 Hoàn thành đủ {totalFormCount}/{totalFormCount} thể cho 「{current.kanji || current.hiragana}」!
                  </Text>
                  <Text style={{ fontSize: 13, color: theme.textSecondary, textAlign: 'center', marginTop: 4 }}>
                    Kết quả: Đúng {correctFormsCount}/{totalFormCount} thể. Sẵn sàng chinh phục từ tiếp theo!
                  </Text>
                  <SakuraButton
                    title="Sang từ vựng tiếp theo →"
                    icon="arrow-forward-circle"
                    onPress={handleNextWord}
                    style={{ marginTop: 12 }}
                  />
                </View>
              ) : (
                <>
                  <View style={[styles.promptPill, { backgroundColor: theme.secondarySoft }]}>
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textMuted }}>
                      THỂ NGẪU NHIÊN #{Math.min(completedCount + (result ? 0 : 1), totalFormCount)} / {totalFormCount}
                    </Text>
                    <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.secondary, marginTop: 2 }}>
                      Hãy chia sang: {activeFormMeta.nameVi} ({activeFormMeta.nameJa})
                    </Text>
                  </View>

                  <TextInput
                    ref={inputRef}
                    value={answer}
                    onChangeText={setAnswer}
                    onSubmitEditing={handleSubmitInput}
                    editable={!result}
                    placeholder="Gõ Kanji, Hiragana hoặc Romaji..."
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: result ? theme.bgSoft : theme.inputBg,
                        borderColor: theme.borderStrong,
                        color: theme.text,
                      },
                    ]}
                  />

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                    {!result ? (
                      <>
                        <SakuraButton
                          title="Kiểm tra"
                          icon="checkmark-circle"
                          loading={checking}
                          disabled={!answer.trim()}
                          onPress={handleCheck}
                          style={{ flex: 1.4 }}
                        />
                        <SakuraButton
                          title="Đổi từ khác"
                          icon="swap-horizontal"
                          variant="outline"
                          onPress={handleNextWord}
                          style={{ flex: 1 }}
                        />
                      </>
                    ) : (
                      <>
                        <SakuraButton
                          title={`Thể ngẫu nhiên tiếp (còn ${remainingForms.length}) →`}
                          icon="shuffle"
                          onPress={handleNextRandomForm}
                          style={{ flex: 1.5 }}
                        />
                        <SakuraButton
                          title="Từ tiếp"
                          icon="arrow-forward"
                          variant="outline"
                          onPress={handleNextWord}
                          style={{ flex: 0.9 }}
                        />
                      </>
                    )}
                  </View>
                </>
              )}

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
                      {result.check.isCorrect
                        ? `✅ Chính xác! ${result.xpEarned ? `(+${result.xpEarned} XP)` : ''}`
                        : '❌ Chưa đúng'}
                    </Text>
                    <SpeakButton text={result.check.expectedKanji} label="Nghe đáp án" size="sm" />
                  </View>
                  <Text style={{ fontSize: 18, fontWeight: '900', color: theme.primary, marginTop: 6 }}>
                    Đáp án: {result.check.expectedKanji} ({result.check.expectedKana})
                  </Text>
                  <View style={{ marginTop: 8, gap: 4 }}>
                    {result.check.ruleStepsVi.map((s, i) => (
                      <Text key={i} style={{ fontSize: 12.5, color: theme.text }}>
                        {s}
                      </Text>
                    ))}
                  </View>
                </View>
              )}
            </SakuraCard>
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  formHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pctBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 8, marginBottom: 10 },
  progressFill: { height: '100%', borderRadius: 3 },
  formChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  formPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  wordStepPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  bigWord: { fontSize: 38, fontWeight: '900', textAlign: 'center', marginTop: 14 },
  promptPill: { padding: 11, borderRadius: 12, marginTop: 14, alignItems: 'center' },
  wordDoneBox: { padding: 14, borderRadius: 14, borderWidth: 1.5, marginTop: 14 },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginTop: 12 },
  resBox: { padding: 14, borderRadius: 14, borderWidth: 1.5, marginTop: 14 },
});
