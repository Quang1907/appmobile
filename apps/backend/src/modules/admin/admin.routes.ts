import { Router } from 'express';
import { requireAdmin, requireAuth } from '../../middlewares/auth.middleware.js';
import * as adminController from './admin.controller.js';
import { adminGenericRouter } from './generic.routes.js';
import { adminGrammarRouter, adminSentencesRouter } from './grammar.routes.js';
import { adminKanjiRouter, adminRadicalsRouter } from './kanji.routes.js';
import { adminReadingPassagesRouter } from './reading.routes.js';
import { adminSentenceValidationRouter } from './sentenceValidation.routes.js';
import { adminVocabularyRouter } from './vocabulary.routes.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

// Core overview, lookups, entity picker, user shortcuts, specialized actions
adminRouter.get('/overview', adminController.getOverview);
adminRouter.get('/lookups', adminController.getLookups);
adminRouter.get('/entity-search', adminController.entitySearch);
adminRouter.get('/users', adminController.listUsers);
adminRouter.patch('/users/:id/plan', adminController.updateUserPlan);
adminRouter.post('/offline-packages/:id/rebuild', adminController.rebuildOfflinePackage);
adminRouter.post('/ai-generations/:id/promote', adminController.promoteAiGeneration);

// Bespoke full-detail CRUD routers (with nested children)
adminRouter.use('/vocabulary', adminVocabularyRouter);
adminRouter.use('/kanji', adminKanjiRouter);
adminRouter.use('/radicals', adminRadicalsRouter);
adminRouter.use('/grammar', adminGrammarRouter);
adminRouter.use('/sentences', adminSentencesRouter);
adminRouter.use('/reading-passages', adminReadingPassagesRouter);
adminRouter.use('/sentence-validation', adminSentenceValidationRouter);

// Registry-driven full CRUD for all other 28 system resources
adminRouter.use('/r', adminGenericRouter);
