import { Router } from 'express';
import { optionalAuth, requireAdmin, requireAuth } from '../../middlewares/auth.middleware.js';
import * as ctrl from './learningTopics.controller.js';

export const learningTopicsRouter = Router();

// Public / Learner routes (optionalAuth enriches with user progress)
learningTopicsRouter.get('/tables', optionalAuth, ctrl.listAllTables);
learningTopicsRouter.get('/exercises', optionalAuth, ctrl.listExercisesReview);
learningTopicsRouter.get('/categories', optionalAuth, ctrl.listCategories);
learningTopicsRouter.get('/topics', optionalAuth, ctrl.listTopics);
learningTopicsRouter.get('/topics/:id', optionalAuth, ctrl.getTopicDetail);
learningTopicsRouter.get('/lessons/:id', optionalAuth, ctrl.getLessonDetail);
learningTopicsRouter.post('/lessons/:id/progress', requireAuth, ctrl.recordLessonProgress);

// Admin routes (strictly requireAuth + requireAdmin)
learningTopicsRouter.post('/admin/categories', requireAuth, requireAdmin, ctrl.adminCreateCategory);
learningTopicsRouter.patch('/admin/categories/:id', requireAuth, requireAdmin, ctrl.adminUpdateCategory);
learningTopicsRouter.delete('/admin/categories/:id', requireAuth, requireAdmin, ctrl.adminDeleteCategory);

learningTopicsRouter.post('/admin/topics', requireAuth, requireAdmin, ctrl.adminCreateTopic);
learningTopicsRouter.patch('/admin/topics/:id', requireAuth, requireAdmin, ctrl.adminUpdateTopic);
learningTopicsRouter.delete('/admin/topics/:id', requireAuth, requireAdmin, ctrl.adminDeleteTopic);
learningTopicsRouter.post('/admin/topics/:id/clone', requireAuth, requireAdmin, ctrl.adminCloneTopic);

learningTopicsRouter.post('/admin/lessons', requireAuth, requireAdmin, ctrl.adminCreateLesson);
learningTopicsRouter.post('/admin/lessons/:id/contents', requireAuth, requireAdmin, ctrl.adminAddContent);
learningTopicsRouter.post('/admin/lessons/:id/examples', requireAuth, requireAdmin, ctrl.adminAddExample);
learningTopicsRouter.post('/admin/lessons/:id/exercises', requireAuth, requireAdmin, ctrl.adminAddExercise);
learningTopicsRouter.post('/admin/lessons/:id/links', requireAuth, requireAdmin, ctrl.adminLinkEntities);

learningTopicsRouter.get('/admin/export', requireAuth, requireAdmin, ctrl.adminExportCsv);
learningTopicsRouter.post('/admin/import', requireAuth, requireAdmin, ctrl.adminBulkImport);
