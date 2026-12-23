import { queryOne, queryRows } from '../../db/pool.js';

export const offlineRepository = {
  findAllPackages() {
    return queryRows('SELECT * FROM offline_packages ORDER BY id ASC');
  },

  findPackageByJlptCode(jlptCode: string) {
    return queryOne('SELECT * FROM offline_packages WHERE jlpt_code = ?', [jlptCode]);
  },

  findJlptLevelIdByCode(jlptCode: string) {
    return queryOne('SELECT id FROM jlpt_levels WHERE code = ?', [jlptCode]);
  },

  async findCoreEntitiesByJlptId(jlptId: number) {
    const [lessons, vocabulary, kanji, radicals, grammar, sentences, readingPassages] = await Promise.all([
      queryRows('SELECT * FROM lessons WHERE jlpt_level_id = ? ORDER BY lesson_number ASC', [jlptId]),
      queryRows(
        `SELECT v.id, v.canonical_key, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet,
                v.primary_meaning_vi, v.primary_meaning_en, v.transitivity, v.usage_note_vi, v.lesson_id,
                wt.code AS word_type_code, wt.parent_category AS word_parent_category, wt.name_vi AS word_type_name_vi,
                vg.code AS verb_group_code
         FROM vocabulary v
         JOIN word_types wt ON wt.id = v.word_type_id
         LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
         WHERE v.jlpt_level_id = ?`,
        [jlptId]
      ),
      queryRows('SELECT * FROM kanji WHERE jlpt_level_id = ?', [jlptId]),
      queryRows('SELECT * FROM radicals ORDER BY stroke_count ASC, radical_number ASC'),
      queryRows('SELECT * FROM grammar WHERE jlpt_level_id = ? ORDER BY sort_order ASC', [jlptId]),
      queryRows(
        `SELECT s.* FROM sentences s
         JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
         WHERE s.jlpt_level_id = ?`,
        [jlptId]
      ),
      queryRows('SELECT * FROM reading_passages WHERE jlpt_level_id = ? ORDER BY sort_order ASC, id ASC', [jlptId]),
    ]);

    return { lessons, vocabulary, kanji, radicals, grammar, sentences, readingPassages };
  },

  async findChildRelations(ids: {
    vocabIds: number[];
    kanjiIds: number[];
    grammarIds: number[];
    passageIds: number[];
  }) {
    const { vocabIds, kanjiIds, grammarIds, passageIds } = ids;
    const [vocabTags, kanjiReadings, kanjiStrokes, grammarPatterns, grammarRules, readingQuestions] = await Promise.all([
      vocabIds.length
        ? queryRows(
            `SELECT vocabulary_id, tag FROM vocabulary_tags WHERE vocabulary_id IN (${vocabIds.map(() => '?').join(',')})`,
            vocabIds
          )
        : Promise.resolve([]),
      kanjiIds.length
        ? queryRows(
            `SELECT kanji_id, reading_type, reading_kana, reading_romaji FROM kanji_readings WHERE kanji_id IN (${kanjiIds.map(() => '?').join(',')})`,
            kanjiIds
          )
        : Promise.resolve([]),
      kanjiIds.length
        ? queryRows(
            `SELECT kanji_id, stroke_number, svg_path, stroke_type, start_x, start_y, label_x, label_y FROM kanji_strokes WHERE kanji_id IN (${kanjiIds.map(() => '?').join(',')}) ORDER BY kanji_id, stroke_number`,
            kanjiIds
          )
        : Promise.resolve([]),
      grammarIds.length
        ? queryRows(
            `SELECT * FROM grammar_patterns WHERE grammar_id IN (${grammarIds.map(() => '?').join(',')}) ORDER BY grammar_id, pattern_order`,
            grammarIds
          )
        : Promise.resolve([]),
      grammarIds.length
        ? queryRows(
            `SELECT gc.*, wt.code AS word_type_code, vg.code AS verb_group_code
             FROM grammar_compatibility gc
             JOIN word_types wt ON wt.id = gc.word_type_id
             LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id
             WHERE gc.grammar_id IN (${grammarIds.map(() => '?').join(',')})`,
            grammarIds
          )
        : Promise.resolve([]),
      passageIds.length
        ? queryRows(
            `SELECT * FROM reading_passage_questions WHERE passage_id IN (${passageIds.map(() => '?').join(',')}) ORDER BY passage_id, question_order`,
            passageIds
          )
        : Promise.resolve([]),
    ]);

    return { vocabTags, kanjiReadings, kanjiStrokes, grammarPatterns, grammarRules, readingQuestions };
  },
};
