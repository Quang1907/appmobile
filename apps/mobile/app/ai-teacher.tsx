import type { JlptCode } from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { ChibiMascot } from '../src/components/ChibiMascot';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SpeakButton,
} from '../src/components/SakuraPrimitives';
import { apiRequest } from '../src/services/api';
import { useAppStore } from '../src/store/useAppStore';
import { useSakuraTheme } from '../src/theme/sakuraTheme';

interface ChatTurn {
  id: string;
  role: 'user' | 'sensei';
  text: string;
  correctedSentence?: string;
  breakdown?: Array<{ token: string; infoVi: string }>;
  tipsVi?: string[];
  provider?: string;
}

export default function AiTeacherScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);

  const [mode, setMode] = useState<'teacher_chat' | 'sentence_explanation' | 'sentence_correction'>('teacher_chat');
  const [jlptCode, setJlptCode] = useState<JlptCode>('N4');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      id: 'welcome',
      role: 'sensei',
      text: 'Konnichiwa! 🌸 Mình là Sakura Sensei. Bạn có thể gửi câu tiếng Nhật để mình phân tích từng từ, kiểm tra lỗi chia thể hoặc hỏi bất kỳ điểm ngữ pháp N5–N1 nào nhé!',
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

  if (!accessToken) {
    return (
      <SakuraScreen>
        <ChibiMascot
          mood="sensei"
          message="Vui lòng đăng nhập để trò chuyện cùng AI Teacher Sakura Sensei, sửa câu và tạo ví dụ tiếng Nhật chuẩn JLPT N5–N1."
        />
        <SakuraButton title="Đăng nhập ngay" icon="log-in" onPress={() => router.push('/(auth)/login')} style={{ marginTop: 16 }} />
      </SakuraScreen>
    );
  }

  const handleSend = async () => {
    if (!input.trim()) return;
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
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const q = quotaQuery.data?.quota;

  return (
    <SakuraScreen>
      <ChibiMascot
        mood="sensei"
        size={64}
        message={
          q
            ? `Gói ${q.plan} · Còn lại ${q.remaining}/${q.dailyLimit} lượt AI hôm nay (kết nối an toàn qua Backend — không lộ API Key ở Client).`
            : 'Sakura Sensei kết hợp Từ điển chính thức + Bộ quy tắc chia thể để giải thích chuẩn xác bằng tiếng Việt.'
        }
      />

      <SakuraCard style={{ marginTop: 12, padding: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <SakuraChip label="💬 Hỏi Sensei" active={mode === 'teacher_chat'} onPress={() => setMode('teacher_chat')} />
          <SakuraChip label="🔍 Phân tích câu" active={mode === 'sentence_explanation'} onPress={() => setMode('sentence_explanation')} />
          <SakuraChip label="✍️ Sửa lỗi sai" active={mode === 'sentence_correction'} onPress={() => setMode('sentence_correction')} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
          {(['N5', 'N4', 'N3', 'N2', 'N1'] as JlptCode[]).map((lvl) => (
            <SakuraChip key={lvl} label={lvl} color={theme.secondary} active={jlptCode === lvl} onPress={() => setJlptCode(lvl)} />
          ))}
        </View>
      </SakuraCard>

      {/* Conversation History */}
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

      {/* Quick Prompt Suggestions */}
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
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
});
