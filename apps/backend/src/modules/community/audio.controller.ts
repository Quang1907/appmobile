import type { NextFunction, Request, Response } from 'express';
import { audioService } from './audio.service.js';
import { PronunciationCheckSchema } from './audio.types.js';

export const audioController = {
  async listeningDrills(req: Request, res: Response, next: NextFunction) {
    try {
      const jlpt =
        typeof req.query.jlpt === 'string' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(req.query.jlpt.toUpperCase())
          ? req.query.jlpt.toUpperCase()
          : null;
      const lessonId =
        typeof req.query.lessonId === 'string' && /^\d+$/.test(req.query.lessonId)
          ? Number(req.query.lessonId)
          : null;
      const preferLong = req.query.preferLong === '1' || req.query.preferLong === 'true';
      const limit = Math.min(120, Math.max(10, parseInt(String(req.query.limit ?? '60'), 10) || 60));

      const result = await audioService.getListeningDrills({ jlpt, lessonId, preferLong, limit });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async pronunciationCheck(req: Request, res: Response, next: NextFunction) {
    try {
      const body = PronunciationCheckSchema.parse(req.body);
      const result = await audioService.checkPronunciation(body, req.user?.id ?? null);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
