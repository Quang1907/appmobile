import { Router } from 'express';
import { z } from 'zod';
import { queryRows } from '../db/pool.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { recordSkillAttempt } from '../services/progressService.js';
import {
  generatePersonalizedExercises,
  getReviewSchedule,
  getTodayReviews,
} from '../services/smartLearningService.js';

export const reviewsRouter = Router();

/**
 * Smart SRS Review Queue:
 * Automatically prioritizes items with high wrong_count / priority_score first!
 * If user's personal queue is still empty, suggests starter items from N5–N1 so the screen is immediately actionable.
 */
reviewsRouter.get('/queue', requireAuth, async (req, res, next) => {
  try {
    const domain = typeof req.query.domain === 'string' && req.query.domain !== 'ALL' ? req.query.domain : null;
    const params: unknown[] = [req.user!.id];
    const domainClause = domain ? 'AND rq.skill_domain = ?' : '';
    if (domain) params.push(domain);

    const rows = await queryRows(
      `SELECT rq.*
       FROM review_queue rq
       WHERE rq.user_id = ? ${domainClause}
       ORDER BY (rq.next_review_at <= NOW()) DESC, rq.priority_score DESC, rq.wrong_count DESC, rq.next_review_at ASC
       LIMIT 30`,
      params
    );

    // Enrich queue items with human-readable prompts from vocabulary / kanji / grammar
    const enriched = await Promise.all(
      rows.map(async (r) => {
        let promptJa = '';
        let promptSub = '';
        let answerVi = '';
        let readingKana = '';

        if (r.skill_domain === 'vocabulary' || r.skill_domain === 'conjugation') {
          const [v] = await queryRows('SELECT kanji, hiragana, romaji, primary_meaning_vi FROM vocabulary WHERE id = ?', [r.item_id]);
          if (v) {
            promptJa = v.kanji || v.hiragana;
            readingKana = v.hiragana;
            promptSub = v.romaji;
            answerVi = v.primary_meaning_vi;
          }
        } else if (r.skill_domain === 'kanji') {
          const [k] = await queryRows('SELECT character_ja, han_viet, meaning_vi FROM kanji WHERE id = ?', [r.item_id]);
          if (k) {
            promptJa = k.character_ja;
            readingKana = k.han_viet;
            promptSub = `Hán Việt: ${k.han_viet}`;
            answerVi = k.meaning_vi;
          }
        } else if (r.skill_domain === 'grammar') {
          const [g] = await queryRows('SELECT title_ja, title_romaji, meaning_vi FROM grammar WHERE id = ?', [r.item_id]);
          if (g) {
            promptJa = g.title_ja;
            readingKana = g.title_romaji;
            promptSub = g.title_romaji;
            answerVi = g.meaning_vi;
          }
        }

        const total = Number(r.correct_count) + Number(r.wrong_count);
        return {
          id: Number(r.id),
          skillDomain: r.skill_domain,
          itemId: Number(r.item_id),
          status: r.status,
          correctCount: Number(r.correct_count),
          wrongCount: Number(r.wrong_count),
          accuracy: total > 0 ? Math.round((Number(r.correct_count) / total) * 100) : 0,
          streak: Number(r.streak),
          confidenceLevel: Number(r.confidence_level),
          intervalDays: Number(r.interval_days),
          priorityScore: Number(r.priority_score),
          isDue: new Date(r.next_review_at).getTime() <= Date.now(),
          nextReviewAt: r.next_review_at,
          promptJa,
          readingKana,
          promptSub,
          answerVi,
        };
      })
    );

    // Also include starter cards if user has < 5 scheduled reviews
    let starterCards: Array<Record<string, unknown>> = [];
    if (enriched.length < 5) {
      const vStarters = await queryRows(
        `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.primary_meaning_vi, jl.code AS jlpt_code
         FROM vocabulary v JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
         WHERE v.id NOT IN (SELECT item_id FROM review_queue WHERE user_id = ? AND skill_domain = 'vocabulary')
         ORDER BY jl.sort_order ASC, v.id ASC LIMIT 8`,
        [req.user!.id]
      );
      starterCards = vStarters.map((v) => ({
        skillDomain: 'vocabulary',
        itemId: Number(v.id),
        status: 'new',
        correctCount: 0,
        wrongCount: 0,
        accuracy: 0,
        streak: 0,
        confidenceLevel: 0,
        intervalDays: 0,
        priorityScore: 90,
        isDue: true,
        promptJa: v.kanji || v.hiragana,
        readingKana: v.hiragana,
        promptSub: `${v.jlpt_code} · ${v.romaji}`,
        answerVi: v.primary_meaning_vi,
      }));
    }

    res.json({
      dueCount: enriched.filter((e) => e.isDue).length,
      queue: enriched,
      starterCards,
    });
  } catch (err) {
    next(err);
  }
});

