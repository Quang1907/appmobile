import type { JlptCode } from '@sakura/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { ChibiMascot } from '../../src/components/ChibiMascot';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SpeakButton,
} from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { useAppStore } from '../../src/store/useAppStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

const PROMPTS: Array<{ level: JlptCode; topicVi: string; hintJa: string }> = [
  { level: 'N5', topicVi: 'Viết 1 câu nói về việc bạn làm sau khi ăn tối (dùng ～てから hoặc ～たあとで).', hintJa: '晩ご飯を食べたあとで、...' },
  { level: 'N4', topicVi: 'Viết 1 câu nêu mục đích học tiếng Nhật của bạn (dùng ～ために).', hintJa: '日本へ行くために、...' },
  { level: 'N3', topicVi: 'Viết 1 câu bày tỏ sự tiếc nuối dù đã cố gắng (dùng ～のに).', hintJa: 'たくさん勉強したのに、...' },
  { level: 'N2', topicVi: 'Viết 1 câu văn công sở với ～にもかかわらず hoặc ～ざるを得ない.', hintJa: '厳しい状況にもかかわらず、...' },
];

export default function WritingPracticeScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);

  const [promptIdx, setPromptIdx] = useState(0);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    replyVi: string;
    correctedSentence: string;
    detectedIssues: string[];
    breakdown: Array<{ token: string; infoVi: string }>;
  } | null>(null);

  const current = PROMPTS[promptIdx]!;

  const handleCorrect = async () => {
    if (!text.trim()) return;
    if (!accessToken) {
      router.push('/(auth)/login');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        data: {
          replyVi: string;
          correctedSentence: string;
          detectedIssues: string[];
          breakdown: Array<{ token: string; infoVi: string }>;
        };
      }>('/ai/correct-sentence', {
        method: 'POST',
        body: { sentence: text.trim(), jlptCode: current.level },
      });
      setFeedback(res.data);
      apiRequest('/progress/record', {
        method: 'POST',
        body: { skillDomain: 'writing', isCorrect: res.data.detectedIssues.length === 0, activityType: 'writing_composition' },
      }).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SakuraScreen>
      <ChibiMascot
        mood="sensei"
        size={64}
        message="Tập viết câu tiếng Nhật hoàn chỉnh theo chủ đề! Sakura Sensei sẽ kiểm tra chia thể, trợ từ và sửa lỗi tự nhiên cho bạn."
      />

      <SakuraCard style={{ marginTop: 14 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
          {PROMPTS.map((p, idx) => (
            <SakuraChip
              key={p.level}
              label={`Đề ${p.level}`}
              active={promptIdx === idx}
              onPress={() => {
                setPromptIdx(idx);
                setFeedback(null);
              }}
            />
          ))}
        </View>

        <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text }}>{current.topicVi}</Text>
        <Text style={{ fontSize: 13, color: theme.primary, marginTop: 4 }}>Gợi ý mở đầu: {current.hintJa}</Text>

        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          numberOfLines={4}
          placeholder="Nhập câu tiếng Nhật của bạn tại đây (thử cố tình gõ lỗi như '仕事たあとで' hoặc '静かだので' để xem Sensei bắt lỗi!)..."
          placeholderTextColor={theme.textMuted}
          style={[styles.textarea, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
        />

        {error && <Text style={{ color: theme.danger, marginTop: 8, fontWeight: '700' }}>⚠️ {error}</Text>}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <SakuraButton title="AI Kiểm tra & Sửa câu" icon="sparkles" loading={loading} disabled={!text.trim()} onPress={handleCorrect} style={{ flex: 1 }} />
          <SakuraButton title="Viết chữ KanjiVG" icon="brush" variant="outline" onPress={() => router.push('/(tabs)/kanji')} style={{ flex: 1 }} />
        </View>
      </SakuraCard>

      {feedback && (
        <SakuraCard style={{ marginTop: 14, borderColor: theme.secondary }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: 15, fontWeight: '900', color: theme.secondary }}>✨ Nhận xét của Sakura Sensei</Text>
            <SpeakButton text={feedback.correctedSentence} size="sm" />
          </View>
          <Text style={{ fontSize: 14, color: theme.text, marginTop: 8, lineHeight: 21 }}>{feedback.replyVi}</Text>
          {feedback.breakdown.length > 0 && (
            <View style={{ marginTop: 10, gap: 4 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.primary }}>Phân tích từ vựng nhận diện:</Text>
              {feedback.breakdown.map((b, i) => (
                <Text key={i} style={{ fontSize: 12.5, color: theme.textSecondary }}>
                  • <Text style={{ fontWeight: '800', color: theme.text }}>{b.token}:</Text> {b.infoVi}
                </Text>
              ))}
            </View>
          )}
        </SakuraCard>
      )}
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  textarea: { borderWidth: 1.5, borderRadius: 14, padding: 12, fontSize: 15, minHeight: 96, textAlignVertical: 'top', marginTop: 12 },
});
