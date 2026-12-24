import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { conjugationController } from './conjugation.controller.js';

export const conjugationRouter = Router();

conjugationRouter.get('/drill', conjugationController.drill);
conjugationRouter.post('/conjugate', conjugationController.conjugate);
conjugationRouter.post('/check', optionalAuth, conjugationController.check);