reviewsRouter.get('/today', requireAuth, async (req, res, next) => {
  try {
    const data = await getTodayReviews(req.user!.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

reviewsRouter.get('/schedule', requireAuth, async (req, res, next) => {
  try {
    const schedule = await getReviewSchedule(req.user!.id);
    res.json(schedule);
  } catch (err) {
    next(err);
  }
});

reviewsRouter.post('/generate', requireAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        rootCauseCode: z.string().max(64).optional(),
        categoryCode: z.string().max(32).optional(),
        limit: z.number().int().min(3).max(12).optional().default(6),
      })
      .parse(req.body ?? {});

    const generated = await generatePersonalizedExercises(req.user!.id, body);
    res.json(generated);
  } catch (err) {
    next(err);
  }
});

reviewsRouter.post('/submit', requireAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        skillDomain: z.enum(['kanji', 'vocabulary', 'grammar', 'conjugation', 'sentence', 'listening', 'speaking', 'reading', 'writing']),
        itemId: z.number().int().positive(),
        quality: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
        durationSeconds: z.number().int().min(1).max(600).optional().default(12),
        responseTimeMs: z.number().int().min(0).max(600000).optional(),
        hintsUsed: z.number().int().min(0).max(20).optional().default(0),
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
          .optional(),
        reviewMode: z
          .enum([
            'recognition',
            'recall',
            'typing',
            'listening',
            'kanji_writing',
            'conjugation',
            'sentence_building',
            'conversation',
            'grammar_application',
          ])
          .optional()
          .default('recall'),
        userAnswer: z.string().max(500).nullable().optional(),
        expectedAnswer: z.string().max(500).nullable().optional(),
        promptJa: z.string().max(400).nullable().optional(),
        isNewContext: z.boolean().optional(),
      })
      .parse(req.body);

    const outcome = await recordSkillAttempt({
      userId: req.user!.id,
      skillDomain: body.skillDomain,
      itemId: body.itemId,
      isCorrect: body.quality >= 3,
      quality: body.quality,
      durationSeconds: body.durationSeconds,
      responseTimeMs: body.responseTimeMs,
      hintsUsed: body.hintsUsed,
      competency: body.competency ?? null,
      reviewMode: body.reviewMode,
      userAnswer: body.userAnswer ?? null,
      expectedAnswer: body.expectedAnswer ?? null,
      promptJa: body.promptJa ?? null,
      isNewContext: body.isNewContext ?? false,
      activityType: 'srs_review',
    });

    res.json({ updated: true, ...outcome });
  } catch (err) {
    next(err);
  }
});

