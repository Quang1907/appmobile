import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from "../../../components/SakuraPrimitives";
import { apiRequest } from "../../../lib/api";
import { useSakuraTheme } from "../../../theme/sakuraTheme";
import { TopicItemVisual } from "../components/TopicItemVisual";

interface TableRowItem {
  id: number;
  contentType: string;
  title: string | null;
  japaneseText: string;
  reading: string | null;
  romaji: string | null;
  hanViet: string | null;
  vietnameseMeaning: string;
  explanation: string | null;
  imageUrl?: string | null;
}

interface TableGroup {
  lessonId: number;
  lessonTitle: string;
  lessonJa: string | null;
  lessonDesc: string | null;
  categoryId: number;
  categoryName: string;
  categoryJa: string | null;
  categoryIcon: string;
  categoryColor: string;
  topicId: number;
  topicName: string;
  rows: TableRowItem[];
}

export default function AllTablesScreen() {
  const theme = useSakuraTheme();
  const router = useRouter();
  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [onlyExceptions, setOnlyExceptions] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["learning-topics-all-tables"],
    queryFn: () =>
      apiRequest<{
        totalTables: number;
        totalRows: number;
        tables: TableGroup[];
      }>("/learning-topics/tables"),
  });

  const allTables = data?.tables ?? [];

  const categoryChips = useMemo(() => {
    const map = new Map<number, { id: number; name: string; color: string }>();
    for (const t of allTables) {
      if (!map.has(t.categoryId)) {
        map.set(t.categoryId, {
          id: t.categoryId,
          name: t.categoryName,
          color: t.categoryColor,
        });
      }
    }
    return Array.from(map.values());
  }, [allTables]);

  const filteredTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTables
      .filter((t) => !selectedCatId || t.categoryId === selectedCatId)
      .map((t) => {
        const rows = t.rows.filter((r) => {
          if (onlyExceptions && r.contentType !== "EXCEPTION") return false;
          if (!q) return true;
          return (
            r.japaneseText.toLowerCase().includes(q) ||
            (r.reading ?? "").toLowerCase().includes(q) ||
            (r.romaji ?? "").toLowerCase().includes(q) ||
            r.vietnameseMeaning.toLowerCase().includes(q) ||
            (r.hanViet ?? "").toLowerCase().includes(q) ||
            (r.explanation ?? "").toLowerCase().includes(q)
          );
        });
        return { ...t, rows };
      })
      .filter((t) => t.rows.length > 0);
  }, [allTables, selectedCatId, search, onlyExceptions]);

  const visibleRowCount = useMemo(
    () => filteredTables.reduce((acc, t) => acc + t.rows.length, 0),
    [filteredTables],
  );

  return (
    <SakuraScreen>
      <View style={{ marginBottom: 12 }}>
        <Text style={{ fontSize: 20, fontWeight: "900", color: theme.text }}>
          📊 Học Toàn Bộ Các Bảng Tiếng Nhật
        </Text>
        <Text
          style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}
        >
          {data
            ? `${data.totalTables} bảng chuẩn · ${data.totalRows} mục kiến thức (có phát âm & đánh dấu ngoại lệ)`
            : "Đang tải toàn bộ bảng kiến thức..."}
        </Text>
      </View>

      {/* Search + Exception Filter */}
      <View
        style={[
          styles.searchBox,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <Ionicons name="search" size={16} color={theme.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Tra nhanh bất kỳ mục nào (vd: 4時, はたち, ひとり, 300, thứ năm)..."
          placeholderTextColor={theme.textMuted}
          style={{
            flex: 1,
            fontSize: 13.5,
            color: theme.text,
            paddingVertical: 4,
          }}
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={16} color={theme.textMuted} />
          </Pressable>
        )}
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
          gap: 8,
        }}
      >
        <Pressable
          onPress={() => setOnlyExceptions((v) => !v)}
          style={[
            styles.excBtn,
            {
              backgroundColor: onlyExceptions ? theme.warning : theme.card,
              borderColor: onlyExceptions ? theme.warning : theme.border,
            },
          ]}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "900",
              color: onlyExceptions ? "#FFF" : theme.text,
            }}
          >
            ⚠️ Chỉ hiện Ngoại lệ đọc
          </Text>
        </Pressable>
        <Text
          style={{ fontSize: 12, fontWeight: "800", color: theme.textMuted }}
        >
          Đang hiện: {filteredTables.length} bảng · {visibleRowCount} mục
        </Text>
      </View>

      {/* Category Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginBottom: 12 }}
      >
        <Pressable
          onPress={() => setSelectedCatId(null)}
          style={[
            styles.catPill,
            {
              backgroundColor:
                selectedCatId === null ? theme.primary : theme.card,
              borderColor:
                selectedCatId === null ? theme.primary : theme.border,
            },
          ]}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "900",
              color: selectedCatId === null ? "#FFF" : theme.text,
            }}
          >
            Tất cả ({categoryChips.length})
          </Text>
        </Pressable>
        {categoryChips.map((c) => {
          const active = selectedCatId === c.id;
          return (
            <Pressable
              key={c.id}
              onPress={() => setSelectedCatId(c.id)}
              style={[
                styles.catPill,
                {
                  backgroundColor: active ? c.color : theme.card,
                  borderColor: active ? c.color : theme.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: active ? "#FFF" : theme.text,
                }}
              >
                {c.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && filteredTables.length === 0}
        emptyTitle="Không có mục bảng nào khớp bộ lọc"
        onRetry={() => refetch()}
      >
        <View style={{ gap: 14 }}>
          {filteredTables.map((tbl) => (
            <SakuraCard
              key={tbl.lessonId}
              style={{
                padding: 0,
                overflow: "hidden",
                borderTopWidth: 4,
                borderTopColor: tbl.categoryColor,
              }}
            >
              {/* Table Header */}
              <View
                style={{
                  padding: 13,
                  backgroundColor: theme.bgSoft,
                  borderBottomWidth: 1,
                  borderBottomColor: theme.border,
                }}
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
                        fontSize: 11.5,
                        fontWeight: "900",
                        color: tbl.categoryColor,
                      }}
                    >
                      {tbl.categoryName.toUpperCase()}{" "}
                      {tbl.categoryJa ? `· ${tbl.categoryJa}` : ""}
                    </Text>
                    <Text
                      style={{
                        fontSize: 15.5,
                        fontWeight: "900",
                        color: theme.text,
                        marginTop: 2,
                      }}
                    >
                      {tbl.lessonTitle}
                    </Text>
                  </View>
                  <SakuraButton
                    title="Chi tiết →"
                    variant="outline"
                    onPress={() =>
                      router.push(`/topics/lesson/${tbl.lessonId}`)
                    }
                  />
                </View>
              </View>

              {/* Column Labels */}
              <View
                style={[
                  styles.tableHeaderRow,
                  {
                    borderBottomColor: theme.border,
                    backgroundColor: theme.card,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.colHeader,
                    { flex: 1.1, color: theme.textMuted },
                  ]}
                >
                  TIẾNG NHẬT
                </Text>
                <Text
                  style={[
                    styles.colHeader,
                    { flex: 1.3, color: theme.textMuted },
                  ]}
                >
                  CÁCH ĐỌC
                </Text>
                <Text
                  style={[
                    styles.colHeader,
                    { flex: 1.4, color: theme.textMuted },
                  ]}
                >
                  NGHĨA & LƯU Ý
                </Text>
                <Text
                  style={[
                    styles.colHeader,
                    { width: 38, textAlign: "center", color: theme.textMuted },
                  ]}
                >
                  🔊
                </Text>
              </View>

              {/* Table Rows */}
              {tbl.rows.map((r, idx) => {
                const isExc = r.contentType === "EXCEPTION";
                const rowBg = isExc
                  ? theme.warningSoft
                  : idx % 2 === 1
                    ? theme.bgSoft
                    : theme.card;
                return (
                  <View
                    key={r.id}
                    style={[
                      styles.tableRow,
                      {
                        backgroundColor: rowBg,
                        borderBottomColor: theme.border,
                      },
                    ]}
                  >
                    <View
                      style={{
                        flex: 1.25,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        paddingRight: 6,
                      }}
                    >
                      <TopicItemVisual
                        japaneseText={r.japaneseText}
                        meaningVi={r.vietnameseMeaning}
                        imageUrl={r.imageUrl}
                        size={38}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: 14.5,
                            fontWeight: "900",
                            color: theme.text,
                          }}
                        >
                          {r.japaneseText}
                        </Text>
                        {r.hanViet && r.hanViet !== "—" && (
                          <Text
                            style={{
                              fontSize: 10.5,
                              fontWeight: "700",
                              color: theme.textMuted,
                            }}
                          >
                            {r.hanViet}
                          </Text>
                        )}
                      </View>
                    </View>

                    <View style={{ flex: 1.3, paddingRight: 6 }}>
                      <Text
                        style={{
                          fontSize: 13.5,
                          fontWeight: "900",
                          color: isExc ? theme.warning : theme.primary,
                        }}
                      >
                        {isExc ? "⚠️ " : ""}
                        {r.reading || "—"}
                      </Text>
                      {r.romaji && (
                        <Text style={{ fontSize: 11, color: theme.textMuted }}>
                          {r.romaji}
                        </Text>
                      )}
                    </View>

                    <View style={{ flex: 1.4, paddingRight: 6 }}>
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "800",
                          color: theme.text,
                        }}
                      >
                        {r.vietnameseMeaning}
                      </Text>
                      {r.explanation && (
                        <Text
                          style={{
                            fontSize: 11,
                            color: theme.textSecondary,
                            marginTop: 2,
                            lineHeight: 15,
                          }}
                        >
                          {r.explanation}
                        </Text>
                      )}
                    </View>

                    <View
                      style={{
                        width: 38,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <SpeakButton
                        text={r.reading || r.japaneseText}
                        size="sm"
                      />
                    </View>
                  </View>
                );
              })}
            </SakuraCard>
          ))}
        </View>
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 10,
  },
  excBtn: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  catPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  colHeader: {
    fontSize: 10.5,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
});
