import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as repo from './mindmaps.repository.js';
import * as service from './mindmaps.service.js';

const progressSchema = z.object({
  status: z.enum(['NEW', 'LEARNING', 'LEARNED', 'MASTERED', 'REVIEW']),
});

export async function listMindMaps(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await repo.listMindMaps({
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      jlpt: typeof req.query.jlpt === 'string' ? req.query.jlpt : undefined,
      userId: req.user?.id,
    });
    res.json({ total: items.length, items });
  } catch (err) {
    next(err);
  }
}

export async function getMindMapDetail(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'INVALID_ID', message: 'ID sơ đồ không hợp lệ.' });
      return;
    }
    const detail = await repo.getMindMapFull(id, req.user?.id);
    if (!detail) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy sơ đồ tư duy.' });
      return;
    }
    res.json(detail);
  } catch (err) {
    next(err);
  }
}

export async function generateMindMap(req: Request, res: Response, next: NextFunction) {
  try {
    const queryStr = String(req.body?.query ?? '').trim();
    if (!queryStr) {
      res.status(400).json({ error: 'EMPTY_QUERY', message: 'Vui lòng nhập Kanji, từ tiếng Nhật hoặc từ khóa tiếng Việt.' });
      return;
    }
    const detail = await service.generateMindMapFromQuery(queryStr, req.user?.id);
    if (!detail) {
      res.status(404).json({
        error: 'NO_VERIFIED_DATA',
        message: `Không tìm thấy dữ liệu Kanji/Từ vựng đã xác minh trong hệ thống cho "${queryStr}".`,
      });
      return;
    }
    res.status(201).json(detail);
  } catch (err) {
    next(err);
  }
}

export async function updateNodeProgress(req: Request, res: Response, next: NextFunction) {
  try {
    const nodeId = Number(req.params.nodeId);
    const parsed = progressSchema.parse(req.body ?? {});
    await repo.upsertNodeProgress(req.user!.id, nodeId, parsed.status);
    res.json({ ok: true, nodeId, status: parsed.status });
  } catch (err) {
    next(err);
  }
}

export async function addNode(req: Request, res: Response, next: NextFunction) {
  try {
    const mindmapId = Number(req.params.id);
    const id = await repo.addNodeToMindMap(mindmapId, {
      ...(req.body ?? {}),
      verificationStatus: req.user?.role === 'admin' ? 'ADMIN_CREATED' : 'USER_CREATED',
    });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
}

export async function deleteNode(req: Request, res: Response, next: NextFunction) {
  try {
    await repo.deleteMindMapNode(Number(req.params.nodeId));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
