import { CHIBI_ACCESSORIES, CHIBI_CHARACTERS, CHIBI_OUTFITS, POS_COLORS } from '@sakura/shared';
import { Router } from 'express';
import { queryOne, queryRows } from '../db/pool.js';
import { optionalAuth } from '../middleware/auth.js';
import { cacheService } from '../services/cacheService.js';

export const jlptRouter = Router();

jlptRouter.get('/levels', optionalAuth, async (req, res, next) => {
  try {
    const levels = await queryRows(`
      SELECT jl.*,
        (SELECT COUNT(*) FROM lessons l WHERE l.jlpt_level_id = jl.id) AS actual_lesson_count,
        (SELECT COUNT(*) FROM vocabulary v WHERE v.jlpt_level_id = jl.id) AS actual_vocab_count,
        (SELECT COUNT(*) FROM kanji k WHERE k.jlpt_level_id = jl.id) AS actual_kanji_count,
        (SELECT COUNT(*) FROM grammar g WHERE g.jlpt_level_id = jl.id) AS actual_grammar_count
      FROM jlpt_levels jl
      ORDER BY jl.sort_order ASC
    `);

    let masteredMap = new Map<number, { vocab: number; kanji: number; grammar: number }>();
    if (req.user) {
      const vRows = await queryRows(
        `SELECT v.jlpt_level_id, COUNT(*) AS cnt FROM vocabulary_progress vp
         JOIN vocabulary v ON v.id = vp.vocabulary_id
         WHERE vp.user_id = ? AND vp.status IN ('reviewing', 'mastered')
         GROUP BY v.jlpt_level_id`,
        [req.user.id]
      );
      const kRows = await queryRows(
        `SELECT k.jlpt_level_id, COUNT(*) AS cnt FROM kanji_progress kp
         JOIN kanji k ON k.id = kp.kanji_id
         WHERE kp.user_id = ? AND kp.status IN ('reviewing', 'mastered')
         GROUP BY k.jlpt_level_id`,
        [req.user.id]
      );
      const gRows = await queryRows(
        `SELECT g.jlpt_level_id, COUNT(*) AS cnt FROM grammar_progress gp
         JOIN grammar g ON g.id = gp.grammar_id
         WHERE gp.user_id = ? AND gp.status IN ('reviewing', 'mastered')
         GROUP BY g.jlpt_level_id`,
        [req.user.id]
      );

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

    res.json({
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
    });
  } catch (err) {
    next(err);
  }
});

jlptRouter.get('/lessons', async (req, res, next) => {
  try {
    const jlpt = typeof req.query.jlpt === 'string' ? req.query.jlpt.toUpperCase() : null;
    const params: unknown[] = [];
    let where = '';
    if (jlpt && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(jlpt)) {
      where = 'WHERE jl.code = ?';
      params.push(jlpt);
    }

    const lessons = await queryRows(
      `SELECT l.*, jl.code AS jlpt_code, tb.title AS textbook_title,
        (SELECT COUNT(*) FROM vocabulary v WHERE v.lesson_id = l.id) AS vocab_count,
        (SELECT COUNT(*) FROM grammar g WHERE g.lesson_id = l.id) AS grammar_count,
        (SELECT COUNT(*) FROM sentences s WHERE s.lesson_id = l.id) AS sentence_count,
        (SELECT COUNT(*) FROM reading_passages rp WHERE rp.lesson_id = l.id AND rp.is_official = 1) AS reading_count,
        (SELECT COUNT(DISTINCT kv.kanji_id)
         FROM kanji_vocabulary kv JOIN vocabulary v ON v.id = kv.vocabulary_id
         WHERE v.lesson_id = l.id) AS kanji_count
       FROM lessons l
       JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id
       JOIN textbooks tb ON tb.id = l.textbook_id
       ${where}
       ORDER BY jl.sort_order ASC, l.lesson_number ASC`,
      params
    );

    const lessonIds = lessons.map((l) => Number(l.id));
    const grammarByLesson = new Map<number, Array<{ id: number; slug: string; titleJa: string; meaningVi: string }>>();
    if (lessonIds.length > 0) {
      const gRows = await queryRows(
        `SELECT id, lesson_id, slug, title_ja, meaning_vi
         FROM grammar
         WHERE lesson_id IN (${lessonIds.map(() => '?').join(',')}) AND is_official = 1
         ORDER BY sort_order ASC, id ASC`,
        lessonIds
      );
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
    }

    res.json({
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
    });
  } catch (err) {
    next(err);
  }
});

jlptRouter.get('/lessons/:id', async (req, res, next) => {
  try {
    const lessonId = Number(req.params.id);
    const lesson = await queryOne(
      `SELECT l.*, jl.code AS jlpt_code, tb.title AS textbook_title
       FROM lessons l
       JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id
       JOIN textbooks tb ON tb.id = l.textbook_id
       WHERE l.id = ?`,
      [lessonId]
    );
    if (!lesson) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bài học.' });
      return;
    }

    const [vocabulary, grammarRows, kanjiRows, sentencesRows, readingRows, siblingLessons] = await Promise.all([
      queryRows(
        `SELECT v.id, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet, v.primary_meaning_vi, v.primary_meaning_en,
                wt.code AS word_type_code, wt.name_vi AS word_type_name_vi, wt.parent_category AS word_parent_category,
                vg.code AS verb_group_code, vg.group_number AS verb_group_number, v.transitivity
         FROM vocabulary v
         JOIN word_types wt ON wt.id = v.word_type_id
         LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
         WHERE v.lesson_id = ? AND v.is_official = 1
         ORDER BY v.id ASC`,
        [lessonId]
      ),
      queryRows(
        `SELECT g.id, g.slug, g.title_ja, g.title_romaji, g.meaning_vi, g.summary_vi,
                g.detailed_explanation_vi, g.nuance_vi, g.following_clause_rule_vi, g.exceptions_vi,
                (SELECT COUNT(*) FROM grammar_compatibility gc WHERE gc.grammar_id = g.id) AS rule_count
         FROM grammar g
         WHERE g.lesson_id = ? AND g.is_official = 1
         ORDER BY g.sort_order ASC, g.id ASC`,
        [lessonId]
      ),
      queryRows(
        `SELECT DISTINCT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count, jl.code AS jlpt_code
         FROM kanji k
         JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
         JOIN kanji_vocabulary kv ON kv.kanji_id = k.id
         JOIN vocabulary v ON v.id = kv.vocabulary_id
         WHERE v.lesson_id = ? AND k.is_official = 1
         ORDER BY k.stroke_count ASC, k.id ASC`,
        [lessonId]
      ),
      queryRows(
        `SELECT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi, s.meaning_en, s.grammar_id,
                g.title_ja AS grammar_title_ja
         FROM sentences s
         LEFT JOIN grammar g ON g.id = s.grammar_id
         WHERE s.lesson_id = ? AND s.is_official = 1
         ORDER BY (s.grammar_id IS NULL) ASC, s.id ASC`,
        [lessonId]
      ),
      queryRows(
        `SELECT rp.id, rp.slug, rp.title_ja, rp.title_vi, rp.text_ja, rp.reading_kana, rp.translation_vi
         FROM reading_passages rp
         WHERE rp.lesson_id = ? AND rp.is_official = 1
         ORDER BY rp.sort_order ASC, rp.id ASC`,
        [lessonId]
      ),
      queryRows(
        `SELECT id, lesson_number FROM lessons WHERE jlpt_level_id = ? ORDER BY lesson_number ASC`,
        [lesson.jlpt_level_id]
      ),
    ]);

    const readingIds = readingRows.map((r) => Number(r.id));
    const readingQuestionsMap = new Map<number, Array<Record<string, unknown>>>();
    if (readingIds.length > 0) {
      const rqRows = await queryRows(
        `SELECT id, passage_id, question_order, question_ja, question_kana, question_vi,
                options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
         FROM reading_passage_questions
         WHERE passage_id IN (${readingIds.map(() => '?').join(',')})
         ORDER BY passage_id ASC, question_order ASC, id ASC`,
        readingIds
      );
      const parseArr = (val: unknown): string[] => {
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
      };
      for (const q of rqRows) {
        const pid = Number(q.passage_id);
        const list = readingQuestionsMap.get(pid) ?? [];
        const optionsVi = parseArr(q.options_json);
        const optionsJa = parseArr(q.options_ja_json);
        const optionsKana = parseArr(q.options_kana_json);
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
    }

    // Enrich lesson grammar with patterns, compatibility rules & official examples in 3 batched queries
    const grammarIds = grammarRows.map((g) => Number(g.id));
    const patternsByGrammar = new Map<number, Array<{ formulaJa: string; formulaVi: string; notesVi: string | null }>>();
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
    const examplesByGrammar = new Map<
      number,
      Array<{ textJa: string; readingKana: string; meaningVi: string; conjugatedSegmentJa: string; explanationVi: string }>
    >();

    if (grammarIds.length > 0) {
      const [patRows, ruleRows, exRows] = await Promise.all([
        queryRows(
          `SELECT grammar_id, formula_ja, formula_vi, notes_vi
           FROM grammar_patterns
           WHERE grammar_id IN (${grammarIds.map(() => '?').join(',')})
           ORDER BY pattern_order ASC`,
          grammarIds
        ),
        queryRows(
          `SELECT gc.grammar_id, wt.code AS word_type_code, gc.required_conjugation,
                  gc.transformation_rule_vi, gc.example_base_ja, gc.example_transformed_ja
           FROM grammar_compatibility gc
           JOIN word_types wt ON wt.id = gc.word_type_id
           WHERE gc.grammar_id IN (${grammarIds.map(() => '?').join(',')})
           ORDER BY gc.id ASC`,
          grammarIds
        ),
        queryRows(
          `SELECT ge.grammar_id, ge.conjugated_segment_ja, ge.explanation_vi,
                  s.text_ja, s.reading_kana, s.meaning_vi
           FROM grammar_examples ge
           JOIN sentences s ON s.id = ge.sentence_id
           WHERE ge.grammar_id IN (${grammarIds.map(() => '?').join(',')})
           ORDER BY ge.sort_order ASC`,
          grammarIds
        ),
      ]);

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

    res.json({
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
    });
  } catch (err) {
    next(err);
  }
});

jlptRouter.get('/metadata', async (_req, res, next) => {
  try {
    const cached = await cacheService.get('jlpt:metadata');
    if (cached) {
      res.json(cached);
      return;
    }

    const [topics, wordTypes, verbGroups, dataSources, chibiRows, configRows] = await Promise.all([
      queryRows('SELECT * FROM topics ORDER BY sort_order ASC'),
      queryRows('SELECT * FROM word_types ORDER BY id ASC'),
      queryRows('SELECT * FROM verb_groups ORDER BY group_number ASC'),
      queryRows('SELECT code, name, source_type, license_name, license_url, source_url, version, attribution_text FROM data_sources ORDER BY id ASC'),
      queryRows('SELECT item_code, category, name_vi, role_vi, description_vi, unlock_xp, badge_color FROM chibi_items WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').catch(() => []),
      queryRows('SELECT config_key, category, label_vi, value_text, value_json FROM system_configs WHERE is_public = 1 ORDER BY id ASC').catch(() => []),
    ]);

    const dbChars = chibiRows.filter((r) => r.category === 'character').map((r) => ({
      id: String(r.item_code),
      nameVi: String(r.name_vi),
      roleVi: String(r.role_vi ?? r.description_vi ?? ''),
      unlockXp: Number(r.unlock_xp ?? 0),
    }));
    const dbOutfits = chibiRows.filter((r) => r.category === 'outfit').map((r) => ({
      id: String(r.item_code),
      nameVi: String(r.name_vi),
      descriptionVi: String(r.description_vi ?? ''),
      unlockXp: Number(r.unlock_xp ?? 0),
      badgeColor: String(r.badge_color ?? '#FF8FAB'),
    }));
    const dbAccessories = chibiRows.filter((r) => r.category === 'accessory').map((r) => ({
      id: String(r.item_code),
      nameVi: String(r.name_vi),
      descriptionVi: String(r.description_vi ?? ''),
      unlockXp: Number(r.unlock_xp ?? 0),
      badgeColor: String(r.badge_color ?? '#F472B6'),
    }));

    const publicConfigs: Record<string, string | null> = {};
    for (const c of configRows) {
      publicConfigs[String(c.config_key)] = c.value_text !== null && c.value_text !== undefined ? String(c.value_text) : null;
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
    res.json(payload);
  } catch (err) {
    next(err);
  }
});
