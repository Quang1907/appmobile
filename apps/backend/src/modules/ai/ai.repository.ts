import { queryRows } from '../../db/pool.js';

export const aiRepository = {
  findUserGenerationHistory(userId: number, limit = 25) {
    return queryRows(
      `SELECT id, provider, model_name, task_type, jlpt_code, prompt_input, response_json, is_official, created_at
       FROM ai_generations WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
      [userId, limit]
    );
  },
};
