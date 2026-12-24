import { AppError } from '../../shared/errors/AppError.js';
import { formatSqlDateTime } from '../../shared/utils/formatters.js';
import { normalizeJlptCode, parsePagination } from '../../shared/utils/parse.js';
import * as kanjiRepo from './kanji.repository.js';
import type {
  KanjiUpsertInput,
  ListAdminKanjiQuery,
  RadicalUpsertInput,
} from './kanji.types.js';

function computeUnicodeHex(ch: string): string {
  const cp = ch.codePointAt(0) ?? 0;
  return cp.toString(16).padStart(5, '0').toLowerCase();
}

export async function loadKanjiDetail(id: number) {
  const row = await kanjiRepo.findKanjiById(id);
  if (!row) return null;

  const [readings, radicals, strokes, vocab] = await kanjiRepo.findKanjiChildren(id);

  return {
    id: Number(row.id),
    characterJa: String(row.character_ja),
    unicodeHex: String(row.unicode_hex),
    hanViet: String(row.han_viet),
    meaningVi: String(row.meaning_vi),
    meaningEn: String(row.meaning_en),
    strokeCount: Number(row.stroke_count),
    jlptLevelId: Number(row.jlpt_level_id),
    jlptCode: String(row.jlpt_code),
    grade: row.grade ? Number(row.grade) : null,
    frequencyRank: row.frequency_rank ? Number(row.frequency_rank) : null,
    primaryRadicalId: row.primary_radical_id ? Number(row.primary_radical_id) : null,
    primaryRadicalChar: row.primary_radical_char ? String(row.primary_radical_char) : null,
    primaryRadicalNameVi: row.primary_radical_name_vi ? String(row.primary_radical_name_vi) : null,
    audioAssetId: row.audio_asset_id ? Number(row.audio_asset_id) : null,
    mnemonicVi: row.mnemonic_vi ? String(row.mnemonic_vi) : null,
    isOfficial: Boolean(row.is_official),
    createdAt: formatSqlDateTime(row.created_at),
    updatedAt: formatSqlDateTime(row.updated_at),
    readings: readings.map((r) => ({
      id: Number(r.id),
      readingType: String(r.reading_type) as 'on' | 'kun' | 'nanori',
      readingKana: String(r.reading_kana),
      readingRomaji: String(r.reading_romaji),
      isCommon: Boolean(r.is_common),
    })),
    radicals: radicals.map((r) => ({
      radicalId: Number(r.radical_id),
      radicalNumber: Number(r.radical_number),
      characterJa: String(r.character_ja),
      nameVi: String(r.name_vi),
      meaningVi: String(r.meaning_vi),
      isPrimary: Boolean(r.is_primary),
      position: r.position ? String(r.position) : null,
    })),
    strokes: strokes.map((s) => ({
      id: Number(s.id),
      strokeNumber: Number(s.stroke_number),
      svgPath: String(s.svg_path),
      strokeType: s.stroke_type ? String(s.stroke_type) : null,
      startX: s.start_x !== null && s.start_x !== undefined ? Number(s.start_x) : null,
      startY: s.start_y !== null && s.start_y !== undefined ? Number(s.start_y) : null,
      labelX: s.label_x !== null && s.label_x !== undefined ? Number(s.label_x) : null,
      labelY: s.label_y !== null && s.label_y !== undefined ? Number(s.label_y) : null,
    })),
    compoundVocabulary: vocab.map((v) => ({
      id: Number(v.vocabulary_id),
      vocabularyId: Number(v.vocabulary_id),
      isPrimaryExample: Boolean(v.is_primary_example),
      kanji: v.kanji ? String(v.kanji) : null,
      hiragana: String(v.hiragana),
      primaryMeaningVi: String(v.primary_meaning_vi),
    })),
  };
}

export async function listKanji(query: ListAdminKanjiQuery) {
  const { page, limit, offset } = parsePagination(query, { defaultLimit: 30, maxLimit: 100 });

  const conds: string[] = [];
  const params: unknown[] = [];

  const jlpt = normalizeJlptCode(query.jlpt);
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (typeof query.radicalId === 'string' && /^\d+$/.test(query.radicalId)) {
    conds.push('k.primary_radical_id = ?');
    params.push(Number(query.radicalId));
  }
  if (typeof query.search === 'string' && query.search.trim().length > 0) {
    const s = query.search.trim();
    const like = `%${s}%`;
    if (/^\d+$/.test(s)) {
      conds.push(
        '(k.id = ? OR k.character_ja LIKE ? OR k.han_viet LIKE ? OR k.meaning_vi LIKE ? OR k.meaning_en LIKE ?)'
      );
      params.push(Number(s), like, like, like, like);
    } else {
      conds.push(
        '(k.character_ja LIKE ? OR k.han_viet LIKE ? OR k.meaning_vi LIKE ? OR k.meaning_en LIKE ?)'
      );
      params.push(like, like, like, like);
    }
  }

  const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [countRow, rows] = await kanjiRepo.findKanjiPaginated(whereClause, params, limit, offset);

  return {
    total: Number(countRow?.total ?? 0),
    page,
    limit,
    items: rows.map((r) => ({
      id: Number(r.id),
      characterJa: String(r.character_ja),
      unicodeHex: String(r.unicode_hex),
      hanViet: String(r.han_viet),
      meaningVi: String(r.meaning_vi),
      meaningEn: String(r.meaning_en),
      strokeCount: Number(r.stroke_count),
      svgStrokeCount: Number(r.svg_stroke_count ?? 0),
      readingCount: Number(r.reading_count ?? 0),
      jlptLevelId: Number(r.jlpt_level_id),
      jlptCode: String(r.jlpt_code),
      primaryRadicalId: r.primary_radical_id ? Number(r.primary_radical_id) : null,
      primaryRadicalNameVi: r.primary_radical_name_vi ? String(r.primary_radical_name_vi) : null,
      isOfficial: Boolean(r.is_official),
    })),
  };
}

