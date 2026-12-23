import { computeRetrievability, resolveEffectiveKnowledgeState, type FsrsMemoryState, type KnowledgeStateCode } from '@sakura/shared';
import { Router } from 'express';
import { z } from 'zod';
import { queryRows } from '../../db/pool.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import {
  getSmartDashboard,
  recordSmartLearningEvent,
} from './smartLearning.service.js';

export const learningRouter = Router();

learningRouter.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const dashboard = await getSmartDashboard(req.user!.id);
    res.json(dashboard);
  } catch (err) {
    next(err);
  }
});

learningRouter.get('/progress', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const [byCompetency, byModule, recentEvents] = await Promise.all([
      queryRows(
        `SELECT competency,
                COUNT(*) AS total_items,
                SUM(CASE WHEN learning_state = 'MASTERED' THEN 1 ELSE 0 END) AS mastered_items,
                SUM(CASE WHEN learning_state = 'STABLE' THEN 1 ELSE 0 END) AS stable_items,
                SUM(CASE WHEN learning_state = 'WEAK' THEN 1 ELSE 0 END) AS weak_items,
                SUM(correct_count) AS correct_cnt,
                SUM(wrong_count) AS wrong_cnt,
                ROUND(AVG(stability), 2) AS avg_stability
         FROM user_knowledge_states
         WHERE user_id = ?
         GROUP BY competency
         ORDER BY competency ASC`,
        [userId]
      ),
      queryRows(
        `SELECT module_type,
                COUNT(*) AS total_events,
                SUM(CASE WHEN event_kind != 'view' AND is_correct = 1 THEN 1 ELSE 0 END) AS correct_events,
                SUM(CASE WHEN event_kind != 'view' AND is_correct = 0 THEN 1 ELSE 0 END) AS wrong_events,
                ROUND(SUM(duration_ms) / 60000, 1) AS total_minutes
         FROM learning_events
         WHERE user_id = ?
         GROUP BY module_type
         ORDER BY total_events DESC`,
        [userId]
      ),
      queryRows(
        `SELECT id, module_type, skill_domain, competency, knowledge_id, jlpt_code, activity_type,
                event_kind, is_correct, hints_used, duration_ms, completed_at
         FROM learning_events
         WHERE user_id = ?
         ORDER BY completed_at DESC
         LIMIT 25`,
        [userId]
      ),
    ]);

    res.json({
      byCompetency: byCompetency.map((r) => {
        const c = Number(r.correct_cnt ?? 0);
        const w = Number(r.wrong_cnt ?? 0);
        return {
          competency: String(r.competency),
          totalItems: Number(r.total_items),
          masteredItems: Number(r.mastered_items),
          stableItems: Number(r.stable_items),
          weakItems: Number(r.weak_items),
          accuracy: c + w > 0 ? Math.round((c / (c + w)) * 100) : 0,
          avgStabilityDays: Number(r.avg_stability ?? 0),
        };
      }),
      byModule: byModule.map((r) => ({
        moduleType: String(r.module_type),
        totalEvents: Number(r.total_events),
        correctEvents: Number(r.correct_events ?? 0),
        wrongEvents: Number(r.wrong_events ?? 0),
        totalMinutes: Number(r.total_minutes ?? 0),
      })),
      recentEvents,
    });
  } catch (err) {
    next(err);
  }
});

