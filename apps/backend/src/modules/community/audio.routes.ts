import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { audioController } from './audio.controller.js';

export const audioRouter = Router();

audioRouter.get('/listening-drills', audioController.listeningDrills);
audioRouter.post('/pronunciation-check', optionalAuth, audioController.pronunciationCheck);
