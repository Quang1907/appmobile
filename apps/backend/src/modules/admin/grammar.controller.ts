import type { NextFunction, Request, Response } from 'express';
import * as grammarService from './grammar.service.js';
import {
  GrammarUpsertSchema,
  SentenceUpsertSchema,
  type ListAdminGrammarQuery,
  type ListAdminSentencesQuery,
} from './grammar.types.js';

export async function listGrammar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await grammarService.listGrammar(req.query as ListAdminGrammarQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getGrammar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await grammarService.getGrammar(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createGrammar(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = GrammarUpsertSchema.parse(req.body);
    const result = await grammarService.createGrammar(data);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateGrammar(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = GrammarUpsertSchema.parse(req.body);
    const result = await grammarService.updateGrammar(
      Number(req.params.id),
      data,
      req.user?.id ?? null
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteGrammar(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await grammarService.deleteGrammar(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listSentences(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await grammarService.listSentences(req.query as ListAdminSentencesQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getSentence(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await grammarService.getSentence(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createSentence(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = SentenceUpsertSchema.parse(req.body);
    const result = await grammarService.createSentence(data);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateSentence(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = SentenceUpsertSchema.parse(req.body);
    const result = await grammarService.updateSentence(
      Number(req.params.id),
      data,
      req.user?.id ?? null
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteSentence(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await grammarService.deleteSentence(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}
