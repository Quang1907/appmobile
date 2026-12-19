import { Router } from 'express';
import { queryOne, queryRows } from '../db/pool.js';

export const radicalsRouter = Router();

radicalsRouter.get('/', async (req, res, next) => {
  try {
    const { search, strokes } = req.query;
    const conds: string[] = [];
    const params: unknown[] = [];

    if (typeof search === 'string' && search.trim().length > 0) {
      const like = `%${search.trim()}%`;
      conds.push('(r.character_ja LIKE ? OR r.variant_forms LIKE ? OR r.name_vi LIKE ? OR r.meaning_vi LIKE ? OR r.name_ja LIKE ?)');
      params.push(like, like, like, like, like);
    }
    if (typeof strokes === 'string' && /^\d+$/.test(strokes)) {
      conds.push('r.stroke_count = ?');
      params.push(Number(strokes));
    }

    const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = await queryRows(
      `SELECT r.*,
        (SELECT COUNT(*) FROM kanji_radicals kr WHERE kr.radical_id = r.id) AS kanji_count
       FROM radicals r
       ${where}
       ORDER BY r.stroke_count ASC, r.radical_number ASC`,
      params
    );

    res.json({
      total: rows.length,
      items: rows.map((r) => ({
        id: Number(r.id),
        radicalNumber: Number(r.radical_number),
        characterJa: r.character_ja,
        variantForms: r.variant_forms,
        nameVi: r.name_vi,
        nameJa: r.name_ja,
        meaningVi: r.meaning_vi,
        meaningEn: r.meaning_en,
        strokeCount: Number(r.stroke_count),
        positionHint: r.position_hint,
        mnemonicVi: r.mnemonic_vi,
        kanjiCount: Number(r.kanji_count),
      })),
    });
  } catch (err) {
    next(err);
  }
});

radicalsRouter.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const rad = await queryOne('SELECT * FROM radicals WHERE id = ?', [id]);
    if (!rad) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bộ thủ.' });
      return;
    }

    const kanjiList = await queryRows(
      `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count, jl.code AS jlpt_code, kr.is_primary
       FROM kanji_radicals kr
       JOIN kanji k ON k.id = kr.kanji_id
       JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       WHERE kr.radical_id = ?
       ORDER BY jl.sort_order ASC, k.stroke_count ASC`,
      [id]
    );

    res.json({
      radical: {
        id: Number(rad.id),
        radicalNumber: Number(rad.radical_number),
        characterJa: rad.character_ja,
        variantForms: rad.variant_forms,
        nameVi: rad.name_vi,
        nameJa: rad.name_ja,
        meaningVi: rad.meaning_vi,
        meaningEn: rad.meaning_en,
        strokeCount: Number(rad.stroke_count),
        positionHint: rad.position_hint,
        mnemonicVi: rad.mnemonic_vi,
        kanjiList,
      },
    });
  } catch (err) {
    next(err);
  }
});
