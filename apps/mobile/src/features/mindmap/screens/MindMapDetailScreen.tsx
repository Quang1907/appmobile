import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  SakuraButton,
  SakuraCard,
  SakuraScreen,
  SakuraStateView,
  SpeakButton,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

type NodeStatus = 'NEW' | 'LEARNING' | 'LEARNED' | 'MASTERED' | 'REVIEW';

interface MindMapNodeItem {
  id: number;
  parent_id: number | null;
  vocabulary_id: number | null;
  kanji_id: number | null;
  node_type: 'ROOT' | 'BRANCH' | 'WORD' | 'READING' | 'EXAMPLE';
  label: string;
  reading: string | null;
  romaji: string | null;
  han_viet: string | null;
  meaning_vi: string | null;
  word_type_label: string | null;
  jlpt_level: string | null;
  category_key: string | null;
  color_hex: string;
  example_ja: string | null;
  example_vi: string | null;
  usage_note_vi: string | null;
  progress_status: NodeStatus;
}

interface MindMapRelationItem {
  id: number;
  source_node_id: number;
  target_node_id: number;
  relation_type: string;
  description: string | null;
}

interface MindMapDetailResponse {
  map: {
    id: number;
    title: string;
    title_reading: string | null;
    meaning_vi: string;
    map_type: string;
    jlpt_level: string | null;
    description: string | null;
    mnemonic_vi: string | null;
    root_kanji_strokes?: number | null;
    root_kanji_han_viet?: string | null;
  };
  nodes: MindMapNodeItem[];
  relations: MindMapRelationItem[];
}

const STATUS_META: Record<NodeStatus, { label: string; color: string }> = {
  NEW: { label: 'Chưa học', color: '#64748B' },
  LEARNING: { label: 'Đang học', color: '#2563EB' },
  LEARNED: { label: 'Đã học', color: '#16A34A' },
  MASTERED: { label: 'Đã thuộc', color: '#9333EA' },
  REVIEW: { label: 'Cần ôn', color: '#D97706' },
};

