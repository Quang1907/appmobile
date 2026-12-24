import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { errorsController } from './errors.controller.js';

export const errorsRouter = Router();

errorsRouter.post('/analyze', requireAuth, errorsController.analyze);
