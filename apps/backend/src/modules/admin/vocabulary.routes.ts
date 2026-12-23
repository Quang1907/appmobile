import { Router } from 'express';
import { z } from 'zod';
import { conjugateAllForms, kanaToRomaji, type VerbGroupCode, type WordTypeCode } from '@sakura/shared';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { executeSql, pool, queryOne, queryRows } from '../../db/pool.js';
import { markCombinationsStale } from '../ai/grammarVocabQc.service.js';

export const adminVocabularyRouter = Router();

const optNullableStr = (max: number) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : String(v).trim()),
    z.string().max(max).nullable()
  );

const optDefaultStr = (max: number, fallback = '') =>
  z.preprocess(
    (v) => (v === null || v === undefined ? fallback : String(v).trim()),
    z.string().max(max)
  );

const optNullablePosInt = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
  z.number().int().positive().nullable()
);

const senseInputSchema = z.object({
  senseOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(30).optional()
  ),
  meaningVi: z.string().trim().min(1).max(300),
  meaningEn: optDefaultStr(300, ''),
  wordTypeId: optNullablePosInt.optional(),
  jlptLevelId: optNullablePosInt.optional(),
  nuanceVi: optNullableStr(500).optional(),
  exampleJa: optNullableStr(500).optional(),
  exampleVi: optNullableStr(500).optional(),
});

const conjugationInputSchema = z.object({
  formCode: z.string().trim().min(1).max(40),
  formNameVi: z.string().trim().min(1).max(100),
  formNameJa: z.string().trim().min(1).max(100),
  conjugatedKanji: z.string().trim().min(1).max(120),
  conjugatedKana: z.string().trim().min(1).max(120),
  conjugatedRomaji: optNullableStr(160).optional(),
  ruleExplanationVi: optDefaultStr(400, ''),
  isIrregular: z.boolean().optional().default(false),
});

const kanjiLinkInputSchema = z.object({
  kanjiId: z.coerce.number().int().positive(),
  isPrimaryExample: z.boolean().optional().default(false),
});

const vocabUpsertSchema = z.object({
  kanji: optNullableStr(120).optional(),
  hiragana: z.string().trim().min(1).max(120),
  katakana: optNullableStr(120).optional(),
  romaji: optNullableStr(160).optional(),
  hanViet: optNullableStr(160).optional(),
  primaryMeaningVi: z.string().trim().min(1).max(255),
  primaryMeaningEn: optDefaultStr(255, ''),
  wordTypeId: z.coerce.number().int().positive(),
  verbGroupId: optNullablePosInt.optional(),
  transitivity: z.enum(['none', 'intransitive', 'transitive', 'both']).default('none'),
  jlptLevelId: z.coerce.number().int().positive(),
  lessonId: optNullablePosInt.optional(),
  topicId: optNullablePosInt.optional(),
  pitchAccent: optNullableStr(32).optional(),
  frequencyRank: optNullablePosInt.optional(),
  audioAssetId: optNullablePosInt.optional(),
  imageAssetId: optNullablePosInt.optional(),
  usageNoteVi: optNullableStr(2000).optional(),
  isOfficial: z.boolean().default(true),
  tags: z.array(z.string().trim().min(1).max(64)).optional(),
  senses: z.array(senseInputSchema).optional(),
  kanjiLinks: z.array(kanjiLinkInputSchema).optional(),
  conjugations: z.array(conjugationInputSchema).optional(),
  autoGenerateConjugations: z.boolean().default(true),
});

function fmtDt(val: unknown): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(String(val));
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

