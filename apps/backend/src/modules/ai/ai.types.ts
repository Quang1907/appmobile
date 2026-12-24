import { z } from 'zod';

export const ReasoningInputSchema = z.object({
  sentence: z.string().min(1).max(600),
  previousSentence: z.string().max(600).optional().nullable(),
  nextSentence: z.string().max(600).optional().nullable(),
  situation: z.string().max(300).optional().nullable(),
  jlptTarget: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional(),
});

export const GenerateExampleSchema = z.object({
  grammarId: z.number().int().positive(),
  vocabularyId: z.number().int().positive(),
  jlptCode: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional(),
});

export const ExplainSentenceSchema = z.object({
  sentence: z.string().min(1).max(600),
  jlptCode: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional().default('N5'),
});

export const CorrectSentenceSchema = z.object({
  sentence: z.string().min(1).max(600),
  jlptCode: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional().default('N5'),
  writingPromptId: z.number().int().positive().optional(),
  grammarId: z.number().int().positive().optional(),
});

export const TeacherChatSchema = z.object({
  message: z.string().min(1).max(1000),
  jlptCode: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional().default('N5'),
});
