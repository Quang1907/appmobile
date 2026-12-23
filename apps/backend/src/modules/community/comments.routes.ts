import { Router } from 'express';
import { z } from 'zod';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';
import { optionalAuth, requireAuth } from '../../middlewares/auth.middleware.js';

export const commentsRouter = Router();

const TargetTypeEnum = z.enum(['vocabulary', 'kanji', 'grammar', 'lesson', 'radical']);
const CommentTagEnum = z.enum(['discussion', 'mnemonic', 'question', 'example']);

interface CommentDto {
  id: number;
  targetType: string;
  targetId: number;
  parentId: number | null;
  tag: string;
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
  replies: CommentDto[];
}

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

/**
 * GET /api/comments?targetType=vocabulary|kanji|grammar|lesson|radical&targetId=123&tag=ALL&sort=newest|helpful
 * Returns nested comment threads + tag counts.
 */
commentsRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const parsed = z
      .object({
        targetType: TargetTypeEnum,
        targetId: z.coerce.number().int().positive(),
        tag: z.enum(['ALL', 'discussion', 'mnemonic', 'question', 'example']).default('ALL'),
        sort: z.enum(['newest', 'helpful']).default('newest'),
      })
      .parse(req.query);

    const rows = await queryRows(
      `SELECT c.id, c.target_type, c.target_id, c.parent_id, c.user_id, c.tag, c.content,
              c.likes_count, c.is_pinned, c.created_at, c.updated_at,
              u.display_name, u.role, u.target_jlpt, u.chibi_character
       FROM content_comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.target_type = ? AND c.target_id = ? AND c.is_hidden = 0
       ORDER BY c.is_pinned DESC, ${
         parsed.sort === 'helpful' ? 'c.likes_count DESC, c.created_at DESC' : 'c.created_at DESC'
       }`,
      [parsed.targetType, parsed.targetId]
    );

    const currentUserId = req.user?.id ?? null;
    const currentUserRole = req.user?.role ?? null;
    const likedSet = new Set<number>();

    if (currentUserId && rows.length > 0) {
      const ids = rows.map((r) => Number(r.id));
      const likeRows = await queryRows(
        `SELECT comment_id FROM content_comment_likes
         WHERE user_id = ? AND comment_id IN (${ids.map(() => '?').join(',')})`,
        [currentUserId, ...ids]
      );
      for (const lr of likeRows) likedSet.add(Number(lr.comment_id));
    }

    const byId = new Map<number, CommentDto>();
    const topLevel: CommentDto[] = [];
    const tagCounts: Record<string, number> = {
      ALL: 0,
      discussion: 0,
      mnemonic: 0,
      question: 0,
      example: 0,
    };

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

    // Sort replies oldest -> newest so conversation flows naturally
    for (const t of topLevel) {
      t.replies.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }

    const filtered = parsed.tag === 'ALL' ? topLevel : topLevel.filter((c) => c.tag === parsed.tag);

    res.json({
      total: rows.length,
      topLevelTotal: topLevel.length,
      tagCounts,
      items: filtered,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/comments — create a new top-level comment or reply
 */
commentsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        targetType: TargetTypeEnum,
        targetId: z.coerce.number().int().positive(),
        parentId: z.coerce.number().int().positive().nullable().optional(),
        tag: CommentTagEnum.default('discussion'),
        content: z
          .string()
          .trim()
          .min(2, 'Bình luận cần tối thiểu 2 ký tự.')
          .max(1500, 'Bình luận tối đa 1500 ký tự.'),
      })
      .parse(req.body);

    let parentId: number | null = body.parentId ?? null;
    if (parentId) {
      const parent = await queryOne(
        'SELECT id, parent_id, target_type, target_id FROM content_comments WHERE id = ? AND is_hidden = 0',
        [parentId]
      );
      if (!parent || parent.target_type !== body.targetType || Number(parent.target_id) !== body.targetId) {
        res.status(400).json({ error: 'INVALID_PARENT', message: 'Bình luận gốc không hợp lệ.' });
        return;
      }
      // Keep threads cleanly 2 levels deep
      if (parent.parent_id) parentId = Number(parent.parent_id);
    }

    const result = await executeSql(
      `INSERT INTO content_comments (target_type, target_id, parent_id, user_id, tag, content)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [body.targetType, body.targetId, parentId, req.user!.id, body.tag, body.content]
    );

    const row = await queryOne(
      `SELECT c.id, c.target_type, c.target_id, c.parent_id, c.user_id, c.tag, c.content,
              c.likes_count, c.is_pinned, c.created_at, c.updated_at,
              u.display_name, u.role, u.target_jlpt, u.chibi_character
       FROM content_comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      comment: hydrateRow(row!, req.user!.id, req.user!.role, new Set()),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/comments/:id — edit own comment (or admin pin/hide/edit)
 */
commentsRouter.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT id, user_id, content, tag, is_pinned, is_hidden FROM content_comments WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bình luận.' });
      return;
    }

    const isOwner = Number(existing.user_id) === req.user!.id;
    const isAdmin = req.user!.role === 'admin';
    if (!isOwner && !isAdmin) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Bạn không có quyền chỉnh sửa bình luận này.' });
      return;
    }

    const body = z
      .object({
        content: z.string().trim().min(2).max(1500).optional(),
        tag: CommentTagEnum.optional(),
        isPinned: z.boolean().optional(),
        isHidden: z.boolean().optional(),
      })
      .parse(req.body);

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
      await executeSql(`UPDATE content_comments SET ${updates.join(', ')} WHERE id = ?`, [...params, id]);
    }

    const updated = await queryOne(
      `SELECT c.id, c.target_type, c.target_id, c.parent_id, c.user_id, c.tag, c.content,
              c.likes_count, c.is_pinned, c.created_at, c.updated_at,
              u.display_name, u.role, u.target_jlpt, u.chibi_character
       FROM content_comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.id = ?`,
      [id]
    );

    const liked = await queryOne(
      'SELECT id FROM content_comment_likes WHERE comment_id = ? AND user_id = ?',
      [id, req.user!.id]
    );
    res.json({
      comment: hydrateRow(updated!, req.user!.id, req.user!.role, liked ? new Set([id]) : new Set()),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/comments/:id — delete own comment (or admin delete)
 */
commentsRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT id, user_id FROM content_comments WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bình luận.' });
      return;
    }
    if (Number(existing.user_id) !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Bạn không có quyền xóa bình luận này.' });
      return;
    }

    await executeSql('DELETE FROM content_comments WHERE id = ?', [id]);
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/comments/:id/like — toggle helpful/like for the authenticated user
 */
commentsRouter.post('/:id/like', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const comment = await queryOne('SELECT id FROM content_comments WHERE id = ? AND is_hidden = 0', [id]);
    if (!comment) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bình luận.' });
      return;
    }

    const existing = await queryOne(
      'SELECT id FROM content_comment_likes WHERE comment_id = ? AND user_id = ?',
      [id, req.user!.id]
    );

    let liked = false;
    if (existing) {
      await executeSql('DELETE FROM content_comment_likes WHERE id = ?', [existing.id]);
      liked = false;
    } else {
      await executeSql('INSERT IGNORE INTO content_comment_likes (comment_id, user_id) VALUES (?, ?)', [
        id,
        req.user!.id,
      ]);
      liked = true;
    }

    const countRow = await queryOne('SELECT COUNT(*) AS cnt FROM content_comment_likes WHERE comment_id = ?', [id]);
    const likesCount = Number(countRow?.cnt ?? 0);
    await executeSql('UPDATE content_comments SET likes_count = ? WHERE id = ?', [likesCount, id]);

    res.json({ id, liked, likesCount });
  } catch (err) {
    next(err);
  }
});
