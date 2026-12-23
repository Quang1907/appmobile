import {
  checkConjugationAnswer,
  conjugateAllForms,
  conjugateWord,
  isLearnableExerciseWord,
  type ConjugationFormCode,
  type VerbGroupCode,
  type WordTypeCode,
} from '@sakura/shared';
import { Router } from 'express';
import { z } from 'zod';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { recordSkillAttempt } from '../learning/progress.service.js';

export const conjugationRouter = Router();

const FormEnum = z.enum([
  'dictionary', 'masu', 'masu_stem', 'masu_negative', 'masu_past', 'masu_past_negative',
  'te', 'ta', 'nai', 'nai_stem', 'nakatta', 'naide', 'nakute', 'potential', 'volitional',
  'polite_volitional', 'imperative', 'prohibitive', 'conditional_ba', 'conditional_tara',
  'passive', 'causative', 'causative_passive', 'noun_no', 'noun_da', 'noun_dewa_nai',
  'noun_datta', 'adj_adverb', 'adj_na_modifier', 'plain_present', 'plain_past', 'plain_negative',
]);

conjugationRouter.get('/drill', async (req, res, next) => {
  try {
    const { jlpt, verbGroup, wordType, transitivity, topic, targetForm = 'ta', limit = '10' } = req.query;
    const form = FormEnum.parse(String(targetForm)) as ConjugationFormCode;
    const conds: string[] = [
      'v.is_official = 1',
      `v.hiragana NOT LIKE '~%' AND v.hiragana NOT LIKE '～%' AND v.hiragana NOT LIKE '〜%'
       AND v.hiragana NOT LIKE '%~' AND v.hiragana NOT LIKE '%～' AND v.hiragana NOT LIKE '%〜'
       AND v.hiragana NOT LIKE '-%' AND v.hiragana NOT LIKE '%-'
       AND v.hiragana NOT LIKE '(%' AND v.hiragana NOT LIKE '（%'
       AND v.hiragana NOT LIKE '%;%' AND v.hiragana NOT LIKE '%；%'
       AND (v.kanji IS NULL OR (
         v.kanji NOT LIKE '~%' AND v.kanji NOT LIKE '～%' AND v.kanji NOT LIKE '〜%'
         AND v.kanji NOT LIKE '%~' AND v.kanji NOT LIKE '%～' AND v.kanji NOT LIKE '%〜'
         AND v.kanji NOT LIKE '-%' AND v.kanji NOT LIKE '%-'
         AND v.kanji NOT LIKE '(%' AND v.kanji NOT LIKE '（%'
       ))`,
    ];
    const params: unknown[] = [];

    const hasExplicitWordType = typeof wordType === 'string' && wordType !== 'ALL' && wordType.trim().length > 0;
    if (hasExplicitWordType) {
      conds.push('wt.code = ?');
      params.push(wordType.trim());
    } else if (form.startsWith('noun_')) {
      conds.push('wt.parent_category = "noun"');
    } else if (form === 'adj_adverb' || form === 'adj_na_modifier') {
      conds.push('wt.parent_category = "adjective"');
    } else {
      conds.push('v.verb_group_id IS NOT NULL');
    }

    if (typeof jlpt === 'string' && jlpt !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(jlpt.toUpperCase())) {
      conds.push('jl.code = ?');
      params.push(jlpt.toUpperCase());
    }
    if (typeof verbGroup === 'string' && ['group1', 'group2', 'group3', '1', '2', '3'].includes(verbGroup)) {
      if (['1', '2', '3'].includes(verbGroup)) {
        conds.push('vg.group_number = ?');
        params.push(Number(verbGroup));
      } else {
        conds.push('vg.code = ?');
        params.push(verbGroup);
      }
    }
    if (typeof transitivity === 'string' && ['transitive', 'intransitive', 'both'].includes(transitivity)) {
      conds.push('(v.transitivity = ? OR v.transitivity = "both")');
      params.push(transitivity);
    }
    if (typeof topic === 'string' && topic !== 'ALL' && topic.trim().length > 0) {
      conds.push('tp.slug = ?');
      params.push(topic.trim());
    }

    const lim = Math.min(30, Math.max(1, parseInt(String(limit), 10) || 10));
    const rows = await queryRows(
      `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.primary_meaning_vi, v.usage_note_vi,
              jl.code AS jlpt_code, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi,
              vg.code AS verb_group_code, vg.group_number AS verb_group_number
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       LEFT JOIN topics tp ON tp.id = v.topic_id
       WHERE ${conds.join(' AND ')}
       ORDER BY RAND()
       LIMIT ?`,
      [...params, lim]
    );

    const drills: Array<Record<string, unknown>> = [];
    for (const r of rows) {
      if (!isLearnableExerciseWord({ kanji: r.kanji, hiragana: String(r.hiragana) })) continue;
      try {
        const expected = conjugateWord(
          {
            id: Number(r.id),
            kanji: r.kanji,
            hiragana: String(r.hiragana),
            wordTypeCode: r.word_type_code as WordTypeCode,
            verbGroupCode: (r.verb_group_code as VerbGroupCode) ?? null,
          },
          form
        );
        drills.push({
          vocabularyId: Number(r.id),
          kanji: r.kanji,
          hiragana: r.hiragana,
          romaji: r.romaji,
          meaningVi: r.primary_meaning_vi,
          jlptCode: r.jlpt_code,
          wordTypeCode: r.word_type_code,
          wordTypeNameVi: r.word_type_name_vi,
          verbGroupCode: r.verb_group_code,
          verbGroupNumber: r.verb_group_number ? Number(r.verb_group_number) : null,
          targetForm: form,
          targetFormNameVi: expected.formNameVi,
          targetFormNameJa: expected.formNameJa,
          hintVi: r.usage_note_vi,
        });
      } catch {
        // Skip irregular/non-conjugatable lexical entries safely
      }
    }

    res.json({ targetForm: form, total: drills.length, drills });
  } catch (err) {
    next(err);
  }
});

