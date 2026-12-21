import { describe, expect, it } from 'vitest';
import {
  analyzeLearningError,
  buildLearningAdvisorReport,
  computeRetrievability,
  createInitialFsrsState,
  updateFsrsMemory,
} from '../engines/smartLearning/index.js';

describe('Sakura Smart Learning Engine (FSRS, Root Cause, Advisor)', () => {
  it('distinguishes viewing content from independent mastery and enforces hint/speed rules', () => {
    const t0 = new Date('2026-12-20T10:00:00Z');
    const init = createInitialFsrsState(t0);

    // 1. Viewing a lesson NEVER marks mastered or increases stability
    const viewed = updateFsrsMemory(init, { isCorrect: true, eventKind: 'view', now: t0 });
    expect(viewed.learningState).toBe('LEARNING');
    expect(viewed.countedAsIndependentRecall).toBe(false);
    expect(viewed.stability).toBe(init.stability);

    // 2. Answering correctly WITH hints is NOT counted as independent recall
    const withHint = updateFsrsMemory(viewed, {
      isCorrect: true,
      quality: 4,
      hintsUsed: 1,
      responseTimeMs: 4000,
      now: t0,
    });
    expect(withHint.countedAsIndependentRecall).toBe(false);
    expect(withHint.learningState).not.toBe('MASTERED');

    // 3. Answering correctly slowly attenuates stability gain vs fast recall
    const fast = updateFsrsMemory(init, { isCorrect: true, quality: 4, responseTimeMs: 2500, now: t0 });
    const slow = updateFsrsMemory(init, { isCorrect: true, quality: 4, responseTimeMs: 18000, now: t0 });
    expect(slow.stability).toBeLessThan(fast.stability);
  });

  it('progresses to MASTERED across contexts and drops back to WEAK when forgotten', () => {
    let state = createInitialFsrsState(new Date('2026-12-01T10:00:00Z'));
    // 5 strong independent reviews across multiple contexts -> MASTERED
    for (let i = 0; i < 5; i++) {
      const reviewDate = new Date(new Date('2026-12-01T10:00:00Z').getTime() + i * 5 * 86400000);
      state = updateFsrsMemory(state, {
        isCorrect: true,
        quality: 5,
        hintsUsed: 0,
        responseTimeMs: 2200,
        isNewContext: true,
        now: reviewDate,
      });
    }
    expect(state.learningState).toBe('MASTERED');
    expect(state.stability).toBeGreaterThanOrEqual(14);

    // Retrievability decays over time
    const rAfter30d = computeRetrievability(
      state.stability,
      state.lastReviewedAt,
      new Date(new Date(state.lastReviewedAt!).getTime() + 30 * 86400000)
    );
    expect(rAfter30d).toBeLessThan(1.0);

    // Forgetting a mastered item drops it to WEAK & flags wasForgottenFromMastered
    const forgotten = updateFsrsMemory(state, {
      isCorrect: false,
      quality: 1,
      now: new Date('2026-12-30T10:00:00Z'),
    });
    expect(forgotten.wasForgottenFromMastered).toBe(true);
    expect(forgotten.learningState).toBe('WEAK');
    expect(forgotten.lapseCount).toBeGreaterThanOrEqual(1);
    expect(forgotten.intervalDays).toBe(0);
  });

  it('detects GRAMMAR_CONFUSION_TARA_ATODE, PARTICLE_NI_DE, and marks undetermined when evidence is insufficient', () => {
    const e1 = analyzeLearningError({
      module: 'writing',
      skillDomain: 'grammar',
      userAnswer: '勉強したら、寝ます',
      expectedAnswer: '勉強したあとで、寝ます',
      errorHintVi: 'Nhầm giữa điều kiện たら và trình tự あとで',
    });
    const e2 = analyzeLearningError({
      module: 'grammar',
      skillDomain: 'grammar',
      userAnswer: '食べたら、歯を磨きます',
      expectedAnswer: '食べたあとで、歯を磨きます',
    });
    expect(e1.rootCauseCode).toBe('GRAMMAR_CONFUSION_TARA_ATODE');
    expect(e2.rootCauseCode).toBe('GRAMMAR_CONFUSION_TARA_ATODE');

    const pErr = analyzeLearningError({
      module: 'quiz',
      skillDomain: 'grammar',
      userAnswer: '図書館に勉強します',
      expectedAnswer: '図書館で勉強します',
    });
    expect(pErr.rootCauseCode).toBe('PARTICLE_NI_DE');
    expect(pErr.categoryCode).toBe('particle');

    const unknown = analyzeLearningError({
      module: 'quiz',
      skillDomain: 'sentence',
      userAnswer: '',
      expectedAnswer: '',
    });
    expect(unknown.rootCauseCode).toBe('UNDETERMINED_CAUSE');
    expect(unknown.isUndetermined).toBe(true);
  });

  it('generates grounded Vietnamese AI Learning Advisor commentary from real metrics', () => {
    const report = buildLearningAdvisorReport({
      vocabLearned: 120,
      kanjiLearned: 35,
      grammarLearned: 18,
      masteredCount: 42,
      dueCount: 9,
      overdueCount: 3,
      weakCount: 4,
      unresolvedErrors: 5,
      estimatedRetentionPct: 84,
      streakDays: 6,
      weeklyAttempts: 45,
      weeklyAccuracyPct: 82,
      prevWeekAccuracyPct: 75,
      topClusters: [
        {
          rootCauseCode: 'PARTICLE_NI_DE',
          titleVi: 'Nhầm trợ từ に và で',
          categoryCode: 'particle',
          occurrenceCount: 4,
          improvementRate: 25,
          recommendedLessonVi: 'Bài tập chuyên sâu trợ từ に vs で',
        },
      ],
    });
    expect(report.summaryVi).toContain('120 từ vựng');
    expect(report.summaryVi).toContain('Nhầm trợ từ に và で');
    expect(report.focusAreas.length).toBeGreaterThanOrEqual(2);
  });
});
