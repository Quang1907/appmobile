import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { offlineController } from './offline.controller.js';

export const offlineRouter = Router();

offlineRouter.get('/packages', optionalAuth, offlineController.listPackages);
offlineRouter.get('/packages/:jlptCode/download', optionalAuth, offlineController.downloadPackage);
