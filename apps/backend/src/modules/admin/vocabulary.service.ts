import { AppError } from '../../shared/errors/AppError.js';
import { formatSqlDateTime } from '../../shared/utils/formatters.js';
import { normalizeJlptCode, parsePagination } from '../../shared/utils/parse.js';
import { markCombinationsStale } from '../ai/grammarVocabQc.service.js';
import { invalidateGrammarCaches } from '../grammar/grammar.service.js';
import * as vocabRepo from './vocabulary.repository.js';
import type { ListAdminVocabQuery, VocabUpsertInput } from './vocabulary.types.js';

export async function loadVocabularyDetail(id: number) {
  const row = await vocabRepo.findVocabularyById(id);
  if (!row) return null;

  const [senses, tags, conjugations, kanjis] = await vocabRepo.findVocabularyChildren(id);

  return {
    id: Number(row.id),
    canonicalKey: String(row.canonical_key),
    kanji: row.kanji ? String(row.kanji) : null,
    hiragana: String(row.hiragana),
    katakana: row.katakana ? String(row.katakana) : null,
    romaji: String(row.romaji),
    hanViet: row.han_viet ? String(row.han_viet) : null,
    primaryMeaningVi: String(row.primary_meaning_vi),
    primaryMeaningEn: String(row.primary_meaning_en),
    wordTypeId: Number(row.word_type_id),
    wordTypeCode: String(row.word_type_code),
    wordTypeNameVi: String(row.word_type_name_vi),
    verbGroupId: row.verb_group_id ? Number(row.verb_group_id) : null,
    verbGroupCode: row.verb_group_code ? String(row.verb_group_code) : null,
    verbGroupNameVi: row.verb_group_name_vi ? String(row.verb_group_name_vi) : null,
    transitivity: String(row.transitivity),
    verbEnding: row.verb_ending ? String(row.verb_ending) : null,
    jlptLevelId: Number(row.jlpt_level_id),
    jlptCode: String(row.jlpt_code),
    lessonId: row.lesson_id ? Number(row.lesson_id) : null,
    lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
    lessonTitleVi: row.lesson_title_vi ? String(row.lesson_title_vi) : null,
    topicId: row.topic_id ? Number(row.topic_id) : null,
    topicNameVi: row.topic_name_vi ? String(row.topic_name_vi) : null,
    pitchAccent: row.pitch_accent ? String(row.pitch_accent) : null,
    frequencyRank: row.frequency_rank ? Number(row.frequency_rank) : null,
    audioAssetId: row.audio_asset_id ? Number(row.audio_asset_id) : null,
    imageAssetId: row.image_asset_id ? Number(row.image_asset_id) : null,
    usageNoteVi: row.usage_note_vi ? String(row.usage_note_vi) : null,
    isOfficial: Boolean(row.is_official),
    createdAt: formatSqlDateTime(row.created_at),
    updatedAt: formatSqlDateTime(row.updated_at),
    tags: tags.map((t) => String(t.tag)),
    senses: senses.map((s) => ({
      id: Number(s.id),
      senseOrder: Number(s.sense_order),
      meaningVi: String(s.meaning_vi),
      meaningEn: String(s.meaning_en),
      wordTypeId: s.word_type_id ? Number(s.word_type_id) : null,
      jlptLevelId: s.jlpt_level_id ? Number(s.jlpt_level_id) : null,
      nuanceVi: s.nuance_vi ? String(s.nuance_vi) : null,
      exampleJa: s.example_ja ? String(s.example_ja) : null,
      exampleVi: s.example_vi ? String(s.example_vi) : null,
    })),
    kanjiLinks: kanjis.map((k) => ({
      kanjiId: Number(k.kanji_id),
      isPrimaryExample: Boolean(k.is_primary_example),
      characterJa: String(k.character_ja),
      hanViet: String(k.han_viet),
      meaningVi: String(k.meaning_vi),
    })),
    conjugations: conjugations.map((c) => ({
      id: Number(c.id),
      formCode: String(c.form_code),
      formNameVi: String(c.form_name_vi),
      formNameJa: String(c.form_name_ja),
      conjugatedKanji: String(c.conjugated_kanji),
      conjugatedKana: String(c.conjugated_kana),
      conjugatedRomaji: String(c.conjugated_romaji),
      ruleExplanationVi: String(c.rule_explanation_vi),
      isIrregular: Boolean(c.is_irregular),
    })),
    kanjis: kanjis.map((k) => ({
      id: Number(k.kanji_id),
      characterJa: String(k.character_ja),
      hanViet: String(k.han_viet),
      meaningVi: String(k.meaning_vi),
      isPrimaryExample: Boolean(k.is_primary_example),
    })),
  };
}

