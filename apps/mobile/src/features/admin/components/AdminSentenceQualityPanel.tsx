import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../../../lib/api';
import { useSakuraTheme } from '../../../theme/sakuraTheme';
import { SakuraButton, SakuraCard, SectionHeader } from '../../../components/SakuraPrimitives';

interface ValidationSummaryResp {
  totalSentences: number;
  counts: Record<string, number>;
  queue: Record<string, number>;
}

interface ValidationListItem {
  sentenceId: number;
  textJa: string;
  hiragana: string;
  meaningVi: string;
  jlptCode: string;
  lessonNumber: number | null;
  grammarTitleJa: string | null;
  validationStatus: string;
  scores: Record<string, number>;
  validationReason: string | null;
  correctionSuggestion: string | null;
  errors: Array<{ type: string; description: string }>;
  validatedAt: string | null;
}

interface ValidationListResp {
  total: number;
  page: number;
  limit: number;
  items: ValidationListItem[];
}

const STATUS_FILTERS = ['ALL', 'REJECTED', 'NEEDS_REVIEW', 'STALE', 'PENDING', 'APPROVED'] as const;
const ERROR_FILTERS = ['ALL', 'GRAMMAR', 'VOCABULARY', 'SEMANTIC', 'LOGIC', 'CONTEXT', 'TRANSLATION', 'HIRAGANA'] as const;

