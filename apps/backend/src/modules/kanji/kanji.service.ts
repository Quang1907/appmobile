import { validateKanjiDrawing } from '@sakura/shared';
import { recordSkillAttempt } from '../learning/progress.service.js';
import { AppError } from '../../shared/errors/AppError.js';
import { kanjiRepository } from './kanji.repository.js';
import type { CheckKanjiWritingInput, KanjiListQuery } from './kanji.types.js';

export const kanjiService = {
  async listKanji(query: KanjiListQuery, userId: number) {
    const conditions: string[] = ['k.is_official = 1'];
    const params: unknown[] = [];

    if (query.jlpt && query.jlpt !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(query.jlpt.toUpperCase())) {
      conditions.push('jl.code = ?');
      params.push(query.jlpt.toUpperCase());
    }
    if (query.lessonId && /^\d+$/.test(query.lessonId)) {
      conditions.push(
        'EXISTS (SELECT 1 FROM kanji_vocabulary kv JOIN vocabulary v ON v.id = kv.vocabulary_id WHERE kv.kanji_id = k.id AND v.lesson_id = ?)'
      );
      params.push(Number(query.lessonId));
    }
    if (query.radicalId && /^\d+$/.test(query.radicalId)) {
      conditions.push('EXISTS (SELECT 1 FROM kanji_radicals kr WHERE kr.kanji_id = k.id AND kr.radical_id = ?)');
      params.push(Number(query.radicalId));
    }
    if (query.strokes && /^\d+$/.test(query.strokes)) {
      conditions.push('k.stroke_count = ?');
      params.push(Number(query.strokes));
    }
    if (query.search && query.search.trim().length > 0) {
      const like = `%${query.search.trim()}%`;
      conditions.push(
        '(k.character_ja LIKE ? OR k.han_viet LIKE ? OR k.meaning_vi LIKE ? OR k.meaning_en LIKE ? OR EXISTS (SELECT 1 FROM kanji_readings kr2 WHERE kr2.kanji_id = k.id AND (kr2.reading_kana LIKE ? OR kr2.reading_romaji LIKE ?)))'
      );
      params.push(like, like, like, like, like, like);
    }

    const pageNum = Math.max(1, parseInt(String(query.page ?? '1'), 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(String(query.limit ?? '60'), 10) || 60));
    const offset = (pageNum - 1) * limitNum;
    const whereSql = conditions.join(' AND ');

    const [countRow, rows] = await Promise.all([
      kanjiRepository.countFiltered(whereSql, params),
      kanjiRepository.findFiltered(whereSql, userId, params, limitNum, offset),
    ]);

    const ids = rows.map((r) => Number(r.id));
    const rRows = await kanjiRepository.findReadingsByKanjiIds(ids);
    const readingMap = new Map<number, { on: string[]; kun: string[] }>();
    for (const rr of rRows) {
      const kid = Number(rr.kanji_id);
      const cur = readingMap.get(kid) ?? { on: [], kun: [] };
      if (rr.reading_type === 'on') cur.on.push(String(rr.reading_kana));
      if (rr.reading_type === 'kun') cur.kun.push(String(rr.reading_kana));
      readingMap.set(kid, cur);
    }

    return {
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
    };
  },

  async getKanjiDetail(id: number, userId: number | null) {
    const k = await kanjiRepository.findById(id);
    if (!k) throw AppError.notFound('Không tìm thấy chữ Kanji.');

    const { readings, radicals, strokes, compounds, provenance, progress } =
      await kanjiRepository.findDetailRelations(id, userId);

    return {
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
          position: r.position ? String(r.position) : null,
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
    };
  },

  async checkWriting(id: number, input: CheckKanjiWritingInput, userId: number | null) {
    const k = await kanjiRepository.findBasicById(id);
    if (!k) throw AppError.notFound('Không tìm thấy chữ Kanji.');

    const strokes = await kanjiRepository.findStrokesByKanjiId(id);
    const validation = validateKanjiDrawing(
      strokes.map((s) => ({
        strokeNumber: Number(s.stroke_number),
        svgPath: String(s.svg_path),
        strokeType: s.stroke_type,
        startX: s.start_x !== null ? Number(s.start_x) : null,
        startY: s.start_y !== null ? Number(s.start_y) : null,
      })),
      input.strokes,
      input.canvasSize
    );

    let xpEarned = 0;
    if (userId) {
      const outcome = await recordSkillAttempt({
        userId,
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

    return { validation, xpEarned };
  },
};
