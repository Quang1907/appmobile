import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { JlptBadge, PosBadge } from '../../src/components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SectionHeader,
  SpeakButton,
} from '../../src/components/SakuraPrimitives';
import { apiRequest } from '../../src/services/api';
import { useSakuraTheme } from '../../src/theme/sakuraTheme';

export default function GrammarDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['grammar-detail', id],
    queryFn: () =>
      apiRequest<{
        grammar: {
          id: number;
          titleJa: string;
          titleRomaji: string;
          meaningVi: string;
          meaningEn: string;
          jlptCode: string;
          summaryVi: string;
          detailedExplanationVi: string;
          nuanceVi: string | null;
          followingClauseRuleVi: string;
          exceptionsVi: string | null;
          patterns: Array<{ id: number; formulaJa: string; formulaVi: string; notesVi?: string }>;
          compatibilityRules: Array<{
            id: number;
            wordTypeCode: string;
            requiredConjugation: string;
            transformationRuleVi: string;
            exampleBaseJa?: string;
            exampleTransformedJa?: string;
          }>;
        };
        examples: Array<{
          id: number;
          textJa: string;
          readingKana: string;
          romaji: string;
          meaningVi: string;
          explanationVi: string;
          tokens: Array<{ token_order: number; surface_ja: string; word_type_code: string; grammatical_role_vi: string; is_grammar_target: number }>;
        }>;
      }>(`/grammar/${id}`),
  });

  const g = data?.grammar;

  return (
    <SakuraScreen>
      <SakuraStateView loading={isLoading} error={error ? (error as Error).message : null} onRetry={() => refetch()}>
        {g && (
          <>
            <SakuraCard>
              <JlptBadge level={g.jlptCode} />
              <Text style={[styles.titleJa, { color: theme.text }]}>{g.titleJa}</Text>
              <Text style={{ fontSize: 13.5, color: theme.textMuted }}>{g.titleRomaji}</Text>
              <Text style={[styles.meaning, { color: theme.primary }]}>{g.meaningVi}</Text>
              <Text style={{ fontSize: 14, color: theme.textSecondary, marginTop: 8, lineHeight: 21 }}>
                {g.detailedExplanationVi}
              </Text>

              <View style={[styles.infoBox, { backgroundColor: theme.secondarySoft }]}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.secondary }}>📌 Cấu trúc vế sau:</Text>
                <Text style={{ fontSize: 13, color: theme.text, marginTop: 3 }}>{g.followingClauseRuleVi}</Text>
              </View>

              {g.exceptionsVi && (
                <View style={[styles.infoBox, { backgroundColor: theme.warningSoft }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.warning }}>⚠️ Ngoại lệ & Lưu ý quan trọng:</Text>
                  <Text style={{ fontSize: 13, color: theme.text, marginTop: 3 }}>{g.exceptionsVi}</Text>
                </View>
              )}

              <SakuraButton
                title="Thực hành Ghép Từ Vựng + Chia Thể Ngay"
                icon="git-merge"
                onPress={() => router.push(`/practice/grammar-vocab?grammarId=${g.id}`)}
                style={{ marginTop: 16 }}
              />
            </SakuraCard>

            <SectionHeader title="Công thức & Quy tắc kết hợp từ loại" />
            {g.patterns.map((p) => (
              <SakuraCard key={p.id} style={{ marginBottom: 8, padding: 13 }}>
                <Text style={{ fontSize: 16.5, fontWeight: '900', color: theme.primary }}>{p.formulaJa}</Text>
                <Text style={{ fontSize: 13.5, color: theme.text, marginTop: 3 }}>{p.formulaVi}</Text>
                {p.notesVi && <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 3 }}>{p.notesVi}</Text>}
              </SakuraCard>
            ))}

            {g.compatibilityRules.map((r) => (
              <SakuraCard key={r.id} style={{ marginBottom: 8, padding: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <PosBadge wordTypeCode={r.wordTypeCode} />
                  {r.exampleBaseJa && r.exampleTransformedJa && (
                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.primary }}>
                      {r.exampleBaseJa} → {r.exampleTransformedJa}
                    </Text>
                  )}
                </View>
                <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 6 }}>{r.transformationRuleVi}</Text>
              </SakuraCard>
            ))}

            <SectionHeader title="Ví dụ phân tích từng thành phần" />
            {(data?.examples ?? []).map((ex) => (
              <SakuraCard key={ex.id} style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 18, fontWeight: '900', color: theme.text }}>{ex.textJa}</Text>
                    <Text style={{ fontSize: 13, color: theme.primary, marginTop: 2 }}>{ex.readingKana}</Text>
                    <Text style={{ fontSize: 14.5, fontWeight: '700', color: theme.text, marginTop: 6 }}>{ex.meaningVi}</Text>
                  </View>
                  <SpeakButton text={ex.textJa} size="sm" />
                </View>
                <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 8 }}>💡 {ex.explanationVi}</Text>

                <View style={{ marginTop: 10, gap: 6 }}>
                  {ex.tokens.map((tk) => (
                    <View
                      key={tk.token_order}
                      style={[
                        styles.tokenRow,
                        {
                          backgroundColor: tk.is_grammar_target ? theme.primarySoft : theme.bgSoft,
                          borderColor: tk.is_grammar_target ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '900', color: theme.text }}>{tk.surface_ja}</Text>
                      <Text style={{ fontSize: 12, color: theme.textSecondary, flex: 1 }}>{tk.grammatical_role_vi}</Text>
                    </View>
                  ))}
                </View>
              </SakuraCard>
            ))}
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  titleJa: { fontSize: 24, fontWeight: '900', marginTop: 8 },
  meaning: { fontSize: 16.5, fontWeight: '800', marginTop: 4 },
  infoBox: { padding: 12, borderRadius: 12, marginTop: 10 },
  tokenRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 10, borderWidth: 1 },
});