reviewsRouter.get('/flashcards', optionalAuth, async (req, res, next) => {
  try {
    const jlpt =
      typeof req.query.jlpt === 'string' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(req.query.jlpt.toUpperCase())
        ? req.query.jlpt.toUpperCase()
        : null;
    const type = typeof req.query.type === 'string' ? req.query.type : 'vocabulary';
    const limitNum = Math.min(50, Math.max(5, parseInt(String(req.query.limit ?? '25'), 10) || 25));

    if (type === 'kanji') {
      const rows = await queryRows(
        `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.mnemonic_vi, k.stroke_count, jl.code AS jlpt_code
         FROM kanji k JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
         ${jlpt ? 'WHERE jl.code = ?' : ''}
         ORDER BY RAND() LIMIT ?`,
        jlpt ? [jlpt, limitNum] : [limitNum]
      );
      res.json({
        type: 'kanji',
        cards: rows.map((k) => ({
          id: Number(k.id),
          frontJa: k.character_ja,
          reading: k.han_viet,
          backVi: k.meaning_vi,
          hintVi: k.mnemonic_vi,
          badge: `${k.jlpt_code} · ${k.stroke_count} nét`,
        })),
      });
      return;
    }

    const conds: string[] = ['v.is_official = 1'];
    const params: unknown[] = [];

    if (jlpt) {
      conds.push('jl.code = ?');
      params.push(jlpt);
    }
    if (typeof req.query.topic === 'string' && req.query.topic !== 'ALL' && req.query.topic.trim()) {
      conds.push('tp.slug = ?');
      params.push(req.query.topic.trim());
    }
    if (typeof req.query.wordType === 'string' && req.query.wordType !== 'ALL' && req.query.wordType.trim()) {
      conds.push('wt.code = ?');
      params.push(req.query.wordType.trim());
    }
    if (
      typeof req.query.parentCategory === 'string' &&
      ['noun', 'verb', 'adjective', 'other'].includes(req.query.parentCategory)
    ) {
      conds.push('wt.parent_category = ?');
      params.push(req.query.parentCategory);
    }
    if (typeof req.query.verbGroup === 'string' && req.query.verbGroup !== 'ALL' && req.query.verbGroup.trim()) {
      const vg = req.query.verbGroup.trim();
      if (['1', '2', '3'].includes(vg)) {
        conds.push('vg.group_number = ?');
        params.push(Number(vg));
      } else {
        conds.push('vg.code = ?');
        params.push(vg);
      }
    }
    if (
      typeof req.query.transitivity === 'string' &&
      ['transitive', 'intransitive', 'both'].includes(req.query.transitivity)
    ) {
      conds.push('(v.transitivity = ? OR v.transitivity = "both")');
      params.push(req.query.transitivity);
    }
    if (typeof req.query.lessonId === 'string' && /^\d+$/.test(req.query.lessonId)) {
      conds.push('v.lesson_id = ?');
      params.push(Number(req.query.lessonId));
    }

    const rows = await queryRows(
      `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.han_viet, v.primary_meaning_vi, v.primary_meaning_en, v.usage_note_vi,
              jl.code AS jlpt_code, wt.name_vi AS word_type_name_vi, wt.color_hex AS pos_color,
              tp.name_vi AS topic_name_vi, vg.name_vi AS verb_group_name_vi
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN topics tp ON tp.id = v.topic_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       WHERE ${conds.join(' AND ')}
       ORDER BY RAND() LIMIT ?`,
      [...params, limitNum]
    );

    res.json({
      type: 'vocabulary',
      cards: rows.map((v) => ({
        id: Number(v.id),
        frontJa: v.kanji || v.hiragana,
        reading: v.hiragana,
        romaji: v.romaji,
        hanViet: v.han_viet,
        backVi: v.primary_meaning_vi,
        backEn: v.primary_meaning_en,
        hintVi: v.usage_note_vi,
        badge: `${v.jlpt_code} · ${v.word_type_name_vi}${v.topic_name_vi ? ` · ${v.topic_name_vi}` : ''}`,
        posColor: v.pos_color,
      })),
    });
  } catch (err) {
    next(err);
  }
});

reviewsRouter.get('/minigame', async (req, res, next) => {
  try {
    const mode = req.query.mode === 'conjugation' ? 'conjugation' : 'vocab_match';
    if (mode === 'conjugation') {
      const rows = await queryRows(
        `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, vc.form_code, vc.form_name_vi, vc.conjugated_kanji, vc.conjugated_kana
         FROM vocabulary v
         JOIN verb_conjugations vc ON vc.vocabulary_id = v.id
         WHERE vc.form_code IN ('ta', 'te', 'nai', 'potential')
         ORDER BY RAND() LIMIT 12`
      );
      const allConj = rows.map((r) => String(r.conjugated_kanji));
      const rounds = rows.map((r, idx) => {
        const distractors = allConj.filter((c) => c !== r.conjugated_kanji).slice(0, 3);
        const options = [String(r.conjugated_kanji), ...distractors].sort(() => Math.random() - 0.5);
        return {
          roundId: idx + 1,
          vocabularyId: Number(r.id),
          promptJa: r.kanji || r.hiragana,
          promptReading: r.hiragana,
          promptVi: `Chia sang ${r.form_name_vi} (${r.primary_meaning_vi})`,
          correctAnswer: String(r.conjugated_kanji),
          options,
        };
      });
      res.json({ mode, rounds });
      return;
    }

    const rows = await queryRows(
      `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, jl.code AS jlpt_code
       FROM vocabulary v JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       ORDER BY RAND() LIMIT 12`
    );
    const allMeanings = rows.map((r) => String(r.primary_meaning_vi));
    const rounds = rows.map((r, idx) => {
      const distractors = allMeanings.filter((m) => m !== r.primary_meaning_vi).slice(0, 3);
      const options = [String(r.primary_meaning_vi), ...distractors].sort(() => Math.random() - 0.5);
      return {
        roundId: idx + 1,
        vocabularyId: Number(r.id),
        promptJa: r.kanji || r.hiragana,
        promptReading: r.hiragana,
        promptVi: `Chọn nghĩa đúng (${r.jlpt_code})`,
        correctAnswer: String(r.primary_meaning_vi),
        options,
      };
    });
    res.json({ mode, rounds });
  } catch (err) {
    next(err);
  }
});
