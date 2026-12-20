import { Router } from 'express';
import { z } from 'zod';
import { queryRows } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/security.js';
import {
  generateGroundedGrammarExamples,
  getUserAiQuota,
  runAiTeacherAssistant,
} from '../services/aiService.js';

export const aiRouter = Router();

aiRouter.get('/quota', requireAuth, async (req, res, next) => {
  try {
    const quota = await getUserAiQuota(req.user!.id, req.user!.plan);
    res.json({ quota });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/generate-example', requireAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const body = z
      .object({
        grammarId: z.number().int().positive(),
        vocabularyId: z.number().int().positive(),
        jlptCode: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional(),
      })
      .parse(req.body);

    const data = await generateGroundedGrammarExamples({
      userId: req.user!.id,
      plan: req.user!.plan,
      grammarId: body.grammarId,
      vocabularyId: body.vocabularyId,
      jlptCode: body.jlptCode,
    });
    const quota = await getUserAiQuota(req.user!.id, req.user!.plan);
    res.json({ data, quota });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/explain-sentence', requireAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const body = z
      .object({
        sentence: z.string().min(1).max(600),
        jlptCode: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional().default('N5'),
      })
      .parse(req.body);

    const data = await runAiTeacherAssistant({
      userId: req.user!.id,
      plan: req.user!.plan,
      taskType: 'sentence_explanation',
      message: body.sentence,
      jlptCode: body.jlptCode,
    });
    const quota = await getUserAiQuota(req.user!.id, req.user!.plan);
    res.json({ data, quota });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/correct-sentence', requireAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const body = z
      .object({
        sentence: z.string().min(1).max(600),
        jlptCode: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional().default('N5'),
        writingPromptId: z.number().int().positive().optional(),
        grammarId: z.number().int().positive().optional(),
      })
      .parse(req.body);

    const data = await runAiTeacherAssistant({
      userId: req.user!.id,
      plan: req.user!.plan,
      taskType: 'sentence_correction',
      message: body.sentence,
      jlptCode: body.jlptCode,
      writingPromptId: body.writingPromptId,
      grammarId: body.grammarId,
    });
    const quota = await getUserAiQuota(req.user!.id, req.user!.plan);
    res.json({ data, quota });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/teacher-chat', requireAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const body = z
      .object({
        message: z.string().min(1).max(1000),
        jlptCode: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional().default('N5'),
      })
      .parse(req.body);

    const data = await runAiTeacherAssistant({
      userId: req.user!.id,
      plan: req.user!.plan,
      taskType: 'teacher_chat',
      message: body.message,
      jlptCode: body.jlptCode,
    });
    const quota = await getUserAiQuota(req.user!.id, req.user!.plan);
    res.json({ data, quota });
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/history', requireAuth, async (req, res, next) => {
  try {
    const rows = await queryRows(
      `SELECT id, provider, model_name, task_type, jlpt_code, prompt_input, response_json, is_official, created_at
       FROM ai_generations WHERE user_id = ? ORDER BY created_at DESC LIMIT 25`,
      [req.user!.id]
    );
    res.json({ history: rows });
  } catch (err) {
    next(err);
  }
});
