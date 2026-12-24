import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { goalBrainController } from './goalBrain.controller.js';

export const goalBrainRouter = Router();

goalBrainRouter.use(requireAuth);

goalBrainRouter.get('/overview', goalBrainController.overview);
goalBrainRouter.post('/analyze-and-plan', goalBrainController.analyzeAndPlan);
goalBrainRouter.post('/plans/:planId/approve', goalBrainController.approvePlan);
goalBrainRouter.patch('/tasks/:taskId', goalBrainController.updateTask);
goalBrainRouter.post('/goals/:goalId/adapt', goalBrainController.adaptGoal);
goalBrainRouter.patch('/goals/:goalId/status', goalBrainController.updateGoalStatus);
