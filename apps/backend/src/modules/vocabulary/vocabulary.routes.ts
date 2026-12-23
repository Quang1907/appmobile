import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { vocabularyController } from './vocabulary.controller.js';

export const vocabularyRouter = Router();

vocabularyRouter.get('/', optionalAuth, vocabularyController.list);
vocabularyRouter.get('/taxonomy', optionalAuth, vocabularyController.taxonomy);
vocabularyRouter.get('/:id', optionalAuth, vocabularyController.detail);
