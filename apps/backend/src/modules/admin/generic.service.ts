import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z, type ZodTypeAny } from 'zod';
import {
  ADMIN_RESOURCES,
  getAdminResource,
  type AdminFieldDef,
  type AdminResourceDef,
} from '@sakura/shared';
import { cacheService } from '../../shared/cache/cacheService.js';
import { AppError } from '../../shared/errors/AppError.js';
import * as genericRepo from './generic.repository.js';
import type { GenericQueryParams } from './generic.types.js';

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
    throw new AppError(
      400,
      'INVALID_DATETIME',
      `Định dạng ngày giờ không hợp lệ: "${value}" (dùng YYYY-MM-DD HH:mm:ss).`
    );
  }
  return formatDateTime(d, dateOnly);
}

function columnFields(def: AdminResourceDef): AdminFieldDef[] {
  return def.fields.filter((f) => f.column && f.type !== 'children');
}

function serializeRow(
  def: AdminResourceDef,
  row: Record<string, unknown>
): Record<string, unknown> {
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
      base = z
        .union([z.boolean(), z.number(), z.string()])
        .transform((v) => v === true || v === 1 || v === '1' || v === 'true');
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
        if (v === null) continue;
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
            throw new AppError(400, 'INVALID_JSON', `Trường "${f.label}" phải là JSON hợp lệ.`);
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
      throw new AppError(400, 'VALIDATION_ERROR', `Trường "${f.label}" là bắt buộc.`);
    }
    values.set(f.column as string, v);
  }
  return values;
}

function resolveResource(resourceName: string): AdminResourceDef {
  const def = getAdminResource(resourceName);
  if (!def || def.custom) {
    throw new AppError(
      404,
      'RESOURCE_NOT_FOUND',
      `Không tìm thấy tài nguyên quản trị "${resourceName}".`
    );
  }
  return def;
}

function selectColumns(def: AdminResourceDef): string {
  return columnFields(def)
    .filter((f) => f.type !== 'password')
    .map((f) => `t.\`${f.column}\``)
    .join(', ');
}

export async function listGenericResource(resourceName: string, query: GenericQueryParams) {
  const def = resolveResource(resourceName);
  const page = Math.max(1, parseInt(String(query.page ?? '1'), 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(String(query.limit ?? '25'), 10) || 25));
  const offset = (page - 1) * limit;

  const conds: string[] = [];
  const params: unknown[] = [];

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const hasUserIdCol = def.fields.some((f) => f.column === 'user_id');
  if (search && def.searchColumns && def.searchColumns.length > 0) {
    const like = `%${search}%`;
    const parts = def.searchColumns.map((c) => `t.\`${c}\` LIKE ?`);
    params.push(...def.searchColumns.map(() => like));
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

  const filterKeys = new Set([...(def.filters ?? []).map((f) => f.key), 'userId']);
  for (const key of filterKeys) {
    const raw = query[key];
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

  const [countRow, rows] = await genericRepo.findGenericList({
    table: def.table,
    selectCols: selectColumns(def),
    whereClause,
    orderBy,
    whereParams: params,
    limit,
    offset,
  });

  return {
    resource: def.name,
    total: Number(countRow?.total ?? 0),
    page,
    limit,
    items: rows.map((r) => serializeRow(def, r as Record<string, unknown>)),
  };
}

export async function getGenericResourceDetail(resourceName: string, id: number) {
  const def = resolveResource(resourceName);
  const row = await genericRepo.findGenericById(
    def.table,
    selectColumns(def),
    def.primaryKey,
    id
  );
  if (!row) {
    throw AppError.notFound(`Không tìm thấy bản ghi ${def.labelVi} #${id}.`);
  }
  return { resource: def.name, item: serializeRow(def, row as Record<string, unknown>) };
}

export async function createGenericResource(
  resourceName: string,
  bodyInput: Record<string, unknown>
) {
  const def = resolveResource(resourceName);
  if (def.readOnly || def.noCreate) {
    throw new AppError(
      405,
      'METHOD_NOT_ALLOWED',
      `${def.labelVi} được hệ thống tự ghi nhận, không thể tạo thủ công.`
    );
  }
  if (def.name === 'users' && !bodyInput?.password) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Vui lòng nhập mật khẩu cho tài khoản mới (tối thiểu 8 ký tự).'
    );
  }

  let generatedResetCode: string | undefined;
  const rawBody: Record<string, unknown> = { ...(bodyInput ?? {}) };
  if (
    def.name === 'password-resets' &&
    (!rawBody.resetCode || String(rawBody.resetCode).trim() === '')
  ) {
    generatedResetCode = String(crypto.randomInt(100000, 999999));
    rawBody.resetCode = generatedResetCode;
  }

  const payload = buildPayloadSchema(def, 'create').parse(rawBody) as Record<string, unknown>;
  const values = await toColumnValues(def, payload, 'create');
  if (values.size === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Không có dữ liệu để tạo.');
  }

  const cols = Array.from(values.keys());
  const result = await genericRepo.insertGenericRow(
    def.table,
    cols,
    cols.map((c) => values.get(c))
  );

  const newId =
    def.primaryKey === 'id' ? Number(result.insertId) : Number(values.get(def.primaryKey));

  if (def.name === 'users') {
    await genericRepo.ensureUserSettingsRow(newId);
  }
  await invalidateCachesIfNeeded(def.name);

  const row = await genericRepo.findGenericById(
    def.table,
    selectColumns(def),
    def.primaryKey,
    newId
  );
  return {
    created: true,
    resource: def.name,
    item: row ? serializeRow(def, row as Record<string, unknown>) : null,
    ...(generatedResetCode ? { generatedResetCode } : {}),
  };
}

