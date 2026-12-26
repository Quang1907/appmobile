import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { JlptBadge } from '../../../components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
} from '../../../components/SakuraPrimitives';
import { SakuraSelect } from '../../../components/SakuraSelect';
import { apiRequest } from '../../../lib/api';
import { offlineDb } from '../../../lib/offlineDb';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface KanjiListItem {
  id: number;
  characterJa: string;
  hanViet: string;
  meaningVi: string;
  strokeCount: number;
  jlptCode: string;
  onReadings: string[];
  kunReadings: string[];
  bestWritingScore: number;
  primaryRadical: { id: number; characterJa: string; nameVi: string } | null;
}

interface KanjiLessonOption {
  id: number;
  code: string;
  jlptCode: string;
  lessonNumber: number;
  titleVi: string;
}

export default function KanjiExplorerScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const [jlpt, setJlpt] = useState('ALL');
  const [lessonId, setLessonId] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 60;

  const lessonsQuery = useQuery({
    queryKey: ['jlpt-lessons-kanji', jlpt],
    staleTime: 60_000,
    queryFn: () =>
      apiRequest<{ lessons: KanjiLessonOption[] }>(
        `/jlpt/lessons${jlpt !== 'ALL' ? `?jlpt=${jlpt}` : ''}`
      ),
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['kanji-list', jlpt, lessonId, search, page],
    queryFn: async () => {
      const qs = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (jlpt !== 'ALL') qs.set('jlpt', jlpt);
      if (lessonId !== 'ALL') qs.set('lessonId', lessonId);
      if (search.trim()) qs.set('search', search.trim());
      try {
        return await apiRequest<{ total: number; page: number; limit: number; items: KanjiListItem[] }>(`/kanji?${qs.toString()}`);
      } catch {
        const offlineK = await offlineDb.getAllOfflineKanji();
        if (offlineK.length > 0) {
          const filtered = offlineK.filter((k) => {
            if (jlpt !== 'ALL' && k.jlptCode !== jlpt) return false;
            if (search.trim()) {
              const q = search.trim().toLowerCase();
              const hay = `${k.character_ja ?? ''} ${k.han_viet ?? ''} ${k.meaning_vi ?? ''}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          });
          return {
            total: filtered.length,
            page: 1,
            limit: PAGE_SIZE,
            items: filtered.slice(0, PAGE_SIZE).map((k) => ({
              id: Number(k.id),
              characterJa: String(k.character_ja),
              hanViet: String(k.han_viet ?? ''),
              meaningVi: String(k.meaning_vi ?? ''),
              strokeCount: Number(k.stroke_count ?? 1),
              jlptCode: String(k.jlptCode ?? 'N5'),
              onReadings: [],
              kunReadings: [],
              bestWritingScore: 0,
              primaryRadical: null,
            })),
          };
        }
        throw new Error('Không thể tải Kanji và chưa có gói Offline cho cấp độ này.');
      }
    },
  });

  return (
    <SakuraScreen>
      <View style={styles.topRow}>
        <View>
          <Text style={[styles.header, { color: theme.text }]}>Kanji & Luyện Viết KanjiVG</Text>
          <Text style={{ fontSize: 12.5, color: theme.textSecondary }}>
            {data?.total ?? 0} chữ Hán chuẩn thứ tự nét & bộ thủ
          </Text>
        </View>
        <SakuraButton
          title="Bộ thủ"
          icon="grid"
          variant="outline"
          onPress={() => router.push('/radicals')}
          style={{ paddingVertical: 8, paddingHorizontal: 12 }}
        />
      </View>

      <TextInput
        value={search}
        onChangeText={(t) => { setSearch(t); setPage(1); }}
        placeholder="Tìm Kanji, Hán Việt (THỰC), âm On/Kun, nghĩa Việt..."
        placeholderTextColor={theme.textMuted}
        style={[styles.searchInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 10 }}>
        <SakuraSelect
          label="Cấp độ JLPT"
          value={jlpt}
          searchable={false}
          options={[
            { value: 'ALL', label: 'Tất cả JLPT' },
            { value: 'N5', label: 'JLPT N5' },
            { value: 'N4', label: 'JLPT N4' },
            { value: 'N3', label: 'JLPT N3' },
            { value: 'N2', label: 'JLPT N2' },
            { value: 'N1', label: 'JLPT N1' },
          ]}
          onChange={(val) => {
            setJlpt(val);
            setLessonId('ALL');
            setPage(1);
          }}
        />
        <SakuraSelect
          label={`Phân loại theo Bài (${lessonsQuery.data?.lessons.length ?? 0} bài)`}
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
          onChange={(val) => {
            setLessonId(val);
            setPage(1);
          }}
        />
      </View>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && (data?.items.length ?? 0) === 0}
        onRetry={() => refetch()}
      >
        <View style={styles.grid}>
          {(data?.items ?? []).map((k) => (
            <SakuraCard
              key={k.id}
              onPress={() => router.push(`/kanji/${k.id}`)}
              style={styles.cardItem}
            >
              <View style={styles.cardHeader}>
                <JlptBadge level={k.jlptCode} />
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textMuted }}>{k.strokeCount} nét</Text>
              </View>
              <Text style={[styles.kanjiChar, { color: theme.text }]}>{k.characterJa}</Text>
              <Text style={[styles.hanViet, { color: theme.primary }]}>{k.hanViet}</Text>
              <Text style={[styles.meaning, { color: theme.textSecondary }]} numberOfLines={2}>
                {k.meaningVi}
              </Text>
              {k.primaryRadical && (
                <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 4 }}>
                  Bộ: {k.primaryRadical.characterJa} ({k.primaryRadical.nameVi})
                </Text>
              )}
              <SakuraButton
                title="Luyện viết"
                icon="brush"
                variant="outline"
                onPress={() => router.push(`/kanji/write/${k.id}`)}
                style={{ marginTop: 10, paddingVertical: 6, paddingHorizontal: 10 }}
              />
            </SakuraCard>
          ))}
        </View>
        {(data?.total ?? 0) > PAGE_SIZE && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
            <SakuraButton title="← Trang trước" variant="outline" disabled={page <= 1} onPress={() => setPage((p) => Math.max(1, p - 1))} />
            <Text style={{ fontSize: 13, fontWeight: '800', color: theme.textSecondary }}>
              Trang {page} / {Math.ceil((data?.total ?? 0) / PAGE_SIZE)}
            </Text>
            <SakuraButton
              title="Trang sau →"
              variant="outline"
              disabled={page * PAGE_SIZE >= (data?.total ?? 0)}
              onPress={() => setPage((p) => p + 1)}
            />
          </View>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  header: { fontSize: 21, fontWeight: '900' },
  searchInput: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cardItem: { width: '48.2%', padding: 13 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kanjiChar: { fontSize: 44, fontWeight: '800', textAlign: 'center', marginVertical: 6 },
  hanViet: { fontSize: 13, fontWeight: '900', textAlign: 'center' },
  meaning: { fontSize: 12.5, textAlign: 'center', marginTop: 3 },
});
