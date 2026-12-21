import type { FsrsMemoryState, FsrsReviewInput, FsrsReviewResult, KnowledgeStateCode } from './types.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_HOUR = 60 * 60 * 1000;

export function createInitialFsrsState(now = new Date()): FsrsMemoryState {
  return {
    learningState: 'NEW',
    difficulty: 5.0,
    stability: 0.4,
    retrievability: 1.0,
    reviewCount: 0,
    correctCount: 0,
    wrongCount: 0,
    lapseCount: 0,
    streak: 0,
    hintUsedCount: 0,
    avgResponseMs: 0,
    contextsMastered: 0,
    lastReviewedAt: null,
    nextReviewAt: now.toISOString(),
  };
}

/**
 * FSRS-v4 power-law forgetting curve:
 * R(t, S) = (1 + t / (9 * S))^(-1)
 * When elapsedDays == stability, R == 0.90 (90% retention target).
 */
export function computeRetrievability(
  stabilityDays: number,
  lastReviewedAt: string | null,
  now = new Date()
): number {
  if (!lastReviewedAt) return 1.0;
  const elapsedMs = Math.max(0, now.getTime() - new Date(lastReviewedAt).getTime());
  const elapsedDays = elapsedMs / MS_PER_DAY;
  const safeS = Math.max(0.1, stabilityDays);
  const r = Math.pow(1 + elapsedDays / (9 * safeS), -1);
  return Math.max(0, Math.min(1, Math.round(r * 1000) / 1000));
}

export function resolveEffectiveKnowledgeState(
  state: FsrsMemoryState,
  now = new Date()
): KnowledgeStateCode {
  if (state.reviewCount === 0 && state.correctCount === 0 && state.wrongCount === 0) {
    return 'NEW';
  }
  const nextMs = new Date(state.nextReviewAt).getTime();
  const isOverdue = nextMs <= now.getTime();
  if (state.learningState === 'WEAK') return 'WEAK';
  if (isOverdue && (state.learningState === 'STABLE' || state.learningState === 'MASTERED')) {
    return 'REVIEW_DUE';
  }
  return state.learningState;
}

export function calculateSmartPriority(state: FsrsMemoryState, now = new Date()): number {
  const nextMs = new Date(state.nextReviewAt).getTime();
  const overdueHours = Math.max(0, (now.getTime() - nextMs) / MS_PER_HOUR);
  const retrievability = computeRetrievability(state.stability, state.lastReviewedAt, now);
  const total = state.correctCount + state.wrongCount;
  const errorRate = total > 0 ? state.wrongCount / total : 0;

  const stateBonus =
    state.learningState === 'WEAK'
      ? 90
      : state.learningState === 'REVIEW_DUE'
        ? 55
        : state.learningState === 'LEARNING'
          ? 35
          : 0;

  const forgetRisk = (1 - retrievability) * 100;
  const lapseWeight = state.lapseCount * 28 + state.wrongCount * 16 + errorRate * 60;
  const overdueWeight = Math.min(180, overdueHours * 1.4);

  return Math.round((40 + stateBonus + forgetRisk + lapseWeight + overdueWeight) * 100) / 100;
}

/**
 * Updates a learner's personal memory model (FSRS-inspired) for one knowledge+competency pair.
 * Rules enforced:
 * 1. Viewing a lesson (`eventKind === 'view'`) NEVER marks mastered or increases stability.
 * 2. Wrong answer: early re-review, increments lapseCount, drops stability; MASTERED -> WEAK.
 * 3. Correct with hints (`hintsUsed > 0`): not independent recall, caps gain & never promotes to MASTERED.
 * 4. Correct but slow (`responseTimeMs > 12000`): attenuates stability gain for reinforcement.
 * 5. Repeated failures -> WEAK remediation state.
 * 6. Consistent independent recall across contexts -> STABLE -> MASTERED.
 */
