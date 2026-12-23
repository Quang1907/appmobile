import { feedbackRepository } from './feedback.repository.js';
import type { CreateFeedbackInput, FeedbackDto } from './feedback.types.js';

function serializeFeedback(r: Record<string, unknown>): FeedbackDto {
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

export const feedbackService = {
  async createFeedback(
    input: CreateFeedbackInput,
    user?: { id: number; displayName: string; email: string }
  ) {
    const result = await feedbackRepository.insert({
      userId: user?.id ?? null,
      contactName: input.contactName || user?.displayName || null,
      contactEmail: input.contactEmail || user?.email || null,
      category: input.category,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      targetLabel: input.targetLabel ?? null,
      rating: input.rating ?? null,
      title: input.title,
      content: input.content,
    });
    const created = await feedbackRepository.findById(Number(result.insertId));
    return {
      feedback: serializeFeedback(created!),
      message: 'Cảm ơn bạn đã gửi góp ý! Đội ngũ Sakura Japanese sẽ xem xét và phản hồi sớm nhất.',
    };
  },

  async listMyFeedback(userId: number) {
    const rows = await feedbackRepository.findByUserId(userId);
    return {
      total: rows.length,
      items: rows.map(serializeFeedback),
    };
  },

  async getSummary() {
    const stats = await feedbackRepository.findSummaryStats();
    return {
      total: Number(stats?.total ?? 0),
      resolvedCount: Number(stats?.resolved_count ?? 0),
      avgRating: stats?.avg_rating ? Number(stats.avg_rating) : null,
    };
  },
};
