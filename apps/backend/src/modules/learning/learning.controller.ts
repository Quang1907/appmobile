import type { NextFunction, Request, Response } from 'express';
import * as learningService from './learning.service.js';
import { RecordLearningEventSchema } from './learning.types.js';

export async function getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const dashboard = await learningService.getDashboard(req.user!.id);
    res.json(dashboard);
  } catch (err) {
    next(err);
  }
}

export async function getProgress(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await learningService.getProgressSummary(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listKnowledgeStates(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const stateFilter =
      typeof req.query.state === 'string' && req.query.state !== 'ALL' ? req.query.state : null;
    const domainFilter =
      typeof req.query.domain === 'string' && req.query.domain !== 'ALL' ? req.query.domain : null;
    const competencyFilter =
      typeof req.query.competency === 'string' && req.query.competency !== 'ALL'
        ? req.query.competency
        : null;
    const result = await learningService.listKnowledgeStates(req.user!.id, {
      stateFilter,
      domainFilter,
      competencyFilter,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listErrors(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const category =
      typeof req.query.category === 'string' && req.query.category !== 'ALL'
        ? req.query.category
        : null;
    const clusterId =
      typeof req.query.clusterId === 'string' && /^\d+$/.test(req.query.clusterId)
        ? Number(req.query.clusterId)
        : null;
    const onlyUnresolved = req.query.unresolved === 'true';
    const result = await learningService.listUserErrors(req.user!.id, {
      category,
      clusterId,
      onlyUnresolved,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listErrorClusters(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const category =
      typeof req.query.category === 'string' && req.query.category !== 'ALL'
        ? req.query.category
        : null;
    const result = await learningService.listErrorClusters(req.user!.id, category);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function recordEvent(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = RecordLearningEventSchema.parse(req.body);
    const result = await learningService.recordEvent(req.user!.id, body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}
