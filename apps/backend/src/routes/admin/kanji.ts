import { Router } from 'express';
import { z } from 'zod';
import { kanaToRomaji, parseSvgPathToPoints } from '@sakura/shared';
import type { ResultSetHeader } from 'mysql2/promise';
import { executeSql, pool, queryOne, queryRows } from '../../db/pool.js';

export const adminKanjiRouter = Router();
export const adminRadicalsRouter = Router();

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

const optNullableNum = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
  z.number().nullable()
);

function fmtDt(val: unknown): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(String(val));
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

// ============================================================================
// KANJI FULL CRUD (with readings, radicals, KanjiVG strokes & compound vocab)
// ============================================================================
const readingInputSchema = z.object({
  readingType: z.enum(['on', 'kun', 'nanori']),
  readingKana: z.string().trim().min(1).max(64),
  readingRomaji: optNullableStr(80).optional(),
  isCommon: z.boolean().default(true),
});

const kanjiRadicalInputSchema = z.object({
  radicalId: z.coerce.number().int().positive(),
  isPrimary: z.boolean().default(false),
  position: optNullableStr(40).optional(),
});

const strokeInputSchema = z.object({
  strokeNumber: z.coerce.number().int().min(1).max(40),
  svgPath: z.string().trim().min(3),
  strokeType: optNullableStr(32).optional(),
  startX: optNullableNum.optional(),
  startY: optNullableNum.optional(),
  labelX: optNullableNum.optional(),
  labelY: optNullableNum.optional(),
});

const compoundVocabInputSchema = z.object({
  vocabularyId: z.coerce.number().int().positive(),
  isPrimaryExample: z.boolean().default(false),
});

const kanjiUpsertSchema = z.object({
  characterJa: z.string().trim().min(1).max(8),
  unicodeHex: optNullableStr(16).optional(),
  hanViet: z.string().trim().min(1).max(120),
  meaningVi: z.string().trim().min(1).max(255),
  meaningEn: optDefaultStr(255, ''),
  strokeCount: z.coerce.number().int().min(1).max(40),
  jlptLevelId: z.coerce.number().int().positive(),
  grade: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(1).max(10).nullable()
  ).optional(),
  frequencyRank: optNullablePosInt.optional(),
  primaryRadicalId: optNullablePosInt.optional(),
  audioAssetId: optNullablePosInt.optional(),
  mnemonicVi: optNullableStr(2000).optional(),
  isOfficial: z.boolean().default(true),
  readings: z.array(readingInputSchema).optional(),
  radicals: z.array(kanjiRadicalInputSchema).optional(),
  strokes: z.array(strokeInputSchema).optional(),
  compoundVocabulary: z.array(compoundVocabInputSchema).optional(),
});

function computeUnicodeHex(ch: string): string {
  const cp = ch.codePointAt(0) ?? 0;
  return cp.toString(16).padStart(5, '0').toLowerCase();
}

