import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middlewares/auth.middleware.js';
import { feedbackController } from './feedback.controller.js';

export const feedbackRouter = Router();

feedbackRouter.post('/', optionalAuth, feedbackController.create);
feedbackRouter.get('/mine', requireAuth, feedbackController.listMine);
feedbackRouter.get('/summary', feedbackController.summary);
