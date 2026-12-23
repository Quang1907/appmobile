import { queryOne, queryRows } from '../../db/pool.js';

export const vocabularyRepository = {
  countFiltered(whereSql: string, userId: number, params: unknown[]) {
    return queryOne(
      `SELECT COUNT(*) AS total
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       LEFT JOIN lessons ls ON ls.id = v.lesson_id
       LEFT JOIN topics tp ON tp.id = v.topic_id
       LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
       ${whereSql}`,
      [userId, ...params]
    );
  },

  findFiltered(whereSql: string, orderBy: string, userId: number, params: unknown[], limit: number, offset: number) {
    return queryRows(
      `SELECT v.id, v.canonical_key, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet,
              v.primary_meaning_vi, v.primary_meaning_en, v.transitivity, v.verb_ending, v.pitch_accent, v.usage_note_vi,
              jl.code AS jlpt_code,
              ls.id AS lesson_id, ls.lesson_number, ls.code AS lesson_code, ls.title_vi AS lesson_title_vi,
              tp.slug AS topic_slug, tp.name_vi AS topic_name_vi,
              wt.code AS word_type_code, wt.parent_category AS word_parent_category, wt.name_vi AS word_type_name_vi, wt.color_hex AS pos_color,
              vg.code AS verb_group_code, vg.group_number AS verb_group_number, vg.name_vi AS verb_group_name_vi,
              COALESCE(vp.status, 'new') AS study_status,
              COALESCE(vp.correct_count, 0) AS correct_count,
              COALESCE(vp.wrong_count, 0) AS wrong_count
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       LEFT JOIN lessons ls ON ls.id = v.lesson_id
       LEFT JOIN topics tp ON tp.id = v.topic_id
       LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
       ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [userId, ...params, limit, offset]
    );
  },

  findTagsByVocabularyIds(ids: number[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return queryRows(
      `SELECT vocabulary_id, tag FROM vocabulary_tags WHERE vocabulary_id IN (${ids.map(() => '?').join(',')})`,
      ids
    );
  },

  findJlptLevelIdByCode(code: string) {
    return queryOne('SELECT id FROM jlpt_levels WHERE code = ?', [code]);
  },

  async findTaxonomyAggregates(userId: number, jlptId: number | null) {
    const vFilterSql = jlptId ? 'AND v.jlpt_level_id = ?' : '';
    const vFilterParams = jlptId ? [jlptId] : [];

    const [summaryRow, topicRows, wordTypeRows, verbGroupRows, transitivityRows, jlptRows, samplePool] =
      await Promise.all([
        queryOne(
          `SELECT COUNT(*) AS total_words,
                  SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_words,
                  SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_words
           FROM vocabulary v
           LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
           WHERE v.is_official = 1 ${vFilterSql}`,
          [userId, ...vFilterParams]
        ),
        queryRows(
          `SELECT t.id, t.slug, t.name_vi, t.name_ja, t.icon, t.color_hex, t.sort_order,
                  COUNT(v.id) AS word_count,
                  SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_count,
                  SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count
           FROM topics t
           LEFT JOIN vocabulary v ON v.topic_id = t.id AND v.is_official = 1 ${vFilterSql}
           LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
           GROUP BY t.id
           ORDER BY t.sort_order ASC, t.id ASC`,
          [...vFilterParams, userId]
        ),
        queryRows(
          `SELECT wt.id, wt.code, wt.parent_category, wt.name_vi, wt.name_ja, wt.color_hex, wt.description_vi,
                  COUNT(v.id) AS word_count,
                  SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_count,
                  SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count
           FROM word_types wt
           LEFT JOIN vocabulary v ON v.word_type_id = wt.id AND v.is_official = 1 ${vFilterSql}
           LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
           GROUP BY wt.id
           ORDER BY wt.id ASC`,
          [...vFilterParams, userId]
        ),
        queryRows(
          `SELECT vg.id, vg.code, vg.group_number, vg.name_vi, vg.name_ja, vg.description_vi,
                  COUNT(v.id) AS word_count,
                  SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_count,
                  SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count
           FROM verb_groups vg
           LEFT JOIN vocabulary v ON v.verb_group_id = vg.id AND v.is_official = 1 ${vFilterSql}
           LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
           GROUP BY vg.id
           ORDER BY vg.group_number ASC`,
          [...vFilterParams, userId]
        ),
        queryRows(
          `SELECT v.transitivity,
                  COUNT(v.id) AS word_count,
                  SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_count,
                  SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count
           FROM vocabulary v
           LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
           WHERE v.is_official = 1 AND v.transitivity != 'none' ${vFilterSql}
           GROUP BY v.transitivity`,
          [userId, ...vFilterParams]
        ),
        queryRows(
          `SELECT jl.id, jl.code, jl.name_vi, jl.name_ja, jl.sort_order,
                  COUNT(v.id) AS word_count,
                  SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_count,
                  SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count
           FROM jlpt_levels jl
           LEFT JOIN vocabulary v ON v.jlpt_level_id = jl.id AND v.is_official = 1
           LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
           GROUP BY jl.id
           ORDER BY jl.sort_order ASC`,
          [userId]
        ),
        queryRows(
          `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, v.transitivity,
                  tp.slug AS topic_slug, wt.code AS word_type_code, vg.code AS verb_group_code
           FROM vocabulary v
           JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
           JOIN word_types wt ON wt.id = v.word_type_id
           LEFT JOIN topics tp ON tp.id = v.topic_id
           LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
           WHERE v.is_official = 1 ${vFilterSql}
           ORDER BY jl.sort_order ASC, v.id ASC
           LIMIT 1200`,
          vFilterParams
        ),
      ]);

    return { summaryRow, topicRows, wordTypeRows, verbGroupRows, transitivityRows, jlptRows, samplePool };
  },

  findById(id: number) {
    return queryOne(
      `SELECT v.*, jl.code AS jlpt_code,
              ls.lesson_number, ls.code AS lesson_code, ls.title_vi AS lesson_title_vi,
              tp.slug AS topic_slug, tp.name_vi AS topic_name_vi,
              wt.code AS word_type_code, wt.parent_category AS word_parent_category, wt.name_vi AS word_type_name_vi, wt.color_hex AS pos_color,
              vg.code AS verb_group_code, vg.group_number AS verb_group_number, vg.name_vi AS verb_group_name_vi, vg.description_vi AS verb_group_desc_vi
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       LEFT JOIN lessons ls ON ls.id = v.lesson_id
       LEFT JOIN topics tp ON tp.id = v.topic_id
       WHERE v.id = ?`,
      [id]
    );
  },

  async findDetailRelations(id: number, userId: number | null) {
    const [senses, tags, conjugations, linkedKanji, geExamples, swExamples, comboExamples, provenance, progress] =
      await Promise.all([
        queryRows('SELECT * FROM vocabulary_senses WHERE vocabulary_id = ? ORDER BY sense_order ASC', [id]),
        queryRows('SELECT tag FROM vocabulary_tags WHERE vocabulary_id = ?', [id]),
        queryRows('SELECT * FROM verb_conjugations WHERE vocabulary_id = ? ORDER BY id ASC', [id]),
        queryRows(
          `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count
           FROM kanji_vocabulary kv JOIN kanji k ON k.id = kv.kanji_id WHERE kv.vocabulary_id = ?`,
          [id]
        ),
        queryRows(
          `SELECT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi, s.meaning_en, g.title_ja AS grammar_title_ja
           FROM grammar_examples ge
           JOIN sentences s ON s.id = ge.sentence_id
           JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
           JOIN grammar g ON g.id = ge.grammar_id
           WHERE ge.target_vocabulary_id = ?
           LIMIT 8`,
          [id]
        ),
        queryRows(
          `SELECT DISTINCT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi, s.meaning_en, g.title_ja AS grammar_title_ja
           FROM sentence_words sw
           JOIN sentences s ON s.id = sw.sentence_id
           JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
           LEFT JOIN grammar g ON g.id = s.grammar_id
           WHERE sw.vocabulary_id = ?
           LIMIT 8`,
          [id]
        ),
        queryRows(
          `SELECT combination_id AS id, japanese_example AS text_ja, hiragana AS reading_kana,
                  vietnamese_translation AS meaning_vi, grammar_name AS grammar_title_ja,
                  usage_context, grammar_explanation, ai_model
           FROM grammar_vocab_combinations
           WHERE vocabulary_id = ? AND validation_status = 'APPROVED'
           ORDER BY (ai_model LIKE 'gemini%') DESC, combination_id ASC
           LIMIT 10`,
          [id]
        ).catch(() => []),
        queryRows(
          `SELECT ds.code, ds.name, ds.license_name, dp.external_id
           FROM data_provenance dp JOIN data_sources ds ON ds.id = dp.source_id
           WHERE dp.entity_type = 'vocabulary' AND dp.entity_id = ?`,
          [id]
        ),
        userId
          ? queryOne('SELECT * FROM vocabulary_progress WHERE user_id = ? AND vocabulary_id = ?', [userId, id])
          : Promise.resolve(null),
      ]);

    return { senses, tags, conjugations, linkedKanji, geExamples, swExamples, comboExamples, provenance, progress };
  },

  findCompatibleGrammars(row: Record<string, unknown>, id: number) {
    return queryRows(
      `SELECT DISTINCT g.id, g.slug, g.title_ja, g.meaning_vi, jl.code AS jlpt_code, jl.sort_order,
              gc.required_conjugation, gc.prefix_ja, gc.suffix_ja,
              CASE WHEN g.lesson_id = ? THEN 0 ELSE 1 END AS same_lesson_rank,
              CASE WHEN g.jlpt_level_id = ? THEN 0 ELSE 1 END AS same_jlpt_rank
       FROM grammar_compatibility gc
       JOIN grammar g ON g.id = gc.grammar_id
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       WHERE gc.word_type_id = ?
         AND (gc.verb_group_id IS NULL OR gc.verb_group_id = ?)
         AND (gc.required_tag IS NULL OR EXISTS (SELECT 1 FROM vocabulary_tags vt WHERE vt.vocabulary_id = ? AND vt.tag = gc.required_tag))
         AND (gc.excluded_tag IS NULL OR NOT EXISTS (SELECT 1 FROM vocabulary_tags vt WHERE vt.vocabulary_id = ? AND vt.tag = gc.excluded_tag))
       ORDER BY same_lesson_rank ASC, same_jlpt_rank ASC, jl.sort_order ASC, g.id ASC
       LIMIT 24`,
      [row.lesson_id ?? -1, row.jlpt_level_id ?? -1, row.word_type_id, row.verb_group_id ?? 0, id, id]
    );
  },
};
