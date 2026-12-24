import { z } from 'zod';

export const UpdateUserPlanSchema = z.object({
  plan: z.enum(['FREE', 'PRO']),
});

export type UpdateUserPlanInput = z.infer<typeof UpdateUserPlanSchema>;

export const PromoteAiGenerationSchema = z.object({
  textJa: z.string().trim().min(1).optional(),
  readingKana: z.string().trim().min(1).optional(),
  meaningVi: z.string().trim().min(1).optional(),
});

export type PromoteAiGenerationInput = z.infer<typeof PromoteAiGenerationSchema>;
