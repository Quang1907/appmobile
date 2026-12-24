import { z } from 'zod';

export const ConjugationFormEnum = z.enum([
  'dictionary', 'masu', 'masu_stem', 'masu_negative', 'masu_past', 'masu_past_negative',
  'te', 'ta', 'nai', 'nai_stem', 'nakatta', 'naide', 'nakute', 'potential', 'volitional',
  'polite_volitional', 'imperative', 'prohibitive', 'conditional_ba', 'conditional_tara',
  'passive', 'causative', 'causative_passive', 'noun_no', 'noun_da', 'noun_dewa_nai',
  'noun_datta', 'adj_adverb', 'adj_na_modifier', 'plain_present', 'plain_past', 'plain_negative',
]);

export const ConjugateRequestSchema = z.object({
  vocabularyId: z.number().int().positive().optional(),
  kanji: z.string().nullable().optional(),
  hiragana: z.string().min(1).optional(),
  wordTypeCode: z.string().optional(),
  verbGroupCode: z.enum(['group1', 'group2', 'group3']).nullable().optional(),
});

export const CheckConjugationSchema = z.object({
  vocabularyId: z.number().int().positive(),
  targetForm: ConjugationFormEnum,
  userAnswer: z.string().min(1),
  responseTimeMs: z.number().int().min(0).optional().default(0),
});

export interface ConjugationDrillQuery {
  jlpt?: string;
  verbGroup?: string;
  wordType?: string;
  transitivity?: string;
  topic?: string;
  targetForm: string;
  limit: number;
}
