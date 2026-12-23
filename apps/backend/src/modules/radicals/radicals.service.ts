import { AppError } from '../../shared/errors/AppError.js';
import { radicalsRepository } from './radicals.repository.js';
import type { RadicalListQuery } from './radicals.types.js';

export const radicalsService = {
  async listRadicals(query: RadicalListQuery) {
    const conds: string[] = [];
    const params: unknown[] = [];

    if (query.search && query.search.trim().length > 0) {
      const like = `%${query.search.trim()}%`;
      conds.push('(r.character_ja LIKE ? OR r.variant_forms LIKE ? OR r.name_vi LIKE ? OR r.meaning_vi LIKE ? OR r.name_ja LIKE ?)');
      params.push(like, like, like, like, like);
    }
    if (query.strokes && /^\d+$/.test(query.strokes)) {
      conds.push('r.stroke_count = ?');
      params.push(Number(query.strokes));
    }

    const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = await radicalsRepository.findAll(where, params);

    return {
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
    };
  },

  async getRadicalDetail(id: number) {
    const rad = await radicalsRepository.findById(id);
    if (!rad) throw AppError.notFound('Không tìm thấy bộ thủ.');
    const kanjiList = await radicalsRepository.findLinkedKanji(id);
    return {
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
    };
  },
};
