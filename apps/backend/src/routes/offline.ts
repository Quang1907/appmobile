import { Router } from 'express';
import { queryOne, queryRows } from '../db/pool.js';
import { optionalAuth } from '../middleware/auth.js';

export const offlineRouter = Router();

offlineRouter.get('/packages', optionalAuth, async (req, res, next) => {
  try {
    const packages = await queryRows('SELECT * FROM offline_packages ORDER BY id ASC');
    const userPlan = req.user?.plan ?? 'FREE';

    res.json({
      userPlan,
      packages: packages.map((p) => ({
        id: Number(p.id),
        packageCode: p.package_code,
        jlptCode: p.jlpt_code,
        titleVi: p.title_vi,
        version: p.version,
        vocabCount: Number(p.vocab_count),
        kanjiCount: Number(p.kanji_count),
        grammarCount: Number(p.grammar_count),
        sentenceCount: Number(p.sentence_count),
        sizeBytes: Number(p.size_bytes),
        checksumSha256: p.checksum_sha256,
        isProOnly: Boolean(p.is_pro_only),
        canDownload: !p.is_pro_only || userPlan === 'PRO',
        updatedAt: p.updated_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Streams a complete normalized JLPT level bundle for real offline storage
 * (SQLite on iOS/Android & IndexedDB on Web PWA).
 */
offlineRouter.get('/packages/:jlptCode/download', optionalAuth, async (req, res, next) => {
  try {
    const jlptCode = String(req.params.jlptCode).toUpperCase();
    if (!['N5', 'N4', 'N3', 'N2', 'N1'].includes(jlptCode)) {
      res.status(400).json({ error: 'INVALID_LEVEL', message: 'Cấp độ JLPT không hợp lệ.' });
      return;
    }

    const pkg = await queryOne('SELECT * FROM offline_packages WHERE jlpt_code = ?', [jlptCode]);
    if (!pkg) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy gói dữ liệu offline.' });
      return;
    }

    const userPlan = req.user?.plan ?? 'FREE';
    if (pkg.is_pro_only && userPlan !== 'PRO') {
      res.status(403).json({
        error: 'PRO_REQUIRED',
        message: `Gói offline JLPT ${jlptCode} thuộc gói Sakura PRO. Nâng cấp PRO để tải trọn bộ N5–N1 học không cần mạng!`,
      });
      return;
    }

    const jlptRow = await queryOne('SELECT id FROM jlpt_levels WHERE code = ?', [jlptCode]);
    const jlptId = Number(jlptRow!.id);

    const [lessons, vocabulary, kanji, radicals, grammar, sentences, readingPassages] = await Promise.all([
      queryRows('SELECT * FROM lessons WHERE jlpt_level_id = ? ORDER BY lesson_number ASC', [jlptId]),
      queryRows(
        `SELECT v.id, v.canonical_key, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet,
                v.primary_meaning_vi, v.primary_meaning_en, v.transitivity, v.usage_note_vi, v.lesson_id,
                wt.code AS word_type_code, wt.parent_category AS word_parent_category, wt.name_vi AS word_type_name_vi,
                vg.code AS verb_group_code
         FROM vocabulary v
         JOIN word_types wt ON wt.id = v.word_type_id
         LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
         WHERE v.jlpt_level_id = ?`,
        [jlptId]
      ),
      queryRows('SELECT * FROM kanji WHERE jlpt_level_id = ?', [jlptId]),
      queryRows('SELECT * FROM radicals ORDER BY stroke_count ASC, radical_number ASC'),
      queryRows('SELECT * FROM grammar WHERE jlpt_level_id = ? ORDER BY sort_order ASC', [jlptId]),
      queryRows('SELECT * FROM sentences WHERE jlpt_level_id = ?', [jlptId]),
      queryRows('SELECT * FROM reading_passages WHERE jlpt_level_id = ? ORDER BY sort_order ASC, id ASC', [jlptId]),
    ]);

    const vocabIds = vocabulary.map((v) => Number(v.id));
    const kanjiIds = kanji.map((k) => Number(k.id));
    const grammarIds = grammar.map((g) => Number(g.id));
    const passageIds = readingPassages.map((p) => Number(p.id));

    const [vocabTags, kanjiReadings, kanjiStrokes, grammarPatterns, grammarRules, readingQuestions] = await Promise.all([
      vocabIds.length
        ? queryRows(`SELECT vocabulary_id, tag FROM vocabulary_tags WHERE vocabulary_id IN (${vocabIds.map(() => '?').join(',')})`, vocabIds)
        : Promise.resolve([]),
      kanjiIds.length
        ? queryRows(`SELECT kanji_id, reading_type, reading_kana, reading_romaji FROM kanji_readings WHERE kanji_id IN (${kanjiIds.map(() => '?').join(',')})`, kanjiIds)
        : Promise.resolve([]),
      kanjiIds.length
        ? queryRows(`SELECT kanji_id, stroke_number, svg_path, stroke_type, start_x, start_y, label_x, label_y FROM kanji_strokes WHERE kanji_id IN (${kanjiIds.map(() => '?').join(',')}) ORDER BY kanji_id, stroke_number`, kanjiIds)
        : Promise.resolve([]),
      grammarIds.length
        ? queryRows(`SELECT * FROM grammar_patterns WHERE grammar_id IN (${grammarIds.map(() => '?').join(',')}) ORDER BY grammar_id, pattern_order`, grammarIds)
        : Promise.resolve([]),
      grammarIds.length
        ? queryRows(
            `SELECT gc.*, wt.code AS word_type_code, vg.code AS verb_group_code
             FROM grammar_compatibility gc
             JOIN word_types wt ON wt.id = gc.word_type_id
             LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id
             WHERE gc.grammar_id IN (${grammarIds.map(() => '?').join(',')})`,
            grammarIds
          )
        : Promise.resolve([]),
      passageIds.length
        ? queryRows(
            `SELECT * FROM reading_passage_questions WHERE passage_id IN (${passageIds.map(() => '?').join(',')}) ORDER BY passage_id, question_order`,
            passageIds
          )
        : Promise.resolve([]),
    ]);

    const bundle = {
      packageCode: pkg.package_code,
      jlptCode,
      version: pkg.version,
      checksumSha256: pkg.checksum_sha256,
      downloadedAt: new Date().toISOString(),
      lessons,
      vocabulary: vocabulary.map((v) => ({
        ...v,
        jlptCode,
        tags: vocabTags.filter((t) => Number(t.vocabulary_id) === Number(v.id)).map((t) => String(t.tag)),
      })),
      kanji: kanji.map((k) => ({
        ...k,
        jlptCode,
        readings: kanjiReadings.filter((r) => Number(r.kanji_id) === Number(k.id)),
        strokes: kanjiStrokes.filter((s) => Number(s.kanji_id) === Number(k.id)),
      })),
      radicals,
      grammar: grammar.map((g) => ({
        ...g,
        jlptCode,
        patterns: grammarPatterns.filter((p) => Number(p.grammar_id) === Number(g.id)),
        compatibilityRules: grammarRules.filter((r) => Number(r.grammar_id) === Number(g.id)),
      })),
      sentences,
      readingPassages: readingPassages.map((p) => ({
        ...p,
        jlptCode,
        questions: readingQuestions.filter((q) => Number(q.passage_id) === Number(p.id)),
      })),
    };

    const jsonBytes = Buffer.byteLength(JSON.stringify(bundle), 'utf-8');
    res.setHeader('X-Sakura-Package-Bytes', String(jsonBytes));
    res.json({ sizeBytes: jsonBytes, bundle });
  } catch (err) {
    next(err);
  }
});
