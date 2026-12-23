import { queryOne, queryRows } from '../../db/pool.js';

export const jlptRepository = {
  findAllLevelsWithCounts() {
    return queryRows(`
      SELECT jl.*,
        (SELECT COUNT(*) FROM lessons l WHERE l.jlpt_level_id = jl.id) AS actual_lesson_count,
        (SELECT COUNT(*) FROM vocabulary v WHERE v.jlpt_level_id = jl.id) AS actual_vocab_count,
        (SELECT COUNT(*) FROM kanji k WHERE k.jlpt_level_id = jl.id) AS actual_kanji_count,
        (SELECT COUNT(*) FROM grammar g WHERE g.jlpt_level_id = jl.id) AS actual_grammar_count
      FROM jlpt_levels jl
      ORDER BY jl.sort_order ASC
    `);
  },

  async findUserMasteryByLevel(userId: number) {
    const [vRows, kRows, gRows] = await Promise.all([
      queryRows(
        `SELECT v.jlpt_level_id, COUNT(*) AS cnt FROM vocabulary_progress vp
         JOIN vocabulary v ON v.id = vp.vocabulary_id
         WHERE vp.user_id = ? AND vp.status IN ('reviewing', 'mastered')
         GROUP BY v.jlpt_level_id`,
        [userId]
      ),
      queryRows(
        `SELECT k.jlpt_level_id, COUNT(*) AS cnt FROM kanji_progress kp
         JOIN kanji k ON k.id = kp.kanji_id
         WHERE kp.user_id = ? AND kp.status IN ('reviewing', 'mastered')
         GROUP BY k.jlpt_level_id`,
        [userId]
      ),
      queryRows(
        `SELECT g.jlpt_level_id, COUNT(*) AS cnt FROM grammar_progress gp
         JOIN grammar g ON g.id = gp.grammar_id
         WHERE gp.user_id = ? AND gp.status IN ('reviewing', 'mastered')
         GROUP BY g.jlpt_level_id`,
        [userId]
      ),
    ]);
    return { vRows, kRows, gRows };
  },

  findLessons(jlpt: string | null) {
    const params: unknown[] = [];
    const where = jlpt ? 'WHERE jl.code = ?' : '';
    if (jlpt) params.push(jlpt);

    return queryRows(
      `SELECT l.*, jl.code AS jlpt_code, tb.title AS textbook_title,
        (SELECT COUNT(*) FROM vocabulary v WHERE v.lesson_id = l.id) AS vocab_count,
        (SELECT COUNT(*) FROM grammar g WHERE g.lesson_id = l.id) AS grammar_count,
        (SELECT COUNT(*) FROM sentences s WHERE s.lesson_id = l.id) AS sentence_count,
        (SELECT COUNT(*) FROM reading_passages rp WHERE rp.lesson_id = l.id AND rp.is_official = 1) AS reading_count,
        (SELECT COUNT(DISTINCT kv.kanji_id)
         FROM kanji_vocabulary kv JOIN vocabulary v ON v.id = kv.vocabulary_id
         WHERE v.lesson_id = l.id) AS kanji_count
       FROM lessons l
       JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id
       JOIN textbooks tb ON tb.id = l.textbook_id
       ${where}
       ORDER BY jl.sort_order ASC, l.lesson_number ASC`,
      params
    );
  },

  findGrammarByLessonIds(lessonIds: number[]) {
    if (lessonIds.length === 0) return Promise.resolve([]);
    return queryRows(
      `SELECT id, lesson_id, slug, title_ja, meaning_vi
       FROM grammar
       WHERE lesson_id IN (${lessonIds.map(() => '?').join(',')}) AND is_official = 1
       ORDER BY sort_order ASC, id ASC`,
      lessonIds
    );
  },

  findLessonById(lessonId: number) {
    return queryOne(
      `SELECT l.*, jl.code AS jlpt_code, tb.title AS textbook_title
       FROM lessons l
       JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id
       JOIN textbooks tb ON tb.id = l.textbook_id
       WHERE l.id = ?`,
      [lessonId]
    );
  },

  async findLessonContent(lessonId: number, jlptLevelId: number) {
    const [vocabulary, grammarRows, kanjiRows, sentencesRows, readingRows, siblingLessons] = await Promise.all([
      queryRows(
        `SELECT v.id, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet, v.primary_meaning_vi, v.primary_meaning_en,
                wt.code AS word_type_code, wt.name_vi AS word_type_name_vi, wt.parent_category AS word_parent_category,
                vg.code AS verb_group_code, vg.group_number AS verb_group_number, v.transitivity
         FROM vocabulary v
         JOIN word_types wt ON wt.id = v.word_type_id
         LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
         WHERE v.lesson_id = ? AND v.is_official = 1
         ORDER BY v.id ASC`,
        [lessonId]
      ),
      queryRows(
        `SELECT g.id, g.slug, g.title_ja, g.title_romaji, g.meaning_vi, g.summary_vi,
                g.detailed_explanation_vi, g.nuance_vi, g.following_clause_rule_vi, g.exceptions_vi,
                (SELECT COUNT(*) FROM grammar_compatibility gc WHERE gc.grammar_id = g.id) AS rule_count
         FROM grammar g
         WHERE g.lesson_id = ? AND g.is_official = 1
         ORDER BY g.sort_order ASC, g.id ASC`,
        [lessonId]
      ),
      queryRows(
        `SELECT DISTINCT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count, jl.code AS jlpt_code
         FROM kanji k
         JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
         JOIN kanji_vocabulary kv ON kv.kanji_id = k.id
         JOIN vocabulary v ON v.id = kv.vocabulary_id
         WHERE v.lesson_id = ? AND k.is_official = 1
         ORDER BY k.stroke_count ASC, k.id ASC`,
        [lessonId]
      ),
      queryRows(
        `SELECT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi, s.meaning_en, s.grammar_id,
                g.title_ja AS grammar_title_ja
         FROM sentences s
         JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
         LEFT JOIN grammar g ON g.id = s.grammar_id
         WHERE s.lesson_id = ? AND s.is_official = 1
         ORDER BY (s.grammar_id IS NULL) ASC, s.id ASC`,
        [lessonId]
      ),
      queryRows(
        `SELECT rp.id, rp.slug, rp.title_ja, rp.title_vi, rp.text_ja, rp.reading_kana, rp.translation_vi
         FROM reading_passages rp
         WHERE rp.lesson_id = ? AND rp.is_official = 1
         ORDER BY rp.sort_order ASC, rp.id ASC`,
        [lessonId]
      ),
      queryRows(`SELECT id, lesson_number FROM lessons WHERE jlpt_level_id = ? ORDER BY lesson_number ASC`, [
        jlptLevelId,
      ]),
    ]);
    return { vocabulary, grammarRows, kanjiRows, sentencesRows, readingRows, siblingLessons };
  },

  findReadingQuestionsByPassageIds(readingIds: number[]) {
    if (readingIds.length === 0) return Promise.resolve([]);
    return queryRows(
      `SELECT id, passage_id, question_order, question_ja, question_kana, question_vi,
              options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
       FROM reading_passage_questions
       WHERE passage_id IN (${readingIds.map(() => '?').join(',')})
       ORDER BY passage_id ASC, question_order ASC, id ASC`,
      readingIds
    );
  },

  async findLessonGrammarDetails(grammarIds: number[]) {
    if (grammarIds.length === 0) return { patRows: [], ruleRows: [], exRows: [] };
    const placeholders = grammarIds.map(() => '?').join(',');
    const [patRows, ruleRows, exRows] = await Promise.all([
      queryRows(
        `SELECT grammar_id, formula_ja, formula_vi, notes_vi
         FROM grammar_patterns
         WHERE grammar_id IN (${placeholders})
         ORDER BY pattern_order ASC`,
        grammarIds
      ),
      queryRows(
        `SELECT gc.grammar_id, wt.code AS word_type_code, gc.required_conjugation,
                gc.transformation_rule_vi, gc.example_base_ja, gc.example_transformed_ja
         FROM grammar_compatibility gc
         JOIN word_types wt ON wt.id = gc.word_type_id
         WHERE gc.grammar_id IN (${placeholders})
         ORDER BY gc.id ASC`,
        grammarIds
      ),
      queryRows(
        `SELECT ge.grammar_id, ge.conjugated_segment_ja, ge.explanation_vi,
                s.text_ja, s.reading_kana, s.meaning_vi
         FROM grammar_examples ge
         JOIN sentences s ON s.id = ge.sentence_id
         JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
         WHERE ge.grammar_id IN (${placeholders})
         ORDER BY ge.sort_order ASC`,
        grammarIds
      ),
    ]);
    return { patRows, ruleRows, exRows };
  },

  async findMetadata() {
    const [topics, wordTypes, verbGroups, dataSources, chibiRows, configRows] = await Promise.all([
      queryRows('SELECT * FROM topics ORDER BY sort_order ASC'),
      queryRows('SELECT * FROM word_types ORDER BY id ASC'),
      queryRows('SELECT * FROM verb_groups ORDER BY group_number ASC'),
      queryRows(
        'SELECT code, name, source_type, license_name, license_url, source_url, version, attribution_text FROM data_sources ORDER BY id ASC'
      ),
      queryRows(
        'SELECT item_code, category, name_vi, role_vi, description_vi, unlock_xp, badge_color FROM chibi_items WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
      ).catch(() => []),
      queryRows(
        'SELECT config_key, category, label_vi, value_text, value_json FROM system_configs WHERE is_public = 1 ORDER BY id ASC'
      ).catch(() => []),
    ]);
    return { topics, wordTypes, verbGroups, dataSources, chibiRows, configRows };
  },
};
