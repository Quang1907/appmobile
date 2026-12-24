import { Router } from 'express';
import * as svController from './sentenceValidation.controller.js';

export const adminSentenceValidationRouter = Router();

adminSentenceValidationRouter.get('/summary', svController.getSummary);
adminSentenceValidationRouter.get('/list', svController.listValidations);
adminSentenceValidationRouter.get('/:sentenceId/history', svController.getHistory);
adminSentenceValidationRouter.post('/scan', svController.scanValidations);
adminSentenceValidationRouter.post('/:sentenceId/revalidate', svController.revalidateSentence);
adminSentenceValidationRouter.post('/:sentenceId/approve', svController.approveSentence);
adminSentenceValidationRouter.post('/:sentenceId/reject', svController.rejectSentence);
