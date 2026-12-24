import type { NextFunction, Request, Response } from 'express';
import * as searchService from './search.service.js';
import { HandwritingQuerySchema, SearchQuerySchema } from './search.types.js';

export async function searchAll(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = SearchQuerySchema.parse(req.query);
    const result = await searchService.unifiedSearch(parsed);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function recognizeHandwriting(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = HandwritingQuerySchema.parse(req.body);
    const result = await searchService.recognizeHandwriting(body);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
