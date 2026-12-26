import { z } from 'zod';

export interface GrammarListQuery {
  jlpt?: string;
  lessonId?: string;
  search?: string;
}

export interface CompatibleVocabQuery {
  jlpt?: string;
  lessonId?: number;
  lessonFrom?: number;
  lessonTo?: number;
  search?: string;
  sort?: 'default' | 'kanji' | 'lesson' | 'jlpt';
  page: number;
  limit: number;
}

export interface VocabPoolFilters {
  jlpt?: string;
  lessonId?: number;
  lessonFrom?: number;
  lessonTo?: number;
  vocabularyId?: number;
  wordTypeCodes?: string[];
  compatibilityRules?: Array<{ wordTypeCode: string; requiredTag?: string | null }>;
  excludeAffixes?: boolean;
  limit?: number;
}

export const CheckGrammarExerciseSchema = z
  .object({
    vocabularyId: z.number().int().positive(),
    userConjugatedInput: z.string().optional().default(''),
    userFullSentence: z.string().optional(),
    responseTimeMs: z.number().int().min(0).optional().default(0),
  })
  .refine(
    (data) =>
      data.userConjugatedInput.trim().length > 0 ||
      (data.userFullSentence?.trim().length ?? 0) > 0,
    { message: 'Vui lòng nhập cụm ngữ pháp hoặc tự đặt câu hoàn chỉnh.' }
  );

export type CheckGrammarExerciseInput = z.infer<typeof CheckGrammarExerciseSchema>;

export const GenerateGrammarSentenceSchema = z.object({
  vocabularyId: z.number().int().positive(),
  userConjugatedAnswer: z.string().trim().max(120).optional(),
  learningLevel: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional(),
  previousSentences: z.array(z.string().max(300)).max(15).optional().default([]),
});

export type GenerateGrammarSentenceInput = z.infer<typeof GenerateGrammarSentenceSchema>;

export type ExampleSourceType = 'OFFICIAL' | 'CORPUS' | 'AI_GENERATED' | 'USER_GENERATED';

export interface AiGeneratedGrammarSentenceResult {
  status: 'APPROVED' | 'NEEDS_REVIEW' | 'REJECTED';
  source: 'AI_GENERATED';
  japanese: string;
  hiragana: string;
  romaji: string;
  vietnamese: string;
  grammarUsed: string;
  vocabularyUsed: string;
  conjugatedForm: string;
  grammarExplanation: string;
  vocabularyExplanation: string;
  sentenceExplanation: string;
  usageContext: string;
  naturalness: string;
  additionalExamples: Array<{ japanese: string; hiragana: string; vietnamese: string }>;
  validatorPassed: boolean;
  validatorErrors: string[];
  modelUsed: string;
}
