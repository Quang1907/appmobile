import { queryRows } from '../../db/pool.js';

export async function findReviewQueueRows(userId: number, domain: string | null) {
  const params: unknown[] = [userId];
  const domainClause = domain ? 'AND rq.skill_domain = ?' : '';
  if (domain) params.push(domain);

  return queryRows(
    `SELECT rq.*
     FROM review_queue rq
     WHERE rq.user_id = ? ${domainClause}
     ORDER BY (rq.next_review_at <= NOW()) DESC, rq.priority_score DESC, rq.wrong_count DESC, rq.next_review_at ASC
     LIMIT 30`,
    params
  );
}

export async function findVocabularyPromptsByIds(ids: number[]) {
  if (ids.length === 0) return [];
  const ph = ids.map(() => '?').join(',');
  return queryRows(
    `SELECT id, kanji, hiragana, romaji, primary_meaning_vi FROM vocabulary WHERE id IN (${ph})`,
    ids
  );
}

export async function findKanjiPromptsByIds(ids: number[]) {
  if (ids.length === 0) return [];
  const ph = ids.map(() => '?').join(',');
  return queryRows(
    `SELECT id, character_ja, han_viet, meaning_vi FROM kanji WHERE id IN (${ph})`,
    ids
  );
}

export async function findGrammarPromptsByIds(ids: number[]) {
  if (ids.length === 0) return [];
  const ph = ids.map(() => '?').join(',');
  return queryRows(
    `SELECT id, title_ja, title_romaji, meaning_vi FROM grammar WHERE id IN (${ph})`,
    ids
  );
}

export async function findStarterVocabularyCards(userId: number) {
  return queryRows(
    `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.primary_meaning_vi, jl.code AS jlpt_code
     FROM vocabulary v JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
     WHERE v.id NOT IN (SELECT item_id FROM review_queue WHERE user_id = ? AND skill_domain = 'vocabulary')
     ORDER BY jl.sort_order ASC, v.id ASC LIMIT 8`,
    [userId]
  );
}

export async function findRandomKanjiFlashcards(
  jlpt: string | null,
  lessonId: number | null,
  limitNum: number
) {
  const conds: string[] = ['k.is_official = 1'];
  const params: unknown[] = [];
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (lessonId) {
    conds.push(
      'EXISTS (SELECT 1 FROM kanji_vocabulary kv JOIN vocabulary v ON v.id = kv.vocabulary_id WHERE kv.kanji_id = k.id AND v.lesson_id = ?)'
    );
    params.push(lessonId);
  }
  return queryRows(
    `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.mnemonic_vi, k.stroke_count, jl.code AS jlpt_code
     FROM kanji k JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
     WHERE ${conds.join(' AND ')}
     ORDER BY RAND() LIMIT ?`,
    [...params, limitNum]
  );
}

export async function findRandomVocabularyFlashcards(
  conds: string[],
  params: unknown[],
  limitNum: number
) {
  return queryRows(
    `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.han_viet, v.primary_meaning_vi, v.primary_meaning_en, v.usage_note_vi,
            jl.code AS jlpt_code, wt.name_vi AS word_type_name_vi, wt.color_hex AS pos_color,
            tp.name_vi AS topic_name_vi, vg.name_vi AS verb_group_name_vi
     FROM vocabulary v
     JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
     JOIN word_types wt ON wt.id = v.word_type_id
     LEFT JOIN topics tp ON tp.id = v.topic_id
     LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
     WHERE ${conds.join(' AND ')}
     ORDER BY RAND() LIMIT ?`,
    [...params, limitNum]
  );
}

