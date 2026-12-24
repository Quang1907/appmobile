import { queryRows } from '../../db/pool.js';

export async function findOfficialKanjiForTemplates() {
  return queryRows(
    `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count, jl.code AS jlpt_code
     FROM kanji k
     JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
     WHERE k.is_official = 1`
  );
}

export async function findAllKanjiStrokesOrdered() {
  return queryRows(
    `SELECT kanji_id, stroke_number, svg_path
     FROM kanji_strokes
     ORDER BY kanji_id ASC, stroke_number ASC`
  );
}

export async function searchVocabularyRows(params: {
  q: string;
  like: string;
  prefix: string;
  jlptFilter: string | null;
  fetchItems: boolean;
  perLimit: number;
}) {
  const conds = [
    'v.is_official = 1',
    '(v.kanji LIKE ? OR v.hiragana LIKE ? OR v.katakana LIKE ? OR v.romaji LIKE ? OR v.han_viet LIKE ? OR v.primary_meaning_vi LIKE ? OR v.primary_meaning_en LIKE ?)',
  ];
  const baseParams: unknown[] = [
    params.like,
    params.like,
    params.like,
    params.like,
    params.like,
    params.like,
    params.like,
  ];
  if (params.jlptFilter) {
    conds.push('jl.code = ?');
    baseParams.push(params.jlptFilter);
  }

  const [cntRows, itemRows] = await Promise.all([
    queryRows(
      `SELECT COUNT(*) AS cnt FROM vocabulary v JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id WHERE ${conds.join(' AND ')}`,
      baseParams
    ),
    params.fetchItems
      ? queryRows(
          `SELECT v.id, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet,
                  v.primary_meaning_vi, v.primary_meaning_en,
                  jl.code AS jlpt_code, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi,
                  vg.group_number AS verb_group_number, ls.lesson_number
           FROM vocabulary v
           JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
           JOIN word_types wt ON wt.id = v.word_type_id
           LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
           LEFT JOIN lessons ls ON ls.id = v.lesson_id
           WHERE ${conds.join(' AND ')}
           ORDER BY
             (v.kanji = ? OR v.hiragana = ? OR v.romaji = ?) DESC,
             (v.kanji LIKE ? OR v.hiragana LIKE ? OR v.primary_meaning_vi LIKE ?) DESC,
             jl.sort_order ASC, v.id ASC
           LIMIT ?`,
          [
            ...baseParams,
            params.q,
            params.q,
            params.q,
            params.prefix,
            params.prefix,
            params.prefix,
            params.perLimit,
          ]
        )
      : Promise.resolve([]),
  ]);

  return { count: Number(cntRows[0]?.cnt ?? 0), itemRows };
}

export async function searchKanjiRows(params: {
  q: string;
  like: string;
  prefix: string;
  jlptFilter: string | null;
  fetchItems: boolean;
  perLimit: number;
}) {
  const conds = [
    'k.is_official = 1',
    `(k.character_ja LIKE ? OR k.han_viet LIKE ? OR k.meaning_vi LIKE ? OR k.meaning_en LIKE ?
      OR EXISTS (SELECT 1 FROM kanji_readings kr WHERE kr.kanji_id = k.id AND (kr.reading_kana LIKE ? OR kr.reading_romaji LIKE ?)))`,
  ];
  const baseParams: unknown[] = [
    params.like,
    params.like,
    params.like,
    params.like,
    params.like,
    params.like,
  ];
  if (params.jlptFilter) {
    conds.push('jl.code = ?');
    baseParams.push(params.jlptFilter);
  }

  const [cntRows, itemRows] = await Promise.all([
    queryRows(
      `SELECT COUNT(*) AS cnt FROM kanji k JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id WHERE ${conds.join(' AND ')}`,
      baseParams
    ),
    params.fetchItems
      ? queryRows(
          `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.meaning_en, k.stroke_count,
                  jl.code AS jlpt_code
           FROM kanji k
           JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
           WHERE ${conds.join(' AND ')}
           ORDER BY
             (k.character_ja = ? OR k.han_viet = ?) DESC,
             (k.han_viet LIKE ? OR k.meaning_vi LIKE ?) DESC,
             jl.sort_order ASC, k.stroke_count ASC
           LIMIT ?`,
          [
            ...baseParams,
            params.q,
            params.q.toUpperCase(),
            params.prefix,
            params.prefix,
            params.perLimit,
          ]
        )
      : Promise.resolve([]),
  ]);

  return { count: Number(cntRows[0]?.cnt ?? 0), itemRows };
}

