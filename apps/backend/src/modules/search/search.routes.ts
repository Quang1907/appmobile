import { Router } from 'express';
import * as searchController from './search.controller.js';

export const searchRouter = Router();

/**
 * GET /api/search?q=...&scope=all|vocabulary|kanji|grammar|lessons|radicals&jlpt=ALL|N5..N1&limit=20
 * Unified ranked search across Vocabulary, Kanji, Grammar, Lessons, and Radicals.
 */
searchRouter.get('/', searchController.searchAll);

/**
 * POST /api/search/handwriting
 * Recognizes hand-drawn Kanji strokes against all authentic KanjiVG templates in MySQL.
 */
searchRouter.post('/handwriting', searchController.recognizeHandwriting);
