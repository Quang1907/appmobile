import {
  analyzeLearningError,
  buildLearningAdvisorReport,
  computeRetrievability,
  createInitialFsrsState,
  mapSkillToDefaultCompetency,
  resolveEffectiveKnowledgeState,
  updateFsrsMemory,
  type CompetencyDimension,
  type ErrorAnalysisOutcome,
  type FsrsMemoryState,
  type FsrsReviewResult,
  type JlptCode,
  type KnowledgeStateCode,
  type LearningModuleType,
  type ReviewModeType,
  type SkillDomain,
} from '@sakura/shared';
import { createHash } from 'node:crypto';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';

export interface RecordSmartEventInput {
  userId: number;
  clientEventId?: string | null;
  moduleType: LearningModuleType;
  skillDomain: SkillDomain;
  competency?: CompetencyDimension | null;
  knowledgeId?: number | null;
  lessonId?: number | null;
  topicId?: number | null;
  jlptCode?: JlptCode | null;
  activityType: string;
  eventKind?: 'view' | 'practice' | 'review' | 'test';
  startedAt?: Date | string | null;
  completedAt?: Date | string | null;
  durationMs?: number;
  userAnswer?: string | null;
  expectedAnswer?: string | null;
  promptJa?: string | null;
  isCorrect: boolean;
  quality?: 0 | 1 | 2 | 3 | 4 | 5;
  attemptsCount?: number;
  difficultyLevel?: number;
  confidenceLevel?: number | null;
  hintsUsed?: number;
  aiFeedbackVi?: string | null;
  contentSource?: string;
  reviewMode?: ReviewModeType;
  isNewContext?: boolean;
  mistakeType?: string | null;
  metadata?: Record<string, unknown>;
}

