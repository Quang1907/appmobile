import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { notificationsController } from './notifications.controller.js';

export const notificationsRouter = Router();

notificationsRouter.get('/preferences', requireAuth, notificationsController.getPreferences);
notificationsRouter.patch('/preferences', requireAuth, notificationsController.updatePreferences);
