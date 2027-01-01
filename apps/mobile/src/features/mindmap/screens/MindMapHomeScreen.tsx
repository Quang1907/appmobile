import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface MindMapSummary {
  id: number;
  slug: string;
  title: string;
  title_reading: string | null;
  meaning_vi: string;
  map_type: 'KANJI_ROOT' | 'SEMANTIC_NETWORK';
  jlpt_level: string | null;
  description: string | null;
  verification_status: string;
  word_count: number;
  learned_count: number;
}

export default function MindMapHomeScreen() {
  const theme = useSakuraTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [mapType, setMapType] = useState<'ALL' | 'KANJI_ROOT' | 'SEMANTIC_NETWORK'>('ALL');
  const [genQuery, setGenQuery] = useState('');
  const [generating, setGenerating] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['mindmaps-list', mapType],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (mapType !== 'ALL') qs.set('type', mapType);
      return apiRequest<{ total: number; items: MindMapSummary[] }>(`/mindmaps?${qs.toString()}`);
    },
  });

  const handleGenerate = async () => {
    const q = genQuery.trim();
    if (!q) {
      sakuraAlert.error('Chưa nhập từ khóa', 'Hãy nhập 1 chữ Kanji (vd: 食, 学, 水, 電) hoặc từ khóa tiếng Nhật/Việt.');
      return;
    }
    setGenerating(true);
    try {
      const res = await apiRequest<{ map: { id: number } }>('/mindmaps/generate', {
        method: 'POST',
        body: { query: q },
      });
      setGenQuery('');
      queryClient.invalidateQueries({ queryKey: ['mindmaps-list'] });
      if (res?.map?.id) {
        router.push(`/mindmap/${res.map.id}`);
      }
    } catch (e) {
      sakuraAlert.error('Không thể tạo sơ đồ', (e as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  const items = data?.items ?? [];

  return (
    <SakuraScreen>
      <View style={{ marginBottom: 12 }}>
        <Text style={{ fontSize: 20, fontWeight: '900', color: theme.text }}>
          🧠 Sơ Đồ Tư Duy Từ Vựng (語彙マップ)
        </Text>
        <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}>
          Mở rộng mạng lưới từ vựng từ Kanji gốc & ngữ nghĩa liên kết (Zoom, Tree View, List View)
        </Text>
      </View>

      {/* Auto-Generate Mind Map from Real DB */}
      <SakuraCard style={{ padding: 13, marginBottom: 12, borderColor: theme.primary, borderWidth: 1.5 }}>
        <Text style={{ fontSize: 13, fontWeight: '900', color: theme.primary, marginBottom: 6 }}>
          ✨ Tạo sơ đồ tự động từ Kanji / Từ vựng thật trong từ điển
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={genQuery}
            onChangeText={setGenQuery}
            placeholder="Nhập Kanji (食, 学, 水, 電...) hoặc từ khóa..."
            placeholderTextColor={theme.textMuted}
            onSubmitEditing={handleGenerate}
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.bgSoft }]}
          />
          <SakuraButton title="Tạo" icon="sparkles" loading={generating} onPress={handleGenerate} />
        </View>
      </SakuraCard>

      {/* Type Filter */}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {(
          [
            ['ALL', 'Tất cả'],
            ['KANJI_ROOT', '漢 Từ gốc Kanji'],
            ['SEMANTIC_NETWORK', '🌐 Ngữ nghĩa'],
          ] as const
        ).map(([key, label]) => {
          const active = mapType === key;
          return (
            <Pressable
              key={key}
              onPress={() => setMapType(key)}
              style={[
                styles.pill,
                {
                  backgroundColor: active ? theme.primary : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFF' : theme.text }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && items.length === 0}
        emptyTitle="Chưa có sơ đồ tư duy nào"
        onRetry={() => refetch()}
      >
        <View style={{ gap: 10 }}>
          {items.map((m) => (
            <SakuraCard key={m.id} onPress={() => router.push(`/mindmap/${m.id}`)} style={{ padding: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View
                  style={[
                    styles.centerBadge,
                    {
                      backgroundColor: m.map_type === 'KANJI_ROOT' ? theme.primarySoft : theme.secondarySoft,
                      borderColor: m.map_type === 'KANJI_ROOT' ? theme.primary : theme.secondary,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: m.title.length <= 2 ? 26 : 15,
                      fontWeight: '900',
                      color: m.map_type === 'KANJI_ROOT' ? theme.primary : theme.secondary,
                    }}
                    numberOfLines={1}
                  >
                    {m.title}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.text, flex: 1 }} numberOfLines={1}>
                      {m.meaning_vi}
                    </Text>
                    {m.jlpt_level && (
                      <Text style={[styles.tag, { backgroundColor: theme.primarySoft, color: theme.primary }]}>
                        {m.jlpt_level}
                      </Text>
                    )}
                  </View>
                  {m.title_reading && (
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.primary, marginTop: 2 }}>
                      {m.title_reading}
                    </Text>
                  )}
                  <View style={{ flexDirection: 'row', gap: 12, marginTop: 6 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textMuted }}>
                      🔗 {m.word_count} từ vựng
                    </Text>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.success }}>
                      ✓ {m.learned_count}/{m.word_count} đã học
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
              </View>
            </SakuraCard>
          ))}
        </View>
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13.5,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  centerBadge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tag: {
    fontSize: 10.5,
    fontWeight: '900',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
});