export function updateFsrsMemory(
  current: FsrsMemoryState,
  input: FsrsReviewInput
): FsrsReviewResult {
  const now = input.now ?? new Date();
  const previousState = current.learningState;
  const hintsUsed = Math.max(0, input.hintsUsed ?? 0);
  const responseTimeMs = Math.max(0, input.responseTimeMs ?? 0);
  const eventKind = input.eventKind ?? 'practice';

  // Viewing content ONLY transitions NEW -> LEARNING without inflating memory stability
  if (eventKind === 'view') {
    const nextLearningState: KnowledgeStateCode =
      current.learningState === 'NEW' ? 'LEARNING' : current.learningState;
    const nextReviewAt =
      current.learningState === 'NEW'
        ? new Date(now.getTime() + 4 * MS_PER_HOUR).toISOString()
        : current.nextReviewAt;
    const viewedState: FsrsMemoryState = {
      ...current,
      learningState: nextLearningState,
      nextReviewAt,
    };
    return {
      ...viewedState,
      previousState,
      intervalDays: 0,
      priorityScore: calculateSmartPriority(viewedState, now),
      xpEarned: 1,
      countedAsIndependentRecall: false,
      wasForgottenFromMastered: false,
      stateChangeNoteVi: 'Đã xem nội dung (chưa tính là đã ghi nhớ độc lập).',
    };
  }

  const isCorrect = input.isCorrect;
  const quality = input.quality ?? (isCorrect ? (hintsUsed > 0 ? 3 : 4) : 1);
  const countedAsIndependentRecall = isCorrect && hintsUsed === 0;
  const isSlowResponse = isCorrect && responseTimeMs > 12000;
  const currentR = computeRetrievability(current.stability, current.lastReviewedAt, now);

  let difficulty = current.difficulty;
  let stability = current.stability;
  let reviewCount = current.reviewCount + 1;
  let correctCount = current.correctCount;
  let wrongCount = current.wrongCount;
  let lapseCount = current.lapseCount;
  let streak = current.streak;
  let hintUsedCount = current.hintUsedCount + hintsUsed;
  let contextsMastered = current.contextsMastered;
  const avgResponseMs =
    responseTimeMs > 0
      ? current.avgResponseMs > 0
        ? Math.round(current.avgResponseMs * 0.7 + responseTimeMs * 0.3)
        : responseTimeMs
      : current.avgResponseMs;

  let intervalDays = 0;
  let nextReviewMs = now.getTime();
  let wasForgottenFromMastered = false;
  let stateChangeNoteVi = '';

  if (!isCorrect) {
    wrongCount += 1;
    if (previousState === 'MASTERED' || previousState === 'STABLE' || current.streak > 0) {
      lapseCount += 1;
    }
    if (previousState === 'MASTERED') {
      wasForgottenFromMastered = true;
    }
    streak = 0;
    // Increase difficulty & drastically reduce stability on lapse
    difficulty = Math.min(10.0, Math.round((difficulty + (quality === 0 ? 1.1 : 0.75)) * 100) / 100);
    stability = Math.max(0.2, Math.round(Math.min(stability * 0.35, 1.0) * 100) / 100);

    // Re-schedule very soon (10 min for blackout/hard fail, 4h for close miss)
    const retryMinutes = quality <= 1 ? 10 : 240;
    intervalDays = 0;
    nextReviewMs = now.getTime() + retryMinutes * 60 * 1000;
    stateChangeNoteVi = wasForgottenFromMastered
      ? 'Kiến thức từng thành thạo bị quên — đã chuyển về nhóm yếu để ôn gấp!'
      : 'Trả lời chưa đúng — đã ưu tiên lên lịch ôn sớm.';
  } else {
    correctCount += 1;
    if (countedAsIndependentRecall) {
      streak += 1;
      if (input.isNewContext || contextsMastered === 0) {
        contextsMastered = Math.min(10, contextsMastered + 1);
      }
    } else {
      // Correct with hint: does NOT advance independent streak
      streak = Math.max(1, streak);
    }

    // FSRS difficulty mean-reversion toward 5.0
    const gradeDelta = quality === 5 ? -0.55 : quality === 4 ? -0.2 : 0.15;
    difficulty = Math.max(
      1.0,
      Math.min(10.0, Math.round((difficulty + gradeDelta + (5 - difficulty) * 0.05) * 100) / 100)
    );

    // Stability update
    const recallBoost = Math.exp(0.55 * (1 - currentR));
    const difficultyFactor = Math.max(0.5, (11 - difficulty) / 6);
    const gradeFactor = quality === 5 ? 1.35 : quality === 4 ? 1.0 : 0.72;
    const hintPenalty = hintsUsed > 0 ? 0.55 : 1.0;
    const speedPenalty = isSlowResponse ? 0.8 : 1.0;

    if (current.reviewCount === 0 || stability < 0.8) {
      const baseDays = hintsUsed > 0 ? 0.5 : quality === 5 ? 2.5 : quality === 4 ? 1.2 : 0.8;
      stability = Math.round(baseDays * speedPenalty * 100) / 100;
    } else {
      const gain = Math.max(1.15, 1 + 0.9 * difficultyFactor * recallBoost * gradeFactor * hintPenalty * speedPenalty);
      stability = Math.min(180, Math.round(stability * gain * 100) / 100);
    }

    // Interval is derived from stability for ~90% target retention
    intervalDays = Math.min(180, Math.max(hintsUsed > 0 ? 0 : 1, Math.round(stability)));
    if (intervalDays === 0) {
      nextReviewMs = now.getTime() + 8 * MS_PER_HOUR;
    } else {
      nextReviewMs = now.getTime() + intervalDays * MS_PER_DAY;
    }

    if (hintsUsed > 0) {
      stateChangeNoteVi = 'Đúng nhưng có dùng gợi ý — chưa tính là nhớ độc lập, sẽ ôn lại sớm.';
    } else if (isSlowResponse) {
      stateChangeNoteVi = 'Đúng nhưng phản hồi còn chậm — đã giữ nhịp ôn ngắn để củng cố phản xạ.';
    } else {
      stateChangeNoteVi = `Nhớ tốt! Lịch ôn tiếp theo sau ${intervalDays} ngày (độ bền trí nhớ ${stability} ngày).`;
    }
  }

  // Determine Personal Knowledge State
  const total = correctCount + wrongCount;
  const accuracy = total > 0 ? correctCount / total : 0;
  let learningState: KnowledgeStateCode = 'LEARNING';

  if (!isCorrect && (lapseCount >= 2 || wrongCount >= 2 || wasForgottenFromMastered || accuracy < 0.55)) {
    learningState = 'WEAK';
  } else if (
    countedAsIndependentRecall &&
    streak >= 4 &&
    stability >= 14 &&
    accuracy >= 0.8 &&
    contextsMastered >= 2
  ) {
    learningState = 'MASTERED';
  } else if (
    countedAsIndependentRecall &&
    streak >= 2 &&
    stability >= 3 &&
    accuracy >= 0.7
  ) {
    learningState = 'STABLE';
  } else if (!isCorrect) {
    learningState = 'WEAK';
  } else {
    learningState = 'LEARNING';
  }

  const nextState: FsrsMemoryState = {
    learningState,
    difficulty,
    stability,
    retrievability: 1.0,
    reviewCount,
    correctCount,
    wrongCount,
    lapseCount,
    streak,
    hintUsedCount,
    avgResponseMs,
    contextsMastered,
    lastReviewedAt: now.toISOString(),
    nextReviewAt: new Date(nextReviewMs).toISOString(),
  };

  const xpEarned = !isCorrect
    ? 3
    : hintsUsed > 0
      ? 6
      : quality === 5
        ? 15
        : quality === 4
          ? 12
          : 9;

  return {
    ...nextState,
    previousState,
    intervalDays,
    priorityScore: calculateSmartPriority(nextState, now),
    xpEarned,
    countedAsIndependentRecall,
    wasForgottenFromMastered,
    stateChangeNoteVi,
  };
}
