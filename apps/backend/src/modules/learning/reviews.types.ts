import { z } from 'zod';

export const GenerateReviewExercisesSchema = z.object({
  rootCauseCode: z.string().max(64).optional(),
  categoryCode: z.string().max(32).optional(),
  limit: z.number().int().min(3).max(12).optional().default(6),
});

export type GenerateReviewExercisesInput = z.infer<typeof GenerateReviewExercisesSchema>;

export const SubmitReviewSchema = z.object({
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
  itemId: z.number().int().positive(),
  quality: z.union([
    z.literal(0),
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  durationSeconds: z.number().int().min(1).max(600).optional().default(12),
  responseTimeMs: z.number().int().min(0).max(600000).optional(),
  hintsUsed: z.number().int().min(0).max(20).optional().default(0),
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
  reviewMode: z
    .enum([
      'recognition',
      'recall',
      'typing',
      'listening',
      'kanji_writing',
      'conjugation',
      'sentence_building',
      'conversation',
      'grammar_application',
    ])
    .optional()
    .default('recall'),
  userAnswer: z.string().max(500).nullable().optional(),
  expectedAnswer: z.string().max(500).nullable().optional(),
  promptJa: z.string().max(400).nullable().optional(),
  isNewContext: z.boolean().optional(),
});

export type SubmitReviewInput = z.infer<typeof SubmitReviewSchema>;

export interface FlashcardsQuery {
  jlpt?: string;
  type?: string;
  limit?: string;
  topic?: string;
  wordType?: string;
  parentCategory?: string;
  verbGroup?: string;
  transitivity?: string;
  lessonId?: string;
}

export type MinigameMode = 'vocab_match' | 'conjugation' | 'kanji_match' | 'grammar_match';
export type MinigameSection = 'learn' | 'review' | 'drill';

export interface MinigameQuery {
  mode?: string;
  section?: string;
  jlpt?: string;
  lessonId?: string;
  limit?: string;
}