learningRouter.get('/knowledge-states', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const stateFilter = typeof req.query.state === 'string' && req.query.state !== 'ALL' ? req.query.state : null;
    const domainFilter = typeof req.query.domain === 'string' && req.query.domain !== 'ALL' ? req.query.domain : null;
    const competencyFilter = typeof req.query.competency === 'string' && req.query.competency !== 'ALL' ? req.query.competency : null;

    const conds = ['user_id = ?'];
    const params: unknown[] = [userId];
    if (domainFilter) {
      conds.push('skill_domain = ?');
      params.push(domainFilter);
    }
    if (competencyFilter) {
      conds.push('competency = ?');
      params.push(competencyFilter);
    }

    const rows = await queryRows(
      `SELECT * FROM user_knowledge_states
       WHERE ${conds.join(' AND ')}
       ORDER BY priority_score DESC, next_review_at ASC
       LIMIT 100`,
      params
    );

    const now = new Date();
    const items = rows
      .map((r) => {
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
        const effectiveState = resolveEffectiveKnowledgeState(st, now);
        return {
          id: Number(r.id),
          skillDomain: String(r.skill_domain),
          knowledgeId: Number(r.knowledge_id),
          competency: String(r.competency),
          jlptCode: r.jlpt_code ? String(r.jlpt_code) : null,
          learningState: effectiveState,
          storedState: st.learningState,
          difficulty: st.difficulty,
          stability: st.stability,
          retrievability: computeRetrievability(st.stability, st.lastReviewedAt, now),
          reviewCount: st.reviewCount,
          correctCount: st.correctCount,
          wrongCount: st.wrongCount,
          lapseCount: st.lapseCount,
          streak: st.streak,
          hintUsedCount: st.hintUsedCount,
          avgResponseMs: st.avgResponseMs,
          contextsMastered: st.contextsMastered,
          priorityScore: Number(r.priority_score),
          lastReviewedAt: st.lastReviewedAt,
          nextReviewAt: st.nextReviewAt,
        };
      })
      .filter((item) => !stateFilter || item.learningState === stateFilter);

    res.json({ total: items.length, items });
  } catch (err) {
    next(err);
  }
});

