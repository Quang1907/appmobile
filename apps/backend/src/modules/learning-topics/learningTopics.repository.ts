import type { RowDataPacket } from 'mysql2';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';
import type { LearningCategoryRow, LearningLessonRow, LearningTopicRow } from './learningTopics.types.js';

type AnyRow = RowDataPacket & Record<string, unknown>;

export async function listCategories(includeHidden: boolean, userId?: number): Promise<LearningCategoryRow[]> {
  const statusCond = includeHidden ? `c.deleted_at IS NULL` : `c.deleted_at IS NULL AND c.status = 'ACTIVE'`;
  return queryRows<LearningCategoryRow>(
    `SELECT c.*,
      (SELECT COUNT(*) FROM learning_topics t WHERE t.category_id = c.id AND t.parent_id IS NULL AND t.deleted_at IS NULL ${includeHidden ? '' : "AND t.status = 'ACTIVE'"}) AS topic_count,
      (SELECT COUNT(*) FROM learning_lessons l JOIN learning_topics t2 ON t2.id = l.topic_id WHERE t2.category_id = c.id AND l.deleted_at IS NULL AND t2.deleted_at IS NULL ${includeHidden ? '' : "AND l.status = 'ACTIVE'"}) AS lesson_count,
      ${
        userId
          ? `(SELECT COUNT(*) FROM learning_topic_progress p JOIN learning_lessons l2 ON l2.id = p.lesson_id JOIN learning_topics t3 ON t3.id = l2.topic_id WHERE p.user_id = ? AND p.status = 'COMPLETED' AND t3.category_id = c.id) AS completed_count`
          : `0 AS completed_count`
      }
     FROM learning_categories c
     WHERE ${statusCond}
     ORDER BY c.display_order ASC, c.id ASC`,
    userId ? [userId] : []
  );
}

export async function listTopics(params: {
  categoryId?: number;
  level?: string;
  search?: string;
  includeHidden: boolean;
  userId?: number;
}): Promise<LearningTopicRow[]> {
  const conds: string[] = ['t.deleted_at IS NULL'];
  const values: unknown[] = [];

  if (!params.includeHidden) {
    conds.push(`t.status = 'ACTIVE'`);
  }
  if (params.categoryId) {
    conds.push('t.category_id = ?');
    values.push(params.categoryId);
  }
  if (params.level && params.level !== 'ALL') {
    conds.push('(t.level = ? OR t.jlpt_level = ?)');
    values.push(params.level, params.level);
  }
  if (params.search && params.search.trim()) {
    const like = `%${params.search.trim()}%`;
    conds.push('(t.name LIKE ? OR t.japanese_name LIKE ? OR t.description LIKE ?)');
    values.push(like, like, like);
  }

  const completedSql = params.userId
    ? `(SELECT COUNT(*) FROM learning_topic_progress p JOIN learning_lessons l2 ON l2.id = p.lesson_id WHERE p.user_id = ? AND p.status = 'COMPLETED' AND l2.topic_id = t.id) AS completed_count`
    : `0 AS completed_count`;

  const allValues = params.userId ? [params.userId, ...values] : values;

  return queryRows<LearningTopicRow>(
    `SELECT t.*, c.name AS category_name,
      (SELECT l0.id FROM learning_lessons l0 WHERE l0.topic_id = t.id AND l0.deleted_at IS NULL ${params.includeHidden ? '' : "AND l0.status = 'ACTIVE'"} ORDER BY l0.lesson_order ASC, l0.id ASC LIMIT 1) AS first_lesson_id,
      (SELECT COUNT(*) FROM learning_lessons l WHERE l.topic_id = t.id AND l.deleted_at IS NULL ${params.includeHidden ? '' : "AND l.status = 'ACTIVE'"}) AS lesson_count,
      ${completedSql}
     FROM learning_topics t
     JOIN learning_categories c ON c.id = t.category_id
     WHERE ${conds.join(' AND ')}
     ORDER BY t.display_order ASC, t.id ASC`,
    allValues
  );
}

