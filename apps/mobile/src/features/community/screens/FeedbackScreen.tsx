import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChibiMascot } from '../../../components/ChibiMascot';
import { SakuraButton, SakuraCard, SakuraScreen } from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

type FeedbackCategory = 'content_error' | 'missing_data' | 'feature_request' | 'bug_report' | 'other';
type FeedbackTargetType = 'general' | 'vocabulary' | 'kanji' | 'grammar' | 'lesson' | 'radical';

interface FeedbackTicket {
  id: number;
  category: FeedbackCategory;
  targetType: FeedbackTargetType;
  targetId: number | null;
  targetLabel: string | null;
  rating: number | null;
  title: string;
  content: string;
  status: 'pending' | 'in_review' | 'resolved' | 'closed';
  adminReply: string | null;
  repliedAt: string | null;
  createdAt: string;
}

const CATEGORIES: Array<{ key: FeedbackCategory; label: string; emoji: string; desc: string }> = [
  { key: 'content_error', label: 'Báo lỗi nội dung', emoji: '🐛', desc: 'Sai nghĩa, sai Kana/Kanji hoặc chia thể' },
  { key: 'missing_data', label: 'Bổ sung dữ liệu', emoji: '📚', desc: 'Thêm từ vựng, Kanji, ngữ pháp, ví dụ' },
  { key: 'feature_request', label: 'Đề xuất tính năng', emoji: '💡', desc: 'Ý tưởng cải thiện cách học & luyện tập' },
  { key: 'bug_report', label: 'Lỗi kỹ thuật / UI', emoji: '🛠️', desc: 'Lỗi âm thanh, hiển thị hoặc đồng bộ' },
  { key: 'other', label: 'Góp ý khác', emoji: '💬', desc: 'Cảm nhận chung & phản hồi khác' },
];

const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  pending: { label: '🕒 Chờ tiếp nhận', color: '#D97706', bg: '#FEF3C7' },
  in_review: { label: '🔍 Đang xử lý', color: '#2563EB', bg: '#DBEAFE' },
  resolved: { label: '✅ Đã giải quyết', color: '#059669', bg: '#D1FAE5' },
  closed: { label: '📦 Đã đóng', color: '#6B7280', bg: '#F3F4F6' },
};

const TARGET_LABEL_VI: Record<FeedbackTargetType, string> = {
  general: 'Toàn hệ thống',
  vocabulary: 'Từ vựng',
  kanji: 'Kanji',
  grammar: 'Ngữ pháp',
  lesson: 'Bài học',
  radical: 'Bộ thủ',
};

