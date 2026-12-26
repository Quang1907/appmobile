import { kanaToRomaji } from '@sakura/shared';
import { AppError } from '../../shared/errors/AppError.js';
import { sha256Hex } from '../../shared/utils/crypto.js';
import { formatSqlDateTime } from '../../shared/utils/formatters.js';
import { normalizeJlptCode, parsePagination } from '../../shared/utils/parse.js';
import { markCombinationsStale } from '../ai/grammarVocabQc.service.js';
import { markAffectedSentencesStale } from '../ai/sentenceValidation.service.js';
import { invalidateGrammarCaches } from '../grammar/grammar.service.js';
import * as grammarRepo from './grammar.repository.js';
import type {
  GrammarUpsertInput,
  ListAdminGrammarQuery,
  ListAdminSentencesQuery,
  SentenceUpsertInput,
} from './grammar.types.js';

export async function loadGrammarAdminDetail(id: number) {
  const row = await grammarRepo.findGrammarById(id);
  if (!row) return null;

  const [patterns, rules, examples] = await grammarRepo.findGrammarChildren(id);

  return {
    id: Number(row.id),
    slug: String(row.slug),
    titleJa: String(row.title_ja),
    titleRomaji: String(row.title_romaji),
    meaningVi: String(row.meaning_vi),
    meaningEn: String(row.meaning_en),
    jlptLevelId: Number(row.jlpt_level_id),
    jlptCode: String(row.jlpt_code),
    lessonId: row.lesson_id ? Number(row.lesson_id) : null,
    lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
    lessonTitleVi: row.lesson_title_vi ? String(row.lesson_title_vi) : null,
    audioAssetId: row.audio_asset_id ? Number(row.audio_asset_id) : null,
    summaryVi: String(row.summary_vi),
    detailedExplanationVi: String(row.detailed_explanation_vi),
    nuanceVi: row.nuance_vi ? String(row.nuance_vi) : null,
    followingClauseRuleVi: String(row.following_clause_rule_vi),
    exceptionsVi: row.exceptions_vi ? String(row.exceptions_vi) : null,
    sortOrder: Number(row.sort_order),
    isOfficial: Boolean(row.is_official),
    createdAt: formatSqlDateTime(row.created_at),
    updatedAt: formatSqlDateTime(row.updated_at),
    patterns: patterns.map((p) => ({
      id: Number(p.id),
      patternOrder: Number(p.pattern_order),
      formulaJa: String(p.formula_ja),
      formulaVi: String(p.formula_vi),
      connectorJa: String(p.connector_ja),
      connectorKana: String(p.connector_kana),
      notesVi: p.notes_vi ? String(p.notes_vi) : null,
    })),
    compatibilityRules: rules.map((r) => ({
      id: Number(r.id),
      patternOrder: r.pattern_order ? Number(r.pattern_order) : null,
      wordTypeId: Number(r.word_type_id),
      wordTypeCode: String(r.word_type_code),
      wordTypeNameVi: String(r.word_type_name_vi),
      verbGroupId: r.verb_group_id ? Number(r.verb_group_id) : null,
      verbGroupCode: r.verb_group_code ? String(r.verb_group_code) : null,
      verbGroupNameVi: r.verb_group_name_vi ? String(r.verb_group_name_vi) : null,
      requiredConjugation: String(r.required_conjugation),
      prefixJa: String(r.prefix_ja),
      suffixJa: String(r.suffix_ja),
      suffixKana: String(r.suffix_kana),
      requiredTag: r.required_tag ? String(r.required_tag) : null,
      excludedTag: r.excluded_tag ? String(r.excluded_tag) : null,
      transitivityFilter: String(r.transitivity_filter),
      followingClauseType: String(r.following_clause_type),
      followingClauseHintVi: String(r.following_clause_hint_vi),
      transformationRuleVi: String(r.transformation_rule_vi),
      exceptionNotesVi: r.exception_notes_vi ? String(r.exception_notes_vi) : null,
      exampleBaseJa: r.example_base_ja ? String(r.example_base_ja) : null,
      exampleTransformedJa: r.example_transformed_ja ? String(r.example_transformed_ja) : null,
    })),
    examples: examples.map((e) => ({
      id: Number(e.id),
      patternOrder: e.pattern_order ? Number(e.pattern_order) : null,
      sentenceId: Number(e.sentence_id),
      targetVocabularyId: e.target_vocabulary_id ? Number(e.target_vocabulary_id) : null,
      conjugatedSegmentJa: String(e.conjugated_segment_ja),
      explanationVi: String(e.explanation_vi),
      sortOrder: Number(e.sort_order),
      textJa: String(e.text_ja),
      meaningVi: String(e.meaning_vi),
    })),
  };
}

