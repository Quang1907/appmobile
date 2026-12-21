import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader } from 'mysql2/promise';
import { executeSql, pool, queryOne, queryRows } from '../../db/pool.js';

export const adminReadingPassagesRouter = Router();

const optNullablePosInt = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
  z.number().int().positive().nullable()
);

const optStringArray = z.preprocess((v) => {
  if (v === '' || v === null || v === undefined) return null;
  if (typeof v === 'string') {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
}, z.array(z.string().trim().min(1)).min(2).nullable().optional());

const questionInputSchema = z.object({
  questionOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(50).optional()
  ),
  questionJa: z.string().trim().max(500).nullable().optional(),
  questionKana: z.string().trim().max(600).nullable().optional(),
  questionVi: z.string().trim().min(1).max(500),
  optionsJaJson: optStringArray,
  optionsKanaJson: optStringArray,
  optionsJson: z.preprocess(
    (v) => {
      if (typeof v === 'string') {
        try {
          return JSON.parse(v);
        } catch {
          return v;
        }
      }
      return v;
    },
    z.array(z.string().trim().min(1)).min(2, 'Mỗi câu hỏi cần ít nhất 2 lựa chọn')
  ),
  correctIndex: z.coerce.number().int().min(0).max(10).default(0),
  explanationVi: z.string().trim().min(1),
});

const readingUpsertSchema = z.object({
  slug: z.string().trim().min(1).max(96),
  jlptLevelId: z.coerce.number().int().positive(),
  lessonId: optNullablePosInt.optional(),
  titleJa: z.string().trim().min(1).max(200),
  titleVi: z.string().trim().min(1).max(200),
  textJa: z.string().trim().min(1),
  readingKana: z.string().trim().min(1),
  translationVi: z.string().trim().min(1),
  audioAssetId: optNullablePosInt.optional(),
  sortOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 1 : Number(v)),
    z.number().int().min(1).default(1)
  ),
  isOfficial: z.boolean().default(true),
  questions: z.array(questionInputSchema).optional(),
});

async function loadReadingPassageDetail(id: number) {
  const row = await queryOne(
    `SELECT rp.*, jl.code AS jlpt_code, ls.lesson_number, ls.title_vi AS lesson_title_vi
     FROM reading_passages rp
     JOIN jlpt_levels jl ON jl.id = rp.jlpt_level_id
     LEFT JOIN lessons ls ON ls.id = rp.lesson_id
     WHERE rp.id = ?`,
    [id]
  );
  if (!row) return null;

  const questions = await queryRows(
    `SELECT id, question_order, question_ja, question_kana, question_vi,
            options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
     FROM reading_passage_questions
     WHERE passage_id = ?
     ORDER BY question_order ASC, id ASC`,
    [id]
  );

  const parseStrArr = (raw: unknown): string[] => {
    if (Array.isArray(raw)) return raw.map(String);
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(String);
      } catch {
        return [];
      }
    }
    return [];
  };

  return {
    id: Number(row.id),
    slug: String(row.slug),
    jlptLevelId: Number(row.jlpt_level_id),
    jlptCode: String(row.jlpt_code),
    lessonId: row.lesson_id ? Number(row.lesson_id) : null,
    lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
    lessonTitleVi: row.lesson_title_vi ? String(row.lesson_title_vi) : null,
    titleJa: String(row.title_ja),
    titleVi: String(row.title_vi),
    textJa: String(row.text_ja),
    readingKana: String(row.reading_kana),
    translationVi: String(row.translation_vi),
    audioAssetId: row.audio_asset_id ? Number(row.audio_asset_id) : null,
    sortOrder: Number(row.sort_order),
    isOfficial: Boolean(row.is_official),
    createdAt: row.created_at ? new Date(String(row.created_at)).toISOString().replace('T', ' ').slice(0, 19) : null,
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString().replace('T', ' ').slice(0, 19) : null,
    questions: questions.map((q) => {
      const opts = parseStrArr(q.options_json);
      const optsJa = parseStrArr(q.options_ja_json);
      const optsKana = parseStrArr(q.options_kana_json);
      return {
        id: Number(q.id),
        questionOrder: Number(q.question_order),
        questionJa: q.question_ja ? String(q.question_ja) : null,
        questionKana: q.question_kana ? String(q.question_kana) : null,
        questionVi: String(q.question_vi),
        optionsJaJson: optsJa.length > 0 ? optsJa : null,
        optionsKanaJson: optsKana.length > 0 ? optsKana : null,
        optionsJson: opts,
        correctIndex: Number(q.correct_index),
        explanationVi: String(q.explanation_vi),
      };
    }),
  };
}

