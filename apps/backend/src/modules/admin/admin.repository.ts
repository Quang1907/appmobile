import { executeSql, queryOne, queryRows } from '../../db/pool.js';

export async function findOverviewCounts() {
  return Promise.all([
    queryOne('SELECT COUNT(*) AS c FROM users'),
    queryOne('SELECT COUNT(*) AS c FROM vocabulary'),
    queryOne('SELECT COUNT(*) AS c FROM kanji'),
    queryOne('SELECT COUNT(*) AS c FROM grammar'),
    queryOne('SELECT COUNT(*) AS c FROM sentences'),
    queryOne('SELECT COUNT(*) AS c FROM reading_passages'),
    queryOne(
      'SELECT COUNT(*) AS c, COALESCE(SUM(estimated_cost_usd), 0) AS total_cost FROM ai_generations'
    ),
    queryOne('SELECT COUNT(*) AS c FROM data_provenance'),
  ]);
}

export async function findAllAdminLookups() {
  return Promise.all([
    queryRows('SELECT id, code, name_vi FROM jlpt_levels ORDER BY sort_order ASC'),
    queryRows('SELECT id, code, name_vi, parent_category, color_hex FROM word_types ORDER BY id ASC'),
    queryRows('SELECT id, code, group_number, name_vi FROM verb_groups ORDER BY group_number ASC'),
    queryRows('SELECT id, code, title, jlpt_level_id FROM textbooks ORDER BY sort_order ASC'),
    queryRows(
      `SELECT ls.id, ls.code, ls.lesson_number, ls.title_vi, ls.jlpt_level_id, jl.code AS jlpt_code
       FROM lessons ls JOIN jlpt_levels jl ON jl.id = ls.jlpt_level_id
       ORDER BY jl.sort_order ASC, ls.lesson_number ASC`
    ),
    queryRows('SELECT id, slug, name_vi FROM topics ORDER BY sort_order ASC'),
    queryRows('SELECT id, radical_number, character_ja, name_vi FROM radicals ORDER BY radical_number ASC'),
    queryRows(
      `SELECT g.id, g.slug, g.title_ja, g.meaning_vi, jl.code AS jlpt_code
       FROM grammar g JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       ORDER BY jl.sort_order ASC, g.sort_order ASC`
    ),
    queryRows('SELECT id, code, name, license_name FROM data_sources ORDER BY id ASC'),
  ]);
}

export async function searchUsersPicker(exactId: number | null, q: string, like: string, isNum: boolean, limit: number) {
  return exactId
    ? queryRows('SELECT id, email, display_name, role, plan FROM users WHERE id = ? LIMIT 1', [exactId])
    : q
      ? queryRows(
          `SELECT id, email, display_name, role, plan FROM users
           WHERE ${isNum ? 'id = ? OR ' : ''}email LIKE ? OR display_name LIKE ?
           ORDER BY id DESC LIMIT ?`,
          isNum ? [Number(q), like, like, limit] : [like, like, limit]
        )
      : queryRows('SELECT id, email, display_name, role, plan FROM users ORDER BY id DESC LIMIT ?', [limit]);
}

export async function searchVocabularyPicker(exactId: number | null, q: string, like: string, isNum: boolean, limit: number) {
  return exactId
    ? queryRows('SELECT id, kanji, hiragana, primary_meaning_vi FROM vocabulary WHERE id = ? LIMIT 1', [exactId])
    : q
      ? queryRows(
          `SELECT id, kanji, hiragana, primary_meaning_vi FROM vocabulary
           WHERE ${isNum ? 'id = ? OR ' : ''}kanji LIKE ? OR hiragana LIKE ? OR primary_meaning_vi LIKE ?
           ORDER BY id ASC LIMIT ?`,
          isNum ? [Number(q), like, like, like, limit] : [like, like, like, limit]
        )
      : queryRows('SELECT id, kanji, hiragana, primary_meaning_vi FROM vocabulary ORDER BY id DESC LIMIT ?', [limit]);
}

export async function searchKanjiPicker(exactId: number | null, q: string, like: string, isNum: boolean, limit: number) {
  return exactId
    ? queryRows('SELECT id, character_ja, han_viet, meaning_vi FROM kanji WHERE id = ? LIMIT 1', [exactId])
    : q
      ? queryRows(
          `SELECT id, character_ja, han_viet, meaning_vi FROM kanji
           WHERE ${isNum ? 'id = ? OR ' : ''}character_ja LIKE ? OR han_viet LIKE ? OR meaning_vi LIKE ?
           ORDER BY id ASC LIMIT ?`,
          isNum ? [Number(q), like, like, like, limit] : [like, like, like, limit]
        )
      : queryRows('SELECT id, character_ja, han_viet, meaning_vi FROM kanji ORDER BY id DESC LIMIT ?', [limit]);
}

export async function searchSentencesPicker(exactId: number | null, q: string, like: string, isNum: boolean, limit: number) {
  return exactId
    ? queryRows('SELECT id, text_ja, meaning_vi FROM sentences WHERE id = ? LIMIT 1', [exactId])
    : q
      ? queryRows(
          `SELECT id, text_ja, meaning_vi FROM sentences
           WHERE ${isNum ? 'id = ? OR ' : ''}text_ja LIKE ? OR meaning_vi LIKE ?
           ORDER BY id DESC LIMIT ?`,
          isNum ? [Number(q), like, like, limit] : [like, like, limit]
        )
      : queryRows('SELECT id, text_ja, meaning_vi FROM sentences ORDER BY id DESC LIMIT ?', [limit]);
}

