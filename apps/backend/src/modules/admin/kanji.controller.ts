import type { NextFunction, Request, Response } from 'express';
import * as kanjiService from './kanji.service.js';
import {
  KanjiUpsertSchema,
  RadicalUpsertSchema,
  type ListAdminKanjiQuery,
} from './kanji.types.js';

export async function listKanji(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await kanjiService.listKanji(req.query as ListAdminKanjiQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getKanji(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await kanjiService.getKanji(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createKanji(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = KanjiUpsertSchema.parse(req.body);
    const result = await kanjiService.createKanji(data);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateKanji(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = KanjiUpsertSchema.parse(req.body);
    const result = await kanjiService.updateKanji(Number(req.params.id), data);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteKanji(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await kanjiService.deleteKanji(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listRadicals(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const result = await kanjiService.listRadicals(search);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getRadical(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await kanjiService.getRadical(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createRadical(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = RadicalUpsertSchema.parse(req.body);
    const result = await kanjiService.createRadical(data);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateRadical(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = RadicalUpsertSchema.parse(req.body);
    const result = await kanjiService.updateRadical(Number(req.params.id), data);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteRadical(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await kanjiService.deleteRadical(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}
