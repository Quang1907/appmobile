import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChibiMascot } from '../../src/components/ChibiMascot';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../src/components/SakuraPrimitives';
import { apiRequest, submitOrQueueReview } from '../../src/services/api';
import { useAppStore } from '../../src/store/useAppStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

interface QueueCard {
  skillDomain: string;
  itemId: number;
  status: string;
  correctCount: number;
  wrongCount: number;
  accuracy: number;
  streak: number;
  priorityScore: number;
  promptJa: string;
  readingKana: string;
  promptSub: string;
  answerVi: string;
}

export default function SmartReviewScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);
  const [domain, setDomain] = useState('ALL');
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['srs-queue', domain, Boolean(accessToken)],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<{ dueCount: number; queue: QueueCard[]; starterCards: QueueCard[] }>(
        `/reviews/queue?domain=${domain}`
      ),
  });

  if (!accessToken) {
    return (
      <SakuraScreen>
        <ChibiMascot
          mood="guide"
          message="Đăng nhập để kích hoạt Hệ thống Ôn tập Thông minh Spaced Repetition (SRS) theo dõi riêng Từ vựng, Kanji, Ngữ pháp và Chia thể!"
        />
        <SakuraButton
          title="Đăng nhập ngay"
          icon="log-in"
          onPress={() => router.push('/(auth)/login')}
          style={{ marginTop: 18 }}
        />
      </SakuraScreen>
    );
  }

  const cards = [...(data?.queue ?? []), ...(data?.starterCards ?? [])];
  const current = cards[idx % Math.max(1, cards.length)];

  const handleRate = async (quality: 1 | 3 | 4 | 5) => {
    if (!current) return;
    setSubmitting(true);
    try {
      const res = await submitOrQueueReview({
        skillDomain: current.skillDomain,
        itemId: current.itemId,
        quality,
      });
      setFeedback(
        quality >= 3
          ? `🎉 Tuyệt vời! +${res.xpEarned} XP — Lịch ôn tập tiếp theo đã được tự động tính toán.`
          : `🌸 Đã đưa "${current.promptJa}" lên đầu hàng ưu tiên để bạn ôn lại sớm nhất!`
      );
      setRevealed(false);
      setIdx((i) => i + 1);
      refetch();
    } catch (e) {
      setFeedback(`⚠️ ${(e as Error).message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SakuraScreen>
      <Text style={[styles.header, { color: theme.text }]}>Ôn Tập Thông Minh (SRS)</Text>
      <Text style={{ fontSize: 13, color: theme.textSecondary, marginBottom: 10 }}>
        Tự động ưu tiên các mục bạn hay trả lời sai và sắp lịch lặp lại ngắt quãng khoa học.
      </Text>

      <SakuraButton
        title="Mở Trung tâm Học tập Thông minh (Lỗi cá nhân · FSRS · AI Advisor)"
        icon="analytics"
        variant="secondary"
        onPress={() => router.push('/learning-center')}
        style={{ marginBottom: 12 }}
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
        {[
          { k: 'ALL', l: 'Tất cả' },
          { k: 'vocabulary', l: 'Từ vựng' },
          { k: 'kanji', l: 'Kanji' },
          { k: 'grammar', l: 'Ngữ pháp' },
          { k: 'conjugation', l: 'Chia thể' },
        ].map((d) => (
          <SakuraChip
            key={d.k}
            label={d.l}
            active={domain === d.k}
            onPress={() => {
              setDomain(d.k);
              setIdx(0);
              setRevealed(false);
            }}
          />
        ))}
      </View>

      {feedback && (
        <SakuraCard style={{ marginBottom: 12, backgroundColor: theme.primarySoft, borderColor: theme.primary }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13.5 }}>{feedback}</Text>
        </SakuraCard>
      )}

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && !current}
        emptyTitle="Bạn đã hoàn thành toàn bộ lịch ôn hôm nay!"
        emptySubtitle="Tuyệt vời! Hãy học thêm bài mới hoặc thử Sakura Mini-Game."
        onRetry={() => refetch()}
      >
        {current && (
          <SakuraCard style={{ alignItems: 'center', padding: 22 }}>
            <View style={styles.metaRow}>
              <Text style={[styles.domainPill, { backgroundColor: theme.secondarySoft, color: theme.secondary }]}>
                {current.skillDomain.toUpperCase()} · {current.status}
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, fontWeight: '700' }}>
                Ưu tiên: {Math.round(current.priorityScore)} · Sai: {current.wrongCount}
              </Text>
            </View>

            <Text style={[styles.bigPrompt, { color: theme.text }]}>{current.promptJa}</Text>
            <SpeakButton text={current.promptJa} label="Nghe phát âm" />

            {!revealed ? (
              <SakuraButton
                title="Hiện đáp án & Cách đọc"
                icon="eye"
                onPress={() => setRevealed(true)}
                style={{ marginTop: 22, width: '100%' }}
              />
            ) : (
              <View style={styles.answerBox}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: theme.primary, textAlign: 'center' }}>
                  {current.readingKana}
                </Text>
                <Text style={{ fontSize: 13, color: theme.textMuted, textAlign: 'center', marginTop: 2 }}>
                  {current.promptSub}
                </Text>
                <Text style={{ fontSize: 18, fontWeight: '800', color: theme.text, textAlign: 'center', marginTop: 10 }}>
                  {current.answerVi}
                </Text>

                <Text style={{ fontSize: 12.5, color: theme.textSecondary, textAlign: 'center', marginTop: 16, marginBottom: 8 }}>
                  Đánh giá mức độ ghi nhớ của bạn:
                </Text>
                <View style={styles.rateRow}>
                  <SakuraButton title="Quên" variant="danger" loading={submitting} onPress={() => handleRate(1)} style={styles.rateBtn} />
                  <SakuraButton title="Khó" variant="outline" loading={submitting} onPress={() => handleRate(3)} style={styles.rateBtn} />
                  <SakuraButton title="Tốt" variant="secondary" loading={submitting} onPress={() => handleRate(4)} style={styles.rateBtn} />
                  <SakuraButton title="Rất thuộc" variant="primary" loading={submitting} onPress={() => handleRate(5)} style={styles.rateBtn} />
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
  header: { fontSize: 22, fontWeight: '900', marginBottom: 4 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', alignItems: 'center', marginBottom: 16 },
  domainPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, fontSize: 11.5, fontWeight: '800', overflow: 'hidden' },
  bigPrompt: { fontSize: 38, fontWeight: '900', textAlign: 'center', marginBottom: 14 },
  answerBox: { width: '100%', marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#F2C6D8' },
  rateRow: { flexDirection: 'row', gap: 6 },
  rateBtn: { flex: 1, paddingVertical: 10, paddingHorizontal: 4 },
});
