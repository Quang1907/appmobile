import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as repo from './learningTopics.repository.js';
import * as service from './learningTopics.service.js';

const progressSchema = z.object({
  status: z.enum(['IN_PROGRESS', 'COMPLETED']).default('COMPLETED'),
  score: z.number().int().min(0).default(0),
  totalQuestions: z.number().int().min(0).default(0),
});

const categorySchema = z.object({
  name: z.string().min(1).max(160),
  japaneseName: z.string().max(160).nullable().optional(),
  slug: z.string().min(1).max(120),
  description: z.string().nullable().optional(),
  icon: z.string().max(64).optional(),
  colorHex: z.string().max(16).optional(),
  displayOrder: z.number().int().min(0).optional(),
  status: z.enum(['ACTIVE', 'HIDDEN', 'DRAFT']).optional(),
  sourceStatus: z.enum(['OFFICIAL', 'IMPORTED', 'AI_GENERATED', 'VERIFIED', 'REVIEW_REQUIRED']).optional(),
});

const topicSchema = z.object({
  categoryId: z.number().int().positive(),
  parentId: z.number().int().positive().nullable().optional(),
  name: z.string().min(1).max(180),
  japaneseName: z.string().max(180).nullable().optional(),
  slug: z.string().min(1).max(140),
  description: z.string().nullable().optional(),
  level: z.enum(['BEGINNER', 'ELEMENTARY', 'INTERMEDIATE', 'ADVANCED', 'ALL']).optional(),
  jlptLevel: z.string().max(16).nullable().optional(),
  icon: z.string().max(64).optional(),
  displayOrder: z.number().int().min(0).optional(),
  status: z.enum(['ACTIVE', 'HIDDEN', 'DRAFT']).optional(),
  sourceStatus: z.enum(['OFFICIAL', 'IMPORTED', 'AI_GENERATED', 'VERIFIED', 'REVIEW_REQUIRED']).optional(),
});

const lessonSchema = z.object({
  topicId: z.number().int().positive(),
  title: z.string().min(1).max(200),
  japaneseTitle: z.string().max(200).nullable().optional(),
  description: z.string().nullable().optional(),
  lessonOrder: z.number().int().min(1).optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional(),
  estimatedDuration: z.number().int().min(1).optional(),
  status: z.enum(['ACTIVE', 'HIDDEN', 'DRAFT']).optional(),
  sourceStatus: z.enum(['OFFICIAL', 'IMPORTED', 'AI_GENERATED', 'VERIFIED', 'REVIEW_REQUIRED']).optional(),
});

export async function listExercisesReview(req: Request, res: Response, next: NextFunction) {
  try {
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
    const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : undefined;
    const limitParam = typeof req.query.limit === 'string' ? req.query.limit : undefined;
    const limit = limitParam && limitParam !== 'ALL' ? Number(limitParam) : undefined;
    const items = await repo.listExercisesForReview({
      categoryId: Number.isFinite(categoryId) ? categoryId : undefined,
      difficulty,
      limit: limit && Number.isFinite(limit) ? limit : undefined,
    });
    res.json({ total: items.length, items });
  } catch (err) {
    next(err);
  }
}

export async function listAllTables(req: Request, res: Response, next: NextFunction) {
  try {
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
    const tables = await service.getAllTablesGrouped(Number.isFinite(categoryId) ? categoryId : undefined);
    const totalRows = tables.reduce((acc, t) => acc + t.rows.length, 0);
    res.json({ totalTables: tables.length, totalRows, tables });
  } catch (err) {
    next(err);
  }
}

export async function listCategories(req: Request, res: Response, next: NextFunction) {
  try {
    const includeHidden = req.query.includeHidden === '1' && req.user?.role === 'admin';
    const items = await service.getCategoriesOverview(includeHidden, req.user?.id);
    res.json({ total: items.length, items });
  } catch (err) {
    next(err);
  }
}

export async function listTopics(req: Request, res: Response, next: NextFunction) {
  try {
    const includeHidden = req.query.includeHidden === '1' && req.user?.role === 'admin';
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
    const level = typeof req.query.level === 'string' ? req.query.level : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const items = await service.getTopicsTree({
      categoryId: Number.isFinite(categoryId) ? categoryId : undefined,
      level,
      search,
      includeHidden,
      userId: req.user?.id,
    });
    res.json({ total: items.length, items });
  } catch (err) {
    next(err);
  }
}

export async function getTopicDetail(req: Request, res: Response, next: NextFunction) {
  try {
    const topicId = Number(req.params.id);
    if (!Number.isFinite(topicId)) {
      res.status(400).json({ error: 'INVALID_ID', message: 'ID chủ đề không hợp lệ.' });
      return;
    }
    const includeHidden = req.query.includeHidden === '1' && req.user?.role === 'admin';
    const detail = await service.getTopicDetailWithLessons(topicId, includeHidden, req.user?.id);
    if (!detail) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy chủ đề.' });
      return;
    }
    res.json(detail);
  } catch (err) {
    next(err);
  }
}