async function loadKanjiDetail(id: number) {
  const row = await queryOne(
    `SELECT k.*, jl.code AS jlpt_code, r.character_ja AS primary_radical_char, r.name_vi AS primary_radical_name_vi
     FROM kanji k
     JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
     LEFT JOIN radicals r ON r.id = k.primary_radical_id
     WHERE k.id = ?`,
    [id]
  );
  if (!row) return null;

  const [readings, radicals, strokes, vocab] = await Promise.all([
    queryRows(
      'SELECT id, reading_type, reading_kana, reading_romaji, is_common FROM kanji_readings WHERE kanji_id = ? ORDER BY reading_type ASC, id ASC',
      [id]
    ),
    queryRows(
      `SELECT kr.radical_id, kr.is_primary, kr.position, r.radical_number, r.character_ja, r.name_vi, r.meaning_vi
       FROM kanji_radicals kr JOIN radicals r ON r.id = kr.radical_id
       WHERE kr.kanji_id = ? ORDER BY kr.is_primary DESC, r.radical_number ASC`,
      [id]
    ),
    queryRows(
      'SELECT id, stroke_number, svg_path, stroke_type, start_x, start_y, label_x, label_y FROM kanji_strokes WHERE kanji_id = ? ORDER BY stroke_number ASC',
      [id]
    ),
    queryRows(
      `SELECT kv.vocabulary_id, kv.is_primary_example, v.kanji, v.hiragana, v.primary_meaning_vi
       FROM kanji_vocabulary kv JOIN vocabulary v ON v.id = kv.vocabulary_id
       WHERE kv.kanji_id = ?
       ORDER BY kv.is_primary_example DESC, v.id ASC`,
      [id]
    ),
  ]);

  return {
    id: Number(row.id),
    characterJa: String(row.character_ja),
    unicodeHex: String(row.unicode_hex),
    hanViet: String(row.han_viet),
    meaningVi: String(row.meaning_vi),
    meaningEn: String(row.meaning_en),
    strokeCount: Number(row.stroke_count),
    jlptLevelId: Number(row.jlpt_level_id),
    jlptCode: String(row.jlpt_code),
    grade: row.grade ? Number(row.grade) : null,
    frequencyRank: row.frequency_rank ? Number(row.frequency_rank) : null,
    primaryRadicalId: row.primary_radical_id ? Number(row.primary_radical_id) : null,
    primaryRadicalChar: row.primary_radical_char ? String(row.primary_radical_char) : null,
    primaryRadicalNameVi: row.primary_radical_name_vi ? String(row.primary_radical_name_vi) : null,
    audioAssetId: row.audio_asset_id ? Number(row.audio_asset_id) : null,
    mnemonicVi: row.mnemonic_vi ? String(row.mnemonic_vi) : null,
    isOfficial: Boolean(row.is_official),
    createdAt: fmtDt(row.created_at),
    updatedAt: fmtDt(row.updated_at),
    readings: readings.map((r) => ({
      id: Number(r.id),
      readingType: String(r.reading_type) as 'on' | 'kun' | 'nanori',
      readingKana: String(r.reading_kana),
      readingRomaji: String(r.reading_romaji),
      isCommon: Boolean(r.is_common),
    })),
    radicals: radicals.map((r) => ({
      radicalId: Number(r.radical_id),
      radicalNumber: Number(r.radical_number),
      characterJa: String(r.character_ja),
      nameVi: String(r.name_vi),
      meaningVi: String(r.meaning_vi),
      isPrimary: Boolean(r.is_primary),
      position: r.position ? String(r.position) : null,
    })),
    strokes: strokes.map((s) => ({
      id: Number(s.id),
      strokeNumber: Number(s.stroke_number),
      svgPath: String(s.svg_path),
      strokeType: s.stroke_type ? String(s.stroke_type) : null,
      startX: s.start_x !== null && s.start_x !== undefined ? Number(s.start_x) : null,
      startY: s.start_y !== null && s.start_y !== undefined ? Number(s.start_y) : null,
      labelX: s.label_x !== null && s.label_x !== undefined ? Number(s.label_x) : null,
      labelY: s.label_y !== null && s.label_y !== undefined ? Number(s.label_y) : null,
    })),
    compoundVocabulary: vocab.map((v) => ({
      id: Number(v.vocabulary_id),
      vocabularyId: Number(v.vocabulary_id),
      isPrimaryExample: Boolean(v.is_primary_example),
      kanji: v.kanji ? String(v.kanji) : null,
      hiragana: String(v.hiragana),
      primaryMeaningVi: String(v.primary_meaning_vi),
    })),
  };
}

