import type { NextFunction, Request, Response } from 'express';
import { radicalsService } from './radicals.service.js';

export const radicalsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await radicalsService.listRadicals({
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        strokes: typeof req.query.strokes === 'string' ? req.query.strokes : undefined,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async detail(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await radicalsService.getRadicalDetail(Number(req.params.id));
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
