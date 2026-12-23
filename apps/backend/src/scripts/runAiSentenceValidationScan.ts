import {
  enqueueValidationScan,
  ensureSentenceValidationSchema,
  processValidationQueueBatch,
} from '../modules/ai/sentenceValidation.service.js';

async function main() {
  await ensureSentenceValidationSchema();
  const scopeArg = (process.argv[2] as 'all' | 'pending' | 'stale' | undefined) ?? 'all';
  const enq = await enqueueValidationScan({ scopeType: scopeArg });

  let totalClaimed = 0;
  let totalApproved = 0;
  let totalRejected = 0;
  let totalNeedsReview = 0;
  let totalReused = 0;
  let totalFailed = 0;
  let batches = 0;

  while (true) {
    const batch = await processValidationQueueBatch({
      workerId: `cli-scanner-${process.pid}`,
      batchSize: 200,
    });
    if (batch.claimed === 0) break;
    batches += 1;
    totalClaimed += batch.claimed;
    totalApproved += batch.approved;
    totalRejected += batch.rejected;
    totalNeedsReview += batch.needsReview;
    totalReused += batch.reusedFromCache;
    totalFailed += batch.failed;
  }

  console.log(
    JSON.stringify(
      {
        scope: scopeArg,
        enqueued: enq.enqueued,
        batchesProcessed: batches,
        totalClaimed,
        totalApproved,
        totalRejected,
        totalNeedsReview,
        totalReusedFromCache: totalReused,
        totalFailed,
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
