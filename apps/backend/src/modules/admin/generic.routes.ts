import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type Request } from 'express';
import { z, type ZodTypeAny } from 'zod';
import {
  ADMIN_RESOURCES,
  getAdminResource,
  type AdminFieldDef,
  type AdminResourceDef,
} from '@sakura/shared';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';
import { cacheService } from '../../shared/cache/cacheService.js';

const METADATA_CACHE_RESOURCES = new Set([
  'topics',
  'word-types',
  'verb-groups',
  'data-sources',
  'chibi-items',
  'system-configs',
]);

async function invalidateCachesIfNeeded(resourceName: string) {
  if (METADATA_CACHE_RESOURCES.has(resourceName)) {
    await cacheService.del('jlpt:metadata');
  }
}

/**
 * Generic, registry-driven CRUD router for every non-bespoke admin resource.
 * Mounted at /api/admin/r/:resource
 */
export const adminGenericRouter = Router();

function httpError(status: number, message: string, code = 'REQUEST_ERROR') {
  const err = new Error(message) as Error & { status: number; code: string };
  err.status = status;
  err.code = code;
  return err;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDateTime(value: unknown, dateOnly = false): string | null {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (dateOnly) return date;
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Normalizes a client-provided date/time string to MySQL format. */
function toSqlDateTime(value: string | null | undefined, dateOnly: boolean): string | null {
  if (value === null || value === undefined || value.trim() === '') return null;
  const v = value.trim();
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    if (dateOnly) return date;
    return `${date} ${m[4] ?? '00'}:${m[5] ?? '00'}:${m[6] ?? '00'}`;
  }
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) {
    throw httpError(400, `Định dạng ngày giờ không hợp lệ: "${value}" (dùng YYYY-MM-DD HH:mm:ss).`, 'INVALID_DATETIME');
  }
  return formatDateTime(d, dateOnly);
}

function columnFields(def: AdminResourceDef): AdminFieldDef[] {
  return def.fields.filter((f) => f.column && f.type !== 'children');
}

function serializeRow(def: AdminResourceDef, row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of columnFields(def)) {
    if (f.type === 'password') continue;
    const raw = row[f.column as string];
    switch (f.type) {
      case 'bool':
        out[f.key] = raw === null || raw === undefined ? null : Boolean(Number(raw));
        break;
      case 'int':
      case 'fk':
      case 'decimal':
        out[f.key] = raw === null || raw === undefined ? null : Number(raw);
        break;
      case 'datetime':
        out[f.key] = formatDateTime(raw);
        break;
      case 'date':
        out[f.key] = formatDateTime(raw, true);
        break;
      case 'json':
        if (raw === null || raw === undefined) out[f.key] = null;
        else if (typeof raw === 'string') {
          try {
            out[f.key] = JSON.parse(raw);
          } catch {
            out[f.key] = raw;
          }
        } else out[f.key] = raw;
        break;
      default:
        out[f.key] = raw === null || raw === undefined ? null : String(raw);
    }
  }
  return out;
}

function buildFieldSchema(f: AdminFieldDef, mode: 'create' | 'update'): ZodTypeAny {
  const required = mode === 'create' && Boolean(f.required);
  let base: ZodTypeAny;

  switch (f.type) {
    case 'text':
    case 'textarea': {
      let s = z.string().trim();
      if (f.max) s = s.max(f.max, `Tối đa ${f.max} ký tự`);
      if (f.required) s = s.min(1, 'Không được để trống');
      base = s;
      break;
    }
    case 'password': {
      let s = z.string().min(f.min ?? 8, `Mật khẩu tối thiểu ${f.min ?? 8} ký tự`);
      if (f.max) s = s.max(f.max);
      base = s;
      break;
    }
    case 'int':
    case 'fk': {
      let n = z.coerce.number().int('Phải là số nguyên');
      if (f.min !== undefined) n = n.min(f.min, `Tối thiểu ${f.min}`);
      if (f.max !== undefined) n = n.max(f.max, `Tối đa ${f.max}`);
      if (f.type === 'fk') n = n.positive('Giá trị liên kết không hợp lệ');
      base = n;
      break;
    }
    case 'decimal': {
      let n = z.coerce.number();
      if (f.min !== undefined) n = n.min(f.min, `Tối thiểu ${f.min}`);
      if (f.max !== undefined) n = n.max(f.max, `Tối đa ${f.max}`);
      base = n;
      break;
    }
    case 'bool':
      base = z.union([z.boolean(), z.number(), z.string()]).transform((v) => v === true || v === 1 || v === '1' || v === 'true');
      break;
    case 'enum': {
      const values = (f.options ?? []).map((o) => o.value);
      base = values.length > 0 ? z.enum(values as [string, ...string[]]) : z.string();
      break;
    }
    case 'json':
      base = z.any();
      break;
    case 'datetime':
    case 'date':
      base = z.string();
      break;
    case 'tags':
      base = z.array(z.string());
      break;
    default:
      base = z.any();
  }

  if (required) return base;
  // Optional fields accept null / empty string to clear the value
  return z.union([base, z.null(), z.literal('')]).optional();
}

