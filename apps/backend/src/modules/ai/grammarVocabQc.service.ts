import { sha256Hex as sha256 } from "../../shared/utils/crypto.js";
import {
  COMBO_QC_PROMPT_VERSION,
  COMBO_QC_VERSION,
  buildCombinationFingerprintSource,
  runIndependentCombinationQc,
  type ComboValidationStatus,
  type GrammarCompatibilityRule,
  type GrammarItem,
  type GrammarVocabCombinationQcPayload,
  type VocabularyItem,
} from "@sakura/shared";
import { executeSql, pool, queryOne, queryRows } from "../../db/pool.js";

let qcSchemaPromise: Promise<void> | null = null;

/**
 * Section 7: Persistent Grammar × Vocabulary Combination QC Database Schema
 * Additive tables only — never modifies or deletes existing vocabulary/grammar tables.
 */
export function ensureGrammarVocabQcSchema(): Promise<void> {
  if (qcSchemaPromise) return qcSchemaPromise;
  qcSchemaPromise = (async () => {
    await executeSql(`
      CREATE TABLE IF NOT EXISTS grammar_vocab_combinations (
        combination_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        grammar_id INT UNSIGNED NOT NULL,
        vocabulary_id INT UNSIGNED NOT NULL,
        grammar_name VARCHAR(200) NOT NULL,
        vocabulary VARCHAR(120) NOT NULL,
        vocabulary_type VARCHAR(60) NOT NULL,
        combination_pattern VARCHAR(200) NOT NULL,
        japanese_example VARCHAR(500) NOT NULL,
        hiragana VARCHAR(600) NOT NULL,
        vietnamese_translation VARCHAR(500) NOT NULL,
        grammar_explanation TEXT NOT NULL,
        vocabulary_explanation TEXT NOT NULL,
        usage_context TEXT NOT NULL,
        validation_status ENUM('APPROVED','REJECTED','NEEDS_REVIEW','PENDING','STALE') NOT NULL DEFAULT 'PENDING',
        grammar_score TINYINT UNSIGNED NOT NULL DEFAULT 0,
        vocabulary_score TINYINT UNSIGNED NOT NULL DEFAULT 0,
        semantic_score TINYINT UNSIGNED NOT NULL DEFAULT 0,
        naturalness_score TINYINT UNSIGNED NOT NULL DEFAULT 0,
        translation_score TINYINT UNSIGNED NOT NULL DEFAULT 0,
        reading_score TINYINT UNSIGNED NOT NULL DEFAULT 0,
        validation_reason TEXT NULL,
        correction_suggestion TEXT NULL,
        ai_model VARCHAR(80) NOT NULL DEFAULT 'sakura-combo-qc-v1',
        prompt_version VARCHAR(32) NOT NULL DEFAULT 'combo-prompt-v1.0.0',
        validation_version VARCHAR(32) NOT NULL DEFAULT 'combo-qc-v1.0.0',
        confidence DECIMAL(4,3) NOT NULL DEFAULT 0.000,
        fingerprint CHAR(64) NOT NULL,
        validated_at TIMESTAMP NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_gvc_grammar_vocab (grammar_id, vocabulary_id),
        KEY idx_gvc_grammar_status (grammar_id, validation_status, vocabulary_id),
        KEY idx_gvc_status (validation_status),
        KEY idx_gvc_vocab (vocabulary_id),
        KEY idx_gvc_fingerprint (fingerprint)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await executeSql(`
      CREATE TABLE IF NOT EXISTS grammar_vocab_combination_history (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        grammar_id INT UNSIGNED NOT NULL,
        vocabulary_id INT UNSIGNED NOT NULL,
        action_type ENUM('AI_VALIDATE','MARK_STALE','MANUAL_APPROVE','MANUAL_REJECT') NOT NULL,
        previous_status VARCHAR(24) NULL,
        new_status VARCHAR(24) NOT NULL,
        japanese_example VARCHAR(500) NULL,
        scores_json JSON NULL,
        errors_json JSON NULL,
        reason TEXT NULL,
        correction_suggestion TEXT NULL,
        ai_model VARCHAR(80) NULL,
        validation_version VARCHAR(32) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_gvch_pair (grammar_id, vocabulary_id, created_at),
        KEY idx_gvch_status (new_status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await executeSql(`
      CREATE TABLE IF NOT EXISTS grammar_vocab_scan_queue (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        grammar_id INT UNSIGNED NOT NULL,
        vocabulary_id INT UNSIGNED NOT NULL,
        scope_label VARCHAR(80) NOT NULL DEFAULT 'all',
        status ENUM('QUEUED','PROCESSING','DONE','FAILED') NOT NULL DEFAULT 'QUEUED',
        worker_id VARCHAR(64) NULL,
        locked_at TIMESTAMP NULL,
        attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
        max_attempts TINYINT UNSIGNED NOT NULL DEFAULT 3,
        last_error TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_gvsq_pair (grammar_id, vocabulary_id),
        KEY idx_gvsq_status_lock (status, locked_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  })().catch((err) => {
    qcSchemaPromise = null;
    throw err;
  });

  return qcSchemaPromise;
}

export interface PersistComboOutcome {
  grammarId: number;
  vocabularyId: number;
  status: ComboValidationStatus;
  reusedFromCache: boolean;
  attempts: number;
  payload: GrammarVocabCombinationQcPayload;
}

/**
 * Validates and persists a single (grammar, vocabulary) combination using the
 * two-step independent Generator + Validator pipeline, with SHA-256 fingerprint caching!
 */
export async function validateAndPersistCombination(params: {
  grammar: GrammarItem;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  force?: boolean;
  aiModel?: string;
}): Promise<PersistComboOutcome> {
  await ensureGrammarVocabQcSchema();

  const { grammar, rule, vocabulary } = params;
  const formulaJa = grammar.patterns[0]?.formulaJa || grammar.titleJa;
  const vocabSurface = vocabulary.kanji || vocabulary.hiragana;

  const fingerprint = sha256(
    buildCombinationFingerprintSource({
      grammarId: grammar.id,
      vocabularyId: vocabulary.id,
      grammarTitleJa: grammar.titleJa,
      grammarFormulaJa: formulaJa,
      vocabSurfaceJa: vocabSurface,
      vocabHiragana: vocabulary.hiragana,
      vocabMeaningVi: vocabulary.primaryMeaningVi,
      ruleRequiredConjugation: rule.requiredConjugation,
      ruleSuffixJa: rule.suffixJa,
      validationVersion: COMBO_QC_VERSION,
    }),
  );

  const existing = await queryOne(
    `SELECT validation_status, fingerprint, validation_version, combination_pattern,
            japanese_example, hiragana, vietnamese_translation, grammar_explanation,
            vocabulary_explanation, usage_context, grammar_score, vocabulary_score,
            semantic_score, naturalness_score, translation_score, reading_score,
            correction_suggestion, confidence
     FROM grammar_vocab_combinations
     WHERE grammar_id = ? AND vocabulary_id = ?`,
    [grammar.id, vocabulary.id],
  );

  // Reuse APPROVED DB result if fingerprint & validation version are unchanged!
  if (
    !params.force &&
    existing &&
    existing.validation_status === "APPROVED" &&
    existing.fingerprint === fingerprint &&
    existing.validation_version === COMBO_QC_VERSION
  ) {
    return {
      grammarId: grammar.id,
      vocabularyId: vocabulary.id,
      status: "APPROVED",
      reusedFromCache: true,
      attempts: 0,
      payload: {
        grammar_id: String(grammar.id),
        vocabulary_id: String(vocabulary.id),
        status: "APPROVED",
        combination_pattern: String(existing.combination_pattern),
        japanese_example: String(existing.japanese_example),
        hiragana: String(existing.hiragana),
        vietnamese_translation: String(existing.vietnamese_translation),
        grammar_explanation: String(existing.grammar_explanation),
        vocabulary_explanation: String(existing.vocabulary_explanation),
        usage_context: String(existing.usage_context),
        conjugated_segment_ja: "",
        scores: {
          grammar: Number(existing.grammar_score),
          vocabulary: Number(existing.vocabulary_score),
          semantic: Number(existing.semantic_score),
          naturalness: Number(existing.naturalness_score),
          translation: Number(existing.translation_score),
          reading: Number(existing.reading_score),
        },
        errors: [],
        correction_suggestion: existing.correction_suggestion
          ? String(existing.correction_suggestion)
          : null,
        confidence: Number(existing.confidence ?? 0.97),
      },
    };
  }

  const { payload, attempts } = runIndependentCombinationQc({
    grammar,
    rule,
    vocabulary,
  });
  const aiModel = params.aiModel ?? "sakura-combo-qc-v1";
  const prevStatus = existing ? String(existing.validation_status) : null;
  const reasonText =
    payload.errors.length > 0
      ? payload.errors.map((e) => `[${e.type}] ${e.description}`).join(" ")
      : "Tổ hợp vượt qua đầy đủ 5 nhóm tiêu chí kiểm định độc lập (A–E).";

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT INTO grammar_vocab_combinations
        (grammar_id, vocabulary_id, grammar_name, vocabulary, vocabulary_type, combination_pattern,
         japanese_example, hiragana, vietnamese_translation, grammar_explanation, vocabulary_explanation,
         usage_context, validation_status, grammar_score, vocabulary_score, semantic_score,
         naturalness_score, translation_score, reading_score, validation_reason, correction_suggestion,
         ai_model, prompt_version, validation_version, confidence, fingerprint, validated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         grammar_name = VALUES(grammar_name),
         vocabulary = VALUES(vocabulary),
         vocabulary_type = VALUES(vocabulary_type),
         combination_pattern = VALUES(combination_pattern),
         japanese_example = VALUES(japanese_example),
         hiragana = VALUES(hiragana),
         vietnamese_translation = VALUES(vietnamese_translation),
         grammar_explanation = VALUES(grammar_explanation),
         vocabulary_explanation = VALUES(vocabulary_explanation),
         usage_context = VALUES(usage_context),
         validation_status = VALUES(validation_status),
         grammar_score = VALUES(grammar_score),
         vocabulary_score = VALUES(vocabulary_score),
         semantic_score = VALUES(semantic_score),
         naturalness_score = VALUES(naturalness_score),
         translation_score = VALUES(translation_score),
         reading_score = VALUES(reading_score),
         validation_reason = VALUES(validation_reason),
         correction_suggestion = VALUES(correction_suggestion),
         ai_model = VALUES(ai_model),
         prompt_version = VALUES(prompt_version),
         validation_version = VALUES(validation_version),
         confidence = VALUES(confidence),
         fingerprint = VALUES(fingerprint),
         validated_at = NOW()`,
      [
        grammar.id,
        vocabulary.id,
        grammar.titleJa,
        vocabSurface,
        vocabulary.wordTypeCode,
        payload.combination_pattern,
        payload.japanese_example,
        payload.hiragana,
        payload.vietnamese_translation,
        payload.grammar_explanation,
        payload.vocabulary_explanation,
        payload.usage_context,
        payload.status,
        payload.scores.grammar,
        payload.scores.vocabulary,
        payload.scores.semantic,
        payload.scores.naturalness,
        payload.scores.translation,
        payload.scores.reading,
        reasonText,
        payload.correction_suggestion,
        aiModel,
        COMBO_QC_PROMPT_VERSION,
        COMBO_QC_VERSION,
        payload.confidence,
        fingerprint,
      ],
    );

    // Immutable history log (atomic with combination upsert inside transaction)
    await conn.execute(
      `INSERT INTO grammar_vocab_combination_history
        (grammar_id, vocabulary_id, action_type, previous_status, new_status, japanese_example,
         scores_json, errors_json, reason, correction_suggestion, ai_model, validation_version)
       VALUES (?, ?, 'AI_VALIDATE', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        grammar.id,
        vocabulary.id,
        prevStatus,
        payload.status,
        payload.japanese_example,
        JSON.stringify(payload.scores),
        JSON.stringify(payload.errors),
        reasonText,
        payload.correction_suggestion,
        aiModel,
        COMBO_QC_VERSION,
      ],
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }

  return {
    grammarId: grammar.id,
    vocabularyId: vocabulary.id,
    status: payload.status,
    reusedFromCache: false,
    attempts,
    payload,
  };
}

/**
 * Section 7: Mark affected combinations STALE when grammar or vocabulary changes,
 * and enqueue them for re-validation.
 */
export async function markCombinationsStale(params: {
  grammarId?: number;
  vocabularyId?: number;
  reason?: string;
}): Promise<number> {
  await ensureGrammarVocabQcSchema();
  const conds: string[] = [];
  const args: unknown[] = [];
  if (params.grammarId) {
    conds.push("grammar_id = ?");
    args.push(params.grammarId);
  }
  if (params.vocabularyId) {
    conds.push("vocabulary_id = ?");
    args.push(params.vocabularyId);
  }
  if (conds.length === 0) return 0;

  const rows = await queryRows(
    `SELECT grammar_id, vocabulary_id, validation_status
     FROM grammar_vocab_combinations
     WHERE ${conds.join(" AND ")}`,
    args,
  );
  if (rows.length === 0) return 0;

  await executeSql(
    `UPDATE grammar_vocab_combinations
     SET validation_status = 'STALE'
     WHERE ${conds.join(" AND ")}`,
    args,
  );

  for (const r of rows) {
    const gid = Number(r.grammar_id);
    const vid = Number(r.vocabulary_id);
    await executeSql(
      `INSERT INTO grammar_vocab_scan_queue (grammar_id, vocabulary_id, scope_label, status, attempts, last_error)
       VALUES (?, ?, 'stale', 'QUEUED', 0, NULL)
       ON DUPLICATE KEY UPDATE status = 'QUEUED', worker_id = NULL, locked_at = NULL, attempts = 0, last_error = NULL`,
      [gid, vid],
    );
    await executeSql(
      `INSERT INTO grammar_vocab_combination_history
        (grammar_id, vocabulary_id, action_type, previous_status, new_status, reason)
       VALUES (?, ?, 'MARK_STALE', ?, 'STALE', ?)`,
      [
        gid,
        vid,
        String(r.validation_status),
        params.reason ?? "Dữ liệu liên quan thay đổi — chuyển sang STALE.",
      ],
    );
  }
  return rows.length;
}

/**
 * Fetch APPROVED combinations for a grammar ID (used by backend API gate, Section 9)
 */
export async function getApprovedCombinationsForGrammar(
  grammarId: number,
): Promise<
  Map<
    number,
    {
      combinationId: number;
      combinationPattern: string;
      japaneseExample: string;
      hiragana: string;
      vietnameseTranslation: string;
      grammarExplanation: string;
      vocabularyExplanation: string;
      usageContext: string;
      confidence: number;
    }
  >
> {
  await ensureGrammarVocabQcSchema();
  const rows = await queryRows(
    `SELECT combination_id, vocabulary_id, combination_pattern, japanese_example, hiragana,
            vietnamese_translation, grammar_explanation, vocabulary_explanation, usage_context, confidence
     FROM grammar_vocab_combinations
     WHERE grammar_id = ? AND validation_status = 'APPROVED'
     ORDER BY vocabulary_id ASC`,
    [grammarId],
  );

  const map = new Map<
    number,
    {
      combinationId: number;
      combinationPattern: string;
      japaneseExample: string;
      hiragana: string;
      vietnameseTranslation: string;
      grammarExplanation: string;
      vocabularyExplanation: string;
      usageContext: string;
      confidence: number;
    }
  >();

  for (const r of rows) {
    map.set(Number(r.vocabulary_id), {
      combinationId: Number(r.combination_id),
      combinationPattern: String(r.combination_pattern),
      japaneseExample: String(r.japanese_example),
      hiragana: String(r.hiragana),
      vietnameseTranslation: String(r.vietnamese_translation),
      grammarExplanation: String(r.grammar_explanation),
      vocabularyExplanation: String(r.vocabulary_explanation),
      usageContext: String(r.usage_context),
      confidence: Number(r.confidence ?? 0.97),
    });
  }
  return map;
}
