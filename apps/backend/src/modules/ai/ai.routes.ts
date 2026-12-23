import { Router } from 'express';
import { z } from 'zod';
import { queryRows } from '../../db/pool.js';
import { optionalAuth, requireAuth } from '../../middlewares/auth.middleware.js';
import { aiRateLimiter } from '../../middlewares/security.middleware.js';
import {
  generateGroundedGrammarExamples,
  getUserAiQuota,
  runAiTeacherAssistant,
} from './ai.service.js';
import { getUserReasoningHistory, runFullReasoningAnalysis } from './reasoning.service.js';

export const aiRouter = Router();

const ReasoningInputSchema = z.object({
  sentence: z.string().min(1).max(600),
  previousSentence: z.string().max(600).optional().nullable(),
  nextSentence: z.string().max(600).optional().nullable(),
  situation: z.string().max(300).optional().nullable(),
  jlptTarget: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional(),
});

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

// ============================================================================
// SAKURA AI SEMANTIC REASONING ENGINE (6-Engine 12-Step Pipeline)
// ============================================================================
aiRouter.post('/analyze-sentence', optionalAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const body = ReasoningInputSchema.parse(req.body);
    const data = await runFullReasoningAnalysis(body, {
      userId: req.user?.id ?? null,
      persist: Boolean(req.user?.id),
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/check-grammar', optionalAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const body = ReasoningInputSchema.parse(req.body);
    const full = await runFullReasoningAnalysis(body, { userId: req.user?.id ?? null, persist: false });
    res.json({
      data: {
        originalSentence: full.originalSentence,
        verdict: full.verdict,
        score: full.scores.grammar,
        grammar: full.grammar,
        tokens: full.tokens,
        explanationVi: full.explanationVi,
        processingTimeMs: full.processingTimeMs,
      },
    });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/check-semantics', optionalAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const body = ReasoningInputSchema.parse(req.body);
    const full = await runFullReasoningAnalysis(body, { userId: req.user?.id ?? null, persist: false });
    res.json({
      data: {
        originalSentence: full.originalSentence,
        verdict: full.verdict,
        score: full.scores.semantic,
        semantics: full.semantics,
        context: full.context,
        naturalness: full.naturalness,
        processingTimeMs: full.processingTimeMs,
      },
    });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/suggest-correction', optionalAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const body = ReasoningInputSchema.parse(req.body);
    const full = await runFullReasoningAnalysis(body, { userId: req.user?.id ?? null, persist: false });
    res.json({
      data: {
        originalSentence: full.originalSentence,
        verdict: full.verdict,
        verdictLabelVi: full.verdictLabelVi,
        suggestedCorrections: full.suggestedCorrections,
        comparisonVi: full.comparisonVi,
        explanationVi: full.explanationVi,
        processingTimeMs: full.processingTimeMs,
      },
    });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/generate-exercises', optionalAuth, aiRateLimiter, async (req, res, next) => {
  try {
    const body = ReasoningInputSchema.parse(req.body);
    const full = await runFullReasoningAnalysis(body, { userId: req.user?.id ?? null, persist: false });
    res.json({
      data: {
        originalSentence: full.originalSentence,
        verdict: full.verdict,
        exercises: full.exercises,
        similarExamples: full.similarExamples,
        processingTimeMs: full.processingTimeMs,
      },
    });
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/analysis-history', requireAuth, async (req, res, next) => {
  try {
    const lim = parseInt(String(req.query.limit ?? '25'), 10) || 25;
    const history = await getUserReasoningHistory(req.user!.id, lim);
    res.json({ history });
  } catch (err) {
    next(err);
  }
});
