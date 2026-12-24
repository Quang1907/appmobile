import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import * as learningController from './learning.controller.js';

export const learningRouter = Router();

learningRouter.get('/dashboard', requireAuth, learningController.getDashboard);
learningRouter.get('/progress', requireAuth, learningController.getProgress);
learningRouter.get('/knowledge-states', requireAuth, learningController.listKnowledgeStates);
learningRouter.get('/errors', requireAuth, learningController.listErrors);
learningRouter.get('/error-clusters', requireAuth, learningController.listErrorClusters);
learningRouter.post('/events', requireAuth, learningController.recordEvent);
