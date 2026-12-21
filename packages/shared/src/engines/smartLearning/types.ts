import type { JlptCode, SkillDomain } from '../../types/index.js';

export type LearningModuleType =
  | 'kanji'
  | 'vocabulary'
  | 'grammar'
  | 'sentence_pattern'
  | 'sentence_building'
  | 'verb_conjugation'
  | 'listening'
  | 'reading'
  | 'writing'
  | 'speaking'
  | 'conversation'
  | 'flashcards'
  | 'quiz'
  | 'ai_teacher'
  | 'jlpt_mock_test';

export type CompetencyDimension =
  | 'kanji_recognition'
  | 'kanji_writing'
  | 'vocab_recognition'
  | 'vocab_recall'
  | 'grammar_understanding'
  | 'grammar_application'
  | 'conjugation'
  | 'sentence_construction'
  | 'listening_comprehension'
  | 'reading_comprehension'
  | 'speaking_ability';

export type KnowledgeStateCode =
  | 'NEW'
  | 'LEARNING'
  | 'WEAK'
  | 'REVIEW_DUE'
  | 'STABLE'
  | 'MASTERED';

export type ReviewModeType =
  | 'recognition'
  | 'recall'
  | 'typing'
  | 'listening'
  | 'kanji_writing'
  | 'conjugation'
  | 'sentence_building'
  | 'conversation'
  | 'grammar_application';

export type ErrorCategoryCode =
  | 'particle'
  | 'vocabulary'
  | 'kanji'
  | 'grammar'
  | 'conjugation'
  | 'sentence'
  | 'listening'
  | 'reading'
  | 'writing'
  | 'speaking'
  | 'conversation';

export interface FsrsMemoryState {
  learningState: KnowledgeStateCode;
  difficulty: number; // 1.0 (easiest) to 10.0 (hardest)
  stability: number; // days until retrievability drops to 90%
  retrievability: number; // 0.0 to 1.0
  reviewCount: number;
  correctCount: number;
  wrongCount: number;
  lapseCount: number;
  streak: number;
  hintUsedCount: number;
  avgResponseMs: number;
  contextsMastered: number;
  lastReviewedAt: string | null;
  nextReviewAt: string;
}

export interface FsrsReviewInput {
  isCorrect: boolean;
  quality?: 0 | 1 | 2 | 3 | 4 | 5;
  hintsUsed?: number;
  responseTimeMs?: number;
  eventKind?: 'view' | 'practice' | 'review' | 'test';
  isNewContext?: boolean;
  now?: Date;
}

export interface FsrsReviewResult extends FsrsMemoryState {
  previousState: KnowledgeStateCode;
  intervalDays: number;
  priorityScore: number;
  xpEarned: number;
  countedAsIndependentRecall: boolean;
  wasForgottenFromMastered: boolean;
  stateChangeNoteVi: string;
}

export interface ErrorAnalysisInput {
  module: LearningModuleType | SkillDomain;
  skillDomain: SkillDomain;
  knowledgeId?: number | null;
  jlptCode?: JlptCode | null;
  userAnswer?: string | null;
  expectedAnswer?: string | null;
  promptJa?: string | null;
  contextSentence?: string | null;
  errorHintVi?: string | null;
  mistakeType?: string | null;
  competency?: CompetencyDimension | null;
}

export interface ErrorAnalysisOutcome {
  categoryCode: ErrorCategoryCode;
  rootCauseCode: string;
  clusterTitleVi: string;
  errorSubtype: string;
  positionInfo: string | null;
  rootCauseVi: string;
  explanationVi: string;
  severity: 'low' | 'medium' | 'high';
  confidence: number; // 0.0 - 1.0
  isUndetermined: boolean;
  relatedPatterns: string[];
  recommendedLessonVi: string;
  dedupKey: string;
}

export interface AdvisorStatsInput {
  vocabLearned: number;
  kanjiLearned: number;
  grammarLearned: number;
  masteredCount: number;
  dueCount: number;
  overdueCount: number;
  weakCount: number;
  unresolvedErrors: number;
  estimatedRetentionPct: number;
  streakDays: number;
  weeklyAttempts: number;
  weeklyAccuracyPct: number;
  prevWeekAccuracyPct: number | null;
  topClusters: Array<{
    rootCauseCode: string;
    titleVi: string;
    categoryCode: string;
    occurrenceCount: number;
    improvementRate: number;
    recommendedLessonVi: string;
  }>;
}

export interface LearningAdvisorReport {
  headlineVi: string;
  summaryVi: string;
  recommendedActionVi: string;
  estimatedMinutesToday: number;
  focusAreas: Array<{
    titleVi: string;
    reasonVi: string;
    priority: 'high' | 'medium' | 'low';
    actionType: 'review_due' | 'fix_cluster' | 'practice_weak' | 'new_lesson';
    targetCode?: string;
  }>;
}

export function mapSkillToDefaultCompetency(
  skillDomain: SkillDomain,
  activityType?: string
): CompetencyDimension {
  const act = (activityType ?? '').toLowerCase();
  switch (skillDomain) {
    case 'kanji':
      return act.includes('writ') || act.includes('stroke') ? 'kanji_writing' : 'kanji_recognition';
    case 'vocabulary':
      return act.includes('recall') || act.includes('typing') || act.includes('flashcard')
        ? 'vocab_recall'
        : 'vocab_recognition';
    case 'grammar':
      return act.includes('combine') || act.includes('exercise') || act.includes('sentence')
        ? 'grammar_application'
        : 'grammar_understanding';
    case 'conjugation':
      return 'conjugation';
    case 'sentence':
    case 'writing':
      return 'sentence_construction';
    case 'listening':
      return 'listening_comprehension';
    case 'reading':
      return 'reading_comprehension';
    case 'speaking':
      return 'speaking_ability';
    default:
      return 'vocab_recognition';
  }
}
