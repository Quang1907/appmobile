import { Ionicons } from '@expo/vector-icons';
import type { ReasoningAnalysisResult, ReasoningVerdict } from '@sakura/shared';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSakuraTheme } from '../../../theme/sakuraTheme';
import { ChibiMascot } from '../../../components/ChibiMascot';
import { SakuraButton, SakuraCard, SpeakButton } from '../../../components/SakuraPrimitives';

function getVerdictStyle(verdict: ReasoningVerdict, theme: ReturnType<typeof useSakuraTheme>) {
  switch (verdict) {
    case 'CORRECT':
      return { color: theme.success, bg: theme.successSoft, icon: 'checkmark-circle' as const, mood: 'celebrate' as const };
    case 'GRAMMAR_ERROR':
      return { color: theme.danger, bg: theme.dangerSoft, icon: 'close-circle' as const, mood: 'sensei' as const };
    case 'SEMANTIC_ERROR':
      return { color: theme.warning, bg: theme.warningSoft, icon: 'alert-circle' as const, mood: 'sensei' as const };
    case 'UNNATURAL':
      return { color: theme.warning, bg: theme.warningSoft, icon: 'swap-horizontal' as const, mood: 'guide' as const };
    case 'CONTEXT_DEPENDENT':
    case 'AMBIGUOUS':
      return { color: theme.secondary, bg: theme.secondarySoft, icon: 'help-circle' as const, mood: 'guide' as const };
    default:
      return { color: theme.textMuted, bg: theme.bgSoft, icon: 'information-circle' as const, mood: 'guide' as const };
  }
}

