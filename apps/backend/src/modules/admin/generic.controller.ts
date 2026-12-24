import type { NextFunction, Request, Response } from 'express';
import * as genericService from './generic.service.js';

export async function listResource(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await genericService.listGenericResource(
      String(req.params.resource),
      req.query as Record<string, unknown>
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getResourceDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await genericService.getGenericResourceDetail(
      String(req.params.resource),
      Number(req.params.id)
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createResource(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await genericService.createGenericResource(
      String(req.params.resource),
      (req.body ?? {}) as Record<string, unknown>
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateResource(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await genericService.updateGenericResource(
      String(req.params.resource),
      Number(req.params.id),
      (req.body ?? {}) as Record<string, unknown>,
      req.user?.id
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteResource(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await genericService.deleteGenericResource(
      String(req.params.resource),
      Number(req.params.id),
      req.user?.id
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}
