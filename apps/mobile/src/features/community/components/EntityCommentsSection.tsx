import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiRequest } from '../../../lib/api';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';
import { SakuraButton, SakuraCard } from '../../../components/SakuraPrimitives';

export type CommentTargetType = 'vocabulary' | 'kanji' | 'grammar' | 'lesson' | 'radical';
type CommentTag = 'discussion' | 'mnemonic' | 'question' | 'example';
type CommentFilterTag = 'ALL' | CommentTag;

interface CommentItem {
  id: number;
  targetType: string;
  targetId: number;
  parentId: number | null;
  tag: CommentTag;
  content: string;
  likesCount: number;
  isPinned: boolean;
  likedByMe: boolean;
  canEdit: boolean;
  canDelete: boolean;
  createdAt: string;
  updatedAt: string;
  author: {
    id: number;
    displayName: string;
    role: string;
    targetJlpt: string;
    chibiCharacter: string;
  };
  replies: CommentItem[];
}

interface CommentsResponse {
  total: number;
  topLevelTotal: number;
  tagCounts: Record<string, number>;
  items: CommentItem[];
}

const TAG_META: Record<CommentTag, { label: string; emoji: string; color: string }> = {
  discussion: { label: 'Thảo luận', emoji: '💬', color: '#6366F1' },
  mnemonic: { label: 'Mẹo nhớ', emoji: '🧠', color: '#E85D88' },
  question: { label: 'Hỏi đáp', emoji: '❓', color: '#F59E0B' },
  example: { label: 'Ví dụ thêm', emoji: '✍️', color: '#10B981' },
};

