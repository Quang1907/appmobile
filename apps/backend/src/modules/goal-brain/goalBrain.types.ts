import { z } from 'zod';

export const CreateGoalSchema = z.object({
  title: z.string().trim().min(3, 'Vui lòng mô tả rõ mục tiêu (ít nhất 3 ký tự).').max(240),
  category: z.enum(['jlpt', 'communication', 'work', 'custom']).default('jlpt'),
  targetJlpt: z.string().trim().max(8).nullable().optional(),
  currentLevel: z.string().trim().min(1).max(60).default('N5'),
  dailyMinutes: z.coerce.number().int().min(10).max(360).default(30),
  studyDaysPerWeek: z.coerce.number().int().min(1).max(7).default(5),
  targetDate: z.string().trim().nullable().optional(),
  commitmentLevel: z.enum(['light', 'balanced', 'intensive']).default('balanced'),
  strengthsVi: z.string().trim().max(400).nullable().optional(),
  weaknessesVi: z.string().trim().max(400).nullable().optional(),
  constraintsVi: z.string().trim().max(400).nullable().optional(),
});

export const ApprovePlanSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  noteVi: z.string().trim().max(300).optional(),
});

export const UpdateGoalTaskSchema = z.object({
  status: z.enum(['PENDING', 'READY', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'FAILED', 'SKIPPED', 'CANCELLED']),
  evidenceNote: z.string().trim().max(500).nullable().optional(),
  outcomeScore: z.coerce.number().int().min(0).max(100).nullable().optional(),
});

export const UpdateGoalStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'CANCELLED']),
});
