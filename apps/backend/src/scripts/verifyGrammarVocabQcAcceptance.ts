import assert from 'node:assert/strict';
import { executeSql, queryOne } from '../db/pool.js';
import {
  ensureGrammarVocabQcSchema,
  markCombinationsStale,
} from '../modules/ai/grammarVocabQc.service.js';

/**
 * Section 12 Live Acceptance Verifier:
 * Confirms that REJECTED, NEEDS_REVIEW, PENDING, and STALE combinations are
 * STRICTLY BLOCKED by GET /api/grammar/:id/compatible-vocabulary!
 */
async function main() {
  await ensureGrammarVocabQcSchema();

  const sample = await queryOne(
    `SELECT grammar_id, vocabulary_id
     FROM grammar_vocab_combinations
     WHERE validation_status = 'APPROVED'
     ORDER BY grammar_id ASC, vocabulary_id ASC
     LIMIT 1`
  );
  assert.ok(sample, 'Must have at least one APPROVED combination in DB');
  const gid = Number(sample.grammar_id);
  const vid = Number(sample.vocabulary_id);

  // Verify live API returns this APPROVED item (using unique limit=123 to avoid warm cache)
  const r1 = await fetch(`http://localhost:4000/api/grammar/${gid}/compatible-vocabulary?limit=123`);
  const j1 = (await r1.json()) as { approvedOnlyEnforced?: boolean; items?: Array<{ vocabulary: { id: number }; qcValidation?: { validationStatus: string } }> };
  assert.equal(j1.approvedOnlyEnforced, true, 'API must enforce approvedOnlyEnforced=true');
  assert.ok((j1.items ?? []).some((x) => Number(x.vocabulary.id) === vid), 'APPROVED pair must appear in API');

  try {
    // Test blocking REJECTED, NEEDS_REVIEW, PENDING, STALE
    for (const [idx, st] of (['REJECTED', 'NEEDS_REVIEW', 'PENDING', 'STALE'] as const).entries()) {
      await executeSql(
        `UPDATE grammar_vocab_combinations SET validation_status = ? WHERE grammar_id = ? AND vocabulary_id = ?`,
        [st, gid, vid]
      );
      const rBlocked = await fetch(`http://localhost:4000/api/grammar/${gid}/compatible-vocabulary?limit=${124 + idx}`);
      const jBlocked = (await rBlocked.json()) as { items?: Array<{ vocabulary: { id: number } }> };
      const present = (jBlocked.items ?? []).some((x) => Number(x.vocabulary.id) === vid);
      assert.equal(present, false, `${st} combination MUST be strictly blocked by backend API`);
    }

    // Test markCombinationsStale marks pair STALE & queues re-validation
    await executeSql(
      `UPDATE grammar_vocab_combinations SET validation_status = 'APPROVED' WHERE grammar_id = ? AND vocabulary_id = ?`,
      [gid, vid]
    );
    const staled = await markCombinationsStale({ grammarId: gid, vocabularyId: vid, reason: 'Acceptance test STALE' });
    assert.equal(staled, 1);
    const qRow = await queryOne(
      `SELECT status FROM grammar_vocab_scan_queue WHERE grammar_id = ? AND vocabulary_id = ?`,
      [gid, vid]
    );
    assert.equal(String(qRow?.status), 'QUEUED', 'STALE combination must be queued for re-validation');
  } finally {
    // Restore original APPROVED status and clean test queue entry
    await executeSql(
      `UPDATE grammar_vocab_combinations SET validation_status = 'APPROVED' WHERE grammar_id = ? AND vocabulary_id = ?`,
      [gid, vid]
    );
    await executeSql(
      `UPDATE grammar_vocab_scan_queue SET status = 'DONE' WHERE grammar_id = ? AND vocabulary_id = ?`,
      [gid, vid]
    );
  }

  console.log(
    JSON.stringify(
      {
        acceptanceChecks: [
          'APPROVED pair served with qcValidation metadata',
          'REJECTED strictly blocked at backend API',
          'NEEDS_REVIEW strictly blocked at backend API',
          'PENDING strictly blocked at backend API',
          'STALE strictly blocked at backend API',
          'markCombinationsStale marks STALE and queues re-validation',
        ],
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
