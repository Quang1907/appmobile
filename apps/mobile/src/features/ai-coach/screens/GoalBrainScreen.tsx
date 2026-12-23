import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChibiMascot } from '../../../components/ChibiMascot';
import { JlptBadge } from '../../../components/PosBadge';
import {
  SakuraButton,
  SakuraCard,
  SakuraChip,
  SakuraScreen,
  SakuraStateView,
} from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { sakuraAlert } from '../../../store/useAlertStore';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface GoalTaskItem {
  id: number;
  taskCode: string;
  title: string;
  descriptionVi: string;
  purposeVi: string;
  phaseLabel: string;
  weekNumber: number;
  dayNumber: number;
  estimatedMinutes: number;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  completionCriteriaVi: string;
  evaluationStandardVi: string;
  dependsOnCode: string | null;
  actionRoute: string | null;
  status: string;
  evidenceNote: string | null;
  outcomeScore: number | null;
}

interface WeaknessDeepItem {
  areaVi: string;
  rootCauseVi: string;
  remediationStrategyVi: string;
  recommendedRoute: string;
  impactSeverity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

interface ConstraintDeepItem {
  constraintVi: string;
  impactVi: string;
  scheduleAdaptationVi: string;
}

function addDaysIso(days: number): string {
  const d = new Date(Date.now() + days * 86400_000);
  return d.toISOString().slice(0, 10);
}

function nextJlptExamDate(month: 7 | 12): string {
  const now = new Date();
  let year = now.getFullYear();
  const candidate = new Date(year, month - 1, 5);
  if (candidate.getTime() <= now.getTime() + 14 * 86400_000) {
    year += 1;
  }
  return `${year}-${String(month).padStart(2, '0')}-05`;
}

const WEAKNESS_CHIPS = [
  'Chia thể động từ',
  'Ngữ pháp & đặt câu',
  'Đọc hiểu dài',
  'Nghe nhanh không kịp',
  'Phát âm & nói',
  'Nhớ Kanji',
];

const CONSTRAINT_CHIPS = [
  'Đi làm ca đêm',
  'Cuối tuần được nghỉ',
  'Bận đi làm hành chính',
  'Học lúc di chuyển (Offline)',
  'Dễ mệt / thiếu ngủ',
];

interface GoalBrainOverview {
  telemetry: {
    displayName: string;
    xp: number;
    streakDays: number;
    vocabLearned: number;
    grammarLearned: number;
    kanjiLearned: number;
    recentAttempts14d: number;
    recentAccuracyPct: number | null;
  };
  goal: {
    id: number;
    title: string;
    category: string;
    horizon: string;
    targetJlpt: string | null;
    currentLevel: string;
    dailyMinutes: number;
    targetDate: string | null;
    commitmentLevel: string;
    status: string;
    versionNumber: number;
    expectedProgressPct: number;
    actualProgressPct: number;
  } | null;
  plan: {
    id: number;
    versionNumber: number;
    status: string;
    analysis: {
      engineVersion?: string;
      gapAnalysisVi: string;
      strategicApproachVi: string;
      targetDate?: string;
      studyDaysPerWeek?: number;
      plannedHours: number;
      requiredHours: number;
      deficitHours?: number;
      isFeasible: boolean;
      daysRemaining: number;
      assumptions: string[];
      priorKnowledgeDiagnosisVi?: string | null;
      weaknessDeepDive?: WeaknessDeepItem[];
      constraintDeepDive?: ConstraintDeepItem[];
      weeklyScheduleBlueprint?: Array<{
        daysLabelVi: string;
        timeSlotVi: string;
        durationVi: string;
        weeklyMinutes?: number;
        focusVi: string;
        avoidVi: string;
      }>;
      deficitResolution?: {
        summaryVi: string;
        options: Array<{
          optionCode: string;
          titleVi: string;
          tradeoffVi: string;
          concretePlanVi: string;
          recommended: boolean;
        }>;
      } | null;
      timeBudget?: {
        calendarDays: number;
        studyDaysPerWeek: number;
        availableStudyDays: number;
        recoveryDays: number;
        assessmentDays: number;
        netPracticeDays: number;
        dailyStudyMinutes: number;
        totalStudyHours: number;
        requiredHours: number;
        deficitHours: number;
      };
      dependencyGraph?: Array<{
        id: string;
        nameVi: string;
        prerequisite: string;
        learningObjective: string;
        assessmentMethod: string;
        masteryCriteria: string;
        nextDependency: string;
      }>;
      validationReport?: {
        passed: boolean;
        checksPassed: number;
        totalChecks: number;
        checks: Array<{ labelVi: string; passed: boolean; detailVi: string }>;
      };
    };
    milestones: Array<{
      milestoneId?: string;
      phase: string;
      titleVi: string;
      calendarDays?: number;
      studyHours?: number;
      rationaleVi?: string;
      entryLevelVi?: string;
      knowledgeItems?: string[];
      skillsToDevelop?: string[];
      assessmentTestVi?: string;
      targetOutcomeVi: string;
      completionCriteriaVi?: string;
      gateConditionVi?: string;
      riskVi?: string;
      fallbackPlanVi?: string;
      gateStatus?: string;
      weightPct: number;
    }>;
    risks: Array<{ severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; titleVi: string; mitigationVi: string }>;
    successCriteria: string[];
  } | null;
  tasks: GoalTaskItem[];
  memoryLogs: Array<{
    id: number;
    memoryType: string;
    titleVi: string;
    summaryVi: string;
    createdAt: string;
  }>;
}

interface AdaptReport {
  scenario: string;
  problemDetectedVi: string;
  rootCauseVi: string;
  recommendedDecisionVi: string;
  adjustmentsVi: string[];
}

type BrainTab = 'plan' | 'tasks' | 'monitor' | 'memory';

export default function GoalBrainScreen() {
  const router = useRouter();
  const theme = useSakuraTheme();
  const queryClient = useQueryClient();
  const accessToken = useAppStore((s) => s.accessToken);

  const [tab, setTab] = useState<BrainTab>('plan');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create Goal Form State
  const [goalTitle, setGoalTitle] = useState('Chinh phục JLPT N4 vững ngữ pháp & đọc hiểu thực tế');
  const [currentLevel, setCurrentLevel] = useState('N5');
  const [targetJlpt, setTargetJlpt] = useState('N4');
  const [dailyMinutes, setDailyMinutes] = useState('45');
  const [studyDaysPerWeek, setStudyDaysPerWeek] = useState(5);
  const [targetDate, setTargetDate] = useState(addDaysIso(90));
  const [commitment, setCommitment] = useState<'light' | 'balanced' | 'intensive'>('balanced');
  const [weaknesses, setWeaknesses] = useState('');
  const [constraints, setConstraints] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const previewDays = (() => {
    const parsed = new Date(`${targetDate}T23:59:59`);
    if (Number.isNaN(parsed.getTime())) return 0;
    return Math.max(0, Math.ceil((parsed.getTime() - Date.now()) / 86400_000));
  })();
  const previewStudyDays = Math.round(previewDays * (studyDaysPerWeek / 7));
  const previewHours = Math.round((previewStudyDays * (parseInt(dailyMinutes, 10) || 30)) / 60);

  const appendChipText = (cur: string, chip: string, setter: (v: string) => void) => {
    if (cur.toLowerCase().includes(chip.toLowerCase())) return;
    setter(cur.trim() ? `${cur.trim()}, ${chip}` : chip);
  };

  // Task completion evidence state
  const [completingTaskId, setCompletingTaskId] = useState<number | null>(null);
  const [evidenceText, setEvidenceText] = useState('');
  const [outcomeScoreInput, setOutcomeScoreInput] = useState('85');
  const [adaptReport, setAdaptReport] = useState<AdaptReport | null>(null);
  const [adapting, setAdapting] = useState(false);

  const overviewQuery = useQuery({
    queryKey: ['goal-brain-overview'],
    enabled: Boolean(accessToken),
    queryFn: () => apiRequest<GoalBrainOverview>('/goal-brain/overview'),
  });

  const ov = overviewQuery.data;
  const goal = ov?.goal ?? null;
  const plan = ov?.plan ?? null;
  const tasks = ov?.tasks ?? [];

  const handleAnalyzeAndPlan = async () => {
    if (!goalTitle.trim()) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate.trim()) || previewDays < 7) {
      sakuraAlert.warning(
        'Ngày đạt mục tiêu chưa hợp lệ',
        'Vui lòng chọn ngày theo định dạng YYYY-MM-DD (tối thiểu cách hôm nay 7 ngày).'
      );
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest<GoalBrainOverview>('/goal-brain/analyze-and-plan', {
        method: 'POST',
        body: {
          title: goalTitle.trim(),
          category: 'jlpt',
          currentLevel,
          targetJlpt,
          dailyMinutes: Math.max(10, parseInt(dailyMinutes, 10) || 30),
          studyDaysPerWeek,
          targetDate: targetDate.trim(),
          commitmentLevel: commitment,
          weaknessesVi: weaknesses.trim() || undefined,
          constraintsVi: constraints.trim() || undefined,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ['goal-brain-overview'] });
      setShowCreateForm(false);
      setTab('plan');
      sakuraAlert.success(
        'Đã phân tích & lập kế hoạch dự thảo!',
        'Vui lòng xem kỹ Khoảng cách năng lực, Cột mốc, Rủi ro và bấm Phê duyệt để kích hoạt lộ trình.'
      );
    } catch (e) {
      sakuraAlert.error('Không thể lập kế hoạch', (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlanDecision = async (decision: 'approve' | 'reject') => {
    if (!plan) return;
    setSubmitting(true);
    try {
      await apiRequest(`/goal-brain/plans/${plan.id}/approve`, {
        method: 'POST',
        body: { decision },
      });
      await queryClient.invalidateQueries({ queryKey: ['goal-brain-overview'] });
      if (decision === 'approve') {
        setTab('tasks');
        sakuraAlert.success('Đã kích hoạt kế hoạch!', 'Các nhiệm vụ READY đầu tiên đã mở khóa. Hãy bắt đầu ngay nhé!');
      } else {
        setShowCreateForm(true);
      }
    } catch (e) {
      sakuraAlert.error('Thao tác thất bại', (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteTask = async (taskId: number, status: 'COMPLETED' | 'FAILED' | 'SKIPPED') => {
    if (status === 'COMPLETED' && evidenceText.trim().length < 2) {
      sakuraAlert.warning('Cần bằng chứng kết quả', 'Hãy ghi ngắn gọn kết quả thực tế bạn đạt được (vd: Đúng 9/10 câu chia thể).');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest(`/goal-brain/tasks/${taskId}`, {
        method: 'PATCH',
        body: {
          status,
          evidenceNote: evidenceText.trim() || (status === 'SKIPPED' ? 'Người dùng bỏ qua' : 'Chưa đạt yêu cầu'),
          outcomeScore: status === 'COMPLETED' ? Math.min(100, Math.max(0, parseInt(outcomeScoreInput, 10) || 80)) : 40,
        },
      });
      setCompletingTaskId(null);
      setEvidenceText('');
      await queryClient.invalidateQueries({ queryKey: ['goal-brain-overview'] });
    } catch (e) {
      sakuraAlert.error('Không thể cập nhật nhiệm vụ', (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunAdapt = async () => {
    if (!goal) return;
    setAdapting(true);
    try {
      const res = await apiRequest<{ report: AdaptReport }>(`/goal-brain/goals/${goal.id}/adapt`, {
        method: 'POST',
      });
      setAdaptReport(res.report);
      await queryClient.invalidateQueries({ queryKey: ['goal-brain-overview'] });
    } catch (e) {
      sakuraAlert.error('Không thể chạy vòng lặp tự điều chỉnh', (e as Error).message);
    } finally {
      setAdapting(false);
    }
  };

  if (!accessToken) {
    return (
      <SakuraScreen>
        <SakuraCard style={{ alignItems: 'center', padding: 22 }}>
          <ChibiMascot
            mood="sensei"
            size={76}
            message="Đăng nhập tài khoản Sakura để AI Goal Brain đọc dữ liệu học thật, lập kế hoạch chiến lược nhiều cấp, giao nhiệm vụ hằng ngày và lưu Bộ nhớ dài hạn riêng cho bạn!"
          />
          <SakuraButton
            title="Đăng nhập để kích hoạt AI Goal Brain"
            icon="log-in"
            onPress={() => router.push('/(auth)/login')}
            style={{ marginTop: 16, width: '100%' }}
          />
        </SakuraCard>
      </SakuraScreen>
    );
  }

  return (
    <SakuraScreen>
      <ChibiMascot
        mood={goal?.status === 'ACTIVE' ? 'celebrate' : 'sensei'}
        size={60}
        message={
          goal
            ? `Mục tiêu: "${goal.title}" · Tiến độ thực tế ${goal.actualProgressPct}% (kỳ vọng ${goal.expectedProgressPct}%).`
            : 'Chào bạn! Hãy nhập mục tiêu và quỹ thời gian thực tế — AI Goal Brain sẽ phân tích khoảng cách, rủi ro và trình kế hoạch chờ bạn phê duyệt.'
        }
      />

      {/* Top Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginBottom: 8 }}>
        {[
          { k: 'plan' as const, l: '🎯 Kế hoạch & Phê duyệt' },
          { k: 'tasks' as const, l: `📋 Nhiệm vụ (${tasks.filter((t) => t.status === 'COMPLETED').length}/${tasks.length})` },
          { k: 'monitor' as const, l: '📊 Theo dõi & Tự điều chỉnh' },
          { k: 'memory' as const, l: `🗂️ Bộ nhớ (${ov?.memoryLogs?.length ?? 0})` },
        ].map((t) => (
          <SakuraChip key={t.k} label={t.l} active={tab === t.k} onPress={() => setTab(t.k)} />
        ))}
      </ScrollView>

      <SakuraStateView
        loading={overviewQuery.isLoading}
        error={overviewQuery.error ? (overviewQuery.error as Error).message : null}
        onRetry={() => overviewQuery.refetch()}
      >
        {/* Create / Edit Goal Form */}
        {(!goal || showCreateForm) && (
          <SakuraCard style={{ marginBottom: 12, borderColor: theme.primary }}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: theme.text }}>
              🧠 Thiết lập mục tiêu cho AI Goal Brain
            </Text>
            <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 4 }}>
              Hệ thống tự động đọc dữ liệu thật của bạn ({ov?.telemetry.vocabLearned ?? 0} từ vựng, {ov?.telemetry.grammarLearned ?? 0} ngữ pháp, {ov?.telemetry.streakDays ?? 0} ngày streak) để lập chiến lược khả thi.
            </Text>

            <Text style={[styles.lbl, { color: theme.text }]}>Mục tiêu cụ thể của bạn:</Text>
            <TextInput
              value={goalTitle}
              onChangeText={setGoalTitle}
              placeholder="VD: Đỗ JLPT N3 trong 4 tháng và giao tiếp tự tin"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
            />

            <Text style={[styles.lbl, { color: theme.text }]}>Trình độ hiện tại → Mục tiêu JLPT:</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {['BEGINNER', 'N5', 'N4', 'N3', 'N2'].map((lv) => (
                <SakuraChip key={`cur-${lv}`} label={`Hiện: ${lv}`} active={currentLevel === lv} onPress={() => setCurrentLevel(lv)} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              {['N5', 'N4', 'N3', 'N2', 'N1'].map((lv) => (
                <SakuraChip key={`tgt-${lv}`} label={`Đích: ${lv}`} color={theme.secondary} active={targetJlpt === lv} onPress={() => setTargetJlpt(lv)} />
              ))}
            </View>

            <Text style={[styles.lbl, { color: theme.text }]}>Thời gian học thực tế mỗi ngày (phút) & Mức cam kết:</Text>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={dailyMinutes}
                onChangeText={setDailyMinutes}
                keyboardType="numeric"
                style={[styles.input, { width: 90, backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
              />
              {(['light', 'balanced', 'intensive'] as const).map((c) => (
                <SakuraChip
                  key={c}
                  label={c === 'light' ? 'Nhẹ' : c === 'balanced' ? 'Cân bằng' : 'Tăng tốc'}
                  active={commitment === c}
                  onPress={() => setCommitment(c)}
                />
              ))}
            </View>

            <Text style={[styles.lbl, { color: theme.text }]}>
              📅 Ngày đạt mục tiêu · Số ngày học/tuần ({studyDaysPerWeek} ngày/tuần → {previewStudyDays} ngày học / ~{previewHours}h thực học):
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
              {[3, 4, 5, 6, 7].map((d) => (
                <SakuraChip
                  key={`sd-${d}`}
                  label={`${d} ngày/tuần`}
                  color={theme.secondary}
                  active={studyDaysPerWeek === d}
                  onPress={() => setStudyDaysPerWeek(d)}
                />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
              {[
                { l: '+30 ngày', d: addDaysIso(30) },
                { l: '+60 ngày', d: addDaysIso(60) },
                { l: '+90 ngày', d: addDaysIso(90) },
                { l: '+180 ngày', d: addDaysIso(180) },
                { l: 'Kỳ thi JLPT T7', d: nextJlptExamDate(7) },
                { l: 'Kỳ thi JLPT T12', d: nextJlptExamDate(12) },
              ].map((opt) => (
                <SakuraChip
                  key={opt.l}
                  label={opt.l}
                  color={theme.primary}
                  active={targetDate === opt.d}
                  onPress={() => setTargetDate(opt.d)}
                />
              ))}
            </ScrollView>
            <TextInput
              value={targetDate}
              onChangeText={setTargetDate}
              placeholder="YYYY-MM-DD (VD: 2027-07-05)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
            />

            <Text style={[styles.lbl, { color: theme.text }]}>🎯 Điểm yếu chuyên môn cần AI phân tích sâu:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
              {WEAKNESS_CHIPS.map((chip) => (
                <SakuraChip
                  key={chip}
                  label={`+ ${chip}`}
                  color={theme.danger}
                  active={weaknesses.toLowerCase().includes(chip.toLowerCase())}
                  onPress={() => appendChipText(weaknesses, chip, setWeaknesses)}
                />
              ))}
            </ScrollView>
            <TextInput
              value={weaknesses}
              onChangeText={setWeaknesses}
              placeholder="VD: Hay nhầm chia thể nhóm 1, đọc hiểu dài chậm, nghe nhanh chưa kịp..."
              placeholderTextColor={theme.textMuted}
              multiline
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
            />

            <Text style={[styles.lbl, { color: theme.text }]}>⏱️ Giới hạn thực tế (lịch làm việc, sức khỏe, mạng...):</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
              {CONSTRAINT_CHIPS.map((chip) => (
                <SakuraChip
                  key={chip}
                  label={`+ ${chip}`}
                  color={theme.warning}
                  active={constraints.toLowerCase().includes(chip.toLowerCase())}
                  onPress={() => appendChipText(constraints, chip, setConstraints)}
                />
              ))}
            </ScrollView>
            <TextInput
              value={constraints}
              onChangeText={setConstraints}
              placeholder="VD: Bận đi làm đến 19h, hay di chuyển không có mạng, dễ mệt buổi tối..."
              placeholderTextColor={theme.textMuted}
              multiline
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <SakuraButton
                title="Phân tích & Lập kế hoạch dự thảo"
                icon="sparkles"
                loading={submitting}
                onPress={handleAnalyzeAndPlan}
                style={{ flex: 1 }}
              />
              {goal && (
                <SakuraButton title="Đóng" variant="outline" onPress={() => setShowCreateForm(false)} />
              )}
            </View>
          </SakuraCard>
        )}

        {/* TAB 1: PLAN & HUMAN APPROVAL */}
        {tab === 'plan' && goal && plan && (
          <View style={{ gap: 10 }}>
            <SakuraCard>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {goal.targetJlpt && <JlptBadge level={goal.targetJlpt} />}
                  <Text style={{ fontSize: 12, fontWeight: '900', color: plan.status === 'APPROVED' ? theme.success : theme.warning }}>
                    {plan.status === 'APPROVED' ? '✅ ĐÃ PHÊ DUYỆT & KÍCH HOẠT' : '⏳ CHỜ NGƯỜI DÙNG PHÊ DUYỆT'}
                  </Text>
                </View>
                <Pressable onPress={() => setShowCreateForm(true)}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>+ Mục tiêu mới</Text>
                </Pressable>
              </View>

              <Text style={{ fontSize: 17, fontWeight: '900', color: theme.text, marginTop: 8 }}>{goal.title}</Text>
              <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 4 }}>
                Đích: <Text style={{ fontWeight: '900', color: theme.primary }}>{goal.targetDate || plan.analysis.targetDate || '—'}</Text> · {goal.dailyMinutes} phút/ngày · {plan.analysis.daysRemaining} ngày ({plan.analysis.plannedHours}h dự kiến / {plan.analysis.requiredHours}h khuyến nghị)
              </Text>

              <Text style={[styles.secTitle, { color: theme.secondary }]}>1. Phân tích khoảng cách (Gap Analysis)</Text>
              <Text style={{ fontSize: 13, color: theme.text, lineHeight: 19 }}>{plan.analysis.gapAnalysisVi}</Text>

              {(plan.analysis.priorKnowledgeDiagnosisVi ||
                (plan.analysis.weaknessDeepDive?.length ?? 0) > 0 ||
                (plan.analysis.constraintDeepDive?.length ?? 0) > 0) && (
                <>
                  <Text style={[styles.secTitle, { color: theme.danger }]}>
                    🔍 Phân tích sâu Nền tảng, Điểm yếu & Giới hạn thực tế
                  </Text>
                  {plan.analysis.priorKnowledgeDiagnosisVi && (
                    <View style={[styles.miniCard, { backgroundColor: theme.secondarySoft, borderColor: theme.secondary + '66' }]}>
                      <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.secondary }}>
                        🩺 Chẩn đoán nền tảng đã học
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.text, marginTop: 3, lineHeight: 18 }}>
                        {plan.analysis.priorKnowledgeDiagnosisVi}
                      </Text>
                    </View>
                  )}
                  {(plan.analysis.weaknessDeepDive ?? []).map((w, wi) => (
                    <View key={`wd-${wi}`} style={[styles.miniCard, { backgroundColor: theme.dangerSoft, borderColor: theme.danger + '55' }]}>
                      <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.danger }}>
                        [{w.impactSeverity}] {w.areaVi}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.text, marginTop: 3, lineHeight: 17 }}>
                        • Nguyên nhân gốc: {w.rootCauseVi}
                      </Text>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: theme.text, marginTop: 3, lineHeight: 17 }}>
                        • Cách khắc phục: {w.remediationStrategyVi}
                      </Text>
                    </View>
                  ))}
                  {(plan.analysis.constraintDeepDive ?? []).map((c, ci) => (
                    <View key={`cd-${ci}`} style={[styles.miniCard, { backgroundColor: theme.warningSoft, borderColor: theme.warning + '66' }]}>
                      <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.text }}>
                        ⏱️ {c.constraintVi}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2, lineHeight: 17 }}>
                        • Ảnh hưởng: {c.impactVi}
                      </Text>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: theme.text, marginTop: 2, lineHeight: 17 }}>
                        • Điều chỉnh lịch thực tế: {c.scheduleAdaptationVi}
                      </Text>
                    </View>
                  ))}
                </>
              )}

              {plan.analysis.deficitResolution && (
                <>
                  <Text style={[styles.secTitle, { color: theme.danger }]}>
                    ⚖️ Phân tích thiếu giờ & Phương án về đích chính xác
                  </Text>
                  <Text style={{ fontSize: 12.5, color: theme.text, lineHeight: 18, marginBottom: 4 }}>
                    {plan.analysis.deficitResolution.summaryVi}
                  </Text>
                  {plan.analysis.deficitResolution.options.map((opt) => (
                    <View
                      key={opt.optionCode}
                      style={[
                        styles.miniCard,
                        {
                          backgroundColor: opt.recommended ? theme.successSoft : theme.bgSoft,
                          borderColor: opt.recommended ? theme.success : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '900', color: opt.recommended ? theme.success : theme.text }}>
                        {opt.optionCode}: {opt.titleVi} {opt.recommended ? '★ Khuyến nghị' : ''}
                      </Text>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text, marginTop: 3, lineHeight: 17 }}>
                        • Lịch/Cách làm cụ thể: {opt.concretePlanVi}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 2, lineHeight: 16 }}>
                        • Đánh đổi: {opt.tradeoffVi}
                      </Text>
                    </View>
                  ))}
                </>
              )}

              {(plan.analysis.weeklyScheduleBlueprint?.length ?? 0) > 0 && (
                <>
                  <Text style={[styles.secTitle, { color: theme.primary }]}>
                    🗓️ Lịch học chi tiết tối ưu theo hoàn cảnh của bạn
                  </Text>
                  {(plan.analysis.weeklyScheduleBlueprint ?? []).map((blk, bi) => (
                    <View key={`ws-${bi}`} style={[styles.miniCard, { backgroundColor: theme.primarySoft, borderColor: theme.primary + '55' }]}>
                      <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.primary }}>
                        {blk.daysLabelVi} · {blk.durationVi}
                      </Text>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text, marginTop: 2 }}>
                        ⏰ Khung giờ tối ưu: {blk.timeSlotVi}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.text, marginTop: 2, lineHeight: 17 }}>
                        ✅ Nên học: {blk.focusVi}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: theme.danger, marginTop: 2, lineHeight: 16 }}>
                        ⚠️ Cần tránh: {blk.avoidVi}
                      </Text>
                    </View>
                  ))}
                </>
              )}

              <Text style={[styles.secTitle, { color: theme.secondary }]}>2. Chiến lược thực thi</Text>
              <Text style={{ fontSize: 13, color: theme.text, lineHeight: 19 }}>{plan.analysis.strategicApproachVi}</Text>

              {plan.analysis.timeBudget && (
                <View style={[styles.miniCard, { backgroundColor: theme.bgSoft, borderColor: theme.primary + '55', marginTop: 8 }]}>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: theme.primary }}>
                    ⏱️ Phân bổ thời gian chính xác (Time Distribution Engine V2)
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.text, marginTop: 3, lineHeight: 18 }}>
                    • Tổng lịch: <Text style={{ fontWeight: '900' }}>{plan.analysis.timeBudget.calendarDays} ngày</Text> ({plan.analysis.timeBudget.studyDaysPerWeek} ngày học/tuần)
                    {'\n'}• Thực học: <Text style={{ fontWeight: '900' }}>{plan.analysis.timeBudget.availableStudyDays} ngày</Text> ({plan.analysis.timeBudget.netPracticeDays} ngày luyện + {plan.analysis.timeBudget.assessmentDays} ngày kiểm tra) · Nghỉ/bù: <Text style={{ fontWeight: '900' }}>{plan.analysis.timeBudget.recoveryDays} ngày</Text>
                    {'\n'}• Tổng giờ thực học: <Text style={{ fontWeight: '900', color: plan.analysis.timeBudget.deficitHours > 0 ? theme.danger : theme.success }}>{plan.analysis.timeBudget.totalStudyHours}h / {plan.analysis.timeBudget.requiredHours}h</Text>
                    {plan.analysis.timeBudget.deficitHours > 0 ? ` (Thiếu ${plan.analysis.timeBudget.deficitHours}h)` : ' (Đủ quỹ giờ)'}
                  </Text>
                </View>
              )}

              {plan.analysis.validationReport && (
                <View style={[styles.miniCard, { backgroundColor: theme.successSoft, borderColor: theme.success, marginTop: 8 }]}>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: theme.success }}>
                    ✅ Kiểm định chất lượng kế hoạch V2: {plan.analysis.validationReport.checksPassed}/{plan.analysis.validationReport.totalChecks} tiêu chí đạt chuẩn
                  </Text>
                </View>
              )}

              {(plan.analysis.dependencyGraph?.length ?? 0) > 0 && (
                <>
                  <Text style={[styles.secTitle, { color: theme.secondary }]}>🔗 Đồ thị phụ thuộc kiến thức (Dependency Graph)</Text>
                  {(plan.analysis.dependencyGraph ?? []).map((node) => (
                    <View key={node.id} style={[styles.miniCard, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}>
                      <Text style={{ fontSize: 12, fontWeight: '900', color: theme.secondary }}>
                        {node.id}: {node.nameVi}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 2 }}>
                        • Tiên quyết: {node.prerequisite}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: theme.text, marginTop: 2 }}>
                        • Đạt chuẩn (Mastery): {node.masteryCriteria}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: theme.primary, fontWeight: '700', marginTop: 2 }}>
                        → Mở khóa: {node.nextDependency}
                      </Text>
                    </View>
                  ))}
                </>
              )}

              <Text style={[styles.secTitle, { color: theme.secondary }]}>3. Các cột mốc chiến lược V2 (Competency-Gated Milestones)</Text>
              {plan.milestones.map((m, i) => (
                <View key={i} style={[styles.miniCard, { backgroundColor: theme.bgSoft, borderColor: m.gateStatus === 'READY' ? theme.primary : theme.border }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <Text style={{ fontSize: 12, fontWeight: '900', color: theme.primary, flex: 1 }}>
                      {m.phase} {m.studyHours ? `· ~${m.studyHours}h` : ''}
                    </Text>
                    {m.gateStatus && (
                      <Text style={{ fontSize: 10.5, fontWeight: '900', color: m.gateStatus === 'READY' ? theme.success : theme.textMuted }}>
                        {m.gateStatus === 'READY' ? '🔓 ĐANG MỞ' : '🔒 CHỜ ĐẠT CỔNG TRƯỚC'}
                      </Text>
                    )}
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: '900', color: theme.text, marginTop: 2 }}>{m.titleVi}</Text>
                  {m.rationaleVi && (
                    <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 3 }}>• Lý do: {m.rationaleVi}</Text>
                  )}
                  {m.assessmentTestVi && (
                    <Text style={{ fontSize: 11.5, color: theme.text, marginTop: 2 }}>• Bài kiểm tra: {m.assessmentTestVi}</Text>
                  )}
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary, marginTop: 3 }}>
                    • Outcome đo lường: {m.targetOutcomeVi}
                  </Text>
                  {m.gateConditionVi && (
                    <Text style={{ fontSize: 11.5, color: theme.primary, fontWeight: '700', marginTop: 2 }}>
                      • Điều kiện chuyển giai đoạn: {m.gateConditionVi}
                    </Text>
                  )}
                  {m.fallbackPlanVi && (
                    <Text style={{ fontSize: 11.5, color: theme.warning, marginTop: 2 }}>
                      • Phương án khi chưa đạt: {m.fallbackPlanVi}
                    </Text>
                  )}
                </View>
              ))}

              <Text style={[styles.secTitle, { color: theme.danger }]}>4. Đánh giá rủi ro (Risk Management)</Text>
              {plan.risks.map((r, i) => (
                <View key={i} style={[styles.miniCard, { backgroundColor: r.severity === 'CRITICAL' || r.severity === 'HIGH' ? theme.dangerSoft : theme.warningSoft, borderColor: theme.border }]}>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: theme.text }}>
                    [{r.severity}] {r.titleVi}
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                    → Giảm thiểu: {r.mitigationVi}
                  </Text>
                </View>
              ))}

              <Text style={[styles.secTitle, { color: theme.success }]}>5. Tiêu chuẩn đánh giá thành công</Text>
              {plan.successCriteria.map((sc, i) => (
                <Text key={i} style={{ fontSize: 12.5, color: theme.text, marginTop: 3 }}>• {sc}</Text>
              ))}

              {plan.status === 'AWAITING_APPROVAL' && (
                <View style={[styles.approvalBox, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}>
                  <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.text }}>
                    🛡️ Cơ chế Xác nhận (Human Approval Engine)
                  </Text>
                  <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 3 }}>
                    Hệ thống KHÔNG tự ý kích hoạt khi bạn chưa duyệt. Xác nhận kế hoạch này để mở khóa nhiệm vụ hằng ngày?
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                    <SakuraButton
                      title="Phê duyệt & Kích hoạt"
                      icon="checkmark-circle"
                      loading={submitting}
                      onPress={() => handlePlanDecision('approve')}
                      style={{ flex: 1.3 }}
                    />
                    <SakuraButton
                      title="Từ chối / Sửa lại"
                      variant="outline"
                      onPress={() => handlePlanDecision('reject')}
                      style={{ flex: 0.9 }}
                    />
                  </View>
                </View>
              )}
            </SakuraCard>
          </View>
        )}

        {/* TAB 2: DAILY ACTION TASKS */}
        {tab === 'tasks' && (
          <View style={{ gap: 10 }}>
            {tasks.length === 0 ? (
              <SakuraCard>
                <Text style={{ color: theme.textSecondary }}>Chưa có nhiệm vụ. Hãy tạo và phê duyệt kế hoạch trước nhé!</Text>
              </SakuraCard>
            ) : (
              tasks.map((t) => {
                const isDone = t.status === 'COMPLETED';
                const isReady = t.status === 'READY' || t.status === 'IN_PROGRESS';
                return (
                  <SakuraCard
                    key={t.id}
                    style={{
                      borderColor: isDone ? theme.success : isReady ? theme.primary : theme.border,
                      backgroundColor: isDone ? theme.successSoft : theme.card,
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 12, fontWeight: '900', color: theme.primary }}>
                        {t.taskCode} · {t.phaseLabel} · Ngày {t.dayNumber} · {t.estimatedMinutes}p
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '900',
                          color: isDone ? theme.success : isReady ? theme.secondary : theme.textMuted,
                        }}
                      >
                        [{t.priority}] {t.status}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 15, fontWeight: '900', color: theme.text, marginTop: 4 }}>{t.title}</Text>
                    <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 3 }}>{t.descriptionVi}</Text>
                    <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 4 }}>
                      🎯 Tiêu chuẩn: {t.evaluationStandardVi}
                    </Text>

                    {isDone && (
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.success, marginTop: 6 }}>
                        ✅ Outcome: {t.outcomeScore ?? '—'}/100 · Bằng chứng: {t.evidenceNote}
                      </Text>
                    )}

                    {!isDone && goal?.status === 'ACTIVE' && (
                      <View style={{ marginTop: 10 }}>
                        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                          {t.actionRoute && (
                            <SakuraButton
                              title="Mở bài luyện →"
                              icon="play"
                              variant="secondary"
                              onPress={() => router.push(t.actionRoute as never)}
                              style={{ flex: 1 }}
                            />
                          )}
                          <SakuraButton
                            title={completingTaskId === t.id ? 'Đóng' : 'Xác nhận hoàn thành'}
                            icon="checkmark-done"
                            variant="outline"
                            onPress={() => {
                              setCompletingTaskId(completingTaskId === t.id ? null : t.id);
                              setEvidenceText('');
                              setOutcomeScoreInput('85');
                            }}
                            style={{ flex: 1 }}
                          />
                        </View>

                        {completingTaskId === t.id && (
                          <View style={[styles.miniCard, { backgroundColor: theme.bgSoft, borderColor: theme.primary, marginTop: 8 }]}>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.text }}>
                              Ghi nhận bằng chứng & Điểm Outcome thực tế (0–100):
                            </Text>
                            <TextInput
                              value={evidenceText}
                              onChangeText={setEvidenceText}
                              placeholder="VD: Hoàn thành 10/10 câu chia thể, đúng 9 câu..."
                              placeholderTextColor={theme.textMuted}
                              style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text, marginTop: 6 }]}
                            />
                            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 8 }}>
                              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>Điểm Outcome:</Text>
                              <TextInput
                                value={outcomeScoreInput}
                                onChangeText={setOutcomeScoreInput}
                                keyboardType="numeric"
                                style={[styles.input, { width: 70, backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
                              />
                              <SakuraButton
                                title="Lưu Hoàn thành"
                                loading={submitting}
                                onPress={() => handleCompleteTask(t.id, 'COMPLETED')}
                                style={{ flex: 1 }}
                              />
                            </View>
                          </View>
                        )}
                      </View>
                    )}
                  </SakuraCard>
                );
              })
            )}
          </View>
        )}

        {/* TAB 3: MONITORING & ADAPTIVE ENGINE */}
        {tab === 'monitor' && goal && (
          <View style={{ gap: 10 }}>
            <SakuraCard>
              <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.text }}>
                📊 Expected vs Actual Progress
              </Text>
              <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 6 }}>
                Thực tế: <Text style={{ fontWeight: '900', color: theme.primary }}>{goal.actualProgressPct}%</Text> · Kỳ vọng: <Text style={{ fontWeight: '900', color: theme.secondary }}>{goal.expectedProgressPct}%</Text>
              </Text>
              <View style={[styles.barTrack, { backgroundColor: theme.bgSoft }]}>
                <View style={[styles.barFill, { backgroundColor: theme.primary, width: `${Math.max(4, goal.actualProgressPct)}%` }]} />
              </View>
              <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 8 }}>
                Dữ liệu xác thực 14 ngày: {ov?.telemetry.recentAttempts14d ?? 0} lượt làm bài · Độ chính xác {ov?.telemetry.recentAccuracyPct ?? 'Chưa có'}% · Streak {ov?.telemetry.streakDays ?? 0} ngày.
              </Text>

              <SakuraButton
                title="Chạy vòng lặp Tự điều chỉnh (OBSERVE → OPTIMIZE)"
                icon="refresh-circle"
                loading={adapting}
                onPress={handleRunAdapt}
                style={{ marginTop: 12 }}
              />
            </SakuraCard>

            {adaptReport && (
              <SakuraCard style={{ borderColor: theme.secondary }}>
                <Text style={{ fontSize: 14, fontWeight: '900', color: theme.secondary }}>
                  🧠 Báo cáo Tự điều chỉnh ({adaptReport.scenario})
                </Text>
                <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text, marginTop: 6 }}>
                  • Vấn đề phát hiện: {adaptReport.problemDetectedVi}
                </Text>
                <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 4 }}>
                  • Nguyên nhân gốc: {adaptReport.rootCauseVi}
                </Text>
                <Text style={{ fontSize: 13, fontWeight: '800', color: theme.primary, marginTop: 6 }}>
                  • Quyết định đề xuất: {adaptReport.recommendedDecisionVi}
                </Text>
                {adaptReport.adjustmentsVi.map((a, i) => (
                  <Text key={i} style={{ fontSize: 12.5, color: theme.text, marginTop: 3 }}>
                    ✓ {a}
                  </Text>
                ))}
              </SakuraCard>
            )}
          </View>
        )}

        {/* TAB 4: LONG-TERM MEMORY */}
        {tab === 'memory' && (
          <View style={{ gap: 8 }}>
            {(ov?.memoryLogs ?? []).length === 0 ? (
              <SakuraCard>
                <Text style={{ color: theme.textSecondary }}>Chưa có bản ghi bộ nhớ dài hạn nào.</Text>
              </SakuraCard>
            ) : (
              (ov?.memoryLogs ?? []).map((m) => (
                <SakuraCard key={m.id} style={{ padding: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontSize: 11, fontWeight: '900', color: theme.secondary, textTransform: 'uppercase' }}>
                      {m.memoryType}
                    </Text>
                    <Text style={{ fontSize: 11, color: theme.textMuted }}>
                      {String(m.createdAt).slice(0, 16).replace('T', ' ')}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.text, marginTop: 3 }}>{m.titleVi}</Text>
                  <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 2, lineHeight: 18 }}>{m.summaryVi}</Text>
                </SakuraCard>
              ))
            )}
          </View>
        )}
      </SakuraStateView>
    </SakuraScreen>
  );
}

const styles = StyleSheet.create({
  lbl: { fontSize: 12.5, fontWeight: '800', marginTop: 10, marginBottom: 4 },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  secTitle: { fontSize: 13.5, fontWeight: '900', marginTop: 12, marginBottom: 4 },
  miniCard: { borderRadius: 10, borderWidth: 1, padding: 9, marginTop: 5 },
  approvalBox: { borderRadius: 12, borderWidth: 1.5, padding: 12, marginTop: 14 },
  barTrack: { height: 10, borderRadius: 999, overflow: 'hidden', marginTop: 8 },
  barFill: { height: '100%', borderRadius: 999 },
});
