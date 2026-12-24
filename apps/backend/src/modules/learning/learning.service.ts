import {
  computeRetrievability,
  resolveEffectiveKnowledgeState,
  type FsrsMemoryState,
  type KnowledgeStateCode,
} from '@sakura/shared';
import * as learningRepo from './learning.repository.js';
import type { RecordLearningEventInput } from './learning.types.js';
import { getSmartDashboard, recordSmartLearningEvent } from './smartLearning.service.js';

export async function getDashboard(userId: number) {
  return getSmartDashboard(userId);
}

export async function getProgressSummary(userId: number) {
  const [byCompetency, byModule, recentEvents] = await learningRepo.findProgressSummary(userId);

  return {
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
  };
}

export async function listKnowledgeStates(
  userId: number,
  filters: { stateFilter: string | null; domainFilter: string | null; competencyFilter: string | null }
) {
  const conds = ['user_id = ?'];
  const params: unknown[] = [userId];
  if (filters.domainFilter) {
    conds.push('skill_domain = ?');
    params.push(filters.domainFilter);
  }
  if (filters.competencyFilter) {
    conds.push('competency = ?');
    params.push(filters.competencyFilter);
  }

  const rows = await learningRepo.findKnowledgeStates(conds, params);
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
    .filter((item) => !filters.stateFilter || item.learningState === filters.stateFilter);

  return { total: items.length, items };
}

export async function listUserErrors(
  userId: number,
  filters: { category: string | null; clusterId: number | null; onlyUnresolved: boolean }
) {
  const conds = ['ue.user_id = ?'];
  const params: unknown[] = [userId];
  if (filters.category) {
    conds.push('ue.category_code = ?');
    params.push(filters.category);
  }
  if (filters.clusterId) {
    conds.push('ue.cluster_id = ?');
    params.push(filters.clusterId);
  }
  if (filters.onlyUnresolved) {
    conds.push('ue.is_resolved = 0');
  }

  const rows = await learningRepo.findUserErrors(conds, params);
  return {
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
  };
}

export async function listErrorClusters(userId: number, category: string | null) {
  const conds = ['ec.user_id = ?'];
  const params: unknown[] = [userId];
  if (category) {
    conds.push('ec.category_code = ?');
    params.push(category);
  }

  const rows = await learningRepo.findUserErrorClusters(conds, params);
  return {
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
  };
}

export async function recordEvent(userId: number, body: RecordLearningEventInput) {
  const result = await recordSmartLearningEvent({
    userId,
    ...body,
  });
  return { recorded: true, ...result };
}