learningRouter.get('/errors', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const category = typeof req.query.category === 'string' && req.query.category !== 'ALL' ? req.query.category : null;
    const clusterId = typeof req.query.clusterId === 'string' && /^\d+$/.test(req.query.clusterId) ? Number(req.query.clusterId) : null;
    const onlyUnresolved = req.query.unresolved === 'true';

    const conds = ['ue.user_id = ?'];
    const params: unknown[] = [userId];
    if (category) {
      conds.push('ue.category_code = ?');
      params.push(category);
    }
    if (clusterId) {
      conds.push('ue.cluster_id = ?');
      params.push(clusterId);
    }
    if (onlyUnresolved) {
      conds.push('ue.is_resolved = 0');
    }

    const rows = await queryRows(
      `SELECT ue.*, ec.title_vi AS cluster_title_vi, cat.name_vi AS category_name_vi, cat.color_hex
       FROM user_errors ue
       JOIN error_clusters ec ON ec.id = ue.cluster_id
       JOIN error_categories cat ON cat.code = ue.category_code
       WHERE ${conds.join(' AND ')}
       ORDER BY ue.is_resolved ASC, ue.last_seen_at DESC
       LIMIT 80`,
      params
    );

    res.json({
      total: rows.length,
      items: rows.map((r) => ({
        id: Number(r.id),
        clusterId: Number(r.cluster_id),
        clusterTitleVi: String(r.cluster_title_vi),
        categoryCode: String(r.category_code),
        categoryNameVi: String(r.category_name_vi),
        colorHex: String(r.color_hex),
        rootCauseCode: String(r.root_cause_code),
        errorSubtype: String(r.error_subtype),
        skillDomain: String(r.skill_domain),
        knowledgeId: r.knowledge_id ? Number(r.knowledge_id) : null,
        jlptCode: r.jlpt_code ? String(r.jlpt_code) : null,
        promptJa: r.prompt_ja ? String(r.prompt_ja) : null,
        userAnswer: r.user_answer ? String(r.user_answer) : null,
        expectedAnswer: r.expected_answer ? String(r.expected_answer) : null,
        positionInfo: r.position_info ? String(r.position_info) : null,
        explanationVi: String(r.explanation_vi),
        severity: String(r.severity),
        confidence: Number(r.confidence),
        isUndetermined: Boolean(r.is_undetermined),
        repeatCount: Number(r.repeat_count),
        isResolved: Boolean(r.is_resolved),
        lastSeenAt: r.last_seen_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

learningRouter.get('/error-clusters', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const category = typeof req.query.category === 'string' && req.query.category !== 'ALL' ? req.query.category : null;

    const conds = ['ec.user_id = ?'];
    const params: unknown[] = [userId];
    if (category) {
      conds.push('ec.category_code = ?');
      params.push(category);
    }

    const rows = await queryRows(
      `SELECT ec.*, cat.name_vi AS category_name_vi, cat.icon_name, cat.color_hex
       FROM error_clusters ec
       JOIN error_categories cat ON cat.code = ec.category_code
       WHERE ${conds.join(' AND ')}
       ORDER BY (ec.status = 'active') DESC, ec.priority_score DESC, ec.last_occurred_at DESC`,
      params
    );

    res.json({
      total: rows.length,
      clusters: rows.map((c) => ({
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
        relatedKnowledge:
          typeof c.related_knowledge_json === 'string'
            ? JSON.parse(c.related_knowledge_json)
            : c.related_knowledge_json ?? [],
        sampleSentences:
          typeof c.sample_sentences_json === 'string'
            ? JSON.parse(c.sample_sentences_json)
            : c.sample_sentences_json ?? [],
        lastOccurredAt: c.last_occurred_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

const RecordEventSchema = z.object({
  clientEventId: z.string().min(4).max(128).optional(),
  moduleType: z.enum([
    'kanji',
    'vocabulary',
    'grammar',
    'sentence_pattern',
    'sentence_building',
    'verb_conjugation',
    'listening',
    'reading',
    'writing',
    'speaking',
    'conversation',
    'flashcards',
    'quiz',
    'ai_teacher',
    'jlpt_mock_test',
  ]),
  skillDomain: z.enum([
    'kanji',
    'vocabulary',
    'grammar',
    'conjugation',
    'sentence',
    'listening',
    'speaking',
    'reading',
    'writing',
  ]),
  competency: z
    .enum([
      'kanji_recognition',
      'kanji_writing',
      'vocab_recognition',
      'vocab_recall',
      'grammar_understanding',
      'grammar_application',
      'conjugation',
      'sentence_construction',
      'listening_comprehension',
      'reading_comprehension',
      'speaking_ability',
    ])
    .optional(),
  knowledgeId: z.number().int().positive().nullable().optional(),
  lessonId: z.number().int().positive().nullable().optional(),
  topicId: z.number().int().positive().nullable().optional(),
  jlptCode: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).nullable().optional(),
  activityType: z.string().min(2).max(64).default('practice'),
  eventKind: z.enum(['view', 'practice', 'review', 'test']).default('practice'),
  startedAt: z.string().datetime().optional(),
  completedAt: z.string().datetime().optional(),
  durationMs: z.number().int().min(0).max(3600000).optional(),
  userAnswer: z.string().max(1000).nullable().optional(),
  expectedAnswer: z.string().max(1000).nullable().optional(),
  promptJa: z.string().max(400).nullable().optional(),
  isCorrect: z.boolean(),
  quality: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
  attemptsCount: z.number().int().min(1).max(50).optional(),
  difficultyLevel: z.number().int().min(1).max(5).optional(),
  confidenceLevel: z.number().int().min(0).max(5).nullable().optional(),
  hintsUsed: z.number().int().min(0).max(20).optional(),
  aiFeedbackVi: z.string().max(1000).nullable().optional(),
  contentSource: z.string().max(64).optional(),
  isNewContext: z.boolean().optional(),
  mistakeType: z.string().max(80).nullable().optional(),
  metadata: z.record(z.unknown()).optional(),
});

learningRouter.post('/events', requireAuth, async (req, res, next) => {
  try {
    const body = RecordEventSchema.parse(req.body);
    const result = await recordSmartLearningEvent({
      userId: req.user!.id,
      ...body,
    });
    res.status(201).json({ recorded: true, ...result });
  } catch (err) {
    next(err);
  }
});
