import type { NextFunction, Request, Response } from 'express';
import { grammarService } from './grammar.service.js';
import { CheckGrammarExerciseSchema } from './grammar.types.js';

export const grammarController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const q = req.query as Record<string, unknown>;
      const result = await grammarService.listGrammar(
        {
          jlpt: typeof q.jlpt === 'string' ? q.jlpt : undefined,
          lessonId: typeof q.lessonId === 'string' ? q.lessonId : undefined,
          search: typeof q.search === 'string' ? q.search : undefined,
        },
        req.user?.id ?? 0
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async detail(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await grammarService.getGrammarDetail(Number(req.params.id), req.user?.id ?? null);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async compatibleVocabulary(req: Request, res: Response, next: NextFunction) {
    try {
      const q = req.query as Record<string, unknown>;
      const limitNum = Math.min(250, Math.max(10, parseInt(String(q.limit ?? '120'), 10) || 120));
      const result = await grammarService.getCompatibleVocabulary(Number(req.params.id), {
        jlpt: typeof q.jlpt === 'string' ? q.jlpt.toUpperCase() : undefined,
        lessonId: typeof q.lessonId === 'string' && /^\d+$/.test(q.lessonId) ? Number(q.lessonId) : undefined,
        lessonFrom: typeof q.lessonFrom === 'string' && /^\d+$/.test(q.lessonFrom) ? Number(q.lessonFrom) : undefined,
        lessonTo: typeof q.lessonTo === 'string' && /^\d+$/.test(q.lessonTo) ? Number(q.lessonTo) : undefined,
        limit: limitNum,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async checkExercise(req: Request, res: Response, next: NextFunction) {
    try {
      const body = CheckGrammarExerciseSchema.parse(req.body);
      const result = await grammarService.checkExercise(Number(req.params.id), body, req.user?.id ?? null);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
