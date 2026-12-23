import type { NextFunction, Request, Response } from 'express';
import { vocabularyService } from './vocabulary.service.js';
import type { VocabularyListQuery } from './vocabulary.types.js';

export const vocabularyController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const q = req.query as Record<string, unknown>;
      const query: VocabularyListQuery = {
        jlpt: typeof q.jlpt === 'string' ? q.jlpt : undefined,
        lessonId: typeof q.lessonId === 'string' ? q.lessonId : undefined,
        lessonFrom: typeof q.lessonFrom === 'string' ? q.lessonFrom : undefined,
        lessonTo: typeof q.lessonTo === 'string' ? q.lessonTo : undefined,
        wordType: typeof q.wordType === 'string' ? q.wordType : undefined,
        parentCategory: typeof q.parentCategory === 'string' ? q.parentCategory : undefined,
        verbGroup: typeof q.verbGroup === 'string' ? q.verbGroup : undefined,
        transitivity: typeof q.transitivity === 'string' ? q.transitivity : undefined,
        topic: typeof q.topic === 'string' ? q.topic : undefined,
        kanji: typeof q.kanji === 'string' ? q.kanji : undefined,
        radicalId: typeof q.radicalId === 'string' ? q.radicalId : undefined,
        search: typeof q.search === 'string' ? q.search : undefined,
        studyStatus: typeof q.studyStatus === 'string' ? q.studyStatus : undefined,
        sortBy: typeof q.sortBy === 'string' ? q.sortBy : 'default',
        page: typeof q.page === 'string' ? q.page : '1',
        limit: typeof q.limit === 'string' ? q.limit : '50',
      };
      const result = await vocabularyService.listVocabulary(query, req.user?.id ?? 0);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async taxonomy(req: Request, res: Response, next: NextFunction) {
    try {
      const rawJlpt = typeof req.query.jlpt === 'string' ? req.query.jlpt : 'ALL';
      const result = await vocabularyService.getTaxonomy(rawJlpt, req.user?.id ?? 0);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async detail(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const result = await vocabularyService.getVocabularyDetail(id, req.user?.id ?? null);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
