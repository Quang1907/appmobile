import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ChibiMascot } from '../../../components/ChibiMascot';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
  SectionHeader,
  SpeakButton,
} from '../../../components/SakuraPrimitives';
import { apiRequest, trackLearningEventOrQueue } from '../../../lib/api';
import {
  requestBrowserNotificationPermission,
  triggerSmartReminderIfEligible,
  type NotificationPrefsDto,
} from '../../../lib/notifications';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

type CenterTab = 'overview' | 'errors' | 'reports' | 'reminders';

interface ErrorClusterDto {
  id: number;
  categoryCode: string;
  categoryNameVi: string;
  iconName: string;
  colorHex: string;
  rootCauseCode: string;
  titleVi: string;
  rootCauseVi: string;
  recommendedLessonVi: string;
  occurrenceCount: number;
  resolvedCount: number;
  priorityScore: number;
  improvementRate: number;
  status: string;
  sampleSentences: string[];
  lastOccurredAt: string;
}

interface PersonalizedExerciseDto {
  id: string;
  type: string;
  rootCauseCode: string;
  categoryCode: string;
  skillDomain: string;
  competency: string;
  knowledgeId: number | null;
  jlptCode: string;
  promptVi: string;
  promptJa: string;
  readingKana?: string;
  options: string[];
  correctAnswer: string;
  explanationVi: string;
  usesLearnedVocab: boolean;
}

interface DashboardResponse {
  overview: {
    vocabLearned: number;
    kanjiLearned: number;
    grammarLearned: number;
    masteredCount: number;
    dueCount: number;
    overdueCount: number;
    weakCount: number;
    unresolvedErrors: number;
    estimatedRetentionPct: number;
    streakDays: number;
    xp: number;
    targetJlpt: string;
  };
  todayPlan: {
    overdueCount: number;
    dueTodayCount: number;
    highPriorityCount: number;
    estimatedMinutes: number;
    completedToday: number;
    dailyGoalTarget: number;
    goalProgressPct: number;
    items: Array<{
      id: number;
      skillDomain: string;
      knowledgeId: number;
      competency: string;
      learningState: string;
      retrievability: number;
      isOverdue: boolean;
      promptJa: string;
      readingKana: string;
      meaningVi: string;
      jlptCode: string;
    }>;
  };
  errorClusters: ErrorClusterDto[];
  schedule: {
    overdue: number;
    today: number;
    tomorrow: number;
    next7Days: number;
    next30Days: number;
    upcomingByDay: Array<{ date: string; count: number }>;
  };
  reports: {
    stateDistribution: Record<string, number>;
    dailyActivity: Array<{ date: string; total: number; correct: number; wrong: number; accuracy: number }>;
    weeklyAccuracyPct: number;
    prevWeekAccuracyPct: number | null;
    jlptProgress: Array<{ jlptCode: string; studied: number; mastered: number; weak: number }>;
  };
  advisor: {
    headlineVi: string;
    summaryVi: string;
    recommendedActionVi: string;
    estimatedMinutesToday: number;
    focusAreas: Array<{
      titleVi: string;
      reasonVi: string;
      priority: 'high' | 'medium' | 'low';
      actionType: string;
      targetCode?: string;
    }>;
  };
}

const DAY_OPTIONS = [
  { key: 'mon', label: 'T2' },
  { key: 'tue', label: 'T3' },
  { key: 'wed', label: 'T4' },
  { key: 'thu', label: 'T5' },
  { key: 'fri', label: 'T6' },
  { key: 'sat', label: 'T7' },
  { key: 'sun', label: 'CN' },
];

const STATE_LABELS: Record<string, { label: string; color: string }> = {
  NEW: { label: 'Chưa học (NEW)', color: '#94A3B8' },
  LEARNING: { label: 'Đang học (LEARNING)', color: '#3B82F6' },
  WEAK: { label: 'Kiến thức yếu (WEAK)', color: '#EF4444' },
  REVIEW_DUE: { label: 'Đến hạn ôn (REVIEW_DUE)', color: '#F59E0B' },
  STABLE: { label: 'Ổn định (STABLE)', color: '#8B5CF6' },
  MASTERED: { label: 'Thành thạo (MASTERED)', color: '#10B981' },
};

const CATEGORY_FILTERS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'particle', label: 'Trợ từ' },
  { key: 'grammar', label: 'Ngữ pháp' },
  { key: 'conjugation', label: 'Chia thể' },
  { key: 'vocabulary', label: 'Từ vựng' },
  { key: 'kanji', label: 'Kanji' },
  { key: 'sentence', label: 'Đặt câu' },
  { key: 'listening', label: 'Nghe' },
  { key: 'reading', label: 'Đọc' },
  { key: 'writing', label: 'Viết' },
  { key: 'speaking', label: 'Nói' },
];

