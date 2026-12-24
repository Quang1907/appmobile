import { z } from 'zod';
import { optDefaultStr, optNullablePosInt, optNullableStr } from './admin.validation.js';

export const GrammarPatternInputSchema = z.object({
  patternOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(30).optional()
  ),
  formulaJa: z.string().trim().min(1).max(200),
  formulaVi: z.string().trim().min(1).max(255),
  connectorJa: optDefaultStr(80, ''),
  connectorKana: optDefaultStr(80, ''),
  notesVi: optNullableStr(500).optional(),
});

export const GrammarCompatibilityRuleInputSchema = z.object({
  patternOrder: optNullablePosInt.optional(),
  wordTypeId: z.coerce.number().int().positive(),
  verbGroupId: optNullablePosInt.optional(),
  requiredConjugation: z.string().trim().min(1).max(40),
  prefixJa: optDefaultStr(40, ''),
  suffixJa: optDefaultStr(80, ''),
  suffixKana: optDefaultStr(80, ''),
  requiredTag: optNullableStr(64).optional(),
  excludedTag: optNullableStr(64).optional(),
  transitivityFilter: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 'any' : v),
    z.enum(['any', 'transitive', 'intransitive'])
  ),
  followingClauseType: optDefaultStr(64, 'action_clause'),
  followingClauseHintVi: z.string().trim().min(1).max(300),
  transformationRuleVi: z.string().trim().min(1).max(400),
  exceptionNotesVi: optNullableStr(400).optional(),
  exampleBaseJa: optNullableStr(80).optional(),
  exampleTransformedJa: optNullableStr(120).optional(),
});

export const GrammarExampleInputSchema = z.object({
  patternOrder: optNullablePosInt.optional(),
  sentenceId: z.coerce.number().int().positive(),
  targetVocabularyId: optNullablePosInt.optional(),
  conjugatedSegmentJa: z.string().trim().min(1).max(120),
  explanationVi: z.string().trim().min(1).max(2000),
  sortOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(50).optional()
  ),
});

export const GrammarUpsertSchema = z.object({
  slug: z.string().trim().min(1).max(96),
  titleJa: z.string().trim().min(1).max(200),
  titleRomaji: z.string().trim().min(1).max(200),
  meaningVi: z.string().trim().min(1).max(300),
  meaningEn: optDefaultStr(300, ''),
  jlptLevelId: z.coerce.number().int().positive(),
  lessonId: optNullablePosInt.optional(),
  audioAssetId: optNullablePosInt.optional(),
  summaryVi: z.string().trim().min(1),
  detailedExplanationVi: z.string().trim().min(1),
  nuanceVi: optNullableStr(4000).optional(),
  followingClauseRuleVi: z.string().trim().min(1),
  exceptionsVi: optNullableStr(4000).optional(),
  sortOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 1 : Number(v)),
    z.number().int().min(1).default(1)
  ),
  isOfficial: z.boolean().default(true),
  patterns: z.array(GrammarPatternInputSchema).optional(),
  compatibilityRules: z.array(GrammarCompatibilityRuleInputSchema).optional(),
  examples: z.array(GrammarExampleInputSchema).optional(),
});

export type GrammarUpsertInput = z.infer<typeof GrammarUpsertSchema>;

export const SentenceTokenInputSchema = z.object({
  tokenOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(100).optional()
  ),
  surfaceJa: z.string().trim().min(1).max(80),
  readingKana: z.string().trim().min(1).max(80),
  vocabularyId: optNullablePosInt.optional(),
  wordTypeCode: optDefaultStr(48, 'noun_common'),
  grammaticalRoleVi: z.string().trim().min(1).max(150),
  isGrammarTarget: z.boolean().default(false),
});

export const SentenceUpsertSchema = z.object({
  textJa: z.string().trim().min(1).max(500),
  readingKana: z.string().trim().min(1).max(600),
  romaji: optNullableStr(600).optional(),
  meaningVi: z.string().trim().min(1).max(500),
  meaningEn: optNullableStr(500).optional(),
  jlptLevelId: z.coerce.number().int().positive(),
  lessonId: optNullablePosInt.optional(),
  grammarId: optNullablePosInt.optional(),
  audioAssetId: optNullablePosInt.optional(),
  isOfficial: z.boolean().default(true),
  tokens: z.array(SentenceTokenInputSchema).optional(),
});

export type SentenceUpsertInput = z.infer<typeof SentenceUpsertSchema>;

export interface ListAdminGrammarQuery {
  page?: string;
  limit?: string;
  jlpt?: string;
  lessonId?: string;
  search?: string;
}

export interface ListAdminSentencesQuery {
  page?: string;
  limit?: string;
  jlpt?: string;
  grammarId?: string;
  lessonId?: string;
  search?: string;
}
