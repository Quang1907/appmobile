import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middlewares/auth.middleware.js';
import * as reviewsController from './reviews.controller.js';

export const reviewsRouter = Router();

reviewsRouter.get('/queue', requireAuth, reviewsController.getQueue);
reviewsRouter.get('/today', requireAuth, reviewsController.getToday);
reviewsRouter.get('/schedule', requireAuth, reviewsController.getSchedule);
reviewsRouter.post('/generate', requireAuth, reviewsController.generateExercises);
reviewsRouter.post('/submit', requireAuth, reviewsController.submitReview);
reviewsRouter.get('/flashcards', optionalAuth, reviewsController.getFlashcards);
reviewsRouter.get('/minigame', reviewsController.getMinigame);
