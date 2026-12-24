import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../shared/errors/AppError.js';
import { goalBrainRepository } from './goalBrain.repository.js';
import {
  analyzeAndCreateGoalPlan,
  approveOrRejectPlan,
  getGoalBrainOverview,
  logGoalMemory,
  runAdaptiveCycle,
  updateGoalTaskStatus,
} from './goalBrain.service.js';
import {
  ApprovePlanSchema,
  CreateGoalSchema,
  UpdateGoalStatusSchema,
  UpdateGoalTaskSchema,
} from './goalBrain.types.js';

export const goalBrainController = {
  async overview(req: Request, res: Response, next: NextFunction) {
    try {
      const goalId =
        typeof req.query.goalId === 'string' && /^\d+$/.test(req.query.goalId)
          ? Number(req.query.goalId)
          : undefined;
      const overview = await getGoalBrainOverview(req.user!.id, goalId);
      res.json(overview);
    } catch (err) {
      next(err);
    }
  },

  async analyzeAndPlan(req: Request, res: Response, next: NextFunction) {
    try {
      const body = CreateGoalSchema.parse(req.body);
      const overview = await analyzeAndCreateGoalPlan({ userId: req.user!.id, ...body });
      res.status(201).json(overview);
    } catch (err) {
      next(err);
    }
  },

  async approvePlan(req: Request, res: Response, next: NextFunction) {
    try {
      const planId = Number(req.params.planId);
      const body = ApprovePlanSchema.parse(req.body);
      const overview = await approveOrRejectPlan({
        userId: req.user!.id,
        planId,
        decision: body.decision,
        noteVi: body.noteVi,
      });
      if (!overview) throw AppError.notFound('Không tìm thấy kế hoạch cần xác nhận.');
      res.json(overview);
    } catch (err) {
      next(err);
    }
  },

  async updateTask(req: Request, res: Response, next: NextFunction) {
    try {
      const taskId = Number(req.params.taskId);
      const body = UpdateGoalTaskSchema.parse(req.body);
      if (body.status === 'COMPLETED' && (!body.evidenceNote || body.evidenceNote.trim().length < 2)) {
        throw AppError.badRequest(
          'EVIDENCE_REQUIRED',
          'Cần ghi nhận bằng chứng/kết quả thực tế trước khi đánh dấu hoàn thành nhiệm vụ.'
        );
      }
      const overview = await updateGoalTaskStatus({
        userId: req.user!.id,
        taskId,
        status: body.status,
        evidenceNote: body.evidenceNote,
        outcomeScore: body.outcomeScore,
      });
      if (!overview) throw AppError.notFound('Không tìm thấy nhiệm vụ.');
      res.json(overview);
    } catch (err) {
      next(err);
    }
  },

  async adaptGoal(req: Request, res: Response, next: NextFunction) {
    try {
      const goalId = Number(req.params.goalId);
      const result = await runAdaptiveCycle(req.user!.id, goalId);
      if (!result) throw AppError.notFound('Không tìm thấy mục tiêu để tự điều chỉnh.');
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async updateGoalStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const goalId = Number(req.params.goalId);
      const body = UpdateGoalStatusSchema.parse(req.body);
      const upd = await goalBrainRepository.updateGoalStatus(goalId, req.user!.id, body.status);
      if (upd.affectedRows === 0) throw AppError.notFound('Không tìm thấy mục tiêu.');
      await logGoalMemory({
        userId: req.user!.id,
        goalId,
        memoryType: 'decision',
        titleVi: `Thay đổi trạng thái mục tiêu → ${body.status}`,
        summaryVi: `Người dùng đã chuyển trạng thái mục tiêu sang ${body.status}.`,
      });
      res.json(await getGoalBrainOverview(req.user!.id, goalId));
    } catch (err) {
      next(err);
    }
  },
};
