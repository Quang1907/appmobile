import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { JlptBadge } from '../../src/components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
} from '../../src/components/SakuraPrimitives';
import { VisibilityToggleBar } from '../../src/components/VisibilityToggleBar';
import { apiRequest } from '../../src/services/api';
import { offlineDb } from '../../src/storage/offlineDb';
import { useAppStore } from '../../src/store/useAppStore';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

interface GrammarListItem {
  id: number;
  slug: string;
  titleJa: string;
  titleRomaji: string;
  meaningVi: string;
  summaryVi: string;
  nuanceVi?: string | null;
  exceptionsVi?: string | null;
  jlptCode: string;
  lessonId: number | null;
  lessonNumber: number | null;
  ruleCount: number;
  sentencesBuilt: number;
}

interface LessonOption {
  id: number;
  jlptCode: string;
  lessonNumber: number;
  grammarCount: number;
}

export default function GrammarBrowserScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const vis = useAppStore((s) => s.settings);

  const [jlpt, setJlpt] = useState('ALL');
  const [lessonId, setLessonId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(30);

  useEffect(() => {
    setVisibleCount(30);
  }, [jlpt, lessonId, search]);

  const lessonsQuery = useQuery({
    queryKey: ['grammar-tab-lessons', jlpt],
    queryFn: () => apiRequest<{ lessons: LessonOption[] }>(`/jlpt/lessons${jlpt !== 'ALL' ? `?jlpt=${jlpt}` : ''}`),
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['grammar-list', jlpt, lessonId, search],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (jlpt !== 'ALL') qs.set('jlpt', jlpt);
      if (lessonId) qs.set('lessonId', String(lessonId));
      if (search.trim()) qs.set('search', search.trim());
      try {
        return await apiRequest<{ total: number; items: GrammarListItem[] }>(`/grammar?${qs.toString()}`);
      } catch {
        const offlineG = await offlineDb.getAllOfflineGrammar();
        if (offlineG.length > 0) {
          const filtered = offlineG.filter((g) => {
            if (jlpt !== 'ALL' && g.jlptCode !== jlpt) return false;
            if (lessonId && Number(g.lesson_id) !== lessonId) return false;
            if (search.trim()) {
              const q = search.trim().toLowerCase();
              const hay = `${g.title_ja ?? ''} ${g.meaning_vi ?? ''} ${g.summary_vi ?? ''}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          });
          return {
            total: filtered.length,
            items: filtered.map((g) => ({
              id: Number(g.id),
              slug: String(g.slug),
              titleJa: String(g.title_ja),
              titleRomaji: String(g.title_romaji ?? ''),
              meaningVi: String(g.meaning_vi ?? ''),
              summaryVi: String(g.summary_vi ?? ''),
              nuanceVi: g.nuance_vi ? String(g.nuance_vi) : null,
              exceptionsVi: g.exceptions_vi ? String(g.exceptions_vi) : null,
              jlptCode: String(g.jlptCode ?? 'N5'),
              lessonId: g.lesson_id ? Number(g.lesson_id) : null,
              lessonNumber: null,
              ruleCount: ((g.compatibilityRules as unknown[]) ?? []).length,
              sentencesBuilt: 0,
            })),
          };
        }
        throw new Error('Không thể tải Ngữ pháp và chưa có gói Offline cho cấp độ này.');
      }
    },
  });

  const lessonsWithGrammar = (lessonsQuery.data?.lessons ?? []).filter((l) => l.grammarCount > 0);

  return (
    <SakuraScreen>
      <Text style={[styles.header, { color: theme.text }]}>
        Ngữ Pháp N5–N1 ({data?.total ?? 0} mẫu)
      </Text>
      <Text style={{ fontSize: 13, color: theme.textSecondary, marginBottom: 10 }}>
        Đã phân chia đầy đủ theo từng cấp JLPT và từng bài học, kèm bộ quy tắc tương thích từ vựng thực tế.
      </Text>

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Tìm mẫu ngữ pháp (vd: あとで, たい, ながら, ば, ので, のに)..."
        placeholderTextColor={theme.textMuted}
        style={[styles.searchInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
      />

      <VisibilityToggleBar />

      {/* JLPT filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
        {['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'].map((lvl) => (
          <SakuraChip
            key={lvl}
            label={lvl === 'ALL' ? 'Tất cả JLPT' : lvl}
            active={jlpt === lvl}
            onPress={() => {
              setJlpt(lvl);
              setLessonId(null);
            }}
          />
        ))}
      </ScrollView>

      {/* Per-lesson filter */}
      {lessonsWithGrammar.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          <SakuraChip
            label="Mọi bài học"
            color={theme.secondary}
            active={lessonId === null}
            onPress={() => setLessonId(null)}
          />
          {lessonsWithGrammar.map((ls) => (
            <SakuraChip
              key={ls.id}
              label={`${ls.jlptCode}·B${ls.lessonNumber} (${ls.grammarCount})`}
              color={theme.secondary}
              active={lessonId === ls.id}
              onPress={() => setLessonId(ls.id)}
            />
          ))}
        </ScrollView>
      )}

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && (data?.items.length ?? 0) === 0}
        onRetry={() => refetch()}
      >
        {(data?.items ?? []).slice(0, visibleCount).map((g) => (
          <SakuraCard key={g.id} onPress={() => router.push(`/grammar/${g.id}`)} style={{ marginBottom: 12 }}>
            <View style={styles.topRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <JlptBadge level={g.jlptCode} />
                {g.lessonId && g.lessonNumber && (
                  <Pressable
                    onPress={() => router.push(`/lessons/detail/${g.lessonId}`)}
                    style={[styles.lessonTag, { backgroundColor: theme.secondarySoft }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '800', color: theme.secondary }}>
                      Bài {g.lessonNumber}
                    </Text>
                  </Pressable>
                )}
              </View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.secondary }}>
                {g.ruleCount} quy tắc tương thích
              </Text>
            </View>

            <Text style={[styles.titleJa, { color: theme.text }]}>{g.titleJa}</Text>
            {vis.showRomaji && (
              <Text style={{ fontSize: 12.5, color: theme.textMuted }}>{g.titleRomaji}</Text>
            )}
            {vis.showMeaningVi && (
              <Text style={[styles.meaningVi, { color: theme.primary }]}>{g.meaningVi}</Text>
            )}
            <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 6, lineHeight: 19 }}>
              {g.summaryVi}
            </Text>
            {g.exceptionsVi && (
              <Text style={{ fontSize: 12, color: theme.warning, fontWeight: '700', marginTop: 5 }} numberOfLines={2}>
                ⚠️ Lưu ý: {g.exceptionsVi}
              </Text>
            )}

            <View style={styles.btnRow}>
              <SakuraButton
                title="Lý thuyết & Ví dụ"
                variant="outline"
                onPress={() => router.push(`/grammar/${g.id}`)}
                style={{ flex: 1, paddingVertical: 8 }}
              />
              <SakuraButton
                title="Ghép Từ Vựng Ngay"
                icon="git-merge"
                onPress={() =>
                  router.push(
                    `/practice/grammar-vocab?grammarId=${g.id}${g.lessonId ? `&lessonId=${g.lessonId}&jlpt=${g.jlptCode}` : ''}`
                  )
                }
                style={{ flex: 1, paddingVertical: 8 }}
              />
            </View>
          </SakuraCard>
        ))}

        {(data?.items.length ?? 0) > visibleCount && (
          <SakuraButton
            title={`Xem thêm ngữ pháp (đang hiện ${visibleCount} / ${data?.items.length ?? 0} mẫu)`}
            icon="chevron-down-circle"
            variant="outline"
            onPress={() => setVisibleCount((c) => c + 30)}
            style={{ marginBottom: 16 }}
          />
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  header: { fontSize: 22, fontWeight: '900', marginBottom: 4 },
  searchInput: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14.5 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  lessonTag: { paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 999 },
  titleJa: { fontSize: 20, fontWeight: '900' },
  meaningVi: { fontSize: 15, fontWeight: '800', marginTop: 3 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
});
