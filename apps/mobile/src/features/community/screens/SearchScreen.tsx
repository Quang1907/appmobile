import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KanjiHandwritingPad } from '../../kanji/components/KanjiHandwritingPad';
import { JlptBadge, PosBadge } from '../../../components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SectionHeader,
  SpeakButton,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { startSpeechRecognition, type SpeechRecognitionHandle } from '../../../lib/speech';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

type SearchScope = 'all' | 'vocabulary' | 'kanji' | 'grammar' | 'lessons' | 'radicals';

interface UnifiedSearchResponse {
  query: string;
  scope: SearchScope;
  jlpt: string;
  counts: {
    vocabulary: number;
    kanji: number;
    grammar: number;
    lessons: number;
    radicals: number;
    total: number;
  };
  vocabulary: Array<{
    id: number;
    kanji: string | null;
    hiragana: string;
    katakana: string | null;
    romaji: string;
    hanViet: string | null;
    meaningVi: string;
    jlptCode: string;
    wordTypeCode: string;
    wordTypeNameVi: string;
    verbGroupNumber: number | null;
    lessonNumber: number | null;
  }>;
  kanji: Array<{
    id: number;
    characterJa: string;
    hanViet: string;
    meaningVi: string;
    strokeCount: number;
    jlptCode: string;
  }>;
  grammar: Array<{
    id: number;
    slug: string;
    titleJa: string;
    titleRomaji: string;
    meaningVi: string;
    summaryVi: string;
    jlptCode: string;
    lessonId: number | null;
    lessonNumber: number | null;
  }>;
  lessons: Array<{
    id: number;
    code: string;
    lessonNumber: number;
    titleVi: string;
    titleJa: string;
    summaryVi: string;
    jlptCode: string;
    grammarCount: number;
    vocabCount: number;
  }>;
  radicals: Array<{
    id: number;
    radicalNumber: number;
    characterJa: string;
    nameVi: string;
    nameJa: string;
    meaningVi: string;
    strokeCount: number;
  }>;
}

const QUICK_QUERIES = [
  { q: 'あとで', label: '～あとで (NP)' },
  { q: '食べる', label: '食べる (TV)' },
  { q: '食', label: '食 (Kanji)' },
  { q: 'ながら', label: '～ながら (NP)' },
  { q: 'のに', label: '～のに (NP)' },
  { q: '水', label: '水 (Kanji/Bộ)' },
  { q: 'học', label: 'học (Nghĩa VI)' },
  { q: 'kính ngữ', label: 'Kính ngữ' },
];

const SCOPES: Array<{ key: SearchScope; label: string; emoji: string }> = [
  { key: 'all', label: 'Tất cả', emoji: '✨' },
  { key: 'vocabulary', label: 'Từ vựng', emoji: '🔤' },
  { key: 'kanji', label: 'Kanji', emoji: '漢' },
  { key: 'grammar', label: 'Ngữ pháp', emoji: '🧩' },
  { key: 'lessons', label: 'Bài học', emoji: '📚' },
  { key: 'radicals', label: 'Bộ thủ', emoji: '🈷' },
];

