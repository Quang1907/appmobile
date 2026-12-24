import { evaluateSentenceTileOrder } from '@sakura/shared';
import { AppError } from '../../shared/errors/AppError.js';
import { normalizeJlptCode, parseJsonStringArray, parsePagination } from '../../shared/utils/parse.js';
import { recordSkillAttempt } from '../learning/progress.service.js';
import * as sentencesRepo from './sentences.repository.js';
import type {
  CheckSentenceOrderInput,
  ListReadingPassagesQuery,
  ListSentencesQuery,
  ListWritingPromptsQuery,
} from './sentences.types.js';

export async function listSentences(query: ListSentencesQuery) {
  const {
    jlpt,
    grammarId,
    lessonId,
    search,
    tokenizedOnly,
    preferLong,
    minTokens,
    page = '1',
    limit = '30',
  } = query;

  const conds: string[] = ['s.is_official = 1'];
  const params: unknown[] = [];

  const normalizedJlpt = normalizeJlptCode(jlpt);
  if (normalizedJlpt) {
    conds.push('jl.code = ?');
    params.push(normalizedJlpt);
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

  const { page: pg, limit: lim, offset } = parsePagination({ page, limit }, { defaultLimit: 30, maxLimit: 200 });
  const whereSql = conds.join(' AND ');

  const orderSql =
    preferLong === '1' || preferLong === 'true'
      ? 'ORDER BY (SELECT COUNT(*) FROM sentence_words sw WHERE sw.sentence_id = s.id) DESC, jl.sort_order ASC, s.id DESC'
      : 'ORDER BY jl.sort_order ASC, s.id ASC';

  const [total, rows] = await Promise.all([
    sentencesRepo.countApprovedSentences(whereSql, params),
    sentencesRepo.findApprovedSentences(whereSql, orderSql, params, lim, offset),
  ]);

  // Batch fetch tokens in O(N) instead of N+1 queries
  const sentenceIds = rows.map((s) => Number(s.id));
  const allTokens = await sentencesRepo.findTokensBySentenceIds(sentenceIds);
  const tokensBySentence = new Map<number, Array<Record<string, unknown>>>();
  for (const t of allTokens) {
    const sid = Number(t.sentence_id);
    const list = tokensBySentence.get(sid) ?? [];
    list.push({
      token_order: t.token_order,
      surface_ja: t.surface_ja,
      reading_kana: t.reading_kana,
      vocabulary_id: t.vocabulary_id,
      word_type_code: t.word_type_code,
      grammatical_role_vi: t.grammatical_role_vi,
      is_grammar_target: t.is_grammar_target,
    });
    tokensBySentence.set(sid, list);
  }

  const items = rows.map((s) => {
    const sid = Number(s.id);
    return {
      id: sid,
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
      tokens: tokensBySentence.get(sid) ?? [],
    };
  });

  return { total, page: pg, limit: lim, items };
}

export async function listWritingPrompts(query: ListWritingPromptsQuery) {
  const {
    jlpt,
    grammarId,
    lessonId,
    category,
    difficulty,
    search,
    page = '1',
    limit = '60',
  } = query;

  const conds: string[] = ['wp.is_official = 1'];
  const params: unknown[] = [];

  const normalizedJlpt = normalizeJlptCode(jlpt);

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

  const { page: pg, limit: lim, offset } = parsePagination({ page, limit }, { defaultLimit: 60, maxLimit: 200 });
  const whereSql = conds.join(' AND ');

  const [countRow, jlptStatRows, catRows, grammarCatalogRows, rows] =
    await sentencesRepo.findWritingPromptsBundle({
      whereSql,
      whereParams: params,
      normalizedJlpt,
      limit: lim,
      offset,
    });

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

  return {
    total: Number(countRow?.cnt ?? 0),
    totalAll: jlptCounts.ALL,
    page: pg,
    limit: lim,
    jlptCounts,
    categories: catRows.map((c) => ({ category: String(c.category), count: Number(c.cnt ?? 0) })),
    grammarCatalog,
    items,
  };
}

export async function checkSentenceOrder(body: CheckSentenceOrderInput, userId?: number) {
  const sent = await sentencesRepo.findSentenceById(body.sentenceId);
  if (!sent) {
    throw AppError.notFound('Không tìm thấy câu bài tập.');
  }

  const tokenRows = await sentencesRepo.findSentenceSurfaceTokens(body.sentenceId);
  const expectedTokens = tokenRows.map((t) => String(t.surface_ja));
  const evaluation = evaluateSentenceTileOrder(body.selectedTokens, expectedTokens);

  let xpEarned = 0;
  if (userId) {
    const outcome = await recordSkillAttempt({
      userId,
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

  return { evaluation, meaningVi: sent.meaning_vi, xpEarned };
}

export async function listReadingPassages(query: ListReadingPassagesQuery) {
  const jlpt = normalizeJlptCode(query.jlpt);
  const lessonId =
    typeof query.lessonId === 'string' && /^\d+$/.test(query.lessonId)
      ? Number(query.lessonId)
      : null;
  const search = typeof query.search === 'string' ? query.search.trim() : '';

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
    conds.push(
      '(rp.title_ja LIKE ? OR rp.title_vi LIKE ? OR rp.text_ja LIKE ? OR rp.translation_vi LIKE ?)'
    );
    params.push(like, like, like, like);
  }

  const rows = await sentencesRepo.findReadingPassages(conds, params);
  const passageIds = rows.map((p) => Number(p.id));
  const questionsByPassage = new Map<number, Array<Record<string, unknown>>>();

  if (passageIds.length > 0) {
    const allQRows = await sentencesRepo.findReadingPassageQuestions(passageIds);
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

  return { total: passages.length, passages };
}
