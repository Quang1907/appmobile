import {
  filterCompatibleVocabulary,
  validateGrammarVocabExercise,
  type ConjugationFormCode,
  type GrammarCompatibilityRule,
  type GrammarItem,
  type JlptCode,
  type Transitivity,
  type VerbGroupCode,
  type VocabularyItem,
  type WordParentCategory,
  type WordTypeCode,
} from '@sakura/shared';
import { Router } from 'express';
import { z } from 'zod';
import { executeSql, queryOne, queryRows } from '../db/pool.js';
import { optionalAuth } from '../middleware/auth.js';
import { recordSkillAttempt } from '../services/progressService.js';

export const grammarRouter = Router();

async function loadGrammarFull(grammarId: number): Promise<GrammarItem | null> {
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
}

async function loadVocabPool(filters?: {
  jlpt?: string;
  lessonId?: number;
  lessonFrom?: number;
  lessonTo?: number;
  vocabularyId?: number;
  wordTypeCodes?: string[];
  compatibilityRules?: Array<{ wordTypeCode: string; requiredTag?: string | null }>;
  excludeAffixes?: boolean;
  limit?: number;
}): Promise<VocabularyItem[]> {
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
      const list = tagMap.get(vid) ?? [];
      list.push(String(tr.tag));
      tagMap.set(vid, list);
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
}

grammarRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const { jlpt, lessonId, search } = req.query;
    const conds: string[] = ['g.is_official = 1'];
    const params: unknown[] = [];

    if (typeof jlpt === 'string' && jlpt !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(jlpt.toUpperCase())) {
      conds.push('jl.code = ?');
      params.push(jlpt.toUpperCase());
    }
    if (typeof lessonId === 'string' && /^\d+$/.test(lessonId)) {
      conds.push('g.lesson_id = ?');
      params.push(Number(lessonId));
    }
    if (typeof search === 'string' && search.trim().length > 0) {
      const like = `%${search.trim()}%`;
      conds.push('(g.title_ja LIKE ? OR g.title_romaji LIKE ? OR g.meaning_vi LIKE ? OR g.meaning_en LIKE ? OR g.summary_vi LIKE ?)');
      params.push(like, like, like, like, like);
    }

    const userId = req.user?.id ?? 0;
    const rows = await queryRows(
      `SELECT g.id, g.slug, g.title_ja, g.title_romaji, g.meaning_vi, g.meaning_en, g.summary_vi,
              g.nuance_vi, g.exceptions_vi,
              jl.code AS jlpt_code, ls.id AS lesson_id, ls.lesson_number, ls.title_vi AS lesson_title_vi,
              (SELECT COUNT(*) FROM grammar_compatibility gc WHERE gc.grammar_id = g.id) AS rule_count,
              COALESCE(gp.status, 'new') AS study_status,
              COALESCE(gp.sentences_built, 0) AS sentences_built
       FROM grammar g
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = g.lesson_id
       LEFT JOIN grammar_progress gp ON gp.grammar_id = g.id AND gp.user_id = ?
       WHERE ${conds.join(' AND ')}
       ORDER BY jl.sort_order ASC, COALESCE(ls.lesson_number, 999) ASC, g.sort_order ASC, g.id ASC`,
      [userId, ...params]
    );

    res.json({
      total: rows.length,
      items: rows.map((r) => ({
        id: Number(r.id),
        slug: r.slug,
        titleJa: r.title_ja,
        titleRomaji: r.title_romaji,
        meaningVi: r.meaning_vi,
        meaningEn: r.meaning_en,
        summaryVi: r.summary_vi,
        nuanceVi: r.nuance_vi ? String(r.nuance_vi) : null,
        exceptionsVi: r.exceptions_vi ? String(r.exceptions_vi) : null,
        jlptCode: r.jlpt_code,
        lessonId: r.lesson_id ? Number(r.lesson_id) : null,
        lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
        lessonTitleVi: r.lesson_title_vi,
        ruleCount: Number(r.rule_count),
        studyStatus: r.study_status,
        sentencesBuilt: Number(r.sentences_built),
      })),
    });
  } catch (err) {
    next(err);
  }
});

