import { z } from 'zod';

export const RecordProgressSchema = z.object({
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
  itemId: z.number().int().positive().nullable().optional(),
  isCorrect: z.boolean(),
  quality: z
    .union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
    .optional(),
  durationSeconds: z.number().int().min(1).max(3600).optional().default(20),
  activityType: z.string().min(2).max(64).default('practice'),
  metadata: z.record(z.unknown()).optional(),
});

export type RecordProgressInput = z.infer<typeof RecordProgressSchema>;
