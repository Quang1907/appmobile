import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middlewares/auth.middleware.js';
import { commentsController } from './comments.controller.js';

export const commentsRouter = Router();

commentsRouter.get('/', optionalAuth, commentsController.list);
commentsRouter.post('/', requireAuth, commentsController.create);
commentsRouter.patch('/:id', requireAuth, commentsController.update);
commentsRouter.delete('/:id', requireAuth, commentsController.remove);
commentsRouter.post('/:id/like', requireAuth, commentsController.toggleLike);