conjugationRouter.post('/conjugate', async (req, res, next) => {
  try {
    const body = z
      .object({
        vocabularyId: z.number().int().positive().optional(),
        kanji: z.string().nullable().optional(),
        hiragana: z.string().min(1).optional(),
        wordTypeCode: z.string().optional(),
        verbGroupCode: z.enum(['group1', 'group2', 'group3']).nullable().optional(),
      })
      .parse(req.body);

    if (body.vocabularyId) {
      const row = await queryOne(
        `SELECT v.id, v.kanji, v.hiragana, wt.code AS word_type_code, vg.code AS verb_group_code
         FROM vocabulary v
         JOIN word_types wt ON wt.id = v.word_type_id
         LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
         WHERE v.id = ?`,
        [body.vocabularyId]
      );
      if (!row) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy từ vựng.' });
        return;
      }
      const forms = conjugateAllForms({
        id: Number(row.id),
        kanji: row.kanji,
        hiragana: String(row.hiragana),
        wordTypeCode: row.word_type_code as WordTypeCode,
        verbGroupCode: (row.verb_group_code as VerbGroupCode) ?? null,
      });
      res.json({ forms });
      return;
    }

    if (!body.hiragana || !body.wordTypeCode) {
      res.status(400).json({ error: 'INVALID_INPUT', message: 'Cần cung cấp vocabularyId hoặc (hiragana + wordTypeCode).' });
      return;
    }

    const forms = conjugateAllForms({
      kanji: body.kanji ?? null,
      hiragana: body.hiragana,
      wordTypeCode: body.wordTypeCode as WordTypeCode,
      verbGroupCode: body.verbGroupCode ?? null,
    });
    res.json({ forms });
  } catch (err) {
    next(err);
  }
});

conjugationRouter.post('/check', optionalAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        vocabularyId: z.number().int().positive(),
        targetForm: FormEnum,
        userAnswer: z.string().min(1),
        responseTimeMs: z.number().int().min(0).optional().default(0),
      })
      .parse(req.body);

    const row = await queryOne(
      `SELECT v.id, v.kanji, v.hiragana, v.jlpt_level_id, wt.code AS word_type_code, vg.code AS verb_group_code
       FROM vocabulary v
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       WHERE v.id = ?`,
      [body.vocabularyId]
    );
    if (!row) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy từ vựng.' });
      return;
    }

    const check = checkConjugationAnswer(
      {
        id: Number(row.id),
        kanji: row.kanji,
        hiragana: String(row.hiragana),
        wordTypeCode: row.word_type_code as WordTypeCode,
        verbGroupCode: (row.verb_group_code as VerbGroupCode) ?? null,
      },
      body.targetForm as ConjugationFormCode,
      body.userAnswer
    );

    let xpEarned = 0;
    if (req.user) {
      await executeSql(
        `INSERT INTO quiz_results (user_id, skill_domain, related_entity_id, user_answer, expected_answer, is_correct, score, response_time_ms, feedback_vi)
         VALUES (?, 'conjugation', ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          body.vocabularyId,
          body.userAnswer,
          check.expectedKanji,
          check.isCorrect ? 1 : 0,
          check.isCorrect ? 100 : 0,
          body.responseTimeMs,
          check.explanationVi,
        ]
      );
      const outcome = await recordSkillAttempt({
        userId: req.user.id,
        skillDomain: 'conjugation',
        itemId: body.vocabularyId,
        jlptLevelId: Number(row.jlpt_level_id),
        isCorrect: check.isCorrect,
        quality: check.isCorrect ? 4 : 1,
        activityType: 'conjugation_drill',
        metadata: { targetForm: body.targetForm, errorCategory: check.errorCategory ?? null },
      });
      xpEarned = outcome.xpEarned;
    }

    res.json({ check, xpEarned });
  } catch (err) {
    next(err);
  }
});
