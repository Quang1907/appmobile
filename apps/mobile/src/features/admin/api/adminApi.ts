import type { AdminEntitySearchKey, AdminLookupKey, AdminResourceDef } from '@sakura/shared';
import { apiRequest } from '../../../lib/api';

export interface AdminLookupOption {
  id: number;
  label: string;
  sublabel?: string;
  code?: string;
  colorHex?: string;
  jlptCode?: string;
}

export type AdminLookupsMap = Record<AdminLookupKey, AdminLookupOption[]>;

export interface AdminCatalogItem {
  name: string;
  labelVi: string;
  descriptionVi: string;
  group: string;
  icon: string;
  count: number;
  custom: boolean;
  readOnly: boolean;
  noCreate: boolean;
}

export interface AdminOverviewResponse {
  stats: {
    users: number;
    vocabulary: number;
    kanji: number;
    grammar: number;
    sentences?: number;
    readingPassages?: number;
    aiGenerations: number;
    aiEstimatedCostUsd: number;
    provenanceRecords: number;
    totalResources?: number;
  };
  resources: AdminCatalogItem[];
}

export interface AdminListResponse {
  total: number;
  page?: number;
  limit?: number;
  items: Array<Record<string, unknown>>;
}

function resourceBasePath(def: AdminResourceDef): string {
  return def.custom ? `/admin/${def.name}` : `/admin/r/${def.name}`;
}

export function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>('/admin/overview');
}

export function fetchAdminLookups(): Promise<{ lookups: AdminLookupsMap }> {
  return apiRequest<{ lookups: AdminLookupsMap }>('/admin/lookups');
}

export function searchAdminEntities(
  entity: AdminEntitySearchKey,
  options: { q?: string; id?: number | string; limit?: number } = {}
): Promise<{ entity: string; items: AdminLookupOption[] }> {
  const qs = new URLSearchParams();
  qs.set('entity', entity);
  if (options.q?.trim()) qs.set('q', options.q.trim());
  if (options.id !== undefined && options.id !== null && String(options.id).trim() !== '') {
    qs.set('id', String(options.id));
  }
  if (options.limit) qs.set('limit', String(options.limit));
  return apiRequest<{ entity: string; items: AdminLookupOption[] }>(`/admin/entity-search?${qs.toString()}`);
}

export function fetchAdminList(
  def: AdminResourceDef,
  params: {
    page?: number;
    limit?: number;
    search?: string;
    filters?: Record<string, string>;
  }
): Promise<AdminListResponse> {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.search?.trim()) qs.set('search', params.search.trim());
  for (const [k, v] of Object.entries(params.filters ?? {})) {
    if (v && v !== 'ALL') qs.set(k, v);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<AdminListResponse>(`${resourceBasePath(def)}${suffix}`);
}

export function fetchAdminDetail(
  def: AdminResourceDef,
  id: number | string
): Promise<{ item: Record<string, unknown> }> {
  return apiRequest<{ item: Record<string, unknown> }>(`${resourceBasePath(def)}/${id}`);
}

export function createAdminRecord(
  def: AdminResourceDef,
  body: Record<string, unknown>
): Promise<{ created: boolean; item: Record<string, unknown>; generatedResetCode?: string }> {
  return apiRequest<{ created: boolean; item: Record<string, unknown>; generatedResetCode?: string }>(
    resourceBasePath(def),
    {
      method: 'POST',
      body,
    }
  );
}

export function updateAdminRecord(
  def: AdminResourceDef,
  id: number | string,
  body: Record<string, unknown>
): Promise<{ updated: boolean; item: Record<string, unknown> }> {
  return apiRequest<{ updated: boolean; item: Record<string, unknown> }>(`${resourceBasePath(def)}/${id}`, {
    method: 'PUT',
    body,
  });
}

export function deleteAdminRecord(
  def: AdminResourceDef,
  id: number | string
): Promise<{ deleted: boolean; id: number }> {
  return apiRequest<{ deleted: boolean; id: number }>(`${resourceBasePath(def)}/${id}`, {
    method: 'DELETE',
  });
}

export function rebuildAdminOfflinePackage(id: number): Promise<{ rebuilt: boolean; item: Record<string, unknown> }> {
  return apiRequest<{ rebuilt: boolean; item: Record<string, unknown> }>(`/admin/offline-packages/${id}/rebuild`, {
    method: 'POST',
  });
}

export function promoteAdminAiGeneration(
  id: number,
  body?: { textJa?: string; readingKana?: string; meaningVi?: string }
): Promise<{ promoted: boolean; sentenceId: number | null; textJa: string; meaningVi: string }> {
  return apiRequest(`/admin/ai-generations/${id}/promote`, {
    method: 'POST',
    body: body ?? {},
  });
}