export async function listVocabulary(query: ListAdminVocabQuery) {
  const { page, limit, offset } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });

  const conds: string[] = [];
  const params: unknown[] = [];

  const jlpt = normalizeJlptCode(query.jlpt);
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (typeof query.wordTypeId === 'string' && /^\d+$/.test(query.wordTypeId)) {
    conds.push('v.word_type_id = ?');
    params.push(Number(query.wordTypeId));
  }
  if (typeof query.verbGroupId === 'string' && /^\d+$/.test(query.verbGroupId)) {
    conds.push('v.verb_group_id = ?');
    params.push(Number(query.verbGroupId));
  }
  if (typeof query.lessonId === 'string' && /^\d+$/.test(query.lessonId)) {
    conds.push('v.lesson_id = ?');
    params.push(Number(query.lessonId));
  }
  if (typeof query.topicId === 'string' && /^\d+$/.test(query.topicId)) {
    conds.push('v.topic_id = ?');
    params.push(Number(query.topicId));
  }
  if (typeof query.search === 'string' && query.search.trim().length > 0) {
    const s = query.search.trim();
    const like = `%${s}%`;
    if (/^\d+$/.test(s)) {
      conds.push(
        '(v.id = ? OR v.kanji LIKE ? OR v.hiragana LIKE ? OR v.romaji LIKE ? OR v.han_viet LIKE ? OR v.primary_meaning_vi LIKE ? OR v.primary_meaning_en LIKE ?)'
      );
      params.push(Number(s), like, like, like, like, like, like);
    } else {
      conds.push(
        '(v.kanji LIKE ? OR v.hiragana LIKE ? OR v.romaji LIKE ? OR v.han_viet LIKE ? OR v.primary_meaning_vi LIKE ? OR v.primary_meaning_en LIKE ?)'
      );
      params.push(like, like, like, like, like, like);
    }
  }

  const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [countRow, rows] = await vocabRepo.findVocabularyPaginated(
    whereClause,
    params,
    limit,
    offset
  );

  return {
    total: Number(countRow?.total ?? 0),
    page,
    limit,
    items: rows.map((r) => ({
      id: Number(r.id),
      kanji: r.kanji ? String(r.kanji) : null,
      hiragana: String(r.hiragana),
      romaji: String(r.romaji),
      hanViet: r.han_viet ? String(r.han_viet) : null,
      primaryMeaningVi: String(r.primary_meaning_vi),
      primaryMeaningEn: String(r.primary_meaning_en),
      wordTypeId: Number(r.word_type_id),
      wordTypeCode: String(r.word_type_code),
      wordTypeNameVi: String(r.word_type_name_vi),
      verbGroupId: r.verb_group_id ? Number(r.verb_group_id) : null,
      verbGroupCode: r.verb_group_code ? String(r.verb_group_code) : null,
      jlptLevelId: Number(r.jlpt_level_id),
      jlptCode: String(r.jlpt_code),
      lessonId: r.lesson_id ? Number(r.lesson_id) : null,
      lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
      topicId: r.topic_id ? Number(r.topic_id) : null,
      isOfficial: Boolean(r.is_official),
      senseCount: Number(r.sense_count ?? 0),
      conjugationCount: Number(r.conj_count ?? 0),
      tagCount: Number(r.tag_count ?? 0),
    })),
  };
}

export async function getVocabulary(id: number) {
  const item = await loadVocabularyDetail(id);
  if (!item) {
    throw AppError.notFound('Không tìm thấy từ vựng.');
  }
  return { item };
}

export async function createVocabulary(data: VocabUpsertInput) {
  try {
    const newId = await vocabRepo.insertVocabularyWithChildren(data);
    const item = await loadVocabularyDetail(newId);
    return { created: true, item };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(
        409,
        'DUPLICATE',
        'Từ vựng (Kanji + Hiragana) đã tồn tại trong hệ thống.'
      );
    }
    throw err;
  }
}

export async function updateVocabulary(id: number, data: VocabUpsertInput) {
  const exists = await vocabRepo.vocabularyExists(id);
  if (!exists) {
    throw AppError.notFound('Không tìm thấy từ vựng cần cập nhật.');
  }
  try {
    await vocabRepo.updateVocabularyWithChildren(id, data);
    await markCombinationsStale({
      vocabularyId: id,
      reason: 'Quản trị viên đã cập nhật từ vựng.',
    }).catch(() => {});
    invalidateGrammarCaches();
    const item = await loadVocabularyDetail(id);
    return { updated: true, item };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(
        409,
        'DUPLICATE',
        'Khóa từ vựng (Kanji + Hiragana) bị trùng với mục khác.'
      );
    }
    throw err;
  }
}

export async function deleteVocabulary(id: number) {
  const affected = await vocabRepo.deleteVocabularyById(id);
  if (affected === 0) {
    throw AppError.notFound('Không tìm thấy từ vựng cần xóa.');
  }
  return { deleted: true, id };
}
