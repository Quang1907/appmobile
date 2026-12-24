import { executeSql, queryOne, queryRows } from '../../db/pool.js';

export async function findValidationSummaryStats() {
  return Promise.all([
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
}

export async function findValidationList(
  whereSql: string,
  params: unknown[],
  limit: number,
  offset: number
) {
  return Promise.all([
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
      [...params, limit, offset]
    ),
  ]);
}

export async function findValidationHistory(sentenceId: number) {
  return queryRows(
    `SELECT id, action_type, previous_status, new_status, japanese_sentence, hiragana,
            vietnamese_translation, scores_json, errors_json, reason, correction_suggestion,
            ai_model, validation_version, actor_user_id, created_at
     FROM sentence_validation_history
     WHERE sentence_id = ?
     ORDER BY id DESC
     LIMIT 50`,
    [sentenceId]
  );
}

export async function findSentenceBasic(sentenceId: number) {
  return queryOne('SELECT id, text_ja, reading_kana, meaning_vi FROM sentences WHERE id = ?', [
    sentenceId,
  ]);
}

export async function findAuditStatus(sentenceId: number) {
  return queryOne(
    'SELECT validation_status FROM sentence_quality_audits WHERE sentence_id = ?',
    [sentenceId]
  );
}

export async function approveSentenceAudit(params: {
  sentenceId: number;
  note: string;
  previousStatus: string | null;
  textJa: string;
  readingKana: string;
  meaningVi: string;
  actorUserId: number | null;
}) {
  await executeSql(
    `UPDATE sentence_quality_audits
     SET validation_status = 'APPROVED', validation_reason = ?, validated_at = NOW()
     WHERE sentence_id = ?`,
    [params.note, params.sentenceId]
  );
  await executeSql(
    `INSERT INTO sentence_validation_history
      (sentence_id, action_type, previous_status, new_status, japanese_sentence, hiragana, vietnamese_translation, reason, actor_user_id)
     VALUES (?, 'MANUAL_APPROVE', ?, 'APPROVED', ?, ?, ?, ?, ?)`,
    [
      params.sentenceId,
      params.previousStatus,
      params.textJa,
      params.readingKana,
      params.meaningVi,
      params.note,
      params.actorUserId,
    ]
  );
}

export async function rejectSentenceAudit(params: {
  sentenceId: number;
  reason: string;
  correctionSuggestion: string | null;
  previousStatus: string | null;
  textJa: string;
  readingKana: string;
  meaningVi: string;
  actorUserId: number | null;
}) {
  await executeSql(
    `UPDATE sentence_quality_audits
     SET validation_status = 'REJECTED', validation_reason = ?, correction_suggestion = ?, validated_at = NOW()
     WHERE sentence_id = ?`,
    [params.reason, params.correctionSuggestion, params.sentenceId]
  );
  await executeSql(
    `INSERT INTO sentence_validation_history
      (sentence_id, action_type, previous_status, new_status, japanese_sentence, hiragana, vietnamese_translation, reason, correction_suggestion, actor_user_id)
     VALUES (?, 'MANUAL_REJECT', ?, 'REJECTED', ?, ?, ?, ?, ?, ?)`,
    [
      params.sentenceId,
      params.previousStatus,
      params.textJa,
      params.readingKana,
      params.meaningVi,
      params.reason,
      params.correctionSuggestion,
      params.actorUserId,
    ]
  );
}
