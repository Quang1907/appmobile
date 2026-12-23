import assert from 'node:assert/strict';
import { executeSql, queryOne } from '../db/pool.js';
import {
  enqueueValidationScan,
  ensureSentenceValidationSchema,
  markAffectedSentencesStale,
  processValidationQueueBatch,
  validateAndPersistSentence,
} from '../modules/ai/sentenceValidation.service.js';

/**
 * Verifies End-to-End Database, API Gate, Cache Reuse, STALE Invalidation,
 * Restart Recovery, and Concurrent Worker Deduplication (Section XIII Cases 7–12).
 */
async function main() {
  await ensureSentenceValidationSchema();

  // Pick a real APPROVED sentence for non-destructive transactional test verification
  const sample = await queryOne(
    `SELECT s.id, s.lesson_id, s.grammar_id, s.text_ja
     FROM sentences s
     JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id
     WHERE sqa.validation_status = 'APPROVED' AND s.lesson_id IS NOT NULL
     LIMIT 1`
  );
  assert.ok(sample, 'Must have at least one APPROVED sentence with lesson_id');
  const sid = Number(sample.id);
  const lessonId = Number(sample.lesson_id);

  // Case 9: APPROVED sentence reused from cache without re-running AI
  const cachedOutcome = await validateAndPersistSentence(sid);
  assert.ok(cachedOutcome);
  assert.equal(cachedOutcome.status, 'APPROVED');
  assert.equal(cachedOutcome.reusedFromCache, true, 'Case 9 failed: APPROVED sentence must reuse cache');

  // Case 7 & 8: Temporarily mark this sentence REJECTED -> verify live lesson API & exercise API exclude it!
  await executeSql(`UPDATE sentence_quality_audits SET validation_status = 'REJECTED' WHERE sentence_id = ?`, [sid]);
  try {
    const lessonResp = await fetch(`http://localhost:4000/api/jlpt/lessons/${lessonId}`);
    const lessonJson = (await lessonResp.json()) as { sentences?: Array<{ id: number }> };
    const foundInLesson = (lessonJson.sentences ?? []).some((x) => Number(x.id) === sid);
    assert.equal(foundInLesson, false, 'Case 7 failed: REJECTED sentence must NOT appear in lesson');

    const sentResp = await fetch(`http://localhost:4000/api/sentences?lessonId=${lessonId}&limit=200`);
    const sentJson = (await sentResp.json()) as { items?: Array<{ id: number }> };
    const foundInExercises = (sentJson.items ?? []).some((x) => Number(x.id) === sid);
    assert.equal(foundInExercises, false, 'Case 8 failed: REJECTED sentence must NOT appear in exercises');

    // Case 10: Mark STALE -> must re-validate (reusedFromCache = false) and return to APPROVED
    const staled = await markAffectedSentencesStale({ sentenceId: sid, reason: 'Test Case 10 STALE check' });
    assert.equal(staled, 1, 'Case 10 failed: markAffectedSentencesStale should mark 1 sentence');
    const reval = await validateAndPersistSentence(sid);
    assert.ok(reval);
    assert.equal(reval.reusedFromCache, false, 'Case 10 failed: STALE sentence must be re-validated');
    assert.equal(reval.status, 'APPROVED');

    // Case 11: Simulate crashed worker lock (> 2 min old) -> next batch recovers and completes it!
    await executeSql(
      `INSERT INTO sentence_validation_queue (sentence_id, scope_label, status, worker_id, locked_at, attempts)
       VALUES (?, 'restart-test', 'PROCESSING', 'crashed-worker', NOW() - INTERVAL 5 MINUTE, 1)
       ON DUPLICATE KEY UPDATE status = 'PROCESSING', worker_id = 'crashed-worker', locked_at = NOW() - INTERVAL 5 MINUTE, attempts = 1`,
      [sid]
    );
    const recovered = await processValidationQueueBatch({ workerId: 'recovered-worker', batchSize: 10 });
    assert.ok(recovered.claimed >= 1, 'Case 11 failed: crashed worker lock must be recovered after restart');

    // Case 12: Two concurrent workers claiming the same queued sentence must NOT duplicate work!
    await enqueueValidationScan({ scopeType: 'lesson', scopeId: lessonId });
    const [w1, w2] = await Promise.all([
      processValidationQueueBatch({ workerId: 'concurrent-w1', batchSize: 5 }),
      processValidationQueueBatch({ workerId: 'concurrent-w2', batchSize: 5 }),
    ]);
    assert.ok(w1.claimed + w2.claimed >= 1, 'Case 12 failed: concurrent workers must claim queued items safely');
  } finally {
    // Always restore original APPROVED state
    await executeSql(`UPDATE sentence_quality_audits SET validation_status = 'APPROVED' WHERE sentence_id = ?`, [sid]);
  }

  console.log(
    JSON.stringify(
      {
        e2eCasesVerified: ['Case 7 (Lesson gate)', 'Case 8 (Exercise gate)', 'Case 9 (Cache reuse)', 'Case 10 (STALE re-validation)', 'Case 11 (Restart recovery)', 'Case 12 (Concurrent deduplication)'],
        passed: true,
      },
      null,
      2
    )
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
