import type { NextFunction, Request, Response } from 'express';
import * as syncService from './sync.service.js';
import { SyncPushSchema } from './sync.types.js';

export async function pushSync(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = SyncPushSchema.parse(req.body);
    const result = await syncService.pushSyncMutations(req.user!.id, body);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function pullSync(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sinceParam = typeof req.query.since === 'string' ? req.query.since : null;
    const result = await syncService.pullSyncState(req.user!.id, sinceParam);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