export async function getLessonDetail(req: Request, res: Response, next: NextFunction) {
  try {
    const lessonId = Number(req.params.id);
    if (!Number.isFinite(lessonId)) {
      res.status(400).json({ error: 'INVALID_ID', message: 'ID bài học không hợp lệ.' });
      return;
    }
    const detail = await service.getLessonFullDetail(lessonId, req.user?.id);
    if (!detail) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bài học.' });
      return;
    }
    res.json(detail);
  } catch (err) {
    next(err);
  }
}

export async function recordLessonProgress(req: Request, res: Response, next: NextFunction) {
  try {
    const lessonId = Number(req.params.id);
    const parsed = progressSchema.parse(req.body ?? {});
    const result = await service.saveLessonProgress({
      userId: req.user!.id,
      lessonId,
      status: parsed.status,
      score: parsed.score,
      totalQuestions: parsed.totalQuestions,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ─── ADMIN HANDLERS ──────────────────────────────────────────────────────────
export async function adminCreateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = categorySchema.parse(req.body);
    const id = await repo.createCategory(parsed);
    res.status(201).json({ id, ...parsed });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    await repo.updateCategory(Number(req.params.id), req.body ?? {});
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteCategory(req: Request, res: Response, next: NextFunction) {
  try {
    await repo.softDeleteCategory(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function adminCreateTopic(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = topicSchema.parse(req.body);
    const id = await repo.createTopic(parsed);
    res.status(201).json({ id, ...parsed });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateTopic(req: Request, res: Response, next: NextFunction) {
  try {
    await repo.updateTopic(Number(req.params.id), req.body ?? {});
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteTopic(req: Request, res: Response, next: NextFunction) {
  try {
    await repo.softDeleteTopic(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function adminCloneTopic(req: Request, res: Response, next: NextFunction) {
  try {
    const targetCategoryId = Number(req.body?.targetCategoryId);
    const result = await service.cloneTopicToCategory(Number(req.params.id), targetCategoryId);
    if (!result) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy chủ đề gốc.' });
      return;
    }
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function adminCreateLesson(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = lessonSchema.parse(req.body);
    const id = await repo.createLesson(parsed);
    res.status(201).json({ id, ...parsed });
  } catch (err) {
    next(err);
  }
}

export async function adminAddContent(req: Request, res: Response, next: NextFunction) {
  try {
    const id = await repo.createContent(Number(req.params.id), req.body ?? {});
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
}

export async function adminAddExample(req: Request, res: Response, next: NextFunction) {
  try {
    const id = await repo.createExample(Number(req.params.id), req.body ?? {});
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
}

export async function adminAddExercise(req: Request, res: Response, next: NextFunction) {
  try {
    const id = await repo.createExercise(Number(req.params.id), req.body ?? {});
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
}

export async function adminLinkEntities(req: Request, res: Response, next: NextFunction) {
  try {
    const lessonId = Number(req.params.id);
    const type = req.body?.type as 'vocabulary' | 'kanji' | 'grammar';
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isFinite) : [];
    if (!['vocabulary', 'kanji', 'grammar'].includes(type) || ids.length === 0) {
      res.status(400).json({ error: 'INVALID_PAYLOAD', message: 'Cần truyền type (vocabulary|kanji|grammar) và mảng ids.' });
      return;
    }
    await repo.linkLessonEntities(lessonId, type, ids);
    res.json({ ok: true, linked: ids.length });
  } catch (err) {
    next(err);
  }
}

export async function adminExportCsv(_req: Request, res: Response, next: NextFunction) {
  try {
    const csv = await service.exportTopicsCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sakura-learning-topics.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}

export async function adminBulkImport(req: Request, res: Response, next: NextFunction) {
  try {
    const rows = Array.isArray(req.body?.items) ? req.body.items : [];
    let imported = 0;
    for (const row of rows) {
      if (row.type === 'category' && row.name && row.slug) {
        await repo.createCategory({
          name: String(row.name),
          japaneseName: row.japaneseName ?? null,
          slug: String(row.slug),
          description: row.description ?? null,
          sourceStatus: 'IMPORTED',
        });
        imported++;
      } else if (row.type === 'topic' && row.categoryId && row.name && row.slug) {
        await repo.createTopic({
          categoryId: Number(row.categoryId),
          parentId: row.parentId ? Number(row.parentId) : null,
          name: String(row.name),
          japaneseName: row.japaneseName ?? null,
          slug: String(row.slug),
          description: row.description ?? null,
          sourceStatus: 'IMPORTED',
        });
        imported++;
      }
    }
    res.json({ ok: true, imported });
  } catch (err) {
    next(err);
  }
}