export async function getTopicById(topicId: number): Promise<LearningTopicRow | null> {
  return queryOne<LearningTopicRow>(
    `SELECT t.*, c.name AS category_name
     FROM learning_topics t
     JOIN learning_categories c ON c.id = t.category_id
     WHERE t.id = ? AND t.deleted_at IS NULL`,
    [topicId]
  );
}

export async function listSubtopics(parentId: number, includeHidden: boolean): Promise<LearningTopicRow[]> {
  return queryRows<LearningTopicRow>(
    `SELECT t.*,
      (SELECT COUNT(*) FROM learning_lessons l WHERE l.topic_id = t.id AND l.deleted_at IS NULL ${includeHidden ? '' : "AND l.status = 'ACTIVE'"}) AS lesson_count
     FROM learning_topics t
     WHERE t.parent_id = ? AND t.deleted_at IS NULL ${includeHidden ? '' : "AND t.status = 'ACTIVE'"}
     ORDER BY t.display_order ASC, t.id ASC`,
    [parentId]
  );
}

export async function listLessonsByTopic(topicId: number, includeHidden: boolean, userId?: number): Promise<LearningLessonRow[]> {
  const progressSelect = userId
    ? `COALESCE(p.status, 'NOT_STARTED') AS progress_status, COALESCE(p.score, 0) AS progress_score`
    : `'NOT_STARTED' AS progress_status, 0 AS progress_score`;
  const progressJoin = userId
    ? `LEFT JOIN learning_topic_progress p ON p.lesson_id = l.id AND p.user_id = ?`
    : '';
  const values = userId ? [userId, topicId] : [topicId];
  return queryRows<LearningLessonRow>(
    `SELECT l.*, ${progressSelect}
     FROM learning_lessons l
     ${progressJoin}
     WHERE l.topic_id = ? AND l.deleted_at IS NULL ${includeHidden ? '' : "AND l.status = 'ACTIVE'"}
     ORDER BY l.lesson_order ASC, l.id ASC`,
    values
  );
}

export async function getLessonDetail(lessonId: number, userId?: number) {
  const lesson = await queryOne<LearningLessonRow & { topic_name: string; category_name: string }>(
    `SELECT l.*, t.name AS topic_name, c.name AS category_name
     FROM learning_lessons l
     JOIN learning_topics t ON t.id = l.topic_id
     JOIN learning_categories c ON c.id = t.category_id
     WHERE l.id = ? AND l.deleted_at IS NULL`,
    [lessonId]
  );
  if (!lesson) return null;

  const [contents, examples, exercises, vocabulary, kanji, grammar, progress] = await Promise.all([
    queryRows<AnyRow>(
      `SELECT * FROM learning_contents WHERE lesson_id = ? ORDER BY display_order ASC, id ASC`,
      [lessonId]
    ),
    queryRows<AnyRow>(
      `SELECT * FROM learning_examples WHERE lesson_id = ? ORDER BY display_order ASC, id ASC`,
      [lessonId]
    ),
    queryRows<AnyRow>(
      `SELECT * FROM learning_exercises WHERE lesson_id = ? ORDER BY display_order ASC, id ASC`,
      [lessonId]
    ),
    queryRows<AnyRow>(
      `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.han_viet, v.primary_meaning_vi
       FROM learning_lesson_vocabulary llv
       JOIN vocabulary v ON v.id = llv.vocabulary_id
       WHERE llv.lesson_id = ?
       ORDER BY llv.display_order ASC`,
      [lessonId]
    ),
    queryRows<AnyRow>(
      `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count
       FROM learning_lesson_kanji llk
       JOIN kanji k ON k.id = llk.kanji_id
       WHERE llk.lesson_id = ?
       ORDER BY llk.display_order ASC`,
      [lessonId]
    ),
    queryRows<AnyRow>(
      `SELECT g.id, g.title_ja, g.meaning_vi, g.summary_vi
       FROM learning_lesson_grammar llg
       JOIN grammar g ON g.id = llg.grammar_id
       WHERE llg.lesson_id = ?
       ORDER BY llg.display_order ASC`,
      [lessonId]
    ),
    userId
      ? queryOne<AnyRow>(
          `SELECT status, score, total_questions, completed_at, last_studied_at
           FROM learning_topic_progress WHERE user_id = ? AND lesson_id = ?`,
          [userId, lessonId]
        )
      : Promise.resolve(null),
  ]);

  return {
    lesson,
    contents,
    examples,
    exercises: exercises.map((ex) => ({
      ...ex,
      options: typeof ex.options === 'string' ? JSON.parse(ex.options) : ex.options,
    })),
    vocabulary,
    kanji,
    grammar,
    progress,
  };
}

