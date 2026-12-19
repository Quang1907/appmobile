import { evaluateSentenceTileOrder } from '@sakura/shared';
import { Router } from 'express';
import { z } from 'zod';
import { queryOne, queryRows } from '../db/pool.js';
import { optionalAuth } from '../middleware/auth.js';
import { recordSkillAttempt } from '../services/progressService.js';

export const sentencesRouter = Router();

sentencesRouter.get('/', async (req, res, next) => {
  try {
    const { jlpt, grammarId, limit = '30' } = req.query;
    const conds: string[] = ['s.is_official = 1'];
    const params: unknown[] = [];

    if (typeof jlpt === 'string' && jlpt !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(jlpt.toUpperCase())) {
      conds.push('jl.code = ?');
      params.push(jlpt.toUpperCase());
    }
    if (typeof grammarId === 'string' && /^\d+$/.test(grammarId)) {
      conds.push('s.grammar_id = ?');
      params.push(Number(grammarId));
    }

    const lim = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 30));
    const rows = await queryRows(
      `SELECT s.*, jl.code AS jlpt_code, g.title_ja AS grammar_title_ja, g.meaning_vi AS grammar_meaning_vi
       FROM sentences s
       JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
       LEFT JOIN grammar g ON g.id = s.grammar_id
       WHERE ${conds.join(' AND ')}
       ORDER BY jl.sort_order ASC, s.id ASC
       LIMIT ?`,
      [...params, lim]
    );

    const items = await Promise.all(
      rows.map(async (s) => {
        const tokens = await queryRows(
          'SELECT token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target FROM sentence_words WHERE sentence_id = ? ORDER BY token_order ASC',
          [s.id]
        );
        return {
          id: Number(s.id),
          textJa: s.text_ja,
          readingKana: s.reading_kana,
          romaji: s.romaji,
          meaningVi: s.meaning_vi,
          meaningEn: s.meaning_en,
          jlptCode: s.jlpt_code,
          grammarId: s.grammar_id ? Number(s.grammar_id) : null,
          grammarTitleJa: s.grammar_title_ja,
          grammarMeaningVi: s.grammar_meaning_vi,
          tokens,
        };
      })
    );

    res.json({ total: items.length, items });
  } catch (err) {
    next(err);
  }
});

sentencesRouter.post('/check-order', optionalAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        sentenceId: z.number().int().positive(),
        selectedTokens: z.array(z.string().min(1)).min(1),
      })
      .parse(req.body);

    const sent = await queryOne('SELECT id, jlpt_level_id, text_ja, meaning_vi FROM sentences WHERE id = ?', [body.sentenceId]);
    if (!sent) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy câu bài tập.' });
      return;
    }

    const tokenRows = await queryRows(
      'SELECT surface_ja FROM sentence_words WHERE sentence_id = ? ORDER BY token_order ASC',
      [body.sentenceId]
    );
    const expectedTokens = tokenRows.map((t) => String(t.surface_ja));
    const evaluation = evaluateSentenceTileOrder(body.selectedTokens, expectedTokens);

    let xpEarned = 0;
    if (req.user) {
      const outcome = await recordSkillAttempt({
        userId: req.user.id,
        skillDomain: 'sentence',
        itemId: body.sentenceId,
        jlptLevelId: Number(sent.jlpt_level_id),
        isCorrect: evaluation.isCorrect,
        quality: evaluation.isCorrect ? 5 : 1,
        activityType: 'sentence_builder',
        metadata: { assembled: evaluation.assembledJa },
      });
      xpEarned = outcome.xpEarned;
    }

    res.json({ evaluation, meaningVi: sent.meaning_vi, xpEarned });
  } catch (err) {
    next(err);
  }
});

sentencesRouter.get('/reading-passages', async (req, res, next) => {
  try {
    const jlpt =
      typeof req.query.jlpt === 'string' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(req.query.jlpt.toUpperCase())
        ? req.query.jlpt.toUpperCase()
        : null;

    const params: unknown[] = [];
    const conds: string[] = ['rp.is_official = 1'];
    if (jlpt) {
      conds.push('jl.code = ?');
      params.push(jlpt);
    }

    const rows = await queryRows(
      `SELECT rp.id, rp.slug, jl.code AS jlpt_code, rp.title_ja, rp.title_vi,
              rp.text_ja, rp.reading_kana, rp.translation_vi
       FROM reading_passages rp
       JOIN jlpt_levels jl ON jl.id = rp.jlpt_level_id
       WHERE ${conds.join(' AND ')}
       ORDER BY jl.sort_order ASC, rp.sort_order ASC, rp.id ASC`,
      params
    );

    const passages = await Promise.all(
      rows.map(async (p) => {
        const qRows = await queryRows(
          `SELECT id, question_order, question_vi, options_json, correct_index, explanation_vi
           FROM reading_passage_questions
           WHERE passage_id = ?
           ORDER BY question_order ASC, id ASC`,
          [p.id]
        );
        return {
          id: Number(p.id),
          slug: String(p.slug),
          jlptCode: String(p.jlpt_code),
          titleJa: String(p.title_ja),
          titleVi: String(p.title_vi),
          textJa: String(p.text_ja),
          readingKana: String(p.reading_kana),
          translationVi: String(p.translation_vi),
          questions: qRows.map((q) => {
            let options: string[] = [];
            if (Array.isArray(q.options_json)) {
              options = q.options_json.map(String);
            } else if (typeof q.options_json === 'string') {
              try {
                const parsed = JSON.parse(q.options_json);
                if (Array.isArray(parsed)) options = parsed.map(String);
              } catch {
                options = [];
              }
            }
            return {
              id: Number(q.id),
              questionVi: String(q.question_vi),
              options,
              correctIndex: Number(q.correct_index),
              explanationVi: String(q.explanation_vi),
            };
          }),
        };
      })
    );

    res.json({ passages });
  } catch (err) {
    next(err);
  }
});
