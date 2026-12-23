import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { EntityCommentsSection } from "../../community/components/EntityCommentsSection";
import { JlptBadge, PosBadge } from "../../../components/PosBadge";
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SectionHeader,
  SpeakButton,
} from "../../../components/SakuraPrimitives";
import { apiRequest } from "../../../lib/api";
import { useSakuraTheme } from "../../../theme/sakuraTheme";

export default function VocabularyDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useSakuraTheme();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["vocab-detail", id],
    queryFn: () =>
      apiRequest<{
        vocabulary: {
          id: number;
          kanji: string | null;
          hiragana: string;
          katakana: string | null;
          romaji: string;
          hanViet: string | null;
          primaryMeaningVi: string;
          primaryMeaningEn: string;
          wordTypeCode: string;
          wordTypeNameVi: string;
          verbGroupNameVi: string | null;
          verbGroupDescVi: string | null;
          transitivity: string;
          jlptCode: string;
          usageNoteVi: string | null;
          senses: Array<{
            senseOrder: number;
            meaningVi: string;
            meaningEn: string;
            nuanceVi?: string;
            exampleJa?: string;
            exampleVi?: string;
          }>;
          conjugations: Array<{
            formCode: string;
            formNameVi: string;
            formNameJa: string;
            conjugatedKanji: string;
            conjugatedKana: string;
            ruleExplanationVi: string;
            isIrregular: boolean;
          }>;
          linkedKanji: Array<{
            id: number;
            character_ja: string;
            han_viet: string;
            meaning_vi: string;
          }>;
          examples: Array<{
            id: number | string;
            text_ja: string;
            reading_kana: string;
            romaji?: string | null;
            meaning_vi: string;
            meaning_en?: string | null;
            grammar_title_ja?: string | null;
            usage_context?: string | null;
            explanation_vi?: string | null;
          }>;
          provenance: Array<{ name: string; license_name: string }>;
        };
      }>(`/vocabulary/${id}`),
  });

  const v = data?.vocabulary;

  return (
    <SakuraScreen>
      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        onRetry={() => refetch()}
      >
        {v && (
          <>
            <SakuraCard>
              <View style={styles.topRow}>
                <View
                  style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}
                >
                  <JlptBadge level={v.jlptCode} />
                  <PosBadge wordTypeCode={v.wordTypeCode} />
                </View>
                <SpeakButton text={v.kanji || v.hiragana} label="Nghe" />
              </View>

              <Text style={[styles.bigWord, { color: theme.text }]}>
                {v.kanji || v.hiragana}
              </Text>
              <Text
                style={{
                  fontSize: 17,
                  fontWeight: "700",
                  color: theme.primary,
                }}
              >
                {v.hiragana} {v.katakana ? `· ${v.katakana}` : ""} · {v.romaji}
              </Text>
              {v.hanViet && (
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: "800",
                    color: theme.secondary,
                    marginTop: 4,
                  }}
                >
                  Hán Việt: 【{v.hanViet}】
                </Text>
              )}
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "800",
                  color: theme.text,
                  marginTop: 10,
                }}
              >
                {v.primaryMeaningVi}
              </Text>
              <Text style={{ fontSize: 14, color: theme.textSecondary }}>
                {v.primaryMeaningEn}
              </Text>

              {v.verbGroupNameVi && (
                <View
                  style={[
                    styles.noteBox,
                    { backgroundColor: theme.secondarySoft },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "800",
                      color: theme.secondary,
                    }}
                  >
                    {v.verbGroupNameVi}
                  </Text>
                  <Text
                    style={{
                      fontSize: 12.5,
                      color: theme.textSecondary,
                      marginTop: 3,
                    }}
                  >
                    {v.verbGroupDescVi}
                  </Text>
                </View>
              )}

              {v.usageNoteVi && (
                <View
                  style={[
                    styles.noteBox,
                    { backgroundColor: theme.primarySoft },
                  ]}
                >
                  <Text
                    style={{ fontSize: 13, color: theme.text, lineHeight: 19 }}
                  >
                    💡 {v.usageNoteVi}
                  </Text>
                </View>
              )}
            </SakuraCard>

            {/* Multiple Senses */}
            <SectionHeader title={`Các sắc thái nghĩa (${v.senses.length})`} />
            {v.senses.map((s) => (
              <SakuraCard
                key={s.senseOrder}
                style={{ marginBottom: 8, padding: 13 }}
              >
                <Text
                  style={{ fontSize: 15, fontWeight: "800", color: theme.text }}
                >
                  {s.senseOrder}. {s.meaningVi}
                </Text>
                <Text style={{ fontSize: 13, color: theme.textMuted }}>
                  {s.meaningEn}
                </Text>
                {s.exampleJa && (
                  <View
                    style={{
                      marginTop: 8,
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 14.5,
                          fontWeight: "700",
                          color: theme.text,
                        }}
                      >
                        {s.exampleJa}
                      </Text>
                      <Text
                        style={{ fontSize: 13, color: theme.textSecondary }}
                      >
                        {s.exampleVi}
                      </Text>
                    </View>
                    <SpeakButton text={s.exampleJa} size="sm" />
                  </View>
                )}
              </SakuraCard>
            ))}

            {/* Verified Example Sentences for this Vocabulary */}
            {(v.examples ?? []).length > 0 && (
              <>
                <SectionHeader
                  title={`Câu ví dụ với từ vựng này (${v.examples.length})`}
                  subtitle="Các câu ví dụ thực tế đã được kiểm định ngữ nghĩa"
                />
                {v.examples.map((ex, idx) => (
                  <SakuraCard
                    key={`${ex.id}-${idx}`}
                    style={{ marginBottom: 8, padding: 13 }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: 10,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: "800",
                            color: theme.text,
                            lineHeight: 23,
                          }}
                        >
                          {ex.text_ja}
                        </Text>
                        {ex.reading_kana ? (
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: "600",
                              color: theme.primary,
                              marginTop: 2,
                            }}
                          >
                            {ex.reading_kana}
                          </Text>
                        ) : null}
                        <Text
                          style={{
                            fontSize: 13.5,
                            color: theme.textSecondary,
                            marginTop: 4,
                            lineHeight: 19,
                          }}
                        >
                          {ex.meaning_vi}
                        </Text>
                        {ex.usage_context ? (
                          <Text
                            style={{
                              fontSize: 12,
                              color: theme.textMuted,
                              marginTop: 5,
                            }}
                          >
                            🎯 {ex.usage_context}
                          </Text>
                        ) : null}
                        {ex.explanation_vi ? (
                          <Text
                            style={{
                              fontSize: 12,
                              color: theme.textMuted,
                              marginTop: 3,
                              lineHeight: 17,
                            }}
                          >
                            💡 {ex.explanation_vi}
                          </Text>
                        ) : null}
                      </View>
                      <SpeakButton text={ex.text_ja} size="sm" />
                    </View>
                  </SakuraCard>
                ))}
              </>
            )}

            {/* Full Conjugation Table */}
            {v.conjugations.length > 0 && (
              <>
                <SectionHeader
                  title={`Bảng chia thể đầy đủ (${v.conjugations.length} thể)`}
                  actionLabel="Luyện chia thể"
                  onAction={() => router.push("/practice/conjugation")}
                />
                <SakuraCard style={{ padding: 12 }}>
                  {v.conjugations.map((c) => (
                    <View
                      key={c.formCode}
                      style={[
                        styles.conjRow,
                        { borderBottomColor: theme.border },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: 12.5,
                            fontWeight: "700",
                            color: theme.textSecondary,
                          }}
                        >
                          {c.formNameVi} ({c.formNameJa}){" "}
                          {c.isIrregular ? "★ Ngoại lệ" : ""}
                        </Text>
                        <Text
                          style={{
                            fontSize: 17,
                            fontWeight: "900",
                            color: theme.text,
                            marginTop: 2,
                          }}
                        >
                          {c.conjugatedKanji}{" "}
                          <Text
                            style={{
                              fontSize: 13.5,
                              fontWeight: "600",
                              color: theme.primary,
                            }}
                          >
                            ({c.conjugatedKana})
                          </Text>
                        </Text>
                        <Text
                          style={{
                            fontSize: 11.5,
                            color: theme.textMuted,
                            marginTop: 2,
                          }}
                        >
                          {c.ruleExplanationVi}
                        </Text>
                      </View>
                      <SpeakButton text={c.conjugatedKanji} size="sm" />
                    </View>
                  ))}
                </SakuraCard>
              </>
            )}

            {/* Linked Kanji */}
            {v.linkedKanji.length > 0 && (
              <>
                <SectionHeader title="Kanji cấu thành" />
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
                >
                  {v.linkedKanji.map((k) => (
                    <SakuraCard
                      key={k.id}
                      onPress={() => router.push(`/kanji/${k.id}`)}
                      style={{
                        width: "31%",
                        alignItems: "center",
                        padding: 10,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 28,
                          fontWeight: "900",
                          color: theme.text,
                        }}
                      >
                        {k.character_ja}
                      </Text>
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: "800",
                          color: theme.primary,
                        }}
                      >
                        {k.han_viet}
                      </Text>
                      <Text
                        style={{ fontSize: 11, color: theme.textSecondary }}
                        numberOfLines={1}
                      >
                        {k.meaning_vi}
                      </Text>
                    </SakuraCard>
                  ))}
                </View>
              </>
            )}

            {/* Data Provenance */}
            {/* <SakuraCard style={{ marginTop: 16, padding: 12 }}>
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: "700",
                  color: theme.textMuted,
                }}
              >
                Nguồn dữ liệu chính thức:{" "}
                {v.provenance
                  .map((p) => `${p.name} (${p.license_name})`)
                  .join(" · ")}
              </Text>
            </SakuraCard> */}
            {/* Interactive Community Comments & Mnemonics */}
            <EntityCommentsSection
              targetType="vocabulary"
              targetId={v.id}
              targetLabel={`${v.kanji || v.hiragana} (${v.hiragana}) — ${v.primaryMeaningVi}`}
            />
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  bigWord: { fontSize: 34, fontWeight: "900", marginTop: 10 },
  noteBox: { padding: 12, borderRadius: 12, marginTop: 12 },
  conjRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
});