export interface PersonalizedExerciseItem {
  id: string;
  type: 'particle_choice' | 'grammar_contrast' | 'conjugation_drill' | 'vocab_recall' | 'kanji_reading' | 'sentence_fix';
  rootCauseCode: string;
  categoryCode: string;
  skillDomain: SkillDomain;
  competency: CompetencyDimension;
  knowledgeId: number | null;
  jlptCode: string;
  promptVi: string;
  promptJa: string;
  readingKana?: string;
  options: string[];
  correctAnswer: string;
  explanationVi: string;
  usesLearnedVocab: boolean;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (raw == null) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function analyzeAndRecordError(params: {
  userId: number;
  learningEventId?: number | null;
  moduleType: LearningModuleType | SkillDomain;
  skillDomain: SkillDomain;
  competency?: CompetencyDimension | null;
  knowledgeId?: number | null;
  jlptCode?: JlptCode | null;
  promptJa?: string | null;
  userAnswer?: string | null;
  expectedAnswer?: string | null;
  contextSentence?: string | null;
  errorHintVi?: string | null;
  mistakeType?: string | null;
}): Promise<{
  analysis: ErrorAnalysisOutcome;
  clusterId: number;
  errorId: number;
  isDuplicateError: boolean;
}> {
  const analysis = analyzeLearningError({
    module: params.moduleType,
    skillDomain: params.skillDomain,
    competency: params.competency ?? null,
    knowledgeId: params.knowledgeId ?? null,
    jlptCode: params.jlptCode ?? null,
    promptJa: params.promptJa ?? null,
    userAnswer: params.userAnswer ?? null,
    expectedAnswer: params.expectedAnswer ?? null,
    contextSentence: params.contextSentence ?? null,
    errorHintVi: params.errorHintVi ?? null,
    mistakeType: params.mistakeType ?? null,
  });

  const dedupHash = sha256(`${params.userId}|${analysis.dedupKey}`);

  // 1. Check if this exact error already exists (prevent double-counting!)
  const existingError = await queryOne(
    'SELECT id, cluster_id, repeat_count FROM user_errors WHERE user_id = ? AND dedup_hash = ?',
    [params.userId, dedupHash]
  );

  // 2. Upsert error_cluster for (user_id, root_cause_code)
  let existingCluster = await queryOne(
    `SELECT id, occurrence_count, resolved_count, related_knowledge_json, sample_sentences_json
     FROM error_clusters WHERE user_id = ? AND root_cause_code = ?`,
    [params.userId, analysis.rootCauseCode]
  );

  const sampleText = params.userAnswer?.trim() || params.promptJa?.trim() || null;
  let clusterId: number;

  if (!existingCluster) {
    const relatedKnowledge = params.knowledgeId
      ? [{ skillDomain: params.skillDomain, knowledgeId: params.knowledgeId }]
      : [];
    const samples = sampleText ? [sampleText] : [];
    const priority = analysis.severity === 'high' ? 95 : analysis.severity === 'medium' ? 75 : 55;
    const ins = await executeSql(
      `INSERT INTO error_clusters (
        user_id, category_code, root_cause_code, title_vi, root_cause_vi, recommended_lesson_vi,
        occurrence_count, resolved_count, related_knowledge_json, sample_sentences_json,
        priority_score, improvement_rate, status, first_occurred_at, last_occurred_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, 0, 'active', NOW(), NOW())`,
      [
        params.userId,
        analysis.categoryCode,
        analysis.rootCauseCode,
        analysis.clusterTitleVi,
        analysis.rootCauseVi,
        analysis.recommendedLessonVi,
        JSON.stringify(relatedKnowledge),
        JSON.stringify(samples),
        priority,
      ]
    );
    clusterId = Number(ins.insertId);
  } else {
    clusterId = Number(existingCluster.id);
    const prevRelated = safeJsonParse<Array<{ skillDomain: string; knowledgeId: number }>>(
      existingCluster.related_knowledge_json,
      []
    );
    if (
      params.knowledgeId &&
      !prevRelated.some((r) => r.skillDomain === params.skillDomain && r.knowledgeId === params.knowledgeId)
    ) {
      prevRelated.push({ skillDomain: params.skillDomain, knowledgeId: params.knowledgeId });
    }
    const prevSamples = safeJsonParse<string[]>(existingCluster.sample_sentences_json, []);
    if (sampleText && !prevSamples.includes(sampleText)) {
      prevSamples.unshift(sampleText);
    }

    // Only increment cluster occurrence_count when it's a NEW distinct mistake instance
    const nextOcc = Number(existingCluster.occurrence_count) + (existingError ? 0 : 1);
    const resolved = Number(existingCluster.resolved_count);
    const improvement = nextOcc > 0 ? Math.min(100, Math.round((resolved / (nextOcc + resolved)) * 100)) : 0;
    const nextPriority = Math.min(150, 65 + nextOcc * 12 + (analysis.severity === 'high' ? 20 : 10));

    await executeSql(
      `UPDATE error_clusters
       SET occurrence_count = ?, related_knowledge_json = ?, sample_sentences_json = ?,
           priority_score = ?, improvement_rate = ?, status = 'active', last_occurred_at = NOW()
       WHERE id = ?`,
      [
        nextOcc,
        JSON.stringify(prevRelated.slice(0, 30)),
        JSON.stringify(prevSamples.slice(0, 10)),
        nextPriority,
        improvement,
        clusterId,
      ]
    );
  }

  // 3. Upsert user_errors without duplicating rows
  if (existingError) {
    await executeSql(
      `UPDATE user_errors
       SET repeat_count = repeat_count + 1, is_resolved = 0, last_seen_at = NOW(),
           learning_event_id = COALESCE(?, learning_event_id)
       WHERE id = ?`,
      [params.learningEventId ?? null, existingError.id]
    );
    return {
      analysis,
      clusterId,
      errorId: Number(existingError.id),
      isDuplicateError: true,
    };
  }

  const insErr = await executeSql(
    `INSERT INTO user_errors (
      user_id, cluster_id, learning_event_id, category_code, root_cause_code, error_subtype,
      skill_domain, knowledge_id, jlpt_code, prompt_ja, user_answer, expected_answer,
      position_info, explanation_vi, severity, confidence, is_undetermined, dedup_hash,
      repeat_count, is_resolved, last_seen_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, NOW())`,
    [
      params.userId,
      clusterId,
      params.learningEventId ?? null,
      analysis.categoryCode,
      analysis.rootCauseCode,
      analysis.errorSubtype,
      params.skillDomain,
      params.knowledgeId ?? null,
      params.jlptCode ?? null,
      params.promptJa?.slice(0, 400) ?? null,
      params.userAnswer?.slice(0, 500) ?? null,
      params.expectedAnswer?.slice(0, 500) ?? null,
      analysis.positionInfo?.slice(0, 200) ?? null,
      analysis.explanationVi,
      analysis.severity,
      analysis.confidence,
      analysis.isUndetermined ? 1 : 0,
      dedupHash,
    ]
  );

  return {
    analysis,
    clusterId,
    errorId: Number(insErr.insertId),
    isDuplicateError: false,
  };
}

export async function recordSmartLearningEvent(input: RecordSmartEventInput): Promise<{
  eventId: number;
  deduplicated: boolean;
  knowledgeState: FsrsReviewResult | null;
  errorDetected: ErrorAnalysisOutcome | null;
}> {
  const competency: CompetencyDimension =
    input.competency ?? mapSkillToDefaultCompetency(input.skillDomain, input.activityType);
  const eventKind = input.eventKind ?? 'practice';
  const completedAt = input.completedAt ? new Date(input.completedAt) : new Date();
  const durationMs = Math.max(0, input.durationMs ?? 15000);
  const startedAt = input.startedAt
    ? new Date(input.startedAt)
    : new Date(completedAt.getTime() - durationMs);

  // Idempotency guard for offline-synced events
  if (input.clientEventId) {
    const existing = await queryOne(
      'SELECT id FROM learning_events WHERE user_id = ? AND client_event_id = ?',
      [input.userId, input.clientEventId]
    );
    if (existing) {
      return {
        eventId: Number(existing.id),
        deduplicated: true,
        knowledgeState: null,
        errorDetected: null,
      };
    }
  }

  const insEvt = await executeSql(
    `INSERT INTO learning_events (
      user_id, client_event_id, module_type, skill_domain, competency, knowledge_id,
      lesson_id, topic_id, jlpt_code, activity_type, event_kind,
      started_at, completed_at, duration_ms, user_answer, expected_answer,
      is_correct, attempts_count, correct_count, wrong_count, difficulty_level,
      confidence_level, hints_used, ai_feedback_vi, content_source, metadata_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.userId,
      input.clientEventId ?? null,
      input.moduleType,
      input.skillDomain,
      competency,
      input.knowledgeId ?? null,
      input.lessonId ?? null,
      input.topicId ?? null,
      input.jlptCode ?? null,
      input.activityType,
      eventKind,
      startedAt,
      completedAt,
      durationMs,
      input.userAnswer ?? null,
      input.expectedAnswer ?? null,
      input.isCorrect ? 1 : 0,
      input.attemptsCount ?? 1,
      input.isCorrect && eventKind !== 'view' ? 1 : 0,
      !input.isCorrect && eventKind !== 'view' ? 1 : 0,
      input.difficultyLevel ?? 2,
      input.confidenceLevel ?? null,
      input.hintsUsed ?? 0,
      input.aiFeedbackVi ?? null,
      input.contentSource ?? 'official_curriculum',
      JSON.stringify(input.metadata ?? {}),
    ]
  );
  const eventId = Number(insEvt.insertId);

  let knowledgeState: FsrsReviewResult | null = null;
  let knowledgeStateId: number | null = null;

  if (input.knowledgeId && input.knowledgeId > 0) {
    const row = await queryOne(
      `SELECT id, learning_state, difficulty, stability, retrievability, review_count,
              correct_count, wrong_count, lapse_count, streak, hint_used_count,
              avg_response_ms, contexts_mastered, last_reviewed_at, next_review_at
       FROM user_knowledge_states
       WHERE user_id = ? AND skill_domain = ? AND knowledge_id = ? AND competency = ?`,
      [input.userId, input.skillDomain, input.knowledgeId, competency]
    );

    const currentState: FsrsMemoryState = row
      ? {
          learningState: String(row.learning_state) as KnowledgeStateCode,
          difficulty: Number(row.difficulty),
          stability: Number(row.stability),
          retrievability: Number(row.retrievability),
          reviewCount: Number(row.review_count),
          correctCount: Number(row.correct_count),
          wrongCount: Number(row.wrong_count),
          lapseCount: Number(row.lapse_count),
          streak: Number(row.streak),
          hintUsedCount: Number(row.hint_used_count),
          avgResponseMs: Number(row.avg_response_ms),
          contextsMastered: Number(row.contexts_mastered),
          lastReviewedAt: row.last_reviewed_at ? new Date(row.last_reviewed_at).toISOString() : null,
          nextReviewAt: new Date(row.next_review_at).toISOString(),
        }
      : createInitialFsrsState(completedAt);

    knowledgeState = updateFsrsMemory(currentState, {
      isCorrect: input.isCorrect,
      quality: input.quality,
      hintsUsed: input.hintsUsed ?? 0,
      responseTimeMs: durationMs,
      eventKind,
      isNewContext: input.isNewContext ?? false,
      now: completedAt,
    });

    const upsertRes = await executeSql(
      `INSERT INTO user_knowledge_states (
        user_id, skill_domain, knowledge_id, competency, jlpt_code, lesson_id,
        learning_state, difficulty, stability, retrievability, review_count,
        correct_count, wrong_count, lapse_count, streak, hint_used_count,
        avg_response_ms, contexts_mastered, priority_score, last_reviewed_at, next_review_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        jlpt_code = COALESCE(VALUES(jlpt_code), jlpt_code),
        lesson_id = COALESCE(VALUES(lesson_id), lesson_id),
        learning_state = VALUES(learning_state),
        difficulty = VALUES(difficulty),
        stability = VALUES(stability),
        retrievability = VALUES(retrievability),
        review_count = VALUES(review_count),
        correct_count = VALUES(correct_count),
        wrong_count = VALUES(wrong_count),
        lapse_count = VALUES(lapse_count),
        streak = VALUES(streak),
        hint_used_count = VALUES(hint_used_count),
        avg_response_ms = VALUES(avg_response_ms),
        contexts_mastered = VALUES(contexts_mastered),
        priority_score = VALUES(priority_score),
        last_reviewed_at = VALUES(last_reviewed_at),
        next_review_at = VALUES(next_review_at)`,
      [
        input.userId,
        input.skillDomain,
        input.knowledgeId,
        competency,
        input.jlptCode ?? null,
        input.lessonId ?? null,
        knowledgeState.learningState,
        knowledgeState.difficulty,
        knowledgeState.stability,
        knowledgeState.retrievability,
        knowledgeState.reviewCount,
        knowledgeState.correctCount,
        knowledgeState.wrongCount,
        knowledgeState.lapseCount,
        knowledgeState.streak,
        knowledgeState.hintUsedCount,
        knowledgeState.avgResponseMs,
        knowledgeState.contextsMastered,
        knowledgeState.priorityScore,
        knowledgeState.lastReviewedAt ? new Date(knowledgeState.lastReviewedAt) : null,
        new Date(knowledgeState.nextReviewAt),
      ]
    );

    knowledgeStateId = row ? Number(row.id) : Number(upsertRes.insertId || 0) || null;

    if (eventKind !== 'view') {
      await executeSql(
        `INSERT INTO review_history (
          user_id, knowledge_state_id, skill_domain, knowledge_id, competency,
          review_mode, quality, is_correct, hints_used, response_time_ms,
          prev_state, next_state, prev_stability, next_stability, interval_days
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.userId,
          knowledgeStateId,
          input.skillDomain,
          input.knowledgeId,
          competency,
          input.reviewMode ?? 'recall',
          input.quality ?? (input.isCorrect ? 4 : 1),
          input.isCorrect ? 1 : 0,
          input.hintsUsed ?? 0,
          durationMs,
          knowledgeState.previousState,
          knowledgeState.learningState,
          currentState.stability,
          knowledgeState.stability,
          knowledgeState.intervalDays,
        ]
      );
    }

    // If user answered correctly & independently, mark related unresolved errors on this item as improved/resolved!
    if (input.isCorrect && eventKind !== 'view' && (input.hintsUsed ?? 0) === 0) {
      const relatedErrs = await queryRows(
        `SELECT id, cluster_id FROM user_errors
         WHERE user_id = ? AND skill_domain = ? AND knowledge_id = ? AND is_resolved = 0`,
        [input.userId, input.skillDomain, input.knowledgeId]
      );
      if (relatedErrs.length > 0) {
        const clusterIds = [...new Set(relatedErrs.map((e) => Number(e.cluster_id)))];
        await executeSql(
          `UPDATE user_errors SET is_resolved = 1
           WHERE user_id = ? AND skill_domain = ? AND knowledge_id = ? AND is_resolved = 0`,
          [input.userId, input.skillDomain, input.knowledgeId]
        );
        for (const cid of clusterIds) {
          const [counts] = await queryRows(
            `SELECT SUM(CASE WHEN is_resolved = 1 THEN 1 ELSE 0 END) AS res_cnt,
                    COUNT(*) AS total_cnt
             FROM user_errors WHERE cluster_id = ?`,
            [cid]
          );
          const resCnt = Number(counts?.res_cnt ?? 0);
          const totCnt = Number(counts?.total_cnt ?? 1);
          const imp = Math.min(100, Math.round((resCnt / Math.max(1, totCnt)) * 100));
          const nextStatus = imp >= 100 ? 'resolved' : imp >= 40 ? 'improving' : 'active';
          await executeSql(
            'UPDATE error_clusters SET resolved_count = ?, improvement_rate = ?, status = ? WHERE id = ?',
            [resCnt, imp, nextStatus, cid]
          );
        }
      }
    }
  }

