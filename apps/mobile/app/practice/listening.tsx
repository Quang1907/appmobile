import { normalizeJapaneseInput } from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { JlptBadge } from '../../src/components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
} from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { speakJapanese, stopSpeaking } from '../../src/services/speech';
import { useAppStore } from '../../src/store/useAppStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

interface ListeningDrill {
  id: number;
  textJa: string;
  readingKana: string;
  romaji: string;
  meaningVi: string;
  jlptCode: string;
  blankAnswer: string;
  blankAnswerKana: string;
  maskedTextJa: string;
}

export default function ListeningPracticeScreen() {
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);
  const [speed, setSpeed] = useState(0.9);
  const [idx, setIdx] = useState(0);
  const [input, setInput] = useState('');
  const [checked, setChecked] = useState<{ passed: boolean; message: string } | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['listening-drills'],
    queryFn: () => apiRequest<{ drills: ListeningDrill[] }>('/audio/listening-drills'),
  });

  const drills = data?.drills ?? [];
  const current = drills[idx % Math.max(1, drills.length)];

  const handleCheck = async () => {
    if (!current || !input.trim()) return;
    const u = normalizeJapaneseInput(input);
    const ok =
      u === normalizeJapaneseInput(current.blankAnswer) ||
      u === normalizeJapaneseInput(current.blankAnswerKana) ||
      u === normalizeJapaneseInput(current.textJa);

    setChecked({
      passed: ok,
      message: ok
        ? `✅ Chuẩn xác! Đáp án: ${current.blankAnswer} (${current.blankAnswerKana})`
        : `❌ Chưa khớp. Từ còn thiếu là "${current.blankAnswer}" (${current.blankAnswerKana}).`,
    });

    if (accessToken) {
      apiRequest('/progress/record', {
        method: 'POST',
        body: { skillDomain: 'listening', itemId: current.id, isCorrect: ok, activityType: 'listening_dictation' },
      }).catch(() => {});
    }
  };

  return (
    <SakuraScreen>
      <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginBottom: 12 }}>
        Nghe phát âm tiếng Nhật với tốc độ linh hoạt (0.65x → 1.2x), nghe lặp lại 3 lần và điền từ còn thiếu vào chỗ trống.
      </Text>

      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} empty={!isLoading && !current} onRetry={() => refetch()}>
        {current && (
          <SakuraCard>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <JlptBadge level={current.jlptCode} />
              <Text style={{ fontSize: 12, color: theme.textMuted, fontWeight: '700' }}>
                Bài nghe {(idx % drills.length) + 1}/{drills.length}
              </Text>
            </View>

            <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textMuted, marginTop: 14, marginBottom: 6 }}>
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
              <Text style={{ fontSize: 20, fontWeight: '900', color: theme.text, textAlign: 'center', lineHeight: 30 }}>
                {current.maskedTextJa}
              </Text>
              <Text style={{ fontSize: 13.5, color: theme.textSecondary, textAlign: 'center', marginTop: 8 }}>
                Nghĩa gợi ý: {current.meaningVi}
              </Text>
            </View>

            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Điền từ bạn nghe được (Kanji hoặc Hiragana)..."
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <SakuraButton title="Kiểm tra" icon="checkmark" disabled={!input.trim()} onPress={handleCheck} style={{ flex: 1 }} />
              <SakuraButton
                title="Câu tiếp"
                icon="arrow-forward"
                variant="outline"
                onPress={() => {
                  stopSpeaking();
                  setIdx((i) => i + 1);
                  setInput('');
                  setChecked(null);
                }}
                style={{ flex: 1 }}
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
                <Text style={{ fontSize: 14, fontWeight: '800', color: theme.text }}>{checked.message}</Text>
                <Text style={{ fontSize: 16, fontWeight: '900', color: theme.primary, marginTop: 6 }}>{current.textJa}</Text>
                <Text style={{ fontSize: 13, color: theme.textSecondary }}>{current.readingKana}</Text>
              </View>
            )}
          </SakuraCard>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  maskedBox: { padding: 16, borderRadius: 14, marginTop: 16 },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15.5, marginTop: 14 },
  resBox: { padding: 12, borderRadius: 12, borderWidth: 1.5, marginTop: 14 },
});