adminReadingPassagesRouter.get('/', async (req, res, next) => {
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
    if (typeof req.query.lessonId === 'string' && /^\d+$/.test(req.query.lessonId)) {
      conds.push('rp.lesson_id = ?');
      params.push(Number(req.query.lessonId));
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const s = req.query.search.trim();
      const like = `%${s}%`;
      if (/^\d+$/.test(s)) {
        conds.push('(rp.id = ? OR rp.slug LIKE ? OR rp.title_ja LIKE ? OR rp.title_vi LIKE ? OR rp.text_ja LIKE ?)');
        params.push(Number(s), like, like, like, like);
      } else {
        conds.push('(rp.slug LIKE ? OR rp.title_ja LIKE ? OR rp.title_vi LIKE ? OR rp.text_ja LIKE ?)');
        params.push(like, like, like, like);
      }
    }

    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const [countRow, rows] = await Promise.all([
      queryOne(
        `SELECT COUNT(*) AS total FROM reading_passages rp JOIN jlpt_levels jl ON jl.id = rp.jlpt_level_id ${whereClause}`,
        params
      ),
      queryRows(
        `SELECT rp.id, rp.slug, rp.jlpt_level_id, jl.code AS jlpt_code, rp.lesson_id,
                rp.title_ja, rp.title_vi, rp.sort_order, rp.is_official,
                (SELECT COUNT(*) FROM reading_passage_questions q WHERE q.passage_id = rp.id) AS question_count
         FROM reading_passages rp
         JOIN jlpt_levels jl ON jl.id = rp.jlpt_level_id
         ${whereClause}
         ORDER BY jl.sort_order ASC, rp.sort_order ASC, rp.id DESC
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
        jlptLevelId: Number(r.jlpt_level_id),
        jlptCode: String(r.jlpt_code),
        lessonId: r.lesson_id ? Number(r.lesson_id) : null,
        titleJa: String(r.title_ja),
        titleVi: String(r.title_vi),
        sortOrder: Number(r.sort_order),
        isOfficial: Boolean(r.is_official),
        questionCount: Number(r.question_count ?? 0),
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminReadingPassagesRouter.get('/:id', async (req, res, next) => {
  try {
    const item = await loadReadingPassageDetail(Number(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bài đọc hiểu.' });
      return;
    }
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

adminReadingPassagesRouter.post('/', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const data = readingUpsertSchema.parse(req.body);
    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO reading_passages (
         slug, jlpt_level_id, lesson_id, title_ja, title_vi, text_ja, reading_kana,
         translation_vi, audio_asset_id, sort_order, is_official
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.slug,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.titleJa,
        data.titleVi,
        data.textJa,
        data.readingKana,
        data.translationVi,
        data.audioAssetId ?? null,
        data.sortOrder,
        data.isOfficial ? 1 : 0,
      ]
    );
    const newId = Number(result.insertId);
    if (data.questions && data.questions.length > 0) {
      for (let i = 0; i < data.questions.length; i++) {
        const q = data.questions[i]!;
        const safeIdx = Math.min(q.correctIndex, Math.max(0, q.optionsJson.length - 1));
        await conn.execute(
          `INSERT INTO reading_passage_questions (
             passage_id, question_order, question_ja, question_kana, question_vi,
             options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newId,
            q.questionOrder ?? i + 1,
            q.questionJa ?? null,
            q.questionKana ?? null,
            q.questionVi,
            q.optionsJaJson ? JSON.stringify(q.optionsJaJson) : null,
            q.optionsKanaJson ? JSON.stringify(q.optionsKanaJson) : null,
            JSON.stringify(q.optionsJson),
            safeIdx,
            q.explanationVi,
          ]
        );
      }
    }
    await conn.commit();

    const item = await loadReadingPassageDetail(newId);
    res.status(201).json({ created: true, item });
  } catch (err: unknown) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Slug bài đọc hiểu đã tồn tại.' });
      return;
    }
    next(err);
  } finally {
    conn.release();
  }
});

adminReadingPassagesRouter.put('/:id', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT id FROM reading_passages WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bài đọc hiểu cần cập nhật.' });
      return;
    }
    const data = readingUpsertSchema.parse(req.body);
    await conn.beginTransaction();
    await conn.execute(
      `UPDATE reading_passages
       SET slug = ?, jlpt_level_id = ?, lesson_id = ?, title_ja = ?, title_vi = ?,
           text_ja = ?, reading_kana = ?, translation_vi = ?, audio_asset_id = ?,
           sort_order = ?, is_official = ?
       WHERE id = ?`,
      [
        data.slug,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.titleJa,
        data.titleVi,
        data.textJa,
        data.readingKana,
        data.translationVi,
        data.audioAssetId ?? null,
        data.sortOrder,
        data.isOfficial ? 1 : 0,
        id,
      ]
    );
    if (data.questions !== undefined) {
      await conn.execute('DELETE FROM reading_passage_questions WHERE passage_id = ?', [id]);
      for (let i = 0; i < data.questions.length; i++) {
        const q = data.questions[i]!;
        const safeIdx = Math.min(q.correctIndex, Math.max(0, q.optionsJson.length - 1));
        await conn.execute(
          `INSERT INTO reading_passage_questions (
             passage_id, question_order, question_ja, question_kana, question_vi,
             options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            q.questionOrder ?? i + 1,
            q.questionJa ?? null,
            q.questionKana ?? null,
            q.questionVi,
            q.optionsJaJson ? JSON.stringify(q.optionsJaJson) : null,
            q.optionsKanaJson ? JSON.stringify(q.optionsKanaJson) : null,
            JSON.stringify(q.optionsJson),
            safeIdx,
            q.explanationVi,
          ]
        );
      }
    }
    await conn.commit();

    const item = await loadReadingPassageDetail(id);
    res.json({ updated: true, item });
  } catch (err: unknown) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'DUPLICATE', message: 'Slug bài đọc hiểu bị trùng với bài khác.' });
      return;
    }
    next(err);
  } finally {
    conn.release();
  }
});

adminReadingPassagesRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await executeSql('DELETE FROM reading_passages WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bài đọc hiểu cần xóa.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});
