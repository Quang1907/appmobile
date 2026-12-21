import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { EntityCommentsSection } from '../../src/components/EntityCommentsSection';
import { JlptBadge } from '../../src/components/PosBadge';
import { SakuraCard, SakuraScreen, SakuraStateView, SectionHeader } from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

export default function RadicalDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['radical-detail', id],
    queryFn: () =>
      apiRequest<{
        radical: {
          id: number;
          radicalNumber: number;
          characterJa: string;
          variantForms: string | null;
          nameVi: string;
          nameJa: string;
          meaningVi: string;
          strokeCount: number;
          positionHint: string;
          mnemonicVi: string;
          kanjiList: Array<{ id: number; character_ja: string; han_viet: string; meaning_vi: string; jlpt_code: string }>;
        };
      }>(`/radicals/${id}`),
  });

  const r = data?.radical;

  return (
    <SakuraScreen>
      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} onRetry={() => refetch()}>
        {r && (
          <>
            <SakuraCard style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 56, fontWeight: '900', color: theme.primary }}>{r.characterJa}</Text>
              <Text style={{ fontSize: 20, fontWeight: '900', color: theme.text }}>
                Bộ #{r.radicalNumber}: {r.nameVi} ({r.nameJa})
              </Text>
              {r.variantForms && (
                <Text style={{ fontSize: 14, color: theme.secondary, fontWeight: '700', marginTop: 4 }}>
                  Biến thể khi ghép: {r.variantForms}
                </Text>
              )}
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text, marginTop: 8 }}>{r.meaningVi}</Text>
              <Text style={{ fontSize: 13.5, color: theme.textSecondary, textAlign: 'center', marginTop: 10, lineHeight: 20 }}>
                💡 Mẹo ghi nhớ: {r.mnemonicVi}
              </Text>
            </SakuraCard>

            <SectionHeader title={`Kanji chứa bộ ${r.characterJa} (${r.kanjiList.length})`} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {r.kanjiList.map((k) => (
                <SakuraCard key={k.id} onPress={() => router.push(`/kanji/${k.id}`)} style={{ width: '48%', alignItems: 'center' }}>
                  <JlptBadge level={k.jlpt_code} />
                  <Text style={{ fontSize: 38, fontWeight: '900', color: theme.text, marginVertical: 4 }}>{k.character_ja}</Text>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: theme.primary }}>{k.han_viet}</Text>
                  <Text style={{ fontSize: 12.5, color: theme.textSecondary, textAlign: 'center' }}>{k.meaning_vi}</Text>
                </SakuraCard>
              ))}
            </View>

            {/* Interactive Community Comments & Radical Mnemonics */}
            <EntityCommentsSection
              targetType="radical"
              targetId={r.id}
              targetLabel={`Bộ #${r.radicalNumber} ${r.characterJa} (${r.nameVi}) — ${r.meaningVi}`}
            />
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}
