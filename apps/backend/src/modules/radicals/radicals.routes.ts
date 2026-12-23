import { Router } from 'express';
import { radicalsController } from './radicals.controller.js';

export const radicalsRouter = Router();

radicalsRouter.get('/', radicalsController.list);
radicalsRouter.get('/:id', radicalsController.detail);
