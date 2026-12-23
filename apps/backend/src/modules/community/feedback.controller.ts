import type { NextFunction, Request, Response } from 'express';
import { feedbackService } from './feedback.service.js';
import { CreateFeedbackSchema } from './feedback.types.js';

export const feedbackController = {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const body = CreateFeedbackSchema.parse(req.body);
      const result = await feedbackService.createFeedback(body, req.user);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },

  async listMine(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await feedbackService.listMyFeedback(req.user!.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async summary(_req: Request, res: Response, next: NextFunction) {
    try {
      const result = await feedbackService.getSummary();
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