export async function searchGrammarRows(params: {
  q: string;
  like: string;
  prefix: string;
  jlptFilter: string | null;
  fetchItems: boolean;
  perLimit: number;
}) {
  const conds = [
    'g.is_official = 1',
    `(g.title_ja LIKE ? OR g.title_romaji LIKE ? OR g.meaning_vi LIKE ? OR g.meaning_en LIKE ? OR g.summary_vi LIKE ?
      OR EXISTS (SELECT 1 FROM grammar_patterns gp WHERE gp.grammar_id = g.id AND gp.formula_ja LIKE ?))`,
  ];
  const baseParams: unknown[] = [
    params.like,
    params.like,
    params.like,
    params.like,
    params.like,
    params.like,
  ];
  if (params.jlptFilter) {
    conds.push('jl.code = ?');
    baseParams.push(params.jlptFilter);
  }

  const [cntRows, itemRows] = await Promise.all([
    queryRows(
      `SELECT COUNT(*) AS cnt FROM grammar g JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id WHERE ${conds.join(' AND ')}`,
      baseParams
    ),
    params.fetchItems
      ? queryRows(
          `SELECT g.id, g.slug, g.title_ja, g.title_romaji, g.meaning_vi, g.summary_vi,
                  jl.code AS jlpt_code, ls.id AS lesson_id, ls.lesson_number
           FROM grammar g
           JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
           LEFT JOIN lessons ls ON ls.id = g.lesson_id
           WHERE ${conds.join(' AND ')}
           ORDER BY
             (g.title_ja = ? OR g.title_romaji = ?) DESC,
             (g.title_ja LIKE ? OR g.meaning_vi LIKE ?) DESC,
             jl.sort_order ASC, g.sort_order ASC
           LIMIT ?`,
          [...baseParams, params.q, params.q, params.prefix, params.prefix, params.perLimit]
        )
      : Promise.resolve([]),
  ]);

  return { count: Number(cntRows[0]?.cnt ?? 0), itemRows };
}

export async function searchLessonRows(params: {
  like: string;
  jlptFilter: string | null;
  fetchItems: boolean;
  perLimit: number;
}) {
  const conds = [
    '(l.code LIKE ? OR l.title_vi LIKE ? OR l.title_ja LIKE ? OR l.summary_vi LIKE ?)',
  ];
  const baseParams: unknown[] = [params.like, params.like, params.like, params.like];
  if (params.jlptFilter) {
    conds.push('jl.code = ?');
    baseParams.push(params.jlptFilter);
  }

  const [cntRows, itemRows] = await Promise.all([
    queryRows(
      `SELECT COUNT(*) AS cnt FROM lessons l JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id WHERE ${conds.join(' AND ')}`,
      baseParams
    ),
    params.fetchItems
      ? queryRows(
          `SELECT l.id, l.code, l.lesson_number, l.title_vi, l.title_ja, l.summary_vi, jl.code AS jlpt_code,
                  (SELECT COUNT(*) FROM grammar g WHERE g.lesson_id = l.id) AS grammar_count,
                  (SELECT COUNT(*) FROM vocabulary v WHERE v.lesson_id = l.id) AS vocab_count
           FROM lessons l
           JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id
           WHERE ${conds.join(' AND ')}
           ORDER BY jl.sort_order ASC, l.lesson_number ASC
           LIMIT ?`,
          [...baseParams, params.perLimit]
        )
      : Promise.resolve([]),
  ]);

  return { count: Number(cntRows[0]?.cnt ?? 0), itemRows };
}

export async function searchRadicalRows(params: {
  q: string;
  like: string;
  fetchItems: boolean;
  perLimit: number;
}) {
  const conds = [
    '(r.character_ja LIKE ? OR r.variant_forms LIKE ? OR r.name_vi LIKE ? OR r.name_ja LIKE ? OR r.meaning_vi LIKE ?)',
  ];
  const baseParams: unknown[] = [params.like, params.like, params.like, params.like, params.like];

  const [cntRows, itemRows] = await Promise.all([
    queryRows(`SELECT COUNT(*) AS cnt FROM radicals r WHERE ${conds.join(' AND ')}`, baseParams),
    params.fetchItems
      ? queryRows(
          `SELECT r.id, r.radical_number, r.character_ja, r.name_vi, r.name_ja, r.meaning_vi, r.stroke_count
           FROM radicals r
           WHERE ${conds.join(' AND ')}
           ORDER BY (r.character_ja = ?) DESC, r.stroke_count ASC, r.radical_number ASC
           LIMIT ?`,
          [...baseParams, params.q, params.perLimit]
        )
      : Promise.resolve([]),
  ]);

  return { count: Number(cntRows[0]?.cnt ?? 0), itemRows };
}
