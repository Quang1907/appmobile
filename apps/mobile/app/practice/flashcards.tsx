import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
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

interface FlashcardItem {
  id: number;
  frontJa: string;
  reading: string;
  romaji?: string;
  hanViet?: string | null;
  backVi: string;
  backEn?: string;
  hintVi?: string | null;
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
    topic?: string;
    wordType?: string;
    parentCategory?: string;
    verbGroup?: string;
    transitivity?: string;
    title?: string;
  }>();

  const [deckType, setDeckType] = useState<'vocabulary' | 'kanji'>(
    params.type === 'kanji' ? 'kanji' : 'vocabulary'
  );
  const [jlpt, setJlpt] = useState(params.jlpt || 'ALL');
  const [topic, setTopic] = useState(params.topic || 'ALL');
  const [wordType, setWordType] = useState(params.wordType || 'ALL');
  const [parentCategory, setParentCategory] = useState(params.parentCategory || 'ALL');
  const [verbGroup, setVerbGroup] = useState(params.verbGroup || 'ALL');
  const [transitivity, setTransitivity] = useState(params.transitivity || 'ALL');
  const [scopeTitle, setScopeTitle] = useState(params.title || '');
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (params.type === 'kanji' || params.type === 'vocabulary') setDeckType(params.type);
    if (params.jlpt) setJlpt(params.jlpt);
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
    params.topic,
    params.wordType,
    params.parentCategory,
    params.verbGroup,
    params.transitivity,
    params.title,
  ]);

  const translateX = useSharedValue(0);

  const taxQuery = useQuery({
    queryKey: ['vocabulary-taxonomy-fc'],
    enabled: deckType === 'vocabulary',
    staleTime: 60_000,
    queryFn: () => apiRequest<TaxonomyQuick>('/vocabulary/taxonomy'),
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['flashcards', deckType, jlpt, topic, wordType, parentCategory, verbGroup, transitivity],
    queryFn: () => {
      const qs = new URLSearchParams({ type: deckType });
      if (jlpt !== 'ALL') qs.set('jlpt', jlpt);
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
    setIdx(0);
    setFlipped(false);
  };

  const clearCategoryFilters = () => {
    setTopic('ALL');
    setWordType('ALL');
    setParentCategory('ALL');
    setVerbGroup('ALL');
    setTransitivity('ALL');
    setScopeTitle('');
    resetDeckState();
  };

  const advanceCard = (remembered: boolean) => {
    if (current && accessToken) {
      submitOrQueueReview({
        skillDomain: deckType,
        itemId: current.id,
        quality: remembered ? 5 : 1,
      }).catch(() => {});
    }
    setFlipped(false);
    setIdx((i) => i + 1);
  };

  const panGesture = Gesture.Pan()
    .onUpdate((e) => {
      translateX.value = e.translationX;
    })
    .onEnd((e) => {
      if (e.translationX > 95) {
        translateX.value = withSpring(0);
        runOnJS(advanceCard)(true);
      } else if (e.translationX < -95) {
        translateX.value = withSpring(0);
        runOnJS(advanceCard)(false);
      } else {
        translateX.value = withSpring(0);
      }
    });

  const cardAnimStyle = useAnimatedStyle(() => {
    const rotate = interpolate(translateX.value, [-200, 0, 200], [-10, 0, 10]);
    return {
      transform: [{ translateX: translateX.value }, { rotate: `${rotate}deg` }],
    };
  });

  const hasCategoryScope =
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
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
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
          {['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'].map((lvl) => (
            <SakuraChip
              key={lvl}
              label={lvl === 'ALL' ? 'Mọi JLPT' : lvl}
              color={theme.secondary}
              active={jlpt === lvl}
              onPress={() => {
                setJlpt(lvl);
                resetDeckState();
              }}
            />
          ))}
        </View>

        {deckType === 'vocabulary' && (
          <>
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textMuted, marginTop: 4, marginBottom: 4 }}>
              Lọc nhanh theo Chủ đề:
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <SakuraChip
                label="Mọi chủ đề"
                active={topic === 'ALL'}
                onPress={() => {
                  setTopic('ALL');
                  setScopeTitle('');
                  resetDeckState();
                }}
              />
              {(taxQuery.data?.topics ?? []).map((tp) => (
                <SakuraChip
                  key={tp.slug}
                  label={tp.nameVi}
                  color={tp.colorHex}
                  active={topic === tp.slug}
                  onPress={() => {
                    setTopic(tp.slug);
                    setScopeTitle(`Chủ đề: ${tp.nameVi}`);
                    resetDeckState();
                  }}
                />
              ))}
            </ScrollView>

            <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textMuted, marginTop: 4, marginBottom: 4 }}>
              Lọc theo Loại từ & Nhóm động từ:
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {[
                { k: 'ALL', l: 'Mọi nhóm ĐT' },
                { k: '1', l: 'ĐT Nhóm 1 (五段)' },
                { k: '2', l: 'ĐT Nhóm 2 (一段)' },
                { k: '3', l: 'ĐT Nhóm 3 (する/来る)' },
              ].map((vg) => (
                <SakuraChip
                  key={`vg-${vg.k}`}
                  label={vg.l}
                  color={theme.secondary}
                  active={verbGroup === vg.k}
                  onPress={() => {
                    setVerbGroup(vg.k);
                    if (vg.k !== 'ALL') {
                      setWordType('ALL');
                      setParentCategory('verb');
                      setScopeTitle(vg.l);
                    }
                    resetDeckState();
                  }}
                />
              ))}
              {[
                { k: 'ALL', l: 'Mọi loại từ' },
                { k: 'noun_common', l: 'Danh từ' },
                { k: 'noun_suru', l: 'Danh từ する' },
                { k: 'adj_i', l: 'Tính từ い' },
                { k: 'adj_na', l: 'Tính từ な' },
                { k: 'adverb', l: 'Trạng từ' },
              ].map((wt) => (
                <SakuraChip
                  key={`wt-${wt.k}`}
                  label={wt.l}
                  color={theme.sky}
                  active={wordType === wt.k}
                  onPress={() => {
                    setWordType(wt.k);
                    if (wt.k !== 'ALL') {
                      setVerbGroup('ALL');
                      setParentCategory('ALL');
                      setScopeTitle(`Loại từ: ${wt.l}`);
                    }
                    resetDeckState();
                  }}
                />
              ))}
            </ScrollView>
          </>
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

            <GestureDetector gesture={panGesture}>
              <Animated.View style={cardAnimStyle}>
                <Pressable onPress={() => setFlipped((f) => !f)}>
                  <SakuraCard style={[styles.flashcard, { borderColor: flipped ? theme.secondary : theme.primary, borderWidth: 2 }]}>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.secondary, textAlign: 'center' }}>
                      {current.badge}
                    </Text>
                    <Text style={[styles.frontText, { color: theme.text }]}>{current.frontJa}</Text>
                    <SpeakButton text={current.frontJa} label="Nghe" />

                    {flipped ? (
                      <View style={styles.backArea}>
                        <Text style={{ fontSize: 20, fontWeight: '900', color: theme.primary, textAlign: 'center' }}>
                          {current.reading}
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
                      </View>
                    ) : (
                      <Text style={{ fontSize: 13.5, color: theme.textMuted, marginTop: 28 }}>
                        👆 Chạm để lật thẻ hoặc vuốt trái / phải
                      </Text>
                    )}
                  </SakuraCard>
                </Pressable>
              </Animated.View>
            </GestureDetector>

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
  flashcard: { minHeight: 295, alignItems: 'center', justifyContent: 'center', padding: 24 },
  frontText: { fontSize: 46, fontWeight: '900', marginVertical: 16, textAlign: 'center' },
  backArea: { alignItems: 'center', marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#F3C7D9', width: '100%' },
});
