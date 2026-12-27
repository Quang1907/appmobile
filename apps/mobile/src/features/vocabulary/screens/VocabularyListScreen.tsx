import { Ionicons } from "@expo/vector-icons";
import { JLPT_COLORS, type JlptCode } from "@sakura/shared";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { JlptBadge, PosBadge } from "../../../components/PosBadge";
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from "../../../components/SakuraPrimitives";
import { SakuraSelect } from "../../../components/SakuraSelect";
import { VisibilityToggleBar } from "../../../components/VisibilityToggleBar";
import { apiRequest } from "../../../lib/api";
import { offlineDb } from "../../../lib/offlineDb";
import { useAppStore } from "../../../store/useAppStore";
import { useSakuraTheme } from "../../../theme/sakuraTheme";

interface SampleWord {
  id: number;
  display: string;
  hiragana: string;
  meaningVi: string;
}

interface TopicTaxonomyItem {
  id: number;
  slug: string;
  nameVi: string;
  nameJa: string;
  icon: string;
  colorHex: string;
  wordCount: number;
  learnedCount: number;
  masteredCount: number;
  samples: SampleWord[];
}

interface WordTypeTaxonomyItem {
  id: number;
  code: string;
  parentCategory: string;
  nameVi: string;
  nameJa: string;
  colorHex: string;
  descriptionVi: string | null;
  wordCount: number;
  learnedCount: number;
  masteredCount: number;
  samples: SampleWord[];
}

interface WordTypeGroupItem {
  code: string;
  nameVi: string;
  nameJa: string;
  colorHex: string;
  descriptionVi: string;
  wordCount: number;
  learnedCount: number;
  masteredCount: number;
  items: WordTypeTaxonomyItem[];
}

interface VerbGroupTaxonomyItem {
  id: number;
  code: string;
  groupNumber: number;
  nameVi: string;
  nameJa: string;
  descriptionVi: string;
  wordCount: number;
  learnedCount: number;
  masteredCount: number;
  samples: SampleWord[];
}

interface TransitivityTaxonomyItem {
  code: string;
  nameVi: string;
  nameJa: string;
  colorHex: string;
  descriptionVi: string;
  wordCount: number;
  learnedCount: number;
  masteredCount: number;
  samples: SampleWord[];
}

interface JlptTaxonomyItem {
  id: number;
  code: JlptCode;
  nameVi: string;
  nameJa: string;
  wordCount: number;
  learnedCount: number;
  masteredCount: number;
}

interface TaxonomyResponse {
  jlpt: string;
  summary: { totalWords: number; learnedWords: number; masteredWords: number };
  topics: TopicTaxonomyItem[];
  wordTypeGroups: WordTypeGroupItem[];
  wordTypes: WordTypeTaxonomyItem[];
  verbGroups: VerbGroupTaxonomyItem[];
  transitivityGroups: TransitivityTaxonomyItem[];
  jlptLevels: JlptTaxonomyItem[];
}

interface VocabListItem {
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
  verbGroupNumber: number | null;
  verbGroupNameVi?: string | null;
  transitivity: string;
  jlptCode: string;
  lessonNumber: number | null;
  topicSlug?: string | null;
  topicNameVi: string | null;
  studyStatus: string;
}

type HubSection = "lessons" | "topics" | "wordTypes" | "verbGroups" | "jlpt";

interface VocabLessonOption {
  id: number;
  code: string;
  jlptCode: string;
  lessonNumber: number;
  titleVi: string;
  vocabCount?: number;
}

function mapTopicIcon(icon: string): keyof typeof Ionicons.glyphMap {
  const map: Record<string, keyof typeof Ionicons.glyphMap> = {
    sun: "sunny-outline",
    utensils: "restaurant-outline",
    book: "school-outline",
    briefcase: "briefcase-outline",
    plane: "airplane-outline",
    music: "musical-notes-outline",
    users: "people-outline",
    clock: "time-outline",
    heart: "heart-outline",
    link: "git-network-outline",
    sakura: "flower-outline",
  };
  return map[icon] ?? "pricetag-outline";
}

const VERB_GROUP_COLORS: Record<number, string> = {
  1: "#E11D48",
  2: "#DB2777",
  3: "#9333EA",
};

const CONJUGATABLE_WORD_TYPES = new Set([
  "verb_group1",
  "verb_group2",
  "verb_group3",
  "adj_i",
  "adj_na",
  "noun_suru",
]);

