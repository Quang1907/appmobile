import type { JlptCode } from '@sakura/shared';

const VALID_JLPT_CODES = new Set<string>(['N5', 'N4', 'N3', 'N2', 'N1']);

export function normalizeJlptCode(value: unknown): JlptCode | null {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  return VALID_JLPT_CODES.has(upper) ? (upper as JlptCode) : null;
}

export function parseJsonStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      return [];
    }
  }
  return [];
}

export function parsePagination(
  query: { page?: unknown; limit?: unknown },
  opts: { defaultLimit?: number; maxLimit?: number } = {}
): { page: number; limit: number; offset: number } {
  const defaultLimit = opts.defaultLimit ?? 30;
  const maxLimit = opts.maxLimit ?? 100;
  const page = Math.max(1, parseInt(String(query.page ?? '1'), 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(String(query.limit ?? String(defaultLimit)), 10) || defaultLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}
