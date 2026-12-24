import type { z } from 'zod';
import { AppError } from '../../shared/errors/AppError.js';
import { commentsRepository } from './comments.repository.js';
import type {
  CommentDto,
  CreateCommentSchema,
  ListCommentsQuerySchema,
  UpdateCommentSchema,
} from './comments.types.js';

function hydrateRow(
  r: Record<string, unknown>,
  currentUserId: number | null,
  currentUserRole: string | null,
  likedSet: Set<number>
): CommentDto {
  const id = Number(r.id);
  const authorId = Number(r.user_id);
  const isOwner = currentUserId !== null && currentUserId === authorId;
  const isAdmin = currentUserRole === 'admin';
  return {
    id,
    targetType: String(r.target_type),
    targetId: Number(r.target_id),
    parentId: r.parent_id ? Number(r.parent_id) : null,
    tag: String(r.tag),
    content: String(r.content),
    likesCount: Number(r.likes_count ?? 0),
    isPinned: Boolean(Number(r.is_pinned)),
    likedByMe: likedSet.has(id),
    canEdit: isOwner || isAdmin,
    canDelete: isOwner || isAdmin,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
    author: {
      id: authorId,
      displayName: String(r.display_name ?? 'Học viên Sakura'),
      role: String(r.role ?? 'user'),
      targetJlpt: String(r.target_jlpt ?? 'N5'),
      chibiCharacter: String(r.chibi_character ?? 'sakura_guide'),
    },
    replies: [],
  };
}

export const commentsService = {
  async listComments(
    parsed: z.infer<typeof ListCommentsQuerySchema>,
    currentUser: { id: number; role: string } | null
  ) {
    const rows = await commentsRepository.findByTarget(parsed.targetType, parsed.targetId, parsed.sort);
    const currentUserId = currentUser?.id ?? null;
    const currentUserRole = currentUser?.role ?? null;
    const likedSet = new Set<number>();

    if (currentUserId && rows.length > 0) {
      const likeRows = await commentsRepository.findUserLikedCommentIds(
        currentUserId,
        rows.map((r) => Number(r.id))
      );
      for (const lr of likeRows) likedSet.add(Number(lr.comment_id));
    }

    const byId = new Map<number, CommentDto>();
    const topLevel: CommentDto[] = [];
    const tagCounts: Record<string, number> = { ALL: 0, discussion: 0, mnemonic: 0, question: 0, example: 0 };

    for (const r of rows) {
      const dto = hydrateRow(r, currentUserId, currentUserRole, likedSet);
      byId.set(dto.id, dto);
    }
    for (const dto of byId.values()) {
      if (dto.parentId && byId.has(dto.parentId)) {
        byId.get(dto.parentId)!.replies.push(dto);
      } else {
        topLevel.push(dto);
        tagCounts.ALL++;
        tagCounts[dto.tag] = (tagCounts[dto.tag] ?? 0) + 1;
      }
    }
    for (const t of topLevel) {
      t.replies.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }

    const filtered = parsed.tag === 'ALL' ? topLevel : topLevel.filter((c) => c.tag === parsed.tag);
    return { total: rows.length, topLevelTotal: topLevel.length, tagCounts, items: filtered };
  },

  async createComment(
    body: z.infer<typeof CreateCommentSchema>,
    user: { id: number; role: string }
  ) {
    let parentId: number | null = body.parentId ?? null;
    if (parentId) {
      const parent = await commentsRepository.findParentById(parentId);
      if (!parent || parent.target_type !== body.targetType || Number(parent.target_id) !== body.targetId) {
        throw AppError.badRequest('INVALID_PARENT', 'Bình luận gốc không hợp lệ.');
      }
      if (parent.parent_id) parentId = Number(parent.parent_id);
    }

    const result = await commentsRepository.insert({
      targetType: body.targetType,
      targetId: body.targetId,
      parentId,
      userId: user.id,
      tag: body.tag,
      content: body.content,
    });
    const row = await commentsRepository.findWithAuthorById(Number(result.insertId));
    return { comment: hydrateRow(row!, user.id, user.role, new Set()) };
  },

  async updateComment(
    id: number,
    body: z.infer<typeof UpdateCommentSchema>,
    user: { id: number; role: string }
  ) {
    const existing = await commentsRepository.findRawById(id);
    if (!existing) throw AppError.notFound('Không tìm thấy bình luận.');

    const isOwner = Number(existing.user_id) === user.id;
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAdmin) {
      throw AppError.forbidden('FORBIDDEN', 'Bạn không có quyền chỉnh sửa bình luận này.');
    }

    const updates: string[] = [];
    const params: unknown[] = [];
    if (body.content !== undefined) {
      updates.push('content = ?');
      params.push(body.content);
    }
    if (body.tag !== undefined) {
      updates.push('tag = ?');
      params.push(body.tag);
    }
    if (isAdmin && body.isPinned !== undefined) {
      updates.push('is_pinned = ?');
      params.push(body.isPinned ? 1 : 0);
    }
    if (isAdmin && body.isHidden !== undefined) {
      updates.push('is_hidden = ?');
      params.push(body.isHidden ? 1 : 0);
    }

    if (updates.length > 0) {
      await commentsRepository.updateFields(id, updates, params);
    }

    const [updated, liked] = await Promise.all([
      commentsRepository.findWithAuthorById(id),
      commentsRepository.findLike(id, user.id),
    ]);
    return { comment: hydrateRow(updated!, user.id, user.role, liked ? new Set([id]) : new Set()) };
  },

  async deleteComment(id: number, user: { id: number; role: string }) {
    const existing = await commentsRepository.findRawById(id);
    if (!existing) throw AppError.notFound('Không tìm thấy bình luận.');
    if (Number(existing.user_id) !== user.id && user.role !== 'admin') {
      throw AppError.forbidden('FORBIDDEN', 'Bạn không có quyền xóa bình luận này.');
    }
    await commentsRepository.deleteById(id);
    return { deleted: true, id };
  },

  async toggleLike(id: number, userId: number) {
    const comment = await commentsRepository.findVisibleById(id);
    if (!comment) throw AppError.notFound('Không tìm thấy bình luận.');

    const existing = await commentsRepository.findLike(id, userId);
    let liked = false;
    if (existing) {
      await commentsRepository.deleteLikeById(Number(existing.id));
    } else {
      await commentsRepository.insertLike(id, userId);
      liked = true;
    }

    const countRow = await commentsRepository.countLikes(id);
    const likesCount = Number(countRow?.cnt ?? 0);
    await commentsRepository.updateLikesCount(id, likesCount);
    return { id, liked, likesCount };
  },
};
