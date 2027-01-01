import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Modal,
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
} from "../../../components/SakuraPrimitives";
import { apiRequest } from "../../../lib/api";
import { sakuraAlert } from "../../../store/useAlertStore";
import { useAppStore } from "../../../store/useAppStore";
import { useSakuraTheme } from "../../../theme/sakuraTheme";
import { TopicCategoryIllustration } from "../components/TopicCategoryIllustration";

interface CategoryItem {
  id: number;
  name: string;
  japanese_name: string | null;
  slug: string;
  description: string | null;
  icon: string;
  image?: string | null;
  color_hex: string;
  topic_count: number;
  lesson_count: number;
  completed_count: number;
}

interface TopicItem {
  id: number;
  category_id: number;
  parent_id: number | null;
  name: string;
  japanese_name: string | null;
  slug: string;
  description: string | null;
  level: string;
  jlpt_level: string | null;
  first_lesson_id?: number | null;
  lesson_count: number;
  completed_count: number;
  category_name?: string;
  subtopics?: TopicItem[];
}

interface TopicDetailResponse {
  topic: TopicItem;
  subtopics: TopicItem[];
  lessons: Array<{
    id: number;
    title: string;
    japanese_title: string | null;
    description: string | null;
    difficulty: string;
    estimated_duration: number;
    progress_status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  }>;
}

const LEVELS = [
  "ALL",
  "BEGINNER",
  "ELEMENTARY",
  "INTERMEDIATE",
  "N5",
  "N4",
  "N3",
] as const;

