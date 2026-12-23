import { Ionicons } from '@expo/vector-icons';
import {
  ADMIN_GROUP_LABELS,
  ADMIN_RESOURCES,
  getAdminResource,
  type AdminEntitySearchKey,
  type AdminFieldDef,
  type AdminFilterDef,
  type AdminLookupKey,
  type AdminResourceDef,
  type AdminResourceGroup,
} from '@sakura/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { AdminResourceEditorModal } from '../components/AdminResourceEditorModal';
import { AdminSentenceQualityPanel } from '../components/AdminSentenceQualityPanel';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SectionHeader,
} from '../../../components/SakuraPrimitives';
import {
  createAdminRecord,
  deleteAdminRecord,
  fetchAdminDetail,
  fetchAdminList,
  fetchAdminLookups,
  fetchAdminOverview,
  promoteAdminAiGeneration,
  rebuildAdminOfflinePackage,
  searchAdminEntities,
  updateAdminRecord,
  type AdminLookupOption,
  type AdminLookupsMap,
} from '../api/adminApi';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

const GROUPS_ORDER: AdminResourceGroup[] = [
  'content',
  'curriculum',
  'media',
  'users',
  'learning',
  'ai',
  'system',
];

const PAGE_LIMIT = 20;

type FilterPickerState =
  | { kind: 'lookup'; filterKey: string; title: string; lookupKey: AdminLookupKey }
  | { kind: 'entity'; filterKey: string; title: string; entityKey: AdminEntitySearchKey };

