import { z } from 'zod';

export interface KanjiListQuery {
  jlpt?: string;
  lessonId?: string;
  radicalId?: string;
  strokes?: string;
  search?: string;
  page?: string;
  limit?: string;
}

export const CheckKanjiWritingSchema = z.object({
  canvasSize: z.number().positive().default(280),
  strokes: z.array(z.array(z.object({ x: z.number(), y: z.number() })).min(1)),
});

export type CheckKanjiWritingInput = z.infer<typeof CheckKanjiWritingSchema>;
