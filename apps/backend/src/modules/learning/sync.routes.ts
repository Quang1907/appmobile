import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import * as syncController from './sync.controller.js';

export const syncRouter = Router();

syncRouter.post('/push', requireAuth, syncController.pushSync);
syncRouter.get('/pull', requireAuth, syncController.pullSync);
