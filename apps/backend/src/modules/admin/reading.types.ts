import { z } from 'zod';
import { optNullablePosInt } from './admin.validation.js';

const optStringArray = z.preprocess((v) => {
  if (v === '' || v === null || v === undefined) return null;
  if (typeof v === 'string') {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
}, z.array(z.string().trim().min(1)).min(2).nullable().optional());

export const ReadingQuestionInputSchema = z.object({
  questionOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(50).optional()
  ),
  questionJa: z.string().trim().max(500).nullable().optional(),
  questionKana: z.string().trim().max(600).nullable().optional(),
  questionVi: z.string().trim().min(1).max(500),
  optionsJaJson: optStringArray,
  optionsKanaJson: optStringArray,
  optionsJson: z.preprocess(
    (v) => {
      if (typeof v === 'string') {
        try {
          return JSON.parse(v);
        } catch {
          return v;
        }
      }
      return v;
    },
    z.array(z.string().trim().min(1)).min(2, 'Mỗi câu hỏi cần ít nhất 2 lựa chọn')
  ),
  correctIndex: z.coerce.number().int().min(0).max(10).default(0),
  explanationVi: z.string().trim().min(1),
});

export const ReadingUpsertSchema = z.object({
  slug: z.string().trim().min(1).max(96),
  jlptLevelId: z.coerce.number().int().positive(),
  lessonId: optNullablePosInt.optional(),
  titleJa: z.string().trim().min(1).max(200),
  titleVi: z.string().trim().min(1).max(200),
  textJa: z.string().trim().min(1),
  readingKana: z.string().trim().min(1),
  translationVi: z.string().trim().min(1),
  audioAssetId: optNullablePosInt.optional(),
  sortOrder: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 1 : Number(v)),
    z.number().int().min(1).default(1)
  ),
  isOfficial: z.boolean().default(true),
  questions: z.array(ReadingQuestionInputSchema).optional(),
});

export type ReadingUpsertInput = z.infer<typeof ReadingUpsertSchema>;

export interface ListAdminReadingQuery {
  page?: string;
  limit?: string;
  jlpt?: string;
  lessonId?: string;
  search?: string;
}
