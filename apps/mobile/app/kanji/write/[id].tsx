import { Ionicons } from '@expo/vector-icons';
import {
  validateKanjiDrawing,
  type KanjiStrokeData,
  type Point2D,
  type StrokeValidationResult,
} from '@sakura/shared';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KanjiStrokeCanvas } from '../../../src/components/KanjiStrokeCanvas';
import {
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../../src/components/SakuraPrimitives';
import { apiRequest, submitOrQueueReview } from '../../../src/services/api';
import { offlineDb } from '../../../src/storage/offlineDb';
import { sakuraAlert } from '../../../src/store/useAlertStore';
import { useSakuraTheme } from '../../../src/theme/sakuraTheme';

interface KanjiWriteDetail {
  id: number;
  characterJa: string;
  hanViet: string;
  meaningVi: string;
  strokeCount: number;
  mnemonicVi: string;
  strokes: KanjiStrokeData[];
}

export default function KanjiWritePracticeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useSakuraTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [showGuide, setShowGuide] = useState(true);
  const [showNumbers, setShowNumbers] = useState(true);
  const [demoSignal, setDemoSignal] = useState(0);
  const [clearSignal, setClearSignal] = useState(0);
  const [evaluating, setEvaluating] = useState(false);
  const [result, setResult] = useState<{ validation: StrokeValidationResult; xpEarned: number } | null>(null);

  const canvasSize = useMemo(() => {
    // Fit header card + drawing box + 1-row tools + CTA cleanly inside a single viewport without scrolling
    const maxByWidth = Math.min(width - 48, 340);
    const maxByHeight = height - insets.top - insets.bottom - 355;
    return Math.max(200, Math.min(310, Math.floor(maxByWidth), Math.floor(maxByHeight)));
  }, [width, height, insets.top, insets.bottom]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['kanji-detail', id],
    queryFn: async () => {
      try {
        return await apiRequest<{ kanji: KanjiWriteDetail }>(`/kanji/${id}`);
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

  const openEvaluationPopup = (
    kanji: KanjiWriteDetail,
    res: { validation: StrokeValidationResult; xpEarned: number }
  ) => {
    const passed = res.validation.passed;
    const score = res.validation.overallScore;
    sakuraAlert.show({
      tone: passed ? 'success' : 'warning',
      badge: passed
        ? `Đạt ${score}%${res.xpEarned > 0 ? ` · +${res.xpEarned} XP` : ''}`
        : `${score}% · Cần luyện thêm`,
      title: passed
        ? `Viết chuẩn chữ ${kanji.characterJa} (${kanji.hanViet})!`
        : `Chưa đạt chuẩn chữ ${kanji.characterJa} (${kanji.hanViet})`,
      message: res.validation.summaryVi,
      details: res.validation.perStrokeResults.map(
        (s) => `${s.passed ? '✅' : '⚠️'} ${s.feedbackVi}`
      ),
      primaryLabel: 'Vẽ lại nét mới',
      secondaryLabel: 'Giữ nét vẽ',
      onConfirm: () => setClearSignal((c) => c + 1),
    });
  };

  const handleEvaluate = async (drawnStrokes: Point2D[][], size: number) => {
    if (!data?.kanji) return;
    const kanji = data.kanji;
    setEvaluating(true);
    try {
      const res = await apiRequest<{ validation: StrokeValidationResult; xpEarned: number }>(
        `/kanji/${kanji.id}/check-writing`,
        {
          method: 'POST',
          body: { canvasSize: size, strokes: drawnStrokes },
        }
      );
      setResult(res);
      openEvaluationPopup(kanji, res);
    } catch {
      // Offline local KanjiVG validation using shared engine + queue SRS review!
      const validation = validateKanjiDrawing(kanji.strokes, drawnStrokes, size);
      await submitOrQueueReview({
        skillDomain: 'kanji',
        itemId: kanji.id,
        quality: validation.passed ? 4 : 1,
      }).catch(() => {});
      const localRes = { validation, xpEarned: validation.passed ? 10 : 3 };
      setResult(localRes);
      openEvaluationPopup(kanji, localRes);
    } finally {
      setEvaluating(false);
    }
  };

  const k = data?.kanji;

  return (
    <>
      <Stack.Screen options={{ title: 'Luyện viết KanjiVG', gestureEnabled: false }} />
      {/* Non-scrolling fixed studio layout prevents ANY accidental UI dragging when drawing strokes */}
      <SakuraScreen
        scroll={false}
        avoidKeyboard={false}
        maxWidth={560}
        contentStyle={styles.screenBody}
      >
        <SakuraStateView
          loading={isLoading}
          error={error ? (error as Error).message : null}
          onRetry={() => refetch()}
        >
          {k && (
            <View style={styles.studioWrap}>
              {/* Compact header card */}
              <SakuraCard style={styles.headerCard}>
                <View style={styles.topRow}>
                  <View style={styles.titleBlock}>
                    <Text style={[styles.kanjiTitle, { color: theme.text }]} numberOfLines={1}>
                      {k.characterJa} · <Text style={{ color: theme.primary }}>{k.hanViet}</Text>
                    </Text>
                    <Text style={[styles.meaningText, { color: theme.textSecondary }]} numberOfLines={1}>
                      {k.meaningVi} ({k.strokeCount} nét KanjiVG)
                    </Text>
                  </View>

                  <View style={styles.headerActions}>
                    {k.mnemonicVi ? (
                      <Pressable
                        onPress={() =>
                          sakuraAlert.info(`Mẹo nhớ chữ ${k.characterJa} (${k.hanViet})`, k.mnemonicVi, {
                            badge: `${k.strokeCount} nét KanjiVG`,
                          })
                        }
                        style={[
                          styles.mnemonicBtn,
                          { backgroundColor: theme.secondarySoft, borderColor: theme.secondary },
                        ]}
                      >
                        <Ionicons name="bulb-outline" size={14} color={theme.secondary} />
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.secondary, marginLeft: 3 }}>
                          Mẹo
                        </Text>
                      </Pressable>
                    ) : null}
                    <SpeakButton text={k.characterJa} size="sm" />
                  </View>
                </View>

                {/* Slim 1-row display toggles */}
                <View style={styles.toggleRow}>
                  <Pressable
                    onPress={() => setShowGuide((v) => !v)}
                    style={[
                      styles.togglePill,
                      {
                        backgroundColor: showGuide ? theme.primary : theme.bgSoft,
                        borderColor: showGuide ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={showGuide ? 'eye' : 'eye-off'}
                      size={13}
                      color={showGuide ? '#FFFFFF' : theme.textSecondary}
                    />
                    <Text
                      style={[
                        styles.toggleText,
                        { color: showGuide ? '#FFFFFF' : theme.textSecondary },
                      ]}
                    >
                      {showGuide ? 'Hiện mẫu' : 'Tự viết'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setShowNumbers((v) => !v)}
                    style={[
                      styles.togglePill,
                      {
                        backgroundColor: showNumbers ? theme.secondary : theme.bgSoft,
                        borderColor: showNumbers ? theme.secondary : theme.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name="list-outline"
                      size={13}
                      color={showNumbers ? '#FFFFFF' : theme.textSecondary}
                    />
                    <Text
                      style={[
                        styles.toggleText,
                        { color: showNumbers ? '#FFFFFF' : theme.textSecondary },
                      ]}
                    >
                      {showNumbers ? 'Số nét: Bật' : 'Số nét: Tắt'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      if (!showGuide) setShowGuide(true);
                      setDemoSignal((s) => s + 1);
                    }}
                    style={[
                      styles.togglePill,
                      {
                        backgroundColor: theme.primarySoft,
                        borderColor: theme.borderStrong,
                      },
                    ]}
                  >
                    <Ionicons name="sparkles" size={13} color={theme.primary} />
                    <Text style={[styles.toggleText, { color: theme.primary }]}>Chạy mẫu</Text>
                  </Pressable>
                </View>
              </SakuraCard>

              {/* Centered drawing canvas card */}
              <SakuraCard style={styles.canvasCard}>
                <KanjiStrokeCanvas
                  strokes={k.strokes}
                  canvasSize={canvasSize}
                  showGuide={showGuide}
                  showStrokeNumbers={showNumbers}
                  demoSignal={demoSignal}
                  clearSignal={clearSignal}
                  lastScoreBadge={
                    result
                      ? {
                          score: result.validation.overallScore,
                          passed: result.validation.passed,
                        }
                      : null
                  }
                  onPressLastResult={result ? () => openEvaluationPopup(k, result) : undefined}
                  onEvaluate={handleEvaluate}
                  evaluating={evaluating}
                />
              </SakuraCard>
            </View>
          )}
        </SakuraStateView>
      </SakuraScreen>
    </>
  );
}

const styles = StyleSheet.create({
  screenBody: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 12,
  },
  studioWrap: {
    flex: 1,
    justifyContent: 'center',
    gap: 10,
  },
  headerCard: {
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
  },
  kanjiTitle: {
    fontSize: 21,
    fontWeight: '900',
  },
  meaningText: {
    fontSize: 12.5,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mnemonicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 9,
  },
  togglePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  toggleText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  canvasCard: {
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
});
