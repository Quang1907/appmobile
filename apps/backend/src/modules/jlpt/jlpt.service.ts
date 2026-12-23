import { CHIBI_ACCESSORIES, CHIBI_CHARACTERS, CHIBI_OUTFITS, POS_COLORS } from '@sakura/shared';
import { cacheService } from '../../shared/cache/cacheService.js';
import { AppError } from '../../shared/errors/AppError.js';
import { jlptRepository } from './jlpt.repository.js';
import type { LessonGrammarSummaryDto } from './jlpt.types.js';

function parseStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === 'string') {
    try {
      const p = JSON.parse(val);
      if (Array.isArray(p)) return p.map(String);
    } catch {
      return [];
    }
  }
  return [];
}

export const jlptService = {
  async listLevels(userId: number | null) {
    const levels = await jlptRepository.findAllLevelsWithCounts();
    const masteredMap = new Map<number, { vocab: number; kanji: number; grammar: number }>();

    if (userId) {
      const { vRows, kRows, gRows } = await jlptRepository.findUserMasteryByLevel(userId);
      for (const r of vRows) {
        const cur = masteredMap.get(Number(r.jlpt_level_id)) ?? { vocab: 0, kanji: 0, grammar: 0 };
        cur.vocab = Number(r.cnt);
        masteredMap.set(Number(r.jlpt_level_id), cur);
      }
      for (const r of kRows) {
        const cur = masteredMap.get(Number(r.jlpt_level_id)) ?? { vocab: 0, kanji: 0, grammar: 0 };
        cur.kanji = Number(r.cnt);
        masteredMap.set(Number(r.jlpt_level_id), cur);
      }
      for (const r of gRows) {
        const cur = masteredMap.get(Number(r.jlpt_level_id)) ?? { vocab: 0, kanji: 0, grammar: 0 };
        cur.grammar = Number(r.cnt);
        masteredMap.set(Number(r.jlpt_level_id), cur);
      }
    }

    return {
      levels: levels.map((l) => {
        const m = masteredMap.get(Number(l.id)) ?? { vocab: 0, kanji: 0, grammar: 0 };
        const total = Number(l.actual_vocab_count) + Number(l.actual_kanji_count) + Number(l.actual_grammar_count);
        const done = m.vocab + m.kanji + m.grammar;
        return {
          id: Number(l.id),
          code: l.code,
          nameVi: l.name_vi,
          nameJa: l.name_ja,
          descriptionVi: l.description_vi,
          lessonCount: Number(l.actual_lesson_count),
          vocabCount: Number(l.actual_vocab_count),
          kanjiCount: Number(l.actual_kanji_count),
          grammarCount: Number(l.actual_grammar_count),
          userProgress: {
            vocabLearned: m.vocab,
            kanjiLearned: m.kanji,
            grammarLearned: m.grammar,
            percent: total > 0 ? Math.round((done / total) * 100) : 0,
          },
        };
      }),
    };
  },

  async listLessons(rawJlpt: string | null) {
    const upper = rawJlpt ? rawJlpt.toUpperCase() : null;
    const validJlpt = upper && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(upper) ? upper : null;
    const lessons = await jlptRepository.findLessons(validJlpt);

    const lessonIds = lessons.map((l) => Number(l.id));
    const gRows = await jlptRepository.findGrammarByLessonIds(lessonIds);
    const grammarByLesson = new Map<number, LessonGrammarSummaryDto[]>();
    for (const g of gRows) {
      const lid = Number(g.lesson_id);
      const list = grammarByLesson.get(lid) ?? [];
      list.push({
        id: Number(g.id),
        slug: String(g.slug),
        titleJa: String(g.title_ja),
        meaningVi: String(g.meaning_vi),
      });
      grammarByLesson.set(lid, list);
    }

    return {
      lessons: lessons.map((l) => {
        const id = Number(l.id);
        return {
          id,
          code: l.code,
          jlptCode: l.jlpt_code,
          textbookTitle: l.textbook_title,
          lessonNumber: Number(l.lesson_number),
          titleVi: l.title_vi,
          titleJa: l.title_ja,
          summaryVi: l.summary_vi,
          studyNotesVi: l.study_notes_vi ? String(l.study_notes_vi) : null,
          estimatedMinutes: Number(l.estimated_minutes),
          isFree: Boolean(l.is_free),
          vocabCount: Number(l.vocab_count),
          grammarCount: Number(l.grammar_count),
          kanjiCount: Number(l.kanji_count),
          sentenceCount: Number(l.sentence_count),
          readingCount: Number(l.reading_count ?? 0),
          grammarList: grammarByLesson.get(id) ?? [],
        };
      }),
    };
  },

  async getLessonDetail(lessonId: number) {
    const lesson = await jlptRepository.findLessonById(lessonId);
    if (!lesson) throw AppError.notFound('Không tìm thấy bài học.');

    const { vocabulary, grammarRows, kanjiRows, sentencesRows, readingRows, siblingLessons } =
      await jlptRepository.findLessonContent(lessonId, Number(lesson.jlpt_level_id));

    const [rqRows, { patRows, ruleRows, exRows }] = await Promise.all([
      jlptRepository.findReadingQuestionsByPassageIds(readingRows.map((r) => Number(r.id))),
      jlptRepository.findLessonGrammarDetails(grammarRows.map((g) => Number(g.id))),
    ]);

    const readingQuestionsMap = new Map<number, Array<Record<string, unknown>>>();
    for (const q of rqRows) {
      const pid = Number(q.passage_id);
      const list = readingQuestionsMap.get(pid) ?? [];
      const optionsVi = parseStringArray(q.options_json);
      const optionsJa = parseStringArray(q.options_ja_json);
      const optionsKana = parseStringArray(q.options_kana_json);
      list.push({
        id: Number(q.id),
        questionOrder: Number(q.question_order),
        questionJa: q.question_ja ? String(q.question_ja) : String(q.question_vi),
        questionKana: q.question_kana ? String(q.question_kana) : null,
        questionVi: String(q.question_vi),
        optionsJa: optionsJa.length > 0 ? optionsJa : optionsVi,
        optionsKana,
        optionsVi,
        correctIndex: Number(q.correct_index),
        explanationVi: String(q.explanation_vi),
      });
      readingQuestionsMap.set(pid, list);
    }

    const patternsByGrammar = new Map<number, Array<{ formulaJa: string; formulaVi: string; notesVi: string | null }>>();
    for (const p of patRows) {
      const gid = Number(p.grammar_id);
      const list = patternsByGrammar.get(gid) ?? [];
      list.push({
        formulaJa: String(p.formula_ja),
        formulaVi: String(p.formula_vi),
        notesVi: p.notes_vi ? String(p.notes_vi) : null,
      });
      patternsByGrammar.set(gid, list);
    }

    const rulesByGrammar = new Map<
      number,
      Array<{
        wordTypeCode: string;
        requiredConjugation: string;
        transformationRuleVi: string;
        exampleBaseJa: string | null;
        exampleTransformedJa: string | null;
      }>
    >();
    for (const r of ruleRows) {
      const gid = Number(r.grammar_id);
      const list = rulesByGrammar.get(gid) ?? [];
      list.push({
        wordTypeCode: String(r.word_type_code),
        requiredConjugation: String(r.required_conjugation),
        transformationRuleVi: String(r.transformation_rule_vi),
        exampleBaseJa: r.example_base_ja ? String(r.example_base_ja) : null,
        exampleTransformedJa: r.example_transformed_ja ? String(r.example_transformed_ja) : null,
      });
      rulesByGrammar.set(gid, list);
    }

    const examplesByGrammar = new Map<
      number,
      Array<{ textJa: string; readingKana: string; meaningVi: string; conjugatedSegmentJa: string; explanationVi: string }>
    >();
    for (const ex of exRows) {
      const gid = Number(ex.grammar_id);
      const list = examplesByGrammar.get(gid) ?? [];
      list.push({
        textJa: String(ex.text_ja),
        readingKana: String(ex.reading_kana),
        meaningVi: String(ex.meaning_vi),
        conjugatedSegmentJa: String(ex.conjugated_segment_ja),
        explanationVi: String(ex.explanation_vi),
      });
      examplesByGrammar.set(gid, list);
    }

    let parsedKeyCaveats: unknown = null;
    if (lesson.key_caveats_json) {
      if (typeof lesson.key_caveats_json === 'string') {
        try {
          parsedKeyCaveats = JSON.parse(lesson.key_caveats_json);
        } catch {
          parsedKeyCaveats = null;
        }
      } else {
        parsedKeyCaveats = lesson.key_caveats_json;
      }
    }

    const curIdx = siblingLessons.findIndex((s) => Number(s.id) === lessonId);
    const prevLessonId = curIdx > 0 ? Number(siblingLessons[curIdx - 1]!.id) : null;
    const nextLessonId = curIdx >= 0 && curIdx < siblingLessons.length - 1 ? Number(siblingLessons[curIdx + 1]!.id) : null;

    return {
      lesson: {
        id: Number(lesson.id),
        code: lesson.code,
        jlptCode: lesson.jlpt_code,
        textbookTitle: lesson.textbook_title,
        lessonNumber: Number(lesson.lesson_number),
        titleVi: lesson.title_vi,
        titleJa: lesson.title_ja,
        summaryVi: lesson.summary_vi,
        studyNotesVi: lesson.study_notes_vi ? String(lesson.study_notes_vi) : null,
        keyCaveats: parsedKeyCaveats,
        estimatedMinutes: Number(lesson.estimated_minutes),
        prevLessonId,
        nextLessonId,
        vocabCount: vocabulary.length,
        grammarCount: grammarRows.length,
        kanjiCount: kanjiRows.length,
        sentenceCount: sentencesRows.length,
        readingCount: readingRows.length,
      },
      vocabulary,
      grammar: grammarRows.map((g) => {
        const gid = Number(g.id);
        return {
          id: gid,
          slug: g.slug,
          title_ja: g.title_ja,
          title_romaji: g.title_romaji,
          meaning_vi: g.meaning_vi,
          summary_vi: g.summary_vi,
          detailed_explanation_vi: g.detailed_explanation_vi ? String(g.detailed_explanation_vi) : null,
          nuance_vi: g.nuance_vi ? String(g.nuance_vi) : null,
          following_clause_rule_vi: g.following_clause_rule_vi,
          exceptions_vi: g.exceptions_vi ? String(g.exceptions_vi) : null,
          ruleCount: Number(g.rule_count ?? 0),
          patterns: patternsByGrammar.get(gid) ?? [],
          compatibilityRules: rulesByGrammar.get(gid) ?? [],
          examples: examplesByGrammar.get(gid) ?? [],
        };
      }),
      kanji: kanjiRows,
      sentences: sentencesRows.map((s) => ({
        id: Number(s.id),
        textJa: String(s.text_ja),
        readingKana: String(s.reading_kana),
        romaji: String(s.romaji),
        meaningVi: String(s.meaning_vi),
        meaningEn: s.meaning_en ? String(s.meaning_en) : null,
        grammarId: s.grammar_id ? Number(s.grammar_id) : null,
        grammarTitleJa: s.grammar_title_ja ? String(s.grammar_title_ja) : null,
      })),
      readings: readingRows.map((rp) => {
        const pid = Number(rp.id);
        return {
          id: pid,
          slug: String(rp.slug),
          titleJa: String(rp.title_ja),
          titleVi: String(rp.title_vi),
          textJa: String(rp.text_ja),
          readingKana: String(rp.reading_kana),
          translationVi: String(rp.translation_vi),
          questions: readingQuestionsMap.get(pid) ?? [],
        };
      }),
    };
  },

  async getMetadata() {
    const cached = await cacheService.get('jlpt:metadata');
    if (cached) return cached;

    const { topics, wordTypes, verbGroups, dataSources, chibiRows, configRows } = await jlptRepository.findMetadata();

    const dbChars = chibiRows
      .filter((r) => r.category === 'character')
      .map((r) => ({
        id: String(r.item_code),
        nameVi: String(r.name_vi),
        roleVi: String(r.role_vi ?? r.description_vi ?? ''),
        unlockXp: Number(r.unlock_xp ?? 0),
      }));
    const dbOutfits = chibiRows
      .filter((r) => r.category === 'outfit')
      .map((r) => ({
        id: String(r.item_code),
        nameVi: String(r.name_vi),
        descriptionVi: String(r.description_vi ?? ''),
        unlockXp: Number(r.unlock_xp ?? 0),
        badgeColor: String(r.badge_color ?? '#FF8FAB'),
      }));
    const dbAccessories = chibiRows
      .filter((r) => r.category === 'accessory')
      .map((r) => ({
        id: String(r.item_code),
        nameVi: String(r.name_vi),
        descriptionVi: String(r.description_vi ?? ''),
        unlockXp: Number(r.unlock_xp ?? 0),
        badgeColor: String(r.badge_color ?? '#F472B6'),
      }));

    const publicConfigs: Record<string, string | null> = {};
    for (const c of configRows) {
      publicConfigs[String(c.config_key)] =
        c.value_text !== null && c.value_text !== undefined ? String(c.value_text) : null;
    }

    const payload = {
      topics,
      wordTypes,
      verbGroups,
      posColors: POS_COLORS,
      dataSources,
      chibi: {
        characters: dbChars.length > 0 ? dbChars : CHIBI_CHARACTERS,
        outfits: dbOutfits.length > 0 ? dbOutfits : CHIBI_OUTFITS,
        accessories: dbAccessories.length > 0 ? dbAccessories : CHIBI_ACCESSORIES,
      },
      configs: publicConfigs,
    };
    await cacheService.set('jlpt:metadata', payload, 300);
    return payload;
  },
};
