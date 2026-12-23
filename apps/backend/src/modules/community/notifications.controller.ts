import type { NextFunction, Request, Response } from 'express';
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '../learning/smartLearning.service.js';
import { UpdateNotificationPrefsSchema } from './notifications.types.js';

export const notificationsController = {
  async getPreferences(req: Request, res: Response, next: NextFunction) {
    try {
      const preferences = await getNotificationPreferences(req.user!.id);
      res.json({ preferences });
    } catch (err) {
      next(err);
    }
  },

  async updatePreferences(req: Request, res: Response, next: NextFunction) {
    try {
      const patch = UpdateNotificationPrefsSchema.parse(req.body);
      const preferences = await updateNotificationPreferences(req.user!.id, patch);
      res.json({ updated: true, preferences });
    } catch (err) {
      next(err);
    }
  },
};