export async function getKanji(id: number) {
  const item = await loadKanjiDetail(id);
  if (!item) {
    throw AppError.notFound('Không tìm thấy chữ Kanji.');
  }
  return { item };
}

export async function createKanji(data: KanjiUpsertInput) {
  const unicodeHex = (data.unicodeHex && data.unicodeHex.trim()) || computeUnicodeHex(data.characterJa);
  try {
    const newId = await kanjiRepo.insertKanjiWithChildren(data, unicodeHex);
    const item = await loadKanjiDetail(newId);
    return { created: true, item };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'DUPLICATE', 'Chữ Kanji này đã tồn tại trong cơ sở dữ liệu.');
    }
    throw err;
  }
}

export async function updateKanji(id: number, data: KanjiUpsertInput) {
  const exists = await kanjiRepo.kanjiExists(id);
  if (!exists) {
    throw AppError.notFound('Không tìm thấy chữ Kanji cần cập nhật.');
  }
  const unicodeHex = (data.unicodeHex && data.unicodeHex.trim()) || computeUnicodeHex(data.characterJa);
  try {
    await kanjiRepo.updateKanjiWithChildren(id, data, unicodeHex);
    const item = await loadKanjiDetail(id);
    return { updated: true, item };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'DUPLICATE', 'Ký tự Kanji bị trùng với mục khác.');
    }
    throw err;
  }
}

export async function deleteKanji(id: number) {
  const affected = await kanjiRepo.deleteKanjiById(id);
  if (affected === 0) {
    throw AppError.notFound('Không tìm thấy chữ Kanji cần xóa.');
  }
  return { deleted: true, id };
}

// Radicals
function serializeRadical(r: Record<string, unknown>) {
  return {
    id: Number(r.id),
    radicalNumber: Number(r.radical_number),
    characterJa: String(r.character_ja),
    variantForms: r.variant_forms ? String(r.variant_forms) : null,
    nameVi: String(r.name_vi),
    nameJa: String(r.name_ja),
    meaningVi: String(r.meaning_vi),
    meaningEn: String(r.meaning_en),
    strokeCount: Number(r.stroke_count),
    positionHint: r.position_hint ? String(r.position_hint) : null,
    mnemonicVi: r.mnemonic_vi ? String(r.mnemonic_vi) : null,
    kanjiCount: r.kanji_count !== undefined ? Number(r.kanji_count) : undefined,
  };
}

export async function listRadicals(search?: string) {
  const conds: string[] = [];
  const params: unknown[] = [];
  if (typeof search === 'string' && search.trim()) {
    const like = `%${search.trim()}%`;
    conds.push(
      '(r.character_ja LIKE ? OR r.name_vi LIKE ? OR r.name_ja LIKE ? OR r.meaning_vi LIKE ? OR CAST(r.radical_number AS CHAR) = ?)'
    );
    params.push(like, like, like, like, search.trim());
  }
  const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const rows = await kanjiRepo.findRadicals(whereClause, params);
  return {
    total: rows.length,
    items: rows.map((r) => serializeRadical(r as Record<string, unknown>)),
  };
}

export async function getRadical(id: number) {
  const row = await kanjiRepo.findRadicalById(id);
  if (!row) {
    throw AppError.notFound('Không tìm thấy bộ thủ.');
  }
  return { item: serializeRadical(row as Record<string, unknown>) };
}

export async function createRadical(data: RadicalUpsertInput) {
  try {
    const newId = await kanjiRepo.insertRadical(data);
    const row = await kanjiRepo.findRadicalById(newId);
    return { created: true, item: row ? serializeRadical(row as Record<string, unknown>) : null };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'DUPLICATE', 'Số thứ tự bộ thủ đã tồn tại.');
    }
    throw err;
  }
}

export async function updateRadical(id: number, data: RadicalUpsertInput) {
  const affected = await kanjiRepo.updateRadicalById(id, data);
  if (affected === 0) {
    throw AppError.notFound('Không tìm thấy bộ thủ cần cập nhật.');
  }
  const row = await kanjiRepo.findRadicalById(id);
  return { updated: true, item: row ? serializeRadical(row as Record<string, unknown>) : null };
}

export async function deleteRadical(id: number) {
  const affected = await kanjiRepo.deleteRadicalById(id);
  if (affected === 0) {
    throw AppError.notFound('Không tìm thấy bộ thủ cần xóa.');
  }
  return { deleted: true, id };
}