function formatRelativeVi(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'vừa xong';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)} ngày trước`;
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function EntityCommentsSection({
  targetType,
  targetId,
  targetLabel,
}: {
  targetType: CommentTargetType;
  targetId: number;
  targetLabel?: string;
}) {
  const theme = useSakuraTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const accessToken = useAppStore((s) => s.accessToken);

  const [filterTag, setFilterTag] = useState<CommentFilterTag>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'helpful'>('newest');

  // New top-level comment composer
  const [newTag, setNewTag] = useState<CommentTag>('discussion');
  const [newContent, setNewContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Reply state
  const [replyingToId, setReplyingToId] = useState<number | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [replySubmitting, setReplySubmitting] = useState(false);

  // Edit & Delete confirm state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const queryKey = ['entity-comments', targetType, targetId, filterTag, sortBy];

  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    enabled: Number.isFinite(targetId) && targetId > 0,
    queryFn: () =>
      apiRequest<CommentsResponse>(
        `/comments?targetType=${targetType}&targetId=${targetId}&tag=${filterTag}&sort=${sortBy}`
      ),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['entity-comments', targetType, targetId] });
  };

  const handlePostComment = async () => {
    if (!accessToken) {
      router.push('/(auth)/login');
      return;
    }
    const text = newContent.trim();
    if (text.length < 2) {
      setComposerError('Vui lòng nhập ít nhất 2 ký tự.');
      return;
    }
    setComposerError(null);
    setSubmitting(true);
    try {
      await apiRequest('/comments', {
        method: 'POST',
        body: { targetType, targetId, tag: newTag, content: text },
      });
      setNewContent('');
      if (filterTag !== 'ALL' && filterTag !== newTag) setFilterTag('ALL');
      invalidateAll();
    } catch (e) {
      setComposerError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostReply = async (parentId: number) => {
    if (!accessToken) {
      router.push('/(auth)/login');
      return;
    }
    const text = replyContent.trim();
    if (text.length < 2) return;
    setReplySubmitting(true);
    try {
      await apiRequest('/comments', {
        method: 'POST',
        body: { targetType, targetId, parentId, tag: 'discussion', content: text },
      });
      setReplyContent('');
      setReplyingToId(null);
      invalidateAll();
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleToggleLike = async (commentId: number) => {
    if (!accessToken) {
      router.push('/(auth)/login');
      return;
    }
    setBusyId(commentId);
    try {
      await apiRequest(`/comments/${commentId}/like`, { method: 'POST' });
      invalidateAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async (commentId: number) => {
    const text = editContent.trim();
    if (text.length < 2) return;
    setEditSubmitting(true);
    try {
      await apiRequest(`/comments/${commentId}`, {
        method: 'PATCH',
        body: { content: text },
      });
      setEditingId(null);
      setEditContent('');
      invalidateAll();
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleTogglePin = async (comment: CommentItem) => {
    setBusyId(comment.id);
    try {
      await apiRequest(`/comments/${comment.id}`, {
        method: 'PATCH',
        body: { isPinned: !comment.isPinned },
      });
      invalidateAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (commentId: number) => {
    setBusyId(commentId);
    try {
      await apiRequest(`/comments/${commentId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      invalidateAll();
    } finally {
      setBusyId(null);
    }
  };

  const openFeedbackForEntity = () => {
    const qs = new URLSearchParams({
      targetType,
      targetId: String(targetId),
      category: 'content_error',
    });
    if (targetLabel) qs.set('targetLabel', targetLabel);
    router.push(`/feedback?${qs.toString()}` as never);
  };

  const renderCommentCard = (c: CommentItem, isReply = false) => {
    const meta = TAG_META[c.tag] ?? TAG_META.discussion;
    const isEditing = editingId === c.id;
    const isConfirmDel = confirmDeleteId === c.id;
    const initial = (c.author.displayName || 'S').trim().charAt(0).toUpperCase();

    return (
      <View
        key={c.id}
        style={[
          isReply ? styles.replyCard : styles.commentCard,
          {
            backgroundColor: c.isPinned
              ? theme.primarySoft + '55'
              : isReply
                ? theme.bgSoft
                : theme.card,
            borderColor: c.isPinned ? theme.primary + '66' : theme.border,
          },
        ]}
      >
        <View style={styles.authorRow}>
          <View
            style={[
              styles.avatar,
              {
                backgroundColor: c.author.role === 'admin' ? theme.primary : theme.secondarySoft,
                width: isReply ? 26 : 32,
                height: isReply ? 26 : 32,
                borderRadius: isReply ? 13 : 16,
              },
            ]}
          >
            <Text
              style={{
                fontSize: isReply ? 11.5 : 13,
                fontWeight: '900',
                color: c.author.role === 'admin' ? '#FFF' : theme.secondary,
              }}
            >
              {initial}
            </Text>
          </View>

          <View style={{ flex: 1 }}>
            <View style={styles.authorMetaLine}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.text }} numberOfLines={1}>
                {c.author.displayName}
              </Text>
              {c.author.role === 'admin' && (
                <View style={[styles.microPill, { backgroundColor: theme.primary }]}>
                  <Text style={{ fontSize: 10, fontWeight: '900', color: '#FFF' }}>🌸 Admin</Text>
                </View>
              )}
              {c.isPinned && (
                <View style={[styles.microPill, { backgroundColor: theme.warningSoft }]}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: theme.warning }}>📌 Ghim</Text>
                </View>
              )}
              {!isReply && (
                <View style={[styles.microPill, { backgroundColor: `${meta.color}1F` }]}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: meta.color }}>
                    {meta.emoji} {meta.label}
                  </Text>
                </View>
              )}
            </View>
            <Text style={{ fontSize: 11, color: theme.textMuted }}>
              Mục tiêu {c.author.targetJlpt} · {formatRelativeVi(c.createdAt)}
            </Text>
          </View>
        </View>

        {isEditing ? (
          <View style={{ marginTop: 8, gap: 8 }}>
            <TextInput
              value={editContent}
              onChangeText={setEditContent}
              multiline
              style={[
                styles.editInput,
                { backgroundColor: theme.inputBg, borderColor: theme.primary, color: theme.text },
              ]}
            />
            <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
              <SakuraButton
                title="Hủy"
                variant="outline"
                onPress={() => {
                  setEditingId(null);
                  setEditContent('');
                }}
                style={{ paddingVertical: 6, paddingHorizontal: 12 }}
              />
              <SakuraButton
                title="Lưu"
                loading={editSubmitting}
                disabled={editContent.trim().length < 2}
                onPress={() => handleSaveEdit(c.id)}
                style={{ paddingVertical: 6, paddingHorizontal: 14 }}
              />
            </View>
          </View>
        ) : (
          <Text style={[styles.commentBody, { color: theme.text }]}>{c.content}</Text>
        )}

        {/* Action Row */}
        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => handleToggleLike(c.id)}
            disabled={busyId === c.id}
            style={[
              styles.actionChip,
              {
                backgroundColor: c.likedByMe ? theme.primarySoft : theme.bgSoft,
                borderColor: c.likedByMe ? theme.primary : theme.border,
              },
            ]}
          >
            <Ionicons
              name={c.likedByMe ? 'thumbs-up' : 'thumbs-up-outline'}
              size={13}
              color={c.likedByMe ? theme.primary : theme.textSecondary}
            />
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '800',
                color: c.likedByMe ? theme.primary : theme.textSecondary,
              }}
            >
              Hữu ích{c.likesCount > 0 ? ` (${c.likesCount})` : ''}
            </Text>
          </Pressable>

          {!isReply && (
            <Pressable
              onPress={() => {
                if (!accessToken) {
                  router.push('/(auth)/login');
                  return;
                }
                setReplyingToId(replyingToId === c.id ? null : c.id);
                setReplyContent('');
              }}
              style={[styles.actionChip, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}
            >
              <Ionicons name="chatbubble-outline" size={12.5} color={theme.textSecondary} />
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textSecondary }}>
                Trả lời{c.replies.length > 0 ? ` (${c.replies.length})` : ''}
              </Text>
            </Pressable>
          )}

          {c.canEdit && !isEditing && (
            <Pressable
              onPress={() => {
                setEditingId(c.id);
                setEditContent(c.content);
                setConfirmDeleteId(null);
              }}
              style={styles.textAction}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.secondary }}>Sửa</Text>
            </Pressable>
          )}

          {user?.role === 'admin' && !isReply && (
            <Pressable onPress={() => handleTogglePin(c)} style={styles.textAction}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.warning }}>
                {c.isPinned ? 'Bỏ ghim' : 'Ghim'}
              </Text>
            </Pressable>
          )}

          {c.canDelete && !isConfirmDel && (
            <Pressable onPress={() => setConfirmDeleteId(c.id)} style={styles.textAction}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.danger }}>Xóa</Text>
            </Pressable>
          )}

          {isConfirmDel && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Pressable
                onPress={() => handleDelete(c.id)}
                disabled={busyId === c.id}
                style={[styles.microPill, { backgroundColor: theme.danger }]}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFF' }}>Xác nhận xóa</Text>
              </Pressable>
              <Pressable onPress={() => setConfirmDeleteId(null)}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textMuted }}>Hủy</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Inline Reply Composer */}
        {!isReply && replyingToId === c.id && (
          <View style={[styles.replyComposer, { borderTopColor: theme.border }]}>
            <TextInput
              value={replyContent}
              onChangeText={setReplyContent}
              placeholder={`Trả lời ${c.author.displayName}...`}
              placeholderTextColor={theme.textMuted}
              multiline
              style={[
                styles.replyInput,
                { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text },
              ]}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <SakuraButton
                title="Hủy"
                variant="outline"
                onPress={() => setReplyingToId(null)}
                style={{ paddingVertical: 5, paddingHorizontal: 10 }}
              />
              <SakuraButton
                title="Gửi trả lời"
                icon="send"
                loading={replySubmitting}
                disabled={replyContent.trim().length < 2}
                onPress={() => handlePostReply(c.id)}
                style={{ paddingVertical: 5, paddingHorizontal: 12 }}
              />
            </View>
          </View>
        )}

        {/* Nested Replies */}
        {!isReply && c.replies.length > 0 && (
          <View style={[styles.repliesWrap, { borderLeftColor: theme.primary + '55' }]}>
            {c.replies.map((rep) => renderCommentCard(rep, true))}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={{ marginTop: 18 }}>
      {/* Header + Quick Feedback Button */}
      <View style={styles.sectionTop}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '900', color: theme.text }}>
            💬 Bình luận & Thảo luận ({data?.total ?? 0})
          </Text>
          <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 1 }}>
            Chia sẻ mẹo ghi nhớ, ví dụ tự đặt hoặc đặt câu hỏi cho cộng đồng
          </Text>
        </View>
        <Pressable
          onPress={openFeedbackForEntity}
          style={[styles.reportBtn, { backgroundColor: theme.warningSoft, borderColor: theme.warning + '55' }]}
        >
          <Ionicons name="flag-outline" size={13} color={theme.warning} />
          <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.warning }}>Góp ý / Báo lỗi</Text>
        </Pressable>
      </View>

      {/* Composer Card */}
      <SakuraCard style={{ marginTop: 10, padding: 13 }}>
        {accessToken ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
              {(Object.keys(TAG_META) as CommentTag[]).map((tk) => {
                const m = TAG_META[tk];
                const active = newTag === tk;
                return (
                  <Pressable
                    key={tk}
                    onPress={() => setNewTag(tk)}
                    style={[
                      styles.tagPill,
                      {
                        backgroundColor: active ? m.color : theme.bgSoft,
                        borderColor: active ? m.color : theme.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFF' : theme.textSecondary }}>
                      {m.emoji} {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <TextInput
              value={newContent}
              onChangeText={(t) => {
                setNewContent(t);
                if (composerError) setComposerError(null);
              }}
              placeholder={
                newTag === 'mnemonic'
                  ? 'Chia sẻ mẹo ghi nhớ dễ thuộc cho mọi người...'
                  : newTag === 'question'
                    ? 'Đặt câu hỏi về cách dùng, sắc thái hoặc chia thể...'
                    : newTag === 'example'
                      ? 'Chia sẻ thêm câu ví dụ tiếng Nhật + nghĩa Việt của bạn...'
                      : 'Viết bình luận tương tác của bạn...'
              }
              placeholderTextColor={theme.textMuted}
              multiline
              maxLength={1500}
              style={[
                styles.composerInput,
                { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text },
              ]}
            />

            {composerError && (
              <Text style={{ fontSize: 12, color: theme.danger, fontWeight: '700', marginTop: 6 }}>
                ⚠️ {composerError}
              </Text>
            )}

            <View style={styles.composerFooter}>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>{newContent.length}/1500</Text>
              <SakuraButton
                title="Đăng bình luận"
                icon="send"
                loading={submitting}
                disabled={newContent.trim().length < 2}
                onPress={handlePostComment}
                style={{ paddingVertical: 8, paddingHorizontal: 14 }}
              />
            </View>
          </>
        ) : (
          <View style={styles.guestRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.text }}>
                Tham gia thảo luận cùng cộng đồng Sakura 🌸
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                Đăng nhập để viết bình luận, chia sẻ mẹo nhớ và bấm hữu ích.
              </Text>
            </View>
            <SakuraButton
              title="Đăng nhập"
              icon="log-in"
              onPress={() => router.push('/(auth)/login')}
              style={{ paddingVertical: 8, paddingHorizontal: 13 }}
            />
          </View>
        )}
      </SakuraCard>

      {/* Filter & Sort Controls */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
          {(
            [
              { k: 'ALL', l: `Tất cả (${data?.tagCounts?.ALL ?? 0})` },
              { k: 'mnemonic', l: `🧠 Mẹo nhớ (${data?.tagCounts?.mnemonic ?? 0})` },
              { k: 'question', l: `❓ Hỏi đáp (${data?.tagCounts?.question ?? 0})` },
              { k: 'example', l: `✍️ Ví dụ (${data?.tagCounts?.example ?? 0})` },
              { k: 'discussion', l: `💬 Thảo luận (${data?.tagCounts?.discussion ?? 0})` },
            ] as Array<{ k: CommentFilterTag; l: string }>
          ).map((f) => {
            const active = filterTag === f.k;
            return (
              <Pressable
                key={f.k}
                onPress={() => setFilterTag(f.k)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? theme.secondary : theme.card,
                    borderColor: active ? theme.secondary : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFF' : theme.textSecondary }}>
                  {f.l}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Pressable
          onPress={() => setSortBy((s) => (s === 'newest' ? 'helpful' : 'newest'))}
          style={[styles.sortBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <Ionicons name="swap-vertical" size={13} color={theme.primary} />
          <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.primary }}>
            {sortBy === 'newest' ? 'Mới nhất' : 'Hữu ích nhất'}
          </Text>
        </Pressable>
      </View>

      {/* Comment Thread List */}
      {isLoading ? (
        <View style={{ paddingVertical: 20, alignItems: 'center' }}>
          <ActivityIndicator color={theme.primary} />
        </View>
      ) : error ? (
        <SakuraCard style={{ marginTop: 8, padding: 12 }}>
          <Text style={{ fontSize: 12.5, color: theme.danger }}>
            Không tải được bình luận: {(error as Error).message}
          </Text>
          <SakuraButton title="Thử lại" variant="outline" onPress={() => refetch()} style={{ marginTop: 8 }} />
        </SakuraCard>
      ) : (data?.items?.length ?? 0) === 0 ? (
        <SakuraCard style={{ marginTop: 8, padding: 16, alignItems: 'center' }}>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.textSecondary }}>
            Chưa có bình luận nào {filterTag !== 'ALL' ? 'trong mục này' : 'cho nội dung này'} 🌱
          </Text>
          <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 3, textAlign: 'center' }}>
            Hãy là người đầu tiên chia sẻ mẹo ghi nhớ, ví dụ hay hoặc đặt câu hỏi nhé!
          </Text>
        </SakuraCard>
      ) : (
        <View style={{ marginTop: 8, gap: 9 }}>
          {(data?.items ?? []).map((c) => renderCommentCard(c, false))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  reportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  composerInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  composerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  guestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  commentCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  replyCard: {
    borderRadius: 11,
    borderWidth: 1,
    padding: 10,
    marginTop: 6,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  microPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  commentBody: {
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 8,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  textAction: {
    paddingHorizontal: 4,
    paddingVertical: 3,
  },
  editInput: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
    minHeight: 60,
    textAlignVertical: 'top',
  },
  replyComposer: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  replyInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    minHeight: 52,
    textAlignVertical: 'top',
  },
  repliesWrap: {
    marginTop: 8,
    paddingLeft: 10,
    borderLeftWidth: 2,
  },
});
