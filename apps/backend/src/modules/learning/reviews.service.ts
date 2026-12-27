import { recordSkillAttempt } from './progress.service.js';
import * as reviewsRepo from './reviews.repository.js';
import type {
  FlashcardsQuery,
  GenerateReviewExercisesInput,
  MinigameMode,
  MinigameQuery,
  MinigameSection,
  SubmitReviewInput,
} from './reviews.types.js';
import {
  generatePersonalizedExercises,
  getReviewSchedule,
  getTodayReviews,
} from './smartLearning.service.js';

export async function getReviewQueue(userId: number, domain: string | null) {
  const rows = await reviewsRepo.findReviewQueueRows(userId, domain);

  const vocabIds: number[] = [];
  const kanjiIds: number[] = [];
  const grammarIds: number[] = [];

  for (const r of rows) {
    const id = Number(r.item_id);
    if (r.skill_domain === 'vocabulary' || r.skill_domain === 'conjugation') {
      vocabIds.push(id);
    } else if (r.skill_domain === 'kanji') {
      kanjiIds.push(id);
    } else if (r.skill_domain === 'grammar') {
      grammarIds.push(id);
    }
  }

  const [vocabRows, kanjiRows, grammarRows] = await Promise.all([
    reviewsRepo.findVocabularyPromptsByIds([...new Set(vocabIds)]),
    reviewsRepo.findKanjiPromptsByIds([...new Set(kanjiIds)]),
    reviewsRepo.findGrammarPromptsByIds([...new Set(grammarIds)]),
  ]);

  const vocabMap = new Map(vocabRows.map((v) => [Number(v.id), v]));
  const kanjiMap = new Map(kanjiRows.map((k) => [Number(k.id), k]));
  const grammarMap = new Map(grammarRows.map((g) => [Number(g.id), g]));

  const enriched = rows.map((r) => {
    const itemId = Number(r.item_id);
    let promptJa = '';
    let promptSub = '';
    let answerVi = '';
    let readingKana = '';

    if (r.skill_domain === 'vocabulary' || r.skill_domain === 'conjugation') {
      const v = vocabMap.get(itemId);
      if (v) {
        promptJa = String(v.kanji || v.hiragana);
        readingKana = String(v.hiragana);
        promptSub = String(v.romaji);
        answerVi = String(v.primary_meaning_vi);
      }
    } else if (r.skill_domain === 'kanji') {
      const k = kanjiMap.get(itemId);
      if (k) {
        promptJa = String(k.character_ja);
        readingKana = String(k.han_viet);
        promptSub = `Hán Việt: ${k.han_viet}`;
        answerVi = String(k.meaning_vi);
      }
    } else if (r.skill_domain === 'grammar') {
      const g = grammarMap.get(itemId);
      if (g) {
        promptJa = String(g.title_ja);
        readingKana = String(g.title_romaji);
        promptSub = String(g.title_romaji);
        answerVi = String(g.meaning_vi);
      }
    }

    const total = Number(r.correct_count) + Number(r.wrong_count);
    return {
      id: Number(r.id),
      skillDomain: r.skill_domain,
      itemId,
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
  });

  let starterCards: Array<Record<string, unknown>> = [];
  if (enriched.length < 5) {
    const vStarters = await reviewsRepo.findStarterVocabularyCards(userId);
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

  return {
    dueCount: enriched.filter((e) => e.isDue).length,
    queue: enriched,
    starterCards,
  };
}

export async function getTodayReviewBundle(userId: number) {
  return getTodayReviews(userId);
}

export async function getUserReviewSchedule(userId: number) {
  return getReviewSchedule(userId);
}

export async function generateExercises(userId: number, body: GenerateReviewExercisesInput) {
  return generatePersonalizedExercises(userId, body);
}

export async function submitReview(userId: number, body: SubmitReviewInput) {
  const outcome = await recordSkillAttempt({
    userId,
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

  return { updated: true, ...outcome };
}

export async function getFlashcards(query: FlashcardsQuery) {
  const jlpt =
    typeof query.jlpt === 'string' &&
    ['N5', 'N4', 'N3', 'N2', 'N1'].includes(query.jlpt.toUpperCase())
      ? query.jlpt.toUpperCase()
      : null;
  const type = typeof query.type === 'string' ? query.type : 'vocabulary';
  const rawLimit = String(query.limit ?? '25').trim().toUpperCase();
  const limitNum =
    rawLimit === 'ALL'
      ? 2000
      : Math.min(1000, Math.max(1, parseInt(rawLimit, 10) || 25));

  if (type === 'grammar') {
    const lessonId =
      typeof query.lessonId === 'string' && /^\d+$/.test(query.lessonId)
        ? Number(query.lessonId)
        : null;
    const rows = await reviewsRepo.findGrammarFlashcards(jlpt, lessonId, limitNum);
    return {
      type: 'grammar',
      cards: rows.map((g) => ({
        id: Number(g.id),
        frontJa: String(g.title_ja),
        reading: String(g.formula_ja || g.title_romaji || ''),
        romaji: g.title_romaji ? String(g.title_romaji) : undefined,
        backVi: String(g.meaning_vi),
        hintVi: g.summary_vi ? String(g.summary_vi) : null,
        exampleJa: g.example_ja ? String(g.example_ja) : null,
        exampleKana: g.example_kana ? String(g.example_kana) : null,
        exampleVi: g.example_vi ? String(g.example_vi) : null,
        badge: `${g.jlpt_code}${g.lesson_number ? ` · Bài ${g.lesson_number}` : ''} · Ngữ pháp`,
      })),
    };
  }

  if (type === 'kanji') {
    const lessonId =
      typeof query.lessonId === 'string' && /^\d+$/.test(query.lessonId)
        ? Number(query.lessonId)
        : null;
    const rows = await reviewsRepo.findRandomKanjiFlashcards(jlpt, lessonId, limitNum);
    return {
      type: 'kanji',
      cards: rows.map((k) => ({
        id: Number(k.id),
        frontJa: k.character_ja,
        reading: k.han_viet,
        backVi: k.meaning_vi,
        hintVi: k.mnemonic_vi,
        badge: `${k.jlpt_code} · ${k.stroke_count} nét`,
      })),
    };
  }

  const conds: string[] = ['v.is_official = 1'];
  const params: unknown[] = [];

  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (typeof query.topic === 'string' && query.topic !== 'ALL' && query.topic.trim()) {
    conds.push('tp.slug = ?');
    params.push(query.topic.trim());
  }
  if (typeof query.wordType === 'string' && query.wordType !== 'ALL' && query.wordType.trim()) {
    conds.push('wt.code = ?');
    params.push(query.wordType.trim());
  }
  if (
    typeof query.parentCategory === 'string' &&
    ['noun', 'verb', 'adjective', 'other'].includes(query.parentCategory)
  ) {
    conds.push('wt.parent_category = ?');
    params.push(query.parentCategory);
  }
  if (typeof query.verbGroup === 'string' && query.verbGroup !== 'ALL' && query.verbGroup.trim()) {
    const vg = query.verbGroup.trim();
    if (['1', '2', '3'].includes(vg)) {
      conds.push('vg.group_number = ?');
      params.push(Number(vg));
    } else {
      conds.push('vg.code = ?');
      params.push(vg);
    }
  }
  if (
    typeof query.transitivity === 'string' &&
    ['transitive', 'intransitive', 'both'].includes(query.transitivity)
  ) {
    conds.push('(v.transitivity = ? OR v.transitivity = "both")');
    params.push(query.transitivity);
  }
  if (typeof query.lessonId === 'string' && /^\d+$/.test(query.lessonId)) {
    conds.push('v.lesson_id = ?');
    params.push(Number(query.lessonId));
  }

  const rows = await reviewsRepo.findRandomVocabularyFlashcards(conds, params, limitNum);
  return {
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
  };
}

export async function getMinigame(query: MinigameQuery) {
  const mode: MinigameMode =
    query.mode === 'conjugation' ||
    query.mode === 'kanji_match' ||
    query.mode === 'grammar_match'
      ? query.mode
      : 'vocab_match';
  const section: MinigameSection =
    query.section === 'learn' || query.section === 'drill' ? query.section : 'review';
  const timerSeconds = section === 'learn' ? 15 : section === 'review' ? 9 : 5;
  const jlpt =
    typeof query.jlpt === 'string' &&
    ['N5', 'N4', 'N3', 'N2', 'N1'].includes(query.jlpt.toUpperCase())
      ? query.jlpt.toUpperCase()
      : null;
  const lessonId =
    typeof query.lessonId === 'string' && /^\d+$/.test(query.lessonId)
      ? Number(query.lessonId)
      : null;
  const rawLimit = String(query.limit ?? '12').trim().toUpperCase();
  const limitNum =
    rawLimit === 'ALL'
      ? 200
      : Math.min(200, Math.max(5, parseInt(rawLimit, 10) || 12));

  const buildOptions = (correct: string, pool: string[]) => {
    const distractors = Array.from(new Set(pool.filter((x) => x && x !== correct)))
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    return [correct, ...distractors].sort(() => Math.random() - 0.5);
  };

  if (mode === 'conjugation') {
    const rows = await reviewsRepo.findConjugationMinigameRows(jlpt, lessonId, limitNum);
    const allConj = rows.map((r) => String(r.conjugated_kanji));
    const rounds = rows.map((r, idx) => ({
      roundId: idx + 1,
      itemId: Number(r.id),
      vocabularyId: Number(r.id),
      skillDomain: 'conjugation',
      promptJa: String(r.kanji || r.hiragana),
      promptReading: String(r.hiragana),
      promptVi: `Chia sang ${r.form_name_vi} (${r.primary_meaning_vi})`,
      hintVi: `Cấp độ ${r.jlpt_code} · Dạng ${r.form_name_vi}`,
      correctAnswer: String(r.conjugated_kanji),
      options: buildOptions(String(r.conjugated_kanji), allConj),
    }));
    return { mode, section, timerSeconds, rounds };
  }

  if (mode === 'kanji_match') {
    const rows = await reviewsRepo.findKanjiMinigameRows(jlpt, lessonId, limitNum);
    const allAnswers = rows.map((r) => `${r.han_viet} — ${r.meaning_vi}`);
    const rounds = rows.map((r, idx) => {
      const ans = `${r.han_viet} — ${r.meaning_vi}`;
      return {
        roundId: idx + 1,
        itemId: Number(r.id),
        vocabularyId: Number(r.id),
        skillDomain: 'kanji',
        promptJa: String(r.character_ja),
        promptReading: `${r.jlpt_code} · ${r.stroke_count} nét`,
        promptVi: 'Chọn âm Hán Việt & nghĩa đúng',
        hintVi: r.mnemonic_vi ? String(r.mnemonic_vi) : `Hán Việt: ${r.han_viet}`,
        correctAnswer: ans,
        options: buildOptions(ans, allAnswers),
      };
    });
    return { mode, section, timerSeconds, rounds };
  }

  if (mode === 'grammar_match') {
    const rows = await reviewsRepo.findGrammarMinigameRows(jlpt, lessonId, limitNum);
    const allMeanings = rows.map((r) => String(r.meaning_vi));
    const rounds = rows.map((r, idx) => ({
      roundId: idx + 1,
      itemId: Number(r.id),
      vocabularyId: Number(r.id),
      skillDomain: 'grammar',
      promptJa: String(r.title_ja),
      promptReading: String(r.title_romaji),
      promptVi: `Chọn ý nghĩa mẫu ngữ pháp (${r.jlpt_code})`,
      hintVi: r.summary_vi ? String(r.summary_vi) : null,
      correctAnswer: String(r.meaning_vi),
      options: buildOptions(String(r.meaning_vi), allMeanings),
    }));
    return { mode, section, timerSeconds, rounds };
  }

  const rows = await reviewsRepo.findVocabMatchMinigameRows(jlpt, lessonId, limitNum);
  const allMeanings = rows.map((r) => String(r.primary_meaning_vi));
  const rounds = rows.map((r, idx) => ({
    roundId: idx + 1,
    itemId: Number(r.id),
    vocabularyId: Number(r.id),
    skillDomain: 'vocabulary',
    promptJa: String(r.kanji || r.hiragana),
    promptReading: String(r.hiragana),
    promptVi: `Chọn nghĩa đúng (${r.jlpt_code})`,
    hintVi: r.usage_note_vi ? String(r.usage_note_vi) : null,
    correctAnswer: String(r.primary_meaning_vi),
    options: buildOptions(String(r.primary_meaning_vi), allMeanings),
  }));
  return { mode, section, timerSeconds, rounds };
}
