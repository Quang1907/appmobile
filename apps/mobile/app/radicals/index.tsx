import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { SakuraCard, SakuraScreen, SakuraStateView } from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

interface RadicalItem {
  id: number;
  radicalNumber: number;
  characterJa: string;
  variantForms: string | null;
  nameVi: string;
  meaningVi: string;
  strokeCount: number;
  positionHint: string;
  mnemonicVi: string;
  kanjiCount: number;
}

export default function RadicalsExplorerScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const [search, setSearch] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['radicals', search],
    queryFn: () =>
      apiRequest<{ total: number; items: RadicalItem[] }>(
        `/radicals${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`
      ),
  });

  return (
    <SakuraScreen>
      <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginBottom: 10 }}>
        Học bộ thủ để giải mã cấu tạo Kanji nhanh chóng và ghi nhớ lâu dài ({data?.total ?? 0} bộ thủ cốt lõi).
      </Text>

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Tìm bộ thủ (vd: 水, 氵, Bộ Thủy, nước, tâm)..."
        placeholderTextColor={theme.textMuted}
        style={[styles.searchInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
      />

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && (data?.items.length ?? 0) === 0}
        onRetry={() => refetch()}
      >
        {(data?.items ?? []).map((r) => (
          <SakuraCard key={r.id} onPress={() => router.push(`/radicals/${r.id}`)} style={{ marginBottom: 10, padding: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={[styles.charBox, { backgroundColor: theme.primarySoft }]}>
                <Text style={{ fontSize: 30, fontWeight: '900', color: theme.primary }}>{r.characterJa}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: theme.text }}>
                  #{r.radicalNumber} {r.nameVi} {r.variantForms ? `(${r.variantForms})` : ''}
                </Text>
                <Text style={{ fontSize: 13.5, color: theme.primary, fontWeight: '700' }}>{r.meaningVi}</Text>
                <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                  {r.strokeCount} nét · Vị trí: {r.positionHint} · {r.kanjiCount} chữ Kanji
                </Text>
              </View>
            </View>
          </SakuraCard>
        ))}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  searchInput: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14.5, marginBottom: 12 },
  charBox: { width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
