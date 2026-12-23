import { Router } from 'express';
import { z } from 'zod';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';
import {
  enqueueValidationScan,
  ensureSentenceValidationSchema,
  processValidationQueueBatch,
  validateAndPersistSentence,
} from '../ai/sentenceValidation.service.js';

export const adminSentenceValidationRouter = Router();

// GET /api/admin/sentence-validation/summary
adminSentenceValidationRouter.get('/summary', async (_req, res, next) => {
  try {
    await ensureSentenceValidationSchema();
    const [totalRow, statusRows, queueRows] = await Promise.all([
      queryOne('SELECT COUNT(*) AS cnt FROM sentences'),
      queryRows(
        `SELECT validation_status, COUNT(*) AS cnt
         FROM sentence_quality_audits
         GROUP BY validation_status`
      ),
      queryRows(
        `SELECT status, COUNT(*) AS cnt
         FROM sentence_validation_queue
         GROUP BY status`
      ),
    ]);

    const counts: Record<string, number> = {
      APPROVED: 0,
      REJECTED: 0,
      NEEDS_REVIEW: 0,
      PENDING: 0,
      STALE: 0,
    };
    let auditedTotal = 0;
    for (const r of statusRows) {
      const st = String(r.validation_status);
      const cnt = Number(r.cnt ?? 0);
      counts[st] = cnt;
      auditedTotal += cnt;
    }
    const totalSentences = Number(totalRow?.cnt ?? 0);
    counts.PENDING += Math.max(0, totalSentences - auditedTotal);

    const queue: Record<string, number> = { QUEUED: 0, PROCESSING: 0, DONE: 0, FAILED: 0 };
    for (const q of queueRows) {
      queue[String(q.status)] = Number(q.cnt ?? 0);
    }

    res.json({
      totalSentences,
      counts,
      queue,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/sentence-validation/list
adminSentenceValidationRouter.get('/list', async (req, res, next) => {
  try {
    await ensureSentenceValidationSchema();
    const { status, lessonId, grammarId, errorType, fromDate, toDate, page = '1', limit = '30' } = req.query;

    const conds: string[] = ['1=1'];
    const params: unknown[] = [];

    if (typeof status === 'string' && ['APPROVED', 'REJECTED', 'NEEDS_REVIEW', 'PENDING', 'STALE'].includes(status)) {
      conds.push('COALESCE(sqa.validation_status, \'PENDING\') = ?');
      params.push(status);
    }
    if (typeof lessonId === 'string' && /^\d+$/.test(lessonId)) {
      conds.push('s.lesson_id = ?');
      params.push(Number(lessonId));
    }
    if (typeof grammarId === 'string' && /^\d+$/.test(grammarId)) {
      conds.push('s.grammar_id = ?');
      params.push(Number(grammarId));
    }
    if (typeof errorType === 'string' && errorType.trim().length > 0) {
      conds.push('CAST(sqa.issues_json AS CHAR) LIKE ?');
      params.push(`%"${errorType.trim().toUpperCase()}"%`);
    }
    if (typeof fromDate === 'string' && fromDate.trim().length > 0) {
      conds.push('sqa.validated_at >= ?');
      params.push(fromDate.trim());
    }
    if (typeof toDate === 'string' && toDate.trim().length > 0) {
      conds.push('sqa.validated_at <= ?');
      params.push(toDate.trim());
    }

    const lim = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 30));
    const pg = Math.max(1, parseInt(String(page), 10) || 1);
    const offset = (pg - 1) * lim;
    const whereSql = conds.join(' AND ');

    const [countRow, rows] = await Promise.all([
      queryOne(
        `SELECT COUNT(*) AS cnt
         FROM sentences s
         LEFT JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id
         WHERE ${whereSql}`,
        params
      ),
      queryRows(
        `SELECT s.id AS sentence_id, s.text_ja, s.reading_kana, s.meaning_vi, s.lesson_id, s.grammar_id,
                g.title_ja AS grammar_title_ja, ls.lesson_number, jl.code AS jlpt_code,
                COALESCE(sqa.validation_status, 'PENDING') AS validation_status,
                sqa.grammar_score, sqa.vocabulary_score, sqa.semantic_score, sqa.context_score,
                sqa.naturalness_score, sqa.translation_score, sqa.hiragana_score,
                sqa.validation_reason, sqa.correction_suggestion, sqa.issues_json,
                sqa.ai_model, sqa.validation_version, sqa.validated_at
         FROM sentences s
         JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
         LEFT JOIN grammar g ON g.id = s.grammar_id
         LEFT JOIN lessons ls ON ls.id = s.lesson_id
         LEFT JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id
         WHERE ${whereSql}
         ORDER BY FIELD(COALESCE(sqa.validation_status, 'PENDING'), 'REJECTED', 'NEEDS_REVIEW', 'STALE', 'PENDING', 'APPROVED'), s.id ASC
         LIMIT ? OFFSET ?`,
        [...params, lim, offset]
      ),
    ]);

    res.json({
      total: Number(countRow?.cnt ?? 0),
      page: pg,
      limit: lim,
      items: rows.map((r) => ({
        sentenceId: Number(r.sentence_id),
        textJa: String(r.text_ja),
        hiragana: String(r.reading_kana ?? ''),
        meaningVi: String(r.meaning_vi ?? ''),
        jlptCode: String(r.jlpt_code),
        lessonId: r.lesson_id ? Number(r.lesson_id) : null,
        lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
        grammarId: r.grammar_id ? Number(r.grammar_id) : null,
        grammarTitleJa: r.grammar_title_ja ? String(r.grammar_title_ja) : null,
        validationStatus: String(r.validation_status),
        scores: {
          grammar: Number(r.grammar_score ?? 0),
          vocabulary: Number(r.vocabulary_score ?? 0),
          semantic: Number(r.semantic_score ?? 0),
          context: Number(r.context_score ?? 0),
          naturalness: Number(r.naturalness_score ?? 0),
          translation: Number(r.translation_score ?? 0),
          hiragana: Number(r.hiragana_score ?? 0),
        },
        validationReason: r.validation_reason ? String(r.validation_reason) : null,
        correctionSuggestion: r.correction_suggestion ? String(r.correction_suggestion) : null,
        errors: typeof r.issues_json === 'string' ? JSON.parse(r.issues_json) : r.issues_json ?? [],
        aiModel: r.ai_model ? String(r.ai_model) : null,
        validationVersion: r.validation_version ? String(r.validation_version) : null,
        validatedAt: r.validated_at ?? null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/sentence-validation/:sentenceId/history
adminSentenceValidationRouter.get('/:sentenceId/history', async (req, res, next) => {
  try {
    await ensureSentenceValidationSchema();
    const sentenceId = Number(req.params.sentenceId);
    const rows = await queryRows(
      `SELECT id, action_type, previous_status, new_status, japanese_sentence, hiragana,
              vietnamese_translation, scores_json, errors_json, reason, correction_suggestion,
              ai_model, validation_version, actor_user_id, created_at
       FROM sentence_validation_history
       WHERE sentence_id = ?
       ORDER BY id DESC
       LIMIT 50`,
      [sentenceId]
    );
    res.json({ sentenceId, history: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/sentence-validation/scan
adminSentenceValidationRouter.post('/scan', async (req, res, next) => {
  try {
    const body = z
      .object({
        scopeType: z.enum(['all', 'lesson', 'grammar', 'pending', 'stale']).default('stale'),
        scopeId: z.number().int().positive().optional(),
        batchSize: z.number().int().min(1).max(200).optional().default(50),
        force: z.boolean().optional().default(false),
      })
      .parse(req.body ?? {});

    const enq = await enqueueValidationScan({ scopeType: body.scopeType, scopeId: body.scopeId });
    const processed = await processValidationQueueBatch({
      batchSize: body.batchSize,
      force: body.force,
    });
    res.json({ enqueued: enq.enqueued, processed });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/sentence-validation/:sentenceId/revalidate
adminSentenceValidationRouter.post('/:sentenceId/revalidate', async (req, res, next) => {
  try {
    const sentenceId = Number(req.params.sentenceId);
    const result = await validateAndPersistSentence(sentenceId, { force: true });
    if (!result) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy câu.' });
      return;
    }
    res.json({ result });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/sentence-validation/:sentenceId/approve
adminSentenceValidationRouter.post('/:sentenceId/approve', async (req, res, next) => {
  try {
    await ensureSentenceValidationSchema();
    const sentenceId = Number(req.params.sentenceId);
    const note = typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim()
      : 'Phê duyệt thủ công bởi Quản trị viên.';

    const sRow = await queryOne('SELECT id, text_ja, reading_kana, meaning_vi FROM sentences WHERE id = ?', [sentenceId]);
    if (!sRow) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy câu.' });
      return;
    }
    const prev = await queryOne('SELECT validation_status FROM sentence_quality_audits WHERE sentence_id = ?', [sentenceId]);

    await executeSql(
      `UPDATE sentence_quality_audits
       SET validation_status = 'APPROVED', validation_reason = ?, validated_at = NOW()
       WHERE sentence_id = ?`,
      [note, sentenceId]
    );
    await executeSql(
      `INSERT INTO sentence_validation_history
        (sentence_id, action_type, previous_status, new_status, japanese_sentence, hiragana, vietnamese_translation, reason, actor_user_id)
       VALUES (?, 'MANUAL_APPROVE', ?, 'APPROVED', ?, ?, ?, ?, ?)`,
      [
        sentenceId,
        prev?.validation_status ? String(prev.validation_status) : null,
        String(sRow.text_ja),
        String(sRow.reading_kana ?? ''),
        String(sRow.meaning_vi ?? ''),
        note,
        req.user?.id ?? null,
      ]
    );
    res.json({ approved: true, sentenceId });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/sentence-validation/:sentenceId/reject
adminSentenceValidationRouter.post('/:sentenceId/reject', async (req, res, next) => {
  try {
    await ensureSentenceValidationSchema();
    const sentenceId = Number(req.params.sentenceId);
    const body = z
      .object({
        reason: z.string().min(3).max(500),
        correctionSuggestion: z.string().max(500).optional().nullable(),
      })
      .parse(req.body);

    const sRow = await queryOne('SELECT id, text_ja, reading_kana, meaning_vi FROM sentences WHERE id = ?', [sentenceId]);
    if (!sRow) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy câu.' });
      return;
    }
    const prev = await queryOne('SELECT validation_status FROM sentence_quality_audits WHERE sentence_id = ?', [sentenceId]);

    await executeSql(
      `UPDATE sentence_quality_audits
       SET validation_status = 'REJECTED', validation_reason = ?, correction_suggestion = ?, validated_at = NOW()
       WHERE sentence_id = ?`,
      [body.reason, body.correctionSuggestion ?? null, sentenceId]
    );
    await executeSql(
      `INSERT INTO sentence_validation_history
        (sentence_id, action_type, previous_status, new_status, japanese_sentence, hiragana, vietnamese_translation, reason, correction_suggestion, actor_user_id)
       VALUES (?, 'MANUAL_REJECT', ?, 'REJECTED', ?, ?, ?, ?, ?, ?)`,
      [
        sentenceId,
        prev?.validation_status ? String(prev.validation_status) : null,
        String(sRow.text_ja),
        String(sRow.reading_kana ?? ''),
        String(sRow.meaning_vi ?? ''),
        body.reason,
        body.correctionSuggestion ?? null,
        req.user?.id ?? null,
      ]
    );
    res.json({ rejected: true, sentenceId });
  } catch (err) {
    next(err);
  }
});
