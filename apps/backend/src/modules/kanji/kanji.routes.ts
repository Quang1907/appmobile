import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { kanjiController } from './kanji.controller.js';

export const kanjiRouter = Router();

kanjiRouter.get('/lookup', kanjiController.lookup);
kanjiRouter.get('/', optionalAuth, kanjiController.list);
kanjiRouter.get('/:id', optionalAuth, kanjiController.detail);
kanjiRouter.post('/:id/check-writing', optionalAuth, kanjiController.checkWriting);
