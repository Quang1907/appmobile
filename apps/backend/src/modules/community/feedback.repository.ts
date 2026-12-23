import { executeSql, queryOne, queryRows } from '../../db/pool.js';

export const feedbackRepository = {
  insert(params: {
    userId: number | null;
    contactName: string | null;
    contactEmail: string | null;
    category: string;
    targetType: string;
    targetId: number | null;
    targetLabel: string | null;
    rating: number | null;
    title: string;
    content: string;
  }) {
    return executeSql(
      `INSERT INTO user_feedback (
         user_id, contact_name, contact_email, category, target_type, target_id, target_label,
         rating, title, content, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        params.userId,
        params.contactName,
        params.contactEmail,
        params.category,
        params.targetType,
        params.targetId,
        params.targetLabel,
        params.rating,
        params.title,
        params.content,
      ]
    );
  },

  findById(id: number) {
    return queryOne('SELECT * FROM user_feedback WHERE id = ?', [id]);
  },

  findByUserId(userId: number) {
    return queryRows(
      `SELECT * FROM user_feedback
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
      [userId]
    );
  },

  findSummaryStats() {
    return queryOne(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_count,
              ROUND(AVG(rating), 1) AS avg_rating
       FROM user_feedback`
    );
  },
};
