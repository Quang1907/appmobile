import { z } from 'zod';
import {
  optDefaultStr,
  optNullableNum,
  optNullablePosInt,
  optNullableStr,
} from './admin.validation.js';

export const KanjiReadingInputSchema = z.object({
  readingType: z.enum(['on', 'kun', 'nanori']),
  readingKana: z.string().trim().min(1).max(64),
  readingRomaji: optNullableStr(80).optional(),
  isCommon: z.boolean().default(true),
});

export const KanjiRadicalInputSchema = z.object({
  radicalId: z.coerce.number().int().positive(),
  isPrimary: z.boolean().default(false),
  position: optNullableStr(40).optional(),
});

export const KanjiStrokeInputSchema = z.object({
  strokeNumber: z.coerce.number().int().min(1).max(40),
  svgPath: z.string().trim().min(3),
  strokeType: optNullableStr(32).optional(),
  startX: optNullableNum.optional(),
  startY: optNullableNum.optional(),
  labelX: optNullableNum.optional(),
  labelY: optNullableNum.optional(),
});

export const KanjiCompoundVocabInputSchema = z.object({
  vocabularyId: z.coerce.number().int().positive(),
  isPrimaryExample: z.boolean().default(false),
});

export const KanjiUpsertSchema = z.object({
  characterJa: z.string().trim().min(1).max(8),
  unicodeHex: optNullableStr(16).optional(),
  hanViet: z.string().trim().min(1).max(120),
  meaningVi: z.string().trim().min(1).max(255),
  meaningEn: optDefaultStr(255, ''),
  strokeCount: z.coerce.number().int().min(1).max(40),
  jlptLevelId: z.coerce.number().int().positive(),
  grade: z
    .preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().int().min(1).max(10).nullable()
    )
    .optional(),
  frequencyRank: optNullablePosInt.optional(),
  primaryRadicalId: optNullablePosInt.optional(),
  audioAssetId: optNullablePosInt.optional(),
  mnemonicVi: optNullableStr(2000).optional(),
  isOfficial: z.boolean().default(true),
  readings: z.array(KanjiReadingInputSchema).optional(),
  radicals: z.array(KanjiRadicalInputSchema).optional(),
  strokes: z.array(KanjiStrokeInputSchema).optional(),
  compoundVocabulary: z.array(KanjiCompoundVocabInputSchema).optional(),
});

export type KanjiUpsertInput = z.infer<typeof KanjiUpsertSchema>;

export const RadicalUpsertSchema = z.object({
  radicalNumber: z.coerce.number().int().min(1).max(999),
  characterJa: z.string().trim().min(1).max(8),
  variantForms: optNullableStr(64).optional(),
  nameVi: z.string().trim().min(1).max(120),
  nameJa: z.string().trim().min(1).max(120),
  meaningVi: z.string().trim().min(1).max(200),
  meaningEn: optDefaultStr(200, ''),
  strokeCount: z.coerce.number().int().min(1).max(30),
  positionHint: optNullableStr(64).optional(),
  mnemonicVi: optNullableStr(2000).optional(),
});

export type RadicalUpsertInput = z.infer<typeof RadicalUpsertSchema>;

export interface ListAdminKanjiQuery {
  page?: string;
  limit?: string;
  jlpt?: string;
  radicalId?: string;
  search?: string;
}
