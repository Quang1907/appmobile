import { useQuery } from '@tanstack/react-query';
import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { ChibiMascot } from '../../src/components/ChibiMascot';
import { JlptBadge } from '../../src/components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import {
  startJapaneseSpeechRecognition,
  type SpeechRecognitionHandle,
} from '../../src/services/speech';
import { sakuraAlert } from '../../src/store/useAlertStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

interface SpeakingSentence {
  id: number;
  textJa: string;
  readingKana: string;
  romaji: string;
  meaningVi: string;
  jlptCode: string;
}

export default function SpeakingPracticeScreen() {
  const theme = useSakuraTheme();
  const [idx, setIdx] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [recogNote, setRecogNote] = useState<string | null>(null);
  const [scoring, setScoring] = useState(false);
  const [scoreRes, setScoreRes] = useState<{ score: number; passed: boolean; feedbackVi: string; xpEarned: number } | null>(null);
  const handleRef = useRef<SpeechRecognitionHandle | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['speaking-sentences'],
    queryFn: () => apiRequest<{ items: SpeakingSentence[] }>('/sentences?limit=20'),
  });

  const items = data?.items ?? [];
  const current = items[idx % Math.max(1, items.length)];

  const toggleMic = () => {
    if (isListening) {
      handleRef.current?.stop();
      setIsListening(false);
      return;
    }
    setRecogNote(null);
    setIsListening(true);
    handleRef.current = startJapaneseSpeechRecognition({
      onResult: (transcript) => setSpokenText(transcript),
      onError: (msg) => {
        setRecogNote(msg);
        sakuraAlert.warning('Thông báo Micro nhận diện giọng nói', msg);
      },
      onEnd: () => setIsListening(false),
    });
  };

  const handleScore = async () => {
    if (!current || !spokenText.trim()) return;
    setScoring(true);
    try {
      const res = await apiRequest<{ score: number; passed: boolean; feedbackVi: string; xpEarned: number }>(
        '/audio/pronunciation-check',
        {
          method: 'POST',
          body: {
            targetJa: current.textJa,
            targetKana: current.readingKana,
            spokenText: spokenText.trim(),
            sentenceId: current.id,
          },
        }
      );
      setScoreRes(res);
      sakuraAlert.show({
        tone: res.passed ? 'success' : 'warning',
        badge: `${res.score}/100 điểm${res.xpEarned > 0 ? ` · +${res.xpEarned} XP` : ''}`,
        title: res.passed ? 'Phát âm rất tự nhiên!' : 'Cần luyện phát âm thêm một chút',
        message: res.feedbackVi,
        primaryLabel: 'Tiếp tục luyện',
      });
    } catch (e) {
      sakuraAlert.error('Không thể chấm điểm phát âm', (e as Error).message);
    } finally {
      setScoring(false);
    }
  };

  return (
    <SakuraScreen>
      <ChibiMascot
        mood={scoreRes?.passed ? 'celebrate' : 'sensei'}
        size={64}
        message={scoreRes ? scoreRes.feedbackVi : 'Nghe mẫu phát âm tiếng Nhật, sau đó bấm Micro đọc theo để hệ thống nhận diện và chấm điểm độ chuẩn xác!'}
      />

      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} empty={!isLoading && !current} onRetry={() => refetch()}>
        {current && (
          <SakuraCard style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <JlptBadge level={current.jlptCode} />
              <SpeakButton text={current.textJa} label="Nghe mẫu chuẩn" />
            </View>

            <Text style={{ fontSize: 22, fontWeight: '900', color: theme.text, marginTop: 14 }}>{current.textJa}</Text>
            <Text style={{ fontSize: 14, color: theme.primary, fontWeight: '700', marginTop: 4 }}>{current.readingKana}</Text>
            <Text style={{ fontSize: 12.5, color: theme.textMuted, marginTop: 2 }}>{current.romaji}</Text>
            <Text style={{ fontSize: 14, color: theme.textSecondary, marginTop: 8 }}>{current.meaningVi}</Text>

            <SakuraButton
              title={isListening ? 'Đang nghe giọng nói (Bấm để dừng)...' : 'Bắt đầu nói tiếng Nhật (ja-JP)'}
              icon={isListening ? 'stop-circle' : 'mic'}
              variant={isListening ? 'danger' : 'primary'}
              onPress={toggleMic}
              style={{ marginTop: 16 }}
            />

            {recogNote && <Text style={{ fontSize: 12.5, color: theme.warning, marginTop: 8 }}>{recogNote}</Text>}

            <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textSecondary, marginTop: 14, marginBottom: 6 }}>
              Văn bản nhận diện từ giọng nói (hoặc nhập âm bạn đọc):
            </Text>
            <TextInput
              value={spokenText}
              onChangeText={setSpokenText}
              placeholder="Âm tiếng Nhật nhận diện sẽ hiện tại đây..."
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <SakuraButton title="Chấm phát âm" icon="analytics" loading={scoring} disabled={!spokenText.trim()} onPress={handleScore} style={{ flex: 1 }} />
              <SakuraButton
                title="Câu khác"
                icon="arrow-forward"
                variant="outline"
                onPress={() => {
                  setIdx((i) => i + 1);
                  setSpokenText('');
                  setScoreRes(null);
                }}
                style={{ flex: 1 }}
              />
            </View>

            {scoreRes && (
              <View
                style={[
                  styles.scoreCard,
                  {
                    backgroundColor: scoreRes.passed ? theme.successSoft : theme.warningSoft,
                    borderColor: scoreRes.passed ? theme.success : theme.warning,
                  },
                ]}
              >
                <Text style={{ fontSize: 28, fontWeight: '900', color: scoreRes.passed ? theme.success : theme.warning }}>
                  {scoreRes.score} / 100 điểm
                </Text>
                <Text style={{ fontSize: 13.5, color: theme.text, marginTop: 4 }}>{scoreRes.feedbackVi}</Text>
              </View>
            )}
          </SakuraCard>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  scoreCard: { padding: 14, borderRadius: 14, borderWidth: 1.5, marginTop: 14, alignItems: 'center' },
});
