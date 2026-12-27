import { Router } from 'express';
import * as licensesController from './licenses.controller.js';

export const licensesRouter = Router();

// Public routes — accessible without login or FREE/PRO paywall
licensesRouter.get('/', licensesController.listLicenses);
licensesRouter.get('/:code', licensesController.getLicenseDetail);
