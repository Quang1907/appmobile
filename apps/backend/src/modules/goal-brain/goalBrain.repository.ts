import { executeSql } from '../../db/pool.js';

export const goalBrainRepository = {
  updateGoalStatus(goalId: number, userId: number, status: 'ACTIVE' | 'PAUSED' | 'CANCELLED') {
    return executeSql('UPDATE user_goals SET status = ? WHERE id = ? AND user_id = ?', [status, goalId, userId]);
  },
};
