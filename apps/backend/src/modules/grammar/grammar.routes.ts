import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { aiRateLimiter } from '../../middlewares/security.middleware.js';
import { grammarController } from './grammar.controller.js';

export const grammarRouter = Router();

grammarRouter.get('/', optionalAuth, grammarController.list);
grammarRouter.get('/:id', optionalAuth, grammarController.detail);
grammarRouter.get('/:id/compatible-vocabulary', grammarController.compatibleVocabulary);
grammarRouter.get('/:id/examples', grammarController.examples);
grammarRouter.post('/:id/check-exercise', optionalAuth, grammarController.checkExercise);
grammarRouter.post('/:id/generate-sentence', aiRateLimiter, optionalAuth, grammarController.generateSentence);