adminKanjiRouter.get('/', async (req, res, next) => {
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
    if (typeof req.query.radicalId === 'string' && /^\d+$/.test(req.query.radicalId)) {
      conds.push('k.primary_radical_id = ?');
      params.push(Number(req.query.radicalId));
    }
    if (typeof req.query.search === 'string' && req.query.search.trim().length > 0) {
      const s = req.query.search.trim();
      const like = `%${s}%`;
      if (/^\d+$/.test(s)) {
        conds.push('(k.id = ? OR k.character_ja LIKE ? OR k.han_viet LIKE ? OR k.meaning_vi LIKE ? OR k.meaning_en LIKE ?)');
        params.push(Number(s), like, like, like, like);
      } else {
        conds.push('(k.character_ja LIKE ? OR k.han_viet LIKE ? OR k.meaning_vi LIKE ? OR k.meaning_en LIKE ?)');
        params.push(like, like, like, like);
      }
    }

    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const [countRow, rows] = await Promise.all([
      queryOne(`SELECT COUNT(*) AS total FROM kanji k JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id ${whereClause}`, params),
      queryRows(
        `SELECT k.id, k.character_ja, k.unicode_hex, k.han_viet, k.meaning_vi, k.meaning_en, k.stroke_count,
                k.jlpt_level_id, jl.code AS jlpt_code, k.primary_radical_id, r.name_vi AS primary_radical_name_vi,
                k.is_official,
                (SELECT COUNT(*) FROM kanji_strokes ks WHERE ks.kanji_id = k.id) AS svg_stroke_count,
                (SELECT COUNT(*) FROM kanji_readings kr WHERE kr.kanji_id = k.id) AS reading_count
         FROM kanji k
         JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
         LEFT JOIN radicals r ON r.id = k.primary_radical_id
         ${whereClause}
         ORDER BY k.id DESC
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
        characterJa: String(r.character_ja),
        unicodeHex: String(r.unicode_hex),
        hanViet: String(r.han_viet),
        meaningVi: String(r.meaning_vi),
        meaningEn: String(r.meaning_en),
        strokeCount: Number(r.stroke_count),
        svgStrokeCount: Number(r.svg_stroke_count ?? 0),
        readingCount: Number(r.reading_count ?? 0),
        jlptLevelId: Number(r.jlpt_level_id),
        jlptCode: String(r.jlpt_code),
        primaryRadicalId: r.primary_radical_id ? Number(r.primary_radical_id) : null,
        primaryRadicalNameVi: r.primary_radical_name_vi ? String(r.primary_radical_name_vi) : null,
        isOfficial: Boolean(r.is_official),
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminKanjiRouter.get('/:id', async (req, res, next) => {
  try {
    const item = await loadKanjiDetail(Number(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy chữ Kanji.' });
      return;
    }
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

async function syncKanjiChildren(
  conn: import('mysql2/promise').PoolConnection,
  kanjiId: number,
  data: z.infer<typeof kanjiUpsertSchema>
) {
  if (data.readings !== undefined) {
    await conn.execute('DELETE FROM kanji_readings WHERE kanji_id = ?', [kanjiId]);
    for (const r of data.readings) {
      const romaji = (r.readingRomaji && r.readingRomaji.trim()) || kanaToRomaji(r.readingKana.replace(/\./g, ''));
      await conn.execute(
        'INSERT IGNORE INTO kanji_readings (kanji_id, reading_type, reading_kana, reading_romaji, is_common) VALUES (?, ?, ?, ?, ?)',
        [kanjiId, r.readingType, r.readingKana, romaji, r.isCommon ? 1 : 0]
      );
    }
  }

  if (data.radicals !== undefined) {
    await conn.execute('DELETE FROM kanji_radicals WHERE kanji_id = ?', [kanjiId]);
    for (const rad of data.radicals) {
      await conn.execute(
        'INSERT IGNORE INTO kanji_radicals (kanji_id, radical_id, is_primary, position) VALUES (?, ?, ?, ?)',
        [kanjiId, rad.radicalId, rad.isPrimary ? 1 : 0, rad.position ?? null]
      );
    }
  } else if (data.primaryRadicalId) {
    await conn.execute(
      'INSERT IGNORE INTO kanji_radicals (kanji_id, radical_id, is_primary) VALUES (?, ?, 1)',
      [kanjiId, data.primaryRadicalId]
    );
  }

  if (data.strokes !== undefined) {
    await conn.execute('DELETE FROM kanji_strokes WHERE kanji_id = ?', [kanjiId]);
    for (const s of data.strokes) {
      let startX: number | null = s.startX ?? null;
      let startY: number | null = s.startY ?? null;
      if (startX === null || startY === null) {
        try {
          const pts = parseSvgPathToPoints(s.svgPath, 8);
          if (pts.length > 0) {
            if (startX === null) startX = Number(pts[0]!.x.toFixed(2));
            if (startY === null) startY = Number(pts[0]!.y.toFixed(2));
          }
        } catch {
          // leave coordinates null if custom SVG syntax
        }
      }
      const labelX = s.labelX ?? startX;
      const labelY = s.labelY ?? startY;
      await conn.execute(
        `INSERT INTO kanji_strokes (kanji_id, stroke_number, svg_path, stroke_type, start_x, start_y, label_x, label_y)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [kanjiId, s.strokeNumber, s.svgPath, s.strokeType ?? null, startX, startY, labelX, labelY]
      );
    }
  }

  if (data.compoundVocabulary !== undefined) {
    await conn.execute('DELETE FROM kanji_vocabulary WHERE kanji_id = ?', [kanjiId]);
    for (const cv of data.compoundVocabulary) {
      await conn.execute(
        'INSERT IGNORE INTO kanji_vocabulary (kanji_id, vocabulary_id, is_primary_example) VALUES (?, ?, ?)',
        [kanjiId, cv.vocabularyId, cv.isPrimaryExample ? 1 : 0]
      );
    }
  }
}

adminKanjiRouter.post('/', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const data = kanjiUpsertSchema.parse(req.body);
    const unicodeHex = (data.unicodeHex && data.unicodeHex.trim()) || computeUnicodeHex(data.characterJa);

    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO kanji (character_ja, unicode_hex, han_viet, meaning_vi, meaning_en, stroke_count, jlpt_level_id, grade, frequency_rank, primary_radical_id, audio_asset_id, mnemonic_vi, is_official)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.characterJa,
        unicodeHex,
        data.hanViet.toUpperCase(),
        data.meaningVi,
        data.meaningEn || data.meaningVi,
        data.strokeCount,
        data.jlptLevelId,
        data.grade ?? null,
        data.frequencyRank ?? null,
        data.primaryRadicalId ?? null,
        data.audioAssetId ?? null,
        data.mnemonicVi ?? null,
        data.isOfficial ? 1 : 0,
      ]
    );
    const newId = Number(result.insertId);
    await syncKanjiChildren(conn, newId, data);
    await conn.commit();

    const item = await loadKanjiDetail(newId);
    res.status(201).json({ created: true, item });
  } catch (err: unknown) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Chữ Kanji này đã tồn tại trong cơ sở dữ liệu.' });
      return;
    }
    next(err);
  } finally {
    conn.release();
  }
});

