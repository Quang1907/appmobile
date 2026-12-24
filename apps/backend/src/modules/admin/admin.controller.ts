import type { NextFunction, Request, Response } from 'express';
import * as adminService from './admin.service.js';
import { PromoteAiGenerationSchema, UpdateUserPlanSchema } from './admin.types.js';

export async function getOverview(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await adminService.getAdminOverview();
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getLookups(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await adminService.getAdminLookups();
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function entitySearch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const entity = String(req.query.entity ?? '');
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const exactId =
      typeof req.query.id === 'string' && /^\d+$/.test(req.query.id) ? Number(req.query.id) : null;
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit ?? '30'), 10) || 30));
    const result = await adminService.searchEntityPicker({ entity, q, exactId, limit });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listUsers(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await adminService.listRecentUsers();
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateUserPlan(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = Number(req.params.id);
    const { plan } = UpdateUserPlanSchema.parse(req.body);
    const result = await adminService.updateUserPlan(id, plan);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function rebuildOfflinePackage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await adminService.rebuildOfflinePackage(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function promoteAiGeneration(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = PromoteAiGenerationSchema.parse(req.body ?? {});
    const result = await adminService.promoteAiGeneration(Number(req.params.id), body);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
