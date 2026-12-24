import { AppError } from '../../shared/errors/AppError.js';
import { formatSqlDateTime } from '../../shared/utils/formatters.js';
import { normalizeJlptCode, parseJsonStringArray, parsePagination } from '../../shared/utils/parse.js';
import * as readingRepo from './reading.repository.js';
import type { ListAdminReadingQuery, ReadingUpsertInput } from './reading.types.js';

export async function loadReadingPassageDetail(id: number) {
  const row = await readingRepo.findReadingPassageById(id);
  if (!row) return null;

  const questions = await readingRepo.findReadingPassageQuestionsById(id);
  return {
    id: Number(row.id),
    slug: String(row.slug),
    jlptLevelId: Number(row.jlpt_level_id),
    jlptCode: String(row.jlpt_code),
    lessonId: row.lesson_id ? Number(row.lesson_id) : null,
    lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
    lessonTitleVi: row.lesson_title_vi ? String(row.lesson_title_vi) : null,
    titleJa: String(row.title_ja),
    titleVi: String(row.title_vi),
    textJa: String(row.text_ja),
    readingKana: String(row.reading_kana),
    translationVi: String(row.translation_vi),
    audioAssetId: row.audio_asset_id ? Number(row.audio_asset_id) : null,
    sortOrder: Number(row.sort_order),
    isOfficial: Boolean(row.is_official),
    createdAt: formatSqlDateTime(row.created_at),
    updatedAt: formatSqlDateTime(row.updated_at),
    questions: questions.map((q) => {
      const opts = parseJsonStringArray(q.options_json);
      const optsJa = parseJsonStringArray(q.options_ja_json);
      const optsKana = parseJsonStringArray(q.options_kana_json);
      return {
        id: Number(q.id),
        questionOrder: Number(q.question_order),
        questionJa: q.question_ja ? String(q.question_ja) : null,
        questionKana: q.question_kana ? String(q.question_kana) : null,
        questionVi: String(q.question_vi),
        optionsJaJson: optsJa.length > 0 ? optsJa : null,
        optionsKanaJson: optsKana.length > 0 ? optsKana : null,
        optionsJson: opts,
        correctIndex: Number(q.correct_index),
        explanationVi: String(q.explanation_vi),
      };
    }),
  };
}

export async function listReadingPassages(query: ListAdminReadingQuery) {
  const { page, limit, offset } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });

  const conds: string[] = [];
  const params: unknown[] = [];

  const jlpt = normalizeJlptCode(query.jlpt);
  if (jlpt) {
    conds.push('jl.code = ?');
    params.push(jlpt);
  }
  if (typeof query.lessonId === 'string' && /^\d+$/.test(query.lessonId)) {
    conds.push('rp.lesson_id = ?');
    params.push(Number(query.lessonId));
  }
  if (typeof query.search === 'string' && query.search.trim()) {
    const s = query.search.trim();
    const like = `%${s}%`;
    if (/^\d+$/.test(s)) {
      conds.push(
        '(rp.id = ? OR rp.slug LIKE ? OR rp.title_ja LIKE ? OR rp.title_vi LIKE ? OR rp.text_ja LIKE ?)'
      );
      params.push(Number(s), like, like, like, like);
    } else {
      conds.push('(rp.slug LIKE ? OR rp.title_ja LIKE ? OR rp.title_vi LIKE ? OR rp.text_ja LIKE ?)');
      params.push(like, like, like, like);
    }
  }

  const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [countRow, rows] = await readingRepo.findReadingPassagesPaginated(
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
      jlptLevelId: Number(r.jlpt_level_id),
      jlptCode: String(r.jlpt_code),
      lessonId: r.lesson_id ? Number(r.lesson_id) : null,
      titleJa: String(r.title_ja),
      titleVi: String(r.title_vi),
      sortOrder: Number(r.sort_order),
      isOfficial: Boolean(r.is_official),
      questionCount: Number(r.question_count ?? 0),
    })),
  };
}

export async function getReadingPassage(id: number) {
  const item = await loadReadingPassageDetail(id);
  if (!item) {
    throw AppError.notFound('Không tìm thấy bài đọc hiểu.');
  }
  return { item };
}

export async function createReadingPassage(data: ReadingUpsertInput) {
  try {
    const newId = await readingRepo.insertReadingPassageWithQuestions(data);
    const item = await loadReadingPassageDetail(newId);
    return { created: true, item };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'DUPLICATE', 'Slug bài đọc hiểu đã tồn tại.');
    }
    throw err;
  }
}

export async function updateReadingPassage(id: number, data: ReadingUpsertInput) {
  const exists = await readingRepo.readingPassageExists(id);
  if (!exists) {
    throw AppError.notFound('Không tìm thấy bài đọc hiểu cần cập nhật.');
  }
  try {
    await readingRepo.updateReadingPassageWithQuestions(id, data);
    const item = await loadReadingPassageDetail(id);
    return { updated: true, item };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'DUPLICATE', 'Slug bài đọc hiểu bị trùng với bài khác.');
    }
    throw err;
  }
}

export async function deleteReadingPassage(id: number) {
  const affected = await readingRepo.deleteReadingPassageById(id);
  if (affected === 0) {
    throw AppError.notFound('Không tìm thấy bài đọc hiểu cần xóa.');
  }
  return { deleted: true, id };
}
