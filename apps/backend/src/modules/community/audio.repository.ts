import { queryRows } from '../../db/pool.js';
import type { ListeningDrillsQuery } from './audio.types.js';

export const audioRepository = {
  async findListeningSentences(query: ListeningDrillsQuery) {
    const conds: string[] = ['s.is_official = 1'];
    const params: unknown[] = [];
    if (query.jlpt) {
      conds.push('jl.code = ?');
      params.push(query.jlpt);
    }
    if (query.lessonId) {
      conds.push('s.lesson_id = ?');
      params.push(query.lessonId);
    }
    const orderSql = query.preferLong
      ? 'ORDER BY CHAR_LENGTH(s.text_ja) DESC, jl.sort_order ASC, s.id DESC'
      : 'ORDER BY jl.sort_order ASC, s.id ASC';

    const sentences = await queryRows(
      `SELECT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi,
              jl.code AS jlpt_code,
              s.lesson_id, ls.lesson_number, ls.title_vi AS lesson_title_vi,
              g.title_ja AS grammar_title_ja, g.meaning_vi AS grammar_meaning_vi
       FROM sentences s
       JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
       JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = s.lesson_id
       LEFT JOIN grammar g ON g.id = s.grammar_id
       WHERE ${conds.join(' AND ')}
       ${orderSql}
       LIMIT ?`,
      [...params, query.limit]
    );

    const ids = sentences.map((s) => Number(s.id));
    const tokenRows = ids.length
      ? await queryRows(
          `SELECT sentence_id, surface_ja, reading_kana, is_grammar_target
           FROM sentence_words
           WHERE sentence_id IN (${ids.map(() => '?').join(',')})
           ORDER BY sentence_id ASC, token_order ASC`,
          ids
        )
      : [];

    return { sentences, tokenRows };
  },
};