function buildPayloadSchema(def: AdminResourceDef, mode: 'create' | 'update') {
  const shape: Record<string, ZodTypeAny> = {};
  for (const f of columnFields(def)) {
    if (f.readOnly && !(mode === 'create' && f.createOnly)) continue;
    if (mode === 'update' && f.createOnly) continue;
    shape[f.key] = buildFieldSchema(f, mode);
  }
  return z.object(shape).passthrough();
}

async function toColumnValues(
  def: AdminResourceDef,
  payload: Record<string, unknown>,
  mode: 'create' | 'update'
): Promise<Map<string, unknown>> {
  const values = new Map<string, unknown>();
  for (const f of columnFields(def)) {
    if (f.readOnly && !(mode === 'create' && f.createOnly)) continue;
    if (mode === 'update' && f.createOnly) continue;

    const has = Object.prototype.hasOwnProperty.call(payload, f.key);
    let v: unknown = has ? payload[f.key] : undefined;

    if (!has || v === undefined) {
      if (mode === 'create' && f.defaultValue !== undefined) v = f.defaultValue;
      else continue;
    }
    if (v === '') v = null;

    switch (f.type) {
      case 'password':
        if (v === null) continue; // keep existing password on update
        v = await bcrypt.hash(String(v), 10);
        break;
      case 'bool':
        v = v === null ? null : v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
        break;
      case 'json':
        if (v !== null && typeof v === 'string') {
          try {
            v = JSON.stringify(JSON.parse(v));
          } catch {
            throw httpError(400, `Trường "${f.label}" phải là JSON hợp lệ.`, 'INVALID_JSON');
          }
        } else if (v !== null) {
          v = JSON.stringify(v);
        }
        break;
      case 'datetime':
        v = toSqlDateTime(v as string | null, false);
        break;
      case 'date':
        v = toSqlDateTime(v as string | null, true);
        break;
      case 'text':
        if (def.name === 'users' && f.key === 'email' && typeof v === 'string') v = v.toLowerCase();
        break;
      default:
        break;
    }

    if (v === null && f.required && mode === 'create') {
      throw httpError(400, `Trường "${f.label}" là bắt buộc.`, 'VALIDATION_ERROR');
    }
    values.set(f.column as string, v);
  }
  return values;
}

function resolveResource(req: Request): AdminResourceDef {
  const def = getAdminResource(String(req.params.resource));
  if (!def || def.custom) {
    throw httpError(404, `Không tìm thấy tài nguyên quản trị "${req.params.resource}".`, 'RESOURCE_NOT_FOUND');
  }
  return def;
}

function selectColumns(def: AdminResourceDef): string {
  return columnFields(def)
    .filter((f) => f.type !== 'password')
    .map((f) => `t.\`${f.column}\``)
    .join(', ');
}