export default function AdminDashboardScreen() {
  const theme = useSakuraTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const isWide = width >= 880;
  const user = useAppStore((s) => s.user);
  const isAdmin = user?.role === 'admin';

  // Active tab: 'overview' or any AdminResourceDef.name
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [activeGroupMobile, setActiveGroupMobile] = useState<AdminResourceGroup>('content');

  // Per-resource query state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [filterLabels, setFilterLabels] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);

  // Filter searchable picker state
  const [filterPicker, setFilterPicker] = useState<FilterPickerState | null>(null);
  const [filterPickerQuery, setFilterPickerQuery] = useState('');
  const [filterEntityResults, setFilterEntityResults] = useState<AdminLookupOption[]>([]);
  const [filterEntityLoading, setFilterEntityLoading] = useState(false);

  // Modal & action state
  const [editorState, setEditorState] = useState<{
    visible: boolean;
    mode: 'create' | 'edit' | 'view';
    recordId: number | string | null;
    initialData: Record<string, unknown> | null;
  }>({ visible: false, mode: 'create', recordId: null, initialData: null });
  const [loadingDetailId, setLoadingDetailId] = useState<number | string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number | string; title: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<number | string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const activeResource: AdminResourceDef | undefined = useMemo(
    () => (activeTab === 'overview' || activeTab === 'sentence_qc' ? undefined : getAdminResource(activeTab)),
    [activeTab]
  );

  // Debounce search cleanly
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Live search for entity filter modal
  useEffect(() => {
    if (!filterPicker || filterPicker.kind !== 'entity') return;
    let cancelled = false;
    setFilterEntityLoading(true);
    const t = setTimeout(() => {
      searchAdminEntities(filterPicker.entityKey, { q: filterPickerQuery, limit: 35 })
        .then((res) => {
          if (!cancelled) setFilterEntityResults(res.items);
        })
        .catch(() => {
          if (!cancelled) setFilterEntityResults([]);
        })
        .finally(() => {
          if (!cancelled) setFilterEntityLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [filterPicker, filterPickerQuery]);

  // Reset search/filter/page when switching resource
  const selectTab = (tab: string) => {
    setActiveTab(tab);
    setSearchInput('');
    setDebouncedSearch('');
    setFilters({});
    setFilterLabels({});
    setPage(1);
    setToast(null);
    const def = getAdminResource(tab);
    if (def) setActiveGroupMobile(def.group);
  };

  const overviewQuery = useQuery({
    queryKey: ['admin-overview'],
    enabled: isAdmin,
    queryFn: fetchAdminOverview,
  });

  const lookupsQuery = useQuery({
    queryKey: ['admin-lookups'],
    enabled: isAdmin,
    staleTime: 60_000,
    queryFn: fetchAdminLookups,
  });

  const listQuery = useQuery({
    queryKey: ['admin-list', activeResource?.name, page, debouncedSearch, filters],
    enabled: isAdmin && Boolean(activeResource),
    queryFn: () =>
      fetchAdminList(activeResource!, {
        page,
        limit: PAGE_LIMIT,
        search: debouncedSearch,
        filters,
      }),
  });

  const lookups: AdminLookupsMap | null = lookupsQuery.data?.lookups ?? null;

  const catalogCountMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of overviewQuery.data?.resources ?? []) {
      m.set(r.name, r.count);
    }
    return m;
  }, [overviewQuery.data]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    if (type === 'success') {
      sakuraAlert.success('Quản trị Sakura', text);
    } else {
      sakuraAlert.error('Lỗi thao tác quản trị', text);
    }
  };

  if (!isAdmin) {
    return (
      <SakuraScreen>
        <SakuraCard>
          <Text style={{ fontSize: 16, fontWeight: '900', color: theme.danger }}>
            🔒 Khu vực Quản trị hệ thống (Admin RBAC)
          </Text>
          <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginTop: 8, lineHeight: 20 }}>
            Chỉ tài khoản có quyền Quản trị viên (Admin) mới được phép truy cập hệ thống quản lý CRUD toàn bộ dữ liệu.
          </Text>
          {!user && (
            <SakuraButton
              title="Đăng nhập tài khoản Admin"
              icon="log-in-outline"
              onPress={() => router.push('/(auth)/login')}
              style={{ marginTop: 14 }}
            />
          )}
        </SakuraCard>
      </SakuraScreen>
    );
  }

  const getRecordPrimaryId = (def: AdminResourceDef, row: Record<string, unknown>): number | string => {
    const pkKey = def.primaryKey === 'user_id' ? 'userId' : def.primaryKey;
    return (row[pkKey] ?? row.id ?? '') as number | string;
  };

  const resolveFieldDisplay = (f: AdminFieldDef, val: unknown): string => {
    if (val === null || val === undefined || val === '') return '—';
    if (f.type === 'bool') return val ? 'Có' : 'Không';
    if (f.type === 'enum') {
      const opt = (f.options ?? []).find((o) => o.value === String(val));
      return opt ? opt.label : String(val);
    }
    if (f.type === 'fk' && f.lookup && lookups) {
      const found = lookups[f.lookup]?.find((o) => String(o.id) === String(val));
      return found ? found.label : `#${val}`;
    }
    const text = String(val);
    return text.length > 60 ? `${text.slice(0, 60)}…` : text;
  };

  const openCreateModal = () => {
    setEditorError(null);
    setEditorState({ visible: true, mode: 'create', recordId: null, initialData: null });
  };

  const openEditModal = async (row: Record<string, unknown>) => {
    if (!activeResource) return;
    const id = getRecordPrimaryId(activeResource, row);
    setEditorError(null);
    setLoadingDetailId(id);
    try {
      const detail = await fetchAdminDetail(activeResource, id);
      setEditorState({
        visible: true,
        mode: activeResource.readOnly ? 'view' : 'edit',
        recordId: id,
        initialData: detail.item,
      });
    } catch (e) {
      showToast('error', `Không tải được chi tiết bản ghi #${id}: ${(e as Error).message}`);
    } finally {
      setLoadingDetailId(null);
    }
  };

  const handleSaveRecord = async (payload: Record<string, unknown>) => {
    if (!activeResource) return;
    setSaving(true);
    setEditorError(null);
    try {
      if (editorState.mode === 'create') {
        const res = await createAdminRecord(activeResource, payload);
        const extraCode = res.generatedResetCode ? ` · Mã khôi phục vừa cấp: ${res.generatedResetCode}` : '';
        showToast('success', `Đã tạo mới thành công bản ghi trong "${activeResource.labelVi}"${extraCode}.`);
      } else if (editorState.recordId !== null) {
        await updateAdminRecord(activeResource, editorState.recordId, payload);
        showToast('success', `Đã cập nhật chi tiết #${editorState.recordId} trong "${activeResource.labelVi}".`);
      }
      setEditorState((s) => ({ ...s, visible: false }));
      await Promise.all([
        listQuery.refetch(),
        overviewQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ['admin-lookups'] }),
      ]);
    } catch (e) {
      setEditorError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!activeResource || !deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAdminRecord(activeResource, deleteTarget.id);
      showToast('success', `Đã xóa bản ghi #${deleteTarget.id} (${deleteTarget.title}).`);
      setDeleteTarget(null);
      await Promise.all([
        listQuery.refetch(),
        overviewQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ['admin-lookups'] }),
      ]);
    } catch (e) {
      showToast('error', `Không thể xóa #${deleteTarget.id}: ${(e as Error).message}`);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleRebuildPackage = async (id: number) => {
    setActionBusyId(id);
    try {
      const res = await rebuildAdminOfflinePackage(id);
      showToast('success', `Đã đóng gói lại gói Offline #${id} (phiên bản ${String(res.item?.version ?? '')}).`);
      await listQuery.refetch();
    } catch (e) {
      showToast('error', `Đóng gói lại thất bại: ${(e as Error).message}`);
    } finally {
      setActionBusyId(null);
    }
  };

  const handlePromoteAi = async (id: number) => {
    setActionBusyId(id);
    try {
      const res = await promoteAdminAiGeneration(id);
      showToast('success', `Đã duyệt câu "${res.textJa}" lên kho câu ví dụ chính thức!`);
      await Promise.all([listQuery.refetch(), overviewQuery.refetch()]);
    } catch (e) {
      showToast('error', (e as Error).message);
    } finally {
      setActionBusyId(null);
    }
  };

  const renderFilterControl = (flt: AdminFilterDef) => {
    const cur = filters[flt.key] ?? 'ALL';

    if (flt.type === 'entity' && flt.entitySearch) {
      const activeLabel = cur !== 'ALL' ? filterLabels[flt.key] || `#${cur}` : 'Tất cả';
      return (
        <View key={flt.key} style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textMuted }}>{flt.label}:</Text>
          <Pressable
            onPress={() => {
              setFilterPickerQuery('');
              setFilterEntityResults([]);
              setFilterPicker({
                kind: 'entity',
                filterKey: flt.key,
                title: flt.label,
                entityKey: flt.entitySearch!,
              });
            }}
            style={[
              styles.filterSelectBtn,
              {
                backgroundColor: cur !== 'ALL' ? theme.secondarySoft : theme.bgSoft,
                borderColor: cur !== 'ALL' ? theme.secondary : theme.border,
              },
            ]}
          >
            <Ionicons name="search-outline" size={13} color={cur !== 'ALL' ? theme.secondary : theme.textSecondary} />
            <Text style={{ fontSize: 12, fontWeight: '800', color: cur !== 'ALL' ? theme.secondary : theme.text }}>
              {activeLabel}
            </Text>
            <Ionicons name="chevron-down" size={13} color={theme.textSecondary} />
          </Pressable>
          {cur !== 'ALL' && (
            <Pressable
              onPress={() => {
                setFilters((prev) => ({ ...prev, [flt.key]: 'ALL' }));
                setFilterLabels((prev) => ({ ...prev, [flt.key]: '' }));
                setPage(1);
              }}
              hitSlop={6}
            >
              <Ionicons name="close-circle" size={16} color={theme.danger} />
            </Pressable>
          )}
        </View>
      );
    }

    const opts =
      flt.type === 'enum'
        ? flt.options ?? []
        : (lookups?.[flt.lookup!] ?? []).map((o) => ({ value: String(o.id), label: o.label }));

    // For large lookup lists (lessons, radicals, grammar...), show searchable selector instead of truncating!
    if (flt.type === 'lookup' && flt.lookup && opts.length > 12) {
      const currentOpt = opts.find((o) => o.value === cur);
      return (
        <View key={flt.key} style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textMuted }}>{flt.label}:</Text>
          <Pressable
            onPress={() => {
              setFilterPickerQuery('');
              setFilterPicker({
                kind: 'lookup',
                filterKey: flt.key,
                title: flt.label,
                lookupKey: flt.lookup!,
              });
            }}
            style={[
              styles.filterSelectBtn,
              {
                backgroundColor: cur !== 'ALL' ? theme.secondarySoft : theme.bgSoft,
                borderColor: cur !== 'ALL' ? theme.secondary : theme.border,
              },
            ]}
          >
            <Text
              style={{ fontSize: 12, fontWeight: '800', color: cur !== 'ALL' ? theme.secondary : theme.text, maxWidth: 260 }}
              numberOfLines={1}
            >
              {currentOpt ? currentOpt.label : `Tất cả (${opts.length})`}
            </Text>
            <Ionicons name="chevron-down" size={13} color={theme.textSecondary} />
          </Pressable>
          {cur !== 'ALL' && (
            <Pressable
              onPress={() => {
                setFilters((prev) => ({ ...prev, [flt.key]: 'ALL' }));
                setPage(1);
              }}
              hitSlop={6}
            >
              <Ionicons name="close-circle" size={16} color={theme.danger} />
            </Pressable>
          )}
        </View>
      );
    }

    return (
      <View key={flt.key} style={{ marginTop: 8 }}>
        <Text style={{ fontSize: 11, fontWeight: '800', color: theme.textMuted, marginBottom: 4 }}>{flt.label}:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Pressable
            onPress={() => {
              setFilters((prev) => ({ ...prev, [flt.key]: 'ALL' }));
              setPage(1);
            }}
            style={[
              styles.filterPill,
              {
                backgroundColor: cur === 'ALL' ? theme.primary : theme.bgSoft,
                borderColor: cur === 'ALL' ? theme.primary : theme.border,
              },
            ]}
          >
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: cur === 'ALL' ? '#FFF' : theme.textSecondary }}>
              Tất cả
            </Text>
          </Pressable>
          {opts.map((opt) => {
            const active = cur === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => {
                  setFilters((prev) => ({ ...prev, [flt.key]: opt.value }));
                  setPage(1);
                }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? theme.secondary : theme.bgSoft,
                    borderColor: active ? theme.secondary : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFF' : theme.text }}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  const renderOverview = () => {
    const st = overviewQuery.data?.stats;
    return (
      <SakuraStateView
        loading={overviewQuery.isLoading}
        error={overviewQuery.error ? (overviewQuery.error as Error).message : null}
        onRetry={() => overviewQuery.refetch()}
      >
        {st && (
          <>
            <SectionHeader title="Tổng quan hệ thống Sakura Japanese" />
            <View style={styles.kpiGrid}>
              {[
                { label: 'Người dùng', val: st.users, color: theme.primary, tab: 'users' },
                { label: 'Từ vựng', val: st.vocabulary, color: theme.secondary, tab: 'vocabulary' },
                { label: 'KanjiVG', val: st.kanji, color: theme.sky, tab: 'kanji' },
                { label: 'Ngữ pháp', val: st.grammar, color: theme.primary, tab: 'grammar' },
                { label: 'Câu ví dụ', val: st.sentences ?? catalogCountMap.get('sentences') ?? 0, color: theme.success, tab: 'sentences' },
                { label: 'Bài đọc hiểu', val: st.readingPassages ?? catalogCountMap.get('reading-passages') ?? 0, color: theme.secondary, tab: 'reading-passages' },
                { label: 'Lượt AI', val: st.aiGenerations, color: theme.warning, tab: 'ai-generations' },
                { label: 'Nguồn gốc dữ liệu', val: st.provenanceRecords, color: theme.success, tab: 'data-provenance' },
              ].map((k) => (
                <Pressable
                  key={k.label}
                  onPress={() => selectTab(k.tab)}
                  style={[
                    styles.kpiCard,
                    { width: isWide ? '23.8%' : '48%', backgroundColor: theme.card, borderColor: theme.border },
                  ]}
                >
                  <Text style={{ fontSize: 21, fontWeight: '900', color: k.color }}>{k.val.toLocaleString()}</Text>
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textSecondary, marginTop: 2 }}>
                    {k.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <SakuraCard style={{ marginTop: 10, padding: 12 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text }}>
                Chi phí AI tích lũy ước tính:{' '}
                <Text style={{ color: theme.secondary, fontWeight: '900' }}>
                  ${st.aiEstimatedCostUsd.toFixed(6)} USD
                </Text>{' '}
                · Toàn bộ hệ thống quản trị CRUD:{' '}
                <Text style={{ color: theme.primary, fontWeight: '900' }}>
                  {ADMIN_RESOURCES.length} phân hệ (bao phủ toàn bộ 45 bảng dữ liệu)
                </Text>
              </Text>
            </SakuraCard>

            {GROUPS_ORDER.map((group) => {
              const items = ADMIN_RESOURCES.filter((r) => r.group === group);
              return (
                <View key={group} style={{ marginTop: 14 }}>
                  <Text style={[styles.groupTitle, { color: theme.textMuted }]}>
                    {ADMIN_GROUP_LABELS[group].toUpperCase()} ({items.length})
                  </Text>
                  <View style={styles.catalogGrid}>
                    {items.map((r) => (
                      <Pressable
                        key={r.name}
                        onPress={() => selectTab(r.name)}
                        style={[
                          styles.catalogCard,
                          {
                            width: isWide ? '32%' : '48.2%',
                            backgroundColor: theme.card,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <Text style={{ fontSize: 14, fontWeight: '900', color: theme.text, flex: 1 }} numberOfLines={1}>
                            {r.labelVi}
                          </Text>
                          <View style={[styles.countChip, { backgroundColor: theme.primarySoft }]}>
                            <Text style={{ fontSize: 11, fontWeight: '900', color: theme.primary }}>
                              {(catalogCountMap.get(r.name) ?? 0).toLocaleString()}
                            </Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 4 }} numberOfLines={2}>
                          {r.descriptionVi}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              );
            })}
          </>
        )}
      </SakuraStateView>
    );
  };

  const renderResourceCrud = (def: AdminResourceDef) => {
    const total = listQuery.data?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));
    const items = listQuery.data?.items ?? [];
    const listFields = def.fields
      .filter((f) => f.inList && f.key !== def.titleKey && f.key !== def.subtitleKey && f.key !== 'id')
      .slice(0, 4);

    return (
      <View>
        {/* Resource Header + Create button */}
        <SakuraCard style={{ padding: 13 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 18, fontWeight: '900', color: theme.text }}>{def.labelVi}</Text>
                <View style={[styles.countChip, { backgroundColor: theme.secondarySoft }]}>
                  <Text style={{ fontSize: 11.5, fontWeight: '900', color: theme.secondary }}>
                    {total.toLocaleString()} bản ghi
                  </Text>
                </View>
                <View style={[styles.countChip, { backgroundColor: theme.bgSoft }]}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: theme.textMuted }}>
                    Bảng: {def.table}
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 3 }}>{def.descriptionVi}</Text>
            </View>
            {!def.readOnly && !def.noCreate && (
              <SakuraButton
                title="Thêm mới"
                icon="add-circle"
                onPress={openCreateModal}
                style={{ paddingVertical: 8, paddingHorizontal: 13 }}
              />
            )}
          </View>

          {/* Search input */}
          <View style={[styles.searchRow, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
            <Ionicons name="search" size={16} color={theme.textMuted} />
            <TextInput
              value={searchInput}
              onChangeText={setSearchInput}
              placeholder={`Tìm kiếm trong ${def.labelVi} (từ khóa, mã hoặc ID)...`}
              placeholderTextColor={theme.textMuted}
              style={{ flex: 1, fontSize: 13.5, color: theme.text, paddingVertical: 4 }}
            />
            {searchInput.length > 0 && (
              <Pressable onPress={() => setSearchInput('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={theme.textMuted} />
              </Pressable>
            )}
          </View>

          {/* Dynamic filter controls (enum pills, searchable lookup, live entity search) */}
          {(def.filters ?? []).map((flt) => renderFilterControl(flt))}
        </SakuraCard>

        {/* Feedback Toast */}
        {toast && (
          <View
            style={[
              styles.toastBox,
              {
                backgroundColor: toast.type === 'success' ? theme.successSoft : theme.dangerSoft,
                borderColor: toast.type === 'success' ? theme.success : theme.danger,
              },
            ]}
          >
            <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '800', color: theme.text }}>{toast.text}</Text>
            <Pressable onPress={() => setToast(null)} hitSlop={8}>
              <Ionicons name="close" size={16} color={theme.text} />
            </Pressable>
          </View>
        )}

        {/* Record List */}
        <View style={{ marginTop: 10 }}>
          <SakuraStateView
            loading={listQuery.isLoading}
            error={listQuery.error ? (listQuery.error as Error).message : null}
            empty={!listQuery.isLoading && items.length === 0}
            emptyTitle={`Chưa có bản ghi nào trong ${def.labelVi}`}
            emptySubtitle="Thử thay đổi bộ lọc/từ khóa tìm kiếm hoặc nhấn Thêm mới."
            onRetry={() => listQuery.refetch()}
          >
            {items.map((row) => {
              const id = getRecordPrimaryId(def, row);
              const rawTitle = row[def.titleKey] ?? (def.name === 'vocabulary' ? row.hiragana : `#${id}`);
              const rawSub = def.subtitleKey ? row[def.subtitleKey] : null;
              const titleText = String(rawTitle ?? `#${id}`);
              const subText = rawSub !== null && rawSub !== undefined ? String(rawSub) : null;

              return (
                <SakuraCard key={String(id)} style={styles.recordCard}>
                  <View style={styles.recordTop}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={[styles.idTag, { backgroundColor: theme.bgSoft, color: theme.textMuted }]}>
                          #{String(id)}
                        </Text>
                        <Text
                          style={{ fontSize: 15.5, fontWeight: '900', color: theme.text, flexShrink: 1 }}
                          numberOfLines={2}
                        >
                          {titleText}
                        </Text>
                        {def.name === 'vocabulary' && row.kanji ? (
                          <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.primary }}>
                            ({String(row.hiragana ?? '')})
                          </Text>
                        ) : null}
                      </View>
                      {subText && (
                        <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 3 }} numberOfLines={2}>
                          {subText}
                        </Text>
                      )}
                      <View style={styles.metaBadgesRow}>
                        {listFields.map((lf) => (
                          <View key={lf.key} style={[styles.metaChip, { backgroundColor: theme.bgSoft }]}>
                            <Text style={{ fontSize: 11, color: theme.textMuted, fontWeight: '700' }}>
                              {lf.label}:{' '}
                              <Text style={{ color: theme.text, fontWeight: '800' }}>
                                {resolveFieldDisplay(lf, row[lf.key])}
                              </Text>
                            </Text>
                          </View>
                        ))}
                        {def.name === 'vocabulary' && (
                          <View style={[styles.metaChip, { backgroundColor: theme.secondarySoft }]}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.secondary }}>
                              {Number(row.senseCount ?? 0)} nghĩa · {Number(row.conjugationCount ?? 0)} chia thể · {Number(row.tagCount ?? 0)} thẻ
                            </Text>
                          </View>
                        )}
                        {def.name === 'grammar' && (
                          <View style={[styles.metaChip, { backgroundColor: theme.secondarySoft }]}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.secondary }}>
                              {Number(row.patternCount ?? 0)} công thức · {Number(row.ruleCount ?? 0)} quy tắc · {Number(row.exampleCount ?? 0)} ví dụ
                            </Text>
                          </View>
                        )}
                        {def.name === 'kanji' && (
                          <View style={[styles.metaChip, { backgroundColor: theme.primarySoft }]}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.primary }}>
                              KanjiVG: {Number(row.svgStrokeCount ?? 0)} nét SVG · {Number(row.readingCount ?? 0)} cách đọc
                            </Text>
                          </View>
                        )}
                        {def.name === 'sentences' && (
                          <View style={[styles.metaChip, { backgroundColor: theme.secondarySoft }]}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.secondary }}>
                              {Number(row.tokenCount ?? 0)} thành phần câu
                            </Text>
                          </View>
                        )}
                        {def.name === 'reading-passages' && (
                          <View style={[styles.metaChip, { backgroundColor: theme.primarySoft }]}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.primary }}>
                              {Number(row.questionCount ?? 0)} câu hỏi đọc hiểu
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>

                  <View style={[styles.recordActions, { borderTopColor: theme.border }]}>
                    <Pressable
                      onPress={() => openEditModal(row)}
                      disabled={loadingDetailId === id}
                      style={[styles.rowActionBtn, { backgroundColor: theme.primarySoft }]}
                    >
                      {loadingDetailId === id ? (
                        <ActivityIndicator size="small" color={theme.primary} />
                      ) : (
                        <>
                          <Ionicons
                            name={def.readOnly ? 'eye-outline' : 'create-outline'}
                            size={14}
                            color={theme.primary}
                          />
                          <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>
                            {def.readOnly ? 'Xem chi tiết' : 'Chi tiết / Sửa'}
                          </Text>
                        </>
                      )}
                    </Pressable>

                    {def.name === 'offline-packages' && (
                      <Pressable
                        onPress={() => handleRebuildPackage(Number(id))}
                        disabled={actionBusyId === id}
                        style={[styles.rowActionBtn, { backgroundColor: theme.secondarySoft }]}
                      >
                        {actionBusyId === id ? (
                          <ActivityIndicator size="small" color={theme.secondary} />
                        ) : (
                          <>
                            <Ionicons name="sync-outline" size={14} color={theme.secondary} />
                            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary }}>
                              Đóng gói lại
                            </Text>
                          </>
                        )}
                      </Pressable>
                    )}

                    {def.name === 'ai-generations' && !row.isOfficial && (
                      <Pressable
                        onPress={() => handlePromoteAi(Number(id))}
                        disabled={actionBusyId === id}
                        style={[styles.rowActionBtn, { backgroundColor: theme.successSoft }]}
                      >
                        {actionBusyId === id ? (
                          <ActivityIndicator size="small" color={theme.success} />
                        ) : (
                          <>
                            <Ionicons name="checkmark-done-outline" size={14} color={theme.success} />
                            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.success }}>
                              Duyệt lên kho câu
                            </Text>
                          </>
                        )}
                      </Pressable>
                    )}

                    <Pressable
                      onPress={() => setDeleteTarget({ id, title: titleText })}
                      style={[styles.rowActionBtn, { backgroundColor: theme.dangerSoft }]}
                    >
                      <Ionicons name="trash-outline" size={14} color={theme.danger} />
                      <Text style={{ fontSize: 12, fontWeight: '800', color: theme.danger }}>Xóa</Text>
                    </Pressable>
                  </View>
                </SakuraCard>
              );
            })}

            {/* Pagination bar */}
            {totalPages > 1 && (
              <View style={styles.pagerRow}>
                <SakuraButton
                  title="Trang trước"
                  variant="outline"
                  disabled={page <= 1}
                  onPress={() => setPage((p) => Math.max(1, p - 1))}
                  style={{ paddingVertical: 7, paddingHorizontal: 14 }}
                />
                <Text style={{ fontSize: 13, fontWeight: '800', color: theme.textSecondary }}>
                  Trang {page} / {totalPages}
                </Text>
                <SakuraButton
                  title="Trang sau"
                  variant="outline"
                  disabled={page >= totalPages}
                  onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={{ paddingVertical: 7, paddingHorizontal: 14 }}
                />
              </View>
            )}
          </SakuraStateView>
        </View>
      </View>
    );
  };

  const filterModalOptions: AdminLookupOption[] =
    filterPicker?.kind === 'lookup'
      ? (lookups?.[filterPicker.lookupKey] ?? []).filter((o) =>
          o.label.toLowerCase().includes(filterPickerQuery.trim().toLowerCase())
        )
      : filterEntityResults;

  return (
    <SakuraScreen maxWidth={1360}>
      {/* Mobile Group + Module Picker */}
      {!isWide && (
        <View style={{ marginBottom: 10, gap: 7 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Pressable
              onPress={() => selectTab('overview')}
              style={[
                styles.mobileGroupPill,
                {
                  backgroundColor: activeTab === 'overview' ? theme.primary : theme.card,
                  borderColor: activeTab === 'overview' ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '900', color: activeTab === 'overview' ? '#FFF' : theme.text }}>
                📊 Tổng quan ({ADMIN_RESOURCES.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => selectTab('sentence_qc')}
              style={[
                styles.mobileGroupPill,
                {
                  backgroundColor: activeTab === 'sentence_qc' ? theme.primary : theme.card,
                  borderColor: activeTab === 'sentence_qc' ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '900', color: activeTab === 'sentence_qc' ? '#FFF' : theme.text }}>
                🛡️ Kiểm duyệt Câu AI
              </Text>
            </Pressable>
            {GROUPS_ORDER.map((g) => {
              const active = activeTab !== 'overview' && activeGroupMobile === g;
              return (
                <Pressable
                  key={g}
                  onPress={() => {
                    setActiveGroupMobile(g);
                    const first = ADMIN_RESOURCES.find((r) => r.group === g);
                    if (first) selectTab(first.name);
                  }}
                  style={[
                    styles.mobileGroupPill,
                    {
                      backgroundColor: active ? theme.secondary : theme.card,
                      borderColor: active ? theme.secondary : theme.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFF' : theme.textSecondary }}>
                    {ADMIN_GROUP_LABELS[g]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {activeTab !== 'overview' && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {ADMIN_RESOURCES.filter((r) => r.group === activeGroupMobile).map((r) => {
                const active = activeTab === r.name;
                return (
                  <Pressable
                    key={r.name}
                    onPress={() => selectTab(r.name)}
                    style={[
                      styles.filterPill,
                      {
                        backgroundColor: active ? theme.primary : theme.bgSoft,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFF' : theme.text }}>
                      {r.labelVi} ({catalogCountMap.get(r.name) ?? 0})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}

      {/* Main Split Workspace (Wide: Sidebar + Content | Mobile: Content) */}
      <View style={isWide ? styles.wideLayout : undefined}>
        {isWide && (
          <View style={[styles.sidebar, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Pressable
              onPress={() => selectTab('overview')}
              style={[styles.sideItem, activeTab === 'overview' && { backgroundColor: theme.primarySoft }]}
            >
              <Text
                style={{
                  fontSize: 13.5,
                  fontWeight: '900',
                  color: activeTab === 'overview' ? theme.primary : theme.text,
                }}
              >
                📊 Tổng quan ({ADMIN_RESOURCES.length} phân hệ)
              </Text>
            </Pressable>
            <Pressable
              onPress={() => selectTab('sentence_qc')}
              style={[styles.sideItem, { marginTop: 4 }, activeTab === 'sentence_qc' && { backgroundColor: theme.primarySoft }]}
            >
              <Text
                style={{
                  fontSize: 13.5,
                  fontWeight: '900',
                  color: activeTab === 'sentence_qc' ? theme.primary : theme.text,
                }}
              >
                🛡️ Kiểm duyệt Câu AI
              </Text>
            </Pressable>

            {GROUPS_ORDER.map((group) => (
              <View key={group} style={{ marginTop: 10 }}>
                <Text style={[styles.sideGroupLbl, { color: theme.textMuted }]}>{ADMIN_GROUP_LABELS[group]}</Text>
                {ADMIN_RESOURCES.filter((r) => r.group === group).map((r) => {
                  const active = activeTab === r.name;
                  return (
                    <Pressable
                      key={r.name}
                      onPress={() => selectTab(r.name)}
                      style={[styles.sideItem, active && { backgroundColor: theme.primarySoft }]}
                    >
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: active ? '900' : '700',
                          color: active ? theme.primary : theme.text,
                          flex: 1,
                        }}
                        numberOfLines={1}
                      >
                        {r.labelVi}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: active ? theme.primary : theme.textMuted }}>
                        {(catalogCountMap.get(r.name) ?? 0).toLocaleString()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        )}

        <View style={{ flex: 1 }}>
          {activeTab === 'sentence_qc' ? (
            <AdminSentenceQualityPanel />
          ) : activeResource ? (
            renderResourceCrud(activeResource)
          ) : (
            renderOverview()
          )}
        </View>
      </View>

      {/* Full-Detail Dynamic Create / Edit / View Modal */}
      {activeResource && (
        <AdminResourceEditorModal
          visible={editorState.visible}
          resource={activeResource}
          mode={editorState.mode}
          initialData={editorState.initialData}
          lookups={lookups}
          saving={saving}
          errorMessage={editorError}
          onClose={() => setEditorState((s) => ({ ...s, visible: false }))}
          onSubmit={handleSaveRecord}
        />
      )}

      {/* Searchable Filter Picker Modal (for large lookups & entity filters) */}
      <Modal
        visible={Boolean(filterPicker)}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterPicker(null)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={[styles.filterModalBox, { backgroundColor: theme.card, borderColor: theme.borderStrong }]}>
            <View style={[styles.filterModalHeader, { borderBottomColor: theme.border }]}>
              <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.text, flex: 1 }}>
                Lọc theo: {filterPicker?.title}
              </Text>
              <Pressable onPress={() => setFilterPicker(null)} hitSlop={8}>
                <Ionicons name="close" size={20} color={theme.text} />
              </Pressable>
            </View>
            <View style={{ padding: 12 }}>
              <TextInput
                value={filterPickerQuery}
                onChangeText={setFilterPickerQuery}
                placeholder="Tìm nhanh theo tên, mã hoặc ID..."
                placeholderTextColor={theme.textMuted}
                style={[styles.filterSearchInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
            </View>
            <ScrollView style={{ maxHeight: 360, paddingHorizontal: 12 }}>
              <Pressable
                onPress={() => {
                  if (filterPicker) {
                    setFilters((prev) => ({ ...prev, [filterPicker.filterKey]: 'ALL' }));
                    setFilterLabels((prev) => ({ ...prev, [filterPicker.filterKey]: '' }));
                    setPage(1);
                  }
                  setFilterPicker(null);
                }}
                style={[styles.filterModalRow, { borderBottomColor: theme.border }]}
              >
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.primary }}>— Tất cả —</Text>
              </Pressable>
              {filterPicker?.kind === 'entity' && filterEntityLoading ? (
                <View style={{ paddingVertical: 22, alignItems: 'center' }}>
                  <ActivityIndicator color={theme.primary} />
                </View>
              ) : (
                filterModalOptions.slice(0, 150).map((opt) => (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      if (filterPicker) {
                        setFilters((prev) => ({ ...prev, [filterPicker.filterKey]: String(opt.id) }));
                        setFilterLabels((prev) => ({ ...prev, [filterPicker.filterKey]: opt.label }));
                        setPage(1);
                      }
                      setFilterPicker(null);
                    }}
                    style={[styles.filterModalRow, { borderBottomColor: theme.border }]}
                  >
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text }}>{opt.label}</Text>
                    {opt.sublabel ? (
                      <Text style={{ fontSize: 11.5, color: theme.textMuted }}>{opt.sublabel}</Text>
                    ) : null}
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Cross-Platform Delete Confirmation Modal */}
      <Modal
        visible={Boolean(deleteTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={[styles.confirmBox, { backgroundColor: theme.card, borderColor: theme.danger }]}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: theme.danger }}>⚠️ Xác nhận xóa dữ liệu</Text>
            <Text style={{ fontSize: 13.5, color: theme.text, marginTop: 8, lineHeight: 20 }}>
              Bạn có chắc chắn muốn xóa vĩnh viễn bản ghi{' '}
              <Text style={{ fontWeight: '900' }}>
                #{String(deleteTarget?.id)} ({deleteTarget?.title})
              </Text>{' '}
              trong <Text style={{ fontWeight: '900' }}>{activeResource?.labelVi}</Text>? Hành động này không thể hoàn tác.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <SakuraButton title="Hủy" variant="outline" onPress={() => setDeleteTarget(null)} style={{ flex: 1 }} />
              <SakuraButton
                title="Xóa vĩnh viễn"
                icon="trash"
                loading={deleting}
                onPress={handleConfirmDelete}
                style={{ flex: 1, backgroundColor: theme.danger }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  wideLayout: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  sidebar: {
    width: 262,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
  },
  sideGroupLbl: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  sideItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 9,
    gap: 6,
  },
  mobileGroupPill: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpiCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
  },
  groupTitle: { fontSize: 11, fontWeight: '900', letterSpacing: 0.6, marginBottom: 7 },
  catalogGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catalogCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
  },
  countChip: { paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 999 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 5,
    marginTop: 10,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  filterSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  toastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 11,
    borderWidth: 1,
    marginTop: 10,
  },
  recordCard: { marginBottom: 9, padding: 12 },
  recordTop: { flexDirection: 'row', gap: 8 },
  idTag: {
    fontSize: 11,
    fontWeight: '900',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    overflow: 'hidden',
  },
  metaBadgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 7 },
  metaChip: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7 },
  recordActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pagerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 16,
  },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 12, 26, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  confirmBox: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
  },
  filterModalBox: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    paddingBottom: 12,
  },
  filterModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  filterSearchInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  filterModalRow: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