export async function upsertLessonProgress(params: {
  userId: number;
  lessonId: number;
  status: 'IN_PROGRESS' | 'COMPLETED';
  score: number;
  totalQuestions: number;
}) {
  await executeSql(
    `INSERT INTO learning_topic_progress (user_id, lesson_id, status, score, total_questions, completed_at, last_studied_at)
     VALUES (?, ?, ?, ?, ?, IF(? = 'COMPLETED', NOW(), NULL), NOW())
     ON DUPLICATE KEY UPDATE
       status = IF(status = 'COMPLETED', 'COMPLETED', VALUES(status)),
       score = GREATEST(score, VALUES(score)),
       total_questions = VALUES(total_questions),
       completed_at = COALESCE(completed_at, IF(VALUES(status) = 'COMPLETED', NOW(), NULL)),
       last_studied_at = NOW()`,
    [params.userId, params.lessonId, params.status, params.score, params.totalQuestions, params.status]
  );
}

// ─── ADMIN CRUD ──────────────────────────────────────────────────────────────
export async function createCategory(data: {
  name: string;
  japaneseName?: string | null;
  slug: string;
  description?: string | null;
  icon?: string;
  colorHex?: string;
  displayOrder?: number;
  status?: string;
  sourceStatus?: string;
}) {
  const res = await executeSql(
    `INSERT INTO learning_categories (name, japanese_name, slug, description, icon, color_hex, display_order, status, source_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.name,
      data.japaneseName ?? null,
      data.slug,
      data.description ?? null,
      data.icon ?? 'book',
      data.colorHex ?? '#E91E63',
      data.displayOrder ?? 99,
      data.status ?? 'ACTIVE',
      data.sourceStatus ?? 'OFFICIAL',
    ]
  );
  return res.insertId;
}

export async function updateCategory(id: number, patch: Record<string, unknown>) {
  const allowed = ['name', 'japanese_name', 'slug', 'description', 'icon', 'image', 'color_hex', 'display_order', 'status', 'source_status'];
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const key of allowed) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      vals.push(patch[key]);
    }
  }
  if (sets.length === 0) return;
  vals.push(id);
  await executeSql(`UPDATE learning_categories SET ${sets.join(', ')} WHERE id = ?`, vals);
}

export async function softDeleteCategory(id: number) {
  await executeSql(`UPDATE learning_categories SET deleted_at = NOW() WHERE id = ?`, [id]);
}

export async function createTopic(data: {
  categoryId: number;
  parentId?: number | null;
  name: string;
  japaneseName?: string | null;
  slug: string;
  description?: string | null;
  level?: string;
  jlptLevel?: string | null;
  icon?: string;
  displayOrder?: number;
  status?: string;
  sourceStatus?: string;
}) {
  const res = await executeSql(
    `INSERT INTO learning_topics (category_id, parent_id, name, japanese_name, slug, description, level, jlpt_level, icon, display_order, status, source_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.categoryId,
      data.parentId ?? null,
      data.name,
      data.japaneseName ?? null,
      data.slug,
      data.description ?? null,
      data.level ?? 'BEGINNER',
      data.jlptLevel ?? null,
      data.icon ?? 'sparkles',
      data.displayOrder ?? 99,
      data.status ?? 'ACTIVE',
      data.sourceStatus ?? 'OFFICIAL',
    ]
  );
  return res.insertId;
}

export async function updateTopic(id: number, patch: Record<string, unknown>) {
  const allowed = ['category_id', 'parent_id', 'name', 'japanese_name', 'slug', 'description', 'level', 'jlpt_level', 'icon', 'image', 'display_order', 'status', 'source_status'];
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const key of allowed) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      vals.push(patch[key]);
    }
  }
  if (sets.length === 0) return;
  vals.push(id);
  await executeSql(`UPDATE learning_topics SET ${sets.join(', ')} WHERE id = ?`, vals);
}