export default function TopicsHomeScreen() {
  const theme = useSakuraTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const completedTopicLessonIds = useAppStore((s) => s.completedTopicLessonIds);
  const isAdmin = user?.role === "admin";

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null,
  );
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);
  const [level, setLevel] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  // Admin quick-create modal
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newJaName, setNewJaName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [saving, setSaving] = useState(false);

  const catQuery = useQuery({
    queryKey: ["learning-topics-categories"],
    queryFn: () =>
      apiRequest<{ total: number; items: CategoryItem[] }>(
        "/learning-topics/categories",
      ),
  });

  const topicsQuery = useQuery({
    queryKey: ["learning-topics-list", selectedCategoryId, level, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (selectedCategoryId) qs.set("categoryId", String(selectedCategoryId));
      if (level !== "ALL") qs.set("level", level);
      if (search.trim()) qs.set("search", search.trim());
      return apiRequest<{ total: number; items: TopicItem[] }>(
        `/learning-topics/topics?${qs.toString()}`,
      );
    },
    enabled: Boolean(selectedCategoryId || search.trim() || level !== "ALL"),
  });

  const topicDetailQuery = useQuery({
    queryKey: ["learning-topic-detail", selectedTopicId],
    queryFn: () =>
      apiRequest<TopicDetailResponse>(
        `/learning-topics/topics/${selectedTopicId}`,
      ),
    enabled: Boolean(selectedTopicId),
  });

  const categories = catQuery.data?.items ?? [];
  const topics = topicsQuery.data?.items ?? [];

  const handleAdminCreateCategory = async () => {
    if (!newName.trim() || !newSlug.trim()) {
      sakuraAlert.error("Thiếu thông tin", "Vui lòng nhập Tên nhóm và Slug.");
      return;
    }
    setSaving(true);
    try {
      await apiRequest("/learning-topics/admin/categories", {
        method: "POST",
        body: {
          name: newName.trim(),
          japaneseName: newJaName.trim() || null,
          slug: newSlug.trim().toLowerCase().replace(/\s+/g, "-"),
          description: newDesc.trim() || null,
        },
      });
      setShowAdminModal(false);
      setNewName("");
      setNewJaName("");
      setNewSlug("");
      setNewDesc("");
      queryClient.invalidateQueries({
        queryKey: ["learning-topics-categories"],
      });
      sakuraAlert.success(
        "Đã tạo nhóm kiến thức!",
        "Danh mục mới đã được lưu vào database.",
      );
    } catch (e) {
      sakuraAlert.error("Lỗi tạo danh mục", (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SakuraScreen>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 20, fontWeight: "900", color: theme.text }}>
            🌸 Chủ đề Kiến thức Tiếng Nhật
          </Text>
          <Text
            style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}
          >
            17 nhóm kiến thức nền tảng độc lập (Số đếm, Thời gian, Lượng từ, Vị
            trí, Gia đình...)
          </Text>
        </View>
        {isAdmin && (
          <SakuraButton
            title="+ Nhóm"
            onPress={() => setShowAdminModal(true)}
          />
        )}
      </View>

      {/* Quick Banner to All Tables Study Page */}
      <SakuraCard
        onPress={() => router.push("/topics/tables")}
        style={{
          marginBottom: 12,
          padding: 12,
          backgroundColor: theme.secondarySoft,
          borderColor: theme.secondary,
          borderWidth: 1.5,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Ionicons name="grid" size={22} color={theme.secondary} />
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: 14.5,
                fontWeight: "900",
                color: theme.secondary,
              }}
            >
              📊 Học Toàn Bộ 17 Bảng Kiến Thức (176+ mục)
            </Text>
            <Text
              style={{ fontSize: 12, color: theme.textSecondary, marginTop: 1 }}
            >
              Tra cứu nhanh theo bảng, lọc riêng ngoại lệ đọc & nghe phát âm
              trực tiếp
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.secondary} />
        </View>
      </SakuraCard>

      {/* Quick Banner to Review & Fast-Reflex Game */}
      <SakuraCard
        onPress={() => router.push("/topics/review")}
        style={{
          marginBottom: 12,
          padding: 12,
          backgroundColor: theme.primarySoft,
          borderColor: theme.primary,
          borderWidth: 1.5,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Ionicons name="flash" size={22} color={theme.primary} />
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: 14.5,
                fontWeight: "900",
                color: theme.primary,
              }}
            >
              ⚡ Ôn Tập & Game Phản Xạ Nhanh (330 câu)
            </Text>
            <Text
              style={{ fontSize: 12, color: theme.textSecondary, marginTop: 1 }}
            >
              Chọn số câu tùy ý (10 → Tất cả), lọc theo nhóm & thử thách tốc độ
              phản xạ 🔥
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.primary} />
        </View>
      </SakuraCard>

      {/* Search Bar */}
      <View
        style={[
          styles.searchBox,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <Ionicons name="search" size={16} color={theme.textMuted} />
        <TextInput
          value={search}
          onChangeText={(t) => {
            setSearch(t);
            setSelectedTopicId(null);
          }}
          placeholder="Tìm chủ đề (vd: giờ, phút, lượng từ, thời tiết, 家族)..."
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

      {/* Level Filter */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginBottom: 12 }}
      >
        {LEVELS.map((lv) => {
          const active = level === lv;
          return (
            <Pressable
              key={lv}
              onPress={() => setLevel(lv)}
              style={[
                styles.levelPill,
                {
                  backgroundColor: active ? theme.primary : theme.card,
                  borderColor: active ? theme.primary : theme.border,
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
                {lv === "ALL" ? "Tất cả trình độ" : lv}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Breadcrumb back */}
      {(selectedCategoryId || selectedTopicId) && (
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
          <SakuraButton
            title="← Tất cả 17 nhóm"
            variant="outline"
            onPress={() => {
              setSelectedCategoryId(null);
              setSelectedTopicId(null);
            }}
          />
          {selectedTopicId && (
            <SakuraButton
              title="← Danh sách chủ đề"
              variant="outline"
              onPress={() => setSelectedTopicId(null)}
            />
          )}
        </View>
      )}

      {/* VIEW 3: Topic Detail & Lessons */}
      {selectedTopicId ? (
        <SakuraStateView
          loading={topicDetailQuery.isLoading}
          error={
            topicDetailQuery.error
              ? (topicDetailQuery.error as Error).message
              : null
          }
          empty={!topicDetailQuery.isLoading && !topicDetailQuery.data}
          emptyTitle="Không tìm thấy chủ đề"
          onRetry={() => topicDetailQuery.refetch()}
        >
          {topicDetailQuery.data && (
            <View style={{ gap: 10 }}>
              <SakuraCard style={{ padding: 14 }}>
                <Text
                  style={{ fontSize: 18, fontWeight: "900", color: theme.text }}
                >
                  {topicDetailQuery.data.topic.name}
                </Text>
                {topicDetailQuery.data.topic.japanese_name && (
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "800",
                      color: theme.primary,
                      marginTop: 2,
                    }}
                  >
                    {topicDetailQuery.data.topic.japanese_name}
                  </Text>
                )}
                {topicDetailQuery.data.topic.description && (
                  <Text
                    style={{
                      fontSize: 13,
                      color: theme.textSecondary,
                      marginTop: 6,
                      lineHeight: 19,
                    }}
                  >
                    {topicDetailQuery.data.topic.description}
                  </Text>
                )}
              </SakuraCard>

              {topicDetailQuery.data.subtopics.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "900",
                      color: theme.secondary,
                    }}
                  >
                    📂 CHỦ ĐỀ CON ({topicDetailQuery.data.subtopics.length})
                  </Text>
                  {topicDetailQuery.data.subtopics.map((st) => (
                    <SakuraCard
                      key={st.id}
                      onPress={() => setSelectedTopicId(st.id)}
                      style={{ padding: 12 }}
                    >
                      <Text
                        style={{
                          fontSize: 15,
                          fontWeight: "800",
                          color: theme.text,
                        }}
                      >
                        {st.name}{" "}
                        {st.japanese_name ? `(${st.japanese_name})` : ""}
                      </Text>
                      {st.description && (
                        <Text
                          style={{
                            fontSize: 12.5,
                            color: theme.textSecondary,
                            marginTop: 2,
                          }}
                        >
                          {st.description}
                        </Text>
                      )}
                    </SakuraCard>
                  ))}
                </View>
              )}

              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "900",
                  color: theme.primary,
                  marginTop: 4,
                }}
              >
                📘 BÀI HỌC ({topicDetailQuery.data.lessons.length})
              </Text>
              {topicDetailQuery.data.lessons.length === 0 ? (
                <SakuraCard style={{ padding: 16, alignItems: "center" }}>
                  <Text
                    style={{
                      fontSize: 13.5,
                      color: theme.textSecondary,
                      textAlign: "center",
                    }}
                  >
                    Chủ đề này chưa có bài học chi tiết. ADMIN có thể thêm bài
                    học mới ngay trên hệ thống quản trị.
                  </Text>
                </SakuraCard>
              ) : (
                topicDetailQuery.data.lessons.map((ls) => {
                  const done = ls.progress_status === "COMPLETED";
                  return (
                    <SakuraCard
                      key={ls.id}
                      onPress={() => router.push(`/topics/lesson/${ls.id}`)}
                      style={{
                        padding: 14,
                        ...(done
                          ? {
                              backgroundColor: theme.successSoft,
                              borderColor: theme.success,
                              borderWidth: 1.5,
                            }
                          : {}),
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 15.5,
                            fontWeight: "900",
                            color: theme.text,
                            flex: 1,
                          }}
                        >
                          {done ? "✅ " : "📖 "}
                          {ls.title}
                        </Text>
                        <Text
                          style={{ fontSize: 11.5, color: theme.textMuted }}
                        >
                          ⏱ {ls.estimated_duration}p
                        </Text>
                      </View>
                      {ls.japanese_title && (
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: "800",
                            color: theme.primary,
                            marginTop: 3,
                          }}
                        >
                          {ls.japanese_title}
                        </Text>
                      )}
                      {ls.description && (
                        <Text
                          style={{
                            fontSize: 12.5,
                            color: theme.textSecondary,
                            marginTop: 4,
                          }}
                        >
                          {ls.description}
                        </Text>
                      )}
                    </SakuraCard>
                  );
                })
              )}
            </View>
          )}
        </SakuraStateView>
      ) : selectedCategoryId || search.trim() || level !== "ALL" ? (
        /* VIEW 2: Topics List inside Category or Search */
        <SakuraStateView
          loading={topicsQuery.isLoading}
          error={
            topicsQuery.error ? (topicsQuery.error as Error).message : null
          }
          empty={!topicsQuery.isLoading && topics.length === 0}
          emptyTitle="Không tìm thấy chủ đề phù hợp"
          onRetry={() => topicsQuery.refetch()}
        >
          <View style={{ gap: 10 }}>
            {topics.map((t) => {
              const isDone =
                t.completed_count > 0 ||
                Boolean(
                  t.first_lesson_id &&
                  completedTopicLessonIds.includes(t.first_lesson_id),
                );
              return (
                <SakuraCard
                  key={t.id}
                  onPress={() => {
                    if (t.first_lesson_id) {
                      router.push(`/topics/lesson/${t.first_lesson_id}`);
                    } else {
                      setSelectedTopicId(t.id);
                    }
                  }}
                  style={{
                    padding: 13,
                    ...(isDone
                      ? {
                          backgroundColor: theme.successSoft,
                          borderColor: theme.success,
                          borderWidth: 1.5,
                        }
                      : {}),
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 15.5,
                        fontWeight: "900",
                        color: theme.text,
                        flex: 1,
                      }}
                    >
                      {isDone ? "✅ " : ""}
                      {t.name}
                    </Text>
                    {isDone && (
                      <Text
                        style={[
                          styles.badge,
                          { backgroundColor: theme.success, color: "#FFF" },
                        ]}
                      >
                        Hoàn thành
                      </Text>
                    )}
                    {t.jlpt_level && (
                      <Text
                        style={[
                          styles.badge,
                          {
                            backgroundColor: theme.primarySoft,
                            color: theme.primary,
                          },
                        ]}
                      >
                        {t.jlpt_level}
                      </Text>
                    )}
                  </View>
                  {t.japanese_name && (
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "800",
                        color: theme.secondary,
                        marginTop: 2,
                      }}
                    >
                      {t.japanese_name}
                    </Text>
                  )}
                  {t.description && (
                    <Text
                      style={{
                        fontSize: 12.5,
                        color: theme.textSecondary,
                        marginTop: 4,
                        lineHeight: 18,
                      }}
                    >
                      {t.description}
                    </Text>
                  )}
                  <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: theme.primary,
                      }}
                    >
                      📘 {t.lesson_count} bài học
                    </Text>
                    {t.subtopics && t.subtopics.length > 0 && (
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: "700",
                          color: theme.secondary,
                        }}
                      >
                        📂 {t.subtopics.length} chủ đề con
                      </Text>
                    )}
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: theme.success,
                      }}
                    >
                      ✓{" "}
                      {isDone
                        ? Math.max(1, t.completed_count)
                        : t.completed_count}
                      /{t.lesson_count} hoàn thành
                    </Text>
                  </View>
                </SakuraCard>
              );
            })}
          </View>
        </SakuraStateView>
      ) : (
        /* VIEW 1: 17 Categories Grid */
        <SakuraStateView
          loading={catQuery.isLoading}
          error={catQuery.error ? (catQuery.error as Error).message : null}
          empty={!catQuery.isLoading && categories.length === 0}
          emptyTitle="Chưa có nhóm kiến thức nào"
          onRetry={() => catQuery.refetch()}
        >
          <View style={styles.grid}>
            {categories.map((c) => (
              <SakuraCard
                key={c.id}
                onPress={() => setSelectedCategoryId(c.id)}
                style={[
                  styles.catCard,
                  {
                    borderLeftColor: c.color_hex || theme.primary,
                    borderLeftWidth: 4,
                  },
                ]}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <TopicCategoryIllustration
                    slug={c.slug}
                    image={c.image}
                    colorHex={c.color_hex || theme.primary}
                    size={54}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: "900",
                        color: theme.text,
                      }}
                      numberOfLines={1}
                    >
                      {c.name}
                    </Text>
                    {c.japanese_name && (
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "800",
                          color: c.color_hex || theme.primary,
                        }}
                      >
                        {c.japanese_name}
                      </Text>
                    )}
                  </View>
                </View>
                {c.description && (
                  <Text
                    style={{
                      fontSize: 12,
                      color: theme.textSecondary,
                      marginTop: 6,
                      lineHeight: 17,
                    }}
                    numberOfLines={2}
                  >
                    {c.description}
                  </Text>
                )}
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    marginTop: 8,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "800",
                      color: theme.textMuted,
                    }}
                  >
                    📂 {c.topic_count} chủ đề
                  </Text>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "800",
                      color: theme.success,
                    }}
                  >
                    ✓ {c.completed_count}/{c.lesson_count} bài
                  </Text>
                </View>
              </SakuraCard>
            ))}
          </View>
        </SakuraStateView>
      )}

      {/* Admin Create Category Modal */}
      <Modal
        visible={showAdminModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAdminModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Text
              style={{
                fontSize: 16,
                fontWeight: "900",
                color: theme.text,
                marginBottom: 10,
              }}
            >
              ➕ Tạo nhóm kiến thức mới (ADMIN)
            </Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Tên tiếng Việt (vd: Giao thông)"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { color: theme.text, borderColor: theme.border },
              ]}
            />
            <TextInput
              value={newJaName}
              onChangeText={setNewJaName}
              placeholder="Tên tiếng Nhật (vd: 交通)"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { color: theme.text, borderColor: theme.border },
              ]}
            />
            <TextInput
              value={newSlug}
              onChangeText={setNewSlug}
              placeholder="Slug duy nhất (vd: traffic)"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { color: theme.text, borderColor: theme.border },
              ]}
            />
            <TextInput
              value={newDesc}
              onChangeText={setNewDesc}
              placeholder="Mô tả ngắn..."
              placeholderTextColor={theme.textMuted}
              multiline
              style={[
                styles.input,
                { color: theme.text, borderColor: theme.border, minHeight: 60 },
              ]}
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
              <SakuraButton
                title="Hủy"
                variant="outline"
                onPress={() => setShowAdminModal(false)}
                style={{ flex: 1 }}
              />
              <SakuraButton
                title="Lưu nhóm"
                loading={saving}
                onPress={handleAdminCreateCategory}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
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
  levelPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  grid: { gap: 10 },
  catCard: { padding: 13 },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    fontSize: 11,
    fontWeight: "900",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 460,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    marginBottom: 8,
  },
});