export async function searchAudioAssetsPicker(exactId: number | null, q: string, like: string, isNum: boolean, limit: number) {
  return exactId
    ? queryRows('SELECT id, asset_key, entity_type, text_ja FROM audio_assets WHERE id = ? LIMIT 1', [exactId])
    : q
      ? queryRows(
          `SELECT id, asset_key, entity_type, text_ja FROM audio_assets
           WHERE ${isNum ? 'id = ? OR ' : ''}asset_key LIKE ? OR text_ja LIKE ?
           ORDER BY id DESC LIMIT ?`,
          isNum ? [Number(q), like, like, limit] : [like, like, limit]
        )
      : queryRows('SELECT id, asset_key, entity_type, text_ja FROM audio_assets ORDER BY id DESC LIMIT ?', [limit]);
}

export async function searchImageAssetsPicker(exactId: number | null, q: string, like: string, isNum: boolean, limit: number) {
  return exactId
    ? queryRows('SELECT id, asset_key, category, title FROM image_assets WHERE id = ? LIMIT 1', [exactId])
    : q
      ? queryRows(
          `SELECT id, asset_key, category, title FROM image_assets
           WHERE ${isNum ? 'id = ? OR ' : ''}asset_key LIKE ? OR title LIKE ?
           ORDER BY id DESC LIMIT ?`,
          isNum ? [Number(q), like, like, limit] : [like, like, limit]
        )
      : queryRows('SELECT id, asset_key, category, title FROM image_assets ORDER BY id DESC LIMIT ?', [limit]);
}

export async function searchQuizQuestionsPicker(exactId: number | null, q: string, like: string, isNum: boolean, limit: number) {
  return exactId
    ? queryRows('SELECT id, question_type, prompt_ja, correct_answer FROM quiz_questions WHERE id = ? LIMIT 1', [exactId])
    : q
      ? queryRows(
          `SELECT id, question_type, prompt_ja, correct_answer FROM quiz_questions
           WHERE ${isNum ? 'id = ? OR ' : ''}prompt_ja LIKE ? OR correct_answer LIKE ?
           ORDER BY id DESC LIMIT ?`,
          isNum ? [Number(q), like, like, limit] : [like, like, limit]
        )
      : queryRows('SELECT id, question_type, prompt_ja, correct_answer FROM quiz_questions ORDER BY id DESC LIMIT ?', [limit]);
}

export async function findRecentUsers() {
  return queryRows(
    'SELECT id, email, display_name, role, plan, target_jlpt, xp, streak_days, is_active, created_at FROM users ORDER BY id DESC LIMIT 100'
  );
}

export async function updateUserPlan(userId: number, plan: 'FREE' | 'PRO') {
  await executeSql('UPDATE users SET plan = ? WHERE id = ?', [plan, userId]);
}

export async function findOfflinePackageById(id: number) {
  return queryOne('SELECT * FROM offline_packages WHERE id = ?', [id]);
}

export async function findJlptLevelByCode(code: string) {
  return queryOne('SELECT id FROM jlpt_levels WHERE code = ?', [code]);
}

export async function countOfficialItemsByJlpt(levelId: number) {
  return Promise.all([
    queryOne('SELECT COUNT(*) AS cnt FROM vocabulary WHERE jlpt_level_id = ? AND is_official = 1', [levelId]),
    queryOne('SELECT COUNT(*) AS cnt FROM kanji WHERE jlpt_level_id = ? AND is_official = 1', [levelId]),
    queryOne('SELECT COUNT(*) AS cnt FROM grammar WHERE jlpt_level_id = ? AND is_official = 1', [levelId]),
    queryOne('SELECT COUNT(*) AS cnt FROM sentences WHERE jlpt_level_id = ? AND is_official = 1', [levelId]),
  ]);
}

export async function updateOfflinePackageManifest(params: {
  id: number;
  version: string;
  vocabCount: number;
  kanjiCount: number;
  grammarCount: number;
  sentenceCount: number;
  sizeBytes: number;
  checksum: string;
}) {
  await executeSql(
    `UPDATE offline_packages
     SET version = ?, vocab_count = ?, kanji_count = ?, grammar_count = ?, sentence_count = ?,
         size_bytes = ?, checksum_sha256 = ?, updated_at = NOW()
     WHERE id = ?`,
    [
      params.version,
      params.vocabCount,
      params.kanjiCount,
      params.grammarCount,
      params.sentenceCount,
      params.sizeBytes,
      params.checksum,
      params.id,
    ]
  );
  return findOfflinePackageById(params.id);
}

export async function findAiGenerationById(id: number) {
  return queryOne('SELECT * FROM ai_generations WHERE id = ?', [id]);
}

export async function promoteSentenceFromAi(params: {
  aiGenerationId: number;
  hash: string;
  textJa: string;
  readingKana: string;
  romaji: string;
  meaningVi: string;
  jlptLevelId: number;
  grammarId: unknown;
}) {
  const insertRes = await executeSql(
    `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, jlpt_level_id, grammar_id, is_official)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE meaning_vi = VALUES(meaning_vi), is_official = 1`,
    [
      params.hash,
      params.textJa,
      params.readingKana,
      params.romaji,
      params.meaningVi,
      params.jlptLevelId,
      params.grammarId ?? null,
    ]
  );
  await executeSql('UPDATE ai_generations SET is_official = 1 WHERE id = ?', [
    params.aiGenerationId,
  ]);
  return Number(insertRes.insertId) || null;
}
