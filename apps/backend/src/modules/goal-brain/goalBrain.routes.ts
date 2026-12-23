import { Router } from 'express';
import { z } from 'zod';
import { executeSql } from '../../db/pool.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import {
  analyzeAndCreateGoalPlan,
  approveOrRejectPlan,
  getGoalBrainOverview,
  logGoalMemory,
  runAdaptiveCycle,
  updateGoalTaskStatus,
} from './goalBrain.service.js';

export const goalBrainRouter = Router();

goalBrainRouter.use(requireAuth);

goalBrainRouter.get('/overview', async (req, res, next) => {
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
});

const CreateGoalSchema = z.object({
  title: z.string().trim().min(3, 'Vui lòng mô tả rõ mục tiêu (ít nhất 3 ký tự).').max(240),
  category: z.enum(['jlpt', 'communication', 'work', 'custom']).default('jlpt'),
  targetJlpt: z.string().trim().max(8).nullable().optional(),
  currentLevel: z.string().trim().min(1).max(60).default('N5'),
  dailyMinutes: z.coerce.number().int().min(10).max(360).default(30),
  studyDaysPerWeek: z.coerce.number().int().min(1).max(7).default(5),
  targetDate: z.string().trim().nullable().optional(),
  commitmentLevel: z.enum(['light', 'balanced', 'intensive']).default('balanced'),
  strengthsVi: z.string().trim().max(400).nullable().optional(),
  weaknessesVi: z.string().trim().max(400).nullable().optional(),
  constraintsVi: z.string().trim().max(400).nullable().optional(),
});

goalBrainRouter.post('/analyze-and-plan', async (req, res, next) => {
  try {
    const body = CreateGoalSchema.parse(req.body);
    const overview = await analyzeAndCreateGoalPlan({
      userId: req.user!.id,
      ...body,
    });
    res.status(201).json(overview);
  } catch (err) {
    next(err);
  }
});

goalBrainRouter.post('/plans/:planId/approve', async (req, res, next) => {
  try {
    const planId = Number(req.params.planId);
    const body = z
      .object({
        decision: z.enum(['approve', 'reject']),
        noteVi: z.string().trim().max(300).optional(),
      })
      .parse(req.body);
    const overview = await approveOrRejectPlan({
      userId: req.user!.id,
      planId,
      decision: body.decision,
      noteVi: body.noteVi,
    });
    if (!overview) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy kế hoạch cần xác nhận.' });
      return;
    }
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

goalBrainRouter.patch('/tasks/:taskId', async (req, res, next) => {
  try {
    const taskId = Number(req.params.taskId);
    const body = z
      .object({
        status: z.enum([
          'PENDING',
          'READY',
          'IN_PROGRESS',
          'BLOCKED',
          'COMPLETED',
          'FAILED',
          'SKIPPED',
          'CANCELLED',
        ]),
        evidenceNote: z.string().trim().max(500).nullable().optional(),
        outcomeScore: z.coerce.number().int().min(0).max(100).nullable().optional(),
      })
      .parse(req.body);

    if (body.status === 'COMPLETED' && (!body.evidenceNote || body.evidenceNote.trim().length < 2)) {
      res.status(400).json({
        error: 'EVIDENCE_REQUIRED',
        message: 'Cần ghi nhận bằng chứng/kết quả thực tế trước khi đánh dấu hoàn thành nhiệm vụ.',
      });
      return;
    }

    const overview = await updateGoalTaskStatus({
      userId: req.user!.id,
      taskId,
      status: body.status,
      evidenceNote: body.evidenceNote,
      outcomeScore: body.outcomeScore,
    });
    if (!overview) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy nhiệm vụ.' });
      return;
    }
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

goalBrainRouter.post('/goals/:goalId/adapt', async (req, res, next) => {
  try {
    const goalId = Number(req.params.goalId);
    const result = await runAdaptiveCycle(req.user!.id, goalId);
    if (!result) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy mục tiêu để tự điều chỉnh.' });
      return;
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

goalBrainRouter.patch('/goals/:goalId/status', async (req, res, next) => {
  try {
    const goalId = Number(req.params.goalId);
    const body = z
      .object({ status: z.enum(['ACTIVE', 'PAUSED', 'CANCELLED']) })
      .parse(req.body);

    const upd = await executeSql('UPDATE user_goals SET status = ? WHERE id = ? AND user_id = ?', [
      body.status,
      goalId,
      req.user!.id,
    ]);
    if (upd.affectedRows === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy mục tiêu.' });
      return;
    }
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
});
