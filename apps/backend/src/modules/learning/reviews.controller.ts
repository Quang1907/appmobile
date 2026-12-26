import type { NextFunction, Request, Response } from 'express';
import * as reviewsService from './reviews.service.js';
import {
  GenerateReviewExercisesSchema,
  SubmitReviewSchema,
  type FlashcardsQuery,
  type MinigameQuery,
} from './reviews.types.js';

export async function getQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const domain =
      typeof req.query.domain === 'string' && req.query.domain !== 'ALL' ? req.query.domain : null;
    const result = await reviewsService.getReviewQueue(req.user!.id, domain);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getToday(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await reviewsService.getTodayReviewBundle(req.user!.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function getSchedule(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const schedule = await reviewsService.getUserReviewSchedule(req.user!.id);
    res.json(schedule);
  } catch (err) {
    next(err);
  }
}

export async function generateExercises(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = GenerateReviewExercisesSchema.parse(req.body ?? {});
    const generated = await reviewsService.generateExercises(req.user!.id, body);
    res.json(generated);
  } catch (err) {
    next(err);
  }
}

export async function submitReview(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = SubmitReviewSchema.parse(req.body);
    const result = await reviewsService.submitReview(req.user!.id, body);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getFlashcards(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await reviewsService.getFlashcards(req.query as FlashcardsQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getMinigame(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await reviewsService.getMinigame(req.query as MinigameQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