async function loadVocabularyDetail(id: number) {
  const row = await queryOne(
    `SELECT v.*, jl.code AS jlpt_code, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi,
            vg.code AS verb_group_code, vg.name_vi AS verb_group_name_vi,
            ls.lesson_number, ls.title_vi AS lesson_title_vi, tp.name_vi AS topic_name_vi
     FROM vocabulary v
     JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
     JOIN word_types wt ON wt.id = v.word_type_id
     LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
     LEFT JOIN lessons ls ON ls.id = v.lesson_id
     LEFT JOIN topics tp ON tp.id = v.topic_id
     WHERE v.id = ?`,
    [id]
  );
  if (!row) return null;

  const [senses, tags, conjugations, kanjis] = await Promise.all([
    queryRows(
      `SELECT id, sense_order, meaning_vi, meaning_en, word_type_id, jlpt_level_id, nuance_vi, example_ja, example_vi
       FROM vocabulary_senses WHERE vocabulary_id = ? ORDER BY sense_order ASC`,
      [id]
    ),
    queryRows('SELECT id, tag FROM vocabulary_tags WHERE vocabulary_id = ? ORDER BY tag ASC', [id]),
    queryRows(
      'SELECT id, form_code, form_name_vi, form_name_ja, conjugated_kanji, conjugated_kana, conjugated_romaji, rule_explanation_vi, is_irregular FROM verb_conjugations WHERE vocabulary_id = ? ORDER BY id ASC',
      [id]
    ),
    queryRows(
      `SELECT kv.kanji_id, kv.is_primary_example, k.character_ja, k.han_viet, k.meaning_vi
       FROM kanji_vocabulary kv JOIN kanji k ON k.id = kv.kanji_id
       WHERE kv.vocabulary_id = ?
       ORDER BY kv.is_primary_example DESC, k.id ASC`,
      [id]
    ),
  ]);

  return {
    id: Number(row.id),
    canonicalKey: String(row.canonical_key),
    kanji: row.kanji ? String(row.kanji) : null,
    hiragana: String(row.hiragana),
    katakana: row.katakana ? String(row.katakana) : null,
    romaji: String(row.romaji),
    hanViet: row.han_viet ? String(row.han_viet) : null,
    primaryMeaningVi: String(row.primary_meaning_vi),
    primaryMeaningEn: String(row.primary_meaning_en),
    wordTypeId: Number(row.word_type_id),
    wordTypeCode: String(row.word_type_code),
    wordTypeNameVi: String(row.word_type_name_vi),
    verbGroupId: row.verb_group_id ? Number(row.verb_group_id) : null,
    verbGroupCode: row.verb_group_code ? String(row.verb_group_code) : null,
    verbGroupNameVi: row.verb_group_name_vi ? String(row.verb_group_name_vi) : null,
    transitivity: String(row.transitivity),
    verbEnding: row.verb_ending ? String(row.verb_ending) : null,
    jlptLevelId: Number(row.jlpt_level_id),
    jlptCode: String(row.jlpt_code),
    lessonId: row.lesson_id ? Number(row.lesson_id) : null,
    lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
    lessonTitleVi: row.lesson_title_vi ? String(row.lesson_title_vi) : null,
    topicId: row.topic_id ? Number(row.topic_id) : null,
    topicNameVi: row.topic_name_vi ? String(row.topic_name_vi) : null,
    pitchAccent: row.pitch_accent ? String(row.pitch_accent) : null,
    frequencyRank: row.frequency_rank ? Number(row.frequency_rank) : null,
    audioAssetId: row.audio_asset_id ? Number(row.audio_asset_id) : null,
    imageAssetId: row.image_asset_id ? Number(row.image_asset_id) : null,
    usageNoteVi: row.usage_note_vi ? String(row.usage_note_vi) : null,
    isOfficial: Boolean(row.is_official),
    createdAt: fmtDt(row.created_at),
    updatedAt: fmtDt(row.updated_at),
    tags: tags.map((t) => String(t.tag)),
    senses: senses.map((s) => ({
      id: Number(s.id),
      senseOrder: Number(s.sense_order),
      meaningVi: String(s.meaning_vi),
      meaningEn: String(s.meaning_en),
      wordTypeId: s.word_type_id ? Number(s.word_type_id) : null,
      jlptLevelId: s.jlpt_level_id ? Number(s.jlpt_level_id) : null,
      nuanceVi: s.nuance_vi ? String(s.nuance_vi) : null,
      exampleJa: s.example_ja ? String(s.example_ja) : null,
      exampleVi: s.example_vi ? String(s.example_vi) : null,
    })),
    kanjiLinks: kanjis.map((k) => ({
      kanjiId: Number(k.kanji_id),
      isPrimaryExample: Boolean(k.is_primary_example),
      characterJa: String(k.character_ja),
      hanViet: String(k.han_viet),
      meaningVi: String(k.meaning_vi),
    })),
    conjugations: conjugations.map((c) => ({
      id: Number(c.id),
      formCode: String(c.form_code),
      formNameVi: String(c.form_name_vi),
      formNameJa: String(c.form_name_ja),
      conjugatedKanji: String(c.conjugated_kanji),
      conjugatedKana: String(c.conjugated_kana),
      conjugatedRomaji: String(c.conjugated_romaji),
      ruleExplanationVi: String(c.rule_explanation_vi),
      isIrregular: Boolean(c.is_irregular),
    })),
    kanjis: kanjis.map((k) => ({
      id: Number(k.kanji_id),
      characterJa: String(k.character_ja),
      hanViet: String(k.han_viet),
      meaningVi: String(k.meaning_vi),
      isPrimaryExample: Boolean(k.is_primary_example),
    })),
  };
}

