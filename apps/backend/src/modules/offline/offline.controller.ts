import type { NextFunction, Request, Response } from 'express';
import { offlineService } from './offline.service.js';

export const offlineController = {
  async listPackages(req: Request, res: Response, next: NextFunction) {
    try {
      const userPlan = req.user?.plan ?? 'FREE';
      const result = await offlineService.listPackages(userPlan);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async downloadPackage(req: Request, res: Response, next: NextFunction) {
    try {
      const jlptCode = String(req.params.jlptCode ?? '');
      const userPlan = req.user?.plan ?? 'FREE';
      const { sizeBytes, bundle } = await offlineService.buildBundleForDownload(jlptCode, userPlan);
      res.setHeader('X-Sakura-Package-Bytes', String(sizeBytes));
      res.json({ sizeBytes, bundle });
    } catch (err) {
      next(err);
    }
  },
};