export async function updateGenericResource(
  resourceName: string,
  id: number,
  bodyInput: Record<string, unknown>,
  actorUserId?: number
) {
  const def = resolveResource(resourceName);
  if (def.readOnly) {
    throw new AppError(405, 'METHOD_NOT_ALLOWED', `${def.labelVi} chỉ cho phép xem và xóa.`);
  }
  const exists = await genericRepo.genericRowExists(def.table, def.primaryKey, id);
  if (!exists) {
    throw AppError.notFound(`Không tìm thấy bản ghi ${def.labelVi} #${id}.`);
  }

  if (def.name === 'users' && actorUserId === id) {
    if (bodyInput?.role && bodyInput.role !== 'admin') {
      throw new AppError(
        400,
        'SELF_DEMOTION_FORBIDDEN',
        'Bạn không thể tự hạ quyền Admin của chính mình.'
      );
    }
    if (bodyInput?.isActive === false) {
      throw new AppError(
        400,
        'SELF_LOCK_FORBIDDEN',
        'Bạn không thể tự khóa tài khoản Admin đang đăng nhập.'
      );
    }
  }

  const payload = buildPayloadSchema(def, 'update').parse(bodyInput ?? {}) as Record<
    string,
    unknown
  >;
  const values = await toColumnValues(def, payload, 'update');
  if (values.size === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Không có trường nào để cập nhật.');
  }

  const cols = Array.from(values.keys());
  await genericRepo.updateGenericRow(
    def.table,
    def.primaryKey,
    id,
    cols,
    cols.map((c) => values.get(c))
  );
  await invalidateCachesIfNeeded(def.name);

  const row = await genericRepo.findGenericById(
    def.table,
    selectColumns(def),
    def.primaryKey,
    id
  );
  return {
    updated: true,
    resource: def.name,
    item: row ? serializeRow(def, row as Record<string, unknown>) : null,
  };
}

export async function deleteGenericResource(
  resourceName: string,
  id: number,
  actorUserId?: number
) {
  const def = resolveResource(resourceName);
  if (def.name === 'users' && actorUserId === id) {
    throw new AppError(
      400,
      'SELF_DELETE_FORBIDDEN',
      'Bạn không thể xóa tài khoản Admin đang đăng nhập.'
    );
  }
  const result = await genericRepo.deleteGenericRow(def.table, def.primaryKey, id);
  if (result.affectedRows === 0) {
    throw AppError.notFound(`Không tìm thấy bản ghi ${def.labelVi} #${id} để xóa.`);
  }
  await invalidateCachesIfNeeded(def.name);
  return { deleted: true, resource: def.name, id };
}

export async function getResourceCatalog() {
  const counts = await Promise.all(
    ADMIN_RESOURCES.map((r) => genericRepo.countTableRows(r.table))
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
