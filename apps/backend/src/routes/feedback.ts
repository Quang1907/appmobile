import { Router } from 'express';
import { z } from 'zod';
import { executeSql, queryOne, queryRows } from '../db/pool.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';

export const feedbackRouter = Router();

const CategoryEnum = z.enum(['content_error', 'feature_request', 'missing_data', 'bug_report', 'other']);
const TargetTypeEnum = z.enum(['vocabulary', 'kanji', 'grammar', 'lesson', 'radical', 'general']);

function serializeFeedback(r: Record<string, unknown>) {
  return {
    id: Number(r.id),
    userId: r.user_id ? Number(r.user_id) : null,
    contactName: r.contact_name ? String(r.contact_name) : null,
    contactEmail: r.contact_email ? String(r.contact_email) : null,
    category: String(r.category),
    targetType: String(r.target_type),
    targetId: r.target_id ? Number(r.target_id) : null,
    targetLabel: r.target_label ? String(r.target_label) : null,
    rating: r.rating !== null && r.rating !== undefined ? Number(r.rating) : null,
    title: String(r.title),
    content: String(r.content),
    status: String(r.status),
    adminReply: r.admin_reply ? String(r.admin_reply) : null,
    repliedAt: r.replied_at ? (r.replied_at instanceof Date ? r.replied_at.toISOString() : String(r.replied_at)) : null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  };
}

/**
 * POST /api/feedback — submit a feedback / content issue / feature request
 * Works for both authenticated users and guests.
 */
feedbackRouter.post('/', optionalAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        category: CategoryEnum.default('other'),
        targetType: TargetTypeEnum.default('general'),
        targetId: z.coerce.number().int().positive().nullable().optional(),
        targetLabel: z.string().trim().max(200).nullable().optional(),
        rating: z.coerce.number().int().min(1).max(5).nullable().optional(),
        title: z.string().trim().min(3, 'Tiêu đề góp ý cần tối thiểu 3 ký tự.').max(200),
        content: z.string().trim().min(6, 'Nội dung góp ý cần tối thiểu 6 ký tự.').max(3000),
        contactName: z.string().trim().max(120).nullable().optional(),
        contactEmail: z.string().trim().email('Email không hợp lệ.').max(255).or(z.literal('')).nullable().optional(),
      })
      .parse(req.body);

    const userId = req.user?.id ?? null;
    const contactName = body.contactName || req.user?.displayName || null;
    const contactEmail = body.contactEmail || req.user?.email || null;

    const result = await executeSql(
      `INSERT INTO user_feedback (
         user_id, contact_name, contact_email, category, target_type, target_id, target_label,
         rating, title, content, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        userId,
        contactName,
        contactEmail,
        body.category,
        body.targetType,
        body.targetId ?? null,
        body.targetLabel ?? null,
        body.rating ?? null,
        body.title,
        body.content,
      ]
    );

    const created = await queryOne('SELECT * FROM user_feedback WHERE id = ?', [result.insertId]);
    res.status(201).json({
      feedback: serializeFeedback(created!),
      message: 'Cảm ơn bạn đã gửi góp ý! Đội ngũ Sakura Japanese sẽ xem xét và phản hồi sớm nhất.',
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/feedback/mine — list authenticated user's feedback tickets & admin replies
 */
feedbackRouter.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const rows = await queryRows(
      `SELECT * FROM user_feedback
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user!.id]
    );
    res.json({
      total: rows.length,
      items: rows.map(serializeFeedback),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/feedback/summary — lightweight community stats
 */
feedbackRouter.get('/summary', async (_req, res, next) => {
  try {
    const stats = await queryOne(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_count,
              ROUND(AVG(rating), 1) AS avg_rating
       FROM user_feedback`
    );
    res.json({
      total: Number(stats?.total ?? 0),
      resolvedCount: Number(stats?.resolved_count ?? 0),
      avgRating: stats?.avg_rating ? Number(stats.avg_rating) : null,
    });
  } catch (err) {
    next(err);
  }
});
