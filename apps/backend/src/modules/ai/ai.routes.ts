import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middlewares/auth.middleware.js';
import { aiRateLimiter } from '../../middlewares/security.middleware.js';
import { aiController } from './ai.controller.js';

export const aiRouter = Router();

aiRouter.get('/quota', requireAuth, aiController.quota);
aiRouter.post('/generate-example', requireAuth, aiRateLimiter, aiController.generateExample);
aiRouter.post('/explain-sentence', requireAuth, aiRateLimiter, aiController.explainSentence);
aiRouter.post('/correct-sentence', requireAuth, aiRateLimiter, aiController.correctSentence);
aiRouter.post('/teacher-chat', requireAuth, aiRateLimiter, aiController.teacherChat);
aiRouter.get('/history', requireAuth, aiController.history);

aiRouter.post('/analyze-sentence', optionalAuth, aiRateLimiter, aiController.analyzeSentence);
aiRouter.post('/check-grammar', optionalAuth, aiRateLimiter, aiController.checkGrammar);
aiRouter.post('/check-semantics', optionalAuth, aiRateLimiter, aiController.checkSemantics);
aiRouter.post('/suggest-correction', optionalAuth, aiRateLimiter, aiController.suggestCorrection);
aiRouter.post('/generate-exercises', optionalAuth, aiRateLimiter, aiController.generateExercises);
aiRouter.get('/analysis-history', requireAuth, aiController.analysisHistory);
