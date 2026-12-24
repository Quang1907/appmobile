import {
  checkConjugationAnswer,
  conjugateAllForms,
  conjugateWord,
  isLearnableExerciseWord,
  type ConjugationFormCode,
  type VerbGroupCode,
  type WordTypeCode,
} from '@sakura/shared';
import { AppError } from '../../shared/errors/AppError.js';
import { recordSkillAttempt } from '../learning/progress.service.js';
import { conjugationRepository } from './conjugation.repository.js';
import {
  ConjugationFormEnum,
  type CheckConjugationSchema,
  type ConjugateRequestSchema,
  type ConjugationDrillQuery,
} from './conjugation.types.js';
import type { z } from 'zod';

export const conjugationService = {
  async getDrills(query: ConjugationDrillQuery) {
    const form = ConjugationFormEnum.parse(query.targetForm) as ConjugationFormCode;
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

    if (query.wordType && query.wordType !== 'ALL' && query.wordType.trim().length > 0) {
      conds.push('wt.code = ?');
      params.push(query.wordType.trim());
    } else if (form.startsWith('noun_')) {
      conds.push('wt.parent_category = "noun"');
    } else if (form === 'adj_adverb' || form === 'adj_na_modifier') {
      conds.push('wt.parent_category = "adjective"');
    } else {
      conds.push('v.verb_group_id IS NOT NULL');
    }

    if (query.jlpt && query.jlpt !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(query.jlpt.toUpperCase())) {
      conds.push('jl.code = ?');
      params.push(query.jlpt.toUpperCase());
    }
    if (query.verbGroup && ['group1', 'group2', 'group3', '1', '2', '3'].includes(query.verbGroup)) {
      if (['1', '2', '3'].includes(query.verbGroup)) {
        conds.push('vg.group_number = ?');
        params.push(Number(query.verbGroup));
      } else {
        conds.push('vg.code = ?');
        params.push(query.verbGroup);
      }
    }
    if (query.transitivity && ['transitive', 'intransitive', 'both'].includes(query.transitivity)) {
      conds.push('(v.transitivity = ? OR v.transitivity = "both")');
      params.push(query.transitivity);
    }
    if (query.topic && query.topic !== 'ALL' && query.topic.trim().length > 0) {
      conds.push('tp.slug = ?');
      params.push(query.topic.trim());
    }

    const rows = await conjugationRepository.findDrillCandidates(conds.join(' AND '), params, query.limit);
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

    return { targetForm: form, total: drills.length, drills };
  },

  async conjugate(body: z.infer<typeof ConjugateRequestSchema>) {
    if (body.vocabularyId) {
      const row = await conjugationRepository.findVocabForConjugation(body.vocabularyId);
      if (!row) throw AppError.notFound('Không tìm thấy từ vựng.');
      const forms = conjugateAllForms({
        id: Number(row.id),
        kanji: row.kanji,
        hiragana: String(row.hiragana),
        wordTypeCode: row.word_type_code as WordTypeCode,
        verbGroupCode: (row.verb_group_code as VerbGroupCode) ?? null,
      });
      return { forms };
    }

    if (!body.hiragana || !body.wordTypeCode) {
      throw AppError.badRequest('INVALID_INPUT', 'Cần cung cấp vocabularyId hoặc (hiragana + wordTypeCode).');
    }

    const forms = conjugateAllForms({
      kanji: body.kanji ?? null,
      hiragana: body.hiragana,
      wordTypeCode: body.wordTypeCode as WordTypeCode,
      verbGroupCode: body.verbGroupCode ?? null,
    });
    return { forms };
  },

  async check(body: z.infer<typeof CheckConjugationSchema>, userId: number | null) {
    const row = await conjugationRepository.findVocabForConjugation(body.vocabularyId);
    if (!row) throw AppError.notFound('Không tìm thấy từ vựng.');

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
    if (userId) {
      await conjugationRepository.insertQuizResult({
        userId,
        vocabularyId: body.vocabularyId,
        userAnswer: body.userAnswer,
        expectedAnswer: check.expectedKanji,
        isCorrect: check.isCorrect,
        responseTimeMs: body.responseTimeMs,
        feedbackVi: check.explanationVi,
      });
      const outcome = await recordSkillAttempt({
        userId,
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

    return { check, xpEarned };
  },
};