export default function VocabularyBrowserScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    mode?: string;
    section?: string;
    jlpt?: string;
    topic?: string;
    wordType?: string;
    parentCategory?: string;
    verbGroup?: string;
    transitivity?: string;
  }>();
  const theme = useSakuraTheme();
  const vis = useAppStore((s) => s.settings);
  const { width } = useWindowDimensions();
  const isTwoCol = width >= 640;

  // Two-mode UX: Visual Study Hub vs Detailed Multi-Filter List
  const [viewMode, setViewMode] = useState<"hub" | "list">("hub");
  const [hubSection, setHubSection] = useState<HubSection>("topics");
  const [showFilters, setShowFilters] = useState(true);

  // Multi-condition simultaneous filters
  const [jlpt, setJlpt] = useState<string>("ALL");
  const [lessonId, setLessonId] = useState<string>("ALL");
  const [parentCategory, setParentCategory] = useState<string>("ALL");
  const [wordType, setWordType] = useState<string>("ALL");
  const [verbGroup, setVerbGroup] = useState<string>("ALL");
  const [transitivity, setTransitivity] = useState<string>("ALL");
  const [lessonFrom, setLessonFrom] = useState<string>("");
  const [lessonTo, setLessonTo] = useState<string>("");
  const [topic, setTopic] = useState<string>("ALL");
  const [studyStatus, setStudyStatus] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<string>("default");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const PAGE_SIZE = 50;

  // Sync incoming navigation query params (from Home Dashboard or other screens)
  useEffect(() => {
    if (
      params.section &&
      ["topics", "wordTypes", "verbGroups", "jlpt"].includes(params.section)
    ) {
      setHubSection(params.section as HubSection);
      if (params.mode !== "list") setViewMode("hub");
    }
    if (params.mode === "hub" || params.mode === "list") {
      setViewMode(params.mode);
    }
    if (params.jlpt) setJlpt(params.jlpt);
    if (params.topic) {
      setTopic(params.topic);
      setViewMode("list");
    }
    if (params.wordType) {
      setWordType(params.wordType);
      setViewMode("list");
    }
    if (params.parentCategory) {
      setParentCategory(params.parentCategory);
      setViewMode("list");
    }
    if (params.verbGroup) {
      setVerbGroup(params.verbGroup);
      setParentCategory("verb");
      setViewMode("list");
    }
    if (params.transitivity) {
      setTransitivity(params.transitivity);
      setViewMode("list");
    }
  }, [
    params.mode,
    params.section,
    params.jlpt,
    params.topic,
    params.wordType,
    params.parentCategory,
    params.verbGroup,
    params.transitivity,
  ]);

  useEffect(() => {
    setPage(1);
  }, [
    jlpt,
    lessonId,
    parentCategory,
    wordType,
    verbGroup,
    transitivity,
    lessonFrom,
    lessonTo,
    topic,
    studyStatus,
    sortBy,
    search,
  ]);

  const lessonsQuery = useQuery({
    queryKey: ["jlpt-lessons-vocab", jlpt],
    staleTime: 60_000,
    queryFn: () =>
      apiRequest<{ lessons: VocabLessonOption[] }>(
        `/jlpt/lessons${jlpt !== "ALL" ? `?jlpt=${jlpt}` : ""}`,
      ),
  });

  // Live Taxonomy API (Topics, 17 Word Types, 3 Verb Groups, Transitivity, JLPT + User Mastery)
  const taxonomyQuery = useQuery({
    queryKey: ["vocabulary-taxonomy", jlpt],
    queryFn: () =>
      apiRequest<TaxonomyResponse>(
        `/vocabulary/taxonomy${jlpt !== "ALL" ? `?jlpt=${jlpt}` : ""}`,
      ),
  });

  // Detailed Vocabulary List Query (only active in list mode)
  const listQuery = useQuery({
    queryKey: [
      "vocabulary",
      jlpt,
      lessonId,
      parentCategory,
      wordType,
      verbGroup,
      transitivity,
      lessonFrom,
      lessonTo,
      topic,
      studyStatus,
      sortBy,
      search,
      page,
    ],
    enabled: viewMode === "list",
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (jlpt !== "ALL") qs.set("jlpt", jlpt);
      if (lessonId !== "ALL") qs.set("lessonId", lessonId);
      if (parentCategory !== "ALL") qs.set("parentCategory", parentCategory);
      if (wordType !== "ALL") qs.set("wordType", wordType);
      if (verbGroup !== "ALL") qs.set("verbGroup", verbGroup);
      if (transitivity !== "ALL") qs.set("transitivity", transitivity);
      if (lessonFrom.trim()) qs.set("lessonFrom", lessonFrom.trim());
      if (lessonTo.trim()) qs.set("lessonTo", lessonTo.trim());
      if (topic !== "ALL") qs.set("topic", topic);
      if (studyStatus !== "ALL") qs.set("studyStatus", studyStatus);
      if (sortBy !== "default") qs.set("sortBy", sortBy);
      if (search.trim()) qs.set("search", search.trim());
      qs.set("page", String(page));
      qs.set("limit", String(PAGE_SIZE));

      try {
        return await apiRequest<{ total: number; items: VocabListItem[] }>(
          `/vocabulary?${qs.toString()}`,
        );
      } catch {
        const offlineVocab = await offlineDb.getAllOfflineVocabulary();
        if (offlineVocab.length > 0) {
          const filtered = offlineVocab.filter((v) => {
            if (jlpt !== "ALL" && v.jlptCode !== jlpt) return false;
            if (wordType !== "ALL" && v.word_type_code !== wordType)
              return false;
            if (search.trim()) {
              const q = search.trim().toLowerCase();
              const hay =
                `${v.kanji ?? ""} ${v.hiragana ?? ""} ${v.romaji ?? ""} ${v.primary_meaning_vi ?? ""}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          });
          return {
            total: filtered.length,
            items: filtered.map((v) => ({
              id: Number(v.id),
              kanji: (v.kanji as string) ?? null,
              hiragana: String(v.hiragana),
              katakana: (v.katakana as string) ?? null,
              romaji: String(v.romaji ?? ""),
              hanViet: (v.han_viet as string) ?? null,
              primaryMeaningVi: String(v.primary_meaning_vi ?? ""),
              primaryMeaningEn: String(v.primary_meaning_en ?? ""),
              wordTypeCode: String(v.word_type_code ?? "noun_common"),
              wordTypeNameVi: String(v.word_type_name_vi ?? "Danh từ"),
              verbGroupNumber:
                v.verb_group_code === "group1"
                  ? 1
                  : v.verb_group_code === "group2"
                    ? 2
                    : v.verb_group_code === "group3"
                      ? 3
                      : null,
              transitivity: String(v.transitivity ?? "none"),
              jlptCode: String(v.jlptCode ?? "N5"),
              lessonNumber: null,
              topicNameVi: null,
              studyStatus: "new",
            })),
          };
        }
        throw new Error(
          "Không kết nối được máy chủ và chưa có gói Offline cho cấp độ này.",
        );
      }
    },
  });

  const tax = taxonomyQuery.data;

  const resetFilters = () => {
    setJlpt("ALL");
    setParentCategory("ALL");
    setWordType("ALL");
    setVerbGroup("ALL");
    setTransitivity("ALL");
    setLessonFrom("");
    setLessonTo("");
    setTopic("ALL");
    setStudyStatus("ALL");
    setSortBy("default");
    setSearch("");
    setPage(1);
  };

  // Open list view pre-filtered to a specific category from Hub
  const openCategoryInList = (patch: {
    topic?: string;
    parentCategory?: string;
    wordType?: string;
    verbGroup?: string;
    transitivity?: string;
    jlpt?: string;
  }) => {
    setParentCategory(patch.parentCategory ?? "ALL");
    setWordType(patch.wordType ?? "ALL");
    setVerbGroup(patch.verbGroup ?? "ALL");
    setTransitivity(patch.transitivity ?? "ALL");
    setTopic(patch.topic ?? "ALL");
    if (patch.jlpt !== undefined) setJlpt(patch.jlpt);
    setLessonFrom("");
    setLessonTo("");
    setStudyStatus("ALL");
    setSearch("");
    setPage(1);
    setShowFilters(false);
    setViewMode("list");
  };

  // Launch Flashcards scoped to a specific category or current filters
  const openFlashcards = (scope: {
    title: string;
    jlpt?: string;
    topic?: string;
    wordType?: string;
    parentCategory?: string;
    verbGroup?: string;
    transitivity?: string;
  }) => {
    const qs = new URLSearchParams({ type: "vocabulary", title: scope.title });
    const lvl = scope.jlpt ?? jlpt;
    if (lvl && lvl !== "ALL") qs.set("jlpt", lvl);
    if (scope.topic && scope.topic !== "ALL") qs.set("topic", scope.topic);
    if (scope.wordType && scope.wordType !== "ALL")
      qs.set("wordType", scope.wordType);
    if (scope.parentCategory && scope.parentCategory !== "ALL")
      qs.set("parentCategory", scope.parentCategory);
    if (scope.verbGroup && scope.verbGroup !== "ALL")
      qs.set("verbGroup", scope.verbGroup);
    if (scope.transitivity && scope.transitivity !== "ALL")
      qs.set("transitivity", scope.transitivity);
    router.push(`/practice/flashcards?${qs.toString()}` as never);
  };

  // Launch Conjugation Trainer scoped to a specific verb group / word type / transitivity
  const openConjugation = (scope: {
    title: string;
    jlpt?: string;
    verbGroup?: string;
    wordType?: string;
    transitivity?: string;
    topic?: string;
  }) => {
    const qs = new URLSearchParams({ title: scope.title });
    const lvl = scope.jlpt ?? jlpt;
    if (lvl && lvl !== "ALL") qs.set("jlpt", lvl);
    if (scope.verbGroup && scope.verbGroup !== "ALL")
      qs.set("verbGroup", scope.verbGroup);
    if (scope.wordType && scope.wordType !== "ALL")
      qs.set("wordType", scope.wordType);
    if (scope.transitivity && scope.transitivity !== "ALL")
      qs.set("transitivity", scope.transitivity);
    if (scope.topic && scope.topic !== "ALL") qs.set("topic", scope.topic);
    router.push(`/practice/conjugation?${qs.toString()}` as never);
  };

  // Active Context Banner metadata when studying a chosen category in List mode
  const activeContext = useMemo(() => {
    if (!tax) return null;
    if (topic !== "ALL") {
      const t = tax.topics.find((x) => x.slug === topic);
      if (t) {
        return {
          title: `Chủ đề: ${t.nameVi}`,
          subtitle: `${t.nameJa}${jlpt !== "ALL" ? ` · JLPT ${jlpt}` : ""}`,
          color: t.colorHex,
          canConjugate: parentCategory === "verb" || verbGroup !== "ALL",
        };
      }
    }
    if (verbGroup !== "ALL") {
      const vg = tax.verbGroups.find(
        (x) => String(x.groupNumber) === verbGroup || x.code === verbGroup,
      );
      if (vg) {
        return {
          title: vg.nameVi,
          subtitle: vg.descriptionVi,
          color: VERB_GROUP_COLORS[vg.groupNumber] ?? theme.secondary,
          canConjugate: true,
        };
      }
    }
    if (wordType !== "ALL") {
      const wt = tax.wordTypes.find((x) => x.code === wordType);
      if (wt) {
        return {
          title: `Loại từ: ${wt.nameVi} (${wt.nameJa})`,
          subtitle:
            wt.descriptionVi ||
            "Lọc theo đúng từ loại chuẩn hóa toàn hệ thống.",
          color: wt.colorHex,
          canConjugate: CONJUGATABLE_WORD_TYPES.has(wt.code),
        };
      }
    }
    if (transitivity !== "ALL") {
      const tr = tax.transitivityGroups.find((x) => x.code === transitivity);
      if (tr) {
        return {
          title: tr.nameVi,
          subtitle: tr.descriptionVi,
          color: tr.colorHex,
          canConjugate: true,
        };
      }
    }
    if (parentCategory !== "ALL") {
      const grp = tax.wordTypeGroups.find((x) => x.code === parentCategory);
      if (grp) {
        return {
          title: `Nhóm từ loại: ${grp.nameVi} (${grp.nameJa})`,
          subtitle: grp.descriptionVi,
          color: grp.colorHex,
          canConjugate:
            parentCategory === "verb" || parentCategory === "adjective",
        };
      }
    }
    return null;
  }, [
    tax,
    topic,
    verbGroup,
    wordType,
    transitivity,
    parentCategory,
    jlpt,
    theme.secondary,
  ]);

  const visibleWordTypesForFilter = useMemo(() => {
    const all = tax?.wordTypes ?? [];
    if (parentCategory === "ALL") return all;
    return all.filter((w) => w.parentCategory === parentCategory);
  }, [tax, parentCategory]);

  const renderProgressBar = (
    learned: number,
    mastered: number,
    total: number,
    color: string,
  ) => {
    const pct =
      total > 0 ? Math.min(100, Math.round((learned / total) * 100)) : 0;
    return (
      <View style={{ marginTop: 8 }}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginBottom: 4,
          }}
        >
          <Text
            style={{ fontSize: 11, fontWeight: "700", color: theme.textMuted }}
          >
            {learned > 0
              ? `Đã học ${learned}/${total} · Thuộc ${mastered}`
              : `${total.toLocaleString()} từ vựng`}
          </Text>
          {learned > 0 && (
            <Text style={{ fontSize: 11, fontWeight: "800", color }}>
              {pct}%
            </Text>
          )}
        </View>
        <View style={[styles.progressTrack, { backgroundColor: theme.bgSoft }]}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: color,
                width: `${Math.max(learned > 0 ? 4 : 0, pct)}%`,
              },
            ]}
          />
        </View>
      </View>
    );
  };

  const renderSamples = (samples: SampleWord[]) => {
    if (!samples.length) return null;
    return (
      <View style={styles.sampleRow}>
        {samples.map((s) => (
          <View
            key={s.id}
            style={[
              styles.samplePill,
              { backgroundColor: theme.bgSoft, borderColor: theme.border },
            ]}
          >
            <Text
              style={{ fontSize: 11.5, fontWeight: "800", color: theme.text }}
              numberOfLines={1}
            >
              {s.display}
              <Text style={{ fontWeight: "500", color: theme.textMuted }}>
                {" "}
                ({s.meaningVi.slice(0, 18)})
              </Text>
            </Text>
          </View>
        ))}
      </View>
    );
  };

  const renderHub = () => (
    <SakuraStateView
      loading={taxonomyQuery.isLoading}
      error={
        taxonomyQuery.error ? (taxonomyQuery.error as Error).message : null
      }
      onRetry={() => taxonomyQuery.refetch()}
    >
      {tax && (
        <>
          {/* JLPT Scope Bar + Summary */}
          <SakuraCard style={{ padding: 12, marginBottom: 12 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: theme.textMuted,
                }}
              >
                Phạm vi cấp độ JLPT:
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: theme.primary,
                }}
              >
                {tax.summary.totalWords.toLocaleString()} từ · Đã học{" "}
                {tax.summary.learnedWords}
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {["ALL", "N5", "N4", "N3", "N2", "N1"].map((lvl) => (
                <SakuraChip
                  key={lvl}
                  label={lvl === "ALL" ? "Tất cả N5–N1" : lvl}
                  active={jlpt === lvl}
                  onPress={() => setJlpt(lvl)}
                />
              ))}
            </ScrollView>
          </SakuraCard>

          {/* 5 Taxonomy Dimension Tabs (wrapped cleanly for Web & Mobile, no horizontal scroll needed) */}
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 12,
            }}
          >
            {[
              {
                k: "lessons",
                l: `📚 Theo Bài Học (${lessonsQuery.data?.lessons.length ?? 0})`,
              },
              { k: "topics", l: `🌸 Chủ đề (${tax.topics.length})` },
              { k: "wordTypes", l: `🏷️ Loại từ (${tax.wordTypes.length})` },
              { k: "verbGroups", l: "⚡ Nhóm ĐT & Tự/Tha" },
              { k: "jlpt", l: "🎓 Cấp độ JLPT" },
            ].map((tab) => {
              const active = hubSection === tab.k;
              return (
                <Pressable
                  key={tab.k}
                  onPress={() => setHubSection(tab.k as HubSection)}
                  style={[
                    styles.dimTab,
                    {
                      marginRight: 0,
                      backgroundColor: active ? theme.secondary : theme.card,
                      borderColor: active ? theme.secondary : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "800",
                      color: active ? "#FFF" : theme.text,
                    }}
                  >
                    {tab.l}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* SECTION 0: BY LESSON */}
          {hubSection === "lessons" && (
            <View style={styles.hubGrid}>
              {(lessonsQuery.data?.lessons ?? []).map((ls) => (
                <SakuraCard
                  key={ls.id}
                  onPress={() => {
                    setLessonId(String(ls.id));
                    setTopic("ALL");
                    setWordType("ALL");
                    setParentCategory("ALL");
                    setVerbGroup("ALL");
                    setTransitivity("ALL");
                    setViewMode("list");
                  }}
                  style={[
                    styles.hubCard,
                    {
                      width: isTwoCol ? "48.8%" : "100%",
                      borderLeftWidth: 4,
                      borderLeftColor: theme.primary,
                    },
                  ]}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 4,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: "900",
                        color: theme.text,
                      }}
                    >
                      Bài {ls.lessonNumber}
                    </Text>
                    <JlptBadge level={ls.jlptCode} />
                  </View>
                  <Text
                    style={{
                      fontSize: 13,
                      color: theme.textSecondary,
                      marginBottom: 8,
                    }}
                    numberOfLines={2}
                  >
                    {ls.titleVi}
                  </Text>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "800",
                        color: theme.primary,
                      }}
                    >
                      {ls.vocabCount ?? 0} từ vựng →
                    </Text>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        router.push({
                          pathname: "/flashcards",
                          params: {
                            type: "vocabulary",
                            jlpt: ls.jlptCode,
                            lessonId: String(ls.id),
                            title: `${ls.jlptCode} · Bài ${ls.lessonNumber}: ${ls.titleVi}`,
                          },
                        });
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: theme.secondarySoft,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: "800",
                          color: theme.secondary,
                        }}
                      >
                        🃏 Flashcard
                      </Text>
                    </Pressable>
                  </View>
                </SakuraCard>
              ))}
            </View>
          )}

          {/* SECTION 1: TOPICS */}
          {hubSection === "topics" && (
            <View style={styles.hubGrid}>
              {tax.topics.map((tp) => (
                <SakuraCard
                  key={tp.slug}
                  onPress={() => openCategoryInList({ topic: tp.slug })}
                  style={[
                    styles.hubCard,
                    {
                      width: isTwoCol ? "48.8%" : "100%",
                      borderLeftWidth: 4,
                      borderLeftColor: tp.colorHex,
                    },
                  ]}
                >
                  <View style={styles.hubCardHead}>
                    <View
                      style={[
                        styles.iconBox,
                        { backgroundColor: `${tp.colorHex}22` },
                      ]}
                    >
                      <Ionicons
                        name={mapTopicIcon(tp.icon)}
                        size={21}
                        color={tp.colorHex}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 15.5,
                          fontWeight: "900",
                          color: theme.text,
                        }}
                        numberOfLines={1}
                      >
                        {tp.nameVi}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          color: theme.textMuted,
                          fontWeight: "700",
                        }}
                      >
                        {tp.nameJa}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.countBadge,
                        { backgroundColor: `${tp.colorHex}20` },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "900",
                          color: tp.colorHex,
                        }}
                      >
                        {tp.wordCount.toLocaleString()}
                      </Text>
                    </View>
                  </View>

                  {renderProgressBar(
                    tp.learnedCount,
                    tp.masteredCount,
                    tp.wordCount,
                    tp.colorHex,
                  )}
                  {renderSamples(tp.samples)}

                  <View style={styles.cardActionRow}>
                    <Pressable
                      onPress={() => openCategoryInList({ topic: tp.slug })}
                      style={[
                        styles.miniAction,
                        { backgroundColor: theme.primarySoft, flex: 1 },
                      ]}
                    >
                      <Ionicons
                        name="book-outline"
                        size={14}
                        color={theme.primary}
                      />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "800",
                          color: theme.primary,
                        }}
                      >
                        Xem từ vựng
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        openFlashcards({
                          title: `Chủ đề: ${tp.nameVi}`,
                          topic: tp.slug,
                        })
                      }
                      style={[
                        styles.miniAction,
                        { backgroundColor: theme.secondarySoft, flex: 1 },
                      ]}
                    >
                      <Ionicons
                        name="albums-outline"
                        size={14}
                        color={theme.secondary}
                      />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "800",
                          color: theme.secondary,
                        }}
                      >
                        Flashcard
                      </Text>
                    </Pressable>
                  </View>
                </SakuraCard>
              ))}
            </View>
          )}

          {/* SECTION 2: WORD TYPES (4 parent categories + 17 specific types) */}
          {hubSection === "wordTypes" && (
            <View style={{ gap: 16 }}>
              {tax.wordTypeGroups.map((grp) => (
                <View key={grp.code}>
                  <View style={styles.parentHeader}>
                    <View
                      style={[
                        styles.colorDot,
                        { backgroundColor: grp.colorHex },
                      ]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 16.5,
                          fontWeight: "900",
                          color: theme.text,
                        }}
                      >
                        {grp.nameVi}{" "}
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: "700",
                            color: theme.textMuted,
                          }}
                        >
                          ({grp.nameJa}) · {grp.wordCount.toLocaleString()} từ
                        </Text>
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          color: theme.textSecondary,
                          marginTop: 2,
                        }}
                      >
                        {grp.descriptionVi}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() =>
                        openCategoryInList({ parentCategory: grp.code })
                      }
                      style={[
                        styles.viewAllPill,
                        {
                          backgroundColor: `${grp.colorHex}18`,
                          borderColor: grp.colorHex,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: "800",
                          color: grp.colorHex,
                        }}
                      >
                        Xem tất cả →
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.hubGrid}>
                    {grp.items.map((wt) => {
                      const canConj = CONJUGATABLE_WORD_TYPES.has(wt.code);
                      return (
                        <SakuraCard
                          key={wt.code}
                          onPress={() =>
                            openCategoryInList({
                              parentCategory: wt.parentCategory,
                              wordType: wt.code,
                            })
                          }
                          style={[
                            styles.hubCard,
                            {
                              width: isTwoCol ? "48.8%" : "100%",
                              borderLeftWidth: 4,
                              borderLeftColor: wt.colorHex,
                            },
                          ]}
                        >
                          <View
                            style={{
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
                                  fontWeight: "900",
                                  color: theme.text,
                                }}
                              >
                                {wt.nameVi}
                              </Text>
                              <Text
                                style={{
                                  fontSize: 11.5,
                                  color: wt.colorHex,
                                  fontWeight: "800",
                                }}
                              >
                                {wt.nameJa}
                              </Text>
                            </View>
                            <View
                              style={[
                                styles.countBadge,
                                { backgroundColor: `${wt.colorHex}20` },
                              ]}
                            >
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: "900",
                                  color: wt.colorHex,
                                }}
                              >
                                {wt.wordCount.toLocaleString()}
                              </Text>
                            </View>
                          </View>

                          {wt.descriptionVi && (
                            <Text
                              style={{
                                fontSize: 11.5,
                                color: theme.textSecondary,
                                marginTop: 5,
                              }}
                              numberOfLines={2}
                            >
                              {wt.descriptionVi}
                            </Text>
                          )}

                          {renderProgressBar(
                            wt.learnedCount,
                            wt.masteredCount,
                            wt.wordCount,
                            wt.colorHex,
                          )}
                          {renderSamples(wt.samples)}

                          <View style={styles.cardActionRow}>
                            <Pressable
                              onPress={() =>
                                openCategoryInList({
                                  parentCategory: wt.parentCategory,
                                  wordType: wt.code,
                                })
                              }
                              style={[
                                styles.miniAction,
                                { backgroundColor: theme.primarySoft, flex: 1 },
                              ]}
                            >
                              <Ionicons
                                name="book-outline"
                                size={13}
                                color={theme.primary}
                              />
                              <Text
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: "800",
                                  color: theme.primary,
                                }}
                              >
                                Xem từ
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() =>
                                openFlashcards({
                                  title: wt.nameVi,
                                  wordType: wt.code,
                                })
                              }
                              style={[
                                styles.miniAction,
                                {
                                  backgroundColor: theme.secondarySoft,
                                  flex: 1,
                                },
                              ]}
                            >
                              <Ionicons
                                name="albums-outline"
                                size={13}
                                color={theme.secondary}
                              />
                              <Text
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: "800",
                                  color: theme.secondary,
                                }}
                              >
                                Flashcard
                              </Text>
                            </Pressable>
                            {canConj && (
                              <Pressable
                                onPress={() =>
                                  openConjugation({
                                    title: wt.nameVi,
                                    wordType: wt.code,
                                  })
                                }
                                style={[
                                  styles.miniAction,
                                  { backgroundColor: theme.skySoft, flex: 1 },
                                ]}
                              >
                                <Ionicons
                                  name="swap-horizontal"
                                  size={13}
                                  color={theme.sky}
                                />
                                <Text
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: "800",
                                    color: theme.sky,
                                  }}
                                >
                                  Chia thể
                                </Text>
                              </Pressable>
                            )}
                          </View>
                        </SakuraCard>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* SECTION 3: VERB GROUPS (1/2/3) & TRANSITIVITY (Tự/Tha ĐT) */}
          {hubSection === "verbGroups" && (
            <View style={{ gap: 14 }}>
              <Text
                style={{ fontSize: 16, fontWeight: "900", color: theme.text }}
              >
                ⚡ 3 Nhóm Động Từ Tiếng Nhật (Theo Quy Tắc Chia Thể)
              </Text>
              {tax.verbGroups.map((vg) => {
                const color =
                  VERB_GROUP_COLORS[vg.groupNumber] ?? theme.primary;
                return (
                  <SakuraCard
                    key={vg.code}
                    onPress={() =>
                      openCategoryInList({
                        parentCategory: "verb",
                        verbGroup: String(vg.groupNumber),
                      })
                    }
                    style={{
                      borderLeftWidth: 5,
                      borderLeftColor: color,
                      padding: 15,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <View
                        style={[styles.vgBadge, { backgroundColor: color }]}
                      >
                        <Text
                          style={{
                            color: "#FFF",
                            fontSize: 16,
                            fontWeight: "900",
                          }}
                        >
                          N{vg.groupNumber}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: "900",
                            color: theme.text,
                          }}
                        >
                          {vg.nameVi}
                        </Text>
                        <Text
                          style={{ fontSize: 12, fontWeight: "700", color }}
                        >
                          {vg.nameJa}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.countBadge,
                          { backgroundColor: `${color}18` },
                        ]}
                      >
                        <Text
                          style={{ fontSize: 13, fontWeight: "900", color }}
                        >
                          {vg.wordCount.toLocaleString()} ĐT
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={{
                        fontSize: 12.5,
                        color: theme.textSecondary,
                        marginTop: 8,
                        lineHeight: 19,
                      }}
                    >
                      💡 {vg.descriptionVi}
                    </Text>

                    {renderProgressBar(
                      vg.learnedCount,
                      vg.masteredCount,
                      vg.wordCount,
                      color,
                    )}
                    {renderSamples(vg.samples)}

                    <View style={styles.cardActionRow}>
                      <Pressable
                        onPress={() =>
                          openCategoryInList({
                            parentCategory: "verb",
                            verbGroup: String(vg.groupNumber),
                          })
                        }
                        style={[
                          styles.miniAction,
                          { backgroundColor: theme.primarySoft, flex: 1 },
                        ]}
                      >
                        <Ionicons
                          name="list-outline"
                          size={14}
                          color={theme.primary}
                        />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: theme.primary,
                          }}
                        >
                          Danh sách ĐT
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          openFlashcards({
                            title: vg.nameVi,
                            verbGroup: String(vg.groupNumber),
                          })
                        }
                        style={[
                          styles.miniAction,
                          { backgroundColor: theme.secondarySoft, flex: 1 },
                        ]}
                      >
                        <Ionicons
                          name="albums-outline"
                          size={14}
                          color={theme.secondary}
                        />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: theme.secondary,
                          }}
                        >
                          Flashcard
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          openConjugation({
                            title: vg.nameVi,
                            verbGroup: String(vg.groupNumber),
                          })
                        }
                        style={[
                          styles.miniAction,
                          { backgroundColor: theme.skySoft, flex: 1 },
                        ]}
                      >
                        <Ionicons
                          name="swap-horizontal"
                          size={14}
                          color={theme.sky}
                        />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: theme.sky,
                          }}
                        >
                          Luyện chia thể
                        </Text>
                      </Pressable>
                    </View>
                  </SakuraCard>
                );
              })}

              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "900",
                  color: theme.text,
                  marginTop: 6,
                }}
              >
                🔀 Phân Biệt Tự Động Từ (自動詞) & Tha Động Từ (他動詞)
              </Text>
              <View style={styles.hubGrid}>
                {tax.transitivityGroups.map((tr) => (
                  <SakuraCard
                    key={tr.code}
                    onPress={() =>
                      openCategoryInList({ transitivity: tr.code })
                    }
                    style={[
                      styles.hubCard,
                      {
                        width: isTwoCol ? "48.8%" : "100%",
                        borderLeftWidth: 4,
                        borderLeftColor: tr.colorHex,
                      },
                    ]}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: 15,
                            fontWeight: "900",
                            color: theme.text,
                          }}
                        >
                          {tr.nameVi}
                        </Text>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: tr.colorHex,
                          }}
                        >
                          {tr.nameJa}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.countBadge,
                          { backgroundColor: `${tr.colorHex}20` },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "900",
                            color: tr.colorHex,
                          }}
                        >
                          {tr.wordCount.toLocaleString()}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={{
                        fontSize: 12,
                        color: theme.textSecondary,
                        marginTop: 6,
                        lineHeight: 18,
                      }}
                    >
                      {tr.descriptionVi}
                    </Text>

                    {renderProgressBar(
                      tr.learnedCount,
                      tr.masteredCount,
                      tr.wordCount,
                      tr.colorHex,
                    )}
                    {renderSamples(tr.samples)}

                    <View style={styles.cardActionRow}>
                      <Pressable
                        onPress={() =>
                          openCategoryInList({ transitivity: tr.code })
                        }
                        style={[
                          styles.miniAction,
                          { backgroundColor: theme.primarySoft, flex: 1 },
                        ]}
                      >
                        <Ionicons
                          name="book-outline"
                          size={14}
                          color={theme.primary}
                        />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: theme.primary,
                          }}
                        >
                          Xem từ
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          openFlashcards({
                            title: tr.nameVi,
                            transitivity: tr.code,
                          })
                        }
                        style={[
                          styles.miniAction,
                          { backgroundColor: theme.secondarySoft, flex: 1 },
                        ]}
                      >
                        <Ionicons
                          name="albums-outline"
                          size={14}
                          color={theme.secondary}
                        />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: theme.secondary,
                          }}
                        >
                          Flashcard
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          openConjugation({
                            title: tr.nameVi,
                            transitivity: tr.code,
                          })
                        }
                        style={[
                          styles.miniAction,
                          { backgroundColor: theme.skySoft, flex: 1 },
                        ]}
                      >
                        <Ionicons
                          name="swap-horizontal"
                          size={14}
                          color={theme.sky}
                        />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: theme.sky,
                          }}
                        >
                          Chia thể
                        </Text>
                      </Pressable>
                    </View>
                  </SakuraCard>
                ))}
              </View>
            </View>
          )}

          {/* SECTION 4: JLPT LEVELS */}
          {hubSection === "jlpt" && (
            <View style={{ gap: 10 }}>
              {tax.jlptLevels.map((lv) => {
                const badge = JLPT_COLORS[lv.code] ?? JLPT_COLORS.N5;
                return (
                  <SakuraCard
                    key={lv.code}
                    onPress={() => openCategoryInList({ jlpt: lv.code })}
                    style={{
                      padding: 14,
                      borderLeftWidth: 5,
                      borderLeftColor: badge.accent,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <View
                        style={[
                          styles.jlptSquare,
                          {
                            backgroundColor: badge.bg,
                            borderColor: badge.accent,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 17,
                            fontWeight: "900",
                            color: badge.text,
                          }}
                        >
                          {lv.code}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: 15.5,
                            fontWeight: "900",
                            color: theme.text,
                          }}
                        >
                          {lv.nameVi}
                        </Text>
                        <Text style={{ fontSize: 12, color: theme.textMuted }}>
                          {lv.nameJa}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.countBadge,
                          { backgroundColor: badge.bg },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12.5,
                            fontWeight: "900",
                            color: badge.text,
                          }}
                        >
                          {lv.wordCount.toLocaleString()} từ
                        </Text>
                      </View>
                    </View>

                    {renderProgressBar(
                      lv.learnedCount,
                      lv.masteredCount,
                      lv.wordCount,
                      badge.accent,
                    )}

                    <View style={styles.cardActionRow}>
                      <Pressable
                        onPress={() => openCategoryInList({ jlpt: lv.code })}
                        style={[
                          styles.miniAction,
                          { backgroundColor: theme.primarySoft, flex: 1 },
                        ]}
                      >
                        <Ionicons
                          name="book-outline"
                          size={14}
                          color={theme.primary}
                        />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: theme.primary,
                          }}
                        >
                          Từ vựng {lv.code}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          openFlashcards({
                            title: `Từ vựng JLPT ${lv.code}`,
                            jlpt: lv.code,
                          })
                        }
                        style={[
                          styles.miniAction,
                          { backgroundColor: theme.secondarySoft, flex: 1 },
                        ]}
                      >
                        <Ionicons
                          name="albums-outline"
                          size={14}
                          color={theme.secondary}
                        />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: theme.secondary,
                          }}
                        >
                          Flashcard
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => router.push(`/lessons/${lv.code}`)}
                        style={[
                          styles.miniAction,
                          { backgroundColor: theme.bgSoft, flex: 1 },
                        ]}
                      >
                        <Ionicons name="list" size={14} color={theme.text} />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: theme.text,
                          }}
                        >
                          Bài học
                        </Text>
                      </Pressable>
                    </View>
                  </SakuraCard>
                );
              })}
            </View>
          )}
        </>
      )}
    </SakuraStateView>
  );

  const renderList = () => (
    <>
      {/* Active Category Study Context Banner */}
      {activeContext && (
        <SakuraCard
          style={{
            marginBottom: 12,
            padding: 13,
            borderLeftWidth: 5,
            borderLeftColor: activeContext.color,
            backgroundColor: theme.card,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 8,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{ fontSize: 16, fontWeight: "900", color: theme.text }}
              >
                {activeContext.title}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: theme.textSecondary,
                  marginTop: 3,
                  lineHeight: 17,
                }}
              >
                {activeContext.subtitle}
              </Text>
            </View>
            <Pressable
              onPress={() => setViewMode("hub")}
              style={[
                styles.backHubBtn,
                { backgroundColor: theme.bgSoft, borderColor: theme.border },
              ]}
            >
              <Ionicons name="grid-outline" size={13} color={theme.text} />
              <Text
                style={{ fontSize: 11.5, fontWeight: "800", color: theme.text }}
              >
                Đổi nhóm
              </Text>
            </Pressable>
          </View>
          <View style={styles.cardActionRow}>
            <Pressable
              onPress={() =>
                openFlashcards({
                  title: activeContext.title,
                  jlpt,
                  topic,
                  wordType,
                  parentCategory,
                  verbGroup,
                  transitivity,
                })
              }
              style={[
                styles.miniAction,
                { backgroundColor: theme.secondarySoft, flex: 1 },
              ]}
            >
              <Ionicons name="albums" size={14} color={theme.secondary} />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: theme.secondary,
                }}
              >
                Học Flashcard nhóm này
              </Text>
            </Pressable>
            {activeContext.canConjugate && (
              <Pressable
                onPress={() =>
                  openConjugation({
                    title: activeContext.title,
                    jlpt,
                    verbGroup,
                    wordType,
                    transitivity,
                    topic,
                  })
                }
                style={[
                  styles.miniAction,
                  { backgroundColor: theme.skySoft, flex: 1 },
                ]}
              >
                <Ionicons name="swap-horizontal" size={14} color={theme.sky} />
                <Text
                  style={{ fontSize: 12, fontWeight: "800", color: theme.sky }}
                >
                  Luyện chia thể
                </Text>
              </Pressable>
            )}
          </View>
        </SakuraCard>
      )}

      {/* Search bar */}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <TextInput
          value={search}
          onChangeText={(t) => {
            setSearch(t);
            setPage(1);
          }}
          placeholder="Tìm từ vựng (Kanji, Hiragana, Romaji, Hán Việt, Việt, Anh)..."
          placeholderTextColor={theme.textMuted}
          style={[
            styles.searchInput,
            {
              flex: 1,
              backgroundColor: theme.card,
              borderColor: theme.border,
              color: theme.text,
            },
          ]}
        />
        <Pressable
          onPress={() => setShowFilters((v) => !v)}
          style={[
            styles.filterToggleBtn,
            {
              backgroundColor: showFilters ? theme.primarySoft : theme.card,
              borderColor: showFilters ? theme.primary : theme.border,
            },
          ]}
        >
          <Ionicons
            name="options-outline"
            size={18}
            color={showFilters ? theme.primary : theme.textSecondary}
          />
          <Text
            style={{
              fontSize: 12,
              fontWeight: "800",
              color: showFilters ? theme.primary : theme.text,
            }}
          >
            Lọc
          </Text>
        </Pressable>
      </View>

      {/* Quick Visibility Toggle Bar */}
      <VisibilityToggleBar />

      {/* Multi-Condition Filter Card (Compact Select Dropdowns, no horizontal scroll on Web) */}
      {showFilters && (
        <SakuraCard style={{ marginBottom: 14, padding: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <SakuraSelect
              label="Cấp độ JLPT"
              value={jlpt}
              searchable={false}
              options={[
                { value: "ALL", label: "Tất cả JLPT" },
                { value: "N5", label: "JLPT N5" },
                { value: "N4", label: "JLPT N4" },
                { value: "N3", label: "JLPT N3" },
                { value: "N2", label: "JLPT N2" },
                { value: "N1", label: "JLPT N1" },
              ]}
              onChange={(val) => setJlpt(val)}
            />

            <SakuraSelect
              label="Chủ đề"
              value={topic}
              searchPlaceholder="Tìm chủ đề..."
              options={[
                { value: "ALL", label: "Mọi chủ đề" },
                ...(tax?.topics ?? []).map((tp) => ({
                  value: tp.slug,
                  label: tp.nameVi,
                  badge: `${tp.wordCount}`,
                })),
              ]}
              onChange={(val) => setTopic(val)}
            />

            <SakuraSelect
              label="Nhóm loại từ"
              value={parentCategory}
              searchable={false}
              options={[
                { value: "ALL", label: "Tất cả loại từ" },
                { value: "verb", label: "Động từ" },
                { value: "noun", label: "Danh từ" },
                { value: "adjective", label: "Tính từ い/な" },
                { value: "other", label: "Trạng/Trợ/Tượng thanh" },
              ]}
              onChange={(val) => {
                setParentCategory(val);
                setWordType("ALL");
                if (val !== "verb" && val !== "ALL") setVerbGroup("ALL");
              }}
            />

            {visibleWordTypesForFilter.length > 0 && (
              <SakuraSelect
                label="Loại từ chi tiết"
                value={wordType}
                searchPlaceholder="Tìm loại từ..."
                options={[
                  { value: "ALL", label: "Mọi loại con" },
                  ...visibleWordTypesForFilter.map((wt) => ({
                    value: wt.code,
                    label: wt.nameVi,
                    badge: `${wt.wordCount}`,
                  })),
                ]}
                onChange={(val) => {
                  setWordType(val);
                  if (val !== "ALL") {
                    const found = visibleWordTypesForFilter.find(
                      (w) => w.code === val,
                    );
                    if (found) setParentCategory(found.parentCategory);
                  }
                }}
              />
            )}
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <SakuraSelect
              label="Nhóm động từ"
              value={verbGroup}
              searchable={false}
              options={[
                { value: "ALL", label: "Mọi nhóm ĐT" },
                { value: "1", label: "Nhóm 1 (五段)" },
                { value: "2", label: "Nhóm 2 (一段)" },
                { value: "3", label: "Nhóm 3 (する/来る)" },
              ]}
              onChange={(val) => {
                setVerbGroup(val);
                if (val !== "ALL") setParentCategory("verb");
              }}
            />

            <SakuraSelect
              label="Tự / Tha động từ"
              value={transitivity}
              searchable={false}
              options={[
                { value: "ALL", label: "Mọi Tự/Tha ĐT" },
                { value: "transitive", label: "Tha động từ (他動詞)" },
                { value: "intransitive", label: "Tự động từ (自動詞)" },
                { value: "both", label: "Tự & Tha (cả hai)" },
              ]}
              onChange={(val) => setTransitivity(val)}
            />

            <SakuraSelect
              label="Trạng thái học"
              value={studyStatus}
              searchable={false}
              options={[
                { value: "ALL", label: "Mọi trạng thái" },
                { value: "new", label: "Chưa học" },
                { value: "learning", label: "Đang học" },
                { value: "mastered", label: "Đã thuộc" },
              ]}
              onChange={(val) => setStudyStatus(val)}
            />

            <SakuraSelect
              label="Sắp xếp"
              value={sortBy}
              searchable={false}
              options={[
                { value: "default", label: "Theo Bài học" },
                { value: "alpha", label: "A-Z Hiragana" },
                { value: "verb_group", label: "Theo Nhóm ĐT" },
              ]}
              onChange={(val) => setSortBy(val)}
            />
          </View>
        </SakuraCard>
      )}

      <SakuraStateView
        loading={listQuery.isLoading}
        error={listQuery.error ? (listQuery.error as Error).message : null}
        empty={
          !listQuery.isLoading && (listQuery.data?.items.length ?? 0) === 0
        }
        emptyTitle="Không tìm thấy từ vựng khớp bộ lọc"
        emptySubtitle="Hãy thử nới lỏng điều kiện chủ đề, loại từ, cấp độ JLPT hoặc từ khóa tìm kiếm."
        onRetry={() => listQuery.refetch()}
      >
        {(listQuery.data?.items ?? []).map((item) => (
          <SakuraCard
            key={item.id}
            onPress={() => router.push(`/vocabulary/${item.id}`)}
            style={{ marginBottom: 10, padding: 14 }}
          >
            <View style={styles.wordTop}>
              <View style={{ flex: 1 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "baseline",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  {vis.showKanji && (
                    <Text style={[styles.kanjiMain, { color: theme.text }]}>
                      {item.kanji || item.hiragana}
                    </Text>
                  )}
                  {vis.showHiragana && item.kanji && (
                    <Text
                      style={{
                        fontSize: 14,
                        color: theme.primary,
                        fontWeight: "700",
                      }}
                    >
                      {item.hiragana}
                    </Text>
                  )}
                  {vis.showKatakana && item.katakana && (
                    <Text
                      style={{
                        fontSize: 13.5,
                        color: theme.secondary,
                        fontWeight: "700",
                      }}
                    >
                      [{item.katakana}]
                    </Text>
                  )}
                </View>

                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                    marginTop: 3,
                  }}
                >
                  {vis.showRomaji && (
                    <Text style={{ fontSize: 12.5, color: theme.textMuted }}>
                      {item.romaji}
                    </Text>
                  )}
                  {vis.showHanViet && item.hanViet && (
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "800",
                        color: theme.secondary,
                      }}
                    >
                      【{item.hanViet}】
                    </Text>
                  )}
                </View>

                {vis.showMeaningVi && (
                  <Text style={[styles.meaningVi, { color: theme.text }]}>
                    {item.primaryMeaningVi}{" "}
                    <Text
                      style={{
                        fontSize: 12.5,
                        color: theme.textMuted,
                        fontWeight: "400",
                      }}
                    >
                      ({item.primaryMeaningEn})
                    </Text>
                  </Text>
                )}
              </View>

              {vis.showAudio && (
                <SpeakButton text={item.kanji || item.hiragana} size="sm" />
              )}
            </View>

            <View style={styles.badgeRow}>
              <JlptBadge level={item.jlptCode} />
              <PosBadge wordTypeCode={item.wordTypeCode} short />
              {item.verbGroupNumber && (
                <View
                  style={[
                    styles.transPill,
                    { backgroundColor: theme.secondarySoft },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "800",
                      color: theme.secondary,
                    }}
                  >
                    Nhóm {item.verbGroupNumber}
                  </Text>
                </View>
              )}
              {item.transitivity !== "none" && (
                <View
                  style={[styles.transPill, { backgroundColor: theme.skySoft }]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color: theme.sky,
                    }}
                  >
                    {item.transitivity === "transitive"
                      ? "Tha ĐT"
                      : item.transitivity === "intransitive"
                        ? "Tự ĐT"
                        : "Tự/Tha ĐT"}
                  </Text>
                </View>
              )}
              {item.topicNameVi && (
                <View
                  style={[
                    styles.transPill,
                    { backgroundColor: theme.primarySoft },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color: theme.primary,
                    }}
                  >
                    {item.topicNameVi}
                  </Text>
                </View>
              )}
              {item.lessonNumber && (
                <View
                  style={[styles.transPill, { backgroundColor: theme.bgSoft }]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color: theme.textMuted,
                    }}
                  >
                    Bài {item.lessonNumber}
                  </Text>
                </View>
              )}
            </View>
          </SakuraCard>
        ))}

        {(listQuery.data?.total ?? 0) > PAGE_SIZE && (
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginTop: 14,
            }}
          >
            <SakuraButton
              title="← Trang trước"
              variant="outline"
              disabled={page <= 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
            />
            <Text
              style={{
                fontSize: 13,
                fontWeight: "800",
                color: theme.textSecondary,
              }}
            >
              Trang {page} /{" "}
              {Math.ceil((listQuery.data?.total ?? 0) / PAGE_SIZE)}
            </Text>
            <SakuraButton
              title="Trang sau →"
              variant="outline"
              disabled={page * PAGE_SIZE >= (listQuery.data?.total ?? 0)}
              onPress={() => setPage((p) => p + 1)}
            />
          </View>
        )}
      </SakuraStateView>
    </>
  );

  return (
    <SakuraScreen>
      <View style={styles.titleRow}>
        <Text style={[styles.header, { color: theme.text }]}>
          Học Từ Vựng Phân Loại
        </Text>
        <Text style={{ fontSize: 13, fontWeight: "800", color: theme.primary }}>
          {viewMode === "list"
            ? `${(listQuery.data?.total ?? 0).toLocaleString()} từ`
            : `${(tax?.summary.totalWords ?? 0).toLocaleString()} từ`}
        </Text>
      </View>

      {/* Primary Segmented Mode Switcher: Visual Hub vs Filter List */}
      <View
        style={[
          styles.modeSwitch,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <Pressable
          onPress={() => setViewMode("hub")}
          style={[
            styles.modeBtn,
            viewMode === "hub" && { backgroundColor: theme.primary },
          ]}
        >
          <Ionicons
            name="grid"
            size={15}
            color={viewMode === "hub" ? "#FFF" : theme.textSecondary}
          />
          <Text
            style={{
              fontSize: 13,
              fontWeight: "800",
              color: viewMode === "hub" ? "#FFF" : theme.text,
            }}
          >
            Học theo phân loại
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setViewMode("list")}
          style={[
            styles.modeBtn,
            viewMode === "list" && { backgroundColor: theme.primary },
          ]}
        >
          <Ionicons
            name="list"
            size={16}
            color={viewMode === "list" ? "#FFF" : theme.textSecondary}
          />
          <Text
            style={{
              fontSize: 13,
              fontWeight: "800",
              color: viewMode === "list" ? "#FFF" : theme.text,
            }}
          >
            Danh sách & Tìm kiếm
          </Text>
        </Pressable>
      </View>

      {viewMode === "hub" ? renderHub() : renderList()}
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  header: { fontSize: 22, fontWeight: "900" },
  modeSwitch: {
    flexDirection: "row",
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 4,
    marginBottom: 12,
  },
  modeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  dimTab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 8,
  },
  hubGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  hubCard: { padding: 13 },
  hubCardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  countBadge: { paddingHorizontal: 9, paddingVertical: 3.5, borderRadius: 999 },
  progressTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 3 },
  sampleRow: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 9 },
  samplePill: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: "100%",
  },
  cardActionRow: { flexDirection: "row", gap: 7, marginTop: 11 },
  miniAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  parentHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  colorDot: { width: 10, height: 32, borderRadius: 5 },
  viewAllPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  vgBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  jlptSquare: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  backHubBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14.5,
  },
  filterToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  filterLbl: { fontSize: 11.5, fontWeight: "700", marginBottom: 6 },
  lessonRangeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  miniInput: {
    width: 72,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
  },
  wordTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  kanjiMain: { fontSize: 22, fontWeight: "900" },
  meaningVi: { fontSize: 14.5, fontWeight: "700", marginTop: 6 },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
    alignItems: "center",
  },
  transPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
