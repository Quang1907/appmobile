import type { NextFunction, Request, Response } from 'express';
import { parsePagination } from '../../shared/utils/parse.js';
import { grammarService } from './grammar.service.js';
import {
  CheckGrammarExerciseSchema,
  GenerateGrammarSentenceSchema,
} from './grammar.types.js';

export const grammarController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const q = req.query as Record<string, unknown>;
      const result = await grammarService.listGrammar(
        {
          jlpt: typeof q.jlpt === 'string' ? q.jlpt : undefined,
          lessonId: typeof q.lessonId === 'string' ? q.lessonId : undefined,
          search: typeof q.search === 'string' ? q.search : undefined,
        },
        req.user?.id ?? 0
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async detail(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await grammarService.getGrammarDetail(
        Number(req.params.id),
        req.user?.id ?? null
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async compatibleVocabulary(req: Request, res: Response, next: NextFunction) {
    try {
      const q = req.query as Record<string, unknown>;
      const { page, limit } = parsePagination(q, { defaultLimit: 120, maxLimit: 250 });
      const sortRaw = typeof q.sort === 'string' ? q.sort : 'default';
      const sort =
        sortRaw === 'kanji' || sortRaw === 'lesson' || sortRaw === 'jlpt' ? sortRaw : 'default';

      const result = await grammarService.getCompatibleVocabulary(Number(req.params.id), {
        jlpt: typeof q.jlpt === 'string' ? q.jlpt.toUpperCase() : undefined,
        lessonId:
          typeof q.lessonId === 'string' && /^\d+$/.test(q.lessonId)
            ? Number(q.lessonId)
            : undefined,
        lessonFrom:
          typeof q.lessonFrom === 'string' && /^\d+$/.test(q.lessonFrom)
            ? Number(q.lessonFrom)
            : undefined,
        lessonTo:
          typeof q.lessonTo === 'string' && /^\d+$/.test(q.lessonTo)
            ? Number(q.lessonTo)
            : undefined,
        search: typeof q.search === 'string' ? q.search.trim() : undefined,
        sort,
        page,
        limit,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async examples(req: Request, res: Response, next: NextFunction) {
    try {
      const vocabularyId =
        typeof req.query.vocabularyId === 'string' && /^\d+$/.test(req.query.vocabularyId)
          ? Number(req.query.vocabularyId)
          : undefined;
      const result = await grammarService.getVerifiedExamples(Number(req.params.id), vocabularyId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async checkExercise(req: Request, res: Response, next: NextFunction) {
    try {
      const body = CheckGrammarExerciseSchema.parse(req.body);
      const result = await grammarService.checkExercise(
        Number(req.params.id),
        body,
        req.user?.id ?? null
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async generateSentence(req: Request, res: Response, next: NextFunction) {
    try {
      const body = GenerateGrammarSentenceSchema.parse(req.body);
      const result = await grammarService.generateAiSentence(Number(req.params.id), body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
