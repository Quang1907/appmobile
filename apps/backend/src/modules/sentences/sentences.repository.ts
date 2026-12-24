import { queryOne, queryRows } from '../../db/pool.js';

export async function countApprovedSentences(whereSql: string, params: unknown[]) {
  const row = await queryOne(
    `SELECT COUNT(*) AS cnt
     FROM sentences s
     JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
     JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
     WHERE ${whereSql}`,
    params
  );
  return Number(row?.cnt ?? 0);
}

export async function findApprovedSentences(
  whereSql: string,
  orderSql: string,
  params: unknown[],
  limit: number,
  offset: number
) {
  return queryRows(
    `SELECT s.*, jl.code AS jlpt_code,
            ls.lesson_number, ls.title_vi AS lesson_title_vi,
            g.title_ja AS grammar_title_ja, g.meaning_vi AS grammar_meaning_vi, g.summary_vi AS grammar_summary_vi
     FROM sentences s
     JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
     JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
     LEFT JOIN lessons ls ON ls.id = s.lesson_id
     LEFT JOIN grammar g ON g.id = s.grammar_id
     WHERE ${whereSql}
     ${orderSql}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
}

export async function findTokensBySentenceIds(sentenceIds: number[]) {
  if (sentenceIds.length === 0) return [];
  const placeholders = sentenceIds.map(() => '?').join(',');
  return queryRows(
    `SELECT sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target
     FROM sentence_words
     WHERE sentence_id IN (${placeholders})
     ORDER BY sentence_id ASC, token_order ASC`,
    sentenceIds
  );
}

export async function findWritingPromptsBundle(params: {
  whereSql: string;
  whereParams: unknown[];
  normalizedJlpt: string | null;
  limit: number;
  offset: number;
}) {
  return Promise.all([
    queryOne(
      `SELECT COUNT(*) AS cnt
       FROM writing_prompts wp
       JOIN jlpt_levels jl ON jl.id = wp.jlpt_level_id
       LEFT JOIN grammar g ON g.id = wp.grammar_id
       WHERE ${params.whereSql}`,
      params.whereParams
    ),
    queryRows(
      `SELECT jl.code AS jlpt_code, COUNT(*) AS cnt
       FROM writing_prompts wp
       JOIN jlpt_levels jl ON jl.id = wp.jlpt_level_id
       WHERE wp.is_official = 1
       GROUP BY jl.code, jl.sort_order
       ORDER BY jl.sort_order ASC`
    ),
    queryRows(
      `SELECT wp.category, COUNT(*) AS cnt
       FROM writing_prompts wp
       JOIN jlpt_levels jl ON jl.id = wp.jlpt_level_id
       WHERE wp.is_official = 1 ${params.normalizedJlpt ? 'AND jl.code = ?' : ''}
       GROUP BY wp.category
       ORDER BY cnt DESC`,
      params.normalizedJlpt ? [params.normalizedJlpt] : []
    ),
    queryRows(
      `SELECT g.id, g.slug, g.title_ja, g.meaning_vi, jl.code AS jlpt_code,
              g.lesson_id, l.lesson_number, l.code AS lesson_code,
              (SELECT gp.formula_ja FROM grammar_patterns gp WHERE gp.grammar_id = g.id ORDER BY gp.pattern_order ASC LIMIT 1) AS formula_ja,
              COUNT(wp.id) AS prompt_count
       FROM grammar g
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       LEFT JOIN lessons l ON l.id = g.lesson_id
       LEFT JOIN writing_prompts wp ON wp.grammar_id = g.id AND wp.is_official = 1
       WHERE g.is_official = 1 ${params.normalizedJlpt ? 'AND jl.code = ?' : ''}
       GROUP BY g.id, g.slug, g.title_ja, g.meaning_vi, jl.code, jl.sort_order, g.lesson_id, l.lesson_number, l.code, g.sort_order
       HAVING prompt_count > 0
       ORDER BY jl.sort_order ASC, COALESCE(l.lesson_number, 999) ASC, g.sort_order ASC, g.id ASC`,
      params.normalizedJlpt ? [params.normalizedJlpt] : []
    ),
    queryRows(
      `SELECT wp.*, jl.code AS jlpt_code,
              l.lesson_number, l.code AS lesson_code,
              g.slug AS grammar_slug, g.title_ja AS grammar_title_ja, g.meaning_vi AS grammar_meaning_vi
       FROM writing_prompts wp
       JOIN jlpt_levels jl ON jl.id = wp.jlpt_level_id
       LEFT JOIN lessons l ON l.id = wp.lesson_id
       LEFT JOIN grammar g ON g.id = wp.grammar_id
       WHERE ${params.whereSql}
       ORDER BY jl.sort_order ASC, COALESCE(l.lesson_number, 999) ASC, wp.grammar_id ASC, wp.difficulty ASC, wp.id ASC
       LIMIT ? OFFSET ?`,
      [...params.whereParams, params.limit, params.offset]
    ),
  ]);
}

export async function findSentenceById(sentenceId: number) {
  return queryOne('SELECT id, jlpt_level_id, text_ja, meaning_vi FROM sentences WHERE id = ?', [
    sentenceId,
  ]);
}

export async function findSentenceSurfaceTokens(sentenceId: number) {
  return queryRows(
    'SELECT surface_ja FROM sentence_words WHERE sentence_id = ? ORDER BY token_order ASC',
    [sentenceId]
  );
}

export async function findReadingPassages(conds: string[], params: unknown[]) {
  return queryRows(
    `SELECT rp.id, rp.slug, jl.code AS jlpt_code, rp.lesson_id,
            ls.code AS lesson_code, ls.lesson_number, ls.title_vi AS lesson_title_vi,
            rp.title_ja, rp.title_vi, rp.text_ja, rp.reading_kana, rp.translation_vi
     FROM reading_passages rp
     JOIN jlpt_levels jl ON jl.id = rp.jlpt_level_id
     LEFT JOIN lessons ls ON ls.id = rp.lesson_id
     WHERE ${conds.join(' AND ')}
     ORDER BY jl.sort_order ASC, COALESCE(ls.lesson_number, 999) ASC, rp.sort_order ASC, rp.id ASC`,
    params
  );
}

export async function findReadingPassageQuestions(passageIds: number[]) {
  if (passageIds.length === 0) return [];
  const placeholders = passageIds.map(() => '?').join(',');
  return queryRows(
    `SELECT id, passage_id, question_order, question_ja, question_kana, question_vi,
            options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
     FROM reading_passage_questions
     WHERE passage_id IN (${placeholders})
     ORDER BY passage_id ASC, question_order ASC, id ASC`,
    passageIds
  );
}
