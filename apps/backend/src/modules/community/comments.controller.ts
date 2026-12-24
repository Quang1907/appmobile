import type { NextFunction, Request, Response } from 'express';
import { commentsService } from './comments.service.js';
import {
  CreateCommentSchema,
  ListCommentsQuerySchema,
  UpdateCommentSchema,
} from './comments.types.js';

export const commentsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = ListCommentsQuerySchema.parse(req.query);
      const result = await commentsService.listComments(
        parsed,
        req.user ? { id: req.user.id, role: req.user.role } : null
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const body = CreateCommentSchema.parse(req.body);
      const result = await commentsService.createComment(body, { id: req.user!.id, role: req.user!.role });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const body = UpdateCommentSchema.parse(req.body);
      const result = await commentsService.updateComment(Number(req.params.id), body, {
        id: req.user!.id,
        role: req.user!.role,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await commentsService.deleteComment(Number(req.params.id), {
        id: req.user!.id,
        role: req.user!.role,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async toggleLike(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await commentsService.toggleLike(Number(req.params.id), req.user!.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
