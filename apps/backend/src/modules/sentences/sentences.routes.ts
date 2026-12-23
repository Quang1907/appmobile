import { evaluateSentenceTileOrder } from '@sakura/shared';
import { Router } from 'express';
import { z } from 'zod';
import { queryOne, queryRows } from '../../db/pool.js';
import { optionalAuth } from '../../middlewares/auth.middleware.js';
import { recordSkillAttempt } from '../learning/progress.service.js';

export const sentencesRouter = Router();

sentencesRouter.get('/', async (req, res, next) => {
  try {
    const { jlpt, grammarId, lessonId, search, tokenizedOnly, preferLong, minTokens, page = '1', limit = '30' } = req.query;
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
    if (typeof lessonId === 'string' && /^\d+$/.test(lessonId)) {
      conds.push('s.lesson_id = ?');
      params.push(Number(lessonId));
    }
    if (typeof search === 'string' && search.trim()) {
      const q = `%${search.trim()}%`;
      conds.push('(s.text_ja LIKE ? OR s.reading_kana LIKE ? OR s.meaning_vi LIKE ?)');
      params.push(q, q, q);
    }
    const minTokNum =
      typeof minTokens === 'string' && /^\d+$/.test(minTokens)
        ? Math.max(2, Number(minTokens))
        : tokenizedOnly === '1' || tokenizedOnly === 'true'
          ? 2
          : 0;
    if (minTokNum > 0) {
      conds.push('(SELECT COUNT(*) FROM sentence_words sw WHERE sw.sentence_id = s.id) >= ?');
      params.push(minTokNum);
    }

    const lim = Math.min(200, Math.max(1, parseInt(String(limit), 10) || 30));
    const pg = Math.max(1, parseInt(String(page), 10) || 1);
    const offset = (pg - 1) * lim;
    const whereSql = conds.join(' AND ');

    const countRow = await queryOne(
      `SELECT COUNT(*) AS cnt
       FROM sentences s
       JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
       JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
       WHERE ${whereSql}`,
      params
    );
    const total = Number(countRow?.cnt ?? 0);

    const orderSql =
      preferLong === '1' || preferLong === 'true'
        ? 'ORDER BY (SELECT COUNT(*) FROM sentence_words sw WHERE sw.sentence_id = s.id) DESC, jl.sort_order ASC, s.id DESC'
        : 'ORDER BY jl.sort_order ASC, s.id ASC';

    const rows = await queryRows(
      `SELECT s.*, jl.code AS jlpt_code,
              ls.lesson_number, ls.title_vi AS lesson_title_vi,
              g.title_ja AS grammar_title_ja, g.meaning_vi AS grammar_meaning_vi, g.summary_vi AS grammar_summary_vi
       FROM sentences s
       JOIN sentence_quality_audits sqa ON sqa.sentence_id = s.id AND sqa.validation_status = 'APPROVED'
       JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = s.lesson_id
       LEFT JOIN grammar g ON g.id = s.grammar_id
       WHERE ${whereSql}
       ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, lim, offset]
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
          lessonId: s.lesson_id ? Number(s.lesson_id) : null,
          lessonNumber: s.lesson_number ? Number(s.lesson_number) : null,
          lessonTitleVi: s.lesson_title_vi ? String(s.lesson_title_vi) : null,
          grammarId: s.grammar_id ? Number(s.grammar_id) : null,
          grammarTitleJa: s.grammar_title_ja,
          grammarMeaningVi: s.grammar_meaning_vi,
          grammarSummaryVi: s.grammar_summary_vi ? String(s.grammar_summary_vi) : null,
          tokens,
        };
      })
    );

    res.json({ total, page: pg, limit: lim, items });
  } catch (err) {
    next(err);
  }
});

sentencesRouter.get('/writing-prompts', async (req, res, next) => {
  try {
    const { jlpt, grammarId, lessonId, category, difficulty, search, page = '1', limit = '60' } = req.query;
    const conds: string[] = ['wp.is_official = 1'];
    const params: unknown[] = [];

    const normalizedJlpt =
      typeof jlpt === 'string' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(jlpt.toUpperCase())
        ? jlpt.toUpperCase()
        : null;

    if (normalizedJlpt) {
      conds.push('jl.code = ?');
      params.push(normalizedJlpt);
    }
    if (typeof grammarId === 'string' && /^\d+$/.test(grammarId)) {
      conds.push('wp.grammar_id = ?');
      params.push(Number(grammarId));
    }
    if (typeof lessonId === 'string' && /^\d+$/.test(lessonId)) {
      conds.push('wp.lesson_id = ?');
      params.push(Number(lessonId));
    }
    if (typeof category === 'string' && category !== 'ALL' && category.trim()) {
      conds.push('wp.category = ?');
      params.push(category.trim());
    }
    if (typeof difficulty === 'string' && /^[1-3]$/.test(difficulty)) {
      conds.push('wp.difficulty = ?');
      params.push(Number(difficulty));
    }
    if (typeof search === 'string' && search.trim()) {
      const q = `%${search.trim()}%`;
      conds.push(
        '(wp.topic_vi LIKE ? OR wp.scenario_vi LIKE ? OR wp.target_pattern_ja LIKE ? OR wp.formula_ja LIKE ? OR wp.model_answer_ja LIKE ? OR wp.model_answer_vi LIKE ? OR g.title_ja LIKE ? OR g.meaning_vi LIKE ?)'
      );
      params.push(q, q, q, q, q, q, q, q);
    }

    const lim = Math.min(200, Math.max(1, parseInt(String(limit), 10) || 60));
    const pg = Math.max(1, parseInt(String(page), 10) || 1);
    const offset = (pg - 1) * lim;
    const whereSql = conds.join(' AND ');

    const [countRow, jlptStatRows, catRows, grammarCatalogRows, rows] = await Promise.all([
      queryOne(
        `SELECT COUNT(*) AS cnt
         FROM writing_prompts wp
         JOIN jlpt_levels jl ON jl.id = wp.jlpt_level_id
         LEFT JOIN grammar g ON g.id = wp.grammar_id
         WHERE ${whereSql}`,
        params
      ),
      queryRows(
        `SELECT jl.code AS jlpt_code, COUNT(*) AS cnt
         FROM writing_prompts wp
         JOIN jlpt_levels jl ON jl.id = wp.jlpt_level_id
         WHERE wp.is_official = 1
         GROUP BY jl.code, jl.sort_order
         ORDER BY jl.sort_order ASC`
      ),
      queryRows(
        `SELECT wp.category, COUNT(*) AS cnt
         FROM writing_prompts wp
         JOIN jlpt_levels jl ON jl.id = wp.jlpt_level_id
         WHERE wp.is_official = 1 ${normalizedJlpt ? 'AND jl.code = ?' : ''}
         GROUP BY wp.category
         ORDER BY cnt DESC`,
        normalizedJlpt ? [normalizedJlpt] : []
      ),
      queryRows(
        `SELECT g.id, g.slug, g.title_ja, g.meaning_vi, jl.code AS jlpt_code,
                g.lesson_id, l.lesson_number, l.code AS lesson_code,
                (SELECT gp.formula_ja FROM grammar_patterns gp WHERE gp.grammar_id = g.id ORDER BY gp.pattern_order ASC LIMIT 1) AS formula_ja,
                COUNT(wp.id) AS prompt_count
         FROM grammar g
         JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
         LEFT JOIN lessons l ON l.id = g.lesson_id
         LEFT JOIN writing_prompts wp ON wp.grammar_id = g.id AND wp.is_official = 1
         WHERE g.is_official = 1 ${normalizedJlpt ? 'AND jl.code = ?' : ''}
         GROUP BY g.id, g.slug, g.title_ja, g.meaning_vi, jl.code, jl.sort_order, g.lesson_id, l.lesson_number, l.code, g.sort_order
         HAVING prompt_count > 0
         ORDER BY jl.sort_order ASC, COALESCE(l.lesson_number, 999) ASC, g.sort_order ASC, g.id ASC`,
        normalizedJlpt ? [normalizedJlpt] : []
      ),
      queryRows(
        `SELECT wp.*, jl.code AS jlpt_code,
                l.lesson_number, l.code AS lesson_code,
                g.slug AS grammar_slug, g.title_ja AS grammar_title_ja, g.meaning_vi AS grammar_meaning_vi
         FROM writing_prompts wp
         JOIN jlpt_levels jl ON jl.id = wp.jlpt_level_id
         LEFT JOIN lessons l ON l.id = wp.lesson_id
         LEFT JOIN grammar g ON g.id = wp.grammar_id
         WHERE ${whereSql}
         ORDER BY jl.sort_order ASC, COALESCE(l.lesson_number, 999) ASC, wp.grammar_id ASC, wp.difficulty ASC, wp.id ASC
         LIMIT ? OFFSET ?`,
        [...params, lim, offset]
      ),
    ]);

    const jlptCounts: Record<string, number> = { ALL: 0, N5: 0, N4: 0, N3: 0, N2: 0, N1: 0 };
    for (const r of jlptStatRows) {
      const code = String(r.jlpt_code);
      const cnt = Number(r.cnt ?? 0);
      jlptCounts[code] = cnt;
      jlptCounts.ALL += cnt;
    }

    const items = rows.map((r) => {
      let rawVocab: unknown = r.suggested_vocab_json;
      if (typeof rawVocab === 'string') {
        try {
          rawVocab = JSON.parse(rawVocab);
        } catch {
          rawVocab = [];
        }
      }
      const suggestedVocab = Array.isArray(rawVocab)
        ? rawVocab
            .map((v: unknown) => {
              if (typeof v === 'string') return { jp: v, kana: '', vi: '' };
              if (v && typeof v === 'object') {
                const obj = v as Record<string, unknown>;
                return {
                  jp: String(obj.jp ?? obj.ja ?? obj.word ?? ''),
                  kana: String(obj.kana ?? obj.reading ?? ''),
                  vi: String(obj.vi ?? obj.meaningVi ?? obj.meaning ?? ''),
                };
              }
              return null;
            })
            .filter((v): v is { jp: string; kana: string; vi: string } => Boolean(v && v.jp))
        : [];

      return {
        id: Number(r.id),
        slug: String(r.slug),
        jlptCode: String(r.jlpt_code),
        lessonId: r.lesson_id ? Number(r.lesson_id) : null,
        lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
        lessonCode: r.lesson_code ? String(r.lesson_code) : null,
        grammarId: r.grammar_id ? Number(r.grammar_id) : null,
        grammarSlug: r.grammar_slug ? String(r.grammar_slug) : null,
        grammarTitleJa: r.grammar_title_ja ? String(r.grammar_title_ja) : String(r.target_pattern_ja),
        grammarMeaningVi: r.grammar_meaning_vi ? String(r.grammar_meaning_vi) : '',
        category: String(r.category),
        difficulty: Number(r.difficulty ?? 1),
        topicVi: String(r.topic_vi),
        scenarioVi: r.scenario_vi ? String(r.scenario_vi) : null,
        targetPatternJa: String(r.target_pattern_ja),
        formulaJa: String(r.formula_ja),
        hintStarterJa: String(r.hint_starter_ja),
        suggestedVocab,
        modelAnswerJa: String(r.model_answer_ja),
        modelAnswerKana: String(r.model_answer_kana),
        modelAnswerVi: String(r.model_answer_vi),
        commonMistakeJa: r.common_mistake_ja ? String(r.common_mistake_ja) : null,
        mistakeExplanationVi: r.mistake_explanation_vi ? String(r.mistake_explanation_vi) : null,
      };
    });

    const grammarCatalog = grammarCatalogRows.map((g) => ({
      id: Number(g.id),
      slug: String(g.slug),
      titleJa: String(g.title_ja),
      meaningVi: String(g.meaning_vi),
      jlptCode: String(g.jlpt_code),
      lessonId: g.lesson_id ? Number(g.lesson_id) : null,
      lessonNumber: g.lesson_number ? Number(g.lesson_number) : null,
      lessonCode: g.lesson_code ? String(g.lesson_code) : null,
      formulaJa: g.formula_ja ? String(g.formula_ja) : String(g.title_ja),
      promptCount: Number(g.prompt_count ?? 0),
    }));

    res.json({
      total: Number(countRow?.cnt ?? 0),
      totalAll: jlptCounts.ALL,
      page: pg,
      limit: lim,
      jlptCounts,
      categories: catRows.map((c) => ({ category: String(c.category), count: Number(c.cnt ?? 0) })),
      grammarCatalog,
      items,
    });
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

function parseJsonStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      return [];
    }
  }
  return [];
}

sentencesRouter.get('/reading-passages', async (req, res, next) => {
  try {
    const jlpt =
      typeof req.query.jlpt === 'string' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(req.query.jlpt.toUpperCase())
        ? req.query.jlpt.toUpperCase()
        : null;
    const lessonId =
      typeof req.query.lessonId === 'string' && /^\d+$/.test(req.query.lessonId)
        ? Number(req.query.lessonId)
        : null;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const params: unknown[] = [];
    const conds: string[] = ['rp.is_official = 1'];
    if (jlpt) {
      conds.push('jl.code = ?');
      params.push(jlpt);
    }
    if (lessonId) {
      conds.push('rp.lesson_id = ?');
      params.push(lessonId);
    }
    if (search) {
      const like = `%${search}%`;
      conds.push('(rp.title_ja LIKE ? OR rp.title_vi LIKE ? OR rp.text_ja LIKE ? OR rp.translation_vi LIKE ?)');
      params.push(like, like, like, like);
    }

    const rows = await queryRows(
      `SELECT rp.id, rp.slug, jl.code AS jlpt_code, rp.lesson_id,
              ls.code AS lesson_code, ls.lesson_number, ls.title_vi AS lesson_title_vi,
              rp.title_ja, rp.title_vi, rp.text_ja, rp.reading_kana, rp.translation_vi
       FROM reading_passages rp
       JOIN jlpt_levels jl ON jl.id = rp.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = rp.lesson_id
       WHERE ${conds.join(' AND ')}
       ORDER BY jl.sort_order ASC, COALESCE(ls.lesson_number, 999) ASC, rp.sort_order ASC, rp.id ASC`,
      params
    );

    const passageIds = rows.map((p) => Number(p.id));
    const questionsByPassage = new Map<number, Array<Record<string, unknown>>>();
    if (passageIds.length > 0) {
      const allQRows = await queryRows(
        `SELECT id, passage_id, question_order, question_ja, question_kana, question_vi,
                options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
         FROM reading_passage_questions
         WHERE passage_id IN (${passageIds.map(() => '?').join(',')})
         ORDER BY passage_id ASC, question_order ASC, id ASC`,
        passageIds
      );
      for (const q of allQRows) {
        const pid = Number(q.passage_id);
        const list = questionsByPassage.get(pid) ?? [];
        const optionsVi = parseJsonStringArray(q.options_json);
        const optionsJa = parseJsonStringArray(q.options_ja_json);
        const optionsKana = parseJsonStringArray(q.options_kana_json);
        list.push({
          id: Number(q.id),
          questionOrder: Number(q.question_order),
          questionJa: q.question_ja ? String(q.question_ja) : String(q.question_vi),
          questionKana: q.question_kana ? String(q.question_kana) : null,
          questionVi: String(q.question_vi),
          optionsJa: optionsJa.length > 0 ? optionsJa : optionsVi,
          optionsKana,
          optionsVi,
          options: optionsJa.length > 0 ? optionsJa : optionsVi,
          correctIndex: Number(q.correct_index),
          explanationVi: String(q.explanation_vi),
        });
        questionsByPassage.set(pid, list);
      }
    }

    const passages = rows.map((p) => {
      const pid = Number(p.id);
      return {
        id: pid,
        slug: String(p.slug),
        jlptCode: String(p.jlpt_code),
        lessonId: p.lesson_id ? Number(p.lesson_id) : null,
        lessonCode: p.lesson_code ? String(p.lesson_code) : null,
        lessonNumber: p.lesson_number ? Number(p.lesson_number) : null,
        lessonTitleVi: p.lesson_title_vi ? String(p.lesson_title_vi) : null,
        titleJa: String(p.title_ja),
        titleVi: String(p.title_vi),
        textJa: String(p.text_ja),
        readingKana: String(p.reading_kana),
        translationVi: String(p.translation_vi),
        questions: questionsByPassage.get(pid) ?? [],
      };
    });

    res.json({ total: passages.length, passages });
  } catch (err) {
    next(err);
  }
});