export default function MindMapDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useSakuraTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const accessToken = useAppStore((s) => s.accessToken);

  const [viewMode, setViewMode] = useState<'mindmap' | 'tree' | 'list'>('mindmap');
  const [zoom, setZoom] = useState<number>(1);
  const [showReading, setShowReading] = useState(true);
  const [showMeaning, setShowMeaning] = useState(true);
  const [search, setSearch] = useState('');
  const [collapsedBranchIds, setCollapsedBranchIds] = useState<Set<number>>(new Set());
  const [focusBranchId, setFocusBranchId] = useState<number | null>(null);
  const [selectedNode, setSelectedNode] = useState<MindMapNodeItem | null>(null);
  const [localStatus, setLocalStatus] = useState<Record<number, NodeStatus>>({});

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['mindmap-detail', id],
    queryFn: () => apiRequest<MindMapDetailResponse>(`/mindmaps/${id}`),
    enabled: Boolean(id),
  });

  const nodes = data?.nodes ?? [];
  const relations = data?.relations ?? [];

  const rootNode = useMemo(() => nodes.find((n) => n.node_type === 'ROOT') ?? null, [nodes]);
  const branches = useMemo(
    () => nodes.filter((n) => n.node_type === 'BRANCH'),
    [nodes]
  );
  const childrenByParent = useMemo(() => {
    const map = new Map<number, MindMapNodeItem[]>();
    for (const n of nodes) {
      if (n.parent_id) {
        const arr = map.get(n.parent_id) ?? [];
        arr.push(n);
        map.set(n.parent_id, arr);
      }
    }
    return map;
  }, [nodes]);

  const wordNodes = useMemo(
    () => nodes.filter((n) => n.node_type === 'WORD' || n.node_type === 'READING'),
    [nodes]
  );

  const getStatus = (n: MindMapNodeItem): NodeStatus => localStatus[n.id] ?? n.progress_status ?? 'NEW';

  const handleSetNodeStatus = async (node: MindMapNodeItem, status: NodeStatus) => {
    setLocalStatus((prev) => ({ ...prev, [node.id]: status }));
    if (accessToken) {
      try {
        await apiRequest(`/mindmaps/nodes/${node.id}/progress`, {
          method: 'POST',
          body: { status },
        });
        queryClient.invalidateQueries({ queryKey: ['mindmaps-list'] });
      } catch (e) {
        sakuraAlert.error('Không thể lưu trạng thái', (e as Error).message);
      }
    }
  };

  const toggleCollapse = (branchId: number) => {
    setCollapsedBranchIds((prev) => {
      const next = new Set(prev);
      if (next.has(branchId)) next.delete(branchId);
      else next.add(branchId);
      return next;
    });
  };

  const q = search.trim().toLowerCase();
  const matchesSearch = (n: MindMapNodeItem) => {
    if (!q) return false;
    return (
      n.label.toLowerCase().includes(q) ||
      (n.reading ?? '').toLowerCase().includes(q) ||
      (n.meaning_vi ?? '').toLowerCase().includes(q)
    );
  };

  const visibleBranches = focusBranchId ? branches.filter((b) => b.id === focusBranchId) : branches;

  return (
    <SakuraScreen>
      <SakuraStateView
        loading={isLoading}
        error={error ? (error as Error).message : null}
        empty={!isLoading && !data}
        emptyTitle="Không tìm thấy sơ đồ"
        onRetry={() => refetch()}
      >
        {data && (
          <View style={{ gap: 10 }}>
            {/* Top Controls: 3 View Modes + Search + Visibility */}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(
                [
                  ['mindmap', '🧠 Mind Map'],
                  ['tree', '🌳 Tree View'],
                  ['list', '📋 List View'],
                ] as const
              ).map(([mode, label]) => {
                const active = viewMode === mode;
                return (
                  <Pressable
                    key={mode}
                    onPress={() => setViewMode(mode)}
                    style={[
                      styles.modeBtn,
                      {
                        backgroundColor: active ? theme.primary : theme.card,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '900', color: active ? '#FFF' : theme.text }}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Search + Quick Toggles */}
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border, flex: 1 }]}>
                <Ionicons name="search" size={15} color={theme.textMuted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Tìm node trong sơ đồ..."
                  placeholderTextColor={theme.textMuted}
                  style={{ flex: 1, fontSize: 13, color: theme.text, paddingVertical: 3 }}
                />
              </View>
              <Pressable
                onPress={() => setShowReading((v) => !v)}
                style={[styles.miniToggle, { backgroundColor: showReading ? theme.primarySoft : theme.card, borderColor: theme.border }]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: showReading ? theme.primary : theme.textMuted }}>
                  あ
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setShowMeaning((v) => !v)}
                style={[styles.miniToggle, { backgroundColor: showMeaning ? theme.secondarySoft : theme.card, borderColor: theme.border }]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: showMeaning ? theme.secondary : theme.textMuted }}>
                  VI
                </Text>
              </Pressable>
            </View>

            {/* Mnemonic Note */}
            {data.map.mnemonic_vi && (
              <SakuraCard style={{ padding: 11, backgroundColor: theme.warningSoft, borderColor: theme.warning, borderWidth: 1 }}>
                <Text style={{ fontSize: 12.5, color: theme.text, lineHeight: 18 }}>
                  💡 {data.map.mnemonic_vi}
                </Text>
              </SakuraCard>
            )}

            {/* VIEW 1: INTERACTIVE MIND MAP CANVAS */}
            {viewMode === 'mindmap' && (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Pressable onPress={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))} style={[styles.zoomBtn, { borderColor: theme.border, backgroundColor: theme.card }]}>
                      <Text style={{ fontWeight: '900', color: theme.text }}>－</Text>
                    </Pressable>
                    <Pressable onPress={() => setZoom(1)} style={[styles.zoomBtn, { borderColor: theme.border, backgroundColor: theme.card }]}>
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.text }}>{Math.round(zoom * 100)}%</Text>
                    </Pressable>
                    <Pressable onPress={() => setZoom((z) => Math.min(1.4, +(z + 0.15).toFixed(2)))} style={[styles.zoomBtn, { borderColor: theme.border, backgroundColor: theme.card }]}>
                      <Text style={{ fontWeight: '900', color: theme.text }}>＋</Text>
                    </Pressable>
                  </View>
                  {focusBranchId && (
                    <Pressable onPress={() => setFocusBranchId(null)}>
                      <Text style={{ fontSize: 12, fontWeight: '900', color: theme.primary }}>Hiện toàn bộ sơ đồ</Text>
                    </Pressable>
                  )}
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator>
                  <View style={{ padding: 12, transform: [{ scale: zoom }], minWidth: 340 }}>
                    {/* Central Root Node */}
                    {rootNode && (
                      <View style={{ alignItems: 'center', marginBottom: 16 }}>
                        <Pressable
                          onPress={() => setSelectedNode(rootNode)}
                          style={[styles.rootNode, { backgroundColor: theme.primary, borderColor: '#FFF' }]}
                        >
                          <Text style={{ fontSize: rootNode.label.length <= 2 ? 36 : 22, fontWeight: '900', color: '#FFF' }}>
                            {rootNode.label}
                          </Text>
                          {showReading && rootNode.reading && (
                            <Text style={{ fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.92)' }}>
                              {rootNode.reading}
                            </Text>
                          )}
                          {showMeaning && rootNode.meaning_vi && (
                            <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#FFF', textAlign: 'center', marginTop: 2 }}>
                              {rootNode.meaning_vi}
                            </Text>
                          )}
                        </Pressable>
                      </View>
                    )}

                    {/* Branches & Child Word Nodes */}
                    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
                      {visibleBranches.map((br) => {
                        const kids = childrenByParent.get(br.id) ?? [];
                        const collapsed = collapsedBranchIds.has(br.id);
                        return (
                          <View key={br.id} style={{ width: 210, gap: 8 }}>
                            <Pressable
                              onPress={() => toggleCollapse(br.id)}
                              onLongPress={() => setFocusBranchId(focusBranchId === br.id ? null : br.id)}
                              style={[
                                styles.branchPill,
                                { backgroundColor: br.color_hex, borderColor: br.color_hex },
                              ]}
                            >
                              <Text style={{ fontSize: 13, fontWeight: '900', color: '#FFF', flex: 1 }}>
                                {br.label}
                              </Text>
                              <Ionicons name={collapsed ? 'chevron-down' : 'chevron-up'} size={15} color="#FFF" />
                            </Pressable>

                            {!collapsed &&
                              kids.map((w) => {
                                const st = getStatus(w);
                                const isHit = matchesSearch(w);
                                return (
                                  <Pressable
                                    key={w.id}
                                    onPress={() => setSelectedNode(w)}
                                    style={[
                                      styles.wordNode,
                                      {
                                        backgroundColor: isHit ? theme.warningSoft : theme.card,
                                        borderColor: isHit ? theme.warning : br.color_hex + '88',
                                        borderLeftColor: br.color_hex,
                                      },
                                    ]}
                                  >
                                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text }}>
                                        {w.label}
                                      </Text>
                                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: STATUS_META[st].color }} />
                                    </View>
                                    {showReading && w.reading && (
                                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: br.color_hex }}>
                                        {w.reading}
                                      </Text>
                                    )}
                                    {showMeaning && w.meaning_vi && (
                                      <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 1 }} numberOfLines={2}>
                                        {w.meaning_vi}
                                      </Text>
                                    )}
                                  </Pressable>
                                );
                              })}
                          </View>
                        );
                      })}
                    </View>
                  </View>
                </ScrollView>
              </View>
            )}

            {/* VIEW 2: TREE VIEW */}
            {viewMode === 'tree' && (
              <View style={{ gap: 10 }}>
                {visibleBranches.map((br) => {
                  const kids = childrenByParent.get(br.id) ?? [];
                  return (
                    <SakuraCard key={br.id} style={{ padding: 12, borderLeftWidth: 4, borderLeftColor: br.color_hex }}>
                      <Text style={{ fontSize: 14.5, fontWeight: '900', color: br.color_hex, marginBottom: 8 }}>
                        {br.label} ({kids.length})
                      </Text>
                      <View style={{ gap: 6, paddingLeft: 10, borderLeftWidth: 1.5, borderLeftColor: br.color_hex + '44' }}>
                        {kids.map((w) => {
                          const st = getStatus(w);
                          const rel = relations.find((r) => r.target_node_id === w.id && r.relation_type === 'ANTONYM');
                          return (
                            <Pressable
                              key={w.id}
                              onPress={() => setSelectedNode(w)}
                              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 5 }}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 14.5, fontWeight: '900', color: theme.text }}>
                                  {w.label}{' '}
                                  {showReading && w.reading ? (
                                    <Text style={{ fontSize: 12, color: theme.primary }}>({w.reading})</Text>
                                  ) : null}
                                </Text>
                                {showMeaning && w.meaning_vi && (
                                  <Text style={{ fontSize: 12, color: theme.textSecondary }}>{w.meaning_vi}</Text>
                                )}
                                {rel?.description && (
                                  <Text style={{ fontSize: 11, fontWeight: '800', color: theme.danger }}>
                                    ↔ {rel.description}
                                  </Text>
                                )}
                              </View>
                              <Text style={{ fontSize: 10.5, fontWeight: '800', color: STATUS_META[st].color }}>
                                {STATUS_META[st].label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </SakuraCard>
                  );
                })}
              </View>
            )}

            {/* VIEW 3: LIST VIEW */}
            {viewMode === 'list' && (
              <View style={{ gap: 8 }}>
                {wordNodes.map((w) => {
                  const st = getStatus(w);
                  return (
                    <SakuraCard key={w.id} onPress={() => setSelectedNode(w)} style={{ padding: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.text }}>
                            {w.label}{' '}
                            {showReading && w.reading ? (
                              <Text style={{ fontSize: 13, color: theme.primary }}>({w.reading})</Text>
                            ) : null}
                          </Text>
                          {showMeaning && w.meaning_vi && (
                            <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 2 }}>{w.meaning_vi}</Text>
                          )}
                        </View>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: STATUS_META[st].color }}>
                          {STATUS_META[st].label}
                        </Text>
                        <SpeakButton text={w.reading || w.label} size="sm" />
                      </View>
                    </SakuraCard>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </SakuraStateView>

      {/* Node Detail Modal */}
      <Modal visible={Boolean(selectedNode)} transparent animationType="fade" onRequestClose={() => setSelectedNode(null)}>
        <View style={styles.modalBackdrop}>
          {selectedNode && (
            <View style={[styles.modalCard, { backgroundColor: theme.card, borderColor: selectedNode.color_hex }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 24, fontWeight: '900', color: theme.text }}>{selectedNode.label}</Text>
                <SpeakButton text={selectedNode.reading || selectedNode.label} size="sm" />
              </View>
              {selectedNode.reading && (
                <Text style={{ fontSize: 15, fontWeight: '800', color: theme.primary, marginTop: 2 }}>
                  {selectedNode.reading} {selectedNode.romaji ? `(${selectedNode.romaji})` : ''}
                </Text>
              )}
              {selectedNode.han_viet && (
                <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.secondary, marginTop: 2 }}>
                  【{selectedNode.han_viet}】
                </Text>
              )}
              {selectedNode.meaning_vi && (
                <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginTop: 6 }}>
                  🇻🇳 {selectedNode.meaning_vi}
                </Text>
              )}
              {(selectedNode.word_type_label || selectedNode.jlpt_level) && (
                <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 4 }}>
                  {[selectedNode.word_type_label, selectedNode.jlpt_level].filter(Boolean).join(' · ')}
                </Text>
              )}
              {selectedNode.example_ja && (
                <View style={{ backgroundColor: theme.bgSoft, borderRadius: 10, padding: 10, marginTop: 10 }}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: theme.text }}>{selectedNode.example_ja}</Text>
                  {selectedNode.example_vi && (
                    <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}>
                      🇻🇳 {selectedNode.example_vi}
                    </Text>
                  )}
                </View>
              )}
              {selectedNode.usage_note_vi && (
                <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 8 }}>
                  💡 {selectedNode.usage_note_vi}
                </Text>
              )}

              {/* 5 Learning Statuses */}
              <Text style={{ fontSize: 12, fontWeight: '900', color: theme.textMuted, marginTop: 12, marginBottom: 6 }}>
                Trạng thái học tập:
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {(['NEW', 'LEARNING', 'LEARNED', 'MASTERED', 'REVIEW'] as NodeStatus[]).map((st) => {
                  const active = getStatus(selectedNode) === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => handleSetNodeStatus(selectedNode, st)}
                      style={{
                        borderWidth: 1.5,
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        backgroundColor: active ? STATUS_META[st].color : theme.bgSoft,
                        borderColor: STATUS_META[st].color,
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFF' : STATUS_META[st].color }}>
                        {STATUS_META[st].label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
                {selectedNode.vocabulary_id && (
                  <SakuraButton
                    title="Mở từ điển →"
                    variant="outline"
                    onPress={() => {
                      const vid = selectedNode.vocabulary_id;
                      setSelectedNode(null);
                      router.push(`/vocabulary/${vid}`);
                    }}
                    style={{ flex: 1 }}
                  />
                )}
                <SakuraButton title="Đóng" onPress={() => setSelectedNode(null)} style={{ flex: 1 }} />
              </View>
            </View>
          )}
        </View>
      </Modal>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  modeBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  miniToggle: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  zoomBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  rootNode: {
    minWidth: 180,
    maxWidth: 260,
    borderRadius: 20,
    borderWidth: 3,
    paddingHorizontal: 18,
    paddingVertical: 14,
    alignItems: 'center',
  },
  branchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
  },
  wordNode: {
    borderRadius: 12,
    borderWidth: 1,
    borderLeftWidth: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 18,
    borderWidth: 2,
    padding: 16,
  },
});
