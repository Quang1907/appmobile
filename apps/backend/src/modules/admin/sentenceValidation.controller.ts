import type { NextFunction, Request, Response } from 'express';
import * as svService from './sentenceValidation.service.js';
import {
  AdminRejectSentenceSchema,
  AdminValidationScanSchema,
  type ListValidationQuery,
} from './sentenceValidation.types.js';

export async function getSummary(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await svService.getValidationSummary();
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listValidations(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await svService.listValidations(req.query as ListValidationQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await svService.getValidationHistory(Number(req.params.sentenceId));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function scanValidations(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = AdminValidationScanSchema.parse(req.body ?? {});
    const result = await svService.runValidationScan(body);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function revalidateSentence(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await svService.revalidateSentence(Number(req.params.sentenceId));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function approveSentence(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const result = await svService.approveSentence(
      Number(req.params.sentenceId),
      reason,
      req.user?.id ?? null
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function rejectSentence(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = AdminRejectSentenceSchema.parse(req.body);
    const result = await svService.rejectSentence(
      Number(req.params.sentenceId),
      body,
      req.user?.id ?? null
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}
