import type { JlptCode } from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { LinearTransition, ZoomIn } from 'react-native-reanimated';
import { ChibiMascot } from '../../src/components/ChibiMascot';
import { JlptBadge } from '../../src/components/PosBadge';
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

interface SentenceItem {
  id: number;
  textJa: string;
  readingKana: string;
  meaningVi: string;
  jlptCode: string;
  grammarTitleJa: string | null;
  tokens: Array<{ token_order: number; surface_ja: string; reading_kana: string; grammatical_role_vi: string }>;
}

const JLPT_FILTERS: Array<'ALL' | JlptCode> = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];

export default function SentenceBuilderScreen() {
  const theme = useSakuraTheme();
  const [jlpt, setJlpt] = useState<'ALL' | JlptCode>('ALL');
  const [idx, setIdx] = useState(0);
  const [available, setAvailable] = useState<Array<{ key: string; text: string }>>([]);
  const [selected, setSelected] = useState<Array<{ key: string; text: string }>>([]);
  const [result, setResult] = useState<{ isCorrect: boolean; explanationVi: string; xpEarned: number } | null>(null);
  const [checking, setChecking] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['sentences-builder', jlpt],
    queryFn: () => {
      const qs = new URLSearchParams({ limit: '100', tokenizedOnly: '1' });
      if (jlpt !== 'ALL') qs.set('jlpt', jlpt);
      return apiRequest<{ total: number; items: SentenceItem[] }>(`/sentences?${qs.toString()}`);
    },
  });

  const items = (data?.items ?? []).filter((s) => s.tokens.length >= 2);
  const totalAvailable = data?.total ?? items.length;
  const current = items[idx % Math.max(1, items.length)];

  useEffect(() => {
    setIdx(0);
  }, [jlpt]);

  useEffect(() => {
    if (!current) return;
    const shuffled = current.tokens
      .map((t, i) => ({ key: `${current.id}-${i}`, text: t.surface_ja }))
      .sort(() => Math.random() - 0.5);
    setAvailable(shuffled);
    setSelected([]);
    setResult(null);
  }, [current?.id, idx]);

  const pickTile = (tile: { key: string; text: string }) => {
    setAvailable((prev) => prev.filter((t) => t.key !== tile.key));
    setSelected((prev) => [...prev, tile]);
    setResult(null);
  };

  const removeTile = (tile: { key: string; text: string }) => {
    setSelected((prev) => prev.filter((t) => t.key !== tile.key));
    setAvailable((prev) => [...prev, tile]);
    setResult(null);
  };

  const handleRandom = () => {
    if (items.length <= 1) return;
    let next = Math.floor(Math.random() * items.length);
    if (next === idx % items.length) next = (idx + 1) % items.length;
    setIdx(next);
  };

  const handleCheck = async () => {
    if (!current || selected.length === 0) return;
    setChecking(true);
    try {
      const res = await apiRequest<{
        evaluation: { isCorrect: boolean; explanationVi: string };
        xpEarned: number;
      }>('/sentences/check-order', {
        method: 'POST',
        body: {
          sentenceId: current.id,
          selectedTokens: selected.map((s) => s.text),
        },
      });
      setResult({
        isCorrect: res.evaluation.isCorrect,
        explanationVi: res.evaluation.explanationVi,
        xpEarned: res.xpEarned,
      });
    } finally {
      setChecking(false);
    }
  };

  return (
    <SakuraScreen>
      <ChibiMascot
        mood={result?.isCorrect ? 'celebrate' : 'guide'}
        size={64}
        message={`Kho ${totalAvailable} câu luyện ghép mảnh từ (${jlpt === 'ALL' ? 'N5–N1' : jlpt})! Chạm lần lượt các thẻ để tạo thành câu tiếng Nhật tự nhiên.`}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
        {JLPT_FILTERS.map((lv) => (
          <SakuraChip
            key={lv}
            label={lv === 'ALL' ? 'Tất cả JLPT' : lv}
            active={jlpt === lv}
            onPress={() => setJlpt(lv)}
          />
        ))}
      </ScrollView>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && !current}
        onRetry={() => refetch()}
      >
        {current && (
          <SakuraCard style={{ marginTop: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <JlptBadge level={current.jlptCode} />
                {current.grammarTitleJa && (
                  <Text style={{ fontSize: 13, fontWeight: '800', color: theme.secondary }}>{current.grammarTitleJa}</Text>
                )}
              </View>
              <Text style={{ fontSize: 12, color: theme.textMuted, fontWeight: '700' }}>
                Câu {(idx % items.length) + 1}/{items.length} (Kho {totalAvailable} câu)
              </Text>
            </View>

            <Text style={{ fontSize: 13, color: theme.textMuted, marginTop: 12 }}>Dịch câu sau sang tiếng Nhật:</Text>
            <Text style={{ fontSize: 19, fontWeight: '900', color: theme.text, marginTop: 4 }}>{current.meaningVi}</Text>

            {/* Drop zone */}
            <View style={[styles.dropZone, { backgroundColor: theme.bgSoft, borderColor: theme.primary }]}>
              {selected.length === 0 ? (
                <Text style={{ color: theme.textMuted, fontSize: 13.5 }}>Chạm các thẻ từ bên dưới để ghép câu tại đây...</Text>
              ) : (
                <View style={styles.tileWrap}>
                  {selected.map((t) => (
                    <Animated.View key={t.key} entering={ZoomIn.duration(180)} layout={LinearTransition.springify()}>
                      <Pressable onPress={() => removeTile(t)} style={[styles.tile, { backgroundColor: theme.primary }]}>
                        <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '800' }}>{t.text}</Text>
                      </Pressable>
                    </Animated.View>
                  ))}
                </View>
              )}
            </View>

            {/* Available word tiles */}
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textSecondary, marginTop: 14, marginBottom: 8 }}>
              Kho mảnh từ:
            </Text>
            <View style={styles.tileWrap}>
              {available.map((t) => (
                <Pressable
                  key={t.key}
                  onPress={() => pickTile(t)}
                  style={[styles.tile, { backgroundColor: theme.cardElevated, borderColor: theme.borderStrong, borderWidth: 1.5 }]}
                >
                  <Text style={{ color: theme.text, fontSize: 16, fontWeight: '800' }}>{t.text}</Text>
                </Pressable>
              ))}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
              <SakuraButton title="Kiểm tra câu" icon="checkmark-circle" loading={checking} disabled={selected.length === 0} onPress={handleCheck} style={{ flex: 1, minWidth: 140 }} />
              <SakuraButton title="Ngẫu nhiên" icon="shuffle" variant="secondary" onPress={handleRandom} style={{ minWidth: 120 }} />
              <SakuraButton title="Câu tiếp theo" icon="arrow-forward" variant="outline" onPress={() => setIdx((i) => i + 1)} style={{ flex: 1, minWidth: 140 }} />
            </View>

            {result && (
              <View
                style={[
                  styles.resBox,
                  {
                    backgroundColor: result.isCorrect ? theme.successSoft : theme.dangerSoft,
                    borderColor: result.isCorrect ? theme.success : theme.danger,
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text }}>
                    {result.isCorrect ? `🎉 Tuyệt vời! ${result.xpEarned ? `(+${result.xpEarned} XP)` : ''}` : '⚠️ Chưa đúng trật tự'}
                  </Text>
                  <SpeakButton text={current.textJa} label="Nghe câu" size="sm" />
                </View>
                <Text style={{ fontSize: 13.5, color: theme.text, marginTop: 6 }}>{result.explanationVi}</Text>
              </View>
            )}
          </SakuraCard>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  dropZone: { minHeight: 74, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', padding: 12, marginTop: 14, justifyContent: 'center' },
  tileWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12 },
  resBox: { padding: 12, borderRadius: 12, borderWidth: 1.5, marginTop: 14 },
});
