import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '../services/smartLearningService.js';

export const notificationsRouter = Router();

const TimeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const UpdatePrefsSchema = z.object({
  dailyReminderEnabled: z.boolean().optional(),
  dueReviewEnabled: z.boolean().optional(),
  overdueAlertEnabled: z.boolean().optional(),
  weakClusterEnabled: z.boolean().optional(),
  goalReminderEnabled: z.boolean().optional(),
  weeklyReportEnabled: z.boolean().optional(),
  reminderTime: z.string().regex(TimeRegex, 'Định dạng giờ phải là HH:mm').optional(),
  reminderDays: z
    .array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']))
    .min(1)
    .max(7)
    .optional(),
  frequency: z.enum(['daily', 'weekdays', 'smart_adaptive']).optional(),
  quietStart: z.string().regex(TimeRegex, 'Định dạng giờ yên lặng phải là HH:mm').optional(),
  quietEnd: z.string().regex(TimeRegex, 'Định dạng giờ yên lặng phải là HH:mm').optional(),
  timezone: z.string().min(2).max(64).optional(),
});

notificationsRouter.get('/preferences', requireAuth, async (req, res, next) => {
  try {
    const preferences = await getNotificationPreferences(req.user!.id);
    res.json({ preferences });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/preferences', requireAuth, async (req, res, next) => {
  try {
    const patch = UpdatePrefsSchema.parse(req.body);
    const preferences = await updateNotificationPreferences(req.user!.id, patch);
    res.json({ updated: true, preferences });
  } catch (err) {
    next(err);
  }
});
