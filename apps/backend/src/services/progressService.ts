import {
  calculateReviewPriority,
  createInitialSrsState,
  updateSrsCard,
  type ReviewQuality,
  type SkillDomain,
} from '@sakura/shared';
import { executeSql, queryOne } from '../db/pool.js';
import { socketHub } from '../ws/socketServer.js';

export async function awardXpAndStreak(userId: number, xpEarned: number) {
  const user = await queryOne(
    'SELECT xp, streak_days, last_study_date FROM users WHERE id = ?',
    [userId]
  );
  if (!user) return;

  const today = new Date().toISOString().slice(0, 10);
  const lastDate = user.last_study_date ? String(user.last_study_date).slice(0, 10) : null;
  let newStreak = Number(user.streak_days ?? 0);

  if (lastDate !== today) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    newStreak = lastDate === yesterday ? newStreak + 1 : 1;
  }

  const newXp = Number(user.xp ?? 0) + xpEarned;
  await executeSql(
    'UPDATE users SET xp = ?, streak_days = ?, last_study_date = ? WHERE id = ?',
    [newXp, newStreak, today, userId]
  );

  socketHub.emitToUser(userId, 'xp_updated', { xp: newXp, xpEarned, streakDays: newStreak });
}

export async function recordSkillAttempt(params: {
  userId: number;
  skillDomain: SkillDomain;
  itemId?: number | null;
  jlptLevelId?: number | null;
  isCorrect: boolean;
  quality?: ReviewQuality;
  durationSeconds?: number;
  activityType: string;
  metadata?: Record<string, unknown>;
}) {
  const {
    userId,
    skillDomain,
    itemId,
    jlptLevelId = null,
    isCorrect,
    durationSeconds = 15,
    activityType,
    metadata = {},
  } = params;
  const quality: ReviewQuality = params.quality ?? (isCorrect ? 4 : 1);

  // 1. Update aggregate learning_progress
  const existingAgg = await queryOne(
    `SELECT id, total_studied, total_mastered, correct_count, wrong_count, study_minutes
     FROM learning_progress
     WHERE user_id = ? AND skill_domain = ? AND (jlpt_level_id <=> ?)`,
    [userId, skillDomain, jlptLevelId]
  );

  if (!existingAgg) {
    const c = isCorrect ? 1 : 0;
    const w = isCorrect ? 0 : 1;
    const acc = isCorrect ? 100 : 0;
    await executeSql(
      `INSERT INTO learning_progress (user_id, skill_domain, jlpt_level_id, total_studied, total_mastered, correct_count, wrong_count, accuracy, study_minutes, last_studied_at)
       VALUES (?, ?, ?, 1, 0, ?, ?, ?, ?, NOW())`,
      [userId, skillDomain, jlptLevelId, c, w, acc, Math.max(1, Math.round(durationSeconds / 60))]
    );
  } else {
    const c = Number(existingAgg.correct_count) + (isCorrect ? 1 : 0);
    const w = Number(existingAgg.wrong_count) + (isCorrect ? 0 : 1);
    const acc = c + w > 0 ? Math.round((c / (c + w)) * 10000) / 100 : 0;
    await executeSql(
      `UPDATE learning_progress
       SET total_studied = total_studied + 1, correct_count = ?, wrong_count = ?, accuracy = ?,
           study_minutes = study_minutes + ?, last_studied_at = NOW()
       WHERE id = ?`,
      [c, w, acc, Math.max(0, Math.round(durationSeconds / 60)), existingAgg.id]
    );
  }

  // 2. Update SRS review_queue & domain-specific progress when itemId provided
  let xpEarned = isCorrect ? 10 : 3;
  let srsResult = null;

  if (itemId && itemId > 0) {
    const row = await queryOne(
      `SELECT status, correct_count, wrong_count, lapse_count, streak, confidence_level, ease_factor, interval_days, last_reviewed_at, next_review_at
       FROM review_queue WHERE user_id = ? AND skill_domain = ? AND item_id = ?`,
      [userId, skillDomain, itemId]
    );

    const currentState = row
      ? {
          status: row.status,
          correctCount: Number(row.correct_count),
          wrongCount: Number(row.wrong_count),
          lapseCount: Number(row.lapse_count),
          streak: Number(row.streak),
          confidenceLevel: Number(row.confidence_level),
          easeFactor: Number(row.ease_factor),
          intervalDays: Number(row.interval_days),
          lastReviewedAt: row.last_reviewed_at ? new Date(row.last_reviewed_at).toISOString() : null,
          nextReviewAt: new Date(row.next_review_at).toISOString(),
        }
      : createInitialSrsState();

    srsResult = updateSrsCard(currentState, quality);
    xpEarned = srsResult.xpEarned;
    const priority = calculateReviewPriority(srsResult);

    await executeSql(
      `INSERT INTO review_queue (
        user_id, skill_domain, item_id, status, correct_count, wrong_count, lapse_count,
        streak, confidence_level, ease_factor, interval_days, priority_score, last_reviewed_at, next_review_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)
      ON DUPLICATE KEY UPDATE
        status=VALUES(status), correct_count=VALUES(correct_count), wrong_count=VALUES(wrong_count),
        lapse_count=VALUES(lapse_count), streak=VALUES(streak), confidence_level=VALUES(confidence_level),
        ease_factor=VALUES(ease_factor), interval_days=VALUES(interval_days), priority_score=VALUES(priority_score),
        last_reviewed_at=NOW(), next_review_at=VALUES(next_review_at)`,
      [
        userId,
        skillDomain,
        itemId,
        srsResult.status,
        srsResult.correctCount,
        srsResult.wrongCount,
        srsResult.lapseCount,
        srsResult.streak,
        srsResult.confidenceLevel,
        srsResult.easeFactor,
        srsResult.intervalDays,
        priority,
        new Date(srsResult.nextReviewAt),
      ]
    );

    // Mirror into dedicated domain progress tables
    if (skillDomain === 'vocabulary' || skillDomain === 'conjugation') {
      await executeSql(
        `INSERT INTO vocabulary_progress (user_id, vocabulary_id, status, correct_count, wrong_count, conjugation_correct, conjugation_wrong, streak, confidence_level, ease_factor, interval_days, last_reviewed_at, next_review_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)
         ON DUPLICATE KEY UPDATE
           status=VALUES(status),
           correct_count=correct_count + ?,
           wrong_count=wrong_count + ?,
           conjugation_correct=conjugation_correct + ?,
           conjugation_wrong=conjugation_wrong + ?,
           streak=VALUES(streak), confidence_level=VALUES(confidence_level),
           ease_factor=VALUES(ease_factor), interval_days=VALUES(interval_days),
           last_reviewed_at=NOW(), next_review_at=VALUES(next_review_at)`,
        [
          userId,
          itemId,
          srsResult.status,
          isCorrect ? 1 : 0,
          isCorrect ? 0 : 1,
          skillDomain === 'conjugation' && isCorrect ? 1 : 0,
          skillDomain === 'conjugation' && !isCorrect ? 1 : 0,
          srsResult.streak,
          srsResult.confidenceLevel,
          srsResult.easeFactor,
          srsResult.intervalDays,
          new Date(srsResult.nextReviewAt),
          isCorrect ? 1 : 0,
          isCorrect ? 0 : 1,
          skillDomain === 'conjugation' && isCorrect ? 1 : 0,
          skillDomain === 'conjugation' && !isCorrect ? 1 : 0,
        ]
      );
    } else if (skillDomain === 'kanji') {
      const writingScore = Number(metadata.writingScore ?? 0);
      await executeSql(
        `INSERT INTO kanji_progress (user_id, kanji_id, status, correct_count, wrong_count, writing_attempts, best_writing_score, streak, confidence_level, ease_factor, interval_days, last_reviewed_at, next_review_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)
         ON DUPLICATE KEY UPDATE
           status=VALUES(status),
           correct_count=correct_count + ?,
           wrong_count=wrong_count + ?,
           writing_attempts=writing_attempts + ?,
           best_writing_score=GREATEST(best_writing_score, ?),
           streak=VALUES(streak), confidence_level=VALUES(confidence_level),
           ease_factor=VALUES(ease_factor), interval_days=VALUES(interval_days),
           last_reviewed_at=NOW(), next_review_at=VALUES(next_review_at)`,
        [
          userId,
          itemId,
          srsResult.status,
          isCorrect ? 1 : 0,
          isCorrect ? 0 : 1,
          writingScore > 0 ? 1 : 0,
          writingScore,
          srsResult.streak,
          srsResult.confidenceLevel,
          srsResult.easeFactor,
          srsResult.intervalDays,
          new Date(srsResult.nextReviewAt),
          isCorrect ? 1 : 0,
          isCorrect ? 0 : 1,
          writingScore > 0 ? 1 : 0,
          writingScore,
        ]
      );
    } else if (skillDomain === 'grammar') {
      await executeSql(
        `INSERT INTO grammar_progress (user_id, grammar_id, status, correct_count, wrong_count, sentences_built, streak, confidence_level, ease_factor, interval_days, last_reviewed_at, next_review_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)
         ON DUPLICATE KEY UPDATE
           status=VALUES(status),
           correct_count=correct_count + ?,
           wrong_count=wrong_count + ?,
           sentences_built=sentences_built + ?,
           streak=VALUES(streak), confidence_level=VALUES(confidence_level),
           ease_factor=VALUES(ease_factor), interval_days=VALUES(interval_days),
           last_reviewed_at=NOW(), next_review_at=VALUES(next_review_at)`,
        [
          userId,
          itemId,
          srsResult.status,
          isCorrect ? 1 : 0,
          isCorrect ? 0 : 1,
          isCorrect ? 1 : 0,
          srsResult.streak,
          srsResult.confidenceLevel,
          srsResult.easeFactor,
          srsResult.intervalDays,
          new Date(srsResult.nextReviewAt),
          isCorrect ? 1 : 0,
          isCorrect ? 0 : 1,
          isCorrect ? 1 : 0,
        ]
      );
    }
  }

  // 3. Log to learning_history
  await executeSql(
    `INSERT INTO learning_history (user_id, activity_type, skill_domain, entity_type, entity_id, xp_earned, duration_seconds, is_success, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      activityType,
      skillDomain,
      skillDomain,
      itemId ?? null,
      xpEarned,
      durationSeconds,
      isCorrect ? 1 : 0,
      JSON.stringify(metadata),
    ]
  );

  await awardXpAndStreak(userId, xpEarned);

  return { xpEarned, srs: srsResult };
}
