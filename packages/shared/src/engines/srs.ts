import type { SrsCardState, SrsReviewOutcome, StudyStatus } from '../types/index.js';

export type ReviewQuality = 0 | 1 | 2 | 3 | 4 | 5;
// 0 = complete blackout, 1 = wrong, 2 = hard fail, 3 = hard pass, 4 = good pass, 5 = easy pass

export function createInitialSrsState(now = new Date()): SrsCardState {
  return {
    status: 'new',
    correctCount: 0,
    wrongCount: 0,
    lapseCount: 0,
    streak: 0,
    confidenceLevel: 0,
    easeFactor: 2.5,
    intervalDays: 0,
    lastReviewedAt: null,
    nextReviewAt: now.toISOString(),
  };
}

/**
 * Calculates priority score for smart review queue ordering.
 * Higher score = shown earlier. Strongly prioritizes items with frequent mistakes / lapses.
 */
export function calculateReviewPriority(card: SrsCardState, now = new Date()): number {
  const nextAt = new Date(card.nextReviewAt).getTime();
  const overdueHours = Math.max(0, (now.getTime() - nextAt) / (1000 * 60 * 60));
  const totalAttempts = card.correctCount + card.wrongCount;
  const errorRate = totalAttempts > 0 ? card.wrongCount / totalAttempts : 0;

  const wrongWeight = card.wrongCount * 22 + card.lapseCount * 35 + errorRate * 80;
  const lowConfidenceWeight = (5 - card.confidenceLevel) * 14;
  const overdueWeight = Math.min(200, overdueHours * 1.5);

  return Math.round((50 + wrongWeight + lowConfidenceWeight + overdueWeight) * 100) / 100;
}

/**
 * Adaptive SM-2+ Spaced Repetition update function.
 * Tracks learned/mastered status, accuracy, streak, confidence, and schedules next review.
 */
export function updateSrsCard(
  current: SrsCardState,
  quality: ReviewQuality,
  now = new Date()
): SrsReviewOutcome {
  const isCorrect = quality >= 3;
  let easeFactor = current.easeFactor;
  let intervalDays = current.intervalDays;
  let streak = current.streak;
  let correctCount = current.correctCount;
  let wrongCount = current.wrongCount;
  let lapseCount = current.lapseCount;
  let confidenceLevel = current.confidenceLevel;

  // Update ease factor via SM-2 formula bounded in [1.3, 3.0]
  easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  easeFactor = Math.max(1.3, Math.min(3.0, Math.round(easeFactor * 100) / 100));

  let nextReviewMs: number;

  if (!isCorrect) {
    wrongCount += 1;
    lapseCount += current.streak > 0 ? 1 : 0;
    streak = 0;
    confidenceLevel = Math.max(0, confidenceLevel - 2);
    intervalDays = 0;
    // Re-queue failed items quickly (10 minutes for blackout, 4 hours for close miss)
    const retryMinutes = quality <= 1 ? 10 : 240;
    nextReviewMs = now.getTime() + retryMinutes * 60 * 1000;
  } else {
    correctCount += 1;
    streak += 1;
    confidenceLevel = Math.min(5, confidenceLevel + (quality === 5 ? 2 : 1));

    if (streak === 1) {
      intervalDays = quality === 5 ? 2 : 1;
    } else if (streak === 2) {
      intervalDays = quality === 5 ? 6 : 4;
    } else {
      const bonus = quality === 5 ? 1.2 : quality === 3 ? 0.85 : 1.0;
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor * bonus));
    }

    // Cap interval at 180 days
    intervalDays = Math.min(180, intervalDays);
    nextReviewMs = now.getTime() + intervalDays * 24 * 60 * 60 * 1000;
  }

  let status: StudyStatus = 'learning';
  const total = correctCount + wrongCount;
  const accuracy = total > 0 ? correctCount / total : 0;
  if (streak >= 4 && intervalDays >= 14 && accuracy >= 0.8 && confidenceLevel >= 4) {
    status = 'mastered';
  } else if (streak >= 2 && intervalDays >= 3) {
    status = 'reviewing';
  } else if (total > 0) {
    status = 'learning';
  }

  const nextState: SrsCardState = {
    status,
    correctCount,
    wrongCount,
    lapseCount,
    streak,
    confidenceLevel,
    easeFactor,
    intervalDays,
    lastReviewedAt: now.toISOString(),
    nextReviewAt: new Date(nextReviewMs).toISOString(),
  };

  const xpEarned = isCorrect ? (quality === 5 ? 15 : quality === 4 ? 12 : 8) : 3;

  return {
    ...nextState,
    priorityScore: calculateReviewPriority(nextState, now),
    xpEarned,
  };
}
