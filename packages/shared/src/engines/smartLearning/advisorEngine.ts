import type { AdvisorStatsInput, LearningAdvisorReport } from './types.js';

/**
 * Generates grounded, data-driven Vietnamese study advice from real user learning records.
 * Never invents numbers or clusters that do not exist in the user's actual history.
 */
export function buildLearningAdvisorReport(stats: AdvisorStatsInput): LearningAdvisorReport {
  const focusAreas: LearningAdvisorReport['focusAreas'] = [];
  const topCluster = stats.topClusters[0] ?? null;

  const estimatedMinutesToday = Math.min(
    45,
    Math.max(
      5,
      Math.ceil(stats.overdueCount * 0.8 + stats.dueCount * 0.6 + (topCluster ? 6 : 0))
    )
  );

  if (stats.overdueCount > 0) {
    focusAreas.push({
      titleVi: `Ôn gấp ${stats.overdueCount} kiến thức quá hạn`,
      reasonVi: 'Độ ghi nhớ đang giảm nhanh theo đường cong quên lãng FSRS — ôn ngay giúp khôi phục trí nhớ dài hạn.',
      priority: 'high',
      actionType: 'review_due',
    });
  }

  if (topCluster) {
    focusAreas.push({
      titleVi: `Khắc phục nhóm lỗi: ${topCluster.titleVi}`,
      reasonVi: `Bạn đã gặp lỗi này ${topCluster.occurrenceCount} lần (cải thiện ${Math.round(topCluster.improvementRate)}%). ${topCluster.recommendedLessonVi}.`,
      priority: 'high',
      actionType: 'fix_cluster',
      targetCode: topCluster.rootCauseCode,
    });
  }

  if (stats.weakCount > 0) {
    focusAreas.push({
      titleVi: `Củng cố ${stats.weakCount} mục kiến thức yếu`,
      reasonVi: 'Làm bài tập cá nhân hóa theo ngữ cảnh mới để chuyển từ trạng thái Yếu (WEAK) sang Ổn định (STABLE).',
      priority: 'medium',
      actionType: 'practice_weak',
    });
  }

  if (focusAreas.length === 0) {
    focusAreas.push({
      titleVi: 'Bắt đầu bài học mới JLPT',
      reasonVi: 'Hiện chưa có kiến thức tồn đọng hay lỗi chưa khắc phục — thời điểm lý tưởng để học thêm từ vựng, Kanji hoặc ngữ pháp mới!',
      priority: 'low',
      actionType: 'new_lesson',
    });
  }

  const totalLearned = stats.vocabLearned + stats.kanjiLearned + stats.grammarLearned;

  if (totalLearned === 0 && stats.weeklyAttempts === 0) {
    return {
      headlineVi: 'Chào mừng đến Trung tâm Học tập Thông minh Sakura!',
      summaryVi:
        'Hệ thống đang sẵn sàng ghi nhận quá trình học thực tế của bạn. Hãy hoàn thành 1 bài luyện từ vựng, chia thể hoặc ghép ngữ pháp để AI bắt đầu xây dựng hồ sơ trí nhớ riêng cho bạn.',
      recommendedActionVi: 'Hôm nay hãy bắt đầu bằng 5–10 phút học từ vựng N5 hoặc luyện Ghép Từ + Ngữ pháp.',
      estimatedMinutesToday: 10,
      focusAreas,
    };
  }

  const deltaNote =
    stats.prevWeekAccuracyPct !== null
      ? stats.weeklyAccuracyPct >= stats.prevWeekAccuracyPct
        ? ` Độ chính xác tuần này đạt ${stats.weeklyAccuracyPct}% (tăng ${stats.weeklyAccuracyPct - stats.prevWeekAccuracyPct}% so với tuần trước).`
        : ` Độ chính xác tuần này là ${stats.weeklyAccuracyPct}% (giảm ${stats.prevWeekAccuracyPct - stats.weeklyAccuracyPct}% so với tuần trước).`
      : stats.weeklyAttempts > 0
        ? ` Tuần này bạn đã thực hành ${stats.weeklyAttempts} lượt với độ chính xác ${stats.weeklyAccuracyPct}%.`
        : '';

  const clusterSentence = topCluster
    ? ` Tuy nhiên, bạn đang hay nhầm ở nhóm "${topCluster.titleVi}" (${topCluster.occurrenceCount} lần).`
    : '';

  const overdueSentence =
    stats.overdueCount > 0
      ? ` Hiện có ${stats.overdueCount} mục quá hạn và ${stats.dueCount} mục đến hạn ôn.`
      : stats.dueCount > 0
        ? ` Hiện có ${stats.dueCount} mục đến hạn ôn hôm nay.`
        : ' Không có mục nào bị quá hạn ôn tập.';

  const headlineVi = topCluster
    ? `Ưu tiên hôm nay: Khắc phục "${topCluster.titleVi}"`
    : stats.overdueCount > 0
      ? `Ưu tiên hôm nay: Ôn ${stats.overdueCount} mục quá hạn`
      : `Độ ghi nhớ ổn định (${stats.estimatedRetentionPct}%) · Chuỗi ${stats.streakDays} ngày`;

  const summaryVi = `Bạn đã học ${stats.vocabLearned} từ vựng, ${stats.kanjiLearned} Kanji và ${stats.grammarLearned} ngữ pháp (${stats.masteredCount} mục đã thành thạo).${deltaNote}${clusterSentence}${overdueSentence}`;

  const recommendedActionVi = topCluster
    ? `Hôm nay nên dành ${estimatedMinutesToday} phút ôn tập và làm bài tập củng cố nhóm "${topCluster.titleVi}" trước khi sang ngữ pháp mới.`
    : stats.dueCount > 0
      ? `Dành khoảng ${estimatedMinutesToday} phút hoàn thành ${stats.dueCount} thẻ đến hạn để giữ độ ghi nhớ trên 90%.`
      : 'Tiến độ rất tốt! Bạn có thể học bài mới hoặc luyện đặt câu thực tế trong Writing Studio.';

  return {
    headlineVi,
    summaryVi,
    recommendedActionVi,
    estimatedMinutesToday,
    focusAreas,
  };
}
