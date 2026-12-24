import { z } from 'zod';

export const AdminValidationScanSchema = z.object({
  scopeType: z.enum(['all', 'lesson', 'grammar', 'pending', 'stale']).default('stale'),
  scopeId: z.number().int().positive().optional(),
  batchSize: z.number().int().min(1).max(200).optional().default(50),
  force: z.boolean().optional().default(false),
});

export type AdminValidationScanInput = z.infer<typeof AdminValidationScanSchema>;

export const AdminRejectSentenceSchema = z.object({
  reason: z.string().min(3).max(500),
  correctionSuggestion: z.string().max(500).optional().nullable(),
});

export type AdminRejectSentenceInput = z.infer<typeof AdminRejectSentenceSchema>;

export interface ListValidationQuery {
  status?: string;
  lessonId?: string;
  grammarId?: string;
  errorType?: string;
  fromDate?: string;
  toDate?: string;
  page?: string;
  limit?: string;
}
