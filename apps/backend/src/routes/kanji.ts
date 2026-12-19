import { validateKanjiDrawing } from '@sakura/shared';
import { Router } from 'express';
import { z } from 'zod';
import { queryOne, queryRows } from '../db/pool.js';
import { optionalAuth } from '../middleware/auth.js';
import { recordSkillAttempt } from '../services/progressService.js';

export const kanjiRouter = Router();

kanjiRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const { jlpt, radicalId, strokes, search, page = '1', limit = '60' } = req.query;
    const conditions: string[] = ['k.is_official = 1'];
    const params: unknown[] = [];

    if (typeof jlpt === 'string' && jlpt !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(jlpt.toUpperCase())) {
      conditions.push('jl.code = ?');
      params.push(jlpt.toUpperCase());
    }
    if (typeof radicalId === 'string' && /^\d+$/.test(radicalId)) {
      conditions.push('EXISTS (SELECT 1 FROM kanji_radicals kr WHERE kr.kanji_id = k.id AND kr.radical_id = ?)');
      params.push(Number(radicalId));
    }
    if (typeof strokes === 'string' && /^\d+$/.test(strokes)) {
      conditions.push('k.stroke_count = ?');
      params.push(Number(strokes));
    }
    if (typeof search === 'string' && search.trim().length > 0) {
      const like = `%${search.trim()}%`;
      conditions.push(
        '(k.character_ja LIKE ? OR k.han_viet LIKE ? OR k.meaning_vi LIKE ? OR k.meaning_en LIKE ? OR EXISTS (SELECT 1 FROM kanji_readings kr2 WHERE kr2.kanji_id = k.id AND (kr2.reading_kana LIKE ? OR kr2.reading_romaji LIKE ?)))'
      );
      params.push(like, like, like, like, like, like);
    }

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(String(limit), 10) || 60));
    const offset = (pageNum - 1) * limitNum;

    const userId = req.user?.id ?? 0;
    const countRow = await queryOne(
      `SELECT COUNT(*) AS total
       FROM kanji k
       JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       WHERE ${conditions.join(' AND ')}`,
      params
    );

    const rows = await queryRows(
      `SELECT k.id, k.character_ja, k.unicode_hex, k.han_viet, k.meaning_vi, k.meaning_en,
              k.stroke_count, k.grade, k.frequency_rank, k.mnemonic_vi,
              jl.code AS jlpt_code,
              r.id AS primary_radical_id, r.character_ja AS primary_radical_char, r.name_vi AS primary_radical_name_vi,
              COALESCE(kp.status, 'new') AS study_status,
              COALESCE(kp.best_writing_score, 0) AS best_writing_score
       FROM kanji k
       JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       LEFT JOIN radicals r ON r.id = k.primary_radical_id
       LEFT JOIN kanji_progress kp ON kp.kanji_id = k.id AND kp.user_id = ?
       WHERE ${conditions.join(' AND ')}
       ORDER BY jl.sort_order ASC, k.stroke_count ASC, k.id ASC
       LIMIT ? OFFSET ?`,
      [userId, ...params, limitNum, offset]
    );

    const ids = rows.map((r) => Number(r.id));
    const readingMap = new Map<number, { on: string[]; kun: string[] }>();
    if (ids.length > 0) {
      const rRows = await queryRows(
        `SELECT kanji_id, reading_type, reading_kana FROM kanji_readings WHERE kanji_id IN (${ids.map(() => '?').join(',')})`,
        ids
      );
      for (const rr of rRows) {
        const kid = Number(rr.kanji_id);
        const cur = readingMap.get(kid) ?? { on: [], kun: [] };
        if (rr.reading_type === 'on') cur.on.push(String(rr.reading_kana));
        if (rr.reading_type === 'kun') cur.kun.push(String(rr.reading_kana));
        readingMap.set(kid, cur);
      }
    }

    res.json({
      total: Number(countRow?.total ?? rows.length),
      page: pageNum,
      limit: limitNum,
      items: rows.map((r) => ({
        id: Number(r.id),
        characterJa: r.character_ja,
        unicodeHex: r.unicode_hex,
        hanViet: r.han_viet,
        meaningVi: r.meaning_vi,
        meaningEn: r.meaning_en,
        strokeCount: Number(r.stroke_count),
        grade: r.grade ? Number(r.grade) : null,
        jlptCode: r.jlpt_code,
        primaryRadical: r.primary_radical_id
          ? { id: Number(r.primary_radical_id), characterJa: r.primary_radical_char, nameVi: r.primary_radical_name_vi }
          : null,
        onReadings: readingMap.get(Number(r.id))?.on ?? [],
        kunReadings: readingMap.get(Number(r.id))?.kun ?? [],
        mnemonicVi: r.mnemonic_vi,
        studyStatus: r.study_status,
        bestWritingScore: Number(r.best_writing_score),
      })),
    });
  } catch (err) {
    next(err);
  }
});

