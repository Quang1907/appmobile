import {
  analyzeJapaneseSentenceWithReasoning,
  type JlptCode,
  type ReasoningAnalysisResult,
} from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChibiMascot } from '../../../components/ChibiMascot';
import { ReasoningAnalysisView } from '../components/ReasoningAnalysisView';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SpeakButton,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface ChatTurn {
  id: string;
  role: 'user' | 'sensei';
  text: string;
  correctedSentence?: string;
  breakdown?: Array<{ token: string; infoVi: string }>;
  tipsVi?: string[];
  provider?: string;
}

const SAMPLE_REASONING_CASES = [
  { label: 'A: 手袋が行った。', sentence: '手袋が行った。' },
  { label: 'B: 箱ないまで、買います。', sentence: '箱ないまで、買います。' },
  { label: 'C: 日本語を勉強したあとで、寝ます。', sentence: '日本語を勉強したあとで、寝ます。' },
  { label: 'D: 船が行った。', sentence: '船が行った。' },
  { label: 'E: 時計が進んだ。', sentence: '時計が進んだ。' },
  { label: 'Nhân cách hóa: 風が歌った。', sentence: '風が歌った。' },
];

export default function AiTeacherScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);

  const [mode, setMode] = useState<'deep_reasoning' | 'teacher_chat' | 'sentence_explanation' | 'sentence_correction'>('deep_reasoning');
  const [jlptCode, setJlptCode] = useState<JlptCode>('N4');
  const [input, setInput] = useState('手袋が行った。');
  const [showContextFields, setShowContextFields] = useState(false);
  const [previousSentence, setPreviousSentence] = useState('');
  const [nextSentence, setNextSentence] = useState('');
  const [situation, setSituation] = useState('');

  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reasoningResult, setReasoningResult] = useState<ReasoningAnalysisResult | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      id: 'welcome',
      role: 'sensei',
      text: 'Konnichiwa! 🌸 Mình là Sakura Sensei. Chế độ "Phân tích chuyên sâu (A–J)" sử dụng 6 bộ máy suy luận (Từ vựng · Ngữ pháp · Ngữ nghĩa · Ngữ cảnh · Độ tự nhiên · Sửa lỗi & Bài tập).',
    },
  ]);

  const quotaQuery = useQuery({
    queryKey: ['ai-quota', Boolean(accessToken)],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<{
        quota: { plan: string; usedToday: number; dailyLimit: number; remaining: number; providerActive: string };
      }>('/ai/quota'),
  });

  const historyQuery = useQuery({
    queryKey: ['ai-analysis-history', Boolean(accessToken)],
    enabled: Boolean(accessToken) && showHistory,
    queryFn: () =>
      apiRequest<{
        history: Array<{
          id: number;
          inputSentence: string;
          verdict: string;
          scores: { grammar: number; semantic: number; naturalness: number; confidence: number };
          createdAt: string;
        }>;
      }>('/ai/analysis-history?limit=15'),
  });

  const runDeepReasoning = async (sentenceOverride?: string) => {
    const targetText = (sentenceOverride ?? input).trim();
    if (!targetText) return;
    if (sentenceOverride) setInput(sentenceOverride);
    setError(null);
    setSending(true);
    try {
      const payload = {
        sentence: targetText,
        previousSentence: previousSentence.trim() || null,
        nextSentence: nextSentence.trim() || null,
        situation: situation.trim() || null,
        jlptTarget: jlptCode,
      };
      const res = await apiRequest<{ data: ReasoningAnalysisResult }>('/ai/analyze-sentence', {
        method: 'POST',
        body: payload,
      });
      setReasoningResult(res.data);
      if (showHistory) historyQuery.refetch();
    } catch {
      // Offline-first fallback: exact same 6-engine pipeline runs locally via @sakura/shared!
      const localRes = analyzeJapaneseSentenceWithReasoning({
        sentence: targetText,
        previousSentence: previousSentence.trim() || null,
        nextSentence: nextSentence.trim() || null,
        situation: situation.trim() || null,
        jlptTarget: jlptCode,
      });
      setReasoningResult(localRes);
    } finally {
      setSending(false);
    }
  };

  const handleSend = async () => {
    if (!input.trim()) return;
    if (mode === 'deep_reasoning') {
      await runDeepReasoning();
      return;
    }

    if (!accessToken) {
      sakuraAlert.confirm(
        'Đăng nhập để trò chuyện với Sakura Sensei',
        'Chế độ phân tích chuyên sâu (A–J) hoạt động cả khi chưa đăng nhập, còn Hỏi đáp / Sửa lỗi trực tuyến cần tài khoản Sakura để quản lý hạn mức AI.',
        () => router.push('/(auth)/login'),
        { primaryLabel: 'Đăng nhập ngay', secondaryLabel: 'Để sau' }
      );
      return;
    }

    const textToSend = input.trim();
    setInput('');
    setError(null);
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: textToSend }]);
    setSending(true);

    try {
      const endpoint =
        mode === 'sentence_explanation'
          ? '/ai/explain-sentence'
          : mode === 'sentence_correction'
            ? '/ai/correct-sentence'
            : '/ai/teacher-chat';

      const body = mode === 'teacher_chat'
        ? { message: textToSend, jlptCode }
        : { sentence: textToSend, jlptCode };

      const res = await apiRequest<{
        data: {
          replyVi: string;
          correctedSentence?: string;
          breakdown?: Array<{ token: string; infoVi: string }>;
          tipsVi?: string[];
          provider: string;
        };
      }>(endpoint, { method: 'POST', body });

      setMessages((prev) => [
        ...prev,
        {
          id: `s-${Date.now()}`,
          role: 'sensei',
          text: res.data.replyVi,
          correctedSentence: res.data.correctedSentence,
          breakdown: res.data.breakdown,
          tipsVi: res.data.tipsVi,
          provider: res.data.provider,
        },
      ]);
      quotaQuery.refetch();
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      sakuraAlert.error('Sakura Sensei tạm gián đoạn', msg);
    } finally {
      setSending(false);
    }
  };

  const q = quotaQuery.data?.quota;

  return (
    <SakuraScreen maxWidth={1020}>
      <ChibiMascot
        mood="sensei"
        size={60}
        message={
          mode === 'deep_reasoning'
            ? 'Japanese Language Reasoning Engine (6 bộ máy · 12 bước): hiểu từ loại, ngữ pháp N5–N1, tương thích ngữ nghĩa, nghĩa bóng, nhân cách hóa & hỗ trợ cả Offline!'
            : q
              ? `Gói ${q.plan} · Còn lại ${q.remaining}/${q.dailyLimit} lượt AI hôm nay.`
              : 'Sakura Sensei kết hợp Từ điển chính thức + Bộ quy tắc chia thể để giải thích chuẩn xác bằng tiếng Việt.'
        }
      />

      <SakuraCard style={{ marginTop: 12, padding: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <SakuraChip label="🧠 Phân tích chuyên sâu (A–J)" active={mode === 'deep_reasoning'} onPress={() => setMode('deep_reasoning')} />
          <SakuraChip label="💬 Hỏi Sensei" active={mode === 'teacher_chat'} onPress={() => setMode('teacher_chat')} />
          <SakuraChip label="🔍 Phân tích nhanh" active={mode === 'sentence_explanation'} onPress={() => setMode('sentence_explanation')} />
          <SakuraChip label="✍️ Sửa lỗi sai" active={mode === 'sentence_correction'} onPress={() => setMode('sentence_correction')} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
          {(['N5', 'N4', 'N3', 'N2', 'N1'] as JlptCode[]).map((lvl) => (
            <SakuraChip key={lvl} label={lvl} color={theme.secondary} active={jlptCode === lvl} onPress={() => setJlptCode(lvl)} />
          ))}
        </View>
      </SakuraCard>

      {mode === 'deep_reasoning' ? (
        <>
          {/* Sample Mandatory Test Cases A-E */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
            {SAMPLE_REASONING_CASES.map((sc) => (
              <SakuraChip
                key={sc.sentence}
                label={sc.label}
                color={theme.primary}
                onPress={() => runDeepReasoning(sc.sentence)}
              />
            ))}
          </View>

          <SakuraCard style={{ marginTop: 8 }}>
            <TextInput
              value={input}
              onChangeText={setInput}
              multiline
              numberOfLines={2}
              placeholder="Nhập câu tiếng Nhật cần suy luận chuyên sâu (VD: 手袋が行った。, 時計が進んだ。)..."
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text, minHeight: 62 }]}
            />

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
              <Pressable onPress={() => setShowContextFields((v) => !v)}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.secondary }}>
                  {showContextFields ? '▾ Ẩn ngữ cảnh bổ sung' : '▸ Thêm ngữ cảnh (câu trước / câu sau / tình huống)'}
                </Text>
              </Pressable>
              {accessToken && (
                <Pressable onPress={() => setShowHistory((v) => !v)}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.primary }}>
                    {showHistory ? '▾ Ẩn lịch sử' : '▸ Lịch sử phân tích'}
                  </Text>
                </Pressable>
              )}
            </View>

            {showContextFields && (
              <View style={{ marginTop: 8, gap: 6 }}>
                <TextInput
                  value={previousSentence}
                  onChangeText={setPreviousSentence}
                  placeholder="Câu trước đó (tuỳ chọn)..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, fontSize: 13.5, paddingVertical: 8 }]}
                />
                <TextInput
                  value={nextSentence}
                  onChangeText={setNextSentence}
                  placeholder="Câu tiếp theo (tuỳ chọn)..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, fontSize: 13.5, paddingVertical: 8 }]}
                />
                <TextInput
                  value={situation}
                  onChangeText={setSituation}
                  placeholder="Tình huống giao tiếp (VD: kể chuyện, nói chuyện ở công ty)..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, fontSize: 13.5, paddingVertical: 8 }]}
                />
              </View>
            )}

            {error && <Text style={{ color: theme.danger, fontWeight: '700', marginTop: 8 }}>⚠️ {error}</Text>}

            <SakuraButton
              title="Phân tích chuyên sâu (6 bộ máy · 12 bước)"
              icon="analytics"
              loading={sending}
              disabled={!input.trim()}
              onPress={() => runDeepReasoning()}
              style={{ marginTop: 10 }}
            />
          </SakuraCard>

          {showHistory && (historyQuery.data?.history?.length ?? 0) > 0 && (
            <SakuraCard style={{ marginTop: 10 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.primary, marginBottom: 6 }}>
                🕘 Lịch sử phân tích gần đây
              </Text>
              <View style={{ gap: 6 }}>
                {historyQuery.data!.history.map((h) => (
                  <Pressable
                    key={h.id}
                    onPress={() => runDeepReasoning(h.inputSentence)}
                    style={[styles.histRow, { borderColor: theme.border }]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.text, flex: 1 }}>{h.inputSentence}</Text>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: theme.secondary }}>{h.verdict}</Text>
                  </Pressable>
                ))}
              </View>
            </SakuraCard>
          )}

          {reasoningResult && (
            <ReasoningAnalysisView
              result={reasoningResult}
              onPracticeAgain={() => {
                setReasoningResult(null);
                setInput('');
              }}
              onUseSentence={(s) => runDeepReasoning(s)}
            />
          )}
        </>
      ) : (
        <>
          {/* Existing Chat / Quick Explain / Correction modes */}
          <View style={{ marginTop: 12, gap: 10 }}>
            {messages.map((m) => (
              <SakuraCard
                key={m.id}
                style={{
                  backgroundColor: m.role === 'user' ? theme.primarySoft : theme.card,
                  borderColor: m.role === 'user' ? theme.primary : theme.border,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: m.role === 'user' ? theme.primary : theme.secondary }}>
                    {m.role === 'user' ? 'Bạn' : '🌸 Sakura Sensei (AI · Không phải từ điển chính thức)'}
                  </Text>
                  {m.correctedSentence && <SpeakButton text={m.correctedSentence} size="sm" />}
                </View>
                <Text style={{ fontSize: 14, color: theme.text, lineHeight: 21 }}>{m.text}</Text>
                {m.breakdown && m.breakdown.length > 0 && (
                  <View style={{ marginTop: 8, gap: 4 }}>
                    {m.breakdown.map((b, i) => (
                      <Text key={i} style={{ fontSize: 12.5, color: theme.textSecondary }}>
                        • <Text style={{ fontWeight: '800', color: theme.text }}>{b.token}:</Text> {b.infoVi}
                      </Text>
                    ))}
                  </View>
                )}
              </SakuraCard>
            ))}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 }}>
            {[
              'ご飯を食べたあとで、勉強します。',
              '仕事たあとで映画を見ます',
              '図書館は静かだので勉強します',
            ].map((sample) => (
              <SakuraChip key={sample} label={`Thử: ${sample}`} onPress={() => setInput(sample)} />
            ))}
          </View>

          {error && <Text style={{ color: theme.danger, fontWeight: '700', marginTop: 8 }}>⚠️ {error}</Text>}

          <SakuraCard style={{ marginTop: 10 }}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Nhập câu tiếng Nhật hoặc câu hỏi ngữ pháp..."
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
            />
            <SakuraButton title="Gửi tới Sakura Sensei" icon="send" loading={sending} disabled={!input.trim()} onPress={handleSend} style={{ marginTop: 10 }} />
          </SakuraCard>
        </>
      )}
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: 1 },
});