export async function softDeleteTopic(id: number) {
  await executeSql(`UPDATE learning_topics SET deleted_at = NOW() WHERE id = ?`, [id]);
}

export async function createLesson(data: {
  topicId: number;
  title: string;
  japaneseTitle?: string | null;
  description?: string | null;
  lessonOrder?: number;
  difficulty?: string;
  estimatedDuration?: number;
  status?: string;
  sourceStatus?: string;
}) {
  const res = await executeSql(
    `INSERT INTO learning_lessons (topic_id, title, japanese_title, description, lesson_order, difficulty, estimated_duration, status, source_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.topicId,
      data.title,
      data.japaneseTitle ?? null,
      data.description ?? null,
      data.lessonOrder ?? 1,
      data.difficulty ?? 'EASY',
      data.estimatedDuration ?? 10,
      data.status ?? 'ACTIVE',
      data.sourceStatus ?? 'OFFICIAL',
    ]
  );
  return res.insertId;
}

export async function createContent(lessonId: number, data: Record<string, unknown>) {
  const res = await executeSql(
    `INSERT INTO learning_contents (lesson_id, content_type, title, japanese_text, reading, romaji, han_viet, vietnamese_meaning, explanation, display_order, metadata, source_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      lessonId,
      data.content_type ?? 'ITEM',
      data.title ?? null,
      data.japanese_text,
      data.reading ?? null,
      data.romaji ?? null,
      data.han_viet ?? null,
      data.vietnamese_meaning,
      data.explanation ?? null,
      data.display_order ?? 1,
      data.metadata ? JSON.stringify(data.metadata) : null,
      data.source_status ?? 'OFFICIAL',
    ]
  );
  return res.insertId;
}

export async function createExample(lessonId: number, data: Record<string, unknown>) {
  const res = await executeSql(
    `INSERT INTO learning_examples (lesson_id, japanese_sentence, hiragana, romaji, vietnamese_translation, explanation, display_order, source_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      lessonId,
      data.japanese_sentence,
      data.hiragana ?? null,
      data.romaji ?? null,
      data.vietnamese_translation,
      data.explanation ?? null,
      data.display_order ?? 1,
      data.source_status ?? 'OFFICIAL',
    ]
  );
  return res.insertId;
}

export async function createExercise(lessonId: number, data: Record<string, unknown>) {
  const res = await executeSql(
    `INSERT INTO learning_exercises (lesson_id, exercise_type, question, options, correct_answer, explanation, difficulty, display_order, source_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      lessonId,
      data.exercise_type ?? 'MULTIPLE_CHOICE',
      data.question,
      JSON.stringify(data.options ?? []),
      data.correct_answer,
      data.explanation ?? null,
      data.difficulty ?? 'EASY',
      data.display_order ?? 1,
      data.source_status ?? 'OFFICIAL',
    ]
  );
  return res.insertId;
}

export async function linkLessonEntities(lessonId: number, type: 'vocabulary' | 'kanji' | 'grammar', ids: number[]) {
  const tableMap = {
    vocabulary: { table: 'learning_lesson_vocabulary', col: 'vocabulary_id' },
    kanji: { table: 'learning_lesson_kanji', col: 'kanji_id' },
    grammar: { table: 'learning_lesson_grammar', col: 'grammar_id' },
  };
  const cfg = tableMap[type];
  for (let i = 0; i < ids.length; i++) {
    await executeSql(
      `INSERT IGNORE INTO ${cfg.table} (lesson_id, ${cfg.col}, display_order) VALUES (?, ?, ?)`,
      [lessonId, ids[i], i + 1]
    );
  }
}