// LIST + SEARCH + MULTI-FILTER
adminVocabularyRouter.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? '25'), 10) || 25));
    const offset = (page - 1) * limit;

    const conds: string[] = [];
    const params: unknown[] = [];

    if (typeof req.query.jlpt === 'string' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(req.query.jlpt.toUpperCase())) {
      conds.push('jl.code = ?');
      params.push(req.query.jlpt.toUpperCase());
    }
    if (typeof req.query.wordTypeId === 'string' && /^\d+$/.test(req.query.wordTypeId)) {
      conds.push('v.word_type_id = ?');
      params.push(Number(req.query.wordTypeId));
    }
    if (typeof req.query.verbGroupId === 'string' && /^\d+$/.test(req.query.verbGroupId)) {
      conds.push('v.verb_group_id = ?');
      params.push(Number(req.query.verbGroupId));
    }
    if (typeof req.query.lessonId === 'string' && /^\d+$/.test(req.query.lessonId)) {
      conds.push('v.lesson_id = ?');
      params.push(Number(req.query.lessonId));
    }
    if (typeof req.query.topicId === 'string' && /^\d+$/.test(req.query.topicId)) {
      conds.push('v.topic_id = ?');
      params.push(Number(req.query.topicId));
    }
    if (typeof req.query.search === 'string' && req.query.search.trim().length > 0) {
      const s = req.query.search.trim();
      const like = `%${s}%`;
      if (/^\d+$/.test(s)) {
        conds.push(
          '(v.id = ? OR v.kanji LIKE ? OR v.hiragana LIKE ? OR v.romaji LIKE ? OR v.han_viet LIKE ? OR v.primary_meaning_vi LIKE ? OR v.primary_meaning_en LIKE ?)'
        );
        params.push(Number(s), like, like, like, like, like, like);
      } else {
        conds.push(
          '(v.kanji LIKE ? OR v.hiragana LIKE ? OR v.romaji LIKE ? OR v.han_viet LIKE ? OR v.primary_meaning_vi LIKE ? OR v.primary_meaning_en LIKE ?)'
        );
        params.push(like, like, like, like, like, like);
      }
    }

    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const [countRow, rows] = await Promise.all([
      queryOne(
        `SELECT COUNT(*) AS total FROM vocabulary v JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id ${whereClause}`,
        params
      ),
      queryRows(
        `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.han_viet, v.primary_meaning_vi, v.primary_meaning_en,
                v.word_type_id, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi,
                v.verb_group_id, vg.code AS verb_group_code, v.jlpt_level_id, jl.code AS jlpt_code,
                v.lesson_id, ls.lesson_number, v.topic_id, v.is_official,
                (SELECT COUNT(*) FROM vocabulary_senses vs WHERE vs.vocabulary_id = v.id) AS sense_count,
                (SELECT COUNT(*) FROM verb_conjugations vc WHERE vc.vocabulary_id = v.id) AS conj_count,
                (SELECT COUNT(*) FROM vocabulary_tags vt WHERE vt.vocabulary_id = v.id) AS tag_count
         FROM vocabulary v
         JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
         JOIN word_types wt ON wt.id = v.word_type_id
         LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
         LEFT JOIN lessons ls ON ls.id = v.lesson_id
         ${whereClause}
         ORDER BY v.id DESC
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
        kanji: r.kanji ? String(r.kanji) : null,
        hiragana: String(r.hiragana),
        romaji: String(r.romaji),
        hanViet: r.han_viet ? String(r.han_viet) : null,
        primaryMeaningVi: String(r.primary_meaning_vi),
        primaryMeaningEn: String(r.primary_meaning_en),
        wordTypeId: Number(r.word_type_id),
        wordTypeCode: String(r.word_type_code),
        wordTypeNameVi: String(r.word_type_name_vi),
        verbGroupId: r.verb_group_id ? Number(r.verb_group_id) : null,
        verbGroupCode: r.verb_group_code ? String(r.verb_group_code) : null,
        jlptLevelId: Number(r.jlpt_level_id),
        jlptCode: String(r.jlpt_code),
        lessonId: r.lesson_id ? Number(r.lesson_id) : null,
        lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
        topicId: r.topic_id ? Number(r.topic_id) : null,
        isOfficial: Boolean(r.is_official),
        senseCount: Number(r.sense_count ?? 0),
        conjugationCount: Number(r.conj_count ?? 0),
        tagCount: Number(r.tag_count ?? 0),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// DETAIL
adminVocabularyRouter.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const item = await loadVocabularyDetail(id);
    if (!item) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy từ vựng.' });
      return;
    }
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

async function syncVocabChildren(
  conn: PoolConnection,
  vocabId: number,
  data: z.infer<typeof vocabUpsertSchema>,
  wordTypeCode: string,
  verbGroupCode: string | null
) {
  // 1. Senses
  const senses =
    data.senses && data.senses.length > 0
      ? data.senses
      : [
          {
            senseOrder: 1,
            meaningVi: data.primaryMeaningVi,
            meaningEn: data.primaryMeaningEn || data.primaryMeaningVi,
            wordTypeId: data.wordTypeId,
            jlptLevelId: data.jlptLevelId,
            nuanceVi: null,
            exampleJa: null,
            exampleVi: null,
          },
        ];
  await conn.execute('DELETE FROM vocabulary_senses WHERE vocabulary_id = ?', [vocabId]);
  for (let i = 0; i < senses.length; i++) {
    const s = senses[i]!;
    await conn.execute(
      `INSERT INTO vocabulary_senses (vocabulary_id, sense_order, meaning_vi, meaning_en, word_type_id, jlpt_level_id, nuance_vi, example_ja, example_vi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        vocabId,
        s.senseOrder ?? i + 1,
        s.meaningVi,
        s.meaningEn || s.meaningVi,
        s.wordTypeId ?? data.wordTypeId,
        s.jlptLevelId ?? data.jlptLevelId,
        s.nuanceVi ?? null,
        s.exampleJa ?? null,
        s.exampleVi ?? null,
      ]
    );
  }

  // 2. Tags
  if (data.tags !== undefined) {
    await conn.execute('DELETE FROM vocabulary_tags WHERE vocabulary_id = ?', [vocabId]);
    const uniqueTags = Array.from(new Set(data.tags.map((t) => t.trim()).filter(Boolean)));
    for (const tag of uniqueTags) {
      await conn.execute('INSERT IGNORE INTO vocabulary_tags (vocabulary_id, tag) VALUES (?, ?)', [vocabId, tag]);
    }
  }

  // 3. Conjugations (explicit custom rows, or auto-generate, or explicit clear)
  if (data.conjugations && data.conjugations.length > 0) {
    await conn.execute('DELETE FROM verb_conjugations WHERE vocabulary_id = ?', [vocabId]);
    for (const c of data.conjugations) {
      await conn.execute(
        `INSERT IGNORE INTO verb_conjugations (vocabulary_id, form_code, form_name_vi, form_name_ja, conjugated_kanji, conjugated_kana, conjugated_romaji, rule_explanation_vi, is_irregular)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          vocabId,
          c.formCode,
          c.formNameVi,
          c.formNameJa,
          c.conjugatedKanji,
          c.conjugatedKana,
          (c.conjugatedRomaji && c.conjugatedRomaji.trim()) || kanaToRomaji(c.conjugatedKana),
          c.ruleExplanationVi || '',
          c.isIrregular ? 1 : 0,
        ]
      );
    }
  } else if (data.autoGenerateConjugations) {
    await conn.execute('DELETE FROM verb_conjugations WHERE vocabulary_id = ?', [vocabId]);
    const isConjugatable =
      wordTypeCode.startsWith('verb_') ||
      wordTypeCode === 'noun_suru' ||
      wordTypeCode === 'adj_i' ||
      wordTypeCode === 'adj_na';
    if (isConjugatable) {
      try {
        const list = conjugateAllForms({
          kanji: data.kanji || null,
          hiragana: data.hiragana,
          wordTypeCode: wordTypeCode as WordTypeCode,
          verbGroupCode: (verbGroupCode as VerbGroupCode) ?? null,
        });
        for (const c of list) {
          await conn.execute(
            `INSERT IGNORE INTO verb_conjugations (vocabulary_id, form_code, form_name_vi, form_name_ja, conjugated_kanji, conjugated_kana, conjugated_romaji, rule_explanation_vi, is_irregular)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              vocabId,
              c.formCode,
              c.formNameVi,
              c.formNameJa,
              c.conjugatedKanji,
              c.conjugatedKana,
              c.conjugatedRomaji,
              c.ruleExplanationVi,
              c.isIrregular ? 1 : 0,
            ]
          );
        }
      } catch {
        // Non-standard lexical entry — skip auto-conjugation cleanly
      }
    }
  } else if (data.conjugations !== undefined && data.conjugations.length === 0) {
    await conn.execute('DELETE FROM verb_conjugations WHERE vocabulary_id = ?', [vocabId]);
  }

  // 4. Kanji links (`kanji_vocabulary`): explicit list takes precedence, otherwise auto-link from `data.kanji`
  if (data.kanjiLinks && data.kanjiLinks.length > 0) {
    await conn.execute('DELETE FROM kanji_vocabulary WHERE vocabulary_id = ?', [vocabId]);
    for (const kl of data.kanjiLinks) {
      await conn.execute(
        'INSERT IGNORE INTO kanji_vocabulary (kanji_id, vocabulary_id, is_primary_example) VALUES (?, ?, ?)',
        [kl.kanjiId, vocabId, kl.isPrimaryExample ? 1 : 0]
      );
    }
  } else if (data.kanji) {
    const chars = Array.from(new Set(Array.from(data.kanji).filter((c) => /[\u4e00-\u9faf\u3400-\u4dbf]/.test(c))));
    await conn.execute('DELETE FROM kanji_vocabulary WHERE vocabulary_id = ?', [vocabId]);
    if (chars.length > 0) {
      const [kRows] = await conn.query<RowDataPacket[]>(
        `SELECT id FROM kanji WHERE character_ja IN (${chars.map(() => '?').join(',')})`,
        chars
      );
      for (const kr of kRows) {
        await conn.execute('INSERT IGNORE INTO kanji_vocabulary (kanji_id, vocabulary_id) VALUES (?, ?)', [
          Number(kr.id),
          vocabId,
        ]);
      }
    }
  } else {
    await conn.execute('DELETE FROM kanji_vocabulary WHERE vocabulary_id = ?', [vocabId]);
  }
}