  let errorDetected: ErrorAnalysisOutcome | null = null;
  if (!input.isCorrect && eventKind !== 'view') {
    const errRes = await analyzeAndRecordError({
      userId: input.userId,
      learningEventId: eventId,
      moduleType: input.moduleType,
      skillDomain: input.skillDomain,
      competency,
      knowledgeId: input.knowledgeId ?? null,
      jlptCode: input.jlptCode ?? null,
      promptJa: input.promptJa ?? null,
      userAnswer: input.userAnswer ?? null,
      expectedAnswer: input.expectedAnswer ?? null,
      errorHintVi: input.aiFeedbackVi ?? null,
      mistakeType: input.mistakeType ?? null,
    });
    errorDetected = errRes.analysis;
  }

  return {
    eventId,
    deduplicated: false,
    knowledgeState,
    errorDetected,
  };
}

async function enrichKnowledgeItem(skillDomain: string, knowledgeId: number): Promise<{
  promptJa: string;
  readingKana: string;
  meaningVi: string;
  jlptCode: string;
}> {
  if (skillDomain === 'vocabulary' || skillDomain === 'conjugation') {
    const v = await queryOne(
      `SELECT v.kanji, v.hiragana, v.primary_meaning_vi, jl.code AS jlpt_code
       FROM vocabulary v JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       WHERE v.id = ?`,
      [knowledgeId]
    );
    if (v) {
      return {
        promptJa: String(v.kanji || v.hiragana),
        readingKana: String(v.hiragana),
        meaningVi: String(v.primary_meaning_vi),
        jlptCode: String(v.jlpt_code),
      };
    }
  } else if (skillDomain === 'kanji') {
    const k = await queryOne(
      `SELECT k.character_ja, k.han_viet, k.meaning_vi, jl.code AS jlpt_code
       FROM kanji k JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       WHERE k.id = ?`,
      [knowledgeId]
    );
    if (k) {
      return {
        promptJa: String(k.character_ja),
        readingKana: String(k.han_viet),
        meaningVi: String(k.meaning_vi),
        jlptCode: String(k.jlpt_code),
      };
    }
  } else if (skillDomain === 'grammar') {
    const g = await queryOne(
      `SELECT g.title_ja, g.title_romaji, g.meaning_vi, jl.code AS jlpt_code
       FROM grammar g JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       WHERE g.id = ?`,
      [knowledgeId]
    );
    if (g) {
      return {
        promptJa: String(g.title_ja),
        readingKana: String(g.title_romaji),
        meaningVi: String(g.meaning_vi),
        jlptCode: String(g.jlpt_code),
      };
    }
  }
  return {
    promptJa: `#${knowledgeId}`,
    readingKana: '',
    meaningVi: 'Nội dung luyện tập',
    jlptCode: 'N5',
  };
}

