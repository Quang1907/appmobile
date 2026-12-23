import crypto from 'node:crypto';
import {
  AI_PROMPT_VERSION,
  AI_VALIDATION_VERSION,
  buildSentenceFingerprintSource,
  validateSentenceNineCriteria,
  type AiSentenceValidationPayload,
  type AiValidationStatus,
} from '@sakura/shared';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

let schemaReadyPromise: Promise<void> | null = null;

/**
 * Section V: Safely extends existing `sentence_quality_audits` table (no duplicate tables!)
 * and adds immutable `sentence_validation_history` + restart-safe `sentence_validation_queue`.
 */
export function ensureSentenceValidationSchema(): Promise<void> {
  if (schemaReadyPromise) return schemaReadyPromise;
  schemaReadyPromise = (async () => {
    await executeSql(`
      CREATE TABLE IF NOT EXISTS sentence_quality_audits (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        sentence_id INT UNSIGNED NOT NULL,
        grammar_id INT UNSIGNED NULL,
        lesson_id INT UNSIGNED NULL,
        audit_version VARCHAR(24) NOT NULL DEFAULT 'v1.0.1',
        source_hash CHAR(64) NOT NULL DEFAULT '',
        audit_status ENUM('VERIFIED','NEEDS_FIX','FIXED','NEEDS_CONTEXT','INSUFFICIENT_DATA') NOT NULL DEFAULT 'VERIFIED',
        overall_score TINYINT UNSIGNED NOT NULL DEFAULT 100,
        criteria_json JSON NULL,
        inter_clause_json JSON NULL,
        issues_json JSON NULL,
        required_context_vi VARCHAR(500) NULL,
        suggested_fix_ja VARCHAR(500) NULL,
        suggested_fix_vi VARCHAR(500) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_sentence_quality_sentence (sentence_id),
        KEY idx_sqa_status (audit_status),
        KEY idx_sqa_grammar (grammar_id),
        KEY idx_sqa_version (audit_version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Add Section V AI Quality Control columns to `sentence_quality_audits` if not already present
    const existingCols = await queryRows(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sentence_quality_audits'`
    );
    const colSet = new Set(existingCols.map((r) => String(r.COLUMN_NAME)));

    const alterParts: string[] = [];
    const addCol = (name: string, ddl: string) => {
      if (!colSet.has(name)) alterParts.push(`ADD COLUMN ${name} ${ddl}`);
    };

    addCol('japanese_sentence', 'VARCHAR(500) NULL');
    addCol('hiragana', 'VARCHAR(600) NULL');
    addCol('vietnamese_translation', 'VARCHAR(500) NULL');
    addCol('grammar_analysis_json', 'JSON NULL');
    addCol('vocabulary_analysis_json', 'JSON NULL');
    addCol('context_domain', 'VARCHAR(40) NULL');
    addCol('validation_status', "ENUM('APPROVED','REJECTED','NEEDS_REVIEW','PENDING','STALE') NOT NULL DEFAULT 'PENDING'");
    addCol('grammar_score', 'TINYINT UNSIGNED NOT NULL DEFAULT 0');
    addCol('vocabulary_score', 'TINYINT UNSIGNED NOT NULL DEFAULT 0');
    addCol('semantic_score', 'TINYINT UNSIGNED NOT NULL DEFAULT 0');
    addCol('context_score', 'TINYINT UNSIGNED NOT NULL DEFAULT 0');
    addCol('naturalness_score', 'TINYINT UNSIGNED NOT NULL DEFAULT 0');
    addCol('translation_score', 'TINYINT UNSIGNED NOT NULL DEFAULT 0');
    addCol('hiragana_score', 'TINYINT UNSIGNED NOT NULL DEFAULT 0');
    addCol('validation_reason', 'TEXT NULL');
    addCol('correction_suggestion', 'TEXT NULL');
    addCol('context_requirements_json', 'JSON NULL');
    addCol('confidence', 'DECIMAL(4,3) NOT NULL DEFAULT 0.000');
    addCol('ai_model', 'VARCHAR(80) NOT NULL DEFAULT \'sakura-ai-qc-engine-v1\'');
    addCol('prompt_version', 'VARCHAR(32) NOT NULL DEFAULT \'prompt-v1.0.0\'');
    addCol('validation_version', 'VARCHAR(32) NOT NULL DEFAULT \'ai-qc-v1.0.0\'');
    addCol('fingerprint', 'CHAR(64) NULL');
    addCol('validated_at', 'TIMESTAMP NULL');

    if (alterParts.length > 0) {
      await executeSql(`ALTER TABLE sentence_quality_audits ${alterParts.join(', ')}`);
    }

    // Add index on validation_status + fingerprint if missing
    const existingIdx = await queryRows(
      `SELECT DISTINCT INDEX_NAME FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sentence_quality_audits'`
    );
    const idxSet = new Set(existingIdx.map((r) => String(r.INDEX_NAME)));
    if (!idxSet.has('idx_sqa_validation_status')) {
      await executeSql('CREATE INDEX idx_sqa_validation_status ON sentence_quality_audits (validation_status, sentence_id)');
    }
    if (!idxSet.has('idx_sqa_fingerprint')) {
      await executeSql('CREATE INDEX idx_sqa_fingerprint ON sentence_quality_audits (fingerprint)');
    }

    // Immutable history table (Section VI & XII: never overwrite old error history!)
    await executeSql(`
      CREATE TABLE IF NOT EXISTS sentence_validation_history (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        sentence_id INT UNSIGNED NOT NULL,
        action_type ENUM('AI_VALIDATE','MANUAL_APPROVE','MANUAL_REJECT','MARK_STALE','CORRECTION') NOT NULL,
        previous_status VARCHAR(24) NULL,
        new_status VARCHAR(24) NOT NULL,
        japanese_sentence VARCHAR(500) NOT NULL,
        hiragana VARCHAR(600) NULL,
        vietnamese_translation VARCHAR(500) NULL,
        scores_json JSON NULL,
        errors_json JSON NULL,
        reason TEXT NULL,
        correction_suggestion TEXT NULL,
        ai_model VARCHAR(80) NULL,
        validation_version VARCHAR(32) NULL,
        actor_user_id INT UNSIGNED NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_svh_sentence (sentence_id, created_at),
        KEY idx_svh_status (new_status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Restart-safe persistent background scan queue with atomic worker locking (Section VII & XIII #11, #12)
    await executeSql(`
      CREATE TABLE IF NOT EXISTS sentence_validation_queue (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        sentence_id INT UNSIGNED NOT NULL,
        scope_label VARCHAR(80) NOT NULL DEFAULT 'all',
        status ENUM('QUEUED','PROCESSING','DONE','FAILED') NOT NULL DEFAULT 'QUEUED',
        worker_id VARCHAR(64) NULL,
        locked_at TIMESTAMP NULL,
        attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
        max_attempts TINYINT UNSIGNED NOT NULL DEFAULT 3,
        last_error TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_svq_sentence (sentence_id),
        KEY idx_svq_status_lock (status, locked_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  return schemaReadyPromise;
}

export interface ValidateSentenceOutcome {
  sentenceId: number;
  status: AiValidationStatus;
  reusedFromCache: boolean;
  payload: AiSentenceValidationPayload;
}

/**
 * Section IV, VI & XI: Validate a single sentence with fingerprint cache reuse.
 * - If APPROVED & fingerprint unchanged & !force -> reuses cached DB result with ZERO AI calls!
 * - Otherwise validates all 9 criteria, persists to `sentence_quality_audits`, and appends to `sentence_validation_history`.
 */
export async function validateAndPersistSentence(
  sentenceId: number,
  options?: { force?: boolean; aiModel?: string }
): Promise<ValidateSentenceOutcome | null> {
  await ensureSentenceValidationSchema();

  const row = await queryOne(
    `SELECT s.id, s.text_ja, s.reading_kana, s.meaning_vi, s.grammar_id, s.lesson_id,
            jl.code AS jlpt_code, g.title_ja AS grammar_title_ja, g.meaning_vi AS grammar_meaning_vi
     FROM sentences s
     JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
     LEFT JOIN grammar g ON g.id = s.grammar_id
     WHERE s.id = ?`,
    [sentenceId]
  );
  if (!row) return null;

  const textJa = String(row.text_ja ?? '');
  const readingKana = String(row.reading_kana ?? '');
  const meaningVi = String(row.meaning_vi ?? '');
  const grammarId = row.grammar_id ? Number(row.grammar_id) : null;
  const lessonId = row.lesson_id ? Number(row.lesson_id) : null;

  const existing = await queryOne(
    `SELECT validation_status, fingerprint, validation_version, grammar_score, vocabulary_score,
            semantic_score, context_score, naturalness_score, translation_score, hiragana_score,
            validation_reason, correction_suggestion, context_requirements_json, confidence, issues_json
     FROM sentence_quality_audits
     WHERE sentence_id = ?`,
    [sentenceId]
  );

  // Run deterministic + 9-criterion engine to compute context & fingerprint
  const evaluated = validateSentenceNineCriteria({
    sentenceId,
    japaneseSentence: textJa,
    hiragana: readingKana,
    vietnameseTranslation: meaningVi,
    grammarTitleJa: row.grammar_title_ja ? String(row.grammar_title_ja) : null,
    grammarMeaningVi: row.grammar_meaning_vi ? String(row.grammar_meaning_vi) : null,
    jlptCode: String(row.jlpt_code ?? ''),
  });

  const fingerprint = sha256(
    buildSentenceFingerprintSource({
      japaneseSentence: textJa,
      hiragana: readingKana,
      vietnameseTranslation: meaningVi,
      grammarId,
      contextDomain: evaluated.contextDomain,
      validationVersion: AI_VALIDATION_VERSION,
    })
  );

  // Section VI & XI: Reuse cached DB result when APPROVED (or REJECTED) and fingerprint + version unchanged!
  if (
    !options?.force &&
    existing &&
    existing.validation_status === 'APPROVED' &&
    existing.fingerprint === fingerprint &&
    existing.validation_version === AI_VALIDATION_VERSION
  ) {
    const cachedPayload: AiSentenceValidationPayload = {
      sentence_id: String(sentenceId),
      status: 'APPROVED',
      scores: {
        grammar: Number(existing.grammar_score),
        vocabulary: Number(existing.vocabulary_score),
        semantic: Number(existing.semantic_score),
        context: Number(existing.context_score),
        naturalness: Number(existing.naturalness_score),
        translation: Number(existing.translation_score),
        hiragana: Number(existing.hiragana_score),
      },
      errors: [],
      explanation: String(existing.validation_reason ?? 'Đã xác thực APPROVED từ bộ nhớ đệm DB.'),
      suggested_correction: existing.correction_suggestion ? String(existing.correction_suggestion) : null,
      context_requirements: [],
      confidence: Number(existing.confidence ?? 0.96),
    };
    return {
      sentenceId,
      status: 'APPROVED',
      reusedFromCache: true,
      payload: cachedPayload,
    };
  }

  const p = evaluated.payload;
  const aiModel = options?.aiModel ?? 'sakura-ai-qc-engine-v1';
  const prevStatus = existing ? String(existing.validation_status) : null;

  await executeSql(
    `INSERT INTO sentence_quality_audits
      (sentence_id, grammar_id, lesson_id, audit_version, source_hash, audit_status, overall_score,
       criteria_json, inter_clause_json, issues_json, required_context_vi, suggested_fix_ja, suggested_fix_vi,
       japanese_sentence, hiragana, vietnamese_translation, grammar_analysis_json, vocabulary_analysis_json,
       context_domain, validation_status, grammar_score, vocabulary_score, semantic_score, context_score,
       naturalness_score, translation_score, hiragana_score, validation_reason, correction_suggestion,
       context_requirements_json, confidence, ai_model, prompt_version, validation_version, fingerprint, validated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       grammar_id = VALUES(grammar_id),
       lesson_id = VALUES(lesson_id),
       audit_version = VALUES(audit_version),
       source_hash = VALUES(source_hash),
       audit_status = VALUES(audit_status),
       overall_score = VALUES(overall_score),
       criteria_json = VALUES(criteria_json),
       inter_clause_json = VALUES(inter_clause_json),
       issues_json = VALUES(issues_json),
       required_context_vi = VALUES(required_context_vi),
       suggested_fix_ja = VALUES(suggested_fix_ja),
       suggested_fix_vi = VALUES(suggested_fix_vi),
       japanese_sentence = VALUES(japanese_sentence),
       hiragana = VALUES(hiragana),
       vietnamese_translation = VALUES(vietnamese_translation),
       grammar_analysis_json = VALUES(grammar_analysis_json),
       vocabulary_analysis_json = VALUES(vocabulary_analysis_json),
       context_domain = VALUES(context_domain),
       validation_status = VALUES(validation_status),
       grammar_score = VALUES(grammar_score),
       vocabulary_score = VALUES(vocabulary_score),
       semantic_score = VALUES(semantic_score),
       context_score = VALUES(context_score),
       naturalness_score = VALUES(naturalness_score),
       translation_score = VALUES(translation_score),
       hiragana_score = VALUES(hiragana_score),
       validation_reason = VALUES(validation_reason),
       correction_suggestion = VALUES(correction_suggestion),
       context_requirements_json = VALUES(context_requirements_json),
       confidence = VALUES(confidence),
       ai_model = VALUES(ai_model),
       prompt_version = VALUES(prompt_version),
       validation_version = VALUES(validation_version),
       fingerprint = VALUES(fingerprint),
       validated_at = NOW()`,
    [
      sentenceId,
      grammarId,
      lessonId,
      evaluated.audit.auditVersion,
      fingerprint,
      evaluated.audit.status,
      evaluated.audit.overallScore,
      JSON.stringify(evaluated.audit.criteria),
      JSON.stringify(evaluated.audit.interClause),
      JSON.stringify(p.errors),
      evaluated.audit.requiredContextVi,
      p.suggested_correction,
      evaluated.audit.suggestedFixVi,
      textJa,
      readingKana,
      meaningVi,
      JSON.stringify({
        grammarId,
        grammarTitleJa: row.grammar_title_ja ?? null,
        interClause: evaluated.audit.interClause,
      }),
      JSON.stringify({
        contextDomain: evaluated.contextDomain,
        hiraganaScore: p.scores.hiragana,
      }),
      evaluated.contextDomain,
      p.status,
      p.scores.grammar,
      p.scores.vocabulary,
      p.scores.semantic,
      p.scores.context,
      p.scores.naturalness,
      p.scores.translation,
      p.scores.hiragana,
      p.explanation,
      p.suggested_correction,
      JSON.stringify(p.context_requirements),
      p.confidence,
      aiModel,
      AI_PROMPT_VERSION,
      AI_VALIDATION_VERSION,
      fingerprint,
    ]
  );

  // Append immutable history entry (Section VI: never overwrite history!)
  await executeSql(
    `INSERT INTO sentence_validation_history
      (sentence_id, action_type, previous_status, new_status, japanese_sentence, hiragana, vietnamese_translation,
       scores_json, errors_json, reason, correction_suggestion, ai_model, validation_version)
     VALUES (?, 'AI_VALIDATE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      sentenceId,
      prevStatus,
      p.status,
      textJa,
      readingKana,
      meaningVi,
      JSON.stringify(p.scores),
      JSON.stringify(p.errors),
      p.explanation,
      p.suggested_correction,
      aiModel,
      AI_VALIDATION_VERSION,
    ]
  );

  return {
    sentenceId,
    status: p.status,
    reusedFromCache: false,
    payload: p,
  };
}

/**
 * Section IX: Mark affected sentences STALE whenever grammar, vocabulary, or sentence text changes,
 * and enqueue them automatically for re-validation.
 */
export async function markAffectedSentencesStale(params: {
  sentenceId?: number;
  grammarId?: number;
  actorUserId?: number | null;
  reason?: string;
}): Promise<number> {
  await ensureSentenceValidationSchema();

  const ids: number[] = [];
  if (params.sentenceId) {
    ids.push(params.sentenceId);
  } else if (params.grammarId) {
    const rows = await queryRows(
      `SELECT DISTINCT id FROM (
         SELECT id FROM sentences WHERE grammar_id = ?
         UNION
         SELECT sentence_id AS id FROM grammar_examples WHERE grammar_id = ?
       ) t`,
      [params.grammarId, params.grammarId]
    );
    for (const r of rows) ids.push(Number(r.id));
  }

  if (ids.length === 0) return 0;

  const placeholders = ids.map(() => '?').join(',');
  await executeSql(
    `UPDATE sentence_quality_audits
     SET validation_status = 'STALE'
     WHERE sentence_id IN (${placeholders})`,
    ids
  );

  for (const sid of ids) {
    await executeSql(
      `INSERT INTO sentence_validation_queue (sentence_id, scope_label, status, attempts, last_error)
       VALUES (?, 'stale', 'QUEUED', 0, NULL)
       ON DUPLICATE KEY UPDATE status = 'QUEUED', worker_id = NULL, locked_at = NULL, attempts = 0, last_error = NULL`,
      [sid]
    );
    const sRow = await queryOne('SELECT text_ja, reading_kana, meaning_vi FROM sentences WHERE id = ?', [sid]);
    if (sRow) {
      await executeSql(
        `INSERT INTO sentence_validation_history
          (sentence_id, action_type, previous_status, new_status, japanese_sentence, hiragana, vietnamese_translation, reason, actor_user_id)
         VALUES (?, 'MARK_STALE', 'APPROVED', 'STALE', ?, ?, ?, ?, ?)`,
        [
          sid,
          String(sRow.text_ja ?? ''),
          String(sRow.reading_kana ?? ''),
          String(sRow.meaning_vi ?? ''),
          params.reason ?? 'Dữ liệu liên quan đã thay đổi, chuyển sang STALE để xác thực lại.',
          params.actorUserId ?? null,
        ]
      );
    }
  }

  return ids.length;
}

/**
 * Section VII: Enqueue sentences into the persistent restart-safe queue by scope
 */
export async function enqueueValidationScan(params: {
  scopeType: 'all' | 'lesson' | 'grammar' | 'pending' | 'stale';
  scopeId?: number;
}): Promise<{ enqueued: number }> {
  await ensureSentenceValidationSchema();

  let rows: Array<Record<string, unknown>> = [];
  if (params.scopeType === 'lesson' && params.scopeId) {
    rows = await queryRows('SELECT id FROM sentences WHERE lesson_id = ?', [params.scopeId]);
  } else if (params.scopeType === 'grammar' && params.scopeId) {
    rows = await queryRows(
      `SELECT DISTINCT id FROM (
         SELECT id FROM sentences WHERE grammar_id = ?
         UNION
         SELECT sentence_id AS id FROM grammar_examples WHERE grammar_id = ?
       ) t`,
      [params.scopeId, params.scopeId]
    );
  } else if (params.scopeType === 'pending') {
    rows = await queryRows(
      `SELECT s.id FROM sentences s
       LEFT JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id
       WHERE sqa.sentence_id IS NULL OR sqa.validation_status = 'PENDING'`
    );
  } else if (params.scopeType === 'stale') {
    rows = await queryRows(
      `SELECT s.id FROM sentences s
       LEFT JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id
       WHERE sqa.sentence_id IS NULL
          OR sqa.validation_status IN ('STALE', 'PENDING')
          OR sqa.validation_version <> ?`,
      [AI_VALIDATION_VERSION]
    );
  } else {
    rows = await queryRows('SELECT id FROM sentences');
  }

  const label = params.scopeId ? `${params.scopeType}:${params.scopeId}` : params.scopeType;
  for (const r of rows) {
    await executeSql(
      `INSERT INTO sentence_validation_queue (sentence_id, scope_label, status, attempts, last_error)
       VALUES (?, ?, 'QUEUED', 0, NULL)
       ON DUPLICATE KEY UPDATE
         scope_label = VALUES(scope_label),
         status = IF(status = 'PROCESSING', status, 'QUEUED'),
         attempts = IF(status = 'PROCESSING', attempts, 0),
         last_error = NULL`,
      [Number(r.id), label]
    );
  }

  return { enqueued: rows.length };
}

/**
 * Section VII & XIII #11, #12: Atomic batch queue processor
 * - Recovers crashed worker locks older than 2 minutes (restart-safe!)
 * - Claims a batch atomically with `worker_id` so two concurrent workers NEVER process the same sentence!
 */
export async function processValidationQueueBatch(options?: {
  workerId?: string;
  batchSize?: number;
  force?: boolean;
}): Promise<{
  workerId: string;
  claimed: number;
  approved: number;
  rejected: number;
  needsReview: number;
  reusedFromCache: number;
  failed: number;
}> {
  await ensureSentenceValidationSchema();
  const workerId = options?.workerId ?? `worker-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  const batchSize = Math.min(200, Math.max(1, options?.batchSize ?? 50));

  // Recover orphaned locks from crashed/restarted workers (> 2 minutes old)
  await executeSql(
    `UPDATE sentence_validation_queue
     SET status = 'QUEUED', worker_id = NULL, locked_at = NULL
     WHERE status = 'PROCESSING' AND locked_at < (NOW() - INTERVAL 2 MINUTE)`
  );

  // Atomically claim up to `batchSize` queued rows for this workerId
  await executeSql(
    `UPDATE sentence_validation_queue
     SET status = 'PROCESSING', worker_id = ?, locked_at = NOW(), attempts = attempts + 1
     WHERE status = 'QUEUED' AND attempts < max_attempts
     ORDER BY id ASC
     LIMIT ?`,
    [workerId, batchSize]
  );

  const claimedRows = await queryRows(
    `SELECT id, sentence_id FROM sentence_validation_queue
     WHERE status = 'PROCESSING' AND worker_id = ?
     ORDER BY id ASC`,
    [workerId]
  );

  let approved = 0;
  let rejected = 0;
  let needsReview = 0;
  let reusedFromCache = 0;
  let failed = 0;

  for (const item of claimedRows) {
    const qid = Number(item.id);
    const sid = Number(item.sentence_id);
    try {
      const outcome = await validateAndPersistSentence(sid, { force: options?.force });
      if (outcome) {
        if (outcome.reusedFromCache) reusedFromCache += 1;
        if (outcome.status === 'APPROVED') approved += 1;
        else if (outcome.status === 'REJECTED') rejected += 1;
        else needsReview += 1;
      }
      await executeSql(
        `UPDATE sentence_validation_queue
         SET status = 'DONE', worker_id = NULL, locked_at = NULL, last_error = NULL
         WHERE id = ?`,
        [qid]
      );
    } catch (err) {
      failed += 1;
      await executeSql(
        `UPDATE sentence_validation_queue
         SET status = IF(attempts >= max_attempts, 'FAILED', 'QUEUED'),
             worker_id = NULL,
             locked_at = NULL,
             last_error = ?
         WHERE id = ?`,
        [String((err as Error)?.message ?? err).slice(0, 500), qid]
      );
    }
  }

  return {
    workerId,
    claimed: claimedRows.length,
    approved,
    rejected,
    needsReview,
    reusedFromCache,
    failed,
  };
}