export default function GlobalSearchScreen() {
  const params = useLocalSearchParams<{ q?: string; scope?: string; jlpt?: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [queryText, setQueryText] = useState(params.q || '');
  const [debouncedQ, setDebouncedQ] = useState((params.q || '').trim());
  const [scope, setScope] = useState<SearchScope>(
    params.scope && ['all', 'vocabulary', 'kanji', 'grammar', 'lessons', 'radicals'].includes(params.scope)
      ? (params.scope as SearchScope)
      : 'all'
  );
  const [jlpt, setJlpt] = useState(params.jlpt || 'ALL');
  const [recentQueries, setRecentQueries] = useState<string[]>([]);

  // Voice & Kanji Handwriting search controls
  const [showHandwriting, setShowHandwriting] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'ja-JP' | 'vi-VN'>('ja-JP');
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const speechHandleRef = useRef<SpeechRecognitionHandle | null>(null);

  useEffect(() => {
    return () => {
      speechHandleRef.current?.stop();
    };
  }, []);

  const toggleVoiceSearch = () => {
    if (isListening) {
      speechHandleRef.current?.stop();
      setIsListening(false);
      return;
    }
    setVoiceNote(null);
    setShowHandwriting(false);
    setIsListening(true);
    speechHandleRef.current = startSpeechRecognition(
      {
        onResult: (transcript) => {
          const clean = transcript.replace(/[。、.,!?！？]+$/g, '').trim();
          if (clean) {
            setQueryText(clean);
            setDebouncedQ(clean);
          }
        },
        onError: (msg) => {
          setVoiceNote(msg);
          setIsListening(false);
        },
        onEnd: () => {
          setIsListening(false);
        },
      },
      voiceLang
    );
  };

  useEffect(() => {
    const t = setTimeout(() => {
      const trimmed = queryText.trim();
      setDebouncedQ(trimmed);
      if (trimmed.length >= 2) {
        setRecentQueries((prev) => [trimmed, ...prev.filter((x) => x !== trimmed)].slice(0, 8));
      }
    }, 240);
    return () => clearTimeout(t);
  }, [queryText]);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['unified-search', debouncedQ, scope, jlpt],
    enabled: debouncedQ.length > 0,
    queryFn: () => {
      const qs = new URLSearchParams({
        q: debouncedQ,
        scope,
        jlpt,
        limit: scope === 'all' ? '12' : '40',
      });
      return apiRequest<UnifiedSearchResponse>(`/search?${qs.toString()}`);
    },
  });

  const getScopeCount = (k: SearchScope): number => {
    if (!data) return 0;
    if (k === 'all') return data.counts.total;
    return data.counts[k];
  };

  return (
    <SakuraScreen>
      {/* Prominent Unified Search Input */}
      <SakuraCard style={{ padding: 12 }}>
        <View style={[styles.searchInputRow, { backgroundColor: theme.inputBg, borderColor: theme.primary }]}>
          <Ionicons name="search" size={18} color={theme.primary} />
          <TextInput
            ref={inputRef}
            value={queryText}
            onChangeText={setQueryText}
            autoFocus={!params.q}
            placeholder="Tìm từ vựng, Kanji, ngữ pháp, bài học (Kanji / Kana / Romaji / Hán Việt / nghĩa)..."
            placeholderTextColor={theme.textMuted}
            returnKeyType="search"
            onSubmitEditing={() => setDebouncedQ(queryText.trim())}
            style={[styles.searchInput, { color: theme.text }]}
          />
          {queryText.length > 0 && (
            <Pressable
              onPress={() => {
                setQueryText('');
                setDebouncedQ('');
                inputRef.current?.focus();
              }}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          )}
        </View>

        {/* Voice Search & Handwriting Kanji Action Strip */}
        <View style={styles.inputToolsRow}>
          <Pressable
            onPress={toggleVoiceSearch}
            style={[
              styles.inputToolBtn,
              {
                backgroundColor: isListening ? theme.danger : theme.primarySoft,
                borderColor: isListening ? theme.danger : theme.primary + '55',
              },
            ]}
          >
            <Ionicons name={isListening ? 'stop-circle' : 'mic'} size={15} color={isListening ? '#FFF' : theme.primary} />
            <Text style={{ fontSize: 12, fontWeight: '800', color: isListening ? '#FFF' : theme.primary }}>
              {isListening ? 'Đang nghe... (Dừng)' : 'Tìm bằng giọng nói'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setVoiceLang((l) => (l === 'ja-JP' ? 'vi-VN' : 'ja-JP'))}
            style={[styles.langToggleBtn, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}
          >
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textSecondary }}>
              {voiceLang === 'ja-JP' ? '🇯🇵 Nhật' : '🇻🇳 Việt'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              if (isListening) {
                speechHandleRef.current?.stop();
                setIsListening(false);
              }
              setShowHandwriting((v) => !v);
            }}
            style={[
              styles.inputToolBtn,
              {
                backgroundColor: showHandwriting ? theme.secondary : theme.secondarySoft,
                borderColor: showHandwriting ? theme.secondary : theme.secondary + '55',
              },
            ]}
          >
            <Ionicons name="brush" size={15} color={showHandwriting ? '#FFF' : theme.secondary} />
            <Text style={{ fontSize: 12, fontWeight: '800', color: showHandwriting ? '#FFF' : theme.secondary }}>
              {showHandwriting ? 'Đóng bảng vẽ' : 'Vẽ chữ Kanji'}
            </Text>
          </Pressable>
        </View>

        {isListening && (
          <View style={[styles.voiceBanner, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}>
            <Ionicons name="radio" size={16} color={theme.primary} />
            <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.primary, flex: 1 }}>
              Đang lắng nghe ({voiceLang === 'ja-JP' ? 'Tiếng Nhật — vd: たべる, あとで' : 'Tiếng Việt — vd: ăn, học tập'})...
            </Text>
          </View>
        )}

        {voiceNote && (
          <Text style={{ fontSize: 11.5, color: theme.warning, fontWeight: '700', marginTop: 6 }}>
            ⚠️ {voiceNote}
          </Text>
        )}

        {showHandwriting && (
          <KanjiHandwritingPad
            onSelectCharacter={(ch) => {
              const next = `${queryText}${ch}`;
              setQueryText(next);
              setDebouncedQ(next.trim());
            }}
            onClose={() => setShowHandwriting(false)}
          />
        )}

        {/* Scope Selector Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
          {SCOPES.map((sc) => {
            const active = scope === sc.key;
            const cnt = debouncedQ ? getScopeCount(sc.key) : null;
            return (
              <Pressable
                key={sc.key}
                onPress={() => setScope(sc.key)}
                style={[
                  styles.scopePill,
                  {
                    backgroundColor: active ? theme.primary : theme.bgSoft,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFF' : theme.textSecondary }}>
                  {sc.emoji} {sc.label}
                  {cnt !== null ? ` (${cnt})` : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* JLPT Level Filter */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 7 }}>
          {['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'].map((lvl) => {
            const active = jlpt === lvl;
            return (
              <Pressable
                key={lvl}
                onPress={() => setJlpt(lvl)}
                style={[
                  styles.jlptPill,
                  {
                    backgroundColor: active ? theme.secondary : theme.bgSoft,
                    borderColor: active ? theme.secondary : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFF' : theme.textSecondary }}>
                  {lvl === 'ALL' ? 'Mọi cấp JLPT' : lvl}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </SakuraCard>

      {/* Initial Empty State: Suggestions + Recent Searches */}
      {!debouncedQ && (
        <View style={{ marginTop: 14 }}>
          {recentQueries.length > 0 && (
            <SakuraCard style={{ marginBottom: 12, padding: 13 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 13, fontWeight: '900', color: theme.text }}>🕒 Tìm kiếm gần đây</Text>
                <Pressable onPress={() => setRecentQueries([])}>
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textMuted }}>Xóa lịch sử</Text>
                </Pressable>
              </View>
              <View style={styles.chipWrap}>
                {recentQueries.map((rq) => (
                  <Pressable
                    key={rq}
                    onPress={() => {
                      setQueryText(rq);
                      setDebouncedQ(rq);
                    }}
                    style={[styles.suggestChip, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}
                  >
                    <Ionicons name="time-outline" size={12} color={theme.textMuted} />
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.text }}>{rq}</Text>
                  </Pressable>
                ))}
              </View>
            </SakuraCard>
          )}

          <SakuraCard style={{ padding: 14 }}>
            <Text style={{ fontSize: 14, fontWeight: '900', color: theme.text }}>
              🔍 Gợi ý tra cứu nhanh toàn hệ thống
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
              Hỗ trợ tìm đồng thời 8.042 từ vựng · 2.389 Kanji · 1.109 ngữ pháp · 110 bài học · 214 bộ thủ
            </Text>
            <View style={styles.chipWrap}>
              {QUICK_QUERIES.map((item) => (
                <Pressable
                  key={item.q}
                  onPress={() => {
                    setQueryText(item.q);
                    setDebouncedQ(item.q);
                  }}
                  style={[styles.suggestChip, { backgroundColor: theme.primarySoft, borderColor: theme.primary + '55' }]}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.primary }}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </SakuraCard>
        </View>
      )}

      {/* Loading / Error */}
      {debouncedQ.length > 0 && (isLoading || isFetching) && !data && (
        <View style={{ paddingVertical: 32, alignItems: 'center' }}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={{ marginTop: 8, color: theme.textMuted, fontSize: 13 }}>Đang tìm kiếm toàn hệ thống...</Text>
        </View>
      )}

      {error && (
        <SakuraCard style={{ marginTop: 12 }}>
          <Text style={{ color: theme.danger, fontWeight: '700' }}>⚠️ {(error as Error).message}</Text>
          <SakuraButton title="Thử lại" variant="outline" onPress={() => refetch()} style={{ marginTop: 8 }} />
        </SakuraCard>
      )}

      {/* Results */}
      {data && debouncedQ.length > 0 && (
        <View style={{ marginTop: 10 }}>
          {data.counts.total === 0 ? (
            <SakuraCard style={{ padding: 20, alignItems: 'center' }}>
              <Text style={{ fontSize: 16, fontWeight: '900', color: theme.text }}>
                Không tìm thấy kết quả cho 「{data.query}」
              </Text>
              <Text style={{ fontSize: 13, color: theme.textMuted, textAlign: 'center', marginTop: 6 }}>
                Hãy thử đổi bộ lọc cấp độ JLPT về "Mọi cấp JLPT", dùng từ khóa ngắn hơn hoặc gửi yêu cầu bổ sung dữ liệu.
              </Text>
              <SakuraButton
                title="Đề xuất bổ sung từ / ngữ pháp này"
                icon="add-circle-outline"
                variant="outline"
                onPress={() =>
                  router.push(
                    `/feedback?category=missing_data&title=${encodeURIComponent(`Đề xuất bổ sung: ${data.query}`)}` as never
                  )
                }
                style={{ marginTop: 14 }}
              />
            </SakuraCard>
          ) : (
            <>
              {/* 1. GRAMMAR RESULTS */}
              {data.grammar.length > 0 && (
                <>
                  <SectionHeader
                    title={`🧩 Ngữ pháp (${data.counts.grammar})`}
                    actionLabel={scope === 'all' && data.counts.grammar > data.grammar.length ? 'Xem tất cả →' : undefined}
                    onAction={() => setScope('grammar')}
                  />
                  {data.grammar.map((g) => (
                    <SakuraCard
                      key={`g-${g.id}`}
                      onPress={() => router.push(`/grammar/${g.id}`)}
                      style={{ marginBottom: 8, padding: 12 }}
                    >
                      <View style={styles.rowBetween}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <JlptBadge level={g.jlptCode} />
                          {g.lessonNumber && (
                            <Text style={[styles.microTag, { backgroundColor: theme.secondarySoft, color: theme.secondary }]}>
                              Bài {g.lessonNumber}
                            </Text>
                          )}
                        </View>
                        <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
                      </View>
                      <Text style={{ fontSize: 17, fontWeight: '900', color: theme.text, marginTop: 5 }}>{g.titleJa}</Text>
                      <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.primary, marginTop: 2 }}>
                        {g.meaningVi}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 3 }} numberOfLines={2}>
                        {g.summaryVi}
                      </Text>
                    </SakuraCard>
                  ))}
                </>
              )}

              {/* 2. VOCABULARY RESULTS */}
              {data.vocabulary.length > 0 && (
                <>
                  <SectionHeader
                    title={`🔤 Từ vựng (${data.counts.vocabulary})`}
                    actionLabel={scope === 'all' && data.counts.vocabulary > data.vocabulary.length ? 'Xem tất cả →' : undefined}
                    onAction={() => setScope('vocabulary')}
                  />
                  {data.vocabulary.map((v) => (
                    <SakuraCard
                      key={`v-${v.id}`}
                      onPress={() => router.push(`/vocabulary/${v.id}`)}
                      style={{ marginBottom: 8, padding: 12 }}
                    >
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <JlptBadge level={v.jlptCode} />
                            <PosBadge wordTypeCode={v.wordTypeCode} short />
                            {v.hanViet && (
                              <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.secondary }}>
                                【{v.hanViet}】
                              </Text>
                            )}
                          </View>
                          <Text style={{ fontSize: 18, fontWeight: '900', color: theme.text, marginTop: 5 }}>
                            {v.kanji || v.hiragana}{' '}
                            {v.kanji && (
                              <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.primary }}>
                                ({v.hiragana})
                              </Text>
                            )}
                          </Text>
                          <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.textSecondary, marginTop: 2 }}>
                            {v.meaningVi}
                          </Text>
                        </View>
                        <SpeakButton text={v.kanji || v.hiragana} size="sm" />
                      </View>
                    </SakuraCard>
                  ))}
                </>
              )}

              {/* 3. KANJI RESULTS */}
              {data.kanji.length > 0 && (
                <>
                  <SectionHeader
                    title={`漢 Chữ Hán / Kanji (${data.counts.kanji})`}
                    actionLabel={scope === 'all' && data.counts.kanji > data.kanji.length ? 'Xem tất cả →' : undefined}
                    onAction={() => setScope('kanji')}
                  />
                  <View style={styles.kanjiGrid}>
                    {data.kanji.map((k) => (
                      <SakuraCard
                        key={`k-${k.id}`}
                        onPress={() => router.push(`/kanji/${k.id}`)}
                        style={styles.kanjiTile}
                      >
                        <View style={styles.rowBetween}>
                          <JlptBadge level={k.jlptCode} />
                          <Text style={{ fontSize: 10.5, color: theme.textMuted }}>{k.strokeCount} nét</Text>
                        </View>
                        <Text style={{ fontSize: 34, fontWeight: '900', color: theme.text, textAlign: 'center', marginVertical: 4 }}>
                          {k.characterJa}
                        </Text>
                        <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.primary, textAlign: 'center' }}>
                          {k.hanViet}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: theme.textSecondary, textAlign: 'center', marginTop: 2 }} numberOfLines={1}>
                          {k.meaningVi}
                        </Text>
                      </SakuraCard>
                    ))}
                  </View>
                </>
              )}

              {/* 4. LESSONS RESULTS */}
              {data.lessons.length > 0 && (
                <>
                  <SectionHeader
                    title={`📚 Bài học (${data.counts.lessons})`}
                    actionLabel={scope === 'all' && data.counts.lessons > data.lessons.length ? 'Xem tất cả →' : undefined}
                    onAction={() => setScope('lessons')}
                  />
                  {data.lessons.map((ls) => (
                    <SakuraCard
                      key={`l-${ls.id}`}
                      onPress={() => router.push(`/lessons/detail/${ls.id}`)}
                      style={{ marginBottom: 8, padding: 12 }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <JlptBadge level={ls.jlptCode} />
                        <Text style={[styles.microTag, { backgroundColor: theme.primarySoft, color: theme.primary }]}>
                          {ls.code}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                          🧩 {ls.grammarCount} NP · 🔤 {ls.vocabCount} TV
                        </Text>
                      </View>
                      <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text, marginTop: 5 }}>{ls.titleVi}</Text>
                      <Text style={{ fontSize: 12, color: theme.secondary, marginTop: 2 }}>{ls.titleJa}</Text>
                    </SakuraCard>
                  ))}
                </>
              )}

              {/* 5. RADICALS RESULTS */}
              {data.radicals.length > 0 && (
                <>
                  <SectionHeader
                    title={`🈷 Bộ thủ Kanji (${data.counts.radicals})`}
                    actionLabel={scope === 'all' && data.counts.radicals > data.radicals.length ? 'Xem tất cả →' : undefined}
                    onAction={() => setScope('radicals')}
                  />
                  {data.radicals.map((r) => (
                    <SakuraCard
                      key={`r-${r.id}`}
                      onPress={() => router.push(`/radicals/${r.id}`)}
                      style={{ marginBottom: 8, padding: 12 }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <Text style={{ fontSize: 30, fontWeight: '900', color: theme.primary }}>{r.characterJa}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 14.5, fontWeight: '900', color: theme.text }}>
                            Bộ #{r.radicalNumber}: {r.nameVi} ({r.nameJa})
                          </Text>
                          <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}>
                            {r.meaningVi} · {r.strokeCount} nét
                          </Text>
                        </View>
                      </View>
                    </SakuraCard>
                  ))}
                </>
              )}

              {/* Footer Feedback Prompt */}
              <SakuraCard style={{ marginTop: 14, marginBottom: 20, padding: 13, backgroundColor: theme.bgSoft }}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text }}>
                      Thiếu từ vựng, Kanji hay mẫu ngữ pháp bạn cần?
                    </Text>
                    <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 2 }}>
                      Gửi yêu cầu để đội ngũ Sakura bổ sung ngay vào hệ thống!
                    </Text>
                  </View>
                  <SakuraButton
                    title="Góp ý"
                    icon="chatbox-ellipses-outline"
                    variant="outline"
                    onPress={() =>
                      router.push(
                        `/feedback?category=missing_data&title=${encodeURIComponent(`Bổ sung mục: ${data.query}`)}` as never
                      )
                    }
                    style={{ paddingVertical: 7, paddingHorizontal: 12 }}
                  />
                </View>
              </SakuraCard>
            </>
          )}
        </View>
      )}
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 2,
  },
  inputToolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 8,
  },
  inputToolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  langToggleBtn: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  voiceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  scopePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  jlptPill: {
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 10,
  },
  suggestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  microTag: {
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  kanjiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  kanjiTile: {
    width: '31.2%',
    padding: 10,
  },
});