export function AdminSentenceQualityPanel() {
  const theme = useSakuraTheme();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [errorFilter, setErrorFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [historyTargetId, setHistoryTargetId] = useState<number | null>(null);

  const summaryQ = useQuery({
    queryKey: ['admin-sentence-qc-summary'],
    queryFn: () => apiRequest<ValidationSummaryResp>('/api/admin/sentence-validation/summary'),
  });

  const listQ = useQuery({
    queryKey: ['admin-sentence-qc-list', statusFilter, errorFilter, page],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '20' });
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (errorFilter !== 'ALL') qs.set('errorType', errorFilter);
      return apiRequest<ValidationListResp>(`/api/admin/sentence-validation/list?${qs.toString()}`);
    },
  });

  const historyQ = useQuery({
    queryKey: ['admin-sentence-qc-history', historyTargetId],
    enabled: historyTargetId !== null,
    queryFn: () =>
      apiRequest<{ sentenceId: number; history: Array<Record<string, unknown>> }>(
        `/api/admin/sentence-validation/${historyTargetId}/history`
      ),
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-sentence-qc-summary'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-sentence-qc-list'] });
  };

  const handleScan = async (scopeType: 'stale' | 'pending' | 'all') => {
    setScanning(true);
    setNotice(null);
    try {
      const res = await apiRequest<{ enqueued: number; processed: { claimed: number; approved: number; rejected: number } }>(
        '/api/admin/sentence-validation/scan',
        {
          method: 'POST',
          body: JSON.stringify({ scopeType, batchSize: 100 }),
        }
      );
      setNotice(
        `Đã quét ${res.processed.claimed} câu (Đưa vào hàng đợi: ${res.enqueued} · APPROVED: ${res.processed.approved} · REJECTED: ${res.processed.rejected}).`
      );
      refreshAll();
    } catch (err) {
      setNotice(`Lỗi quét: ${(err as Error).message}`);
    } finally {
      setScanning(false);
    }
  };

  const handleRevalidate = async (sentenceId: number) => {
    setBusyId(sentenceId);
    try {
      await apiRequest(`/api/admin/sentence-validation/${sentenceId}/revalidate`, { method: 'POST' });
      setNotice(`Đã kiểm tra lại câu #${sentenceId}.`);
      refreshAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleManualApprove = async (sentenceId: number) => {
    setBusyId(sentenceId);
    try {
      await apiRequest(`/api/admin/sentence-validation/${sentenceId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Phê duyệt thủ công qua trang Quản trị AI QC.' }),
      });
      setNotice(`Đã phê duyệt thủ công câu #${sentenceId} (lưu lịch sử xác thực).`);
      refreshAll();
    } finally {
      setBusyId(null);
    }
  };

  const counts = summaryQ.data?.counts ?? {};
  const queue = summaryQ.data?.queue ?? {};

  return (
    <View style={{ gap: 12 }}>
      <SectionHeader
        title="Kiểm duyệt Chất lượng Câu AI"
        subtitle="Chỉ các câu APPROVED mới được hiển thị trong bài học và bài tập"
      />

      {/* Summary KPI Row */}
      <View style={styles.kpiGrid}>
        {[
          { label: 'Tổng số câu', val: summaryQ.data?.totalSentences ?? 0, color: theme.text },
          { label: 'APPROVED', val: counts.APPROVED ?? 0, color: '#15803D' },
          { label: 'REJECTED', val: counts.REJECTED ?? 0, color: '#DC2626' },
          { label: 'NEEDS_REVIEW', val: counts.NEEDS_REVIEW ?? 0, color: '#D97706' },
          { label: 'PENDING', val: counts.PENDING ?? 0, color: '#4B5563' },
          { label: 'STALE', val: counts.STALE ?? 0, color: '#7C3AED' },
        ].map((k) => (
          <SakuraCard key={k.label} style={styles.kpiCard}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.textMuted }}>{k.label}</Text>
            <Text style={{ fontSize: 20, fontWeight: '900', color: k.color, marginTop: 2 }}>
              {Number(k.val).toLocaleString()}
            </Text>
          </SakuraCard>
        ))}
      </View>

      {/* Scanner Controls */}
      <SakuraCard style={{ padding: 12, gap: 8 }}>
        <Text style={{ fontSize: 13, fontWeight: '900', color: theme.text }}>
          Tiến trình hàng đợi quét: Chờ {queue.QUEUED ?? 0} · Đang xử lý {queue.PROCESSING ?? 0} · Xong {queue.DONE ?? 0} · Lỗi {queue.FAILED ?? 0}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <SakuraButton
            title={scanning ? 'Đang quét...' : 'Quét câu STALE / PENDING'}
            onPress={() => handleScan('stale')}
            disabled={scanning}
          />
          <SakuraButton
            title="Quét toàn bộ (Batch)"
            variant="outline"
            onPress={() => handleScan('all')}
            disabled={scanning}
          />
        </View>
        {notice ? <Text style={{ fontSize: 12.5, color: theme.primary, fontWeight: '700' }}>{notice}</Text> : null}
      </SakuraCard>

      {/* Status & Error Filters */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {STATUS_FILTERS.map((st) => {
          const active = statusFilter === st;
          return (
            <Pressable
              key={st}
              onPress={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.primary : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFF' : theme.text }}>{st}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {ERROR_FILTERS.map((ef) => {
          const active = errorFilter === ef;
          return (
            <Pressable
              key={ef}
              onPress={() => {
                setErrorFilter(ef);
                setPage(1);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.secondary : theme.bgSoft,
                  borderColor: active ? theme.secondary : theme.border,
                },
              ]}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFF' : theme.textSecondary }}>
                Lỗi: {ef}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Sentence Audit List */}
      {listQ.isLoading ? (
        <ActivityIndicator color={theme.primary} style={{ marginVertical: 20 }} />
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 12.5, color: theme.textMuted, fontWeight: '700' }}>
            Hiển thị {listQ.data?.items.length ?? 0} / {listQ.data?.total ?? 0} câu (Trang {page})
          </Text>
          {(listQ.data?.items ?? []).map((item) => {
            const badgeColor =
              item.validationStatus === 'APPROVED'
                ? '#15803D'
                : item.validationStatus === 'REJECTED'
                  ? '#DC2626'
                  : item.validationStatus === 'NEEDS_REVIEW'
                    ? '#D97706'
                    : '#6B7280';
            return (
              <SakuraCard key={item.sentenceId} style={{ padding: 12, gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textMuted }}>
                    #{item.sentenceId} · {item.jlptCode}
                    {item.lessonNumber ? ` · Bài ${item.lessonNumber}` : ''}
                    {item.grammarTitleJa ? ` · ${item.grammarTitleJa}` : ''}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: `${badgeColor}20` }]}>
                    <Text style={{ fontSize: 11, fontWeight: '900', color: badgeColor }}>{item.validationStatus}</Text>
                  </View>
                </View>

                <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text }}>{item.textJa}</Text>
                <Text style={{ fontSize: 12.5, color: theme.primary }}>{item.hiragana}</Text>
                <Text style={{ fontSize: 13, color: theme.textSecondary }}>{item.meaningVi}</Text>

                <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                  Điểm: NP {item.scores.grammar} · TV {item.scores.vocabulary} · NN {item.scores.semantic} · HC{' '}
                  {item.scores.context} · TN {item.scores.naturalness} · Dịch {item.scores.translation} · Hira{' '}
                  {item.scores.hiragana}
                </Text>

                {item.validationReason ? (
                  <Text style={{ fontSize: 12, color: theme.textSecondary }}>
                    Lý do: {item.validationReason}
                  </Text>
                ) : null}

                {item.correctionSuggestion ? (
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#15803D' }}>
                    Đề xuất sửa: {item.correctionSuggestion}
                  </Text>
                ) : null}

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  <SakuraButton
                    title={busyId === item.sentenceId ? 'Đang xử lý...' : 'Kiểm tra lại'}
                    variant="outline"
                    onPress={() => handleRevalidate(item.sentenceId)}
                    disabled={busyId === item.sentenceId}
                  />
                  {item.validationStatus !== 'APPROVED' ? (
                    <SakuraButton
                      title="Phê duyệt thủ công"
                      onPress={() => handleManualApprove(item.sentenceId)}
                      disabled={busyId === item.sentenceId}
                    />
                  ) : null}
                  <SakuraButton
                    title="Lịch sử"
                    variant="outline"
                    onPress={() => setHistoryTargetId(historyTargetId === item.sentenceId ? null : item.sentenceId)}
                  />
                </View>

                {historyTargetId === item.sentenceId && historyQ.data ? (
                  <View style={{ marginTop: 6, padding: 8, borderRadius: 8, backgroundColor: theme.bgSoft, gap: 4 }}>
                    <Text style={{ fontSize: 12, fontWeight: '900', color: theme.text }}>
                      Lịch sử xác thực ({historyQ.data.history.length} bản ghi)
                    </Text>
                    {historyQ.data.history.slice(0, 5).map((h, idx) => (
                      <Text key={idx} style={{ fontSize: 11.5, color: theme.textSecondary }}>
                        • [{String(h.action_type)}] {String(h.previous_status ?? 'NEW')} → {String(h.new_status)} —{' '}
                        {String(h.reason ?? '')}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </SakuraCard>
            );
          })}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            <SakuraButton
              title="Trang trước"
              variant="outline"
              disabled={page <= 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
            />
            <SakuraButton
              title="Trang sau"
              variant="outline"
              disabled={(listQ.data?.items.length ?? 0) < 20}
              onPress={() => setPage((p) => p + 1)}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpiCard: { minWidth: 112, flexGrow: 1, padding: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
});
