import { queryOne, queryRows } from '../../db/pool.js';

export const progressRepository = {
  async findSummaryData(userId: number) {
    const [user, skillRows, weakVocab, weakKanji, weakGrammar, dueReviewRow, recentHistory, chibiRows] =
      await Promise.all([
        queryOne(
          'SELECT xp, streak_days, target_jlpt, plan, chibi_character, chibi_outfit, chibi_accessory FROM users WHERE id = ?',
          [userId]
        ),
        queryRows(
          `SELECT skill_domain, SUM(total_studied) AS studied, SUM(total_mastered) AS mastered,
                  SUM(correct_count) AS correct_cnt, SUM(wrong_count) AS wrong_cnt, SUM(study_minutes) AS minutes
           FROM learning_progress WHERE user_id = ? GROUP BY skill_domain`,
          [userId]
        ),
        queryRows(
          `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, vp.wrong_count, vp.correct_count, vp.status
           FROM vocabulary_progress vp JOIN vocabulary v ON v.id = vp.vocabulary_id
           WHERE vp.user_id = ? AND (vp.wrong_count > 0 OR vp.status != 'mastered')
           ORDER BY vp.wrong_count DESC, vp.updated_at DESC LIMIT 10`,
          [userId]
        ),
        queryRows(
          `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, kp.wrong_count, kp.best_writing_score, kp.status
           FROM kanji_progress kp JOIN kanji k ON k.id = kp.kanji_id
           WHERE kp.user_id = ? AND (kp.wrong_count > 0 OR kp.status != 'mastered')
           ORDER BY kp.wrong_count DESC LIMIT 10`,
          [userId]
        ),
        queryRows(
          `SELECT g.id, g.title_ja, g.meaning_vi, gp.wrong_count, gp.sentences_built, gp.status
           FROM grammar_progress gp JOIN grammar g ON g.id = gp.grammar_id
           WHERE gp.user_id = ? AND (gp.wrong_count > 0 OR gp.status != 'mastered')
           ORDER BY gp.wrong_count DESC LIMIT 10`,
          [userId]
        ),
        queryOne('SELECT COUNT(*) AS due_count FROM review_queue WHERE user_id = ? AND next_review_at <= NOW()', [
          userId,
        ]),
        queryRows(
          'SELECT id, activity_type, skill_domain, xp_earned, is_success, created_at FROM learning_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 15',
          [userId]
        ),
        queryRows(
          'SELECT item_code, category, name_vi, role_vi, description_vi, unlock_xp, badge_color FROM chibi_items WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
        ).catch(() => []),
      ]);

    return { user, skillRows, weakVocab, weakKanji, weakGrammar, dueReviewRow, recentHistory, chibiRows };
  },
};