export async function getTodayReviews(userId: number) {
  const now = new Date();
  const rows = await queryRows(
    `SELECT * FROM user_knowledge_states
     WHERE user_id = ?
     ORDER BY (next_review_at <= NOW()) DESC, priority_score DESC, next_review_at ASC
     LIMIT 60`,
    [userId]
  );

  const enriched = await Promise.all(
    rows.map(async (r) => {
      const stateObj: FsrsMemoryState = {
        learningState: String(r.learning_state) as KnowledgeStateCode,
        difficulty: Number(r.difficulty),
        stability: Number(r.stability),
        retrievability: Number(r.retrievability),
        reviewCount: Number(r.review_count),
        correctCount: Number(r.correct_count),
        wrongCount: Number(r.wrong_count),
        lapseCount: Number(r.lapse_count),
        streak: Number(r.streak),
        hintUsedCount: Number(r.hint_used_count),
        avgResponseMs: Number(r.avg_response_ms),
        contextsMastered: Number(r.contexts_mastered),
        lastReviewedAt: r.last_reviewed_at ? new Date(r.last_reviewed_at).toISOString() : null,
        nextReviewAt: new Date(r.next_review_at).toISOString(),
      };
      const liveR = computeRetrievability(stateObj.stability, stateObj.lastReviewedAt, now);
      const effectiveState = resolveEffectiveKnowledgeState(stateObj, now);
      const nextMs = new Date(stateObj.nextReviewAt).getTime();
      const isOverdue = nextMs < now.getTime() - 2 * 60 * 60 * 1000;
      const isDueToday = nextMs <= now.getTime() + 12 * 60 * 60 * 1000;
      const info = await enrichKnowledgeItem(String(r.skill_domain), Number(r.knowledge_id));

      return {
        id: Number(r.id),
        skillDomain: String(r.skill_domain),
        knowledgeId: Number(r.knowledge_id),
        competency: String(r.competency),
        learningState: effectiveState,
        difficulty: stateObj.difficulty,
        stability: stateObj.stability,
        retrievability: liveR,
        reviewCount: stateObj.reviewCount,
        correctCount: stateObj.correctCount,
        wrongCount: stateObj.wrongCount,
        lapseCount: stateObj.lapseCount,
        priorityScore: Number(r.priority_score),
        nextReviewAt: stateObj.nextReviewAt,
        isOverdue,
        isDueToday,
        ...info,
      };
    })
  );

  const overdue = enriched.filter((e) => e.isOverdue);
  const dueToday = enriched.filter((e) => e.isDueToday && !e.isOverdue);
  const highPriority = enriched.filter((e) => e.learningState === 'WEAK' || e.priorityScore >= 110);

  return {
    overdueCount: overdue.length,
    dueTodayCount: dueToday.length,
    highPriorityCount: highPriority.length,
    estimatedMinutes: Math.max(5, Math.min(40, Math.ceil((overdue.length + dueToday.length) * 0.7))),
    overdue,
    dueToday,
    highPriority: highPriority.slice(0, 15),
  };
}

export async function getReviewSchedule(userId: number) {
  const now = new Date();
  const rows = await queryRows(
    `SELECT skill_domain, knowledge_id, competency, learning_state, next_review_at, stability, last_reviewed_at
     FROM user_knowledge_states
     WHERE user_id = ?
     ORDER BY next_review_at ASC`,
    [userId]
  );

  const endToday = new Date(now);
  endToday.setHours(23, 59, 59, 999);
  const endTomorrow = new Date(endToday.getTime() + 24 * 60 * 60 * 1000);
  const end7Days = new Date(endToday.getTime() + 7 * 24 * 60 * 60 * 1000);
  const end30Days = new Date(endToday.getTime() + 30 * 24 * 60 * 60 * 1000);

  let overdue = 0;
  let today = 0;
  let tomorrow = 0;
  let next7Days = 0;
  let next30Days = 0;

  const dailyMap = new Map<string, number>();

  for (const r of rows) {
    const t = new Date(r.next_review_at).getTime();
    const dateKey = new Date(r.next_review_at).toISOString().slice(0, 10);
    dailyMap.set(dateKey, (dailyMap.get(dateKey) ?? 0) + 1);

    if (t < now.getTime()) {
      overdue += 1;
    } else if (t <= endToday.getTime()) {
      today += 1;
    } else if (t <= endTomorrow.getTime()) {
      tomorrow += 1;
      next7Days += 1;
      next30Days += 1;
    } else if (t <= end7Days.getTime()) {
      next7Days += 1;
      next30Days += 1;
    } else if (t <= end30Days.getTime()) {
      next30Days += 1;
    }
  }

  const upcomingByDay = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getTime() + i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    return { date: key, count: dailyMap.get(key) ?? 0 };
  });

  return {
    overdue,
    today,
    tomorrow,
    next7Days,
    next30Days,
    upcomingByDay,
  };
}