// ---------------------------------------------------------------------------
// LIST (pagination, search, filters)
// ---------------------------------------------------------------------------
adminGenericRouter.get('/:resource', async (req, res, next) => {
  try {
    const def = resolveResource(req);
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit ?? '25'), 10) || 25));
    const offset = (page - 1) * limit;

    const conds: string[] = [];
    const params: unknown[] = [];

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const hasUserIdCol = def.fields.some((f) => f.column === 'user_id');
    if (search && def.searchColumns && def.searchColumns.length > 0) {
      const like = `%${search}%`;
      const parts = def.searchColumns.map((c) => `t.\`${c}\` LIKE ?`);
      params.push(...def.searchColumns.map(() => like));
      // Allow exact primary-key & user_id lookups in search too
      if (/^\d+$/.test(search)) {
        parts.push(`t.\`${def.primaryKey}\` = ?`);
        params.push(Number(search));
        if (hasUserIdCol && def.primaryKey !== 'user_id') {
          parts.push('t.`user_id` = ?');
          params.push(Number(search));
        }
      }
      conds.push(`(${parts.join(' OR ')})`);
    } else if (search && /^\d+$/.test(search)) {
      const parts = [`t.\`${def.primaryKey}\` = ?`];
      params.push(Number(search));
      if (hasUserIdCol && def.primaryKey !== 'user_id') {
        parts.push('t.`user_id` = ?');
        params.push(Number(search));
      }
      conds.push(`(${parts.join(' OR ')})`);
    }

    // Declared filters + any `userId` filter for per-user tables
    const filterKeys = new Set([...(def.filters ?? []).map((f) => f.key), 'userId']);
    for (const key of filterKeys) {
      const raw = req.query[key];
      if (typeof raw !== 'string' || raw === '') continue;
      const field = def.fields.find((f) => f.key === key && f.column);
      if (!field) continue;
      conds.push(`t.\`${field.column}\` = ?`);
      params.push(field.type === 'int' || field.type === 'fk' ? Number(raw) : raw);
    }

    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const orderBy = (def.defaultOrder ?? `${def.primaryKey} DESC`)
      .split(',')
      .map((p) => `t.${p.trim()}`)
      .join(', ');

    const [countRow, rows] = await Promise.all([
      queryOne(`SELECT COUNT(*) AS total FROM \`${def.table}\` t ${whereClause}`, params),
      queryRows(
        `SELECT ${selectColumns(def)} FROM \`${def.table}\` t ${whereClause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      ),
    ]);

    res.json({
      resource: def.name,
      total: Number(countRow?.total ?? 0),
      page,
      limit,
      items: rows.map((r) => serializeRow(def, r as Record<string, unknown>)),
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// DETAIL
// ---------------------------------------------------------------------------
adminGenericRouter.get('/:resource/:id', async (req, res, next) => {
  try {
    const def = resolveResource(req);
    const row = await queryOne(
      `SELECT ${selectColumns(def)} FROM \`${def.table}\` t WHERE t.\`${def.primaryKey}\` = ?`,
      [Number(req.params.id)]
    );
    if (!row) {
      res.status(404).json({ error: 'NOT_FOUND', message: `Không tìm thấy bản ghi ${def.labelVi} #${req.params.id}.` });
      return;
    }
    res.json({ resource: def.name, item: serializeRow(def, row as Record<string, unknown>) });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// CREATE
// ---------------------------------------------------------------------------
adminGenericRouter.post('/:resource', async (req, res, next) => {
  try {
    const def = resolveResource(req);
    if (def.readOnly || def.noCreate) {
      throw httpError(405, `${def.labelVi} được hệ thống tự ghi nhận, không thể tạo thủ công.`, 'METHOD_NOT_ALLOWED');
    }
    if (def.name === 'users' && !req.body?.password) {
      throw httpError(400, 'Vui lòng nhập mật khẩu cho tài khoản mới (tối thiểu 8 ký tự).', 'VALIDATION_ERROR');
    }

    let generatedResetCode: string | undefined;
    const rawBody: Record<string, unknown> = { ...(req.body ?? {}) };
    if (def.name === 'password-resets' && (!rawBody.resetCode || String(rawBody.resetCode).trim() === '')) {
      generatedResetCode = String(crypto.randomInt(100000, 999999));
      rawBody.resetCode = generatedResetCode;
    }

    const payload = buildPayloadSchema(def, 'create').parse(rawBody) as Record<string, unknown>;
    const values = await toColumnValues(def, payload, 'create');
    if (values.size === 0) throw httpError(400, 'Không có dữ liệu để tạo.', 'VALIDATION_ERROR');

    const cols = Array.from(values.keys());
    const result = await executeSql(
      `INSERT INTO \`${def.table}\` (${cols.map((c) => `\`${c}\``).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      cols.map((c) => values.get(c))
    );

    const newId = def.primaryKey === 'id' ? Number(result.insertId) : Number(values.get(def.primaryKey));

    // Resource-specific side effects
    if (def.name === 'users') {
      await executeSql('INSERT IGNORE INTO user_settings (user_id) VALUES (?)', [newId]);
    }
    await invalidateCachesIfNeeded(def.name);

    const row = await queryOne(
      `SELECT ${selectColumns(def)} FROM \`${def.table}\` t WHERE t.\`${def.primaryKey}\` = ?`,
      [newId]
    );
    res.status(201).json({
      created: true,
      resource: def.name,
      item: row ? serializeRow(def, row as Record<string, unknown>) : null,
      ...(generatedResetCode ? { generatedResetCode } : {}),
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// UPDATE (partial – only provided fields are updated)
// ---------------------------------------------------------------------------
adminGenericRouter.put('/:resource/:id', async (req, res, next) => {
  try {
    const def = resolveResource(req);
    if (def.readOnly) {
      throw httpError(405, `${def.labelVi} chỉ cho phép xem và xóa.`, 'METHOD_NOT_ALLOWED');
    }
    const id = Number(req.params.id);
    const existing = await queryOne(`SELECT \`${def.primaryKey}\` FROM \`${def.table}\` WHERE \`${def.primaryKey}\` = ?`, [id]);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: `Không tìm thấy bản ghi ${def.labelVi} #${id}.` });
      return;
    }

    if (def.name === 'users' && req.user?.id === id) {
      if (req.body?.role && req.body.role !== 'admin') {
        throw httpError(400, 'Bạn không thể tự hạ quyền Admin của chính mình.', 'SELF_DEMOTION_FORBIDDEN');
      }
      if (req.body?.isActive === false) {
        throw httpError(400, 'Bạn không thể tự khóa tài khoản Admin đang đăng nhập.', 'SELF_LOCK_FORBIDDEN');
      }
    }

    const payload = buildPayloadSchema(def, 'update').parse(req.body ?? {}) as Record<string, unknown>;
    const values = await toColumnValues(def, payload, 'update');
    if (values.size === 0) throw httpError(400, 'Không có trường nào để cập nhật.', 'VALIDATION_ERROR');

    const cols = Array.from(values.keys());
    await executeSql(
      `UPDATE \`${def.table}\` SET ${cols.map((c) => `\`${c}\` = ?`).join(', ')} WHERE \`${def.primaryKey}\` = ?`,
      [...cols.map((c) => values.get(c)), id]
    );
    await invalidateCachesIfNeeded(def.name);

    const row = await queryOne(
      `SELECT ${selectColumns(def)} FROM \`${def.table}\` t WHERE t.\`${def.primaryKey}\` = ?`,
      [id]
    );
    res.json({ updated: true, resource: def.name, item: row ? serializeRow(def, row as Record<string, unknown>) : null });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// DELETE
// ---------------------------------------------------------------------------
adminGenericRouter.delete('/:resource/:id', async (req, res, next) => {
  try {
    const def = resolveResource(req);
    const id = Number(req.params.id);
    if (def.name === 'users' && req.user?.id === id) {
      throw httpError(400, 'Bạn không thể xóa tài khoản Admin đang đăng nhập.', 'SELF_DELETE_FORBIDDEN');
    }
    const result = await executeSql(`DELETE FROM \`${def.table}\` WHERE \`${def.primaryKey}\` = ?`, [id]);
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: `Không tìm thấy bản ghi ${def.labelVi} #${id} để xóa.` });
      return;
    }
    await invalidateCachesIfNeeded(def.name);
    res.json({ deleted: true, resource: def.name, id });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Resource catalog with live row counts (for the CMS sidebar / dashboard)
// ---------------------------------------------------------------------------
export async function getResourceCatalog() {
  const counts = await Promise.all(
    ADMIN_RESOURCES.map(async (r) => {
      const row = await queryOne(`SELECT COUNT(*) AS c FROM \`${r.table}\``);
      return Number(row?.c ?? 0);
    })
  );
  return ADMIN_RESOURCES.map((r, i) => ({
    name: r.name,
    labelVi: r.labelVi,
    descriptionVi: r.descriptionVi,
    group: r.group,
    icon: r.icon,
    count: counts[i],
    custom: Boolean(r.custom),
    readOnly: Boolean(r.readOnly),
    noCreate: Boolean(r.noCreate),
  }));
}