export default function FeedbackScreen() {
  const params = useLocalSearchParams<{
    targetType?: string;
    targetId?: string;
    targetLabel?: string;
    category?: string;
    title?: string;
  }>();
  const router = useRouter();
  const theme = useSakuraTheme();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const accessToken = useAppStore((s) => s.accessToken);

  const [tab, setTab] = useState<'submit' | 'mine'>('submit');

  const initialCat: FeedbackCategory =
    params.category && ['content_error', 'missing_data', 'feature_request', 'bug_report', 'other'].includes(params.category)
      ? (params.category as FeedbackCategory)
      : 'content_error';
  const initialTargetType: FeedbackTargetType =
    params.targetType && ['vocabulary', 'kanji', 'grammar', 'lesson', 'radical'].includes(params.targetType)
      ? (params.targetType as FeedbackTargetType)
      : 'general';

  const [category, setCategory] = useState<FeedbackCategory>(initialCat);
  const [targetType, setTargetType] = useState<FeedbackTargetType>(initialTargetType);
  const [targetId, setTargetId] = useState<number | null>(
    params.targetId && /^\d+$/.test(params.targetId) ? Number(params.targetId) : null
  );
  const [targetLabel, setTargetLabel] = useState<string>(params.targetLabel || '');

  // Optional inline picker to link a specific Vocab / Kanji / Grammar / Lesson
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerScope, setPickerScope] = useState<'vocabulary' | 'kanji' | 'grammar' | 'lessons'>('grammar');
  const [pickerQuery, setPickerQuery] = useState('');
  const [debouncedPickerQ, setDebouncedPickerQ] = useState('');

  const [rating, setRating] = useState<number | null>(5);
  const [title, setTitle] = useState(params.title || '');
  const [content, setContent] = useState('');
  const [contactName, setContactName] = useState(user?.displayName || '');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedPickerQ(pickerQuery.trim()), 250);
    return () => clearTimeout(t);
  }, [pickerQuery]);

  const summaryQuery = useQuery({
    queryKey: ['feedback-summary'],
    queryFn: () =>
      apiRequest<{ total: number; resolvedCount: number; avgRating: number | null }>('/feedback/summary'),
  });

  const mineQuery = useQuery({
    queryKey: ['feedback-mine'],
    enabled: Boolean(accessToken),
    queryFn: () => apiRequest<{ total: number; items: FeedbackTicket[] }>('/feedback/mine'),
  });

  const pickerQueryRes = useQuery({
    queryKey: ['feedback-entity-picker', pickerScope, debouncedPickerQ],
    enabled: pickerOpen && debouncedPickerQ.length > 0,
    queryFn: () =>
      apiRequest<{
        vocabulary: Array<{ id: number; kanji: string | null; hiragana: string; meaningVi: string; jlptCode: string }>;
        kanji: Array<{ id: number; characterJa: string; hanViet: string; meaningVi: string; jlptCode: string }>;
        grammar: Array<{ id: number; titleJa: string; meaningVi: string; jlptCode: string }>;
        lessons: Array<{ id: number; code: string; titleVi: string; jlptCode: string }>;
      }>(`/search?q=${encodeURIComponent(debouncedPickerQ)}&scope=${pickerScope}&limit=10`),
  });

  const handleSubmit = async () => {
    if (title.trim().length < 3) {
      setFormError('Vui lòng nhập tiêu đề góp ý (tối thiểu 3 ký tự).');
      return;
    }
    if (content.trim().length < 6) {
      setFormError('Vui lòng mô tả chi tiết hơn (tối thiểu 6 ký tự).');
      return;
    }
    setFormError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ feedback: FeedbackTicket; message: string }>('/feedback', {
        method: 'POST',
        body: {
          category,
          targetType,
          targetId,
          targetLabel: targetLabel.trim() || null,
          rating,
          title: title.trim(),
          content: content.trim(),
          contactName: contactName.trim() || null,
          contactEmail: contactEmail.trim() || null,
        },
      });
      setSuccessMsg(res.message);
      setTitle('');
      setContent('');
      queryClient.invalidateQueries({ queryKey: ['feedback-mine'] });
      queryClient.invalidateQueries({ queryKey: ['feedback-summary'] });
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SakuraScreen>
      <ChibiMascot
        mood={successMsg ? 'celebrate' : 'guide'}
        size={60}
        message={
          successMsg
            ? successMsg
            : 'Mọi góp ý về từ vựng, Kanji, ngữ pháp hay ý tưởng tính năng đều giúp Sakura Japanese ngày càng hoàn thiện hơn!'
        }
      />

      {/* Community Stats Strip */}
      {summaryQuery.data && (
        <View style={styles.statsStrip}>
          <View style={[styles.statMini, { backgroundColor: theme.primarySoft }]}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: theme.primary }}>{summaryQuery.data.total}</Text>
            <Text style={{ fontSize: 11, color: theme.textSecondary }}>Góp ý đã nhận</Text>
          </View>
          <View style={[styles.statMini, { backgroundColor: theme.successSoft }]}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: theme.success }}>
              {summaryQuery.data.resolvedCount}
            </Text>
            <Text style={{ fontSize: 11, color: theme.textSecondary }}>Đã xử lý</Text>
          </View>
          <View style={[styles.statMini, { backgroundColor: theme.warningSoft }]}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: theme.warning }}>
              {summaryQuery.data.avgRating ? `${summaryQuery.data.avgRating} ★` : '5.0 ★'}
            </Text>
            <Text style={{ fontSize: 11, color: theme.textSecondary }}>Hài lòng</Text>
          </View>
        </View>
      )}

      {/* 2-Tab Switcher */}
      <View style={[styles.tabBar, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Pressable
          onPress={() => setTab('submit')}
          style={[styles.tabBtn, tab === 'submit' && { backgroundColor: theme.primary }]}
        >
          <Text style={{ fontSize: 13, fontWeight: '900', color: tab === 'submit' ? '#FFF' : theme.textSecondary }}>
            ✍️ Gửi góp ý mới
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('mine')}
          style={[styles.tabBtn, tab === 'mine' && { backgroundColor: theme.primary }]}
        >
          <Text style={{ fontSize: 13, fontWeight: '900', color: tab === 'mine' ? '#FFF' : theme.textSecondary }}>
            📬 Góp ý của tôi ({mineQuery.data?.total ?? 0})
          </Text>
        </Pressable>
      </View>

      {tab === 'submit' ? (
        <SakuraCard style={{ marginTop: 12, padding: 14 }}>
          {successMsg && (
            <View style={[styles.banner, { backgroundColor: theme.successSoft, borderColor: theme.success }]}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.success }}>✅ {successMsg}</Text>
              {accessToken && (
                <Pressable onPress={() => setTab('mine')} style={{ marginTop: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>
                    Xem trong "Góp ý của tôi" →
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {/* 1. Category */}
          <Text style={[styles.lbl, { color: theme.text }]}>1. Chọn loại góp ý:</Text>
          <View style={styles.catGrid}>
            {CATEGORIES.map((c) => {
              const active = category === c.key;
              return (
                <Pressable
                  key={c.key}
                  onPress={() => setCategory(c.key)}
                  style={[
                    styles.catCard,
                    {
                      backgroundColor: active ? theme.primarySoft : theme.bgSoft,
                      borderColor: active ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: '900', color: active ? theme.primary : theme.text }}>
                    {c.emoji} {c.label}
                  </Text>
                  <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 2 }} numberOfLines={2}>
                    {c.desc}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 2. Optional Linked Entity */}
          <Text style={[styles.lbl, { color: theme.text, marginTop: 14 }]}>
            2. Gắn mục Từ vựng / Kanji / Ngữ pháp / Bài học liên quan (tùy chọn):
          </Text>
          {targetType !== 'general' && targetLabel ? (
            <View style={[styles.linkedBox, { backgroundColor: theme.secondarySoft, borderColor: theme.secondary + '55' }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: theme.secondary }}>
                  ĐANG GẮN {TARGET_LABEL_VI[targetType].toUpperCase()}
                </Text>
                <Text style={{ fontSize: 14, fontWeight: '900', color: theme.text, marginTop: 1 }}>{targetLabel}</Text>
              </View>
              <Pressable
                onPress={() => {
                  setTargetType('general');
                  setTargetId(null);
                  setTargetLabel('');
                }}
              >
                <Ionicons name="close-circle" size={20} color={theme.textMuted} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => setPickerOpen((v) => !v)}
              style={[styles.linkToggleBtn, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}
            >
              <Ionicons name="link" size={16} color={theme.secondary} />
              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.secondary, flex: 1 }}>
                {pickerOpen ? 'Đóng khung tìm mục liên quan' : 'Tìm & đính kèm Từ vựng, Kanji, Ngữ pháp hoặc Bài học'}
              </Text>
              <Ionicons name={pickerOpen ? 'chevron-up' : 'chevron-down'} size={16} color={theme.secondary} />
            </Pressable>
          )}

          {pickerOpen && (
            <View style={[styles.pickerBox, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                {(
                  [
                    { k: 'grammar', l: '🧩 Ngữ pháp' },
                    { k: 'vocabulary', l: '🔤 Từ vựng' },
                    { k: 'kanji', l: '漢 Kanji' },
                    { k: 'lessons', l: '📚 Bài học' },
                  ] as const
                ).map((s) => {
                  const active = pickerScope === s.k;
                  return (
                    <Pressable
                      key={s.k}
                      onPress={() => setPickerScope(s.k)}
                      style={[
                        styles.miniPill,
                        {
                          backgroundColor: active ? theme.secondary : theme.card,
                          borderColor: active ? theme.secondary : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFF' : theme.textSecondary }}>
                        {s.l}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <TextInput
                value={pickerQuery}
                onChangeText={setPickerQuery}
                placeholder="Nhập từ khóa để tìm mục muốn gắn..."
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />

              {pickerQueryRes.isFetching && (
                <ActivityIndicator size="small" color={theme.primary} style={{ marginTop: 8 }} />
              )}

              {pickerQueryRes.data && (
                <View style={{ marginTop: 6, gap: 5 }}>
                  {pickerScope === 'grammar' &&
                    pickerQueryRes.data.grammar.map((g) => (
                      <Pressable
                        key={g.id}
                        onPress={() => {
                          setTargetType('grammar');
                          setTargetId(g.id);
                          setTargetLabel(`${g.titleJa} (${g.jlptCode}) — ${g.meaningVi}`);
                          setPickerOpen(false);
                        }}
                        style={[styles.pickItem, { backgroundColor: theme.card, borderColor: theme.border }]}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text }}>
                          {g.titleJa} <Text style={{ color: theme.primary }}>({g.jlptCode})</Text>
                        </Text>
                        <Text style={{ fontSize: 11.5, color: theme.textMuted }} numberOfLines={1}>
                          {g.meaningVi}
                        </Text>
                      </Pressable>
                    ))}

                  {pickerScope === 'vocabulary' &&
                    pickerQueryRes.data.vocabulary.map((v) => (
                      <Pressable
                        key={v.id}
                        onPress={() => {
                          setTargetType('vocabulary');
                          setTargetId(v.id);
                          setTargetLabel(`${v.kanji || v.hiragana} (${v.hiragana}) — ${v.meaningVi}`);
                          setPickerOpen(false);
                        }}
                        style={[styles.pickItem, { backgroundColor: theme.card, borderColor: theme.border }]}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text }}>
                          {v.kanji || v.hiragana} ({v.hiragana}) · {v.jlptCode}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: theme.textMuted }} numberOfLines={1}>
                          {v.meaningVi}
                        </Text>
                      </Pressable>
                    ))}

                  {pickerScope === 'kanji' &&
                    pickerQueryRes.data.kanji.map((k) => (
                      <Pressable
                        key={k.id}
                        onPress={() => {
                          setTargetType('kanji');
                          setTargetId(k.id);
                          setTargetLabel(`${k.characterJa} 【${k.hanViet}】 — ${k.meaningVi}`);
                          setPickerOpen(false);
                        }}
                        style={[styles.pickItem, { backgroundColor: theme.card, borderColor: theme.border }]}
                      >
                        <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.text }}>
                          {k.characterJa} 【{k.hanViet}】 · {k.jlptCode}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: theme.textMuted }}>{k.meaningVi}</Text>
                      </Pressable>
                    ))}

                  {pickerScope === 'lessons' &&
                    pickerQueryRes.data.lessons.map((l) => (
                      <Pressable
                        key={l.id}
                        onPress={() => {
                          setTargetType('lesson');
                          setTargetId(l.id);
                          setTargetLabel(`${l.code} — ${l.titleVi}`);
                          setPickerOpen(false);
                        }}
                        style={[styles.pickItem, { backgroundColor: theme.card, borderColor: theme.border }]}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text }}>
                          {l.code}: {l.titleVi}
                        </Text>
                      </Pressable>
                    ))}
                </View>
              )}
            </View>
          )}

          {/* 3. Star Rating */}
          <Text style={[styles.lbl, { color: theme.text, marginTop: 14 }]}>
            3. Mức độ hài lòng với hệ thống (tùy chọn):
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            {[1, 2, 3, 4, 5].map((star) => {
              const active = rating !== null && star <= rating;
              return (
                <Pressable key={star} onPress={() => setRating(star)} style={{ padding: 4 }}>
                  <Ionicons name={active ? 'star' : 'star-outline'} size={28} color={active ? '#F59E0B' : theme.textMuted} />
                </Pressable>
              );
            })}
          </View>

          {/* 4. Title & Detailed Content */}
          <Text style={[styles.lbl, { color: theme.text, marginTop: 12 }]}>4. Tiêu đề góp ý *:</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Vd: Bổ sung thêm ví dụ cho mẫu ～わけにはいかない..."
            placeholderTextColor={theme.textMuted}
            maxLength={200}
            style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
          />

          <Text style={[styles.lbl, { color: theme.text, marginTop: 12 }]}>5. Nội dung chi tiết *:</Text>
          <TextInput
            value={content}
            onChangeText={setContent}
            placeholder="Mô tả rõ vấn đề, vị trí hoặc đề xuất cải thiện của bạn..."
            placeholderTextColor={theme.textMuted}
            multiline
            maxLength={3000}
            style={[
              styles.textarea,
              { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text },
            ]}
          />

          {/* Guest optional contact info */}
          {!user && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.lbl, { color: theme.text }]}>Tên của bạn (tùy chọn):</Text>
                <TextInput
                  value={contactName}
                  onChangeText={setContactName}
                  placeholder="Tên hiển thị"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.lbl, { color: theme.text }]}>Email nhận phản hồi:</Text>
                <TextInput
                  value={contactEmail}
                  onChangeText={setContactEmail}
                  placeholder="email@example.com"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                />
              </View>
            </View>
          )}

          {formError && (
            <Text style={{ fontSize: 12.5, color: theme.danger, fontWeight: '700', marginTop: 10 }}>
              ⚠️ {formError}
            </Text>
          )}

          <SakuraButton
            title="Gửi góp ý tới Sakura Team"
            icon="send"
            loading={submitting}
            onPress={handleSubmit}
            style={{ marginTop: 16 }}
          />
        </SakuraCard>
      ) : (
        <View style={{ marginTop: 12 }}>
          {!accessToken ? (
            <SakuraCard style={{ padding: 18, alignItems: 'center' }}>
              <Text style={{ fontSize: 14.5, fontWeight: '800', color: theme.text }}>
                Đăng nhập để theo dõi lịch sử góp ý của bạn
              </Text>
              <Text style={{ fontSize: 12.5, color: theme.textMuted, textAlign: 'center', marginTop: 4 }}>
                Bạn sẽ thấy trạng thái tiếp nhận và phản hồi trực tiếp từ đội ngũ quản trị Sakura Japanese.
              </Text>
              <SakuraButton
                title="Đăng nhập ngay"
                icon="log-in"
                onPress={() => router.push('/(auth)/login')}
                style={{ marginTop: 12 }}
              />
            </SakuraCard>
          ) : mineQuery.isLoading ? (
            <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 24 }} />
          ) : (mineQuery.data?.items.length ?? 0) === 0 ? (
            <SakuraCard style={{ padding: 18, alignItems: 'center' }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textSecondary }}>
                Bạn chưa gửi góp ý nào 💌
              </Text>
              <SakuraButton
                title="Gửi góp ý đầu tiên"
                onPress={() => setTab('submit')}
                style={{ marginTop: 12 }}
              />
            </SakuraCard>
          ) : (
            mineQuery.data!.items.map((item) => {
              const st = STATUS_META[item.status] ?? STATUS_META.pending;
              const cat = CATEGORIES.find((c) => c.key === item.category) ?? CATEGORIES[4]!;
              return (
                <SakuraCard key={item.id} style={{ marginBottom: 10, padding: 13 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.secondary }}>
                      {cat.emoji} {cat.label}
                    </Text>
                    <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: st.color }}>{st.label}</Text>
                    </View>
                  </View>

                  <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.text, marginTop: 6 }}>
                    {item.title}
                  </Text>

                  {item.targetLabel && (
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.primary, marginTop: 3 }}>
                      🔗 {TARGET_LABEL_VI[item.targetType]}: {item.targetLabel}
                    </Text>
                  )}

                  <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 5, lineHeight: 19 }}>
                    {item.content}
                  </Text>

                  {item.adminReply && (
                    <View style={[styles.replyBox, { backgroundColor: theme.primarySoft, borderColor: theme.primary + '55' }]}>
                      <Text style={{ fontSize: 11.5, fontWeight: '900', color: theme.primary }}>
                        🌸 Phản hồi từ Sakura Admin:
                      </Text>
                      <Text style={{ fontSize: 13, color: theme.text, marginTop: 3, lineHeight: 19 }}>
                        {item.adminReply}
                      </Text>
                    </View>
                  )}

                  <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 8 }}>
                    Mã #{item.id} · Gửi lúc {new Date(item.createdAt).toLocaleString('vi-VN')}
                    {item.rating ? ` · ${'★'.repeat(item.rating)}` : ''}
                  </Text>
                </SakuraCard>
              );
            })
          )}
        </View>
      )}
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  statsStrip: { flexDirection: 'row', gap: 8, marginTop: 12 },
  statMini: { flex: 1, borderRadius: 12, paddingVertical: 9, alignItems: 'center' },
  tabBar: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    marginTop: 12,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  banner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    marginBottom: 12,
  },
  lbl: { fontSize: 13, fontWeight: '800', marginBottom: 6 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catCard: {
    width: '48.3%',
    borderRadius: 11,
    borderWidth: 1.5,
    padding: 10,
  },
  linkedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 11,
    borderWidth: 1,
    padding: 10,
  },
  linkToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pickerBox: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  miniPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  pickItem: {
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  textarea: {
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  replyBox: {
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
});