export async function findConjugationMinigameRows(
  jlpt: string | null,
  lessonId: number | null,
  limitNum: number
) {
  const conds: string[] = ["v.is_official = 1", "vc.form_code IN ('ta', 'te', 'nai', 'potential')"];
  const params: unknown[] = [];
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (lessonId) {
    conds.push('v.lesson_id = ?');
    params.push(lessonId);
  }
  return queryRows(
    `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, jl.code AS jlpt_code,
            vc.form_code, vc.form_name_vi, vc.conjugated_kanji, vc.conjugated_kana
     FROM vocabulary v
     JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
     JOIN verb_conjugations vc ON vc.vocabulary_id = v.id
     WHERE ${conds.join(' AND ')}
     ORDER BY RAND() LIMIT ?`,
    [...params, limitNum]
  );
}

export async function findVocabMatchMinigameRows(
  jlpt: string | null,
  lessonId: number | null,
  limitNum: number
) {
  const conds: string[] = ['v.is_official = 1'];
  const params: unknown[] = [];
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (lessonId) {
    conds.push('v.lesson_id = ?');
    params.push(lessonId);
  }
  return queryRows(
    `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, v.usage_note_vi, jl.code AS jlpt_code
     FROM vocabulary v JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
     WHERE ${conds.join(' AND ')}
     ORDER BY RAND() LIMIT ?`,
    [...params, limitNum]
  );
}

export async function findKanjiMinigameRows(
  jlpt: string | null,
  lessonId: number | null,
  limitNum: number
) {
  const conds: string[] = ['k.is_official = 1'];
  const params: unknown[] = [];
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (lessonId) {
    conds.push(
      'EXISTS (SELECT 1 FROM kanji_vocabulary kv JOIN vocabulary v ON v.id = kv.vocabulary_id WHERE kv.kanji_id = k.id AND v.lesson_id = ?)'
    );
    params.push(lessonId);
  }
  return queryRows(
    `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count, k.mnemonic_vi, jl.code AS jlpt_code
     FROM kanji k JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
     WHERE ${conds.join(' AND ')}
     ORDER BY RAND() LIMIT ?`,
    [...params, limitNum]
  );
}

export async function findGrammarMinigameRows(
  jlpt: string | null,
  lessonId: number | null,
  limitNum: number
) {
  const conds: string[] = ['g.is_official = 1'];
  const params: unknown[] = [];
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (lessonId) {
    conds.push('g.lesson_id = ?');
    params.push(lessonId);
  }
  return queryRows(
    `SELECT g.id, g.title_ja, g.title_romaji, g.meaning_vi, g.summary_vi, jl.code AS jlpt_code
     FROM grammar g JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
     WHERE ${conds.join(' AND ')}
     ORDER BY RAND() LIMIT ?`,
    [...params, limitNum]
  );
}

export async function findGrammarFlashcards(
  jlpt: string | null,
  lessonId: number | null,
  limitNum: number
) {
  const conds: string[] = ['g.is_official = 1'];
  const params: unknown[] = [];
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (lessonId) {
    conds.push('g.lesson_id = ?');
    params.push(lessonId);
  }
  return queryRows(
    `SELECT g.id, g.title_ja, g.title_romaji, g.meaning_vi, g.summary_vi,
            jl.code AS jlpt_code, l.lesson_number,
            (SELECT gp.formula_ja FROM grammar_patterns gp WHERE gp.grammar_id = g.id ORDER BY gp.id ASC LIMIT 1) AS formula_ja,
            (SELECT s.text_ja FROM sentences s WHERE s.grammar_id = g.id ORDER BY s.id ASC LIMIT 1) AS example_ja,
            (SELECT s.reading_kana FROM sentences s WHERE s.grammar_id = g.id ORDER BY s.id ASC LIMIT 1) AS example_kana,
            (SELECT s.meaning_vi FROM sentences s WHERE s.grammar_id = g.id ORDER BY s.id ASC LIMIT 1) AS example_vi
     FROM grammar g
     JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
     LEFT JOIN lessons l ON l.id = g.lesson_id
     WHERE ${conds.join(' AND ')}
     ORDER BY jl.sort_order ASC, COALESCE(l.lesson_number, 999) ASC, g.id ASC
     LIMIT ?`,
    [...params, limitNum]
  );
}