export async function exportAllTopicsFlat() {
  return queryRows<AnyRow>(
    `SELECT c.slug AS category_slug, c.name AS category_name, c.japanese_name AS category_ja,
            t.id AS topic_id, t.slug AS topic_slug, t.name AS topic_name, t.japanese_name AS topic_ja,
            t.parent_id, t.level, t.jlpt_level, t.status, t.source_status
     FROM learning_categories c
     LEFT JOIN learning_topics t ON t.category_id = c.id AND t.deleted_at IS NULL
     WHERE c.deleted_at IS NULL
     ORDER BY c.display_order ASC, t.display_order ASC`
  );
}

export async function listAllTablesData(categoryId?: number) {
  const cond = categoryId ? `AND cat.id = ?` : '';
  const vals = categoryId ? [categoryId] : [];
  return queryRows<AnyRow>(
    `SELECT
       cat.id AS category_id, cat.name AS category_name, cat.japanese_name AS category_ja,
       cat.icon AS category_icon, cat.color_hex AS category_color, cat.display_order AS category_order,
       t.id AS topic_id, t.name AS topic_name, t.japanese_name AS topic_ja,
       l.id AS lesson_id, l.title AS lesson_title, l.japanese_title AS lesson_ja, l.description AS lesson_desc,
       ct.id AS content_id, ct.content_type, ct.title AS item_title,
       ct.japanese_text, ct.reading, ct.romaji, ct.han_viet, ct.vietnamese_meaning, ct.explanation, ct.metadata, ct.display_order
     FROM learning_contents ct
     JOIN learning_lessons l ON l.id = ct.lesson_id AND l.deleted_at IS NULL AND l.status = 'ACTIVE'
     JOIN learning_topics t ON t.id = l.topic_id AND t.deleted_at IS NULL AND t.status = 'ACTIVE'
     JOIN learning_categories cat ON cat.id = t.category_id AND cat.deleted_at IS NULL AND cat.status = 'ACTIVE'
     WHERE 1=1 ${cond}
     ORDER BY cat.display_order ASC, t.display_order ASC, l.lesson_order ASC, ct.display_order ASC`,
    vals
  );
}

export async function listExercisesForReview(params: {
  categoryId?: number;
  difficulty?: string;
  limit?: number;
}) {
  const conds: string[] = [
    `l.deleted_at IS NULL`,
    `l.status = 'ACTIVE'`,
    `t.deleted_at IS NULL`,
    `cat.deleted_at IS NULL`,
  ];
  const vals: unknown[] = [];

  if (params.categoryId) {
    conds.push(`cat.id = ?`);
    vals.push(params.categoryId);
  }
  if (params.difficulty && params.difficulty !== 'ALL') {
    conds.push(`e.difficulty = ?`);
    vals.push(params.difficulty);
  }

  const limitSql = params.limit && params.limit > 0 ? `LIMIT ${Math.min(500, Math.floor(params.limit))}` : '';

  const rows = await queryRows<AnyRow>(
    `SELECT
       e.id, e.lesson_id, e.exercise_type, e.question, e.options, e.correct_answer, e.explanation, e.difficulty,
       l.title AS lesson_title, t.name AS topic_name,
       cat.id AS category_id, cat.name AS category_name, cat.color_hex AS category_color
     FROM learning_exercises e
     JOIN learning_lessons l ON l.id = e.lesson_id
     JOIN learning_topics t ON t.id = l.topic_id
     JOIN learning_categories cat ON cat.id = t.category_id
     WHERE ${conds.join(' AND ')}
     ORDER BY RAND()
     ${limitSql}`,
    vals
  );

  return rows.map((r) => ({
    id: Number(r.id),
    lessonId: Number(r.lesson_id),
    exerciseType: String(r.exercise_type ?? 'MULTIPLE_CHOICE'),
    question: String(r.question ?? ''),
    options: typeof r.options === 'string' ? (JSON.parse(r.options) as string[]) : ((r.options as string[]) ?? []),
    correctAnswer: String(r.correct_answer ?? ''),
    explanation: (r.explanation as string | null) ?? null,
    difficulty: String(r.difficulty ?? 'EASY'),
    lessonTitle: String(r.lesson_title ?? ''),
    topicName: String(r.topic_name ?? ''),
    categoryId: Number(r.category_id),
    categoryName: String(r.category_name ?? ''),
    categoryColor: String(r.category_color ?? '#E91E63'),
  }));
}