kanjiRouter.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const k = await queryOne(
      `SELECT k.*, jl.code AS jlpt_code
       FROM kanji k JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       WHERE k.id = ?`,
      [id]
    );
    if (!k) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy chữ Kanji.' });
      return;
    }

    const [readings, radicals, strokes, compounds, provenance, progress] = await Promise.all([
      queryRows('SELECT reading_type, reading_kana, reading_romaji FROM kanji_readings WHERE kanji_id = ?', [id]),
      queryRows(
        `SELECT r.id, r.radical_number, r.character_ja, r.name_vi, r.meaning_vi, r.stroke_count, r.mnemonic_vi, kr.is_primary
         FROM kanji_radicals kr JOIN radicals r ON r.id = kr.radical_id WHERE kr.kanji_id = ? ORDER BY kr.is_primary DESC`,
        [id]
      ),
      queryRows(
        `SELECT stroke_number, svg_path, stroke_type, start_x, start_y, label_x, label_y
         FROM kanji_strokes WHERE kanji_id = ? ORDER BY stroke_number ASC`,
        [id]
      ),
      queryRows(
        `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.primary_meaning_vi, jl.code AS jlpt_code
         FROM kanji_vocabulary kv
         JOIN vocabulary v ON v.id = kv.vocabulary_id
         JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
         WHERE kv.kanji_id = ?`,
        [id]
      ),
      queryRows(
        `SELECT ds.code, ds.name, ds.license_name, dp.external_id
         FROM data_provenance dp JOIN data_sources ds ON ds.id = dp.source_id
         WHERE dp.entity_type = 'kanji' AND dp.entity_id = ?`,
        [id]
      ),
      req.user
        ? queryOne('SELECT * FROM kanji_progress WHERE user_id = ? AND kanji_id = ?', [req.user.id, id])
        : Promise.resolve(null),
    ]);

    res.json({
      kanji: {
        id: Number(k.id),
        characterJa: k.character_ja,
        unicodeHex: k.unicode_hex,
        hanViet: k.han_viet,
        meaningVi: k.meaning_vi,
        meaningEn: k.meaning_en,
        strokeCount: Number(k.stroke_count),
        jlptCode: k.jlpt_code,
        grade: k.grade ? Number(k.grade) : null,
        frequencyRank: k.frequency_rank ? Number(k.frequency_rank) : null,
        mnemonicVi: k.mnemonic_vi,
        onReadings: readings.filter((r) => r.reading_type === 'on').map((r) => ({ kana: r.reading_kana, romaji: r.reading_romaji })),
        kunReadings: readings.filter((r) => r.reading_type === 'kun').map((r) => ({ kana: r.reading_kana, romaji: r.reading_romaji })),
        radicals: radicals.map((r) => ({
          id: Number(r.id),
          radicalNumber: Number(r.radical_number),
          characterJa: r.character_ja,
          nameVi: r.name_vi,
          meaningVi: r.meaning_vi,
          strokeCount: Number(r.stroke_count),
          mnemonicVi: r.mnemonic_vi,
          isPrimary: Boolean(r.is_primary),
        })),
        strokes: strokes.map((s) => ({
          strokeNumber: Number(s.stroke_number),
          svgPath: String(s.svg_path),
          strokeType: s.stroke_type,
          startX: s.start_x !== null ? Number(s.start_x) : null,
          startY: s.start_y !== null ? Number(s.start_y) : null,
          labelX: s.label_x !== null ? Number(s.label_x) : null,
          labelY: s.label_y !== null ? Number(s.label_y) : null,
        })),
        compounds,
        provenance,
        progress: progress
          ? {
              status: progress.status,
              writingAttempts: Number(progress.writing_attempts),
              bestWritingScore: Number(progress.best_writing_score),
              streak: Number(progress.streak),
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

const CheckWritingSchema = z.object({
  canvasSize: z.number().positive().default(280),
  strokes: z.array(
    z.array(z.object({ x: z.number(), y: z.number() })).min(1)
  ),
});

kanjiRouter.post('/:id/check-writing', optionalAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = CheckWritingSchema.parse(req.body);
    const k = await queryOne('SELECT id, jlpt_level_id, character_ja FROM kanji WHERE id = ?', [id]);
    if (!k) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy chữ Kanji.' });
      return;
    }
    const strokes = await queryRows(
      'SELECT stroke_number, svg_path, stroke_type, start_x, start_y FROM kanji_strokes WHERE kanji_id = ? ORDER BY stroke_number ASC',
      [id]
    );

    const validation = validateKanjiDrawing(
      strokes.map((s) => ({
        strokeNumber: Number(s.stroke_number),
        svgPath: String(s.svg_path),
        strokeType: s.stroke_type,
        startX: s.start_x !== null ? Number(s.start_x) : null,
        startY: s.start_y !== null ? Number(s.start_y) : null,
      })),
      body.strokes,
      body.canvasSize
    );

    let xpEarned = 0;
    if (req.user) {
      const outcome = await recordSkillAttempt({
        userId: req.user.id,
        skillDomain: 'kanji',
        itemId: id,
        jlptLevelId: Number(k.jlpt_level_id),
        isCorrect: validation.passed,
        quality: validation.overallScore >= 85 ? 5 : validation.passed ? 4 : 1,
        activityType: 'kanji_writing',
        metadata: { writingScore: validation.overallScore, character: k.character_ja },
      });
      xpEarned = outcome.xpEarned;
    }

    res.json({ validation, xpEarned });
  } catch (err) {
    next(err);
  }
});
