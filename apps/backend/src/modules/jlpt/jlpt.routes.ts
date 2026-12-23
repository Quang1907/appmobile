import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { jlptController } from './jlpt.controller.js';

export const jlptRouter = Router();

jlptRouter.get('/levels', optionalAuth, jlptController.listLevels);
jlptRouter.get('/lessons', jlptController.listLessons);
jlptRouter.get('/lessons/:id', jlptController.lessonDetail);
jlptRouter.get('/metadata', jlptController.metadata);