adminKanjiRouter.put('/:id', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT id FROM kanji WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy chữ Kanji cần cập nhật.' });
      return;
    }

    const data = kanjiUpsertSchema.parse(req.body);
    const unicodeHex = (data.unicodeHex && data.unicodeHex.trim()) || computeUnicodeHex(data.characterJa);

    await conn.beginTransaction();
    await conn.execute(
      `UPDATE kanji
       SET character_ja = ?, unicode_hex = ?, han_viet = ?, meaning_vi = ?, meaning_en = ?,
           stroke_count = ?, jlpt_level_id = ?, grade = ?, frequency_rank = ?,
           primary_radical_id = ?, audio_asset_id = ?, mnemonic_vi = ?, is_official = ?
       WHERE id = ?`,
      [
        data.characterJa,
        unicodeHex,
        data.hanViet.toUpperCase(),
        data.meaningVi,
        data.meaningEn || data.meaningVi,
        data.strokeCount,
        data.jlptLevelId,
        data.grade ?? null,
        data.frequencyRank ?? null,
        data.primaryRadicalId ?? null,
        data.audioAssetId ?? null,
        data.mnemonicVi ?? null,
        data.isOfficial ? 1 : 0,
        id,
      ]
    );
    await syncKanjiChildren(conn, id, data);
    await conn.commit();

    const item = await loadKanjiDetail(id);
    res.json({ updated: true, item });
  } catch (err: unknown) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Ký tự Kanji bị trùng với mục khác.' });
      return;
    }
    next(err);
  } finally {
    conn.release();
  }
});

adminKanjiRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await executeSql('DELETE FROM kanji WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy chữ Kanji cần xóa.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// RADICALS FULL CRUD (214+ Kangxi Radicals)
// ============================================================================
const radicalUpsertSchema = z.object({
  radicalNumber: z.coerce.number().int().min(1).max(999),
  characterJa: z.string().trim().min(1).max(8),
  variantForms: optNullableStr(64).optional(),
  nameVi: z.string().trim().min(1).max(120),
  nameJa: z.string().trim().min(1).max(120),
  meaningVi: z.string().trim().min(1).max(200),
  meaningEn: optDefaultStr(200, ''),
  strokeCount: z.coerce.number().int().min(1).max(30),
  positionHint: optNullableStr(64).optional(),
  mnemonicVi: optNullableStr(2000).optional(),
});

function serializeRadical(r: Record<string, unknown>) {
  return {
    id: Number(r.id),
    radicalNumber: Number(r.radical_number),
    characterJa: String(r.character_ja),
    variantForms: r.variant_forms ? String(r.variant_forms) : null,
    nameVi: String(r.name_vi),
    nameJa: String(r.name_ja),
    meaningVi: String(r.meaning_vi),
    meaningEn: String(r.meaning_en),
    strokeCount: Number(r.stroke_count),
    positionHint: r.position_hint ? String(r.position_hint) : null,
    mnemonicVi: r.mnemonic_vi ? String(r.mnemonic_vi) : null,
    kanjiCount: r.kanji_count !== undefined ? Number(r.kanji_count) : undefined,
  };
}

adminRadicalsRouter.get('/', async (req, res, next) => {
  try {
    const conds: string[] = [];
    const params: unknown[] = [];
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const like = `%${req.query.search.trim()}%`;
      conds.push(
        '(r.character_ja LIKE ? OR r.name_vi LIKE ? OR r.name_ja LIKE ? OR r.meaning_vi LIKE ? OR CAST(r.radical_number AS CHAR) = ?)'
      );
      params.push(like, like, like, like, req.query.search.trim());
    }
    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = await queryRows(
      `SELECT r.*, (SELECT COUNT(*) FROM kanji_radicals kr WHERE kr.radical_id = r.id) AS kanji_count
       FROM radicals r ${whereClause} ORDER BY r.radical_number ASC`,
      params
    );
    res.json({
      total: rows.length,
      items: rows.map((r) => serializeRadical(r as Record<string, unknown>)),
    });
  } catch (err) {
    next(err);
  }
});

adminRadicalsRouter.get('/:id', async (req, res, next) => {
  try {
    const row = await queryOne('SELECT * FROM radicals WHERE id = ?', [Number(req.params.id)]);
    if (!row) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bộ thủ.' });
      return;
    }
    res.json({ item: serializeRadical(row as Record<string, unknown>) });
  } catch (err) {
    next(err);
  }
});

adminRadicalsRouter.post('/', async (req, res, next) => {
  try {
    const data = radicalUpsertSchema.parse(req.body);
    const result = await executeSql(
      `INSERT INTO radicals (radical_number, character_ja, variant_forms, name_vi, name_ja, meaning_vi, meaning_en, stroke_count, position_hint, mnemonic_vi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.radicalNumber,
        data.characterJa,
        data.variantForms ?? null,
        data.nameVi,
        data.nameJa,
        data.meaningVi,
        data.meaningEn || data.meaningVi,
        data.strokeCount,
        data.positionHint ?? null,
        data.mnemonicVi ?? null,
      ]
    );
    const row = await queryOne('SELECT * FROM radicals WHERE id = ?', [result.insertId]);
    res.status(201).json({ created: true, item: row ? serializeRadical(row as Record<string, unknown>) : null });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Số thứ tự bộ thủ đã tồn tại.' });
      return;
    }
    next(err);
  }
});

adminRadicalsRouter.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const data = radicalUpsertSchema.parse(req.body);
    const result = await executeSql(
      `UPDATE radicals
       SET radical_number = ?, character_ja = ?, variant_forms = ?, name_vi = ?, name_ja = ?,
           meaning_vi = ?, meaning_en = ?, stroke_count = ?, position_hint = ?, mnemonic_vi = ?
       WHERE id = ?`,
      [
        data.radicalNumber,
        data.characterJa,
        data.variantForms ?? null,
        data.nameVi,
        data.nameJa,
        data.meaningVi,
        data.meaningEn || data.meaningVi,
        data.strokeCount,
        data.positionHint ?? null,
        data.mnemonicVi ?? null,
        id,
      ]
    );
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bộ thủ cần cập nhật.' });
      return;
    }
    const row = await queryOne('SELECT * FROM radicals WHERE id = ?', [id]);
    res.json({ updated: true, item: row ? serializeRadical(row as Record<string, unknown>) : null });
  } catch (err) {
    next(err);
  }
});

adminRadicalsRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await executeSql('DELETE FROM radicals WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bộ thủ cần xóa.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});
