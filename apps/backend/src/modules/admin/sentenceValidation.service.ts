import { AppError } from '../../shared/errors/AppError.js';
import {
  enqueueValidationScan,
  ensureSentenceValidationSchema,
  processValidationQueueBatch,
  validateAndPersistSentence,
} from '../ai/sentenceValidation.service.js';
import * as svRepo from './sentenceValidation.repository.js';
import type {
  AdminRejectSentenceInput,
  AdminValidationScanInput,
  ListValidationQuery,
} from './sentenceValidation.types.js';

export async function getValidationSummary() {
  await ensureSentenceValidationSchema();
  const [totalRow, statusRows, queueRows] = await svRepo.findValidationSummaryStats();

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

  return { totalSentences, counts, queue };
}

export async function listValidations(query: ListValidationQuery) {
  await ensureSentenceValidationSchema();
  const { status, lessonId, grammarId, errorType, fromDate, toDate, page = '1', limit = '30' } =
    query;

  const conds: string[] = ['1=1'];
  const params: unknown[] = [];

  if (
    typeof status === 'string' &&
    ['APPROVED', 'REJECTED', 'NEEDS_REVIEW', 'PENDING', 'STALE'].includes(status)
  ) {
    conds.push("COALESCE(sqa.validation_status, 'PENDING') = ?");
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

  const [countRow, rows] = await svRepo.findValidationList(whereSql, params, lim, offset);

  return {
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
  };
}

export async function getValidationHistory(sentenceId: number) {
  await ensureSentenceValidationSchema();
  const history = await svRepo.findValidationHistory(sentenceId);
  return { sentenceId, history };
}

export async function runValidationScan(body: AdminValidationScanInput) {
  const enq = await enqueueValidationScan({ scopeType: body.scopeType, scopeId: body.scopeId });
  const processed = await processValidationQueueBatch({
    batchSize: body.batchSize,
    force: body.force,
  });
  return { enqueued: enq.enqueued, processed };
}

export async function revalidateSentence(sentenceId: number) {
  const result = await validateAndPersistSentence(sentenceId, { force: true });
  if (!result) {
    throw AppError.notFound('Không tìm thấy câu.');
  }
  return { result };
}

export async function approveSentence(
  sentenceId: number,
  reason: string | undefined,
  actorUserId: number | null
) {
  await ensureSentenceValidationSchema();
  const note =
    typeof reason === 'string' && reason.trim()
      ? reason.trim()
      : 'Phê duyệt thủ công bởi Quản trị viên.';

  const sRow = await svRepo.findSentenceBasic(sentenceId);
  if (!sRow) {
    throw AppError.notFound('Không tìm thấy câu.');
  }
  const prev = await svRepo.findAuditStatus(sentenceId);

  await svRepo.approveSentenceAudit({
    sentenceId,
    note,
    previousStatus: prev?.validation_status ? String(prev.validation_status) : null,
    textJa: String(sRow.text_ja),
    readingKana: String(sRow.reading_kana ?? ''),
    meaningVi: String(sRow.meaning_vi ?? ''),
    actorUserId,
  });
  return { approved: true, sentenceId };
}

export async function rejectSentence(
  sentenceId: number,
  body: AdminRejectSentenceInput,
  actorUserId: number | null
) {
  await ensureSentenceValidationSchema();
  const sRow = await svRepo.findSentenceBasic(sentenceId);
  if (!sRow) {
    throw AppError.notFound('Không tìm thấy câu.');
  }
  const prev = await svRepo.findAuditStatus(sentenceId);

  await svRepo.rejectSentenceAudit({
    sentenceId,
    reason: body.reason,
    correctionSuggestion: body.correctionSuggestion ?? null,
    previousStatus: prev?.validation_status ? String(prev.validation_status) : null,
    textJa: String(sRow.text_ja),
    readingKana: String(sRow.reading_kana ?? ''),
    meaningVi: String(sRow.meaning_vi ?? ''),
    actorUserId,
  });
  return { rejected: true, sentenceId };
}
