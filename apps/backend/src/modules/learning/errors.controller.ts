import type { NextFunction, Request, Response } from 'express';
import { AnalyzeErrorSchema } from './errors.types.js';
import { analyzeAndRecordError } from './smartLearning.service.js';

export const errorsController = {
  async analyze(req: Request, res: Response, next: NextFunction) {
    try {
      const body = AnalyzeErrorSchema.parse(req.body);
      const outcome = await analyzeAndRecordError({
        userId: req.user!.id,
        ...body,
      });
      res.json(outcome);
    } catch (err) {
      next(err);
    }
  },
};