export async function listGrammar(query: ListAdminGrammarQuery) {
  const { page, limit, offset } = parsePagination(query, { defaultLimit: 30, maxLimit: 200 });

  const conds: string[] = [];
  const params: unknown[] = [];

  const jlpt = normalizeJlptCode(query.jlpt);
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (typeof query.lessonId === 'string' && /^\d+$/.test(query.lessonId)) {
    conds.push('g.lesson_id = ?');
    params.push(Number(query.lessonId));
  }
  if (typeof query.search === 'string' && query.search.trim()) {
    const s = query.search.trim();
    const like = `%${s}%`;
    if (/^\d+$/.test(s)) {
      conds.push(
        '(g.id = ? OR g.slug LIKE ? OR g.title_ja LIKE ? OR g.title_romaji LIKE ? OR g.meaning_vi LIKE ?)'
      );
      params.push(Number(s), like, like, like, like);
    } else {
      conds.push(
        '(g.slug LIKE ? OR g.title_ja LIKE ? OR g.title_romaji LIKE ? OR g.meaning_vi LIKE ?)'
      );
      params.push(like, like, like, like);
    }
  }

  const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [countRow, rows] = await grammarRepo.findGrammarPaginated(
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
      slug: String(r.slug),
      titleJa: String(r.title_ja),
      titleRomaji: String(r.title_romaji),
      meaningVi: String(r.meaning_vi),
      jlptLevelId: Number(r.jlpt_level_id),
      jlptCode: String(r.jlpt_code),
      lessonId: r.lesson_id ? Number(r.lesson_id) : null,
      lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
      sortOrder: Number(r.sort_order),
      isOfficial: Boolean(r.is_official),
      patternCount: Number(r.pattern_count ?? 0),
      ruleCount: Number(r.rule_count ?? 0),
      exampleCount: Number(r.example_count ?? 0),
    })),
  };
}

export async function getGrammar(id: number) {
  const item = await loadGrammarAdminDetail(id);
  if (!item) {
    throw AppError.notFound('Không tìm thấy mẫu ngữ pháp.');
  }
  return { item };
}

export async function createGrammar(data: GrammarUpsertInput) {
  try {
    const newId = await grammarRepo.insertGrammarWithChildren(data);
    const item = await loadGrammarAdminDetail(newId);
    return { created: true, item };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'DUPLICATE', 'Slug ngữ pháp đã tồn tại.');
    }
    throw err;
  }
}

export async function updateGrammar(
  id: number,
  data: GrammarUpsertInput,
  actorUserId: number | null
) {
  const exists = await grammarRepo.grammarExists(id);
  if (!exists) {
    throw AppError.notFound('Không tìm thấy mẫu ngữ pháp cần cập nhật.');
  }
  try {
    await grammarRepo.updateGrammarWithChildren(id, data);
    await Promise.all([
      markAffectedSentencesStale({ grammarId: id, actorUserId }).catch(() => {}),
      markCombinationsStale({
        grammarId: id,
        reason: 'Quản trị viên đã cập nhật mẫu ngữ pháp.',
      }).catch(() => {}),
    ]);
    invalidateGrammarCaches();
    const item = await loadGrammarAdminDetail(id);
    return { updated: true, item };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'DUPLICATE', 'Slug ngữ pháp bị trùng.');
    }
    throw err;
  }
}

export async function deleteGrammar(id: number) {
  const affected = await grammarRepo.deleteGrammarById(id);
  if (affected === 0) {
    throw AppError.notFound('Không tìm thấy mẫu ngữ pháp cần xóa.');
  }
  return { deleted: true, id };
}

// Sentences CRUD
export async function loadSentenceDetail(id: number) {
  const row = await grammarRepo.findSentenceById(id);
  if (!row) return null;

  const tokens = await grammarRepo.findSentenceTokens(id);
  return {
    id: Number(row.id),
    canonicalHash: String(row.canonical_hash),
    textJa: String(row.text_ja),
    readingKana: String(row.reading_kana),
    romaji: String(row.romaji),
    meaningVi: String(row.meaning_vi),
    meaningEn: row.meaning_en ? String(row.meaning_en) : null,
    jlptLevelId: Number(row.jlpt_level_id),
    jlptCode: String(row.jlpt_code),
    lessonId: row.lesson_id ? Number(row.lesson_id) : null,
    lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
    grammarId: row.grammar_id ? Number(row.grammar_id) : null,
    grammarTitleJa: row.grammar_title_ja ? String(row.grammar_title_ja) : null,
    audioAssetId: row.audio_asset_id ? Number(row.audio_asset_id) : null,
    isOfficial: Boolean(row.is_official),
    createdAt: formatSqlDateTime(row.created_at),
    tokens: tokens.map((t) => ({
      id: Number(t.id),
      tokenOrder: Number(t.token_order),
      surfaceJa: String(t.surface_ja),
      readingKana: String(t.reading_kana),
      vocabularyId: t.vocabulary_id ? Number(t.vocabulary_id) : null,
      wordTypeCode: String(t.word_type_code),
      grammaticalRoleVi: String(t.grammatical_role_vi),
      isGrammarTarget: Boolean(t.is_grammar_target),
    })),
  };
}

