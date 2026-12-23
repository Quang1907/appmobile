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
    (data) => data.userConjugatedInput.trim().length > 0 || (data.userFullSentence?.trim().length ?? 0) > 0,
    { message: 'Vui lòng nhập cụm ngữ pháp hoặc tự đặt câu hoàn chỉnh.' }
  );

export type CheckGrammarExerciseInput = z.infer<typeof CheckGrammarExerciseSchema>;
