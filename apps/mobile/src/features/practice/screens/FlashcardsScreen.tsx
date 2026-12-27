import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../../components/SakuraPrimitives';
import { FuriganaText } from '../../../components/FuriganaText';
import { SakuraSelect } from '../../../components/SakuraSelect';
import { apiRequest, submitOrQueueReview } from '../../../lib/api';
import { speakJapanese } from '../../../lib/speech';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface LessonQuick {
  id: number;
  code: string;
  jlptCode: string;
  lessonNumber: number;
  titleVi: string;
}

interface FlashcardItem {
  id: number;
  frontJa: string;
  reading: string;
  romaji?: string;
  hanViet?: string | null;
  backVi: string;
  backEn?: string;
  hintVi?: string | null;
  exampleJa?: string | null;
  exampleKana?: string | null;
  exampleVi?: string | null;
  badge: string;
}

interface TaxonomyQuick {
  topics: Array<{ slug: string; nameVi: string; colorHex: string }>;
  wordTypes: Array<{ code: string; nameVi: string; colorHex: string }>;
}

export default function FlashcardsScreen() {
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);
  const params = useLocalSearchParams<{
    type?: string;
    jlpt?: string;
    lessonId?: string;
    topic?: string;
    wordType?: string;
    parentCategory?: string;
    verbGroup?: string;
    transitivity?: string;
    title?: string;
  }>();

  const [deckType, setDeckType] = useState<'vocabulary' | 'kanji' | 'grammar'>(
    params.type === 'kanji' ? 'kanji' : params.type === 'grammar' ? 'grammar' : 'vocabulary'
  );
  const [jlpt, setJlpt] = useState(params.jlpt || 'ALL');
  const [lessonId, setLessonId] = useState<string>(params.lessonId || 'ALL');
  const [topic, setTopic] = useState(params.topic || 'ALL');
  const [wordType, setWordType] = useState(params.wordType || 'ALL');
  const [parentCategory, setParentCategory] = useState(params.parentCategory || 'ALL');
  const [verbGroup, setVerbGroup] = useState(params.verbGroup || 'ALL');
  const [transitivity, setTransitivity] = useState(params.transitivity || 'ALL');
  const [scopeTitle, setScopeTitle] = useState(params.title || '');
  const [cardLimit, setCardLimit] = useState('25');
  const [customLimit, setCustomLimit] = useState('');
  const [autoSpeakOnFlip, setAutoSpeakOnFlip] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (params.type === 'kanji' || params.type === 'vocabulary' || params.type === 'grammar') setDeckType(params.type);
    if (params.jlpt) setJlpt(params.jlpt);
    if (params.lessonId) setLessonId(params.lessonId);
    if (params.topic) setTopic(params.topic);
    if (params.wordType) setWordType(params.wordType);
    if (params.parentCategory) setParentCategory(params.parentCategory);
    if (params.verbGroup) setVerbGroup(params.verbGroup);
    if (params.transitivity) setTransitivity(params.transitivity);
    if (params.title) setScopeTitle(params.title);
    setIdx(0);
    setFlipped(false);
  }, [
    params.type,
    params.jlpt,
    params.lessonId,
    params.topic,
    params.wordType,
    params.parentCategory,
    params.verbGroup,
    params.transitivity,
    params.title,
  ]);

  const translateX = useSharedValue(0);
  const flipProgress = useSharedValue(0);

  useEffect(() => {
    flipProgress.value = withTiming(flipped ? 1 : 0, { duration: 360 });
  }, [flipped, flipProgress]);

  const lessonsQuery = useQuery({
    queryKey: ['jlpt-lessons-fc', jlpt],
    staleTime: 60_000,
    queryFn: () =>
      apiRequest<{ lessons: LessonQuick[] }>(
        `/jlpt/lessons${jlpt !== 'ALL' ? `?jlpt=${jlpt}` : ''}`
      ),
  });

  const taxQuery = useQuery({
    queryKey: ['vocabulary-taxonomy-fc'],
    enabled: deckType === 'vocabulary',
    staleTime: 60_000,
    queryFn: () => apiRequest<TaxonomyQuick>('/vocabulary/taxonomy'),
  });

  const effectiveLimit =
    cardLimit === 'CUSTOM'
      ? String(Math.max(1, parseInt(customLimit, 10) || 25))
      : cardLimit;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['flashcards', deckType, jlpt, lessonId, topic, wordType, parentCategory, verbGroup, transitivity, effectiveLimit],
    queryFn: () => {
      const qs = new URLSearchParams({ type: deckType, limit: effectiveLimit });
      if (jlpt !== 'ALL') qs.set('jlpt', jlpt);
      if (lessonId !== 'ALL') qs.set('lessonId', lessonId);
      if (deckType === 'vocabulary') {
        if (topic !== 'ALL') qs.set('topic', topic);
        if (wordType !== 'ALL') qs.set('wordType', wordType);
        if (parentCategory !== 'ALL') qs.set('parentCategory', parentCategory);
        if (verbGroup !== 'ALL') qs.set('verbGroup', verbGroup);
        if (transitivity !== 'ALL') qs.set('transitivity', transitivity);
      }
      return apiRequest<{ cards: FlashcardItem[] }>(`/reviews/flashcards?${qs.toString()}`);
    },
  });

  const cards = data?.cards ?? [];
  const current = cards[idx % Math.max(1, cards.length)];

  const resetDeckState = () => {
    flipProgress.value = 0;
    translateX.value = 0;
    setIdx(0);
    setFlipped(false);
  };

  const clearCategoryFilters = () => {
    setLessonId('ALL');
    setTopic('ALL');
    setWordType('ALL');
    setParentCategory('ALL');
    setVerbGroup('ALL');
    setTransitivity('ALL');
    setScopeTitle('');
    resetDeckState();
  };

  const handleToggleFlip = () => {
    const nextFlipped = !flipped;
    setFlipped(nextFlipped);
    if (autoSpeakOnFlip && current) {
      speakJapanese(current.frontJa);
    }
  };

  const advanceCard = (remembered: boolean) => {
    if (current && accessToken) {
      submitOrQueueReview({
        skillDomain: deckType,
        itemId: current.id,
        quality: remembered ? 5 : 1,
      }).catch(() => {});
    }
    // Snap immediately to front face so the next card NEVER flashes its answer
    flipProgress.value = 0;
    translateX.value = 0;
    setFlipped(false);
    setIdx((i) => i + 1);
  };

  const panGesture = Gesture.Pan()
    .activeOffsetX([-15, 15])
    .onUpdate((e) => {
      translateX.value = Math.max(-150, Math.min(150, e.translationX));
    })
    .onEnd((e) => {
      if (e.translationX > 85) {
        translateX.value = withSpring(0);
        runOnJS(advanceCard)(true);
      } else if (e.translationX < -85) {
        translateX.value = withSpring(0);
        runOnJS(advanceCard)(false);
      } else {
        translateX.value = withSpring(0);
      }
    });

  const cardAnimStyle = useAnimatedStyle(() => {
    const rotate = interpolate(translateX.value, [-150, 0, 150], [-8, 0, 8]);
    return {
      transform: [{ translateX: translateX.value }, { rotate: `${rotate}deg` }],
    };
  });

  const frontFlipStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(flipProgress.value, [0, 1], [0, 180]);
    const opacity = interpolate(flipProgress.value, [0, 0.49, 0.5, 1], [1, 1, 0, 0]);
    return {
      transform: [{ perspective: 1000 }, { rotateY: `${rotateY}deg` }],
      opacity,
      backfaceVisibility: 'hidden',
    };
  });

  const backFlipStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(flipProgress.value, [0, 1], [180, 360]);
    const opacity = interpolate(flipProgress.value, [0, 0.49, 0.5, 1], [0, 0, 1, 1]);
    return {
      transform: [{ perspective: 1000 }, { rotateY: `${rotateY}deg` }],
      opacity,
      backfaceVisibility: 'hidden',
    };
  });

  const hasCategoryScope =
    lessonId !== 'ALL' ||
    topic !== 'ALL' ||
    wordType !== 'ALL' ||
    parentCategory !== 'ALL' ||
    verbGroup !== 'ALL' ||
    transitivity !== 'ALL';

  return (
    <SakuraScreen>
      {scopeTitle ? (
        <SakuraCard style={{ marginBottom: 10, padding: 11, backgroundColor: theme.secondarySoft, borderColor: theme.secondary }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.secondary, flex: 1 }}>
              🎯 Bộ thẻ đang học: {scopeTitle}
            </Text>
            {hasCategoryScope && (
              <Pressable onPress={clearCategoryFilters}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>Xóa lọc</Text>
              </Pressable>
            )}
          </View>
        </SakuraCard>
      ) : null}

      <SakuraCard style={{ marginBottom: 12, padding: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
            <SakuraChip
              label="Từ vựng"
              active={deckType === 'vocabulary'}
              onPress={() => {
                setDeckType('vocabulary');
                resetDeckState();
              }}
            />
            <SakuraChip
              label="Kanji"
              active={deckType === 'kanji'}
              onPress={() => {
                setDeckType('kanji');
                resetDeckState();
              }}
            />
            <SakuraChip
              label="🧩 Ngữ pháp"
              color={theme.secondary}
              active={deckType === 'grammar'}
              onPress={() => {
                setDeckType('grammar');
                resetDeckState();
              }}
            />
            <SakuraChip
              label={autoSpeakOnFlip ? '🔊 Tự đọc: BẬT' : '🔇 Tự đọc: TẮT'}
              color={theme.primary}
              active={autoSpeakOnFlip}
              onPress={() => setAutoSpeakOnFlip((v) => !v)}
            />
          </View>

          <Pressable
            onPress={() => setShowFilters((v) => !v)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: showFilters ? theme.primary : theme.border,
              backgroundColor: showFilters ? theme.primarySoft : theme.bg,
            }}
          >
            <Ionicons name="options-outline" size={15} color={showFilters ? theme.primary : theme.textSecondary} />
            <Text style={{ fontSize: 12.5, fontWeight: '800', color: showFilters ? theme.primary : theme.text }}>
              {showFilters ? 'Ẩn bộ lọc' : 'Bộ lọc'}
            </Text>
            <Ionicons name={showFilters ? 'chevron-up' : 'chevron-down'} size={14} color={showFilters ? theme.primary : theme.textMuted} />
          </Pressable>
        </View>

        {showFilters && (
          <View style={{ marginTop: 10, gap: 10 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <SakuraSelect
                label="Cấp độ JLPT"
                value={jlpt}
                searchable={false}
                options={[
                  { value: 'ALL', label: 'Mọi cấp độ JLPT' },
                  { value: 'N5', label: 'JLPT N5' },
                  { value: 'N4', label: 'JLPT N4' },
                  { value: 'N3', label: 'JLPT N3' },
                  { value: 'N2', label: 'JLPT N2' },
                  { value: 'N1', label: 'JLPT N1' },
                ]}
                onChange={(val) => {
                  setJlpt(val);
                  setLessonId('ALL');
                  resetDeckState();
                }}
              />
              <SakuraSelect
                label={`Bài học (${lessonsQuery.data?.lessons.length ?? 0} bài)`}
                value={lessonId}
                searchPlaceholder="Tìm số bài hoặc tên bài..."
                options={[
                  { value: 'ALL', label: 'Tất cả bài học' },
                  ...(lessonsQuery.data?.lessons ?? []).map((ls) => ({
                    value: String(ls.id),
                    label: `${ls.jlptCode} · Bài ${ls.lessonNumber}`,
                    sublabel: ls.titleVi,
                  })),
                ]}
                onChange={(val, opt) => {
                  setLessonId(val);
                  setScopeTitle(val === 'ALL' ? '' : `${opt.label}${opt.sublabel ? `: ${opt.sublabel}` : ''}`);
                  resetDeckState();
                }}
              />
              <SakuraSelect
                label="Số thẻ hiển thị"
                value={cardLimit}
                searchable={false}
                options={[
                  { value: 'ALL', label: 'Toàn bộ (Tất cả thẻ)' },
                  { value: '10', label: '10 thẻ' },
                  { value: '20', label: '20 thẻ' },
                  { value: '25', label: '25 thẻ (Mặc định)' },
                  { value: '35', label: '35 thẻ' },
                  { value: '50', label: '50 thẻ' },
                  { value: '100', label: '100 thẻ' },
                  { value: 'CUSTOM', label: 'Nhập số lượng tùy thích...' },
                ]}
                onChange={(val) => {
                  setCardLimit(val);
                  resetDeckState();
                }}
              />
              {cardLimit === 'CUSTOM' && (
                <View style={{ minWidth: 130, flex: 1 }}>
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textMuted, marginBottom: 4 }}>
                    Số thẻ tùy thích
                  </Text>
                  <TextInput
                    value={customLimit}
                    onChangeText={(txt) => {
                      setCustomLimit(txt.replace(/[^0-9]/g, ''));
                      resetDeckState();
                    }}
                    keyboardType="number-pad"
                    placeholder="VD: 15, 40, 80..."
                    placeholderTextColor={theme.textMuted}
                    style={{
                      backgroundColor: theme.inputBg,
                      borderColor: theme.border,
                      borderWidth: 1,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      fontSize: 13.5,
                      fontWeight: '700',
                      color: theme.text,
                    }}
                  />
                </View>
              )}
            </View>

            {deckType === 'vocabulary' && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <SakuraSelect
                  label="Chủ đề"
                  value={topic}
                  searchPlaceholder="Tìm chủ đề..."
                  options={[
                    { value: 'ALL', label: 'Mọi chủ đề' },
                    ...(taxQuery.data?.topics ?? []).map((tp) => ({
                      value: tp.slug,
                      label: tp.nameVi,
                    })),
                  ]}
                  onChange={(val, opt) => {
                    setTopic(val);
                    setScopeTitle(val === 'ALL' ? '' : `Chủ đề: ${opt.label}`);
                    resetDeckState();
                  }}
                />
                <SakuraSelect
                  label="Nhóm động từ"
                  value={verbGroup}
                  searchable={false}
                  options={[
                    { value: 'ALL', label: 'Mọi nhóm động từ' },
                    { value: '1', label: 'ĐT Nhóm 1 (五段)' },
                    { value: '2', label: 'ĐT Nhóm 2 (一段)' },
                    { value: '3', label: 'ĐT Nhóm 3 (する/来る)' },
                  ]}
                  onChange={(val, opt) => {
                    setVerbGroup(val);
                    if (val !== 'ALL') {
                      setWordType('ALL');
                      setParentCategory('verb');
                      setScopeTitle(opt.label);
                    }
                    resetDeckState();
                  }}
                />
                <SakuraSelect
                  label="Loại từ"
                  value={wordType}
                  searchable={false}
                  options={[
                    { value: 'ALL', label: 'Mọi loại từ' },
                    { value: 'noun_common', label: 'Danh từ' },
                    { value: 'noun_suru', label: 'Danh từ する' },
                    { value: 'adj_i', label: 'Tính từ い' },
                    { value: 'adj_na', label: 'Tính từ な' },
                    { value: 'adverb', label: 'Trạng từ' },
                  ]}
                  onChange={(val, opt) => {
                    setWordType(val);
                    if (val !== 'ALL') {
                      setVerbGroup('ALL');
                      setParentCategory('ALL');
                      setScopeTitle(`Loại từ: ${opt.label}`);
                    }
                    resetDeckState();
                  }}
                />
              </View>
            )}
          </View>
        )}
      </SakuraCard>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && !current}
        emptyTitle="Chưa có thẻ khớp bộ lọc này"
        emptySubtitle="Hãy thử chuyển cấp độ JLPT về 'Mọi JLPT' hoặc chọn nhóm từ khác."
        onRetry={() => refetch()}
      >
        {current && (
          <View>
            <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textMuted, textAlign: 'center', marginBottom: 10 }}>
              Thẻ {(idx % cards.length) + 1} / {cards.length} · Vuốt trái (Chưa thuộc) · Vuốt phải (Đã thuộc) · Chạm để lật
            </Text>

            <View style={{ overflow: 'hidden', width: '100%', paddingVertical: 4 }}>
              <GestureDetector gesture={panGesture}>
                <Animated.View style={cardAnimStyle}>
                  <Pressable onPress={handleToggleFlip}>
                    <View style={styles.flipContainer}>
                      {/* Mặt trước thẻ */}
                      <Animated.View
                        pointerEvents={flipped ? 'none' : 'auto'}
                        style={[styles.flipFace, frontFlipStyle, { zIndex: flipped ? 0 : 1 }]}
                      >
                        <SakuraCard style={[styles.flashcard, { borderColor: theme.primary, borderWidth: 2 }]}>
                          <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.secondary, textAlign: 'center' }}>
                            {current.badge}
                          </Text>
                          <Text
                            style={[
                              styles.frontText,
                              { color: theme.text, fontSize: deckType === 'grammar' ? 32 : 46 },
                            ]}
                          >
                            {current.frontJa}
                          </Text>
                          <SpeakButton text={current.frontJa} label="Nghe" />
                          <Text style={{ fontSize: 13.5, color: theme.textMuted, marginTop: 24, textAlign: 'center' }}>
                            👆 Chạm để lật thẻ {autoSpeakOnFlip ? '(tự động đọc)' : ''} · Vuốt trái / phải
                          </Text>
                        </SakuraCard>
                      </Animated.View>

                      {/* Mặt sau thẻ */}
                      <Animated.View
                        pointerEvents={flipped ? 'auto' : 'none'}
                        style={[styles.flipFace, styles.flipBackFace, backFlipStyle, { zIndex: flipped ? 1 : 0 }]}
                      >
                        <SakuraCard style={[styles.flashcard, { borderColor: theme.secondary, borderWidth: 2 }]}>
                          <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary, textAlign: 'center' }}>
                            {current.badge}
                          </Text>
                          <Text style={{ fontSize: deckType === 'grammar' ? 24 : 28, fontWeight: '900', color: theme.text, marginTop: 6, textAlign: 'center' }}>
                            {current.frontJa}
                          </Text>
                          <SpeakButton text={current.frontJa} label="Nghe lại" />
                          <View style={styles.backArea}>
                            <Text style={{ fontSize: deckType === 'grammar' ? 16 : 20, fontWeight: '900', color: theme.primary, textAlign: 'center' }}>
                              {deckType === 'grammar' && current.reading ? `📐 ${current.reading}` : current.reading}
                            </Text>
                          {current.romaji && <Text style={{ fontSize: 13, color: theme.textMuted }}>{current.romaji}</Text>}
                          {current.hanViet && (
                            <Text style={{ fontSize: 14, fontWeight: '800', color: theme.secondary, marginTop: 4 }}>
                              【{current.hanViet}】
                            </Text>
                          )}
                          <Text style={{ fontSize: 21, fontWeight: '900', color: theme.text, marginTop: 10, textAlign: 'center' }}>
                            {current.backVi}
                          </Text>
                          {current.hintVi && (
                            <Text style={{ fontSize: 12.5, color: theme.textSecondary, textAlign: 'center', marginTop: 8 }}>
                              💡 {current.hintVi}
                            </Text>
                          )}
                          {current.exampleJa && (
                            <View
                              style={{
                                marginTop: 12,
                                padding: 10,
                                borderRadius: 12,
                                backgroundColor: theme.bgSoft,
                                borderWidth: 1,
                                borderColor: theme.border,
                                width: '100%',
                              }}
                            >
                              <FuriganaText
                                textJa={current.exampleJa}
                                readingKana={current.exampleKana ?? ''}
                                showFurigana={Boolean(current.exampleKana)}
                                fontSize={15}
                                rubySize={10}
                                textColor={theme.text}
                                rubyColor={theme.primary}
                                highlightParticles
                                highlightPattern={deckType === 'grammar' ? current.frontJa : null}
                              />
                              {current.exampleVi && (
                                <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 4 }}>
                                  🇻🇳 {current.exampleVi}
                                </Text>
                              )}
                            </View>
                          )}
                        </View>
                      </SakuraCard>
                    </Animated.View>
                  </View>
                </Pressable>
              </Animated.View>
            </GestureDetector>
            </View>

            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
              <SakuraButton title="← Chưa thuộc" icon="close-circle" variant="danger" onPress={() => advanceCard(false)} style={{ flex: 1 }} />
              <SakuraButton title="Đã thuộc →" icon="checkmark-circle" onPress={() => advanceCard(true)} style={{ flex: 1 }} />
            </View>
          </View>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  flipContainer: { minHeight: 320, position: 'relative' },
  flipFace: { width: '100%' },
  flipBackFace: { position: 'absolute', top: 0, left: 0, right: 0 },
  flashcard: { minHeight: 315, alignItems: 'center', justifyContent: 'center', padding: 22 },
  frontText: { fontSize: 46, fontWeight: '900', marginVertical: 16, textAlign: 'center' },
  backArea: { alignItems: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F3C7D9', width: '100%' },
});
