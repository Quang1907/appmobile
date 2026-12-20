import { validateKanjiDrawing, type KanjiStrokeData, type Point2D, type StrokeValidationResult } from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChibiMascot } from '../../../src/components/ChibiMascot';
import { KanjiStrokeCanvas } from '../../../src/components/KanjiStrokeCanvas';
import {
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../../src/components/SakuraPrimitives';
import { apiRequest, submitOrQueueReview } from '../../../src/services/api';
import { offlineDb } from '../../../src/storage/offlineDb';
import { useSakuraTheme } from '../../../src/theme/sakuraTheme';

export default function KanjiWritePracticeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useSakuraTheme();

  const [showGuide, setShowGuide] = useState(true);
  const [showNumbers, setShowNumbers] = useState(true);
  const [isDrawing, setIsDrawing] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [result, setResult] = useState<{ validation: StrokeValidationResult; xpEarned: number } | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['kanji-detail', id],
    queryFn: async () => {
      try {
        return await apiRequest<{
          kanji: {
            id: number;
            characterJa: string;
            hanViet: string;
            meaningVi: string;
            strokeCount: number;
            mnemonicVi: string;
            strokes: KanjiStrokeData[];
          };
        }>(`/kanji/${id}`);
      } catch {
        const offlineKanji = await offlineDb.getAllOfflineKanji();
        const found = offlineKanji.find((item) => Number(item.id) === Number(id));
        if (found) {
          const strokesRaw = (found.strokes as Array<Record<string, unknown>>) ?? [];
          return {
            kanji: {
              id: Number(found.id),
              characterJa: String(found.character_ja),
              hanViet: String(found.han_viet ?? ''),
              meaningVi: String(found.meaning_vi ?? ''),
              strokeCount: Number(found.stroke_count ?? strokesRaw.length),
              mnemonicVi: String(found.mnemonic_vi ?? ''),
              strokes: strokesRaw.map((s) => ({
                strokeNumber: Number(s.stroke_number),
                svgPath: String(s.svg_path),
                strokeType: s.stroke_type ? String(s.stroke_type) : null,
                startX: s.start_x != null ? Number(s.start_x) : null,
                startY: s.start_y != null ? Number(s.start_y) : null,
              })),
            },
          };
        }
        throw new Error('Không thể tải chữ Kanji. Hãy tải gói Offline để luyện viết không cần mạng!');
      }
    },
  });

  const handleEvaluate = async (drawnStrokes: Point2D[][], canvasSize: number) => {
    if (!data?.kanji) return;
    setEvaluating(true);
    try {
      const res = await apiRequest<{ validation: StrokeValidationResult; xpEarned: number }>(
        `/kanji/${data.kanji.id}/check-writing`,
        {
          method: 'POST',
          body: { canvasSize, strokes: drawnStrokes },
        }
      );
      setResult(res);
    } catch {
      // Offline local KanjiVG validation using shared engine + queue SRS review!
      const validation = validateKanjiDrawing(data.kanji.strokes, drawnStrokes, canvasSize);
      await submitOrQueueReview({
        skillDomain: 'kanji',
        itemId: data.kanji.id,
        quality: validation.passed ? 4 : 1,
      }).catch(() => {});
      setResult({ validation, xpEarned: validation.passed ? 10 : 3 });
    } finally {
      setEvaluating(false);
    }
  };

  const k = data?.kanji;

  return (
    <SakuraScreen scrollEnabled={!isDrawing}>
      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} onRetry={() => refetch()}>
        {k && (
          <>
            <SakuraCard style={{ marginBottom: 12 }}>
              <View style={styles.topRow}>
                <View>
                  <Text style={{ fontSize: 24, fontWeight: '900', color: theme.text }}>
                    {k.characterJa} · <Text style={{ color: theme.primary }}>{k.hanViet}</Text>
                  </Text>
                  <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginTop: 2 }}>
                    {k.meaningVi} ({k.strokeCount} nét KanjiVG)
                  </Text>
                </View>
                <SpeakButton text={k.characterJa} size="sm" />
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
                <SakuraChip label={showGuide ? '👁 Hiện chữ mẫu (viết đè)' : '🙈 Ẩn mẫu (tự viết)'} active={showGuide} onPress={() => setShowGuide((v) => !v)} />
                <SakuraChip label={showNumbers ? '123 Hiện số thứ tự nét' : 'Ẩn số nét'} active={showNumbers} color={theme.secondary} onPress={() => setShowNumbers((v) => !v)} />
              </View>
            </SakuraCard>

            <SakuraCard style={{ alignItems: 'center' }}>
              <KanjiStrokeCanvas
                strokes={k.strokes}
                showGuide={showGuide}
                showStrokeNumbers={showNumbers}
                onEvaluate={handleEvaluate}
                onDrawingChange={setIsDrawing}
                evaluating={evaluating}
              />
            </SakuraCard>

            {result && (
              <SakuraCard
                style={{
                  marginTop: 14,
                  borderColor: result.validation.passed ? theme.success : theme.warning,
                  backgroundColor: result.validation.passed ? theme.successSoft : theme.warningSoft,
                }}
              >
                <ChibiMascot
                  mood={result.validation.passed ? 'celebrate' : 'sensei'}
                  size={64}
                  message={`${result.validation.summaryVi}${result.xpEarned > 0 ? ` (+${result.xpEarned} XP!)` : ''}`}
                />
                <View style={{ marginTop: 12, gap: 6 }}>
                  {result.validation.perStrokeResults.map((s) => (
                    <Text key={s.strokeNumber} style={{ fontSize: 12.5, color: theme.text, fontWeight: '600' }}>
                      {s.passed ? '✅' : '⚠️'} {s.feedbackVi}
                    </Text>
                  ))}
                </View>
              </SakuraCard>
            )}
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
