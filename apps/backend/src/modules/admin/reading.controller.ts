import type { NextFunction, Request, Response } from 'express';
import * as readingService from './reading.service.js';
import { ReadingUpsertSchema, type ListAdminReadingQuery } from './reading.types.js';

export async function listReadingPassages(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await readingService.listReadingPassages(req.query as ListAdminReadingQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getReadingPassage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await readingService.getReadingPassage(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createReadingPassage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = ReadingUpsertSchema.parse(req.body);
    const result = await readingService.createReadingPassage(data);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateReadingPassage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = ReadingUpsertSchema.parse(req.body);
    const result = await readingService.updateReadingPassage(Number(req.params.id), data);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteReadingPassage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await readingService.deleteReadingPassage(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}
