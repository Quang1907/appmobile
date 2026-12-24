import { queryRows } from '../../db/pool.js';

export async function findProgressSummary(userId: number) {
  return Promise.all([
    queryRows(
      `SELECT competency,
              COUNT(*) AS total_items,
              SUM(CASE WHEN learning_state = 'MASTERED' THEN 1 ELSE 0 END) AS mastered_items,
              SUM(CASE WHEN learning_state = 'STABLE' THEN 1 ELSE 0 END) AS stable_items,
              SUM(CASE WHEN learning_state = 'WEAK' THEN 1 ELSE 0 END) AS weak_items,
              SUM(correct_count) AS correct_cnt,
              SUM(wrong_count) AS wrong_cnt,
              ROUND(AVG(stability), 2) AS avg_stability
       FROM user_knowledge_states
       WHERE user_id = ?
       GROUP BY competency
       ORDER BY competency ASC`,
      [userId]
    ),
    queryRows(
      `SELECT module_type,
              COUNT(*) AS total_events,
              SUM(CASE WHEN event_kind != 'view' AND is_correct = 1 THEN 1 ELSE 0 END) AS correct_events,
              SUM(CASE WHEN event_kind != 'view' AND is_correct = 0 THEN 1 ELSE 0 END) AS wrong_events,
              ROUND(SUM(duration_ms) / 60000, 1) AS total_minutes
       FROM learning_events
       WHERE user_id = ?
       GROUP BY module_type
       ORDER BY total_events DESC`,
      [userId]
    ),
    queryRows(
      `SELECT id, module_type, skill_domain, competency, knowledge_id, jlpt_code, activity_type,
              event_kind, is_correct, hints_used, duration_ms, completed_at
       FROM learning_events
       WHERE user_id = ?
       ORDER BY completed_at DESC
       LIMIT 25`,
      [userId]
    ),
  ]);
}

export async function findKnowledgeStates(conds: string[], params: unknown[]) {
  return queryRows(
    `SELECT * FROM user_knowledge_states
     WHERE ${conds.join(' AND ')}
     ORDER BY priority_score DESC, next_review_at ASC
     LIMIT 100`,
    params
  );
}

export async function findUserErrors(conds: string[], params: unknown[]) {
  return queryRows(
    `SELECT ue.*, ec.title_vi AS cluster_title_vi, cat.name_vi AS category_name_vi, cat.color_hex
     FROM user_errors ue
     JOIN error_clusters ec ON ec.id = ue.cluster_id
     JOIN error_categories cat ON cat.code = ue.category_code
     WHERE ${conds.join(' AND ')}
     ORDER BY ue.is_resolved ASC, ue.last_seen_at DESC
     LIMIT 80`,
    params
  );
}

export async function findUserErrorClusters(conds: string[], params: unknown[]) {
  return queryRows(
    `SELECT ec.*, cat.name_vi AS category_name_vi, cat.icon_name, cat.color_hex
     FROM error_clusters ec
     JOIN error_categories cat ON cat.code = ec.category_code
     WHERE ${conds.join(' AND ')}
     ORDER BY (ec.status = 'active') DESC, ec.priority_score DESC, ec.last_occurred_at DESC`,
    params
  );
}
