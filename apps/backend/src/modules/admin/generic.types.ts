import type { AdminFieldDef, AdminResourceDef } from '@sakura/shared';

export type GenericQueryParams = Record<string, unknown>;

export interface GenericListResult {
  resource: string;
  total: number;
  page: number;
  limit: number;
  items: Array<Record<string, unknown>>;
}

export type GenericResourceDef = AdminResourceDef;
export type GenericFieldDef = AdminFieldDef;
