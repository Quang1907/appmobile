import type { ResultSetHeader } from 'mysql2/promise';
import { executeSql, pool, queryOne, queryRows } from '../../db/pool.js';
import type { ReadingUpsertInput } from './reading.types.js';

export async function findReadingPassageById(id: number) {
  return queryOne(
    `SELECT rp.*, jl.code AS jlpt_code, ls.lesson_number, ls.title_vi AS lesson_title_vi
     FROM reading_passages rp
     JOIN jlpt_levels jl ON jl.id = rp.jlpt_level_id
     LEFT JOIN lessons ls ON ls.id = rp.lesson_id
     WHERE rp.id = ?`,
    [id]
  );
}

export async function findReadingPassageQuestionsById(id: number) {
  return queryRows(
    `SELECT id, question_order, question_ja, question_kana, question_vi,
            options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
     FROM reading_passage_questions
     WHERE passage_id = ?
     ORDER BY question_order ASC, id ASC`,
    [id]
  );
}

export async function findReadingPassagesPaginated(
  whereClause: string,
  params: unknown[],
  limit: number,
  offset: number
) {
  return Promise.all([
    queryOne(
      `SELECT COUNT(*) AS total FROM reading_passages rp JOIN jlpt_levels jl ON jl.id = rp.jlpt_level_id ${whereClause}`,
      params
    ),
    queryRows(
      `SELECT rp.id, rp.slug, rp.jlpt_level_id, jl.code AS jlpt_code, rp.lesson_id,
              rp.title_ja, rp.title_vi, rp.sort_order, rp.is_official,
              (SELECT COUNT(*) FROM reading_passage_questions q WHERE q.passage_id = rp.id) AS question_count
       FROM reading_passages rp
       JOIN jlpt_levels jl ON jl.id = rp.jlpt_level_id
       ${whereClause}
       ORDER BY jl.sort_order ASC, rp.sort_order ASC, rp.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    ),
  ]);
}

export async function readingPassageExists(id: number) {
  const row = await queryOne('SELECT id FROM reading_passages WHERE id = ?', [id]);
  return Boolean(row);
}

export async function insertReadingPassageWithQuestions(data: ReadingUpsertInput): Promise<number> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO reading_passages (
         slug, jlpt_level_id, lesson_id, title_ja, title_vi, text_ja, reading_kana,
         translation_vi, audio_asset_id, sort_order, is_official
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.slug,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.titleJa,
        data.titleVi,
        data.textJa,
        data.readingKana,
        data.translationVi,
        data.audioAssetId ?? null,
        data.sortOrder,
        data.isOfficial ? 1 : 0,
      ]
    );
    const newId = Number(result.insertId);
    if (data.questions && data.questions.length > 0) {
      for (let i = 0; i < data.questions.length; i++) {
        const q = data.questions[i]!;
        const safeIdx = Math.min(q.correctIndex, Math.max(0, q.optionsJson.length - 1));
        await conn.execute(
          `INSERT INTO reading_passage_questions (
             passage_id, question_order, question_ja, question_kana, question_vi,
             options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newId,
            q.questionOrder ?? i + 1,
            q.questionJa ?? null,
            q.questionKana ?? null,
            q.questionVi,
            q.optionsJaJson ? JSON.stringify(q.optionsJaJson) : null,
            q.optionsKanaJson ? JSON.stringify(q.optionsKanaJson) : null,
            JSON.stringify(q.optionsJson),
            safeIdx,
            q.explanationVi,
          ]
        );
      }
    }
    await conn.commit();
    return newId;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateReadingPassageWithQuestions(
  id: number,
  data: ReadingUpsertInput
): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `UPDATE reading_passages
       SET slug = ?, jlpt_level_id = ?, lesson_id = ?, title_ja = ?, title_vi = ?,
           text_ja = ?, reading_kana = ?, translation_vi = ?, audio_asset_id = ?,
           sort_order = ?, is_official = ?
       WHERE id = ?`,
      [
        data.slug,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.titleJa,
        data.titleVi,
        data.textJa,
        data.readingKana,
        data.translationVi,
        data.audioAssetId ?? null,
        data.sortOrder,
        data.isOfficial ? 1 : 0,
        id,
      ]
    );
    if (data.questions !== undefined) {
      await conn.execute('DELETE FROM reading_passage_questions WHERE passage_id = ?', [id]);
      for (let i = 0; i < data.questions.length; i++) {
        const q = data.questions[i]!;
        const safeIdx = Math.min(q.correctIndex, Math.max(0, q.optionsJson.length - 1));
        await conn.execute(
          `INSERT INTO reading_passage_questions (
             passage_id, question_order, question_ja, question_kana, question_vi,
             options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            q.questionOrder ?? i + 1,
            q.questionJa ?? null,
            q.questionKana ?? null,
            q.questionVi,
            q.optionsJaJson ? JSON.stringify(q.optionsJaJson) : null,
            q.optionsKanaJson ? JSON.stringify(q.optionsKanaJson) : null,
            JSON.stringify(q.optionsJson),
            safeIdx,
            q.explanationVi,
          ]
        );
      }
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteReadingPassageById(id: number): Promise<number> {
  const result = await executeSql('DELETE FROM reading_passages WHERE id = ?', [id]);
  return result.affectedRows;
}