export async function getSmartDashboard(userId: number) {
  const now = new Date();
  const [
    user,
    stateRows,
    clusterRows,
    unresolvedErrRow,
    dailyRows,
    weeklyRow,
    prevWeekRow,
    todayDoneRow,
    goalRow,
    jlptRows,
    todayReviews,
    schedule,
  ] = await Promise.all([
    queryOne('SELECT xp, streak_days, target_jlpt, plan FROM users WHERE id = ?', [userId]),
    queryRows('SELECT * FROM user_knowledge_states WHERE user_id = ?', [userId]),
    queryRows(
      `SELECT ec.*, cat.name_vi AS category_name_vi, cat.icon_name, cat.color_hex
       FROM error_clusters ec
       JOIN error_categories cat ON cat.code = ec.category_code
       WHERE ec.user_id = ?
       ORDER BY (ec.status = 'active') DESC, ec.priority_score DESC, ec.last_occurred_at DESC
       LIMIT 20`,
      [userId]
    ),
    queryOne('SELECT COUNT(*) AS cnt FROM user_errors WHERE user_id = ? AND is_resolved = 0', [userId]),
    queryRows(
      `SELECT DATE(completed_at) AS study_date,
              COUNT(*) AS total_events,
              SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct_events,
              SUM(CASE WHEN is_correct = 0 THEN 1 ELSE 0 END) AS wrong_events
       FROM learning_events
       WHERE user_id = ? AND event_kind != 'view' AND completed_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       GROUP BY DATE(completed_at)
       ORDER BY study_date ASC`,
      [userId]
    ),
    queryOne(
      `SELECT COUNT(*) AS total_cnt, SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS ok_cnt
       FROM learning_events
       WHERE user_id = ? AND event_kind != 'view' AND completed_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
      [userId]
    ),
    queryOne(
      `SELECT COUNT(*) AS total_cnt, SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS ok_cnt
       FROM learning_events
       WHERE user_id = ? AND event_kind != 'view'
         AND completed_at >= DATE_SUB(NOW(), INTERVAL 14 DAY)
         AND completed_at < DATE_SUB(NOW(), INTERVAL 7 DAY)`,
      [userId]
    ),
    queryOne(
      `SELECT COUNT(*) AS done_today FROM learning_events
       WHERE user_id = ? AND event_kind != 'view' AND DATE(completed_at) = CURDATE()`,
      [userId]
    ),
    queryOne('SELECT * FROM learning_goals WHERE user_id = ?', [userId]),
    queryRows(
      `SELECT COALESCE(jlpt_code, 'N5') AS jlpt_code,
              COUNT(*) AS studied,
              SUM(CASE WHEN learning_state = 'MASTERED' THEN 1 ELSE 0 END) AS mastered,
              SUM(CASE WHEN learning_state = 'WEAK' THEN 1 ELSE 0 END) AS weak
       FROM user_knowledge_states
       WHERE user_id = ?
       GROUP BY COALESCE(jlpt_code, 'N5')`,
      [userId]
    ),
    getTodayReviews(userId),
    getReviewSchedule(userId),
  ]);

  // Also count legacy vocab/kanji/grammar progress so users with prior progress see unified numbers!
  const [legacyCounts] = await queryRows(
    `SELECT
       (SELECT COUNT(*) FROM vocabulary_progress WHERE user_id = ?) AS vp_cnt,
       (SELECT COUNT(*) FROM kanji_progress WHERE user_id = ?) AS kp_cnt,
       (SELECT COUNT(*) FROM grammar_progress WHERE user_id = ?) AS gp_cnt`,
    [userId, userId, userId]
  );

  const stateCounts: Record<KnowledgeStateCode, number> = {
    NEW: 0,
    LEARNING: 0,
    WEAK: 0,
    REVIEW_DUE: 0,
    STABLE: 0,
    MASTERED: 0,
  };

  const vocabIds = new Set<number>();
  const kanjiIds = new Set<number>();
  const grammarIds = new Set<number>();
  let rSum = 0;

  for (const r of stateRows) {
    const st: FsrsMemoryState = {
      learningState: String(r.learning_state) as KnowledgeStateCode,
      difficulty: Number(r.difficulty),
      stability: Number(r.stability),
      retrievability: Number(r.retrievability),
      reviewCount: Number(r.review_count),
      correctCount: Number(r.correct_count),
      wrongCount: Number(r.wrong_count),
      lapseCount: Number(r.lapse_count),
      streak: Number(r.streak),
      hintUsedCount: Number(r.hint_used_count),
      avgResponseMs: Number(r.avg_response_ms),
      contextsMastered: Number(r.contexts_mastered),
      lastReviewedAt: r.last_reviewed_at ? new Date(r.last_reviewed_at).toISOString() : null,
      nextReviewAt: new Date(r.next_review_at).toISOString(),
    };
    const eff = resolveEffectiveKnowledgeState(st, now);
    stateCounts[eff] = (stateCounts[eff] ?? 0) + 1;
    rSum += computeRetrievability(st.stability, st.lastReviewedAt, now);

    const domain = String(r.skill_domain);
    if (domain === 'vocabulary' || domain === 'conjugation') vocabIds.add(Number(r.knowledge_id));
    else if (domain === 'kanji') kanjiIds.add(Number(r.knowledge_id));
    else if (domain === 'grammar') grammarIds.add(Number(r.knowledge_id));
  }

  const vocabLearned = Math.max(vocabIds.size, Number(legacyCounts?.vp_cnt ?? 0));
  const kanjiLearned = Math.max(kanjiIds.size, Number(legacyCounts?.kp_cnt ?? 0));
  const grammarLearned = Math.max(grammarIds.size, Number(legacyCounts?.gp_cnt ?? 0));
  const estimatedRetentionPct = stateRows.length > 0 ? Math.round((rSum / stateRows.length) * 100) : 100;

  const weeklyAttempts = Number(weeklyRow?.total_cnt ?? 0);
  const weeklyCorrect = Number(weeklyRow?.ok_cnt ?? 0);
  const weeklyAccuracyPct = weeklyAttempts > 0 ? Math.round((weeklyCorrect / weeklyAttempts) * 100) : 0;

  const prevWeekAttempts = Number(prevWeekRow?.total_cnt ?? 0);
  const prevWeekAccuracyPct =
    prevWeekAttempts > 0
      ? Math.round((Number(prevWeekRow?.ok_cnt ?? 0) / prevWeekAttempts) * 100)
      : null;

  const clusters = clusterRows.map((c) => ({
    id: Number(c.id),
    categoryCode: String(c.category_code),
    categoryNameVi: String(c.category_name_vi),
    iconName: String(c.icon_name),
    colorHex: String(c.color_hex),
    rootCauseCode: String(c.root_cause_code),
    titleVi: String(c.title_vi),
    rootCauseVi: String(c.root_cause_vi),
    recommendedLessonVi: String(c.recommended_lesson_vi),
    occurrenceCount: Number(c.occurrence_count),
    resolvedCount: Number(c.resolved_count),
    priorityScore: Number(c.priority_score),
    improvementRate: Number(c.improvement_rate),
    status: String(c.status),
    relatedKnowledge: safeJsonParse<Array<{ skillDomain: string; knowledgeId: number }>>(
      c.related_knowledge_json,
      []
    ),
    sampleSentences: safeJsonParse<string[]>(c.sample_sentences_json, []),
    lastOccurredAt: c.last_occurred_at,
  }));

  const advisor = buildLearningAdvisorReport({
    vocabLearned,
    kanjiLearned,
    grammarLearned,
    masteredCount: stateCounts.MASTERED,
    dueCount: todayReviews.dueTodayCount + todayReviews.overdueCount,
    overdueCount: todayReviews.overdueCount,
    weakCount: stateCounts.WEAK,
    unresolvedErrors: Number(unresolvedErrRow?.cnt ?? 0),
    estimatedRetentionPct,
    streakDays: Number(user?.streak_days ?? 0),
    weeklyAttempts,
    weeklyAccuracyPct,
    prevWeekAccuracyPct,
    topClusters: clusters
      .filter((c) => c.status !== 'resolved')
      .slice(0, 3)
      .map((c) => ({
        rootCauseCode: c.rootCauseCode,
        titleVi: c.titleVi,
        categoryCode: c.categoryCode,
        occurrenceCount: c.occurrenceCount,
        improvementRate: c.improvementRate,
        recommendedLessonVi: c.recommendedLessonVi,
      })),
  });

  const dailyGoalTarget = Number(goalRow?.daily_review_target ?? 15);
  const completedToday = Number(todayDoneRow?.done_today ?? 0);

  return {
    overview: {
      vocabLearned,
      kanjiLearned,
      grammarLearned,
      masteredCount: stateCounts.MASTERED,
      dueCount: todayReviews.dueTodayCount + todayReviews.overdueCount,
      overdueCount: todayReviews.overdueCount,
      weakCount: stateCounts.WEAK,
      unresolvedErrors: Number(unresolvedErrRow?.cnt ?? 0),
      estimatedRetentionPct,
      streakDays: Number(user?.streak_days ?? 0),
      xp: Number(user?.xp ?? 0),
      targetJlpt: String(user?.target_jlpt ?? 'N5'),
    },
    todayPlan: {
      overdueCount: todayReviews.overdueCount,
      dueTodayCount: todayReviews.dueTodayCount,
      highPriorityCount: todayReviews.highPriorityCount,
      estimatedMinutes: advisor.estimatedMinutesToday,
      completedToday,
      dailyGoalTarget,
      goalProgressPct: Math.min(100, Math.round((completedToday / Math.max(1, dailyGoalTarget)) * 100)),
      items: [...todayReviews.overdue, ...todayReviews.dueToday].slice(0, 12),
    },
    errorClusters: clusters,
    schedule,
    reports: {
      stateDistribution: stateCounts,
      dailyActivity: dailyRows.map((d) => ({
        date: String(d.study_date).slice(0, 10),
        total: Number(d.total_events),
        correct: Number(d.correct_events),
        wrong: Number(d.wrong_events),
        accuracy:
          Number(d.total_events) > 0
            ? Math.round((Number(d.correct_events) / Number(d.total_events)) * 100)
            : 0,
      })),
      weeklyAccuracyPct,
      prevWeekAccuracyPct,
      jlptProgress: ['N5', 'N4', 'N3', 'N2', 'N1'].map((lvl) => {
        const found = jlptRows.find((r) => String(r.jlpt_code) === lvl);
        return {
          jlptCode: lvl,
          studied: Number(found?.studied ?? 0),
          mastered: Number(found?.mastered ?? 0),
          weak: Number(found?.weak ?? 0),
        };
      }),
    },
    advisor,
  };
}

export async function generatePersonalizedExercises(
  userId: number,
  opts: { rootCauseCode?: string; categoryCode?: string; limit?: number } = {}
): Promise<{
  targetCluster: { rootCauseCode: string; titleVi: string; categoryCode: string } | null;
  exercises: PersonalizedExerciseItem[];
}> {
  const limit = Math.min(12, Math.max(3, opts.limit ?? 6));
  const user = await queryOne('SELECT target_jlpt FROM users WHERE id = ?', [userId]);
  const targetJlpt = String(user?.target_jlpt ?? 'N5');

  // Identify target weakness cluster
  const targetClusterRow = opts.rootCauseCode
    ? await queryOne(
        'SELECT root_cause_code, title_vi, category_code FROM error_clusters WHERE user_id = ? AND root_cause_code = ?',
        [userId, opts.rootCauseCode]
      )
    : opts.categoryCode
      ? await queryOne(
          `SELECT root_cause_code, title_vi, category_code FROM error_clusters
           WHERE user_id = ? AND category_code = ? AND status != 'resolved'
           ORDER BY priority_score DESC LIMIT 1`,
          [userId, opts.categoryCode]
        )
      : await queryOne(
          `SELECT root_cause_code, title_vi, category_code FROM error_clusters
           WHERE user_id = ? AND status != 'resolved'
           ORDER BY priority_score DESC LIMIT 1`,
          [userId]
        );

  const cause = String(targetClusterRow?.root_cause_code ?? opts.rootCauseCode ?? 'GENERAL_WEAK');
  const exercises: PersonalizedExerciseItem[] = [];

  // Pull user's learned vocabulary IDs to prioritize familiar words in new contexts!
  const learnedVocabRows = await queryRows(
    `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, jl.code AS jlpt_code
     FROM vocabulary_progress vp
     JOIN vocabulary v ON v.id = vp.vocabulary_id
     JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
     WHERE vp.user_id = ?
     ORDER BY vp.wrong_count DESC, vp.updated_at DESC
     LIMIT 20`,
    [userId]
  );
  const learnedIds = new Set(learnedVocabRows.map((r) => Number(r.id)));

  // 1. Particle discrimination exercises (に/で, は/が, を/が)
  if (cause.startsWith('PARTICLE_') || opts.categoryCode === 'particle') {
    const particleBank = [
      {
        cause: 'PARTICLE_NI_DE',
        promptVi: 'Chọn trợ từ đúng cho địa điểm diễn ra hành động ("Học ở thư viện"):',
        promptJa: '図書館（　）日本語を勉強します。',
        readingKana: 'としょかん（　）にほんごをべんきょうします。',
        options: ['で', 'に', 'を', 'へ'],
        correctAnswer: 'で',
        explanationVi: '勉強します là động từ hành động diễn ra tại địa điểm → dùng で (không dùng に).',
      },
      {
        cause: 'PARTICLE_NI_DE',
        promptVi: 'Chọn trợ từ đúng cho vị trí tồn tại ("Có mèo trong phòng"):',
        promptJa: '部屋（　）猫がいます。',
        readingKana: 'へや（　）ねこがいます。',
        options: ['に', 'で', 'を', 'は'],
        correctAnswer: 'に',
        explanationVi: 'います / あります diễn tả sự tồn tại ở một vị trí cố định → bắt buộc dùng に.',
      },
      {
        cause: 'PARTICLE_NI_DE',
        promptVi: 'Chọn trợ từ đúng cho phương tiện ("Đi làm bằng tàu điện"):',
        promptJa: '電車（　）会社へ行きます。',
        readingKana: 'でんしゃ（　）かいしゃへいきます。',
        options: ['で', 'に', 'が', 'と'],
        correctAnswer: 'で',
        explanationVi: 'Phương tiện di chuyển / công cụ thực hiện hành động dùng trợ từ で.',
      },
      {
        cause: 'PARTICLE_WO_GA',
        promptVi: 'Chọn trợ từ đúng với tính từ cảm xúc ("Tôi thích sushi"):',
        promptJa: 'わたしはすし（　）好きです。',
        readingKana: 'わたしはすし（　）すきです。',
        options: ['が', 'を', 'に', 'で'],
        correctAnswer: 'が',
        explanationVi: '好き (thích), 嫌い (ghét), 上手 (giỏi), わかる (hiểu) đi với trợ từ が, không dùng を.',
      },
      {
        cause: 'PARTICLE_WA_GA',
        promptVi: 'Chọn trợ từ đúng cho tự động từ ("Cửa đã mở"):',
        promptJa: 'ドア（　）開きました。',
        readingKana: 'どあ（　）あきました。',
        options: ['が', 'を', 'で', 'に'],
        correctAnswer: 'が',
        explanationVi: '開きます (tự mở) là tự động từ, chủ thể biến đổi trạng thái đi với が.',
      },
    ];
    for (let i = 0; i < particleBank.length && exercises.length < limit; i++) {
      const p = particleBank[i]!;
      exercises.push({
        id: `pex_part_${i}_${Date.now()}`,
        type: 'particle_choice',
        rootCauseCode: p.cause,
        categoryCode: 'particle',
        skillDomain: 'grammar',
        competency: 'grammar_application',
        knowledgeId: null,
        jlptCode: targetJlpt,
        promptVi: p.promptVi,
        promptJa: p.promptJa,
        readingKana: p.readingKana,
        options: p.options,
        correctAnswer: p.correctAnswer,
        explanationVi: p.explanationVi,
        usesLearnedVocab: learnedIds.size > 0,
      });
    }
  }

  // 2. Grammar confusion: ～たら vs ～たあとで / ～まで
  if (cause === 'GRAMMAR_CONFUSION_TARA_ATODE' || cause === 'GRAMMAR_CONFUSION_MADE_TARA') {
    const contrastBank = [
      {
        promptVi: 'Chọn mẫu đúng cho trình tự rõ ràng ("Sau khi kết thúc cuộc họp, tôi sẽ gọi điện"):',
        promptJa: '会議が終わっ（　）、電話します。',
        readingKana: 'かいぎがおわっ（　）、でんわします。',
        options: ['たあとで', 'まで', 'ながら', 'のに'],
        correctAnswer: 'たあとで',
        explanationVi: '～たあとで nhấn mạnh trình tự hành động B xảy ra sau khi hành động A kết thúc.',
      },
      {
        promptVi: 'Chọn mẫu đúng cho điều kiện giả định ("Nếu trời mưa thì tôi sẽ không đi công viên"):',
        promptJa: '雨が降っ（　）、公園へ行きません。',
        readingKana: 'あめがふっ（　）、こうえんへいきません。',
        options: ['たら', 'たあとで', 'まで', 'てから'],
        correctAnswer: 'たら',
        explanationVi: 'Trời mưa là điều kiện giả định chưa chắc xảy ra → dùng ～たら (không dùng ～たあとで).',
      },
      {
        promptVi: 'Chọn mẫu đúng ("Khi hết hộp thì tôi sẽ mua hộp mới"):',
        promptJa: '箱がなくなっ（　）、買います。',
        readingKana: 'はこがなくなっ（　）、かいます。',
        options: ['たら', 'まで', 'ながら', 'ので'],
        correctAnswer: 'たら',
        explanationVi: 'Khi sự việc xảy ra làm điều kiện để hành động sau diễn ra → dùng ～たら (không dùng まで).',
      },
    ];
    for (let i = 0; i < contrastBank.length && exercises.length < limit; i++) {
      const c = contrastBank[i]!;
      exercises.push({
        id: `pex_gcon_${i}_${Date.now()}`,
        type: 'grammar_contrast',
        rootCauseCode: cause,
        categoryCode: 'grammar',
        skillDomain: 'grammar',
        competency: 'grammar_application',
        knowledgeId: null,
        jlptCode: targetJlpt,
        promptVi: c.promptVi,
        promptJa: c.promptJa,
        readingKana: c.readingKana,
        options: c.options,
        correctAnswer: c.correctAnswer,
        explanationVi: c.explanationVi,
        usesLearnedVocab: true,
      });
    }
  }

  // 3. Verb Conjugation Drills from real DB (prioritizing Group 1/2/3 & target form)
  if (cause.startsWith('CONJ_') || opts.categoryCode === 'conjugation' || exercises.length < limit) {
    const formFilter =
      cause === 'CONJ_TA_FORM'
        ? "vc.form_code = 'ta'"
        : cause === 'CONJ_TE_FORM'
          ? "vc.form_code = 'te'"
          : cause === 'CONJ_NAI_FORM'
            ? "vc.form_code = 'nai'"
            : "vc.form_code IN ('ta', 'te', 'nai')";

    const conjRows = await queryRows(
      `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, jl.code AS jlpt_code,
              vg.group_number, vc.form_code, vc.form_name_vi, vc.conjugated_kanji, vc.rule_explanation_vi
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN verb_conjugations vc ON vc.vocabulary_id = v.id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       WHERE ${formFilter}
         AND v.hiragana NOT LIKE '%～%'
         AND v.hiragana NOT LIKE '%~%'
         AND v.hiragana NOT LIKE '%;%'
       ORDER BY (v.id IN (${learnedIds.size > 0 ? [...learnedIds].join(',') : '0'})) DESC, RAND()
       LIMIT 10`
    );

    const allForms = conjRows.map((r) => String(r.conjugated_kanji));
    for (const r of conjRows) {
      if (exercises.length >= limit) break;
      const correct = String(r.conjugated_kanji);
      const distractors = allForms.filter((f) => f !== correct).slice(0, 3);
      if (distractors.length < 2) continue;
      exercises.push({
        id: `pex_conj_${r.id}_${r.form_code}`,
        type: 'conjugation_drill',
        rootCauseCode: cause.startsWith('CONJ_') ? cause : 'CONJ_TA_FORM',
        categoryCode: 'conjugation',
        skillDomain: 'conjugation',
        competency: 'conjugation',
        knowledgeId: Number(r.id),
        jlptCode: String(r.jlpt_code),
        promptVi: `Chia động từ "${r.kanji || r.hiragana}" (${r.primary_meaning_vi}) sang ${r.form_name_vi}:`,
        promptJa: `${r.kanji || r.hiragana} → ${r.form_name_vi}`,
        readingKana: String(r.hiragana),
        options: [correct, ...distractors].sort(() => Math.random() - 0.5),
        correctAnswer: correct,
        explanationVi: `${r.rule_explanation_vi} (Đáp án chuẩn: ${correct})`,
        usesLearnedVocab: learnedIds.has(Number(r.id)),
      });
    }
  }

  // 4. Fill remaining slots with Vocabulary / Kanji recall from user's weak or JLPT items
  if (exercises.length < limit) {
    const vocabRows = await queryRows(
      `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, jl.code AS jlpt_code
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       WHERE v.hiragana NOT LIKE '%～%' AND v.hiragana NOT LIKE '%~%' AND v.hiragana NOT LIKE '%;%'
       ORDER BY (v.id IN (${learnedIds.size > 0 ? [...learnedIds].join(',') : '0'})) DESC, RAND()
       LIMIT 10`
    );
    const meanings = vocabRows.map((v) => String(v.primary_meaning_vi));
    for (const v of vocabRows) {
      if (exercises.length >= limit) break;
      const correct = String(v.primary_meaning_vi);
      const distractors = meanings.filter((m) => m !== correct).slice(0, 3);
      if (distractors.length < 2) continue;
      exercises.push({
        id: `pex_voc_${v.id}`,
        type: 'vocab_recall',
        rootCauseCode: 'VOCAB_MEANING_FORGOTTEN',
        categoryCode: 'vocabulary',
        skillDomain: 'vocabulary',
        competency: 'vocab_recall',
        knowledgeId: Number(v.id),
        jlptCode: String(v.jlpt_code),
        promptVi: `Chọn nghĩa tiếng Việt đúng của từ "${v.kanji || v.hiragana}" (${v.hiragana}):`,
        promptJa: String(v.kanji || v.hiragana),
        readingKana: String(v.hiragana),
        options: [correct, ...distractors].sort(() => Math.random() - 0.5),
        correctAnswer: correct,
        explanationVi: `${v.kanji || v.hiragana} (${v.hiragana}) có nghĩa là "${correct}" (${v.jlpt_code}).`,
        usesLearnedVocab: learnedIds.has(Number(v.id)),
      });
    }
  }

  return {
    targetCluster: targetClusterRow
      ? {
          rootCauseCode: String(targetClusterRow.root_cause_code),
          titleVi: String(targetClusterRow.title_vi),
          categoryCode: String(targetClusterRow.category_code),
        }
      : null,
    exercises,
  };
}

export async function getNotificationPreferences(userId: number) {
  let row = await queryOne('SELECT * FROM notification_preferences WHERE user_id = ?', [userId]);
  if (!row) {
    const defaultDays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    await executeSql(
      `INSERT IGNORE INTO notification_preferences (
        user_id, daily_reminder_enabled, due_review_enabled, overdue_alert_enabled,
        weak_cluster_enabled, goal_reminder_enabled, weekly_report_enabled,
        reminder_time, reminder_days_json, frequency, quiet_start, quiet_end, timezone
      ) VALUES (?, 1, 1, 1, 1, 1, 1, '20:00', ?, 'smart_adaptive', '22:30', '07:00', 'Asia/Ho_Chi_Minh')`,
      [userId, JSON.stringify(defaultDays)]
    );
    row = await queryOne('SELECT * FROM notification_preferences WHERE user_id = ?', [userId]);
  }

  return {
    dailyReminderEnabled: Boolean(row?.daily_reminder_enabled ?? 1),
    dueReviewEnabled: Boolean(row?.due_review_enabled ?? 1),
    overdueAlertEnabled: Boolean(row?.overdue_alert_enabled ?? 1),
    weakClusterEnabled: Boolean(row?.weak_cluster_enabled ?? 1),
    goalReminderEnabled: Boolean(row?.goal_reminder_enabled ?? 1),
    weeklyReportEnabled: Boolean(row?.weekly_report_enabled ?? 1),
    reminderTime: String(row?.reminder_time ?? '20:00'),
    reminderDays: safeJsonParse<string[]>(row?.reminder_days_json, ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
    frequency: String(row?.frequency ?? 'smart_adaptive') as 'daily' | 'weekdays' | 'smart_adaptive',
    quietStart: String(row?.quiet_start ?? '22:30'),
    quietEnd: String(row?.quiet_end ?? '07:00'),
    timezone: String(row?.timezone ?? 'Asia/Ho_Chi_Minh'),
    lastNotifiedAt: row?.last_notified_at ? new Date(row.last_notified_at).toISOString() : null,
  };
}

export async function updateNotificationPreferences(
  userId: number,
  patch: Partial<{
    dailyReminderEnabled: boolean;
    dueReviewEnabled: boolean;
    overdueAlertEnabled: boolean;
    weakClusterEnabled: boolean;
    goalReminderEnabled: boolean;
    weeklyReportEnabled: boolean;
    reminderTime: string;
    reminderDays: string[];
    frequency: 'daily' | 'weekdays' | 'smart_adaptive';
    quietStart: string;
    quietEnd: string;
    timezone: string;
  }>
) {
  await getNotificationPreferences(userId); // ensure row exists

  const sets: string[] = [];
  const vals: unknown[] = [];

  const boolCols: Array<[keyof typeof patch, string]> = [
    ['dailyReminderEnabled', 'daily_reminder_enabled'],
    ['dueReviewEnabled', 'due_review_enabled'],
    ['overdueAlertEnabled', 'overdue_alert_enabled'],
    ['weakClusterEnabled', 'weak_cluster_enabled'],
    ['goalReminderEnabled', 'goal_reminder_enabled'],
    ['weeklyReportEnabled', 'weekly_report_enabled'],
  ];
  for (const [key, col] of boolCols) {
    if (patch[key] !== undefined) {
      sets.push(`${col} = ?`);
      vals.push(patch[key] ? 1 : 0);
    }
  }
  if (patch.reminderTime !== undefined) {
    sets.push('reminder_time = ?');
    vals.push(patch.reminderTime);
  }
  if (patch.reminderDays !== undefined) {
    sets.push('reminder_days_json = ?');
    vals.push(JSON.stringify(patch.reminderDays));
  }
  if (patch.frequency !== undefined) {
    sets.push('frequency = ?');
    vals.push(patch.frequency);
  }
  if (patch.quietStart !== undefined) {
    sets.push('quiet_start = ?');
    vals.push(patch.quietStart);
  }
  if (patch.quietEnd !== undefined) {
    sets.push('quiet_end = ?');
    vals.push(patch.quietEnd);
  }
  if (patch.timezone !== undefined) {
    sets.push('timezone = ?');
    vals.push(patch.timezone);
  }

  if (sets.length > 0) {
    vals.push(userId);
    await executeSql(`UPDATE notification_preferences SET ${sets.join(', ')} WHERE user_id = ?`, vals);
  }

  return getNotificationPreferences(userId);
}