export default function SmartLearningCenterScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const accessToken = useAppStore((s) => s.accessToken);

  const [activeTab, setActiveTab] = useState<CenterTab>('overview');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Personalized exercise drill state
  const [generatingDrill, setGeneratingDrill] = useState(false);
  const [drillTitle, setDrillTitle] = useState<string | null>(null);
  const [drillItems, setDrillItems] = useState<PersonalizedExerciseDto[]>([]);
  const [drillIdx, setDrillIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [drillStartMs, setDrillStartMs] = useState(Date.now());
  const [drillScore, setDrillScore] = useState({ correct: 0, total: 0 });

  // Notification preferences state
  const [prefsDraft, setPrefsDraft] = useState<NotificationPrefsDto | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const dashboardQuery = useQuery({
    queryKey: ['smart-learning-dashboard', Boolean(accessToken)],
    enabled: Boolean(accessToken),
    queryFn: () => apiRequest<DashboardResponse>('/learning/dashboard'),
  });

  const prefsQuery = useQuery({
    queryKey: ['notification-preferences', Boolean(accessToken)],
    enabled: Boolean(accessToken),
    queryFn: () => apiRequest<{ preferences: NotificationPrefsDto }>('/notifications/preferences'),
  });

  useEffect(() => {
    if (prefsQuery.data?.preferences) {
      setPrefsDraft(prefsQuery.data.preferences);
    }
  }, [prefsQuery.data]);

  if (!accessToken) {
    return (
      <SakuraScreen>
        <ChibiMascot
          mood="sensei"
          message="Đăng nhập để kích hoạt Trung tâm Học tập Thông minh Sakura: hồ sơ trí nhớ FSRS, gom nhóm lỗi theo nguyên nhân gốc, bài tập cá nhân hóa và nhắc ôn tập tự động!"
        />
        <SakuraButton
          title="Đăng nhập ngay"
          icon="log-in"
          onPress={() => router.push('/(auth)/login')}
          style={{ marginTop: 16 }}
        />
      </SakuraScreen>
    );
  }

  const startPersonalizedDrill = async (opts?: { rootCauseCode?: string; categoryCode?: string; title?: string }) => {
    setGeneratingDrill(true);
    try {
      const res = await apiRequest<{
        targetCluster: { rootCauseCode: string; titleVi: string; categoryCode: string } | null;
        exercises: PersonalizedExerciseDto[];
      }>('/reviews/generate', {
        method: 'POST',
        body: {
          rootCauseCode: opts?.rootCauseCode,
          categoryCode: opts?.categoryCode,
          limit: 6,
        },
      });
      if (res.exercises.length === 0) {
        sakuraAlert.info(
          'Chưa có bài tập cá nhân',
          'Hãy học thêm một vài từ vựng hoặc ngữ pháp để hệ thống tạo bộ bài tập riêng cho bạn.'
        );
        return;
      }
      setDrillTitle(opts?.title ?? res.targetCluster?.titleVi ?? 'Bài tập củng cố điểm yếu cá nhân');
      setDrillItems(res.exercises);
      setDrillIdx(0);
      setSelectedOption(null);
      setDrillScore({ correct: 0, total: 0 });
      setDrillStartMs(Date.now());
      setActiveTab('overview');
    } catch (e) {
      sakuraAlert.error('Không thể tạo bài tập cá nhân', (e as Error).message);
    } finally {
      setGeneratingDrill(false);
    }
  };

  const handleAnswerDrill = async (option: string) => {
    const current = drillItems[drillIdx];
    if (!current || selectedOption !== null) return;
    setSelectedOption(option);
    const isCorrect = option === current.correctAnswer;
    const durationMs = Math.max(800, Date.now() - drillStartMs);

    setDrillScore((s) => ({
      correct: s.correct + (isCorrect ? 1 : 0),
      total: s.total + 1,
    }));

    await trackLearningEventOrQueue({
      moduleType: current.skillDomain === 'conjugation' ? 'verb_conjugation' : 'quiz',
      skillDomain: current.skillDomain,
      competency: current.competency,
      knowledgeId: current.knowledgeId,
      jlptCode: current.jlptCode,
      activityType: 'personalized_weakness_drill',
      eventKind: 'review',
      durationMs,
      userAnswer: option,
      expectedAnswer: current.correctAnswer,
      promptJa: current.promptJa,
      isCorrect,
      hintsUsed: 0,
      isNewContext: true,
    }).catch(() => {});
  };

  const handleNextDrill = () => {
    if (drillIdx + 1 >= drillItems.length) {
      const finalCorrect = drillScore.correct;
      const finalTotal = drillItems.length;
      setDrillItems([]);
      setDrillTitle(null);
      setSelectedOption(null);
      dashboardQuery.refetch();
      sakuraAlert.success(
        'Hoàn thành bài tập cá nhân hóa!',
        `Bạn đạt ${finalCorrect}/${finalTotal} câu đúng. Hồ sơ trí nhớ FSRS và nhóm lỗi cá nhân đã được tự động cập nhật!`,
        { badge: `${Math.round((finalCorrect / Math.max(1, finalTotal)) * 100)}% chính xác` }
      );
      return;
    }
    setDrillIdx((i) => i + 1);
    setSelectedOption(null);
    setDrillStartMs(Date.now());
  };

  const handleViewClusterErrors = async (cluster: ErrorClusterDto) => {
    try {
      const res = await apiRequest<{
        items: Array<{
          promptJa: string | null;
          userAnswer: string | null;
          expectedAnswer: string | null;
          explanationVi: string;
          repeatCount: number;
          isResolved: boolean;
        }>;
      }>(`/learning/errors?clusterId=${cluster.id}`);
      const lines = res.items.slice(0, 8).map((e, idx) => {
        const pair = e.userAnswer
          ? `"${e.userAnswer}" → ${e.expectedAnswer || 'cần sửa'}`
          : e.promptJa || 'Lỗi luyện tập';
        return `${idx + 1}. ${e.isResolved ? '✅' : '🔴'} ${pair} (lặp ${e.repeatCount} lần) — ${e.explanationVi}`;
      });
      sakuraAlert.show({
        tone: 'info',
        badge: `${cluster.occurrenceCount} lỗi · Cải thiện ${Math.round(cluster.improvementRate)}%`,
        title: cluster.titleVi,
        message: `${cluster.rootCauseVi}\n\n📚 Đề xuất: ${cluster.recommendedLessonVi}`,
        details: lines.length > 0 ? lines : ['Chưa có chi tiết câu sai.'],
        primaryLabel: 'Ôn riêng nhóm này',
        secondaryLabel: 'Đóng',
        onConfirm: () =>
          startPersonalizedDrill({
            rootCauseCode: cluster.rootCauseCode,
            categoryCode: cluster.categoryCode,
            title: cluster.titleVi,
          }),
      });
    } catch (e) {
      sakuraAlert.error('Không tải được chi tiết lỗi', (e as Error).message);
    }
  };

  const handleSavePrefs = async () => {
    if (!prefsDraft) return;
    setSavingPrefs(true);
    try {
      const res = await apiRequest<{ preferences: NotificationPrefsDto }>('/notifications/preferences', {
        method: 'PATCH',
        body: {
          dailyReminderEnabled: prefsDraft.dailyReminderEnabled,
          dueReviewEnabled: prefsDraft.dueReviewEnabled,
          overdueAlertEnabled: prefsDraft.overdueAlertEnabled,
          weakClusterEnabled: prefsDraft.weakClusterEnabled,
          goalReminderEnabled: prefsDraft.goalReminderEnabled,
          weeklyReportEnabled: prefsDraft.weeklyReportEnabled,
          reminderTime: prefsDraft.reminderTime,
          reminderDays: prefsDraft.reminderDays,
          frequency: prefsDraft.frequency,
          quietStart: prefsDraft.quietStart,
          quietEnd: prefsDraft.quietEnd,
        },
      });
      setPrefsDraft(res.preferences);
      sakuraAlert.success(
        'Đã lưu lịch nhắc ôn tập!',
        `Nhắc lúc ${res.preferences.reminderTime} · Giờ yên lặng ${res.preferences.quietStart}–${res.preferences.quietEnd}.`
      );
    } catch (e) {
      sakuraAlert.error('Không thể lưu cài đặt nhắc nhở', (e as Error).message);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleTestReminder = async () => {
    if (!prefsDraft) return;
    if (Platform.OS === 'web') {
      await requestBrowserNotificationPermission();
    }
    const d = dashboardQuery.data;
    const outcome = await triggerSmartReminderIfEligible({
      prefs: prefsDraft,
      overdueCount: d?.overview.overdueCount ?? 0,
      dueCount: d?.overview.dueCount ?? 0,
      topClusterTitle: d?.errorClusters[0]?.titleVi ?? null,
    });
    if (outcome.sent) {
      sakuraAlert.info(outcome.title ?? 'Nhắc nhở Sakura', outcome.body ?? outcome.reason, {
        badge: outcome.channel === 'web_notification' ? 'Web Notification' : 'Thông báo ứng dụng',
      });
    } else {
      sakuraAlert.warning('Nhắc nhở đang tạm hoãn', outcome.reason);
    }
  };

  const d = dashboardQuery.data;
  const filteredClusters = (d?.errorClusters ?? []).filter(
    (c) => categoryFilter === 'ALL' || c.categoryCode === categoryFilter
  );
  const currentDrill = drillItems[drillIdx] ?? null;

  return (
    <SakuraScreen maxWidth={1020}>
      {/* Top Tab Switcher */}
      <View style={styles.tabRow}>
        {[
          { k: 'overview', l: 'Tổng quan & Hôm nay', icon: 'sparkles' as const },
          { k: 'errors', l: 'Trung tâm lỗi', icon: 'bug' as const },
          { k: 'reports', l: 'Lịch ôn & Báo cáo', icon: 'bar-chart' as const },
          { k: 'reminders', l: 'Nhắc ôn tập', icon: 'notifications' as const },
        ].map((t) => {
          const active = activeTab === t.k;
          return (
            <Pressable
              key={t.k}
              onPress={() => setActiveTab(t.k as CenterTab)}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: active ? theme.primary : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Ionicons name={t.icon} size={14} color={active ? '#FFFFFF' : theme.textSecondary} />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '800',
                  color: active ? '#FFFFFF' : theme.textSecondary,
                  marginLeft: 5,
                }}
                numberOfLines={1}
              >
                {t.l}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <SakuraStateView
        loading={dashboardQuery.isLoading}
        error={dashboardQuery.error ? (dashboardQuery.error as Error).message : null}
        onRetry={() => dashboardQuery.refetch()}
      >
        {d && (
          <>
            {/* TAB 1: OVERVIEW, AI ADVISOR, TODAY'S PLAN & PERSONALIZED DRILL */}
            {activeTab === 'overview' && (
              <>
                {/* Interactive Personalized Exercise Drill Panel */}
                {currentDrill && (
                  <SakuraCard
                    style={{
                      marginBottom: 14,
                      borderColor: theme.secondary,
                      borderWidth: 2,
                      backgroundColor: theme.cardElevated,
                    }}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={{ fontSize: 12, fontWeight: '900', color: theme.secondary }}>
                        🎯 BÀI TẬP CÁ NHÂN · {drillIdx + 1}/{drillItems.length}
                      </Text>
                      <Pressable onPress={() => setDrillItems([])}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textMuted }}>Đóng ✕</Text>
                      </Pressable>
                    </View>
                    <Text style={{ fontSize: 12.5, color: theme.primary, fontWeight: '800', marginTop: 2 }}>
                      {drillTitle}
                    </Text>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, marginTop: 8 }}>
                      {currentDrill.promptVi}
                    </Text>
                    <View style={[styles.promptBox, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 19, fontWeight: '900', color: theme.text }}>
                          {currentDrill.promptJa}
                        </Text>
                        {currentDrill.readingKana ? (
                          <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2 }}>
                            {currentDrill.readingKana}
                          </Text>
                        ) : null}
                      </View>
                      <SpeakButton text={currentDrill.promptJa} size="sm" />
                    </View>

                    <View style={{ gap: 8, marginTop: 10 }}>
                      {currentDrill.options.map((opt) => {
                        const isPicked = selectedOption === opt;
                        const isRight = opt === currentDrill.correctAnswer;
                        let bg = theme.card;
                        let border = theme.borderStrong;
                        if (selectedOption !== null) {
                          if (isRight) {
                            bg = theme.successSoft;
                            border = theme.success;
                          } else if (isPicked && !isRight) {
                            bg = theme.dangerSoft;
                            border = theme.danger;
                          }
                        }
                        return (
                          <Pressable
                            key={opt}
                            disabled={selectedOption !== null}
                            onPress={() => handleAnswerDrill(opt)}
                            style={[styles.optionBtn, { backgroundColor: bg, borderColor: border }]}
                          >
                            <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text }}>{opt}</Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {selectedOption !== null && (
                      <View
                        style={[
                          styles.explainBox,
                          {
                            backgroundColor:
                              selectedOption === currentDrill.correctAnswer ? theme.successSoft : theme.warningSoft,
                            borderColor:
                              selectedOption === currentDrill.correctAnswer ? theme.success : theme.warning,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.text }}>
                          {selectedOption === currentDrill.correctAnswer ? '✅ Chính xác!' : `⚠️ Đáp án đúng: ${currentDrill.correctAnswer}`}
                        </Text>
                        <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 4, lineHeight: 19 }}>
                          {currentDrill.explanationVi}
                        </Text>
                        <SakuraButton
                          title={drillIdx + 1 >= drillItems.length ? 'Hoàn thành & Cập nhật hồ sơ' : 'Câu tiếp theo →'}
                          onPress={handleNextDrill}
                          style={{ marginTop: 10 }}
                        />
                      </View>
                    )}
                  </SakuraCard>
                )}

                {/* AI Learning Advisor */}
                <SakuraCard style={{ borderColor: theme.primary, borderWidth: 1.5 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 12, fontWeight: '900', color: theme.primary }}>
                      🧠 AI LEARNING ADVISOR · PHÂN TÍCH TỪ DỮ LIỆU THỰC
                    </Text>
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.secondary }}>
                      ~{d.advisor.estimatedMinutesToday} phút hôm nay
                    </Text>
                  </View>
                  <View style={{ marginTop: 8 }}>
                    <ChibiMascot mood="sensei" size={60} message={d.advisor.summaryVi} />
                  </View>
                  <View style={[styles.adviceBanner, { backgroundColor: theme.primarySoft, borderColor: theme.borderStrong }]}>
                    <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.primaryDark }}>
                      💡 {d.advisor.headlineVi}
                    </Text>
                    <Text style={{ fontSize: 13, color: theme.text, marginTop: 4, lineHeight: 19 }}>
                      {d.advisor.recommendedActionVi}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <SakuraButton
                      title="Bài tập từ điểm yếu"
                      icon="flash"
                      loading={generatingDrill}
                      onPress={() => startPersonalizedDrill()}
                      style={{ flex: 1, paddingVertical: 10 }}
                    />
                    <SakuraButton
                      title="Ôn SRS ngay"
                      icon="sparkles"
                      variant="outline"
                      onPress={() => router.push('/(tabs)/review')}
                      style={{ flex: 1, paddingVertical: 10 }}
                    />
                  </View>
                </SakuraCard>

                {/* 1. Tổng quan 8 KPIs */}
                <SectionHeader title="1. Tổng quan hồ sơ ghi nhớ" subtitle={`Mục tiêu ${d.overview.targetJlpt} · ${d.overview.xp} XP`} />
                <View style={styles.kpiGrid}>
                  {[
                    { label: 'Từ vựng đã học', value: d.overview.vocabLearned, color: '#E85D88' },
                    { label: 'Kanji đã học', value: d.overview.kanjiLearned, color: '#F59E0B' },
                    { label: 'Ngữ pháp đã học', value: d.overview.grammarLearned, color: '#8B6CE8' },
                    { label: 'Đã thành thạo', value: d.overview.masteredCount, color: '#10B981' },
                    { label: 'Cần ôn (Due)', value: d.overview.dueCount, color: '#0EA5E9' },
                    { label: 'Lỗi chưa sửa', value: d.overview.unresolvedErrors, color: '#EF4444' },
                    { label: 'Độ ghi nhớ FSRS', value: `${d.overview.estimatedRetentionPct}%`, color: '#6366F1' },
                    { label: 'Chuỗi ngày học', value: `${d.overview.streakDays} ngày`, color: '#EC4899' },
                  ].map((k) => (
                    <View
                      key={k.label}
                      style={[styles.kpiCard, { backgroundColor: theme.card, borderColor: theme.border }]}
                    >
                      <Text style={{ fontSize: 20, fontWeight: '900', color: k.color }}>{k.value}</Text>
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textSecondary, marginTop: 2 }}>
                        {k.label}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* 2. Học hôm nay */}
                <SectionHeader
                  title="2. Kế hoạch học hôm nay"
                  subtitle={`Hoàn thành ${d.todayPlan.completedToday}/${d.todayPlan.dailyGoalTarget} lượt · Dự kiến ${d.todayPlan.estimatedMinutes} phút`}
                />
                <SakuraCard>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text }}>
                      Tiến độ mục tiêu hôm nay ({d.todayPlan.goalProgressPct}%)
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: theme.danger }}>
                      Quá hạn: {d.todayPlan.overdueCount} · Đến hạn: {d.todayPlan.dueTodayCount}
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: theme.bgSoft }]}>
                    <View
                      style={[
                        styles.barFill,
                        { backgroundColor: theme.primary, width: `${Math.max(4, d.todayPlan.goalProgressPct)}%` },
                      ]}
                    />
                  </View>

                  {d.todayPlan.items.length === 0 ? (
                    <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 12 }}>
                      🎉 Hiện không có thẻ nào bị quá hạn! Hãy học thêm bài mới hoặc luyện bài tập cá nhân hóa.
                    </Text>
                  ) : (
                    <View style={{ marginTop: 12, gap: 8 }}>
                      {d.todayPlan.items.slice(0, 6).map((item) => (
                        <View
                          key={`${item.skillDomain}-${item.knowledgeId}-${item.competency}`}
                          style={[styles.dueRow, { borderColor: theme.border }]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text }}>
                              {item.promptJa}{' '}
                              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>
                                ({item.meaningVi})
                              </Text>
                            </Text>
                            <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 2 }}>
                              {item.jlptCode} · {item.competency} · Ghi nhớ {Math.round(item.retrievability * 100)}%
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.stateBadge,
                              { backgroundColor: item.isOverdue ? theme.dangerSoft : theme.warningSoft },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: '800',
                                color: item.isOverdue ? theme.danger : theme.warning,
                              }}
                            >
                              {item.isOverdue ? 'QUÁ HẠN' : item.learningState}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </SakuraCard>
              </>
            )}

            {/* TAB 2: SMART ERROR CLUSTERING CENTER */}
            {activeTab === 'errors' && (
              <>
                <SectionHeader
                  title="3. Trung tâm lỗi cá nhân (Root Cause Clustering)"
                  subtitle="AI tự động gom nhóm lỗi từ mọi module theo nguyên nhân gốc, không đếm trùng."
                />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
                  {CATEGORY_FILTERS.map((cat) => (
                    <SakuraChip
                      key={cat.key}
                      label={cat.label}
                      active={categoryFilter === cat.key}
                      onPress={() => setCategoryFilter(cat.key)}
                    />
                  ))}
                </View>

                {filteredClusters.length === 0 ? (
                  <SakuraCard style={{ alignItems: 'center', padding: 24 }}>
                    <Ionicons name="checkmark-done-circle" size={40} color={theme.success} />
                    <Text style={{ fontSize: 16, fontWeight: '800', color: theme.text, marginTop: 8 }}>
                      Chưa có nhóm lỗi nào trong mục này!
                    </Text>
                    <Text style={{ fontSize: 13, color: theme.textSecondary, textAlign: 'center', marginTop: 4 }}>
                      Khi bạn làm bài tập chia thể, ghép ngữ pháp, viết câu hoặc hỏi AI Teacher, hệ thống sẽ tự động phân tích nguyên nhân gốc tại đây.
                    </Text>
                  </SakuraCard>
                ) : (
                  filteredClusters.map((c) => (
                    <SakuraCard key={c.id} style={{ marginBottom: 12, borderLeftWidth: 4, borderLeftColor: c.colorHex }}>
                      <View style={styles.rowBetween}>
                        <Text style={{ fontSize: 11.5, fontWeight: '900', color: c.colorHex }}>
                          {c.categoryNameVi.toUpperCase()} · {c.rootCauseCode}
                        </Text>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.danger }}>
                          {c.occurrenceCount} lỗi · Cải thiện {Math.round(c.improvementRate)}%
                        </Text>
                      </View>
                      <Text style={{ fontSize: 16, fontWeight: '900', color: theme.text, marginTop: 4 }}>
                        {c.titleVi}
                      </Text>
                      <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 4, lineHeight: 19 }}>
                        {c.rootCauseVi}
                      </Text>
                      {c.sampleSentences.length > 0 && (
                        <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 6 }}>
                          Mẫu lỗi gần đây: {c.sampleSentences.slice(0, 3).join(' · ')}
                        </Text>
                      )}
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.primary, marginTop: 6 }}>
                        📚 {c.recommendedLessonVi}
                      </Text>

                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                        <SakuraButton
                          title="Ôn riêng nhóm này"
                          icon="flash"
                          loading={generatingDrill}
                          onPress={() =>
                            startPersonalizedDrill({
                              rootCauseCode: c.rootCauseCode,
                              categoryCode: c.categoryCode,
                              title: c.titleVi,
                            })
                          }
                          style={{ flex: 1, paddingVertical: 9 }}
                        />
                        <SakuraButton
                          title="Xem chi tiết lỗi"
                          variant="outline"
                          onPress={() => handleViewClusterErrors(c)}
                          style={{ flex: 1, paddingVertical: 9 }}
                        />
                      </View>
                    </SakuraCard>
                  ))
                )}
              </>
            )}

            {/* TAB 3: REVIEW SCHEDULE & ANALYTICS REPORTS */}
            {activeTab === 'reports' && (
              <>
                <SectionHeader title="4. Lịch ôn tập thông minh (FSRS)" subtitle="Phân bổ theo độ bền trí nhớ thực tế" />
                <SakuraCard>
                  <View style={styles.scheduleRow}>
                    {[
                      { label: 'Quá hạn', val: d.schedule.overdue, color: theme.danger },
                      { label: 'Hôm nay', val: d.schedule.today, color: theme.primary },
                      { label: 'Ngày mai', val: d.schedule.tomorrow, color: theme.warning },
                      { label: '7 ngày', val: d.schedule.next7Days, color: theme.secondary },
                      { label: '30 ngày', val: d.schedule.next30Days, color: theme.sky },
                    ].map((b) => (
                      <View key={b.label} style={[styles.schedBox, { backgroundColor: theme.bgSoft }]}>
                        <Text style={{ fontSize: 18, fontWeight: '900', color: b.color }}>{b.val}</Text>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSecondary }}>{b.label}</Text>
                      </View>
                    ))}
                  </View>
                </SakuraCard>

                <SectionHeader title="5. Trạng thái ghi nhớ cá nhân" subtitle="Phân tách theo từng năng lực kiến thức" />
                <SakuraCard>
                  {Object.entries(STATE_LABELS).map(([code, meta]) => {
                    const cnt = d.reports.stateDistribution[code] ?? 0;
                    const totalAll = Math.max(
                      1,
                      Object.values(d.reports.stateDistribution).reduce((a, b) => a + b, 0)
                    );
                    const pct = Math.round((cnt / totalAll) * 100);
                    return (
                      <View key={code} style={{ marginBottom: 10 }}>
                        <View style={styles.rowBetween}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text }}>{meta.label}</Text>
                          <Text style={{ fontSize: 12.5, fontWeight: '800', color: meta.color }}>
                            {cnt} ({pct}%)
                          </Text>
                        </View>
                        <View style={[styles.barTrack, { backgroundColor: theme.bgSoft }]}>
                          <View style={[styles.barFill, { backgroundColor: meta.color, width: `${Math.max(3, pct)}%` }]} />
                        </View>
                      </View>
                    );
                  })}
                </SakuraCard>

                <SectionHeader
                  title="Hoạt động & Độ chính xác 7 ngày gần nhất"
                  subtitle={`Chính xác tuần này: ${d.reports.weeklyAccuracyPct}%${d.reports.prevWeekAccuracyPct !== null ? ` (Tuần trước: ${d.reports.prevWeekAccuracyPct}%)` : ''}`}
                />
                <SakuraCard>
                  {d.reports.dailyActivity.length === 0 ? (
                    <Text style={{ fontSize: 13, color: theme.textSecondary }}>
                      Chưa có lượt thực hành trong 7 ngày gần nhất.
                    </Text>
                  ) : (
                    d.reports.dailyActivity.map((day) => (
                      <View key={day.date} style={{ marginBottom: 9 }}>
                        <View style={styles.rowBetween}>
                          <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.text }}>{day.date}</Text>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>
                            {day.correct} đúng / {day.wrong} sai ({day.accuracy}%)
                          </Text>
                        </View>
                        <View style={[styles.barTrack, { backgroundColor: theme.bgSoft }]}>
                          <View style={[styles.barFill, { backgroundColor: theme.success, width: `${Math.max(4, day.accuracy)}%` }]} />
                        </View>
                      </View>
                    ))
                  )}
                </SakuraCard>

                <SectionHeader title="Tiến độ theo cấp độ JLPT N5–N1" />
                <SakuraCard>
                  {d.reports.jlptProgress.map((lv) => (
                    <View key={lv.jlptCode} style={[styles.dueRow, { borderColor: theme.border }]}>
                      <Text style={{ fontSize: 14, fontWeight: '900', color: theme.primary, width: 42 }}>
                        {lv.jlptCode}
                      </Text>
                      <Text style={{ fontSize: 13, color: theme.text, flex: 1 }}>
                        Đã học: <Text style={{ fontWeight: '800' }}>{lv.studied}</Text> · Thành thạo:{' '}
                        <Text style={{ fontWeight: '800', color: theme.success }}>{lv.mastered}</Text> · Yếu:{' '}
                        <Text style={{ fontWeight: '800', color: theme.danger }}>{lv.weak}</Text>
                      </Text>
                    </View>
                  ))}
                </SakuraCard>
              </>
            )}

            {/* TAB 4: NOTIFICATION & REMINDER PREFERENCES */}
            {activeTab === 'reminders' && prefsDraft && (
              <>
                <SectionHeader
                  title="6. Hệ thống nhắc ôn tập thông minh"
                  subtitle="Chống gửi trùng lặp · Tôn trọng giờ yên lặng · Hỗ trợ iOS, Android & Web"
                />
                <SakuraCard>
                  {[
                    { key: 'dailyReminderEnabled' as const, label: 'Nhắc học hàng ngày' },
                    { key: 'dueReviewEnabled' as const, label: 'Nhắc ôn nội dung đến hạn' },
                    { key: 'overdueAlertEnabled' as const, label: 'Cảnh báo nội dung quá hạn' },
                    { key: 'weakClusterEnabled' as const, label: 'Nhắc nhóm lỗi chưa khắc phục' },
                    { key: 'goalReminderEnabled' as const, label: 'Nhắc hoàn thành mục tiêu ngày' },
                    { key: 'weeklyReportEnabled' as const, label: 'Báo cáo tiến bộ hàng tuần' },
                  ].map((item) => (
                    <View key={item.key} style={styles.switchRow}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, flex: 1 }}>
                        {item.label}
                      </Text>
                      <Switch
                        value={prefsDraft[item.key]}
                        onValueChange={(v) => setPrefsDraft({ ...prefsDraft, [item.key]: v })}
                        trackColor={{ true: theme.primary }}
                      />
                    </View>
                  ))}

                  <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text, marginTop: 14, marginBottom: 6 }}>
                    Tần suất nhắc:
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {[
                      { k: 'smart_adaptive', l: '🧠 Thông minh (FSRS)' },
                      { k: 'daily', l: '📅 Hàng ngày' },
                      { k: 'weekdays', l: '💼 Thứ 2 – Thứ 6' },
                    ].map((f) => (
                      <SakuraChip
                        key={f.k}
                        label={f.l}
                        active={prefsDraft.frequency === f.k}
                        onPress={() =>
                          setPrefsDraft({
                            ...prefsDraft,
                            frequency: f.k as 'daily' | 'weekdays' | 'smart_adaptive',
                          })
                        }
                      />
                    ))}
                  </View>

                  <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text, marginTop: 10, marginBottom: 6 }}>
                    Các ngày nhắc trong tuần:
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {DAY_OPTIONS.map((day) => {
                      const active = prefsDraft.reminderDays.includes(day.key);
                      return (
                        <SakuraChip
                          key={day.key}
                          label={day.label}
                          active={active}
                          color={theme.secondary}
                          onPress={() => {
                            const nextDays = active
                              ? prefsDraft.reminderDays.filter((x) => x !== day.key)
                              : [...prefsDraft.reminderDays, day.key];
                            if (nextDays.length > 0) {
                              setPrefsDraft({ ...prefsDraft, reminderDays: nextDays });
                            }
                          }}
                        />
                      );
                    })}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginBottom: 4 }}>
                        Giờ nhắc (HH:mm)
                      </Text>
                      <TextInput
                        value={prefsDraft.reminderTime}
                        onChangeText={(v) => setPrefsDraft({ ...prefsDraft, reminderTime: v })}
                        placeholder="20:00"
                        placeholderTextColor={theme.textMuted}
                        style={[styles.timeInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginBottom: 4 }}>
                        Yên lặng từ
                      </Text>
                      <TextInput
                        value={prefsDraft.quietStart}
                        onChangeText={(v) => setPrefsDraft({ ...prefsDraft, quietStart: v })}
                        placeholder="22:30"
                        placeholderTextColor={theme.textMuted}
                        style={[styles.timeInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginBottom: 4 }}>
                        Đến
                      </Text>
                      <TextInput
                        value={prefsDraft.quietEnd}
                        onChangeText={(v) => setPrefsDraft({ ...prefsDraft, quietEnd: v })}
                        placeholder="07:00"
                        placeholderTextColor={theme.textMuted}
                        style={[styles.timeInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                      />
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                    <SakuraButton
                      title="Lưu lịch nhắc"
                      icon="save-outline"
                      loading={savingPrefs}
                      onPress={handleSavePrefs}
                      style={{ flex: 1 }}
                    />
                    <SakuraButton
                      title="Kiểm tra nhắc ngay"
                      icon="notifications-outline"
                      variant="outline"
                      onPress={handleTestReminder}
                      style={{ flex: 1 }}
                    />
                  </View>
                </SakuraCard>
              </>
            )}
          </>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  tabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  adviceBanner: {
    marginTop: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpiCard: {
    width: '48.5%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 6,
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  stateBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  scheduleRow: {
    flexDirection: 'row',
    gap: 6,
  },
  schedBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  timeInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  promptBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 8,
    gap: 8,
  },
  optionBtn: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  explainBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
});
