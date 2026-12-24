import { Router } from 'express';
import * as readingController from './reading.controller.js';

export const adminReadingPassagesRouter = Router();

adminReadingPassagesRouter.get('/', readingController.listReadingPassages);
adminReadingPassagesRouter.get('/:id', readingController.getReadingPassage);
adminReadingPassagesRouter.post('/', readingController.createReadingPassage);
adminReadingPassagesRouter.put('/:id', readingController.updateReadingPassage);
adminReadingPassagesRouter.delete('/:id', readingController.deleteReadingPassage);
