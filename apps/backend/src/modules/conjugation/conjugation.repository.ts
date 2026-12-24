import { executeSql, queryOne, queryRows } from '../../db/pool.js';

export const conjugationRepository = {
  findDrillCandidates(whereSql: string, params: unknown[], limit: number) {
    return queryRows(
      `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.primary_meaning_vi, v.usage_note_vi,
              jl.code AS jlpt_code, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi,
              vg.code AS verb_group_code, vg.group_number AS verb_group_number
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       LEFT JOIN topics tp ON tp.id = v.topic_id
       WHERE ${whereSql}
       ORDER BY RAND()
       LIMIT ?`,
      [...params, limit]
    );
  },

  findVocabForConjugation(vocabularyId: number) {
    return queryOne(
      `SELECT v.id, v.kanji, v.hiragana, v.jlpt_level_id, wt.code AS word_type_code, vg.code AS verb_group_code
       FROM vocabulary v
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       WHERE v.id = ?`,
      [vocabularyId]
    );
  },

  insertQuizResult(params: {
    userId: number;
    vocabularyId: number;
    userAnswer: string;
    expectedAnswer: string;
    isCorrect: boolean;
    responseTimeMs: number;
    feedbackVi: string;
  }) {
    return executeSql(
      `INSERT INTO quiz_results (user_id, skill_domain, related_entity_id, user_answer, expected_answer, is_correct, score, response_time_ms, feedback_vi)
       VALUES (?, 'conjugation', ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.userId,
        params.vocabularyId,
        params.userAnswer,
        params.expectedAnswer,
        params.isCorrect ? 1 : 0,
        params.isCorrect ? 100 : 0,
        params.responseTimeMs,
        params.feedbackVi,
      ]
    );
  },
};
