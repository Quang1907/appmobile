import type { NextFunction, Request, Response } from 'express';
import * as sentencesService from './sentences.service.js';
import {
  CheckSentenceOrderSchema,
  type ListReadingPassagesQuery,
  type ListSentencesQuery,
  type ListWritingPromptsQuery,
} from './sentences.types.js';

export async function listSentences(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await sentencesService.listSentences(req.query as ListSentencesQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listWritingPrompts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await sentencesService.listWritingPrompts(req.query as ListWritingPromptsQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function checkSentenceOrder(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = CheckSentenceOrderSchema.parse(req.body);
    const result = await sentencesService.checkSentenceOrder(body, req.user?.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listReadingPassages(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await sentencesService.listReadingPassages(
      req.query as ListReadingPassagesQuery
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}
