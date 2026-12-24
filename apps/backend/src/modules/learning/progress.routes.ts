import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { progressController } from './progress.controller.js';

export const progressRouter = Router();

progressRouter.get('/summary', requireAuth, progressController.summary);
progressRouter.post('/record', requireAuth, progressController.record);
