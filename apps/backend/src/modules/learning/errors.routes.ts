import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { analyzeAndRecordError } from './smartLearning.service.js';

export const errorsRouter = Router();

const AnalyzeErrorSchema = z.object({
  moduleType: z
    .enum([
      'kanji',
      'vocabulary',
      'grammar',
      'sentence_pattern',
      'sentence_building',
      'verb_conjugation',
      'listening',
      'reading',
      'writing',
      'speaking',
      'conversation',
      'flashcards',
      'quiz',
      'ai_teacher',
      'jlpt_mock_test',
    ])
    .default('grammar'),
  skillDomain: z.enum([
    'kanji',
    'vocabulary',
    'grammar',
    'conjugation',
    'sentence',
    'listening',
    'speaking',
    'reading',
    'writing',
  ]),
  competency: z
    .enum([
      'kanji_recognition',
      'kanji_writing',
      'vocab_recognition',
      'vocab_recall',
      'grammar_understanding',
      'grammar_application',
      'conjugation',
      'sentence_construction',
      'listening_comprehension',
      'reading_comprehension',
      'speaking_ability',
    ])
    .nullable()
    .optional(),
  knowledgeId: z.number().int().positive().nullable().optional(),
  jlptCode: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).nullable().optional(),
  promptJa: z.string().max(400).nullable().optional(),
  userAnswer: z.string().max(600).nullable().optional(),
  expectedAnswer: z.string().max(600).nullable().optional(),
  contextSentence: z.string().max(600).nullable().optional(),
  errorHintVi: z.string().max(800).nullable().optional(),
  mistakeType: z.string().max(80).nullable().optional(),
});

errorsRouter.post('/analyze', requireAuth, async (req, res, next) => {
  try {
    const body = AnalyzeErrorSchema.parse(req.body);
    const outcome = await analyzeAndRecordError({
      userId: req.user!.id,
      ...body,
    });
    res.json(outcome);
  } catch (err) {
    next(err);
  }
});
