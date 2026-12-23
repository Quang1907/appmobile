import { queryOne, queryRows } from '../../db/pool.js';

export const radicalsRepository = {
  findAll(whereSql: string, params: unknown[]) {
    return queryRows(
      `SELECT r.*,
        (SELECT COUNT(*) FROM kanji_radicals kr WHERE kr.radical_id = r.id) AS kanji_count
       FROM radicals r
       ${whereSql}
       ORDER BY r.stroke_count ASC, r.radical_number ASC`,
      params
    );
  },

  findById(id: number) {
    return queryOne('SELECT * FROM radicals WHERE id = ?', [id]);
  },

  findLinkedKanji(radicalId: number) {
    return queryRows(
      `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count, jl.code AS jlpt_code, kr.is_primary
       FROM kanji_radicals kr
       JOIN kanji k ON k.id = kr.kanji_id
       JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       WHERE kr.radical_id = ?
       ORDER BY jl.sort_order ASC, k.stroke_count ASC`,
      [radicalId]
    );
  },
};