function ScoreBar({ label, value, color }: { label: string; value: number; color: string }) {
  const theme = useSakuraTheme();
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <View style={{ flex: 1, minWidth: 130 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>{label}</Text>
        <Text style={{ fontSize: 12, fontWeight: '900', color }}>{clamped}%</Text>
      </View>
      <View style={[styles.barTrack, { backgroundColor: theme.bgSoft }]}>
        <View style={[styles.barFill, { width: `${clamped}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function ReasoningAnalysisView({
  result,
  onPracticeAgain,
  onUseSentence,
}: {
  result: ReasoningAnalysisResult;
  onPracticeAgain?: () => void;
  onUseSentence?: (sentence: string) => void;
}) {
  const theme = useSakuraTheme();
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const vStyle = getVerdictStyle(result.verdict, theme);

  return (
    <Animated.View entering={FadeInDown.duration(260)} style={{ gap: 12, marginTop: 14 }}>
      {/* Verdict banner with Chibi */}
      <ChibiMascot
        mood={vStyle.mood}
        size={60}
        message={`${result.verdictLabelVi} — Độ chắc chắn ${result.scores.confidence}% (${result.processingTimeMs} ms · ${result.dataProvenance.dictionaryTokens} từ khớp từ điển thật).`}
      />

      {/* A & B: Original sentence + Vietnamese translation */}
      <SakuraCard style={{ borderColor: vStyle.color, borderWidth: 1.5 }}>
        <View style={styles.cardTopRow}>
          <View style={[styles.verdictPill, { backgroundColor: vStyle.bg }]}>
            <Ionicons name={vStyle.icon} size={14} color={vStyle.color} />
            <Text style={{ fontSize: 11.5, fontWeight: '900', color: vStyle.color }}>{result.verdict}</Text>
          </View>
          <SpeakButton text={result.originalSentence} label="Nghe" size="sm" />
        </View>
        <Text style={[styles.sectionTag, { color: theme.primary }]}>A. CÂU GỐC</Text>
        <Text style={{ fontSize: 21, fontWeight: '900', color: theme.text, marginTop: 2 }}>
          {result.originalSentence}
        </Text>
        <Text style={[styles.sectionTag, { color: theme.secondary, marginTop: 10 }]}>B. BẢN DỊCH / Ý CHÍNH TIẾNG VIỆT</Text>
        <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text, marginTop: 2 }}>
          {result.translationVi || 'Chưa đủ thông tin để dịch.'}
        </Text>
      </SakuraCard>

      {/* F: Evaluation scores */}
      <SakuraCard>
        <Text style={[styles.sectionTag, { color: theme.primary, marginBottom: 8 }]}>F. ĐÁNH GIÁ TỔNG HỢP</Text>
        <View style={styles.scoreGrid}>
          <ScoreBar label="Đúng ngữ pháp" value={result.scores.grammar} color={theme.sky} />
          <ScoreBar label="Đúng ngữ nghĩa" value={result.scores.semantic} color={theme.secondary} />
          <ScoreBar label="Độ tự nhiên" value={result.scores.naturalness} color={theme.primary} />
          <ScoreBar label="Mức chắc chắn" value={result.scores.confidence} color={theme.success} />
        </View>
        <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 8 }}>
          Phong cách: <Text style={{ fontWeight: '800', color: theme.text }}>{result.naturalness.registerLabelVi}</Text>
          {' · '}Bằng chứng xác thực: {result.dataProvenance.verifiedRuleChecks} | AI suy luận: {result.dataProvenance.aiInferredChecks}
        </Text>
      </SakuraCard>

      {/* C: Lexical Token Breakdown */}
      {result.tokens.length > 0 && (
        <SakuraCard>
          <Text style={[styles.sectionTag, { color: theme.primary, marginBottom: 8 }]}>
            C. PHÂN TÍCH TỪNG TỪ ({result.tokens.length} ĐƠN VỊ)
          </Text>
          <View style={styles.tokenGrid}>
            {result.tokens
              .filter((t) => t.wordTypeCode !== 'punctuation')
              .map((tk, idx) => (
                <View
                  key={`${tk.surface}-${idx}`}
                  style={[styles.tokenCard, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5, flexWrap: 'wrap' }}>
                    <Text style={{ fontSize: 16, fontWeight: '900', color: theme.text }}>{tk.surface}</Text>
                    <Text style={{ fontSize: 11.5, color: theme.primary, fontWeight: '700' }}>({tk.hiragana})</Text>
                    {tk.verbGroupNumber && (
                      <View style={[styles.miniPill, { backgroundColor: theme.secondarySoft }]}>
                        <Text style={{ fontSize: 9.5, fontWeight: '800', color: theme.secondary }}>
                          Nhóm {tk.verbGroupNumber}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text, marginTop: 2 }}>{tk.meaningVi}</Text>
                  <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 2 }}>
                    {tk.wordTypeLabelVi}
                    {tk.conjugationLabelVi ? ` · ${tk.conjugationLabelVi}` : ''}
                  </Text>
                  {(tk.nounCategory || tk.verbCategory) && (
                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: theme.secondary, marginTop: 2 }}>
                      Ngữ nghĩa: {tk.nounCategory || tk.verbCategory}
                      {tk.nounSubtype && tk.nounSubtype !== 'NONE' ? ` / ${tk.nounSubtype}` : ''}
                    </Text>
                  )}
                  <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 2 }}>Vai trò: {tk.roleInSentenceVi}</Text>
                </View>
              ))}
          </View>
        </SakuraCard>
      )}

      {/* D: Grammar Analysis */}
      <SakuraCard>
        <Text style={[styles.sectionTag, { color: theme.sky, marginBottom: 6 }]}>D. PHÂN TÍCH NGỮ PHÁP</Text>
        <View style={styles.metaWrap}>
          {result.grammar.topic && <Text style={[styles.metaTag, { backgroundColor: theme.bgSoft, color: theme.text }]}>Chủ đề: {result.grammar.topic}</Text>}
          {result.grammar.subject && <Text style={[styles.metaTag, { backgroundColor: theme.bgSoft, color: theme.text }]}>Chủ ngữ: {result.grammar.subject}</Text>}
          {result.grammar.objects.length > 0 && <Text style={[styles.metaTag, { backgroundColor: theme.bgSoft, color: theme.text }]}>Tân ngữ: {result.grammar.objects.join(', ')}</Text>}
          {result.grammar.predicate && <Text style={[styles.metaTag, { backgroundColor: theme.bgSoft, color: theme.text }]}>Vị ngữ: {result.grammar.predicate}</Text>}
          <Text style={[styles.metaTag, { backgroundColor: theme.skySoft, color: theme.sky }]}>
            Thì: {result.grammar.tense === 'past' ? 'Quá khứ' : result.grammar.tense === 'ongoing' ? 'Tiếp diễn' : 'Hiện tại/Tương lai'}
          </Text>
          <Text style={[styles.metaTag, { backgroundColor: theme.primarySoft, color: theme.primary }]}>
            {result.grammar.polarity === 'negative' ? 'Phủ định' : 'Khẳng định'}
          </Text>
        </View>
        {result.grammar.detectedPatterns.length > 0 && (
          <View style={{ marginTop: 8, gap: 4 }}>
            {result.grammar.detectedPatterns.map((p, i) => (
              <Text key={i} style={{ fontSize: 12.5, color: theme.textSecondary, lineHeight: 18 }}>
                • <Text style={{ fontWeight: '900', color: theme.text }}>[{p.jlptCode}] {p.titleJa}</Text> — {p.meaningVi} ({p.noteVi})
              </Text>
            ))}
          </View>
        )}
        {result.grammar.findings.length > 0 && (
          <View style={{ marginTop: 8, gap: 6 }}>
            {result.grammar.findings.map((f, i) => (
              <View key={i} style={[styles.callout, { backgroundColor: f.severity === 'error' ? theme.dangerSoft : theme.warningSoft, borderColor: f.severity === 'error' ? theme.danger : theme.warning }]}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.text }}>⚠️ {f.messageVi}</Text>
                {f.ruleExplanationVi && (
                  <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 3, lineHeight: 18 }}>
                    {f.ruleExplanationVi}
                  </Text>
                )}
              </View>
            ))}
          </View>
        )}
      </SakuraCard>

      {/* E: Semantic Compatibility & Context Hypotheses */}
      <SakuraCard>
        <Text style={[styles.sectionTag, { color: theme.secondary, marginBottom: 6 }]}>E. PHÂN TÍCH NGỮ NGHĨA & NGỮ CẢNH</Text>
        <Text style={{ fontSize: 13, fontWeight: '700', color: theme.text, lineHeight: 19 }}>
          {result.semantics.relationSummaryVi}
        </Text>
        {result.semantics.matchedIdioms.map((idm, i) => (
          <View key={i} style={[styles.callout, { backgroundColor: theme.successSoft, borderColor: theme.success, marginTop: 8 }]}>
            <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.success }}>
              ✨ Nghĩa bóng / Cách diễn đạt đặc biệt: {idm.expressionJa}
            </Text>
            <Text style={{ fontSize: 12.5, color: theme.text, marginTop: 2 }}>{idm.figurativeMeaningVi}</Text>
            {idm.nuanceVi && <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 2 }}>{idm.nuanceVi}</Text>}
          </View>
        ))}
        {result.semantics.anomalies.map((an, i) => (
          <View
            key={i}
            style={[
              styles.callout,
              {
                marginTop: 8,
                backgroundColor: an.severity === 'error' ? theme.dangerSoft : an.severity === 'warning' ? theme.warningSoft : theme.skySoft,
                borderColor: an.severity === 'error' ? theme.danger : an.severity === 'warning' ? theme.warning : theme.sky,
              },
            ]}
          >
            <Text style={{ fontSize: 12.5, color: theme.text, lineHeight: 18 }}>
              {an.severity === 'info' ? 'ℹ️' : '⚠️'} {an.explanationVi}
            </Text>
          </View>
        ))}
        {result.context.hypotheses.length > 0 && (
          <View style={{ marginTop: 10, gap: 5 }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textSecondary }}>Giả thuyết cách hiểu & mức tin cậy:</Text>
            {result.context.hypotheses.map((h, i) => (
              <Text key={i} style={{ fontSize: 12.5, color: theme.text, lineHeight: 18 }}>
                • <Text style={{ fontWeight: '800', color: theme.secondary }}>{h.confidence}%</Text> — {h.labelVi}: {h.interpretationVi}
              </Text>
            ))}
          </View>
        )}
      </SakuraCard>

      {/* G: Suggested Corrections with side-by-side meaning differences */}
      {result.suggestedCorrections.length > 0 && (
        <SakuraCard style={{ borderColor: theme.success }}>
          <Text style={[styles.sectionTag, { color: theme.success, marginBottom: 6 }]}>G. CÂU ĐỀ XUẤT SỬA THEO Ý ĐỊNH</Text>
          {result.comparisonVi && (
            <View style={[styles.callout, { backgroundColor: theme.bgSoft, borderColor: theme.borderStrong, marginBottom: 8 }]}>
              <Text style={{ fontSize: 12.5, color: theme.text, lineHeight: 19 }}>{result.comparisonVi}</Text>
            </View>
          )}
          <View style={{ gap: 8 }}>
            {result.suggestedCorrections.map((sc, i) => (
              <View key={i} style={[styles.correctionCard, { backgroundColor: theme.successSoft, borderColor: theme.success }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16.5, fontWeight: '900', color: theme.text }}>{sc.sentenceJa}</Text>
                    <Text style={{ fontSize: 12, color: theme.primary, marginTop: 1 }}>{sc.readingKana}</Text>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: theme.text, marginTop: 3 }}>{sc.meaningVi}</Text>
                  </View>
                  <SpeakButton text={sc.sentenceJa} size="sm" />
                </View>
                <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 4 }}>
                  🎯 Ý định: {sc.intentVi} ({sc.confidence}%)
                </Text>
                <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 2, lineHeight: 17 }}>
                  {sc.differenceNoteVi}
                </Text>
                {onUseSentence && (
                  <Pressable onPress={() => onUseSentence(sc.sentenceJa)} style={{ marginTop: 6 }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>Phân tích lại câu này →</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        </SakuraCard>
      )}

      {/* H: Vietnamese Explanation */}
      <SakuraCard>
        <Text style={[styles.sectionTag, { color: theme.primary, marginBottom: 6 }]}>H. GIẢI THÍCH CHI TIẾT TIẾNG VIỆT</Text>
        <Text style={{ fontSize: 13.5, color: theme.text, lineHeight: 21 }}>{result.explanationVi}</Text>
      </SakuraCard>

      {/* I: Similar Examples from MySQL */}
      {result.similarExamples.length > 0 && (
        <SakuraCard>
          <Text style={[styles.sectionTag, { color: theme.secondary, marginBottom: 6 }]}>I. VÍ DỤ TƯƠNG TỰ</Text>
          <View style={{ gap: 8 }}>
            {result.similarExamples.map((ex, i) => (
              <View key={i} style={[styles.tokenCard, { backgroundColor: theme.bgSoft, borderColor: theme.border, width: '100%' }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text }}>
                      [{ex.jlptCode}] {ex.textJa}
                    </Text>
                    <Text style={{ fontSize: 11.5, color: theme.primary }}>{ex.readingKana}</Text>
                    <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}>{ex.meaningVi}</Text>
                  </View>
                  <SpeakButton text={ex.textJa} size="sm" />
                </View>
              </View>
            ))}
          </View>
        </SakuraCard>
      )}

      {/* J: Targeted Mini Exercises & Practice Again */}
      <SakuraCard>
        <Text style={[styles.sectionTag, { color: theme.primary, marginBottom: 6 }]}>J. LUYỆN TẬP LẠI THEO PHÂN TÍCH</Text>
        {result.exercises.map((ex) => {
          const picked = selectedAnswers[ex.id];
          const isRight = picked === ex.correctAnswer;
          return (
            <View key={ex.id} style={{ marginBottom: 12 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.text, marginBottom: 6 }}>{ex.questionVi}</Text>
              <View style={{ gap: 6 }}>
                {(ex.options ?? []).map((opt) => {
                  const active = picked === opt;
                  const optRight = opt === ex.correctAnswer;
                  const bg = picked
                    ? active
                      ? optRight
                        ? theme.successSoft
                        : theme.dangerSoft
                      : optRight
                        ? theme.successSoft
                        : theme.cardElevated
                    : theme.cardElevated;
                  return (
                    <Pressable
                      key={opt}
                      onPress={() => setSelectedAnswers((prev) => ({ ...prev, [ex.id]: opt }))}
                      style={[
                        styles.optBtn,
                        {
                          backgroundColor: bg,
                          borderColor: picked && optRight ? theme.success : active ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text }}>{opt}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {picked && (
                <Text style={{ fontSize: 12.5, color: isRight ? theme.success : theme.danger, fontWeight: '700', marginTop: 6, lineHeight: 18 }}>
                  {isRight ? '✅ Chính xác! ' : '💡 Chưa đúng: '}
                  {ex.explanationVi}
                </Text>
              )}
            </View>
          );
        })}
        {onPracticeAgain && (
          <SakuraButton title="Phân tích / Luyện câu mới" icon="refresh" variant="outline" onPress={onPracticeAgain} />
        )}
      </SakuraCard>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  verdictPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  sectionTag: { fontSize: 11.5, fontWeight: '900', letterSpacing: 0.4 },
  scoreGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  barTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  tokenGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tokenCard: { borderWidth: 1, borderRadius: 12, padding: 10, minWidth: 140, flexGrow: 1 },
  miniPill: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 999 },
  metaWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metaTag: { fontSize: 11.5, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  callout: { padding: 10, borderRadius: 10, borderWidth: 1 },
  correctionCard: { padding: 11, borderRadius: 12, borderWidth: 1 },
  optBtn: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, borderWidth: 1.5 },
});
