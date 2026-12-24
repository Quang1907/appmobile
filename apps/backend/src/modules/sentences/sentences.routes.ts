import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import * as sentencesController from './sentences.controller.js';

export const sentencesRouter = Router();

sentencesRouter.get('/', sentencesController.listSentences);
sentencesRouter.get('/writing-prompts', sentencesController.listWritingPrompts);
sentencesRouter.post('/check-order', optionalAuth, sentencesController.checkSentenceOrder);
sentencesRouter.get('/reading-passages', sentencesController.listReadingPassages);
