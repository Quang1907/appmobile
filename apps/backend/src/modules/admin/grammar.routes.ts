import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { kanaToRomaji } from '@sakura/shared';
import type { ResultSetHeader } from 'mysql2/promise';
import { executeSql, pool, queryOne, queryRows } from '../../db/pool.js';
import { markCombinationsStale } from '../ai/grammarVocabQc.service.js';
import { markAffectedSentencesStale } from '../ai/sentenceValidation.service.js';

export const adminGrammarRouter = Router();
export const adminSentencesRouter = Router();

const optNullableStr = (max: number) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : String(v).trim()),
    z.string().max(max).nullable()
  );

const optDefaultStr = (max: number, fallback = '') =>
  z.preprocess(
    (v) => (v === null || v === undefined || v === '' ? fallback : String(v).trim()),
    z.string().max(max)
  );

const optNullablePosInt = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
  z.number().int().positive().nullable()
);

function fmtDt(val: unknown): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(String(val));
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

// ============================================================================
// GRAMMAR FULL CRUD (with patterns, compatibility rules & examples)
// ============================================================================
const patternInputSchema = z.object({
  patternOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(30).optional()
  ),
  formulaJa: z.string().trim().min(1).max(200),
  formulaVi: z.string().trim().min(1).max(255),
  connectorJa: optDefaultStr(80, ''),
  connectorKana: optDefaultStr(80, ''),
  notesVi: optNullableStr(500).optional(),
});

const compatibilityRuleInputSchema = z.object({
  patternOrder: optNullablePosInt.optional(),
  wordTypeId: z.coerce.number().int().positive(),
  verbGroupId: optNullablePosInt.optional(),
  requiredConjugation: z.string().trim().min(1).max(40),
  prefixJa: optDefaultStr(40, ''),
  suffixJa: optDefaultStr(80, ''),
  suffixKana: optDefaultStr(80, ''),
  requiredTag: optNullableStr(64).optional(),
  excludedTag: optNullableStr(64).optional(),
  transitivityFilter: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 'any' : v),
    z.enum(['any', 'transitive', 'intransitive'])
  ),
  followingClauseType: optDefaultStr(64, 'action_clause'),
  followingClauseHintVi: z.string().trim().min(1).max(300),
  transformationRuleVi: z.string().trim().min(1).max(400),
  exceptionNotesVi: optNullableStr(400).optional(),
  exampleBaseJa: optNullableStr(80).optional(),
  exampleTransformedJa: optNullableStr(120).optional(),
});

const grammarExampleInputSchema = z.object({
  patternOrder: optNullablePosInt.optional(),
  sentenceId: z.coerce.number().int().positive(),
  targetVocabularyId: optNullablePosInt.optional(),
  conjugatedSegmentJa: z.string().trim().min(1).max(120),
  explanationVi: z.string().trim().min(1).max(2000),
  sortOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(50).optional()
  ),
});

const grammarUpsertSchema = z.object({
  slug: z.string().trim().min(1).max(96),
  titleJa: z.string().trim().min(1).max(200),
  titleRomaji: z.string().trim().min(1).max(200),
  meaningVi: z.string().trim().min(1).max(300),
  meaningEn: optDefaultStr(300, ''),
  jlptLevelId: z.coerce.number().int().positive(),
  lessonId: optNullablePosInt.optional(),
  audioAssetId: optNullablePosInt.optional(),
  summaryVi: z.string().trim().min(1),
  detailedExplanationVi: z.string().trim().min(1),
  nuanceVi: optNullableStr(4000).optional(),
  followingClauseRuleVi: z.string().trim().min(1),
  exceptionsVi: optNullableStr(4000).optional(),
  sortOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 1 : Number(v)),
    z.number().int().min(1).default(1)
  ),
  isOfficial: z.boolean().default(true),
  patterns: z.array(patternInputSchema).optional(),
  compatibilityRules: z.array(compatibilityRuleInputSchema).optional(),
  examples: z.array(grammarExampleInputSchema).optional(),
});

