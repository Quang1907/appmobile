import * as repo from './learningTopics.repository.js';

export async function getCategoriesOverview(includeHidden: boolean, userId?: number) {
  return repo.listCategories(includeHidden, userId);
}

export async function getTopicsTree(params: {
  categoryId?: number;
  level?: string;
  search?: string;
  includeHidden: boolean;
  userId?: number;
}) {
  const flat = await repo.listTopics(params);
  const byParent = new Map<number, typeof flat>();
  const roots: Array<(typeof flat)[number] & { subtopics: typeof flat }> = [];

  for (const t of flat) {
    if (t.parent_id) {
      const arr = byParent.get(t.parent_id) ?? [];
      arr.push(t);
      byParent.set(t.parent_id, arr);
    }
  }
  for (const t of flat) {
    if (!t.parent_id) {
      roots.push({ ...t, subtopics: byParent.get(t.id) ?? [] });
    }
  }
  return roots;
}

export async function getTopicDetailWithLessons(topicId: number, includeHidden: boolean, userId?: number) {
  const topic = await repo.getTopicById(topicId);
  if (!topic) return null;
  const [subtopics, lessons] = await Promise.all([
    repo.listSubtopics(topicId, includeHidden),
    repo.listLessonsByTopic(topicId, includeHidden, userId),
  ]);
  return { topic, subtopics, lessons };
}

export async function getLessonFullDetail(lessonId: number, userId?: number) {
  return repo.getLessonDetail(lessonId, userId);
}

export async function saveLessonProgress(params: {
  userId: number;
  lessonId: number;
  status: 'IN_PROGRESS' | 'COMPLETED';
  score: number;
  totalQuestions: number;
}) {
  await repo.upsertLessonProgress(params);
  return { ok: true };
}

export async function cloneTopicToCategory(topicId: number, targetCategoryId: number) {
  const src = await repo.getTopicById(topicId);
  if (!src) return null;
  const newSlug = `${src.slug}-copy-${Date.now().toString(36)}`;
  const newId = await repo.createTopic({
    categoryId: targetCategoryId,
    parentId: null,
    name: `${src.name} (Bản sao)`,
    japaneseName: src.japanese_name,
    slug: newSlug,
    description: src.description,
    level: src.level,
    jlptLevel: src.jlpt_level,
    icon: src.icon,
    displayOrder: src.display_order + 1,
    status: 'DRAFT',
    sourceStatus: src.source_status,
  });
  return { id: newId, slug: newSlug };
}

export async function exportTopicsCsv(): Promise<string> {
  const rows = await repo.exportAllTopicsFlat();
  const headers = [
    'category_slug',
    'category_name',
    'category_ja',
    'topic_id',
    'topic_slug',
    'topic_name',
    'topic_ja',
    'parent_id',
    'level',
    'jlpt_level',
    'status',
    'source_status',
  ];
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => esc(r[h])).join(','));
  }
  return '\uFEFF' + lines.join('\n');
}

export async function getAllTablesGrouped(categoryId?: number) {
  const flat = await repo.listAllTablesData(categoryId);
  const byLesson = new Map<
    number,
    {
      lessonId: number;
      lessonTitle: string;
      lessonJa: string | null;
      lessonDesc: string | null;
      categoryId: number;
      categoryName: string;
      categoryJa: string | null;
      categoryIcon: string;
      categoryColor: string;
      topicId: number;
      topicName: string;
      rows: Array<{
        id: number;
        contentType: string;
        title: string | null;
        japaneseText: string;
        reading: string | null;
        romaji: string | null;
        hanViet: string | null;
        vietnameseMeaning: string;
        explanation: string | null;
        imageUrl: string | null;
      }>;
    }
  >();

  for (const r of flat) {
    const lid = Number(r.lesson_id);
    let grp = byLesson.get(lid);
    if (!grp) {
      grp = {
        lessonId: lid,
        lessonTitle: String(r.lesson_title ?? ''),
        lessonJa: (r.lesson_ja as string | null) ?? null,
        lessonDesc: (r.lesson_desc as string | null) ?? null,
        categoryId: Number(r.category_id),
        categoryName: String(r.category_name ?? ''),
        categoryJa: (r.category_ja as string | null) ?? null,
        categoryIcon: String(r.category_icon ?? 'book'),
        categoryColor: String(r.category_color ?? '#E91E63'),
        topicId: Number(r.topic_id),
        topicName: String(r.topic_name ?? ''),
        rows: [],
      };
      byLesson.set(lid, grp);
    }
    let imageUrl: string | null = null;
    if (r.metadata) {
      const meta = typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata;
      if (meta && typeof meta.imageUrl === 'string') imageUrl = meta.imageUrl;
    }
    grp.rows.push({
      id: Number(r.content_id),
      contentType: String(r.content_type ?? 'ITEM'),
      title: (r.item_title as string | null) ?? null,
      japaneseText: String(r.japanese_text ?? ''),
      reading: (r.reading as string | null) ?? null,
      romaji: (r.romaji as string | null) ?? null,
      hanViet: (r.han_viet as string | null) ?? null,
      vietnameseMeaning: String(r.vietnamese_meaning ?? ''),
      explanation: (r.explanation as string | null) ?? null,
      imageUrl,
    });
  }

  return Array.from(byLesson.values());
}
