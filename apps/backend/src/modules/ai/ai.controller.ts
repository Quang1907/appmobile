import type { NextFunction, Request, Response } from 'express';
import { aiRepository } from './ai.repository.js';
import {
  generateGroundedGrammarExamples,
  getUserAiQuota,
  runAiTeacherAssistant,
} from './ai.service.js';
import {
  CorrectSentenceSchema,
  ExplainSentenceSchema,
  GenerateExampleSchema,
  ReasoningInputSchema,
  TeacherChatSchema,
} from './ai.types.js';
import { getUserReasoningHistory, runFullReasoningAnalysis } from './reasoning.service.js';

export const aiController = {
  async quota(req: Request, res: Response, next: NextFunction) {
    try {
      const quota = await getUserAiQuota(req.user!.id, req.user!.plan);
      res.json({ quota });
    } catch (err) {
      next(err);
    }
  },

  async generateExample(req: Request, res: Response, next: NextFunction) {
    try {
      const body = GenerateExampleSchema.parse(req.body);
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
  },

  async explainSentence(req: Request, res: Response, next: NextFunction) {
    try {
      const body = ExplainSentenceSchema.parse(req.body);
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
  },

  async correctSentence(req: Request, res: Response, next: NextFunction) {
    try {
      const body = CorrectSentenceSchema.parse(req.body);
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
  },

  async teacherChat(req: Request, res: Response, next: NextFunction) {
    try {
      const body = TeacherChatSchema.parse(req.body);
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
  },

  async history(req: Request, res: Response, next: NextFunction) {
    try {
      const rows = await aiRepository.findUserGenerationHistory(req.user!.id);
      res.json({ history: rows });
    } catch (err) {
      next(err);
    }
  },

  async analyzeSentence(req: Request, res: Response, next: NextFunction) {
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
  },

  async checkGrammar(req: Request, res: Response, next: NextFunction) {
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
  },

  async checkSemantics(req: Request, res: Response, next: NextFunction) {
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
  },

  async suggestCorrection(req: Request, res: Response, next: NextFunction) {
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
  },

  async generateExercises(req: Request, res: Response, next: NextFunction) {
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
  },

  async analysisHistory(req: Request, res: Response, next: NextFunction) {
    try {
      const lim = parseInt(String(req.query.limit ?? '25'), 10) || 25;
      const history = await getUserReasoningHistory(req.user!.id, lim);
      res.json({ history });
    } catch (err) {
      next(err);
    }
  },
};