async function loadGrammarAdminDetail(id: number) {
  const row = await queryOne(
    `SELECT g.*, jl.code AS jlpt_code, ls.lesson_number, ls.title_vi AS lesson_title_vi
     FROM grammar g
     JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
     LEFT JOIN lessons ls ON ls.id = g.lesson_id
     WHERE g.id = ?`,
    [id]
  );
  if (!row) return null;

  const [patterns, rules, examples] = await Promise.all([
    queryRows(
      'SELECT id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana, notes_vi FROM grammar_patterns WHERE grammar_id = ? ORDER BY pattern_order ASC',
      [id]
    ),
    queryRows(
      `SELECT gc.*, gp.pattern_order, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi,
              vg.code AS verb_group_code, vg.name_vi AS verb_group_name_vi
       FROM grammar_compatibility gc
       LEFT JOIN grammar_patterns gp ON gp.id = gc.pattern_id
       JOIN word_types wt ON wt.id = gc.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id
       WHERE gc.grammar_id = ? ORDER BY gc.id ASC`,
      [id]
    ),
    queryRows(
      `SELECT ge.id, ge.pattern_id, gp.pattern_order, ge.sentence_id, ge.target_vocabulary_id,
              ge.conjugated_segment_ja, ge.explanation_vi, ge.sort_order,
              s.text_ja, s.meaning_vi
       FROM grammar_examples ge
       LEFT JOIN grammar_patterns gp ON gp.id = ge.pattern_id
       JOIN sentences s ON s.id = ge.sentence_id
       WHERE ge.grammar_id = ? ORDER BY ge.sort_order ASC`,
      [id]
    ),
  ]);

  return {
    id: Number(row.id),
    slug: String(row.slug),
    titleJa: String(row.title_ja),
    titleRomaji: String(row.title_romaji),
    meaningVi: String(row.meaning_vi),
    meaningEn: String(row.meaning_en),
    jlptLevelId: Number(row.jlpt_level_id),
    jlptCode: String(row.jlpt_code),
    lessonId: row.lesson_id ? Number(row.lesson_id) : null,
    lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
    lessonTitleVi: row.lesson_title_vi ? String(row.lesson_title_vi) : null,
    audioAssetId: row.audio_asset_id ? Number(row.audio_asset_id) : null,
    summaryVi: String(row.summary_vi),
    detailedExplanationVi: String(row.detailed_explanation_vi),
    nuanceVi: row.nuance_vi ? String(row.nuance_vi) : null,
    followingClauseRuleVi: String(row.following_clause_rule_vi),
    exceptionsVi: row.exceptions_vi ? String(row.exceptions_vi) : null,
    sortOrder: Number(row.sort_order),
    isOfficial: Boolean(row.is_official),
    createdAt: fmtDt(row.created_at),
    updatedAt: fmtDt(row.updated_at),
    patterns: patterns.map((p) => ({
      id: Number(p.id),
      patternOrder: Number(p.pattern_order),
      formulaJa: String(p.formula_ja),
      formulaVi: String(p.formula_vi),
      connectorJa: String(p.connector_ja),
      connectorKana: String(p.connector_kana),
      notesVi: p.notes_vi ? String(p.notes_vi) : null,
    })),
    compatibilityRules: rules.map((r) => ({
      id: Number(r.id),
      patternOrder: r.pattern_order ? Number(r.pattern_order) : null,
      wordTypeId: Number(r.word_type_id),
      wordTypeCode: String(r.word_type_code),
      wordTypeNameVi: String(r.word_type_name_vi),
      verbGroupId: r.verb_group_id ? Number(r.verb_group_id) : null,
      verbGroupCode: r.verb_group_code ? String(r.verb_group_code) : null,
      verbGroupNameVi: r.verb_group_name_vi ? String(r.verb_group_name_vi) : null,
      requiredConjugation: String(r.required_conjugation),
      prefixJa: String(r.prefix_ja),
      suffixJa: String(r.suffix_ja),
      suffixKana: String(r.suffix_kana),
      requiredTag: r.required_tag ? String(r.required_tag) : null,
      excludedTag: r.excluded_tag ? String(r.excluded_tag) : null,
      transitivityFilter: String(r.transitivity_filter),
      followingClauseType: String(r.following_clause_type),
      followingClauseHintVi: String(r.following_clause_hint_vi),
      transformationRuleVi: String(r.transformation_rule_vi),
      exceptionNotesVi: r.exception_notes_vi ? String(r.exception_notes_vi) : null,
      exampleBaseJa: r.example_base_ja ? String(r.example_base_ja) : null,
      exampleTransformedJa: r.example_transformed_ja ? String(r.example_transformed_ja) : null,
    })),
    examples: examples.map((e) => ({
      id: Number(e.id),
      patternOrder: e.pattern_order ? Number(e.pattern_order) : null,
      sentenceId: Number(e.sentence_id),
      targetVocabularyId: e.target_vocabulary_id ? Number(e.target_vocabulary_id) : null,
      conjugatedSegmentJa: String(e.conjugated_segment_ja),
      explanationVi: String(e.explanation_vi),
      sortOrder: Number(e.sort_order),
      textJa: String(e.text_ja),
      meaningVi: String(e.meaning_vi),
    })),
  };
}

