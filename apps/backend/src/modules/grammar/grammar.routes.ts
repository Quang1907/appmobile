import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { grammarController } from './grammar.controller.js';

export const grammarRouter = Router();

grammarRouter.get('/', optionalAuth, grammarController.list);
grammarRouter.get('/:id', optionalAuth, grammarController.detail);
grammarRouter.get('/:id/compatible-vocabulary', grammarController.compatibleVocabulary);
grammarRouter.post('/:id/check-exercise', optionalAuth, grammarController.checkExercise);
