import type { NextFunction, Request, Response } from 'express';
import { kanjiService } from './kanji.service.js';
import { CheckKanjiWritingSchema } from './kanji.types.js';

export const kanjiController = {
  async lookup(req: Request, res: Response, next: NextFunction) {
    try {
      const chars = typeof req.query.chars === 'string' ? req.query.chars : '';
      const result = await kanjiService.lookupCharacters(chars);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const q = req.query as Record<string, unknown>;
      const result = await kanjiService.listKanji(
        {
          jlpt: typeof q.jlpt === 'string' ? q.jlpt : undefined,
          lessonId: typeof q.lessonId === 'string' ? q.lessonId : undefined,
          radicalId: typeof q.radicalId === 'string' ? q.radicalId : undefined,
          strokes: typeof q.strokes === 'string' ? q.strokes : undefined,
          search: typeof q.search === 'string' ? q.search : undefined,
          page: typeof q.page === 'string' ? q.page : '1',
          limit: typeof q.limit === 'string' ? q.limit : '60',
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
      const result = await kanjiService.getKanjiDetail(Number(req.params.id), req.user?.id ?? null);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async checkWriting(req: Request, res: Response, next: NextFunction) {
    try {
      const body = CheckKanjiWritingSchema.parse(req.body);
      const result = await kanjiService.checkWriting(Number(req.params.id), body, req.user?.id ?? null);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