// CREATE
adminVocabularyRouter.post('/', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const data = vocabUpsertSchema.parse(req.body);
    const [wtRows] = await conn.query<RowDataPacket[]>('SELECT code FROM word_types WHERE id = ?', [data.wordTypeId]);
    if (!wtRows[0]) {
      res.status(400).json({ error: 'INVALID_WORD_TYPE', message: 'Loại từ không tồn tại.' });
      return;
    }
    const wordTypeCode = String(wtRows[0].code);
    let verbGroupCode: string | null = null;
    if (data.verbGroupId) {
      const [vgRows] = await conn.query<RowDataPacket[]>('SELECT code FROM verb_groups WHERE id = ?', [data.verbGroupId]);
      verbGroupCode = vgRows[0] ? String(vgRows[0].code) : null;
    }

    const romaji = (data.romaji && data.romaji.trim()) || kanaToRomaji(data.hiragana);
    const canonicalKey = `${data.kanji || data.hiragana}:${data.hiragana}`;
    const verbEnding = wordTypeCode.startsWith('verb_') ? data.hiragana.slice(-1) : null;

    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO vocabulary (
         canonical_key, kanji, hiragana, katakana, romaji, han_viet,
         primary_meaning_vi, primary_meaning_en, word_type_id, verb_group_id,
         transitivity, verb_ending, jlpt_level_id, lesson_id, topic_id,
         pitch_accent, frequency_rank, audio_asset_id, image_asset_id, usage_note_vi, is_official
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        canonicalKey,
        data.kanji || null,
        data.hiragana,
        data.katakana || null,
        romaji,
        data.hanViet || null,
        data.primaryMeaningVi,
        data.primaryMeaningEn || data.primaryMeaningVi,
        data.wordTypeId,
        data.verbGroupId ?? null,
        data.transitivity,
        verbEnding,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.topicId ?? null,
        data.pitchAccent || null,
        data.frequencyRank ?? null,
        data.audioAssetId ?? null,
        data.imageAssetId ?? null,
        data.usageNoteVi || null,
        data.isOfficial ? 1 : 0,
      ]
    );
    const newId = Number(result.insertId);
    await syncVocabChildren(conn, newId, data, wordTypeCode, verbGroupCode);
    await conn.commit();

    const item = await loadVocabularyDetail(newId);
    res.status(201).json({ created: true, item });
  } catch (err: unknown) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Từ vựng (Kanji + Hiragana) đã tồn tại trong hệ thống.' });
      return;
    }
    next(err);
  } finally {
    conn.release();
  }
});