export async function listSentences(query: ListAdminSentencesQuery) {
  const { page, limit, offset } = parsePagination(query, { defaultLimit: 30, maxLimit: 100 });

  const conds: string[] = [];
  const params: unknown[] = [];

  const jlpt = normalizeJlptCode(query.jlpt);
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (typeof query.grammarId === 'string' && /^\d+$/.test(query.grammarId)) {
    conds.push('s.grammar_id = ?');
    params.push(Number(query.grammarId));
  }
  if (typeof query.lessonId === 'string' && /^\d+$/.test(query.lessonId)) {
    conds.push('s.lesson_id = ?');
    params.push(Number(query.lessonId));
  }
  if (typeof query.search === 'string' && query.search.trim()) {
    const q = query.search.trim();
    const like = `%${q}%`;
    if (/^\d+$/.test(q)) {
      conds.push(
        '(s.id = ? OR s.text_ja LIKE ? OR s.reading_kana LIKE ? OR s.meaning_vi LIKE ?)'
      );
      params.push(Number(q), like, like, like);
    } else {
      conds.push('(s.text_ja LIKE ? OR s.reading_kana LIKE ? OR s.meaning_vi LIKE ?)');
      params.push(like, like, like);
    }
  }

  const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [countRow, rows] = await grammarRepo.findSentencesPaginated(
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
      textJa: String(r.text_ja),
      readingKana: String(r.reading_kana),
      romaji: String(r.romaji),
      meaningVi: String(r.meaning_vi),
      meaningEn: r.meaning_en ? String(r.meaning_en) : null,
      jlptLevelId: Number(r.jlpt_level_id),
      jlptCode: String(r.jlpt_code),
      lessonId: r.lesson_id ? Number(r.lesson_id) : null,
      grammarId: r.grammar_id ? Number(r.grammar_id) : null,
      grammarTitleJa: r.grammar_title_ja ? String(r.grammar_title_ja) : null,
      isOfficial: Boolean(r.is_official),
      tokenCount: Number(r.token_count ?? 0),
    })),
  };
}

export async function getSentence(id: number) {
  const item = await loadSentenceDetail(id);
  if (!item) {
    throw AppError.notFound('Không tìm thấy câu ví dụ.');
  }
  return { item };
}

export async function createSentence(data: SentenceUpsertInput) {
  const hash = sha256Hex(data.textJa);
  const romaji = (data.romaji && data.romaji.trim()) || kanaToRomaji(data.readingKana);
  try {
    const newId = await grammarRepo.insertSentenceWithTokens(data, hash, romaji);
    const item = await loadSentenceDetail(newId);
    return { created: true, item };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'DUPLICATE', 'Câu tiếng Nhật này đã tồn tại trong cơ sở dữ liệu.');
    }
    throw err;
  }
}

export async function updateSentence(
  id: number,
  data: SentenceUpsertInput,
  actorUserId: number | null
) {
  const exists = await grammarRepo.sentenceExists(id);
  if (!exists) {
    throw AppError.notFound('Không tìm thấy câu ví dụ cần cập nhật.');
  }
  const hash = sha256Hex(data.textJa);
  const romaji = (data.romaji && data.romaji.trim()) || kanaToRomaji(data.readingKana);
  try {
    await grammarRepo.updateSentenceWithTokens(id, data, hash, romaji);
    await markAffectedSentencesStale({
      sentenceId: id,
      actorUserId,
      reason: 'Quản trị viên đã cập nhật nội dung câu ví dụ — cần xác thực lại.',
    }).catch(() => {});
    const item = await loadSentenceDetail(id);
    return { updated: true, item };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'DUPLICATE', 'Nội dung câu tiếng Nhật bị trùng.');
    }
    throw err;
  }
}

export async function deleteSentence(id: number) {
  const affected = await grammarRepo.deleteSentenceById(id);
  if (affected === 0) {
    throw AppError.notFound('Không tìm thấy câu ví dụ cần xóa.');
  }
  return { deleted: true, id };
}
