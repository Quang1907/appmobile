import { z } from "zod";

export const CheckSentenceOrderSchema = z.object({
  sentenceId: z.number().int().positive(),
  selectedTokens: z.array(z.string().min(1)).min(1),
});

export type CheckSentenceOrderInput = z.infer<typeof CheckSentenceOrderSchema>;

export interface ListSentencesQuery {
  jlpt?: string;
  grammarId?: string;
  lessonId?: string;
  search?: string;
  tokenizedOnly?: string;
  preferLong?: string;
  minTokens?: string;
  page?: string;
  limit?: string;
}

export interface ListWritingPromptsQuery {
  jlpt?: string;
  grammarId?: string;
  lessonId?: string;
  category?: string;
  difficulty?: string;
  search?: string;
  page?: string;
  limit?: string;
}

export interface ListReadingPassagesQuery {
  jlpt?: string;
  lessonId?: string;
  search?: string;
}
