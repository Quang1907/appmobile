import { Router } from 'express';
import * as vocabController from './vocabulary.controller.js';

export const adminVocabularyRouter = Router();

adminVocabularyRouter.get('/', vocabController.listVocabulary);
adminVocabularyRouter.get('/:id', vocabController.getVocabulary);
adminVocabularyRouter.post('/', vocabController.createVocabulary);
adminVocabularyRouter.put('/:id', vocabController.updateVocabulary);
adminVocabularyRouter.delete('/:id', vocabController.deleteVocabulary);
