import type { NextFunction, Request, Response } from 'express';
import * as vocabService from './vocabulary.service.js';
import { VocabUpsertSchema, type ListAdminVocabQuery } from './vocabulary.types.js';

export async function listVocabulary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await vocabService.listVocabulary(req.query as ListAdminVocabQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getVocabulary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await vocabService.getVocabulary(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createVocabulary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = VocabUpsertSchema.parse(req.body);
    const result = await vocabService.createVocabulary(data);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateVocabulary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = VocabUpsertSchema.parse(req.body);
    const result = await vocabService.updateVocabulary(Number(req.params.id), data);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteVocabulary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await vocabService.deleteVocabulary(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}
