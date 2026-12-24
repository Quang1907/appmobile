import { z } from 'zod';

export interface ListeningDrillsQuery {
  jlpt: string | null;
  lessonId: number | null;
  preferLong: boolean;
  limit: number;
}

export const PronunciationCheckSchema = z.object({
  targetJa: z.string().min(1),
  targetKana: z.string().min(1),
  spokenText: z.string().min(1),
  sentenceId: z.number().int().positive().optional(),
});

export type PronunciationCheckInput = z.infer<typeof PronunciationCheckSchema>;
