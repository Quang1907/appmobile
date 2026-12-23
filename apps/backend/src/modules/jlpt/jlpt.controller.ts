import type { NextFunction, Request, Response } from 'express';
import { jlptService } from './jlpt.service.js';

export const jlptController = {
  async listLevels(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await jlptService.listLevels(req.user?.id ?? null);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async listLessons(req: Request, res: Response, next: NextFunction) {
    try {
      const jlpt = typeof req.query.jlpt === 'string' ? req.query.jlpt : null;
      const result = await jlptService.listLessons(jlpt);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async lessonDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await jlptService.getLessonDetail(Number(req.params.id));
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async metadata(_req: Request, res: Response, next: NextFunction) {
    try {
      const result = await jlptService.getMetadata();
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
