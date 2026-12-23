import type {
  ConjugationFormCode,
  GrammarCompatibilityRule,
  GrammarItem,
  JlptCode,
  Transitivity,
  VerbGroupCode,
  VocabularyItem,
  WordParentCategory,
  WordTypeCode,
} from '@sakura/shared';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';
import type { VocabPoolFilters } from './grammar.types.js';

export const grammarRepository = {
  async findFullById(grammarId: number): Promise<GrammarItem | null> {
    const row = await queryOne(
      `SELECT g.*, jl.code AS jlpt_code, ls.lesson_number
       FROM grammar g
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = g.lesson_id
       WHERE g.id = ?`,
      [grammarId]
    );
    if (!row) return null;

    const [patterns, rules] = await Promise.all([
      queryRows('SELECT * FROM grammar_patterns WHERE grammar_id = ? ORDER BY pattern_order ASC', [grammarId]),
      queryRows(
        `SELECT gc.*, wt.code AS word_type_code, vg.code AS verb_group_code
         FROM grammar_compatibility gc
         JOIN word_types wt ON wt.id = gc.word_type_id
         LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id
         WHERE gc.grammar_id = ?
         ORDER BY gc.id ASC`,
        [grammarId]
      ),
    ]);

    return {
      id: Number(row.id),
      slug: String(row.slug),
      titleJa: String(row.title_ja),
      titleRomaji: String(row.title_romaji),
      meaningVi: String(row.meaning_vi),
      meaningEn: String(row.meaning_en),
      jlptCode: row.jlpt_code as JlptCode,
      lessonId: row.lesson_id ? Number(row.lesson_id) : null,
      lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
      summaryVi: String(row.summary_vi),
      detailedExplanationVi: String(row.detailed_explanation_vi),
      nuanceVi: row.nuance_vi ? String(row.nuance_vi) : null,
      followingClauseRuleVi: String(row.following_clause_rule_vi),
      exceptionsVi: row.exceptions_vi ? String(row.exceptions_vi) : null,
      patterns: patterns.map((p) => ({
        id: Number(p.id),
        patternOrder: Number(p.pattern_order),
        formulaJa: String(p.formula_ja),
        formulaVi: String(p.formula_vi),
        connectorJa: String(p.connector_ja),
        connectorKana: String(p.connector_kana),
        notesVi: p.notes_vi ? String(p.notes_vi) : null,
      })),
      compatibilityRules: rules.map(
        (r): GrammarCompatibilityRule => ({
          id: Number(r.id),
          grammarId: Number(r.grammar_id),
          patternId: r.pattern_id ? Number(r.pattern_id) : null,
          wordTypeCode: r.word_type_code as WordTypeCode,
          verbGroupCode: (r.verb_group_code as VerbGroupCode) ?? null,
          requiredConjugation: r.required_conjugation as ConjugationFormCode,
          prefixJa: String(r.prefix_ja ?? ''),
          suffixJa: String(r.suffix_ja ?? ''),
          suffixKana: String(r.suffix_kana ?? ''),
          requiredTag: r.required_tag ? String(r.required_tag) : null,
          excludedTag: r.excluded_tag ? String(r.excluded_tag) : null,
          transitivityFilter: (r.transitivity_filter as 'any' | 'transitive' | 'intransitive') ?? 'any',
          followingClauseType: String(r.following_clause_type),
          followingClauseHintVi: String(r.following_clause_hint_vi),
          transformationRuleVi: String(r.transformation_rule_vi),
          exceptionNotesVi: r.exception_notes_vi ? String(r.exception_notes_vi) : null,
          exampleBaseJa: r.example_base_ja ? String(r.example_base_ja) : null,
          exampleTransformedJa: r.example_transformed_ja ? String(r.example_transformed_ja) : null,
        })
      ),
    };
  },

  async findVocabPool(filters?: VocabPoolFilters): Promise<VocabularyItem[]> {
    const conds: string[] = ['v.is_official = 1'];
    const params: unknown[] = [];

    if (filters?.excludeAffixes) {
      conds.push(
        `v.hiragana NOT LIKE '~%' AND v.hiragana NOT LIKE '～%' AND v.hiragana NOT LIKE '〜%'
         AND v.hiragana NOT LIKE '%~' AND v.hiragana NOT LIKE '%～' AND v.hiragana NOT LIKE '%〜'
         AND v.hiragana NOT LIKE '-%' AND v.hiragana NOT LIKE '%-'
         AND v.hiragana NOT LIKE '(%' AND v.hiragana NOT LIKE '（%'
         AND v.hiragana NOT LIKE '・%' AND v.hiragana NOT LIKE '…%' AND v.hiragana NOT LIKE '%…'
         AND v.hiragana NOT LIKE '%;%' AND v.hiragana NOT LIKE '%；%'
         AND (v.kanji IS NULL OR (
           v.kanji NOT LIKE '~%' AND v.kanji NOT LIKE '～%' AND v.kanji NOT LIKE '〜%'
           AND v.kanji NOT LIKE '%~' AND v.kanji NOT LIKE '%～' AND v.kanji NOT LIKE '%〜'
           AND v.kanji NOT LIKE '-%' AND v.kanji NOT LIKE '%-'
           AND v.kanji NOT LIKE '(%' AND v.kanji NOT LIKE '（%'
           AND v.kanji NOT LIKE '…%' AND v.kanji NOT LIKE '%…'
         ))`
      );
    }

    if (filters?.vocabularyId) {
      conds.push('v.id = ?');
      params.push(filters.vocabularyId);
    }
    if (filters?.jlpt && filters.jlpt !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(filters.jlpt)) {
      conds.push('jl.code = ?');
      params.push(filters.jlpt);
    }
    if (filters?.lessonId) {
      conds.push('v.lesson_id = ?');
      params.push(filters.lessonId);
    }
    if (filters?.lessonFrom) {
      conds.push('ls.lesson_number >= ?');
      params.push(filters.lessonFrom);
    }
    if (filters?.lessonTo) {
      conds.push('ls.lesson_number <= ?');
      params.push(filters.lessonTo);
    }
    if (filters?.compatibilityRules && filters.compatibilityRules.length > 0) {
      const ruleClauses: string[] = [];
      for (const rule of filters.compatibilityRules) {
        if (rule.requiredTag) {
          ruleClauses.push(
            '(wt.code = ? AND EXISTS (SELECT 1 FROM vocabulary_tags vt WHERE vt.vocabulary_id = v.id AND vt.tag = ?))'
          );
          params.push(rule.wordTypeCode, rule.requiredTag);
        } else {
          ruleClauses.push('wt.code = ?');
          params.push(rule.wordTypeCode);
        }
      }
      conds.push(`(${ruleClauses.join(' OR ')})`);
    } else if (filters?.wordTypeCodes && filters.wordTypeCodes.length > 0) {
      conds.push(`wt.code IN (${filters.wordTypeCodes.map(() => '?').join(',')})`);
      params.push(...filters.wordTypeCodes);
    }

    const limitClause = filters?.limit ? `LIMIT ${Math.min(3000, Math.max(1, filters.limit))}` : '';

    const rows = await queryRows(
      `SELECT v.id, v.canonical_key, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet,
              v.primary_meaning_vi, v.primary_meaning_en, v.transitivity, v.usage_note_vi,
              jl.code AS jlpt_code, v.lesson_id, ls.lesson_number,
              wt.code AS word_type_code, wt.parent_category AS word_parent_category, wt.name_vi AS word_type_name_vi,
              vg.code AS verb_group_code, vg.group_number AS verb_group_number
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       LEFT JOIN lessons ls ON ls.id = v.lesson_id
       WHERE ${conds.join(' AND ')}
       ORDER BY v.id ASC
       ${limitClause}`,
      params
    );

    const ids = rows.map((r) => Number(r.id));
    const tagMap = new Map<number, string[]>();
    if (ids.length > 0) {
      const tagRows = await queryRows(
        `SELECT vocabulary_id, tag FROM vocabulary_tags WHERE vocabulary_id IN (${ids.map(() => '?').join(',')})`,
        ids
      );
      for (const tr of tagRows) {
        const vid = Number(tr.vocabulary_id);
        const list = tagMap.get(vid);
        if (list) list.push(String(tr.tag));
        else tagMap.set(vid, [String(tr.tag)]);
      }
    }

    return rows.map((r) => ({
      id: Number(r.id),
      canonicalKey: String(r.canonical_key),
      kanji: r.kanji ? String(r.kanji) : null,
      hiragana: String(r.hiragana),
      katakana: r.katakana ? String(r.katakana) : null,
      romaji: String(r.romaji),
      hanViet: r.han_viet ? String(r.han_viet) : null,
      primaryMeaningVi: String(r.primary_meaning_vi),
      primaryMeaningEn: String(r.primary_meaning_en),
      wordTypeCode: r.word_type_code as WordTypeCode,
      wordTypeNameVi: String(r.word_type_name_vi),
      wordParentCategory: r.word_parent_category as WordParentCategory,
      verbGroupCode: (r.verb_group_code as VerbGroupCode) ?? null,
      verbGroupNumber: r.verb_group_number ? Number(r.verb_group_number) : null,
      transitivity: r.transitivity as Transitivity,
      jlptCode: r.jlpt_code as JlptCode,
      lessonId: r.lesson_id ? Number(r.lesson_id) : null,
      lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
      usageNoteVi: r.usage_note_vi ? String(r.usage_note_vi) : null,
      tags: tagMap.get(Number(r.id)) ?? [],
    }));
  },

  findList(whereSql: string, userId: number, params: unknown[]) {
    return queryRows(
      `SELECT g.id, g.slug, g.title_ja, g.title_romaji, g.meaning_vi, g.meaning_en, g.summary_vi,
              g.nuance_vi, g.exceptions_vi,
              jl.code AS jlpt_code, ls.id AS lesson_id, ls.lesson_number, ls.title_vi AS lesson_title_vi,
              (SELECT COUNT(*) FROM grammar_compatibility gc WHERE gc.grammar_id = g.id) AS rule_count,
              (SELECT GROUP_CONCAT(DISTINCT wt.code) FROM grammar_compatibility gc2 JOIN word_types wt ON wt.id = gc2.word_type_id WHERE gc2.grammar_id = g.id) AS accepted_word_types,
              COALESCE(gp.status, 'new') AS study_status,
              COALESCE(gp.sentences_built, 0) AS sentences_built
       FROM grammar g
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = g.lesson_id
       LEFT JOIN grammar_progress gp ON gp.grammar_id = g.id AND gp.user_id = ?
       WHERE ${whereSql}
       ORDER BY jl.sort_order ASC, COALESCE(ls.lesson_number, 999) ASC, g.sort_order ASC, g.id ASC`,
      [userId, ...params]
    );
  },

  async findDetailRelations(id: number, userId: number | null) {
    const [examples, provenance, progress, richExamples, commonMistakes] = await Promise.all([
      queryRows(
        `SELECT ge.id, ge.conjugated_segment_ja, ge.explanation_vi, ge.target_vocabulary_id,
                s.id AS sentence_id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi, s.meaning_en
         FROM grammar_examples ge
         JOIN sentences s ON s.id = ge.sentence_id
         JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
         WHERE ge.grammar_id = ?
         ORDER BY ge.sort_order ASC`,
        [id]
      ),
      queryRows(
        `SELECT ds.code, ds.name, ds.license_name
         FROM data_provenance dp JOIN data_sources ds ON ds.id = dp.source_id
         WHERE dp.entity_type = 'grammar' AND dp.entity_id = ?`,
        [id]
      ),
      userId
        ? queryOne('SELECT * FROM grammar_progress WHERE user_id = ? AND grammar_id = ?', [userId, id])
        : Promise.resolve(null),
      queryRows(
        `SELECT example_order, source_sentence_id, sentence_ja, sentence_hira, meaning_vi,
                grammar_sense_used, vocab_explanation, particle_explanation,
                real_context, real_context_label_vi, naturalness_reason, audit_status, quality_score
         FROM grammar_rich_examples
         WHERE grammar_id = ? AND audit_status = 'VERIFIED'
         ORDER BY example_order ASC`,
        [id]
      ).catch(() => []),
      queryRows(
        `SELECT mistake_order, wrong_sentence_ja, error_category, error_category_label_vi,
                reason_vi, corrected_sentence_ja, why_better_vi
         FROM grammar_common_mistakes
         WHERE grammar_id = ?
         ORDER BY mistake_order ASC`,
        [id]
      ).catch(() => []),
    ]);

    // Batch fetch tokens in 1 query with O(N) Map instead of N+1 queries
    const sentenceIds = examples.map((e) => Number(e.sentence_id));
    const tokenRows = sentenceIds.length
      ? await queryRows(
          `SELECT sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target
           FROM sentence_words
           WHERE sentence_id IN (${sentenceIds.map(() => '?').join(',')})
           ORDER BY sentence_id ASC, token_order ASC`,
          sentenceIds
        )
      : [];

    return { examples, tokenRows, provenance, progress, richExamples, commonMistakes };
  },

  findJlptLevelId(grammarId: number) {
    return queryOne('SELECT jlpt_level_id FROM grammar WHERE id = ?', [grammarId]);
  },

  insertQuizResult(params: {
    userId: number;
    grammarId: number;
    userAnswer: string;
    expectedAnswer: string;
    isCorrect: boolean;
    score: number;
    responseTimeMs: number;
    feedbackVi: string;
  }) {
    return executeSql(
      `INSERT INTO quiz_results (user_id, skill_domain, related_entity_id, user_answer, expected_answer, is_correct, score, response_time_ms, feedback_vi)
       VALUES (?, 'grammar', ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.userId,
        params.grammarId,
        params.userAnswer,
        params.expectedAnswer,
        params.isCorrect ? 1 : 0,
        params.score,
        params.responseTimeMs,
        params.feedbackVi,
      ]
    );
  },
};
