import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { EntityCommentsSection } from '../../community/components/EntityCommentsSection';
import { JlptBadge } from '../../../components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SectionHeader,
  SpeakButton,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

export default function KanjiDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['kanji-detail', id],
    queryFn: () =>
      apiRequest<{
        kanji: {
          id: number;
          characterJa: string;
          hanViet: string;
          meaningVi: string;
          meaningEn: string;
          strokeCount: number;
          jlptCode: string;
          mnemonicVi: string;
          onReadings: Array<{ kana: string; romaji: string }>;
          kunReadings: Array<{ kana: string; romaji: string }>;
          radicals: Array<{ id: number; characterJa: string; nameVi: string; meaningVi: string; isPrimary: boolean; position?: string | null }>;
          strokes: Array<{ strokeNumber: number; svgPath: string }>;
          compounds: Array<{ id: number; kanji: string; hiragana: string; primary_meaning_vi: string; jlpt_code: string }>;
          provenance: Array<{ name: string; license_name: string }>;
        };
      }>(`/kanji/${id}`),
  });

  const k = data?.kanji;

  return (
    <SakuraScreen>
      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} onRetry={() => refetch()}>
        {k && (
          <>
            <SakuraCard>
              <View style={styles.heroRow}>
                <View style={[styles.svgBox, { backgroundColor: theme.bgSoft, borderColor: theme.borderStrong }]}>
                  <Svg width={110} height={110} viewBox="0 0 109 109">
                    <G>
                      {k.strokes.map((st) => (
                        <Path
                          key={st.strokeNumber}
                          d={st.svgPath}
                          fill="none"
                          stroke={theme.text}
                          strokeWidth={4.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}
                    </G>
                  </Svg>
                </View>

                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <JlptBadge level={k.jlptCode} />
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textMuted }}>{k.strokeCount} nét KanjiVG</Text>
                  </View>
                  <Text style={[styles.hv, { color: theme.primary }]}>{k.hanViet}</Text>
                  <Text style={[styles.meaning, { color: theme.text }]}>{k.meaningVi}</Text>
                  <Text style={{ fontSize: 13, color: theme.textMuted }}>{k.meaningEn}</Text>
                  <View style={{ marginTop: 10 }}>
                    <SpeakButton text={k.kunReadings[0]?.kana.replace('.', '') || k.onReadings[0]?.kana || k.characterJa} label="Phát âm" size="sm" />
                  </View>
                </View>
              </View>

              <SakuraButton
                title="Luyện viết theo thứ tự nét KanjiVG"
                icon="brush"
                onPress={() => router.push(`/kanji/write/${k.id}`)}
                style={{ marginTop: 16 }}
              />
            </SakuraCard>

            {/* Readings */}
            <SectionHeader title="Âm On (音読み) & Âm Kun (訓読み)" />
            <SakuraCard>
              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.secondary }}>Âm On (Hán Nhật):</Text>
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text, marginTop: 4 }}>
                {k.onReadings.length ? k.onReadings.map((r) => `${r.kana} (${r.romaji})`).join(' · ') : '—'}
              </Text>
              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.primary, marginTop: 12 }}>Âm Kun (Thuần Nhật):</Text>
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text, marginTop: 4 }}>
                {k.kunReadings.length ? k.kunReadings.map((r) => `${r.kana} (${r.romaji})`).join(' · ') : '—'}
              </Text>
            </SakuraCard>

            {/* Mnemonic */}
            <SectionHeader title="Mẹo ghi nhớ hình tượng" />
            <SakuraCard style={{ backgroundColor: theme.primarySoft, borderColor: theme.borderStrong }}>
              <Text style={{ fontSize: 14, color: theme.text, lineHeight: 21 }}>🌸 {k.mnemonicVi}</Text>
            </SakuraCard>

            {/* Component Radicals */}
            <SectionHeader title="Bộ thủ cấu thành" />
            {k.radicals.map((r) => (
              <SakuraCard key={r.id} onPress={() => router.push(`/radicals/${r.id}`)} style={{ marginBottom: 8, padding: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Text style={{ fontSize: 30, fontWeight: '900', color: theme.primary }}>{r.characterJa}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text }}>
                      {r.nameVi} {r.isPrimary ? '(Bộ chính)' : ''}
                      {r.position ? ` · ${r.position}` : ''}
                    </Text>
                    <Text style={{ fontSize: 13, color: theme.textSecondary }}>{r.meaningVi}</Text>
                  </View>
                </View>
              </SakuraCard>
            ))}

            {/* Compound Vocabulary */}
            {k.compounds.length > 0 && (
              <>
                <SectionHeader title={`Từ ghép chứa "${k.characterJa}" (${k.compounds.length})`} />
                {k.compounds.map((c) => (
                  <SakuraCard key={c.id} onPress={() => router.push(`/vocabulary/${c.id}`)} style={{ marginBottom: 8, padding: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View>
                        <Text style={{ fontSize: 17, fontWeight: '800', color: theme.text }}>
                          {c.kanji} <Text style={{ fontSize: 13.5, color: theme.primary }}>({c.hiragana})</Text>
                        </Text>
                        <Text style={{ fontSize: 13, color: theme.textSecondary }}>{c.primary_meaning_vi}</Text>
                      </View>
                      <SpeakButton text={c.kanji} size="sm" />
                    </View>
                  </SakuraCard>
                ))}
              </>
            )}

            <SakuraCard style={{ marginTop: 14, padding: 12 }}>
              <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                Nguồn chuẩn: {k.provenance.map((p) => `${p.name} (${p.license_name})`).join(' · ')}
              </Text>
            </SakuraCard>

            {/* Interactive Community Comments & Kanji Mnemonics */}
            <EntityCommentsSection
              targetType="kanji"
              targetId={k.id}
              targetLabel={`${k.characterJa} 【${k.hanViet}】 — ${k.meaningVi}`}
            />
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  svgBox: { width: 118, height: 118, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  hv: { fontSize: 20, fontWeight: '900', marginTop: 6 },
  meaning: { fontSize: 16, fontWeight: '800', marginTop: 2 },
});
