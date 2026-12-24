import type { NextFunction, Request, Response } from 'express';
import { conjugationService } from './conjugation.service.js';
import { CheckConjugationSchema, ConjugateRequestSchema } from './conjugation.types.js';

export const conjugationController = {
  async drill(req: Request, res: Response, next: NextFunction) {
    try {
      const q = req.query as Record<string, unknown>;
      const limit = Math.min(30, Math.max(1, parseInt(String(q.limit ?? '10'), 10) || 10));
      const result = await conjugationService.getDrills({
        jlpt: typeof q.jlpt === 'string' ? q.jlpt : undefined,
        verbGroup: typeof q.verbGroup === 'string' ? q.verbGroup : undefined,
        wordType: typeof q.wordType === 'string' ? q.wordType : undefined,
        transitivity: typeof q.transitivity === 'string' ? q.transitivity : undefined,
        topic: typeof q.topic === 'string' ? q.topic : undefined,
        targetForm: String(q.targetForm ?? 'ta'),
        limit,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async conjugate(req: Request, res: Response, next: NextFunction) {
    try {
      const body = ConjugateRequestSchema.parse(req.body);
      const result = await conjugationService.conjugate(body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async check(req: Request, res: Response, next: NextFunction) {
    try {
      const body = CheckConjugationSchema.parse(req.body);
      const result = await conjugationService.check(body, req.user?.id ?? null);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