// UPDATE
adminVocabularyRouter.put('/:id', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT id FROM vocabulary WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy từ vựng cần cập nhật.' });
      return;
    }

    const data = vocabUpsertSchema.parse(req.body);
    const [wtRows] = await conn.query<RowDataPacket[]>('SELECT code FROM word_types WHERE id = ?', [data.wordTypeId]);
    if (!wtRows[0]) {
      res.status(400).json({ error: 'INVALID_WORD_TYPE', message: 'Loại từ không tồn tại.' });
      return;
    }
    const wordTypeCode = String(wtRows[0].code);
    let verbGroupCode: string | null = null;
    if (data.verbGroupId) {
      const [vgRows] = await conn.query<RowDataPacket[]>('SELECT code FROM verb_groups WHERE id = ?', [data.verbGroupId]);
      verbGroupCode = vgRows[0] ? String(vgRows[0].code) : null;
    }

    const romaji = (data.romaji && data.romaji.trim()) || kanaToRomaji(data.hiragana);
    const canonicalKey = `${data.kanji || data.hiragana}:${data.hiragana}`;
    const verbEnding = wordTypeCode.startsWith('verb_') ? data.hiragana.slice(-1) : null;

    await conn.beginTransaction();
    await conn.execute(
      `UPDATE vocabulary
       SET canonical_key = ?, kanji = ?, hiragana = ?, katakana = ?, romaji = ?, han_viet = ?,
           primary_meaning_vi = ?, primary_meaning_en = ?, word_type_id = ?, verb_group_id = ?,
           transitivity = ?, verb_ending = ?, jlpt_level_id = ?, lesson_id = ?, topic_id = ?,
           pitch_accent = ?, frequency_rank = ?, audio_asset_id = ?, image_asset_id = ?, usage_note_vi = ?, is_official = ?
       WHERE id = ?`,
      [
        canonicalKey,
        data.kanji || null,
        data.hiragana,
        data.katakana || null,
        romaji,
        data.hanViet || null,
        data.primaryMeaningVi,
        data.primaryMeaningEn || data.primaryMeaningVi,
        data.wordTypeId,
        data.verbGroupId ?? null,
        data.transitivity,
        verbEnding,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.topicId ?? null,
        data.pitchAccent || null,
        data.frequencyRank ?? null,
        data.audioAssetId ?? null,
        data.imageAssetId ?? null,
        data.usageNoteVi || null,
        data.isOfficial ? 1 : 0,
        id,
      ]
    );
    await syncVocabChildren(conn, id, data, wordTypeCode, verbGroupCode);
    await conn.commit();

    await markCombinationsStale({ vocabularyId: id, reason: 'Quản trị viên đã cập nhật từ vựng.' }).catch(() => {});

    const item = await loadVocabularyDetail(id);
    res.json({ updated: true, item });
  } catch (err: unknown) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Khóa từ vựng (Kanji + Hiragana) bị trùng với mục khác.' });
      return;
    }
    next(err);
  } finally {
    conn.release();
  }
});

// DELETE
adminVocabularyRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await executeSql('DELETE FROM vocabulary WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy từ vựng cần xóa.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});