adminGrammarRouter.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit ?? '30'), 10) || 30));
    const offset = (page - 1) * limit;

    const conds: string[] = [];
    const params: unknown[] = [];

    if (typeof req.query.jlpt === 'string' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(req.query.jlpt.toUpperCase())) {
      conds.push('jl.code = ?');
      params.push(req.query.jlpt.toUpperCase());
    }
    if (typeof req.query.lessonId === 'string' && /^\d+$/.test(req.query.lessonId)) {
      conds.push('g.lesson_id = ?');
      params.push(Number(req.query.lessonId));
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const s = req.query.search.trim();
      const like = `%${s}%`;
      if (/^\d+$/.test(s)) {
        conds.push('(g.id = ? OR g.slug LIKE ? OR g.title_ja LIKE ? OR g.title_romaji LIKE ? OR g.meaning_vi LIKE ?)');
        params.push(Number(s), like, like, like, like);
      } else {
        conds.push('(g.slug LIKE ? OR g.title_ja LIKE ? OR g.title_romaji LIKE ? OR g.meaning_vi LIKE ?)');
        params.push(like, like, like, like);
      }
    }

    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const [countRow, rows] = await Promise.all([
      queryOne(`SELECT COUNT(*) AS total FROM grammar g JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id ${whereClause}`, params),
      queryRows(
        `SELECT g.id, g.slug, g.title_ja, g.title_romaji, g.meaning_vi, g.jlpt_level_id, jl.code AS jlpt_code,
                g.lesson_id, ls.lesson_number, g.sort_order, g.is_official,
                (SELECT COUNT(*) FROM grammar_patterns gp WHERE gp.grammar_id = g.id) AS pattern_count,
                (SELECT COUNT(*) FROM grammar_compatibility gc WHERE gc.grammar_id = g.id) AS rule_count,
                (SELECT COUNT(*) FROM grammar_examples ge WHERE ge.grammar_id = g.id) AS example_count
         FROM grammar g
         JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
         LEFT JOIN lessons ls ON ls.id = g.lesson_id
         ${whereClause}
         ORDER BY jl.sort_order ASC, g.sort_order ASC, g.id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      ),
    ]);

    res.json({
      total: Number(countRow?.total ?? 0),
      page,
      limit,
      items: rows.map((r) => ({
        id: Number(r.id),
        slug: String(r.slug),
        titleJa: String(r.title_ja),
        titleRomaji: String(r.title_romaji),
        meaningVi: String(r.meaning_vi),
        jlptLevelId: Number(r.jlpt_level_id),
        jlptCode: String(r.jlpt_code),
        lessonId: r.lesson_id ? Number(r.lesson_id) : null,
        lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
        sortOrder: Number(r.sort_order),
        isOfficial: Boolean(r.is_official),
        patternCount: Number(r.pattern_count ?? 0),
        ruleCount: Number(r.rule_count ?? 0),
        exampleCount: Number(r.example_count ?? 0),
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminGrammarRouter.get('/:id', async (req, res, next) => {
  try {
    const item = await loadGrammarAdminDetail(Number(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy mẫu ngữ pháp.' });
      return;
    }
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

async function syncGrammarChildren(
  conn: import('mysql2/promise').PoolConnection,
  grammarId: number,
  data: z.infer<typeof grammarUpsertSchema>
) {
  const patternIdByOrder = new Map<number, number>();
  let firstPatternId: number | null = null;

  if (data.patterns !== undefined) {
    await conn.execute('DELETE FROM grammar_patterns WHERE grammar_id = ?', [grammarId]);
    for (let i = 0; i < data.patterns.length; i++) {
      const p = data.patterns[i]!;
      const ord = p.patternOrder ?? i + 1;
      const [pRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO grammar_patterns (grammar_id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana, notes_vi)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [grammarId, ord, p.formulaJa, p.formulaVi, p.connectorJa, p.connectorKana, p.notesVi ?? null]
      );
      const pid = Number(pRes.insertId);
      patternIdByOrder.set(ord, pid);
      if (i === 0) firstPatternId = pid;
    }
  } else {
    const [existingPatterns] = await conn.query<import('mysql2/promise').RowDataPacket[]>(
      'SELECT id, pattern_order FROM grammar_patterns WHERE grammar_id = ? ORDER BY pattern_order ASC',
      [grammarId]
    );
    for (let i = 0; i < existingPatterns.length; i++) {
      const ep = existingPatterns[i]!;
      const pid = Number(ep.id);
      patternIdByOrder.set(Number(ep.pattern_order), pid);
      if (i === 0) firstPatternId = pid;
    }
  }

  if (data.compatibilityRules !== undefined) {
    await conn.execute('DELETE FROM grammar_compatibility WHERE grammar_id = ?', [grammarId]);
    for (const r of data.compatibilityRules) {
      const linkedPatternId = (r.patternOrder ? patternIdByOrder.get(r.patternOrder) : null) ?? firstPatternId;
      await conn.execute(
        `INSERT INTO grammar_compatibility (
           grammar_id, pattern_id, word_type_id, verb_group_id, required_conjugation,
           prefix_ja, suffix_ja, suffix_kana, required_tag, excluded_tag, transitivity_filter,
           following_clause_type, following_clause_hint_vi, transformation_rule_vi,
           exception_notes_vi, example_base_ja, example_transformed_ja
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          grammarId,
          linkedPatternId,
          r.wordTypeId,
          r.verbGroupId ?? null,
          r.requiredConjugation,
          r.prefixJa || '',
          r.suffixJa || '',
          r.suffixKana || r.suffixJa || '',
          r.requiredTag || null,
          r.excludedTag || null,
          r.transitivityFilter,
          r.followingClauseType || 'action_clause',
          r.followingClauseHintVi,
          r.transformationRuleVi,
          r.exceptionNotesVi || null,
          r.exampleBaseJa || null,
          r.exampleTransformedJa || null,
        ]
      );
    }
  }

  if (data.examples !== undefined) {
    await conn.execute('DELETE FROM grammar_examples WHERE grammar_id = ?', [grammarId]);
    for (let i = 0; i < data.examples.length; i++) {
      const ex = data.examples[i]!;
      const linkedPatternId = (ex.patternOrder ? patternIdByOrder.get(ex.patternOrder) : null) ?? firstPatternId;
      await conn.execute(
        `INSERT IGNORE INTO grammar_examples (grammar_id, pattern_id, sentence_id, target_vocabulary_id, conjugated_segment_ja, explanation_vi, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          grammarId,
          linkedPatternId,
          ex.sentenceId,
          ex.targetVocabularyId ?? null,
          ex.conjugatedSegmentJa,
          ex.explanationVi,
          ex.sortOrder ?? i + 1,
        ]
      );
    }
  }
}

adminGrammarRouter.post('/', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const data = grammarUpsertSchema.parse(req.body);
    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO grammar (
         slug, title_ja, title_romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id, audio_asset_id,
         summary_vi, detailed_explanation_vi, nuance_vi, following_clause_rule_vi, exceptions_vi, sort_order, is_official
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.slug,
        data.titleJa,
        data.titleRomaji,
        data.meaningVi,
        data.meaningEn || data.meaningVi,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.audioAssetId ?? null,
        data.summaryVi,
        data.detailedExplanationVi,
        data.nuanceVi ?? null,
        data.followingClauseRuleVi,
        data.exceptionsVi ?? null,
        data.sortOrder,
        data.isOfficial ? 1 : 0,
      ]
    );
    const newId = Number(result.insertId);
    await syncGrammarChildren(conn, newId, data);
    await conn.commit();

    const item = await loadGrammarAdminDetail(newId);
    res.status(201).json({ created: true, item });
  } catch (err: unknown) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Slug ngữ pháp đã tồn tại.' });
      return;
    }
    next(err);
  } finally {
    conn.release();
  }
});

adminGrammarRouter.put('/:id', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT id FROM grammar WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy mẫu ngữ pháp cần cập nhật.' });
      return;
    }
    const data = grammarUpsertSchema.parse(req.body);
    await conn.beginTransaction();
    await conn.execute(
      `UPDATE grammar
       SET slug = ?, title_ja = ?, title_romaji = ?, meaning_vi = ?, meaning_en = ?,
           jlpt_level_id = ?, lesson_id = ?, audio_asset_id = ?, summary_vi = ?, detailed_explanation_vi = ?,
           nuance_vi = ?, following_clause_rule_vi = ?, exceptions_vi = ?, sort_order = ?, is_official = ?
       WHERE id = ?`,
      [
        data.slug,
        data.titleJa,
        data.titleRomaji,
        data.meaningVi,
        data.meaningEn || data.meaningVi,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.audioAssetId ?? null,
        data.summaryVi,
        data.detailedExplanationVi,
        data.nuanceVi ?? null,
        data.followingClauseRuleVi,
        data.exceptionsVi ?? null,
        data.sortOrder,
        data.isOfficial ? 1 : 0,
        id,
      ]
    );
    await syncGrammarChildren(conn, id, data);
    await conn.commit();

    // Mark affected grammar sentences and grammar×vocab combinations STALE for re-validation
    await Promise.all([
      markAffectedSentencesStale({ grammarId: id, actorUserId: req.user?.id ?? null }).catch(() => {}),
      markCombinationsStale({ grammarId: id, reason: 'Quản trị viên đã cập nhật mẫu ngữ pháp.' }).catch(() => {}),
    ]);

    const item = await loadGrammarAdminDetail(id);
    res.json({ updated: true, item });
  } catch (err: unknown) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Slug ngữ pháp bị trùng.' });
      return;
    }
    next(err);
  } finally {
    conn.release();
  }
});

adminGrammarRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await executeSql('DELETE FROM grammar WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy mẫu ngữ pháp cần xóa.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// SENTENCES FULL CRUD (with token breakdown `sentence_words`)
// ============================================================================
const sentenceTokenInputSchema = z.object({
  tokenOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(100).optional()
  ),
  surfaceJa: z.string().trim().min(1).max(80),
  readingKana: z.string().trim().min(1).max(80),
  vocabularyId: optNullablePosInt.optional(),
  wordTypeCode: optDefaultStr(48, 'noun_common'),
  grammaticalRoleVi: z.string().trim().min(1).max(150),
  isGrammarTarget: z.boolean().default(false),
});

const sentenceUpsertSchema = z.object({
  textJa: z.string().trim().min(1).max(500),
  readingKana: z.string().trim().min(1).max(600),
  romaji: optNullableStr(600).optional(),
  meaningVi: z.string().trim().min(1).max(500),
  meaningEn: optNullableStr(500).optional(),
  jlptLevelId: z.coerce.number().int().positive(),
  lessonId: optNullablePosInt.optional(),
  grammarId: optNullablePosInt.optional(),
  audioAssetId: optNullablePosInt.optional(),
  isOfficial: z.boolean().default(true),
  tokens: z.array(sentenceTokenInputSchema).optional(),
});

async function loadSentenceDetail(id: number) {
  const row = await queryOne(
    `SELECT s.*, jl.code AS jlpt_code, g.title_ja AS grammar_title_ja, ls.lesson_number
     FROM sentences s
     JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
     LEFT JOIN grammar g ON g.id = s.grammar_id
     LEFT JOIN lessons ls ON ls.id = s.lesson_id
     WHERE s.id = ?`,
    [id]
  );
  if (!row) return null;
  const tokens = await queryRows(
    'SELECT id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target FROM sentence_words WHERE sentence_id = ? ORDER BY token_order ASC',
    [id]
  );
  return {
    id: Number(row.id),
    canonicalHash: String(row.canonical_hash),
    textJa: String(row.text_ja),
    readingKana: String(row.reading_kana),
    romaji: String(row.romaji),
    meaningVi: String(row.meaning_vi),
    meaningEn: row.meaning_en ? String(row.meaning_en) : null,
    jlptLevelId: Number(row.jlpt_level_id),
    jlptCode: String(row.jlpt_code),
    lessonId: row.lesson_id ? Number(row.lesson_id) : null,
    lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
    grammarId: row.grammar_id ? Number(row.grammar_id) : null,
    grammarTitleJa: row.grammar_title_ja ? String(row.grammar_title_ja) : null,
    audioAssetId: row.audio_asset_id ? Number(row.audio_asset_id) : null,
    isOfficial: Boolean(row.is_official),
    createdAt: fmtDt(row.created_at),
    tokens: tokens.map((t) => ({
      id: Number(t.id),
      tokenOrder: Number(t.token_order),
      surfaceJa: String(t.surface_ja),
      readingKana: String(t.reading_kana),
      vocabularyId: t.vocabulary_id ? Number(t.vocabulary_id) : null,
      wordTypeCode: String(t.word_type_code),
      grammaticalRoleVi: String(t.grammatical_role_vi),
      isGrammarTarget: Boolean(t.is_grammar_target),
    })),
  };
}

adminSentencesRouter.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? '30'), 10) || 30));
    const offset = (page - 1) * limit;

    const conds: string[] = [];
    const params: unknown[] = [];

    if (typeof req.query.jlpt === 'string' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(req.query.jlpt.toUpperCase())) {
      conds.push('jl.code = ?');
      params.push(req.query.jlpt.toUpperCase());
    }
    if (typeof req.query.grammarId === 'string' && /^\d+$/.test(req.query.grammarId)) {
      conds.push('s.grammar_id = ?');
      params.push(Number(req.query.grammarId));
    }
    if (typeof req.query.lessonId === 'string' && /^\d+$/.test(req.query.lessonId)) {
      conds.push('s.lesson_id = ?');
      params.push(Number(req.query.lessonId));
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = req.query.search.trim();
      const like = `%${q}%`;
      if (/^\d+$/.test(q)) {
        conds.push('(s.id = ? OR s.text_ja LIKE ? OR s.reading_kana LIKE ? OR s.meaning_vi LIKE ?)');
        params.push(Number(q), like, like, like);
      } else {
        conds.push('(s.text_ja LIKE ? OR s.reading_kana LIKE ? OR s.meaning_vi LIKE ?)');
        params.push(like, like, like);
      }
    }

    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const [countRow, rows] = await Promise.all([
      queryOne(`SELECT COUNT(*) AS total FROM sentences s JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id ${whereClause}`, params),
      queryRows(
        `SELECT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi, s.meaning_en,
                s.jlpt_level_id, jl.code AS jlpt_code, s.lesson_id, s.grammar_id, g.title_ja AS grammar_title_ja,
                s.is_official, (SELECT COUNT(*) FROM sentence_words sw WHERE sw.sentence_id = s.id) AS token_count
         FROM sentences s
         JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
         LEFT JOIN grammar g ON g.id = s.grammar_id
         ${whereClause}
         ORDER BY s.id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      ),
    ]);

    res.json({
      total: Number(countRow?.total ?? 0),
      page,
      limit,
      items: rows.map((r) => ({
        id: Number(r.id),
        textJa: String(r.text_ja),
        readingKana: String(r.reading_kana),
        romaji: String(r.romaji),
        meaningVi: String(r.meaning_vi),
        meaningEn: r.meaning_en ? String(r.meaning_en) : null,
        jlptLevelId: Number(r.jlpt_level_id),
        jlptCode: String(r.jlpt_code),
        lessonId: r.lesson_id ? Number(r.lesson_id) : null,
        grammarId: r.grammar_id ? Number(r.grammar_id) : null,
        grammarTitleJa: r.grammar_title_ja ? String(r.grammar_title_ja) : null,
        isOfficial: Boolean(r.is_official),
        tokenCount: Number(r.token_count ?? 0),
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminSentencesRouter.get('/:id', async (req, res, next) => {
  try {
    const item = await loadSentenceDetail(Number(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy câu ví dụ.' });
      return;
    }
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

adminSentencesRouter.post('/', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const data = sentenceUpsertSchema.parse(req.body);
    const hash = crypto.createHash('sha256').update(data.textJa).digest('hex');
    const romaji = (data.romaji && data.romaji.trim()) || kanaToRomaji(data.readingKana);

    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id, grammar_id, audio_asset_id, is_official)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        hash,
        data.textJa,
        data.readingKana,
        romaji,
        data.meaningVi,
        data.meaningEn ?? null,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.grammarId ?? null,
        data.audioAssetId ?? null,
        data.isOfficial ? 1 : 0,
      ]
    );
    const newId = Number(result.insertId);
    if (data.tokens && data.tokens.length > 0) {
      for (let i = 0; i < data.tokens.length; i++) {
        const t = data.tokens[i]!;
        await conn.execute(
          `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newId,
            t.tokenOrder ?? i + 1,
            t.surfaceJa,
            t.readingKana,
            t.vocabularyId ?? null,
            t.wordTypeCode || 'noun_common',
            t.grammaticalRoleVi,
            t.isGrammarTarget ? 1 : 0,
          ]
        );
      }
    }
    await conn.commit();

    const item = await loadSentenceDetail(newId);
    res.status(201).json({ created: true, item });
  } catch (err: unknown) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Câu tiếng Nhật này đã tồn tại trong cơ sở dữ liệu.' });
      return;
    }
    next(err);
  } finally {
    conn.release();
  }
});

adminSentencesRouter.put('/:id', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT id FROM sentences WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy câu ví dụ cần cập nhật.' });
      return;
    }
    const data = sentenceUpsertSchema.parse(req.body);
    const hash = crypto.createHash('sha256').update(data.textJa).digest('hex');
    const romaji = (data.romaji && data.romaji.trim()) || kanaToRomaji(data.readingKana);

    await conn.beginTransaction();
    await conn.execute(
      `UPDATE sentences
       SET canonical_hash = ?, text_ja = ?, reading_kana = ?, romaji = ?, meaning_vi = ?, meaning_en = ?,
           jlpt_level_id = ?, lesson_id = ?, grammar_id = ?, audio_asset_id = ?, is_official = ?
       WHERE id = ?`,
      [
        hash,
        data.textJa,
        data.readingKana,
        romaji,
        data.meaningVi,
        data.meaningEn ?? null,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.grammarId ?? null,
        data.audioAssetId ?? null,
        data.isOfficial ? 1 : 0,
        id,
      ]
    );
    if (data.tokens !== undefined) {
      await conn.execute('DELETE FROM sentence_words WHERE sentence_id = ?', [id]);
      for (let i = 0; i < data.tokens.length; i++) {
        const t = data.tokens[i]!;
        await conn.execute(
          `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            t.tokenOrder ?? i + 1,
            t.surfaceJa,
            t.readingKana,
            t.vocabularyId ?? null,
            t.wordTypeCode || 'noun_common',
            t.grammaticalRoleVi,
            t.isGrammarTarget ? 1 : 0,
          ]
        );
      }
    }
    await conn.commit();

    // Section IX: Mark updated sentence STALE and enqueue for AI re-validation
    await markAffectedSentencesStale({
      sentenceId: id,
      actorUserId: req.user?.id ?? null,
      reason: 'Quản trị viên đã cập nhật nội dung câu ví dụ — cần xác thực lại.',
    }).catch(() => {});

    const item = await loadSentenceDetail(id);
    res.json({ updated: true, item });
  } catch (err: unknown) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Nội dung câu tiếng Nhật bị trùng.' });
      return;
    }
    next(err);
  } finally {
    conn.release();
  }
});

adminSentencesRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await executeSql('DELETE FROM sentences WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy câu ví dụ cần xóa.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});
