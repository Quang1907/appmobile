import { queryOne, queryRows } from '../../db/pool.js';

export const kanjiRepository = {
  countFiltered(whereSql: string, params: unknown[]) {
    return queryOne(
      `SELECT COUNT(*) AS total
       FROM kanji k
       JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       WHERE ${whereSql}`,
      params
    );
  },

  findFiltered(whereSql: string, userId: number, params: unknown[], limit: number, offset: number) {
    return queryRows(
      `SELECT k.id, k.character_ja, k.unicode_hex, k.han_viet, k.meaning_vi, k.meaning_en,
              k.stroke_count, k.grade, k.frequency_rank, k.mnemonic_vi,
              jl.code AS jlpt_code,
              r.id AS primary_radical_id, r.character_ja AS primary_radical_char, r.name_vi AS primary_radical_name_vi,
              COALESCE(kp.status, 'new') AS study_status,
              COALESCE(kp.best_writing_score, 0) AS best_writing_score
       FROM kanji k
       JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       LEFT JOIN radicals r ON r.id = k.primary_radical_id
       LEFT JOIN kanji_progress kp ON kp.kanji_id = k.id AND kp.user_id = ?
       WHERE ${whereSql}
       ORDER BY jl.sort_order ASC, k.stroke_count ASC, k.id ASC
       LIMIT ? OFFSET ?`,
      [userId, ...params, limit, offset]
    );
  },

  findReadingsByKanjiIds(ids: number[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return queryRows(
      `SELECT kanji_id, reading_type, reading_kana FROM kanji_readings WHERE kanji_id IN (${ids.map(() => '?').join(',')})`,
      ids
    );
  },

  findByCharacters(chars: string[]) {
    if (chars.length === 0) return Promise.resolve([]);
    const unique = Array.from(new Set(chars)).slice(0, 80);
    return queryRows(
      `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.meaning_en,
              k.stroke_count, k.mnemonic_vi,
              jl.code AS jlpt_code,
              r.character_ja AS primary_radical_char, r.name_vi AS primary_radical_name_vi
       FROM kanji k
       JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       LEFT JOIN radicals r ON r.id = k.primary_radical_id
       WHERE k.character_ja IN (${unique.map(() => '?').join(',')})`,
      unique
    );
  },

  findById(id: number) {
    return queryOne(
      `SELECT k.*, jl.code AS jlpt_code
       FROM kanji k JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       WHERE k.id = ?`,
      [id]
    );
  },

  findBasicById(id: number) {
    return queryOne('SELECT id, jlpt_level_id, character_ja FROM kanji WHERE id = ?', [id]);
  },

  findStrokesByKanjiId(id: number) {
    return queryRows(
      `SELECT stroke_number, svg_path, stroke_type, start_x, start_y, label_x, label_y
       FROM kanji_strokes WHERE kanji_id = ? ORDER BY stroke_number ASC`,
      [id]
    );
  },

  async findDetailRelations(id: number, userId: number | null) {
    const [readings, radicals, strokes, compounds, provenance, progress] = await Promise.all([
      queryRows('SELECT reading_type, reading_kana, reading_romaji FROM kanji_readings WHERE kanji_id = ?', [id]),
      queryRows(
        `SELECT r.id, r.radical_number, r.character_ja, r.name_vi, r.meaning_vi, r.stroke_count, r.mnemonic_vi, kr.is_primary
         FROM kanji_radicals kr JOIN radicals r ON r.id = kr.radical_id WHERE kr.kanji_id = ? ORDER BY kr.is_primary DESC`,
        [id]
      ),
      this.findStrokesByKanjiId(id),
      queryRows(
        `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.primary_meaning_vi, jl.code AS jlpt_code
         FROM kanji_vocabulary kv
         JOIN vocabulary v ON v.id = kv.vocabulary_id
         JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
         WHERE kv.kanji_id = ?`,
        [id]
      ),
      queryRows(
        `SELECT ds.code, ds.name, ds.license_name, dp.external_id
         FROM data_provenance dp JOIN data_sources ds ON ds.id = dp.source_id
         WHERE dp.entity_type = 'kanji' AND dp.entity_id = ?`,
        [id]
      ),
      userId
        ? queryOne('SELECT * FROM kanji_progress WHERE user_id = ? AND kanji_id = ?', [userId, id])
        : Promise.resolve(null),
    ]);
    return { readings, radicals, strokes, compounds, provenance, progress };
  },
};
