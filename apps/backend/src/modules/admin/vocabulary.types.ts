import { z } from 'zod';
import { optDefaultStr, optNullablePosInt, optNullableStr } from './admin.validation.js';

export const VocabSenseInputSchema = z.object({
  senseOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(30).optional()
  ),
  meaningVi: z.string().trim().min(1).max(300),
  meaningEn: optDefaultStr(300, ''),
  wordTypeId: optNullablePosInt.optional(),
  jlptLevelId: optNullablePosInt.optional(),
  nuanceVi: optNullableStr(500).optional(),
  exampleJa: optNullableStr(500).optional(),
  exampleVi: optNullableStr(500).optional(),
});

export const VocabConjugationInputSchema = z.object({
  formCode: z.string().trim().min(1).max(40),
  formNameVi: z.string().trim().min(1).max(100),
  formNameJa: z.string().trim().min(1).max(100),
  conjugatedKanji: z.string().trim().min(1).max(120),
  conjugatedKana: z.string().trim().min(1).max(120),
  conjugatedRomaji: optNullableStr(160).optional(),
  ruleExplanationVi: optDefaultStr(400, ''),
  isIrregular: z.boolean().optional().default(false),
});

export const VocabKanjiLinkInputSchema = z.object({
  kanjiId: z.coerce.number().int().positive(),
  isPrimaryExample: z.boolean().optional().default(false),
});

export const VocabUpsertSchema = z.object({
  kanji: optNullableStr(120).optional(),
  hiragana: z.string().trim().min(1).max(120),
  katakana: optNullableStr(120).optional(),
  romaji: optNullableStr(160).optional(),
  hanViet: optNullableStr(160).optional(),
  primaryMeaningVi: z.string().trim().min(1).max(255),
  primaryMeaningEn: optDefaultStr(255, ''),
  wordTypeId: z.coerce.number().int().positive(),
  verbGroupId: optNullablePosInt.optional(),
  transitivity: z.enum(['none', 'intransitive', 'transitive', 'both']).default('none'),
  jlptLevelId: z.coerce.number().int().positive(),
  lessonId: optNullablePosInt.optional(),
  topicId: optNullablePosInt.optional(),
  pitchAccent: optNullableStr(32).optional(),
  frequencyRank: optNullablePosInt.optional(),
  audioAssetId: optNullablePosInt.optional(),
  imageAssetId: optNullablePosInt.optional(),
  usageNoteVi: optNullableStr(2000).optional(),
  isOfficial: z.boolean().default(true),
  tags: z.array(z.string().trim().min(1).max(64)).optional(),
  senses: z.array(VocabSenseInputSchema).optional(),
  kanjiLinks: z.array(VocabKanjiLinkInputSchema).optional(),
  conjugations: z.array(VocabConjugationInputSchema).optional(),
  autoGenerateConjugations: z.boolean().default(true),
});

export type VocabUpsertInput = z.infer<typeof VocabUpsertSchema>;

export interface ListAdminVocabQuery {
  page?: string;
  limit?: string;
  jlpt?: string;
  wordTypeId?: string;
  verbGroupId?: string;
  lessonId?: string;
  topicId?: string;
  search?: string;
}
