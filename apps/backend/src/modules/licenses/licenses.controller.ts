import type { NextFunction, Request, Response } from 'express';
import * as licensesService from './licenses.service.js';

export async function listLicenses(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await licensesService.listDataSourcesCompliance();
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getLicenseDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await licensesService.getDataSourceComplianceDetail(String(req.params.code));
    res.json(result);
  } catch (err) {
    next(err);
  }
}