grammarRouter.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const grammar = await loadGrammarFull(id);
    if (!grammar) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy mẫu ngữ pháp.' });
      return;
    }

    const [examples, provenance, progress] = await Promise.all([
      queryRows(
        `SELECT ge.id, ge.conjugated_segment_ja, ge.explanation_vi, ge.target_vocabulary_id,
                s.id AS sentence_id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi, s.meaning_en
         FROM grammar_examples ge
         JOIN sentences s ON s.id = ge.sentence_id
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
      req.user
        ? queryOne('SELECT * FROM grammar_progress WHERE user_id = ? AND grammar_id = ?', [req.user.id, id])
        : Promise.resolve(null),
    ]);

    // Fetch sentence tokens for each example
    const enrichedExamples = await Promise.all(
      examples.map(async (ex) => {
        const tokens = await queryRows(
          'SELECT token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target FROM sentence_words WHERE sentence_id = ? ORDER BY token_order ASC',
          [ex.sentence_id]
        );
        return {
          id: Number(ex.id),
          sentenceId: Number(ex.sentence_id),
          textJa: ex.text_ja,
          readingKana: ex.reading_kana,
          romaji: ex.romaji,
          meaningVi: ex.meaning_vi,
          meaningEn: ex.meaning_en,
          conjugatedSegmentJa: ex.conjugated_segment_ja,
          explanationVi: ex.explanation_vi,
          targetVocabularyId: ex.target_vocabulary_id ? Number(ex.target_vocabulary_id) : null,
          tokens,
        };
      })
    );

    res.json({
      grammar,
      examples: enrichedExamples,
      provenance,
      progress: progress
        ? {
            status: progress.status,
            correctCount: Number(progress.correct_count),
            wrongCount: Number(progress.wrong_count),
            sentencesBuilt: Number(progress.sentences_built),
            streak: Number(progress.streak),
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * CORE SAKURA JAPANESE ENGINE ENDPOINT:
 * Returns strictly compatible vocabulary items for a grammar point using real compatibility rules!
 */
grammarRouter.get('/:id/compatible-vocabulary', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const grammar = await loadGrammarFull(id);
    if (!grammar) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy mẫu ngữ pháp.' });
      return;
    }

    const jlptFilter = typeof req.query.jlpt === 'string' ? req.query.jlpt.toUpperCase() : undefined;
    const lessonFilter = typeof req.query.lessonId === 'string' && /^\d+$/.test(req.query.lessonId)
      ? Number(req.query.lessonId)
      : undefined;
    const lessonFrom = typeof req.query.lessonFrom === 'string' && /^\d+$/.test(req.query.lessonFrom)
      ? Number(req.query.lessonFrom)
      : undefined;
    const lessonTo = typeof req.query.lessonTo === 'string' && /^\d+$/.test(req.query.lessonTo)
      ? Number(req.query.lessonTo)
      : undefined;

    const limitNum = Math.min(250, Math.max(10, parseInt(String(req.query.limit ?? '120'), 10) || 120));

    const pool = await loadVocabPool({
      jlpt: jlptFilter,
      lessonId: lessonFilter,
      lessonFrom,
      lessonTo,
      compatibilityRules: grammar.compatibilityRules.map((r) => ({
        wordTypeCode: r.wordTypeCode,
        requiredTag: r.requiredTag,
      })),
      excludeAffixes: true,
      limit: 2500,
    });
    const compatibleAll = filterCompatibleVocabulary(grammar, pool);
    const compatible = compatibleAll.slice(0, limitNum);

    res.json({
      grammarId: grammar.id,
      grammarTitleJa: grammar.titleJa,
      grammarMeaningVi: grammar.meaningVi,
      totalCompatible: compatibleAll.length,
      rulesSummary: grammar.compatibilityRules.map((r) => ({
        id: r.id,
        wordTypeCode: r.wordTypeCode,
        verbGroupCode: r.verbGroupCode,
        requiredConjugation: r.requiredConjugation,
        suffixJa: r.suffixJa,
        requiredTag: r.requiredTag,
        transformationRuleVi: r.transformationRuleVi,
        followingClauseHintVi: r.followingClauseHintVi,
      })),
      items: compatible.map((c) => ({
        vocabulary: c.vocabulary,
        rule: c.rule,
        expectedConjugatedKanji: c.expectedConjugatedKanji,
        expectedConjugatedKana: c.expectedConjugatedKana,
        expectedSegmentKanji: c.expectedSegmentKanji,
        expectedSegmentKana: c.expectedSegmentKana,
      })),
    });
  } catch (err) {
    next(err);
  }
});

const CheckExerciseSchema = z
  .object({
    vocabularyId: z.number().int().positive(),
    userConjugatedInput: z.string().optional().default(''),
    userFullSentence: z.string().optional(),
    responseTimeMs: z.number().int().min(0).optional().default(0),
  })
  .refine(
    (data) => data.userConjugatedInput.trim().length > 0 || (data.userFullSentence?.trim().length ?? 0) > 0,
    { message: 'Vui lòng nhập cụm ngữ pháp hoặc tự đặt câu hoàn chỉnh.' }
  );

/**
 * CORE SAKURA JAPANESE EXERCISE CHECKER:
 * Checks conjugation accuracy, verb group, grammar compatibility & natural sentence completion!
 */
grammarRouter.post('/:id/check-exercise', optionalAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = CheckExerciseSchema.parse(req.body);
    const grammar = await loadGrammarFull(id);
    if (!grammar) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy mẫu ngữ pháp.' });
      return;
    }

    const vocabList = await loadVocabPool({ vocabularyId: body.vocabularyId, limit: 1 });
    const vocab = vocabList[0];
    if (!vocab) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy từ vựng.' });
      return;
    }

    const matched = filterCompatibleVocabulary(grammar, [vocab])[0];
    if (!matched) {
      res.status(400).json({
        error: 'INCOMPATIBLE_VOCABULARY',
        message: `Từ "${vocab.kanji || vocab.hiragana}" (${vocab.wordTypeNameVi}) không tương thích với quy tắc của mẫu ngữ pháp "${grammar.titleJa}".`,
      });
      return;
    }

    const result = validateGrammarVocabExercise({
      grammar,
      rule: matched.rule,
      vocabulary: vocab,
      userConjugatedInput: body.userConjugatedInput,
      userFullSentence: body.userFullSentence,
    });

    let xpEarned = 0;
    if (req.user) {
      const gRow = await queryOne('SELECT jlpt_level_id FROM grammar WHERE id = ?', [id]);
      await executeSql(
        `INSERT INTO quiz_results (user_id, skill_domain, related_entity_id, user_answer, expected_answer, is_correct, score, response_time_ms, feedback_vi)
         VALUES (?, 'grammar', ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          id,
          body.userFullSentence ? `${body.userConjugatedInput} | ${body.userFullSentence}` : body.userConjugatedInput,
          result.expectedSegmentKanji,
          result.overallPassed ? 1 : 0,
          result.overallPassed ? 100 : result.isConjugationCorrect ? 60 : 0,
          body.responseTimeMs,
          result.feedbackVi.join(' '),
        ]
      );

      const gOutcome = await recordSkillAttempt({
        userId: req.user.id,
        skillDomain: 'grammar',
        itemId: id,
        jlptLevelId: gRow ? Number(gRow.jlpt_level_id) : null,
        isCorrect: result.overallPassed,
        quality: result.overallPassed ? 5 : result.isConjugationCorrect ? 3 : 1,
        activityType: 'grammar_vocab_combine',
        metadata: { vocabularyId: vocab.id, grammarSlug: grammar.slug },
      });

      await recordSkillAttempt({
        userId: req.user.id,
        skillDomain: 'conjugation',
        itemId: vocab.id,
        jlptLevelId: gRow ? Number(gRow.jlpt_level_id) : null,
        isCorrect: result.isConjugationCorrect,
        quality: result.isConjugationCorrect ? 4 : 1,
        activityType: 'grammar_conjugation',
        metadata: { requiredForm: matched.rule.requiredConjugation },
      });

      xpEarned = gOutcome.xpEarned;
    }

    res.json({ result, xpEarned });
  } catch (err) {
    next(err);
  }
});
