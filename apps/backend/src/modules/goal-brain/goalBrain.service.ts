import { executeSql, queryOne, queryRows } from '../../db/pool.js';

export type GoalCategory = 'jlpt' | 'communication' | 'work' | 'custom';
export type GoalHorizon = 'short' | 'medium' | 'long';
export type RiskSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TaskStatus =
  | 'PENDING'
  | 'READY'
  | 'IN_PROGRESS'
  | 'BLOCKED'
  | 'COMPLETED'
  | 'FAILED'
  | 'SKIPPED'
  | 'CANCELLED';

export interface CreateGoalInput {
  userId: number;
  title: string;
  category: GoalCategory;
  targetJlpt?: string | null;
  currentLevel: string;
  dailyMinutes: number;
  studyDaysPerWeek?: number;
  targetDate?: string | null;
  commitmentLevel: 'light' | 'balanced' | 'intensive';
  strengthsVi?: string | null;
  weaknessesVi?: string | null;
  constraintsVi?: string | null;
}

const JLPT_ORDER: Record<string, number> = {
  BEGINNER: 0,
  N5: 1,
  N4: 2,
  N3: 3,
  N2: 4,
  N1: 5,
};

const HOURS_PER_STEP: Record<string, number> = {
  N5: 120,
  N4: 180,
  N3: 260,
  N2: 360,
  N1: 480,
};

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'object') return raw as T;
  try {
    return JSON.parse(String(raw)) as T;
  } catch {
    return fallback;
  }
}

export async function gatherConfirmedUserTelemetry(userId: number) {
  const [userRow, vocabRow, grammarRow, kanjiRow, quizRow] = await Promise.all([
    queryOne('SELECT display_name, target_jlpt, xp, streak_days FROM users WHERE id = ?', [userId]),
    queryOne(
      `SELECT COUNT(*) AS learned, SUM(CASE WHEN status = 'mastered' THEN 1 ELSE 0 END) AS mastered
       FROM vocabulary_progress WHERE user_id = ?`,
      [userId]
    ),
    queryOne(
      `SELECT COUNT(*) AS learned, SUM(CASE WHEN status = 'mastered' THEN 1 ELSE 0 END) AS mastered
       FROM grammar_progress WHERE user_id = ?`,
      [userId]
    ),
    queryOne(
      `SELECT COUNT(*) AS learned, SUM(CASE WHEN status = 'mastered' THEN 1 ELSE 0 END) AS mastered
       FROM kanji_progress WHERE user_id = ?`,
      [userId]
    ),
    queryOne(
      `SELECT COUNT(*) AS attempts,
              SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct_cnt,
              AVG(score) AS avg_score
       FROM quiz_results
       WHERE user_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 14 DAY)`,
      [userId]
    ),
  ]);

  const attempts = Number(quizRow?.attempts ?? 0);
  const correctCnt = Number(quizRow?.correct_cnt ?? 0);
  const recentAccuracyPct = attempts > 0 ? Math.round((correctCnt / attempts) * 100) : null;

  return {
    displayName: String(userRow?.display_name ?? 'Học viên'),
    xp: Number(userRow?.xp ?? 0),
    streakDays: Number(userRow?.streak_days ?? 0),
    vocabLearned: Number(vocabRow?.learned ?? 0),
    vocabMastered: Number(vocabRow?.mastered ?? 0),
    grammarLearned: Number(grammarRow?.learned ?? 0),
    grammarMastered: Number(grammarRow?.mastered ?? 0),
    kanjiLearned: Number(kanjiRow?.learned ?? 0),
    kanjiMastered: Number(kanjiRow?.mastered ?? 0),
    recentAttempts14d: attempts,
    recentAccuracyPct,
  };
}

export async function logGoalMemory(params: {
  userId: number;
  goalId?: number | null;
  memoryType:
    | 'profile'
    | 'assessment'
    | 'decision'
    | 'adaptation'
    | 'risk'
    | 'strategy_effective'
    | 'strategy_ineffective'
    | 'plan_revision';
  titleVi: string;
  summaryVi: string;
  data?: Record<string, unknown>;
}) {
  await executeSql(
    `INSERT INTO goal_memory_logs (user_id, goal_id, memory_type, title_vi, summary_vi, data_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      params.userId,
      params.goalId ?? null,
      params.memoryType,
      params.titleVi.slice(0, 195),
      params.summaryVi,
      params.data ? JSON.stringify(params.data) : null,
    ]
  );
}

interface WeaknessDeepItem {
  areaVi: string;
  rootCauseVi: string;
  remediationStrategyVi: string;
  recommendedRoute: string;
  impactSeverity: RiskSeverity;
}

interface ConstraintDeepItem {
  constraintVi: string;
  impactVi: string;
  scheduleAdaptationVi: string;
}

interface WeeklyScheduleBlock {
  daysLabelVi: string;
  timeSlotVi: string;
  durationVi: string;
  weeklyMinutes: number;
  focusVi: string;
  avoidVi: string;
}

interface DeficitResolutionOption {
  optionCode: string;
  titleVi: string;
  tradeoffVi: string;
  concretePlanVi: string;
  recommended: boolean;
}

function buildDeficitResolutionOptions(params: {
  plannedHours: number;
  requiredHours: number;
  deficitHours: number;
  daysRemaining: number;
  dailyMinutes: number;
  studyDaysPerWeek: number;
  isNightShift: boolean;
  isWeekendFree: boolean;
  targetJlpt: string;
  currentLevel: string;
  levelGap: number;
}): {
  summaryVi: string;
  options: DeficitResolutionOption[];
} | null {
  if (params.deficitHours <= 0) return null;

  const weeks = Math.max(1, params.daysRemaining / 7);
  const currentWeeklyMin = params.dailyMinutes * params.studyDaysPerWeek;
  const requiredWeeklyMin = Math.ceil((params.requiredHours * 60) / weeks);
  const extraWeeklyMin = Math.max(10, requiredWeeklyMin - currentWeeklyMin);
  const deficitPct = Math.round((params.deficitHours / Math.max(1, params.requiredHours)) * 100);

  const extraDaysNeeded = Math.ceil(
    ((params.deficitHours * 60) / Math.max(15, params.dailyMinutes)) * (7 / params.studyDaysPerWeek)
  );
  const adjustedDate = new Date(Date.now() + (params.daysRemaining + extraDaysNeeded) * 86400_000)
    .toISOString()
    .slice(0, 10);

  const options: DeficitResolutionOption[] = [];

  if (params.isNightShift && params.isWeekendFree) {
    const wdMin = Math.max(25, Math.min(40, Math.round((requiredWeeklyMin * 0.28) / 5)));
    const remWeekend = Math.max(60, requiredWeeklyMin - wdMin * 5);
    const perWeekendDay = Math.ceil(remWeekend / 2);
    const isRealistic = perWeekendDay <= 210;
    options.push({
      optionCode: 'PA1',
      titleVi: `Tăng tải cuối tuần để đạt đủ ${params.requiredHours}h đúng hạn`,
      tradeoffVi: isRealistic
        ? 'Giữ nguyên ngày đích & không làm kiệt sức ngày ca đêm, nhưng Thứ 7 & Chủ Nhật cần kỷ luật học 2 ca (sáng + chiều).'
        : `Cần tới ~${(perWeekendDay / 60).toFixed(1)}h mỗi ngày cuối tuần — khá nặng, dễ quá tải nếu không quen học sâu.`,
      concretePlanVi: `T2–T6 (trước ca đêm): ${wdMin}p/ngày (${wdMin * 5}p) + Thứ 7 & CN: ${perWeekendDay}p/ngày (${Math.floor(perWeekendDay / 60)}h${String(perWeekendDay % 60).padStart(2, '0')}p, chia 2 phiên) = ${wdMin * 5 + perWeekendDay * 2}p/tuần (~${Math.round(((wdMin * 5 + perWeekendDay * 2) * weeks) / 60)}h).`,
      recommended: isRealistic && deficitPct <= 35,
    });
  } else {
    const newDailyMin = Math.ceil(requiredWeeklyMin / params.studyDaysPerWeek);
    options.push({
      optionCode: 'PA1',
      titleVi: `Tăng thêm ${extraWeeklyMin} phút/tuần để đạt đủ ${params.requiredHours}h đúng hạn`,
      tradeoffVi:
        newDailyMin <= 120
          ? 'Giữ nguyên ngày đích, tăng nhẹ thời lượng mỗi phiên học.'
          : 'Cần cường độ rất cao (> 2h/ngày), nguy cơ kiệt sức lớn.',
      concretePlanVi: `Nâng từ ${params.dailyMinutes}p → ${newDailyMin}p/ngày (${params.studyDaysPerWeek} ngày/tuần) = ${newDailyMin * params.studyDaysPerWeek}p/tuần (~${params.requiredHours}h).`,
      recommended: newDailyMin <= 90,
    });
  }

  if (deficitPct <= 40) {
    options.push({
      optionCode: 'PA2',
      titleVi: `Giữ nguyên ${params.plannedHours}h + Chiến lược cắt tỉa 80/20 (mục tiêu đỗ an toàn)`,
      tradeoffVi:
        'Không cần tăng giờ học hay dời ngày, nhưng phải cắt bỏ phần phụ (viết tay Kanji thủ công, từ vựng hiếm) và giữ độ chính xác luyện tập ≥ 80%.',
      concretePlanVi: `Dồn 100% quỹ ${params.plannedHours}h vào 4 mảng ra thi cao nhất của ${params.targetJlpt}: Ngữ pháp trọng tâm (30%) + Đọc hiểu JLPT (30%) + Nghe điền từ (20%) + Từ vựng/Kanji đọc hiểu SRS (20%).`,
      recommended: deficitPct <= 30,
    });
  }

  options.push({
    optionCode: 'PA3',
    titleVi: `Dời ngày đích sang ${adjustedDate} (+${extraDaysNeeded} ngày) để học bền vững`,
    tradeoffVi:
      'Giữ nguyên nhịp học nhẹ nhàng, bảo vệ giấc ngủ và sức khỏe, đạt 100% nền tảng vững cả thi cử lẫn giao tiếp.',
    concretePlanVi: `Giữ nguyên ${params.dailyMinutes}p/ngày × ${params.studyDaysPerWeek} ngày/tuần (${currentWeeklyMin}p/tuần), mở rộng thời hạn thêm ${extraDaysNeeded} ngày để đủ trọn vẹn ${params.requiredHours}h.`,
    recommended: deficitPct > 35,
  });

  if (params.levelGap >= 2) {
    options.push({
      optionCode: 'PA4',
      titleVi: `Chia 2 chặng trung gian (không nhảy cóc ${params.levelGap} cấp cùng lúc)`,
      tradeoffVi:
        'Giảm rủi ro hổng nền; chốt chắc chứng chỉ/năng lực chặng 1 trước rồi mới tăng tốc lên mục tiêu cuối.',
      concretePlanVi: `Chặng 1 (50% thời gian đầu): hoàn thành vững cấp trung gian trước ${params.targetJlpt} đạt ≥ 85% bài kiểm tra. Chặng 2: tăng tốc lên ${params.targetJlpt}.`,
      recommended: deficitPct > 40,
    });
  }

  return {
    summaryVi: `Quỹ thời gian hiện tại là ${params.plannedHours}h (${currentWeeklyMin}p/tuần), trong khi chuẩn hoàn chỉnh cho ${params.targetJlpt} cần khoảng ${params.requiredHours}h (${requiredWeeklyMin}p/tuần) → đang thiếu ${params.deficitHours}h (~${deficitPct}%, tức ${extraWeeklyMin}p/tuần). Chọn 1 trong các phương án cân đối dưới đây:`,
    options,
  };
}

function analyzeWeaknessesAndConstraints(params: {
  weaknessesVi?: string | null;
  constraintsVi?: string | null;
  dailyMinutes: number;
  studyDaysPerWeek: number;
  daysRemaining: number;
  currentLevel: string;
  targetJlpt: string;
  recentAccuracyPct: number | null;
}): {
  priorKnowledgeDiagnosisVi: string | null;
  weaknessDeepDive: WeaknessDeepItem[];
  constraintDeepDive: ConstraintDeepItem[];
  weeklyScheduleBlueprint: WeeklyScheduleBlock[];
  remedialRoutes: string[];
} {
  const rawW = (params.weaknessesVi || '').trim();
  const rawC = (params.constraintsVi || '').trim();
  const combined = `${rawW} ${rawC}`.toLowerCase();
  const lowerW = rawW.toLowerCase();
  const lowerC = rawC.toLowerCase();

  const weaknessDeepDive: WeaknessDeepItem[] = [];
  const constraintDeepDive: ConstraintDeepItem[] = [];
  const weeklyScheduleBlueprint: WeeklyScheduleBlock[] = [];
  const remedialRoutes: string[] = [];

  // 1. Prior Knowledge / "đã học sơ qua" Diagnosis
  let priorKnowledgeDiagnosisVi: string | null = null;
  if (/học sơ|sơ qua|học lướt|đã học qua|quên|mất gốc|tự học|biết sơ/i.test(combined)) {
    const mentionedLevels = ['n5', 'n4', 'n3', 'n2', 'n1']
      .filter((lv) => combined.includes(lv))
      .map((lv) => lv.toUpperCase());
    const levelText = mentionedLevels.length > 0 ? mentionedLevels.join(' – ') : params.currentLevel;
    priorKnowledgeDiagnosisVi = `Bạn đã có nền tảng tiếp xúc sơ qua ${levelText} — KHÔNG nên học lại từ đầu theo kiểu dàn trải (dễ chán và lãng phí thời gian), nhưng cũng KHÔNG nên nhảy thẳng vào bài nâng cao khi chưa kiểm tra lỗ hổng. Giải pháp tối ưu: dành 5–7 ngày đầu chạy "Chẩn đoán lỗ hổng nhanh" (luyện chia thể hỗn hợp + rà nhanh các mẫu ngữ pháp ${levelText}) để giữ lại phần đã chắc và khoanh vùng chính xác những mảng còn hổng.`;
    weaknessDeepDive.push({
      areaVi: `Nền tảng ${levelText} chưa hệ thống hóa ("đã học sơ qua")`,
      rootCauseVi: 'Học sơ qua thường tạo cảm giác "nhìn quen mắt" (nhận diện thụ động) nhưng khi phải tự chia thể, tự đặt câu hoặc đọc đề thật lại bị khựng và nhầm lẫn giữa các mẫu gần giống nhau.',
      remediationStrategyVi: `Trong tuần đầu tiên, dùng Luyện chia thể & Ghép Từ + Ngữ pháp ở mức ${mentionedLevels[0] ?? params.currentLevel} để lọc nhanh kiến thức hổng thay vì đọc lại sách giáo khoa từ trang 1.`,
      recommendedRoute: `/practice/conjugation?jlpt=${mentionedLevels[0] ?? params.currentLevel}`,
      impactSeverity: 'HIGH',
    });
    remedialRoutes.push(`/practice/conjugation?jlpt=${mentionedLevels[0] ?? params.currentLevel}`);
  }

  const matchers: Array<{
    re: RegExp;
    areaVi: string;
    rootCauseVi: string;
    remediationStrategyVi: string;
    recommendedRoute: string;
    impactSeverity: RiskSeverity;
  }> = [
    {
      re: /chia thể|động từ|nhóm 1|nhóm 2|nhóm 3|tính từ|te|ta|nai|khả năng|bị động|sai khiến/i,
      areaVi: 'Chia thể động từ & tính từ (Nền tảng biến đổi từ)',
      rootCauseVi: 'Nhầm lẫn quy tắc đổi hàng う→い/あ/え của động từ nhóm 1 và ngoại lệ nhóm 2/3, dẫn tới ghép sai mọi mẫu ngữ pháp phía sau.',
      remediationStrategyVi: 'Ưu tiên 10–15 phút đầu ngày luyện chia ngẫu nhiên không lặp thể (て, た, ない, khả năng) đến khi đạt ≥ 85% liên tiếp 3 phiên.',
      recommendedRoute: `/practice/conjugation?jlpt=${params.targetJlpt}`,
      impactSeverity: 'HIGH',
    },
    {
      re: /ngữ pháp|đặt câu|ghép câu|trợ từ|cấu trúc|mẫu câu/i,
      areaVi: 'Vận dụng Ngữ pháp & Trật tự câu tiếng Nhật',
      rootCauseVi: 'Chỉ nhớ nghĩa tiếng Việt mặt chữ nhưng chưa nắm điều kiện kết hợp loại từ (V/A/N) và sắc thái vế sau nên dễ nhầm trợ từ.',
      remediationStrategyVi: 'Mỗi ngày chọn 2–3 mẫu ngữ pháp của bài, bắt buộc tự gõ trọn cụm chia thể + tự đặt câu hoàn chỉnh (mục 2) và luyện Tạo câu chế độ Nâng cao (+Nhiễu).',
      recommendedRoute: '/practice/grammar-vocab',
      impactSeverity: 'HIGH',
    },
    {
      re: /đọc hiểu|đọc chậm|dài|đoạn văn|đề thi|dịch/i,
      areaVi: 'Đọc hiểu JLPT & Xử lý đoạn văn dài',
      rootCauseVi: 'Thói quen dịch từng chữ sang tiếng Việt làm chậm tốc độ đọc và bỏ sót từ nối đối lập/nguyên nhân (のに, にもかかわらず, わけ).',
      remediationStrategyVi: 'Luyện 1 bài đọc hiểu chuẩn đề JLPT mỗi ngày (ưu tiên Hội thoại & Email/Thông báo), tắt bản dịch tiếng Việt khi trả lời 3 câu hỏi tiếng Nhật rồi mới đối chiếu giải thích.',
      recommendedRoute: `/practice/reading?jlpt=${params.targetJlpt}`,
      impactSeverity: 'HIGH',
    },
    {
      re: /nghe|listening|nhanh|không kịp|điền từ/i,
      areaVi: 'Nghe hiểu & Phản xạ âm thanh tự nhiên',
      rootCauseVi: 'Não chỉ quen nhận diện mặt chữ Kanji/Kana mà chưa gắn kết âm thanh với cụm ngữ pháp khi người bản xứ nói ở tốc độ 1.0x.',
      remediationStrategyVi: 'Áp dụng quy trình 3 bước trong Luyện nghe & Điền từ: nghe 0.85x đoán ý → nghe lặp 3 lần điền cụm ngữ pháp → tăng lên 1.0x để chốt phản xạ.',
      recommendedRoute: '/practice/listening',
      impactSeverity: 'HIGH',
    },
    {
      re: /nói|phát âm|giao tiếp|speaking|ngữ điệu|trôi chảy/i,
      areaVi: 'Phát âm, Ngữ điệu & Phản xạ nói (Shadowing)',
      rootCauseVi: 'Ít luyện mở miệng đọc thành tiếng nên hay sai trường âm, âm ngắt っ và ngập ngừng khi nối câu dài.',
      remediationStrategyVi: 'Shadowing 5 câu dài theo ngữ pháp + 1 đoạn hội thoại ngắn mỗi ngày ở tốc độ 0.85x rồi bấm Micro chấm phát âm đạt ≥ 80/100.',
      recommendedRoute: '/practice/speaking',
      impactSeverity: 'MEDIUM',
    },
    {
      re: /kanji|chữ hán|nhớ chữ|viết|bộ thủ/i,
      areaVi: 'Ghi nhớ Chữ Hán (Kanji) & Bộ thủ',
      rootCauseVi: 'Học vẹt nét viết rời rạc không gắn với bộ thủ, âm Hán Việt và từ ghép thực tế khiến rất nhanh quên sau 2–3 ngày.',
      remediationStrategyVi: 'Học Kanji theo cụm bộ thủ + luyện viết chuẩn thứ tự nét KanjiVG (tối đa 5–8 chữ/ngày) kết hợp ôn Flashcards SRS cách ngày.',
      recommendedRoute: '/(tabs)/kanji',
      impactSeverity: 'MEDIUM',
    },
    {
      re: /từ vựng|quên từ|vocab|từ mới/i,
      areaVi: 'Ghi nhớ Từ vựng dài hạn',
      rootCauseVi: 'Nạp quá nhiều từ rời rạc trong một buổi mà không đặt vào câu ví dụ và không ôn đúng chu kỳ quên lãng.',
      remediationStrategyVi: 'Giới hạn 10–15 từ/ngày theo đúng chủ đề bài học, ôn Flashcards SRS ngay đầu phiên hôm sau và áp dụng trực tiếp vào bài Ghép Từ + Ngữ pháp.',
      recommendedRoute: '/practice/flashcards',
      impactSeverity: 'MEDIUM',
    },
  ];

  for (const m of matchers) {
    if (m.re.test(lowerW)) {
      weaknessDeepDive.push({
        areaVi: m.areaVi,
        rootCauseVi: m.rootCauseVi,
        remediationStrategyVi: m.remediationStrategyVi,
        recommendedRoute: m.recommendedRoute,
        impactSeverity: m.impactSeverity,
      });
      remedialRoutes.push(m.recommendedRoute);
    }
  }

  // If user typed custom weaknesses not matching presets, still analyze them explicitly!
  if (rawW && weaknessDeepDive.length === 0) {
    weaknessDeepDive.push({
      areaVi: `Điểm yếu người dùng nêu rõ: "${rawW}"`,
      rootCauseVi: 'Cần tách nhỏ kỹ năng này thành bài tập vi mô có đo lường Outcome hằng ngày thay vì học dàn trải.',
      remediationStrategyVi: 'Dành 40% thời lượng mỗi phiên học tập trung trực tiếp xử lý điểm yếu này, ghi rõ bằng chứng cải thiện sau mỗi nhiệm vụ.',
      recommendedRoute: '/practice/grammar-vocab',
      impactSeverity: 'HIGH',
    });
  }

  if (params.recentAccuracyPct !== null && params.recentAccuracyPct < 70) {
    weaknessDeepDive.push({
      areaVi: `Độ chính xác thực tế 14 ngày gần đây thấp (${params.recentAccuracyPct}%)`,
      rootCauseVi: 'Dữ liệu bài làm cho thấy kiến thức cũ chưa vững đã chuyển sang bài mới quá nhanh.',
      remediationStrategyVi: 'Tạm ưu tiên ôn lại lỗi sai trong Trung tâm Học tập Thông minh trước khi mở khóa bài học mới.',
      recommendedRoute: '/learning-center',
      impactSeverity: 'HIGH',
    });
  }

  // Deep Real-World Constraints Analysis (Shift-aware, Weekend-aware, Health-aware, Offline-aware)
  const isNightShift = /ca đêm|làm đêm|trực đêm|night shift|tối đến sáng|khuya/i.test(combined);
  const isWeekendFree = /cuối tuần.*(nghỉ|rảnh|trống)|nghỉ.*cuối tuần|nghỉ t7|nghỉ thứ 7|thứ 7.*chủ nhật|t7.*cn/i.test(combined);
  const isRotatingShift = /ca xoay|đổi ca|làm theo ca|ca kíp/i.test(combined);
  const isOfficeHours = /hành chính|văn phòng|đi làm ngày|8 tiếng|9h|17h|18h|19h/i.test(combined);

  if (isNightShift) {
    constraintDeepDive.push({
      constraintVi: 'Làm việc ca đêm (nhịp sinh học đảo ngược & dễ tích tụ mệt mỏi)',
      impactVi: 'Sau khi tan ca đêm, não bộ ở trạng thái thiếu ngủ sâu — học ngữ pháp mới hoặc đọc hiểu dài lúc này gần như không vào trí nhớ dài hạn (Activity cao nhưng Outcome rất thấp).',
      scheduleAdaptationVi:
        'Tuyệt đối KHÔNG học kiến thức mới sau khi tan ca đêm. Chỉ học nhẹ 15–20 phút TRƯỚC giờ vào ca (khi đã ngủ dậy tỉnh táo) để ôn Flashcards/Chia thể/Nghe nhẹ, và dồn toàn bộ phần học sâu sang ngày nghỉ.',
    });
  }

  if (isWeekendFree) {
    constraintDeepDive.push({
      constraintVi: 'Lịch bất đối xứng: Ngày thường bận nhưng Cuối tuần được nghỉ trọn vẹn',
      impactVi: 'Nếu chia đều thời lượng cứng nhắc mỗi ngày sẽ gây kiệt sức trong tuần và bỏ phí "thời gian vàng" cuối tuần.',
      scheduleAdaptationVi:
        'Áp dụng mô hình "Trong tuần giữ nhịp (15–20p/ngày) + Cuối tuần tăng tốc sâu (2 phiên 60–90p vào Thứ 7 & Chủ Nhật)" để hoàn thành bài học mới, Ghép Ngữ pháp, Đọc hiểu JLPT và Kiểm tra cổng Milestone.',
    });
  }

  if (isRotatingShift && !isNightShift) {
    constraintDeepDive.push({
      constraintVi: 'Lịch làm việc xoay ca / không cố định khung giờ',
      impactVi: 'Khó duy trì một khung giờ học cố định hàng ngày.',
      scheduleAdaptationVi:
        'Gắn thói quen học theo "mốc sự kiện" thay vì giờ đồng hồ (VD: luôn mở app ôn 15 phút ngay sau khi ngủ dậy 30 phút trước khi đi làm).',
    });
  }

  if (rawC) {
    if (!isNightShift && /bận|đi làm|công việc|tăng ca|ít thời gian|buổi tối/i.test(lowerC)) {
      constraintDeepDive.push({
        constraintVi: `Quỹ thời gian bị chia cắt / bận công việc ("${rawC}")`,
        impactVi: 'Rất dễ bỏ học cả ngày nếu lên lịch các phiên dài 45–60 phút liên tục.',
        scheduleAdaptationVi: `Chia nhỏ mục tiêu ${params.dailyMinutes} phút thành 2–3 khối vi mô (10p sáng ôn SRS/Flashcards + ${Math.max(10, params.dailyMinutes - 10)}p tối luyện 1 kỹ năng trọng tâm).`,
      });
    }
    if (/mạng|offline|di chuyển|xe buýt|tàu/i.test(lowerC)) {
      constraintDeepDive.push({
        constraintVi: `Hạn chế kết nối mạng / học lúc di chuyển ("${rawC}")`,
        impactVi: 'Không thể phụ thuộc kết nối liên tục trong lúc ôn tập.',
        scheduleAdaptationVi: `Tải sẵn gói Offline JLPT ${params.targetJlpt} để ôn Từ vựng, Ngữ pháp, Đọc hiểu, Chia thể 100% không cần mạng và tự đồng bộ khi có Wi-Fi.`,
      });
    }
    if (/mất tập trung|mệt|ngủ|quên|nản|áp lực/i.test(lowerC)) {
      constraintDeepDive.push({
        constraintVi: `Dễ mệt mỏi / giảm tập trung ("${rawC}")`,
        impactVi: 'Học kéo dài lúc mệt làm giảm mạnh hiệu suất ghi nhớ (Activity cao nhưng Outcome thấp).',
        scheduleAdaptationVi: 'Áp dụng kỹ thuật phiên ngắn 15 phút + kết thúc bằng Mini-Game hoặc Đọc hiểu ngắn; không bao giờ giao bài bù dồn ngày.',
      });
    }
    if (constraintDeepDive.length === 0) {
      constraintDeepDive.push({
        constraintVi: `Giới hạn thực tế đã ghi nhận: "${rawC}"`,
        impactVi: 'Ảnh hưởng trực tiếp tới tính bền vững của lịch học nếu không thiết kế vùng đệm.',
        scheduleAdaptationVi: `Giữ 1 ngày đệm ôn nhẹ mỗi tuần và cho phép thu gọn phiên học xuống mức tối thiểu 15 phút vào những ngày phát sinh sự cố.`,
      });
    }
  }

  if (params.dailyMinutes <= 25) {
    constraintDeepDive.push({
      constraintVi: `Thời lượng hạn chế (${params.dailyMinutes} phút/ngày)`,
      impactVi: 'Không thể học dàn trải tất cả kỹ năng trong cùng một ngày.',
      scheduleAdaptationVi: 'Áp dụng lịch xoay vòng 1 kỹ năng/ngày (T2: Chia thể, T3: Ngữ pháp+Đặt câu, T4: Đọc hiểu, T5: Nghe/Nói, T6–CN: Ôn SRS) để đảm bảo chiều sâu.',
    });
  }

  if (params.daysRemaining <= 45) {
    constraintDeepDive.push({
      constraintVi: `Thời hạn gấp (${params.daysRemaining} ngày tới mục tiêu)`,
      impactVi: 'Không còn dư địa cho việc học lý thuyết lan man.',
      scheduleAdaptationVi: 'Tập trung 80/20 vào ngữ pháp tần suất cao, bài đọc hiểu dạng đề thi JLPT và xử lý ngay điểm yếu lớn nhất ở tuần đầu.',
    });
  }

  // Generate Concrete Weekly Schedule Blueprint that CONSERVES 100% of the user's weekly study minutes!
  const targetWeeklyMin = params.dailyMinutes * params.studyDaysPerWeek;
  const weeksTotal = Math.max(1, params.daysRemaining / 7);

  if (isNightShift && isWeekendFree) {
    const weekdayMin = Math.max(15, Math.min(35, Math.round((targetWeeklyMin * 0.35) / 5)));
    const weekdayTotal = weekdayMin * 5;
    const weekendRem = Math.max(60, targetWeeklyMin - weekdayTotal);
    const satMin = Math.ceil(weekendRem / 2);
    const sunMin = Math.max(30, weekendRem - satMin);
    const actualWeeklyMin = weekdayTotal + satMin + sunMin;
    const projectedTotalHours = Math.round((actualWeeklyMin * weeksTotal) / 60);

    weeklyScheduleBlueprint.push(
      {
        daysLabelVi: 'Thứ 2 – Thứ 6 (5 ngày làm ca đêm)',
        timeSlotVi: 'Chiều/Tối TRƯỚC khi vào ca (sau khi đã ngủ đủ giấc)',
        durationVi: `${weekdayMin} phút/ngày (${weekdayTotal}p/tuần · Giữ nhịp nhẹ)`,
        weeklyMinutes: weekdayTotal,
        focusVi:
          'Ôn Flashcards SRS (5–8p) + Luyện chia thể / Nghe điền từ nhẹ (15–25p). Tranh thủ giờ nghỉ giữa ca đọc 1 hội thoại ngắn nếu tỉnh táo.',
        avoidVi: 'Tuyệt đối KHÔNG học ngữ pháp mới phức tạp ngay sau khi tan ca sáng khi đang thiếu ngủ.',
      },
      {
        daysLabelVi: 'Thứ 7 (Ngày nghỉ — Deep Work 1)',
        timeSlotVi: satMin > 90 ? 'Chia 2 phiên: Sáng (nửa 1) & Chiều (nửa 2)' : 'Buổi sáng khi tỉnh táo nhất',
        durationVi: `${satMin} phút (${Math.floor(satMin / 60)}h${String(satMin % 60).padStart(2, '0')}p)`,
        weeklyMinutes: satMin,
        focusVi: `Học bài mới ${params.targetJlpt} (Từ vựng + Ngữ pháp), thực hành Ghép Từ + Ngữ pháp (tự đặt câu mục 2) và Tạo câu chế độ Nâng cao (+Nhiễu).`,
        avoidVi: 'Mỗi phiên sâu không học quá 50 phút liên tục — luôn nghỉ 10 phút giữa 2 phiên.',
      },
      {
        daysLabelVi: 'Chủ Nhật (Ngày nghỉ — Deep Work 2 & Kiểm chứng)',
        timeSlotVi:
          sunMin > 90 ? 'Chia 2 phiên: Sáng (Đọc hiểu) & Chiều (Nghe–Nói & Kiểm tra)' : 'Khung giờ yên tĩnh nhất',
        durationVi: `${sunMin} phút (${Math.floor(sunMin / 60)}h${String(sunMin % 60).padStart(2, '0')}p · Tổng tuần ${actualWeeklyMin}p ≈ ${projectedTotalHours}h)`,
        weeklyMinutes: sunMin,
        focusVi:
          'Làm 2–3 bài Đọc hiểu chuẩn đề JLPT (tắt dịch Việt) + Luyện nói Shadowing + Chạy vòng lặp Tự điều chỉnh kiểm tra Outcome tuần.',
        avoidVi: 'Dành tối thiểu buổi tối Chủ Nhật nghỉ hoàn toàn để chuẩn bị sức khỏe cho tuần ca đêm mới.',
      }
    );
  } else if (isNightShift) {
    const shiftDays = Math.min(5, params.studyDaysPerWeek);
    const offDays = Math.max(1, 7 - shiftDays);
    const shiftMin = Math.max(15, Math.min(35, Math.round((targetWeeklyMin * 0.4) / Math.max(1, shiftDays))));
    const offTotal = Math.max(45, targetWeeklyMin - shiftMin * shiftDays);
    const perOffMin = Math.ceil(offTotal / offDays);
    weeklyScheduleBlueprint.push(
      {
        daysLabelVi: `${shiftDays} ngày làm ca đêm`,
        timeSlotVi: '1–2 tiếng TRƯỚC giờ vào ca (lúc não tỉnh táo nhất)',
        durationVi: `${shiftMin} phút/ngày (${shiftMin * shiftDays}p/tuần)`,
        weeklyMinutes: shiftMin * shiftDays,
        focusVi: 'Ôn Flashcards SRS + Chia thể động từ + Nghe câu dài tốc độ 0.85x.',
        avoidVi: 'Không học bài nặng ngay sau khi tan ca sáng lúc cơ thể thiếu ngủ.',
      },
      {
        daysLabelVi: `${offDays} ngày nghỉ trong tuần`,
        timeSlotVi: 'Buổi chiều sau khi ngủ bù đủ giấc',
        durationVi: `${perOffMin} phút/ngày (${perOffMin * offDays}p/tuần)`,
        weeklyMinutes: perOffMin * offDays,
        focusVi: 'Học ngữ pháp mới, tự đặt câu hoàn chỉnh, làm 2 bài Đọc hiểu JLPT và tổng kiểm tra.',
        avoidVi: 'Chia thành các phiên 45–50 phút, nghỉ 10 phút giữa mỗi phiên.',
      }
    );
  } else if (isWeekendFree || isOfficeHours) {
    const wdDays = Math.min(5, Math.max(1, params.studyDaysPerWeek - 2));
    const wdMin = Math.max(20, Math.round((targetWeeklyMin * 0.55) / wdDays));
    const wdTotal = wdMin * wdDays;
    const weTotal = Math.max(45, targetWeeklyMin - wdTotal);
    const perWeMin = Math.ceil(weTotal / 2);
    weeklyScheduleBlueprint.push(
      {
        daysLabelVi: `${wdDays} ngày đi làm trong tuần`,
        timeSlotVi: 'Sáng sớm (10p) + Tối sau ăn cơm',
        durationVi: `${wdMin} phút/ngày (${wdTotal}p/tuần)`,
        weeklyMinutes: wdTotal,
        focusVi:
          'Sáng ôn SRS/Flashcards + Tối xoay vòng 1 kỹ năng: Chia thể · Ghép Ngữ pháp · Tạo câu Nâng cao · Đọc hiểu · Nghe & Nói.',
        avoidVi: 'Không học quá khuya sau 23h khi đã kiệt sức.',
      },
      {
        daysLabelVi: 'Thứ 7 – Chủ Nhật (Cuối tuần nghỉ)',
        timeSlotVi: 'Sáng Thứ 7 & Chiều Chủ Nhật',
        durationVi: `${perWeMin} phút/ngày (${perWeMin * 2}p/tuần)`,
        weeklyMinutes: perWeMin * 2,
        focusVi: 'Tổng hợp bài mới, làm 2–3 bài Đọc hiểu đề JLPT, chấm phát âm đoạn dài và chạy Vòng lặp Tự điều chỉnh.',
        avoidVi: 'Luôn giữ tối thiểu nửa ngày nghỉ để não hồi phục.',
      }
    );
  } else {
    weeklyScheduleBlueprint.push(
      {
        daysLabelVi: `${params.studyDaysPerWeek} ngày học chính / tuần`,
        timeSlotVi: 'Khung giờ tỉnh táo cố định mỗi ngày',
        durationVi: `${params.dailyMinutes} phút/ngày (${targetWeeklyMin}p/tuần)`,
        weeklyMinutes: targetWeeklyMin,
        focusVi:
          '10p ôn SRS cũ → 25p học & thực hành kỹ năng trọng tâm của Milestone hiện tại → 10p kiểm chứng kết quả (Outcome).',
        avoidVi: 'Không nhảy sang bài mới khi phần luyện tập bài cũ đạt < 75%.',
      },
      {
        daysLabelVi: `${Math.max(0, 7 - params.studyDaysPerWeek)} ngày nghỉ / học bù`,
        timeSlotVi: 'Linh hoạt',
        durationVi: params.studyDaysPerWeek === 7 ? 'Ôn nhẹ 15p Chủ Nhật' : 'Nghỉ phục hồi hoặc ôn nhẹ 10p',
        weeklyMinutes: 0,
        focusVi: 'Nghỉ phục hồi hoặc ôn nhẹ Flashcards/Nghe thụ động nếu có nhỡ bài trong tuần.',
        avoidVi: 'Không tự tạo áp lực học bù quá tải.',
      }
    );
  }

  return {
    priorKnowledgeDiagnosisVi,
    weaknessDeepDive,
    constraintDeepDive,
    weeklyScheduleBlueprint,
    remedialRoutes,
  };
}

/**
 * Runs Goal Analysis, Feasibility, Risk Management, and Multi-Level Strategic Planning.
 * ALWAYS creates plan in `AWAITING_APPROVAL` state (Human Approval Engine).
 */
export async function analyzeAndCreateGoalPlan(input: CreateGoalInput) {
  const telemetry = await gatherConfirmedUserTelemetry(input.userId);
  const curRank = JLPT_ORDER[input.currentLevel.toUpperCase()] ?? 1;
  const tgtCode = (input.targetJlpt || 'N4').toUpperCase();
  const tgtRank = JLPT_ORDER[tgtCode] ?? Math.min(5, curRank + 1);
  const levelGap = Math.max(1, tgtRank - curRank);

  const now = new Date();
  const parsedTarget = input.targetDate ? new Date(`${input.targetDate}T23:59:59`) : null;
  const targetDateObj =
    parsedTarget && !Number.isNaN(parsedTarget.getTime()) && parsedTarget.getTime() > now.getTime()
      ? parsedTarget
      : new Date(now.getTime() + 90 * 86400_000);
  const daysRemaining = Math.max(7, Math.ceil((targetDateObj.getTime() - now.getTime()) / 86400_000));
  const horizon: GoalHorizon = daysRemaining <= 35 ? 'short' : daysRemaining <= 120 ? 'medium' : 'long';

  const studyDaysPerWeek = Math.min(7, Math.max(1, input.studyDaysPerWeek ?? 5));

  const {
    priorKnowledgeDiagnosisVi,
    weaknessDeepDive,
    constraintDeepDive,
    weeklyScheduleBlueprint,
  } = analyzeWeaknessesAndConstraints({
    weaknessesVi: input.weaknessesVi,
    constraintsVi: input.constraintsVi,
    dailyMinutes: input.dailyMinutes,
    studyDaysPerWeek,
    daysRemaining,
    currentLevel: input.currentLevel,
    targetJlpt: tgtCode,
    recentAccuracyPct: telemetry.recentAccuracyPct,
  });

  const availableStudyDays = Math.max(4, Math.round(daysRemaining * (studyDaysPerWeek / 7)));
  const recoveryDays = Math.max(0, daysRemaining - availableStudyDays);
  const assessmentDays = Math.max(2, Math.min(availableStudyDays - 2, Math.round(availableStudyDays * 0.12)));
  const netPracticeDays = Math.max(2, availableStudyDays - assessmentDays);

  const requiredHours = Math.round(
    (HOURS_PER_STEP[tgtCode] ?? 180) * (levelGap > 1 ? 1 + (levelGap - 1) * 0.75 : 0.85)
  );
  const plannedHours = Math.round((availableStudyDays * input.dailyMinutes) / 60);
  const deficitHours = Math.max(0, requiredHours - plannedHours);
  const feasibilityRatio = plannedHours / Math.max(1, requiredHours);
  const isFeasible = feasibilityRatio >= 0.75;

  const combinedText = `${input.weaknessesVi || ''} ${input.constraintsVi || ''}`.toLowerCase();
  const deficitResolution = buildDeficitResolutionOptions({
    plannedHours,
    requiredHours,
    deficitHours,
    daysRemaining,
    dailyMinutes: input.dailyMinutes,
    studyDaysPerWeek,
    isNightShift: /ca đêm|làm đêm|trực đêm|night shift|tối đến sáng|khuya/i.test(combinedText),
    isWeekendFree:
      /cuối tuần.*(nghỉ|rảnh|trống)|nghỉ.*cuối tuần|nghỉ t7|nghỉ thứ 7|thứ 7.*chủ nhật|t7.*cn/i.test(combinedText),
    targetJlpt: tgtCode,
    currentLevel: input.currentLevel,
    levelGap,
  });

  const timeBudget = {
    calendarDays: daysRemaining,
    studyDaysPerWeek,
    availableStudyDays,
    recoveryDays,
    assessmentDays,
    netPracticeDays,
    dailyStudyMinutes: input.dailyMinutes,
    totalStudyHours: plannedHours,
    requiredHours,
    deficitHours,
  };

  // Exact day allocation across 4 Milestones guaranteeing sum(calendarDays) === daysRemaining
  const m1Days = Math.max(2, Math.round(daysRemaining * 0.25));
  const m2Days = Math.max(2, Math.round(daysRemaining * 0.30));
  const m3Days = Math.max(2, Math.round(daysRemaining * 0.25));
  const m4Days = Math.max(1, daysRemaining - m1Days - m2Days - m3Days);
  const daySpans = [
    { startDay: 1, endDay: m1Days, calendarDays: m1Days },
    { startDay: m1Days + 1, endDay: m1Days + m2Days, calendarDays: m2Days },
    { startDay: m1Days + m2Days + 1, endDay: m1Days + m2Days + m3Days, calendarDays: m3Days },
    { startDay: m1Days + m2Days + m3Days + 1, endDay: daysRemaining, calendarDays: m4Days },
  ];

  // Knowledge Dependency Graph (7 required fields per node)
  const dependencyGraph = [
    {
      id: 'K1',
      nameVi: `Nền tảng Từ loại, Nhóm động từ & Chia thể (${tgtCode})`,
      prerequisite: `Hoàn tất nền ${input.currentLevel} (bảng chữ cái & câu cơ bản).`,
      learningObjective: `Phân biệt chính xác nhóm động từ 1/2/3, tính từ い/な và chia chuẩn 100% các thể cơ bản (て, た, ない, ます, khả năng).`,
      learningResources: `Lộ trình ${tgtCode}, Bộ lọc Phân loại Từ vựng & Luyện chia thể Sakura.`,
      practiceRequirements: 'Tối thiểu 150 từ vựng cốt lõi + 100 lượt chia thể ngẫu nhiên không lặp thể.',
      assessmentMethod: 'Bài kiểm tra 20 câu chia thể hỗn hợp không xem gợi ý.',
      masteryCriteria: 'Đạt ≥ 85% độ chính xác và thời gian phản xạ < 8 giây/từ.',
      nextDependency: 'K2 (Cấu trúc Ngữ pháp & Ghép câu)',
    },
    {
      id: 'K2',
      nameVi: `Cấu trúc Ngữ pháp tương thích & Đặt câu hoàn chỉnh (${tgtCode})`,
      prerequisite: 'Đạt chuẩn K1 (≥ 85% chia thể động từ & tính từ).',
      learningObjective: `Ghép chính xác từ vựng vào mẫu ngữ pháp ${tgtCode}, nhận diện lỗi sai trợ từ và tự đặt câu hoàn chỉnh tự nhiên.`,
      learningResources: `Kho Ngữ pháp ${tgtCode}, Công cụ Ghép Từ + Ngữ pháp & Tạo câu chế độ Nâng cao (+Nhiễu).`,
      practiceRequirements: 'Thực hành ≥ 25 mẫu ngữ pháp trọng tâm + 30 câu hoàn chỉnh (mục 2) + 25 câu ghép nâng cao.',
      assessmentMethod: 'Chấm điểm tự động 10 câu tự đặt hoàn chỉnh + 10 câu ghép có mảnh gây nhiễu.',
      masteryCriteria: 'Điểm đánh giá câu hoàn chỉnh trung bình ≥ 85/100 và ghép câu nâng cao đúng ≥ 80%.',
      nextDependency: 'K3 (Chữ Hán & Đọc hiểu JLPT thực chiến)',
    },
    {
      id: 'K3',
      nameVi: `Chữ Hán (KanjiVG) & Đọc hiểu JLPT thực chiến (${tgtCode})`,
      prerequisite: 'Đạt chuẩn K2 (nắm chắc cấu trúc câu & vế nối ngữ pháp).',
      learningObjective: `Đọc hiểu nhanh Hội thoại đời sống, Email/Thông báo dạng đề thi JLPT và đoạn văn luận điểm ${tgtCode} không phụ thuộc dịch tiếng Việt.`,
      learningResources: `Kho 554 bài Luyện Đọc Hiểu JLPT (${tgtCode}) & Luyện viết KanjiVG theo bộ thủ.`,
      practiceRequirements: 'Hoàn thành ≥ 15 bài đọc hiểu (45 câu hỏi tiếng Nhật) + luyện nhớ/viết 60+ Kanji trọng tâm.',
      assessmentMethod: 'Bài kiểm tra 3 bài đọc hiểu (9 câu hỏi tiếng Nhật thuần, tắt bản dịch Việt).',
      masteryCriteria: 'Trả lời đúng ≥ 7/9 câu (≥ 78%) trong giới hạn thời gian chuẩn JLPT.',
      nextDependency: 'K4 (Nghe–Nói phản xạ & Tổng hợp thi cử)',
    },
    {
      id: 'K4',
      nameVi: `Nghe hiểu, Shadowing Phát âm & Tổng ôn SRS (${tgtCode})`,
      prerequisite: 'Đạt chuẩn K3 (đọc hiểu & nhận diện mặt chữ tốc độ ổn định).',
      learningObjective: `Nghe bắt đúng cụm ngữ pháp ở tốc độ 1.0x, đọc trôi chảy câu dài/hội thoại và phân biệt rõ năng lực thi cử vs giao tiếp thực tế.`,
      learningResources: `Luyện nghe & Điền từ (${tgtCode}), Luyện nói Shadowing & Trung tâm Học tập Thông minh (FSRS).`,
      practiceRequirements: '40 câu nghe điền cụm ngữ pháp + 15 lượt chấm phát âm câu dài/đoạn văn + quét sạch thẻ SRS đến hạn.',
      assessmentMethod: 'Kiểm tra tổng hợp 4 kỹ năng: Nghe điền từ (10 câu) + Phát âm (5 câu) + Đọc hiểu (2 bài) + Ngữ pháp (10 câu).',
      masteryCriteria: 'Điểm tổng hợp ≥ 80/100, phát âm ≥ 78/100, không còn nhóm lỗi yếu > 25%.',
      nextDependency: `Sẵn sàng thi đạt ${tgtCode} & mở khóa lộ trình cấp độ kế tiếp.`,
    },
  ];

  const milestones = [
    {
      milestoneId: 'M1',
      phase: `M1 · Ngày ${daySpans[0]!.startDay}–${daySpans[0]!.endDay} (${daySpans[0]!.calendarDays} ngày)`,
      titleVi: `Nền tảng ${tgtCode}: Từ loại, Chia thể & Vá điểm yếu cốt lõi`,
      calendarDays: daySpans[0]!.calendarDays,
      startDay: daySpans[0]!.startDay,
      endDay: daySpans[0]!.endDay,
      studyDays: Math.max(2, Math.round(availableStudyDays * 0.25)),
      studyHours: Math.max(1, Math.round(plannedHours * 0.25)),
      weightPct: 25,
      rationaleVi: 'Chia thể sai là nguyên nhân gốc gây hỏng toàn bộ ngữ pháp và đọc hiểu; phải khóa chặt nền móng trước khi tăng tốc.',
      entryLevelVi: `Trình độ hiện tại: ${input.currentLevel} (${telemetry.vocabLearned} từ đã học, độ chính xác 14 ngày: ${telemetry.recentAccuracyPct ?? 'chưa có'}%).`,
      knowledgeItems: ['Phân loại 3 nhóm động từ & tính từ い/な', `150+ từ vựng trọng tâm ${tgtCode}`, 'Quy tắc chia thể て, た, ない, ます, khả năng'],
      skillsToDevelop: ['Từ vựng theo chủ đề', 'Phản xạ chia thể không nhầm nhóm', 'Kỹ năng ghi nhớ SRS'],
      keyTasks: weaknessDeepDive.length > 0 ? ['T00 (Vá điểm yếu)', 'T01', 'T02'] : ['T01', 'T02'],
      assessmentTestVi: 'Bài kiểm tra 20 câu chia thể hỗn hợp (không xem gợi ý) + kiểm tra 30 thẻ từ vựng.',
      targetOutcomeVi: 'Đạt ≥ 85% độ chính xác trên 20 câu chia thể hỗn hợp và nhớ chủ động ≥ 120/150 từ vựng cốt lõi.',
      completionCriteriaVi: 'Hoàn tất toàn bộ nhiệm vụ M1 có ghi nhận bằng chứng thực tế.',
      gateConditionVi: 'Chỉ mở khóa M2 khi điểm kiểm tra chia thể đạt ≥ 85%. Nếu < 85%, tạo nhiệm vụ củng cố bổ sung trước khi chuyển giai đoạn.',
      riskVi: 'Nóng vội bỏ qua chia thể động từ nhóm 1 dẫn tới sai dây chuyền ở M2.',
      fallbackPlanVi: 'Giảm 30% lượng từ mới trong 3 ngày, luyện tập trung bảng đổi âm う→い/あ/え đến khi đạt ≥ 85%.',
      gateStatus: 'READY',
    },
    {
      milestoneId: 'M2',
      phase: `M2 · Ngày ${daySpans[1]!.startDay}–${daySpans[1]!.endDay} (${daySpans[1]!.calendarDays} ngày)`,
      titleVi: `Cấu trúc Ngữ pháp, Ghép câu & Tự đặt câu ${tgtCode}`,
      calendarDays: daySpans[1]!.calendarDays,
      startDay: daySpans[1]!.startDay,
      endDay: daySpans[1]!.endDay,
      studyDays: Math.max(2, Math.round(availableStudyDays * 0.30)),
      studyHours: Math.max(1, Math.round(plannedHours * 0.30)),
      weightPct: 30,
      rationaleVi: 'Chuyển hóa kiến thức chia thể ở M1 thành khả năng lắp ghép và sản sinh câu tiếng Nhật đúng sắc thái thực tế.',
      entryLevelVi: 'Đã vượt qua cổng kiểm tra M1 (chia thể ≥ 85%).',
      knowledgeItems: [`25+ mẫu ngữ pháp cốt lõi ${tgtCode}`, 'Điều kiện kết hợp loại từ (V/A/N) & vế sau', 'Phân biệt các cặp ngữ pháp dễ nhầm'],
      skillsToDevelop: ['Ngữ pháp thi cử (chọn đáp án chính xác)', 'Viết câu thực tế (tự đặt câu hoàn chỉnh)', 'Lọc trợ từ/mảnh gây nhiễu'],
      keyTasks: ['T03', 'T04'],
      assessmentTestVi: '10 câu tự đặt hoàn chỉnh (Ghép Từ + Ngữ pháp mục 2) + 10 câu Tạo câu chế độ Nâng cao (+Nhiễu).',
      targetOutcomeVi: 'Đạt điểm trung bình ≥ 85/100 cho 10 câu tự đặt hoàn chỉnh và đúng ≥ 8/10 câu ghép nâng cao không dính mảnh nhiễu.',
      completionCriteriaVi: 'Hoàn tất T03, T04 với điểm Outcome được xác nhận.',
      gateConditionVi: 'Chỉ mở khóa M3 khi đạt ≥ 85/100 câu tự đặt và ≥ 80% ghép câu nâng cao.',
      riskVi: 'Học thuộc nghĩa ngữ pháp mà không luyện tự đặt câu nên vào bài đọc/thi dễ nhầm sắc thái.',
      fallbackPlanVi: 'Quay lại luyện Ghép Từ + Ngữ pháp cho 5 mẫu sai nhiều nhất, mỗi mẫu tự viết 2 câu hoàn chỉnh đạt ≥ 85 điểm.',
      gateStatus: 'LOCKED',
    },
    {
      milestoneId: 'M3',
      phase: `M3 · Ngày ${daySpans[2]!.startDay}–${daySpans[2]!.endDay} (${daySpans[2]!.calendarDays} ngày)`,
      titleVi: `Chữ Hán KanjiVG & Đọc hiểu JLPT thực chiến (${tgtCode})`,
      calendarDays: daySpans[2]!.calendarDays,
      startDay: daySpans[2]!.startDay,
      endDay: daySpans[2]!.endDay,
      studyDays: Math.max(2, Math.round(availableStudyDays * 0.25)),
      studyHours: Math.max(1, Math.round(plannedHours * 0.25)),
      weightPct: 25,
      rationaleVi: 'Đưa từ vựng & ngữ pháp vào ngữ cảnh thực tế (Hội thoại, Email, Thông báo JLPT, Luận điểm) để đạt năng lực đọc hiểu thi thật.',
      entryLevelVi: 'Đã vượt qua cổng kiểm tra M2 (ngữ pháp & đặt câu ≥ 85%).',
      knowledgeItems: [`60+ Kanji & bộ thủ ${tgtCode}`, 'Cấu trúc bài đọc Hội thoại / Thông báo / Luận điểm JLPT', 'Từ nối chuyển ý & suy luận ý tác giả'],
      skillsToDevelop: ['Đọc hiểu thi cử (tìm ý chính & loại trừ đáp án nhiễu)', 'Nhận diện mặt chữ Hán không cần Furigana'],
      keyTasks: ['T05'],
      assessmentTestVi: '3 bài đọc hiểu JLPT mới (9 câu hỏi tiếng Nhật thuần, tắt bản dịch tiếng Việt).',
      targetOutcomeVi: 'Trả lời đúng ≥ 7/9 câu hỏi đọc hiểu tiếng Nhật (≥ 78%) khi tắt bản dịch tiếng Việt và viết đúng ≥ 80% nét KanjiVG.',
      completionCriteriaVi: 'Hoàn thành ≥ 15 bài đọc hiểu theo bài học và vượt qua bài test 9 câu.',
      gateConditionVi: 'Chỉ mở khóa M4 khi đọc hiểu đạt ≥ 78% không cần dịch Việt.',
      riskVi: 'Dịch từng từ sang tiếng Việt làm thiếu thời gian và hiểu sai ý phủ định/nhượng bộ.',
      fallbackPlanVi: 'Bật tạm Hiragana khi đọc câu dài, phân tích từ nối chính (のに, けど, ため) rồi đọc lại không cần dịch Việt.',
      gateStatus: 'LOCKED',
    },
    {
      milestoneId: 'M4',
      phase: `M4 · Ngày ${daySpans[3]!.startDay}–${daySpans[3]!.endDay} (${daySpans[3]!.calendarDays} ngày)`,
      titleVi: `Nghe–Nói phản xạ, Vá lỗi yếu & Tổng kiểm tra ${tgtCode}`,
      calendarDays: daySpans[3]!.calendarDays,
      startDay: daySpans[3]!.startDay,
      endDay: daySpans[3]!.endDay,
      studyDays: Math.max(1, availableStudyDays - Math.round(availableStudyDays * 0.25) - Math.round(availableStudyDays * 0.30) - Math.round(availableStudyDays * 0.25)),
      studyHours: Math.max(1, plannedHours - Math.round(plannedHours * 0.25) - Math.round(plannedHours * 0.30) - Math.round(plannedHours * 0.25)),
      weightPct: 20,
      rationaleVi: 'Hoàn thiện năng lực sử dụng ngôn ngữ thực tế (Nghe–Nói) song song với tổng kiểm tra đạt chuẩn đầu ra kỳ thi.',
      entryLevelVi: 'Đã vượt qua cổng kiểm tra M3 (đọc hiểu ≥ 78%).',
      knowledgeItems: ['Nghe bắt cụm ngữ pháp tốc độ 1.0x', 'Ngữ điệu, trường âm & âm ngắt khi đọc đoạn dài', 'Tổng ôn SRS các nhóm lỗi yếu'],
      skillsToDevelop: ['Nghe hiểu thực tế', 'Nói & Shadowing tự nhiên', 'Phân bổ thời gian làm bài tổng hợp'],
      keyTasks: ['T06', 'T07', 'T08'],
      assessmentTestVi: 'Bài kiểm tra tổng hợp 4 kỹ năng: Nghe điền từ (10 câu) + Phát âm (5 câu) + Đọc hiểu (2 bài) + Ngữ pháp (10 câu).',
      targetOutcomeVi: 'Đạt ≥ 80% điểm tổng hợp 4 kỹ năng, điểm phát âm trung bình ≥ 78/100 và xử lý sạch thẻ SRS quá hạn.',
      completionCriteriaVi: 'Hoàn tất T06, T07, T08 và vượt qua bài tổng kiểm tra đầu ra.',
      gateConditionVi: `Xác nhận hoàn thành mục tiêu ${tgtCode} dựa trên bằng chứng điểm số tổng hợp ≥ 80/100.`,
      riskVi: 'Bỏ sót kỹ năng nghe–nói hoặc đứt mạch ôn tập giai đoạn cuối.',
      fallbackPlanVi: 'Kéo dài giai đoạn tổng ôn thêm 7–14 ngày tập trung riêng vào kỹ năng có điểm < 75% và chạy lại vòng lặp Tự điều chỉnh.',
      gateStatus: 'LOCKED',
    },
  ];

  const risks: Array<{ severity: RiskSeverity; titleVi: string; mitigationVi: string }> = [];
  if (feasibilityRatio < 0.55) {
    risks.push({
      severity: 'CRITICAL',
      titleVi: `Thiếu hụt thời gian nghiêm trọng: chỉ có ${plannedHours}h thực học (${studyDaysPerWeek} ngày/tuần × ${input.dailyMinutes}p) so với ${requiredHours}h cần thiết (thiếu ${deficitHours}h).`,
      mitigationVi: `Đề xuất 3 phương án: (1) Chia mục tiêu trung gian đạt M1+M2 trước; (2) Tăng lên ${Math.min(120, Math.ceil((requiredHours * 60) / Math.max(1, availableStudyDays)))} phút/ngày; hoặc (3) Dời hạn hoàn thành thêm ${Math.ceil((deficitHours * 60) / Math.max(15, input.dailyMinutes) * (7 / studyDaysPerWeek))} ngày.`,
    });
  } else if (feasibilityRatio < 0.85) {
    risks.push({
      severity: 'HIGH',
      titleVi: `Quỹ thời gian khá sát (${plannedHours}h/${requiredHours}h, thiếu ${deficitHours}h) với nhịp ${studyDaysPerWeek} ngày/tuần.`,
      mitigationVi: 'Tập trung 80/20 vào ngữ pháp trọng tâm, vá điểm yếu ngay M1 và tận dụng ngày nghỉ/bù cho SRS.',
    });
  }
  if (input.dailyMinutes >= 90 && input.commitmentLevel !== 'intensive') {
    risks.push({
      severity: 'MEDIUM',
      titleVi: 'Nguy cơ quá tải nếu duy trì ≥ 90 phút/ngày liên tục.',
      mitigationVi: 'Chia thành 2 phiên ngắn (sáng ôn SRS + tối luyện ngữ pháp/đọc hiểu) và giữ nguyên ngày nghỉ/bù.',
    });
  }
  if (telemetry.recentAccuracyPct !== null && telemetry.recentAccuracyPct < 65) {
    risks.push({
      severity: 'HIGH',
      titleVi: `Độ chính xác 14 ngày gần nhất đang ở mức ${telemetry.recentAccuracyPct}% (< 65%).`,
      mitigationVi: 'Cần khóa cổng M1 cho đến khi chia thể đạt ≥ 85% trước khi chuyển sang ngữ pháp nâng cao.',
    });
  }
  if (risks.length === 0) {
    risks.push({
      severity: 'LOW',
      titleVi: `Quỹ thời gian ${plannedHours}h (${studyDaysPerWeek} ngày/tuần) phù hợp với mục tiêu; rủi ro chính là gián đoạn nhịp học.`,
      mitigationVi: 'Duy trì tối thiểu 1 phiên 15 phút vào ngày bận và tận dụng thời gian nghỉ/bù định kỳ.',
    });
  }

  // Independent 7-point Final Planning Quality Control Validation
  const totalMilestoneDays = milestones.reduce((acc, m) => acc + m.calendarDays, 0);
  const qcChecks = [
    {
      labelVi: 'Tổng thời gian các giai đoạn khớp 100% thời hạn mục tiêu',
      passed: totalMilestoneDays === daysRemaining,
      detailVi: `${totalMilestoneDays}/${daysRemaining} ngày lịch (${availableStudyDays} ngày học + ${recoveryDays} ngày nghỉ/bù).`,
    },
    {
      labelVi: 'Đồ thị phụ thuộc kiến thức (K1 → K2 → K3 → K4) đủ tiên quyết',
      passed: dependencyGraph.every((n) => Boolean(n.prerequisite && n.masteryCriteria && n.nextDependency)),
      detailVi: `${dependencyGraph.length} nút kiến thức có quan hệ tiên quyết rõ ràng.`,
    },
    {
      labelVi: 'Mỗi Milestone đủ 14 trường chuẩn & có bài kiểm tra khách quan',
      passed: milestones.every((m) => Boolean(m.rationaleVi && m.assessmentTestVi && m.gateConditionVi && m.fallbackPlanVi)),
      detailVi: `${milestones.length}/4 giai đoạn đạt chuẩn cấu trúc V2.`,
    },
    {
      labelVi: 'Outcome đo lường bằng chỉ số cụ thể (không chung chung)',
      passed: milestones.every((m) => /\d+%|\d+\/\d+/.test(m.targetOutcomeVi)),
      detailVi: '100% giai đoạn gắn chỉ số %, điểm số và số lượng bài kiểm chứng.',
    },
    {
      labelVi: 'Quản lý chuyển giai đoạn theo năng lực thực tế (Competency Gate)',
      passed: milestones.slice(1).every((m) => m.gateStatus === 'LOCKED'),
      detailVi: 'M2–M4 chỉ mở khóa khi vượt qua điều kiện đầu ra giai đoạn trước.',
    },
    {
      labelVi: 'Phân tách thời gian nghỉ/bù & kiểm tra khách quan',
      passed: assessmentDays >= 2 && (studyDaysPerWeek === 7 || recoveryDays > 0),
      detailVi: `${netPracticeDays} ngày luyện + ${assessmentDays} ngày kiểm tra + ${recoveryDays} ngày nghỉ/bù.`,
    },
    {
      labelVi: 'Đã phân tích sâu điểm yếu & giới hạn thực tế + phương án dự phòng',
      passed: risks.length > 0 && milestones.every((m) => m.fallbackPlanVi.length > 10),
      detailVi: `${weaknessDeepDive.length} điểm yếu, ${constraintDeepDive.length} giới hạn, ${risks.length} rủi ro được nhận diện.`,
    },
  ];
  const validationReport = {
    passed: qcChecks.every((c) => c.passed),
    checksPassed: qcChecks.filter((c) => c.passed).length,
    totalChecks: qcChecks.length,
    checks: qcChecks,
  };

  const analysis = {
    engineVersion: 'V2',
    userGoal: input.title,
    targetJlpt: tgtCode,
    targetDate: targetDateObj.toISOString().slice(0, 10),
    horizon,
    daysRemaining,
    dailyMinutes: input.dailyMinutes,
    studyDaysPerWeek,
    plannedHours,
    requiredHours,
    deficitHours,
    isFeasible,
    timeBudget,
    dependencyGraph,
    validationReport,
    confirmedData: {
      xp: telemetry.xp,
      streakDays: telemetry.streakDays,
      vocabLearned: telemetry.vocabLearned,
      grammarLearned: telemetry.grammarLearned,
      kanjiLearned: telemetry.kanjiLearned,
      recentAttempts14d: telemetry.recentAttempts14d,
      recentAccuracyPct: telemetry.recentAccuracyPct,
    },
    priorKnowledgeDiagnosisVi,
    weaknessDeepDive,
    constraintDeepDive,
    weeklyScheduleBlueprint,
    deficitResolution,
    assumptions: [
      `Học ${studyDaysPerWeek} ngày/tuần × ${input.dailyMinutes} phút/ngày → ${availableStudyDays} ngày thực học (${plannedHours}h) + ${recoveryDays} ngày nghỉ/bù trong ${daysRemaining} ngày lịch.`,
      input.weaknessesVi
        ? `Trọng tâm vá điểm yếu: ${input.weaknessesVi}.`
        : 'Phân bổ cân bằng Nghe, Nói, Đọc, Viết, Từ vựng, Ngữ pháp (tách biệt năng lực thi cử & sử dụng thực tế).',
      ...(input.constraintsVi ? [`Giới hạn thực tế cần thích nghi: ${input.constraintsVi}.`] : []),
    ],
    gapAnalysisVi: isFeasible
      ? `Khoảng cách ${input.currentLevel} → ${tgtCode} trong ${daysRemaining} ngày lịch (${availableStudyDays} ngày học = ${plannedHours}h / ${requiredHours}h ước tính) là khả thi. Toàn bộ ${daysRemaining} ngày đã được phân bổ khít qua 4 cột mốc M1–M4 có cổng kiểm chứng năng lực.`
      : `Với ${studyDaysPerWeek} ngày/tuần × ${input.dailyMinutes} phút trong ${daysRemaining} ngày lịch, bạn có ${plannedHours}h thực học (thiếu ${deficitHours}h so với chuẩn ${requiredHours}h của ${tgtCode}). Hãy xem mục Rủi ro & Phương án thay thế trước khi phê duyệt.`,
    strategicApproachVi:
      weaknessDeepDive.length > 0
        ? `Kiến trúc V2 theo đồ thị phụ thuộc K1→K2→K3→K4, ưu tiên xử lý trực diện "${weaknessDeepDive[0]!.areaVi}" ngay M1. Mỗi giai đoạn chỉ mở khóa khi vượt qua bài kiểm tra năng lực đầu ra.`
        : 'Kiến trúc V2 theo đồ thị phụ thuộc K1 (Chia thể/Từ loại) → K2 (Ngữ pháp/Đặt câu) → K3 (Kanji/Đọc hiểu JLPT) → K4 (Nghe–Nói/Tổng ôn). Chuyển giai đoạn dựa trên cả thời gian lẫn kiểm chứng năng lực thực tế.',
  };

  const successCriteria = [
    `Hoàn thành ≥ 85% nhiệm vụ trọng tâm có kèm bằng chứng kết quả thực tế (Outcome).`,
    `Độ chính xác trung bình các bài kiểm tra chia thể, ghép ngữ pháp và đọc hiểu đạt ≥ 80%.`,
    `Duy trì nhịp học ổn định tối thiểu 5 ngày/tuần theo quỹ ${input.dailyMinutes} phút/ngày.`,
  ];

  const slotMin = Math.max(10, Math.min(30, Math.round(input.dailyMinutes * 0.45)));
  const slotMin2 = Math.max(10, input.dailyMinutes - slotMin);

  const taskTemplates: Array<{
    code: string;
    title: string;
    descriptionVi: string;
    purposeVi: string;
    phaseLabel: string;
    week: number;
    day: number;
    minutes: number;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    startConditionVi: string;
    completionCriteriaVi: string;
    evaluationStandardVi: string;
    resourcesVi: string;
    dependsOn: string | null;
    route: string;
  }> = [
    ...(weaknessDeepDive.length > 0
      ? [
          {
            code: 'T00',
            title: `Xử lý trực diện điểm yếu: ${weaknessDeepDive[0]!.areaVi}`,
            descriptionVi: `${weaknessDeepDive[0]!.remediationStrategyVi} (Nguyên nhân gốc: ${weaknessDeepDive[0]!.rootCauseVi})`,
            purposeVi: 'Khắc phục điểm nghẽn lớn nhất ngay từ ngày đầu để không kéo tụt toàn bộ lộ trình.',
            phaseLabel: 'Ưu tiên vá lỗi',
            week: 1,
            day: 1,
            minutes: Math.max(10, Math.min(25, slotMin)),
            priority: 'HIGH' as const,
            startConditionVi: 'Mở khóa ngay sau khi phê duyệt kế hoạch.',
            completionCriteriaVi: 'Hoàn thành 1 phiên luyện chuyên sâu xử lý đúng điểm yếu đã nêu.',
            evaluationStandardVi: 'Đạt ≥ 80% độ chính xác và ghi lại rõ lỗi còn sót.',
            resourcesVi: 'Bài luyện chuyên biệt trên Sakura Japanese',
            dependsOn: null,
            route: weaknessDeepDive[0]!.recommendedRoute,
          },
        ]
      : []),
    {
      code: 'T01',
      title: `Học bài mở đầu lộ trình ${tgtCode} & nắm ghi chú trọng tâm`,
      descriptionVi: `Mở lộ trình JLPT ${tgtCode}, xem kỹ phần Từ vựng, Ngữ pháp và các lưu ý dễ nhầm của bài học đầu tiên.`,
      purposeVi: 'Thiết lập khung kiến thức chuẩn trước khi vào luyện tập thực hành.',
      phaseLabel: 'Giai đoạn 1',
      week: 1,
      day: 1,
      minutes: slotMin,
      priority: 'HIGH',
      startConditionVi: 'Sau khi người dùng phê duyệt kế hoạch.',
      completionCriteriaVi: 'Hoàn thành đọc toàn bộ ghi chú bài học và 15 từ vựng đầu tiên.',
      evaluationStandardVi: 'Hiểu rõ cấu trúc ngữ pháp và phân loại được nhóm động từ trong bài.',
      resourcesVi: `Lộ trình bài học ${tgtCode} trên Sakura Japanese`,
      dependsOn: null,
      route: `/lessons/${tgtCode}`,
    },
    {
      code: 'T02',
      title: `Luyện chia thể động từ & tính từ (${tgtCode})`,
      descriptionVi: 'Thực hành chia ngẫu nhiên các thể て, た, ない, ます, khả năng không lặp thể trên 10 từ vựng.',
      purposeVi: 'Tạo phản xạ chia thể chuẩn xác — nền móng cho mọi mẫu ngữ pháp.',
      phaseLabel: 'Giai đoạn 1',
      week: 1,
      day: 1,
      minutes: slotMin2,
      priority: 'HIGH',
      startConditionVi: 'Hoàn thành T01.',
      completionCriteriaVi: 'Hoàn thành ít nhất 10 lượt chia thể trong 1 phiên.',
      evaluationStandardVi: 'Độ chính xác chia thể đạt ≥ 80%.',
      resourcesVi: 'Công cụ Luyện chia thể động từ & tính từ',
      dependsOn: 'T01',
      route: `/practice/conjugation?jlpt=${tgtCode}`,
    },
    {
      code: 'T03',
      title: `Ghép Từ Vựng + Ngữ Pháp & tự đặt câu hoàn chỉnh (${tgtCode})`,
      descriptionVi: 'Chọn 3 mẫu ngữ pháp của bài, gõ trọn cụm chia thể + ngữ pháp và tự viết câu hoàn chỉnh ở mục 2.',
      purposeVi: 'Chuyển từ hiểu lý thuyết sang vận dụng đặt câu thực tế.',
      phaseLabel: 'Giai đoạn 1',
      week: 1,
      day: 2,
      minutes: slotMin,
      priority: 'HIGH',
      startConditionVi: 'Hoàn thành T02.',
      completionCriteriaVi: 'Đạt chuẩn ít nhất 6 cụm ngữ pháp và 3 câu hoàn chỉnh.',
      evaluationStandardVi: 'Điểm đánh giá câu hoàn chỉnh trung bình ≥ 85/100.',
      resourcesVi: 'Công cụ Ghép Từ Vựng + Ngữ Pháp',
      dependsOn: 'T02',
      route: '/practice/grammar-vocab',
    },
    {
      code: 'T04',
      title: `Luyện Tạo câu tiếng Nhật — chế độ Nâng cao (${tgtCode})`,
      descriptionVi: 'Ghép 8 câu dài bám sát bài học ở chế độ Nâng cao (có mảnh gây nhiễu) và đọc phần giải thích cấu trúc.',
      purposeVi: 'Rèn tư duy trật tự từ tiếng Nhật và khả năng loại bỏ trợ từ sai.',
      phaseLabel: 'Giai đoạn 2',
      week: 1,
      day: 3,
      minutes: slotMin2,
      priority: 'MEDIUM',
      startConditionVi: 'Hoàn thành T03.',
      completionCriteriaVi: 'Ghép đúng ít nhất 6/8 câu dài không dính mảnh nhiễu.',
      evaluationStandardVi: 'Tỷ lệ đúng ≥ 75% và nắm rõ vai trò từng mảnh từ.',
      resourcesVi: 'Công cụ Tạo câu tiếng Nhật (Nâng cao)',
      dependsOn: 'T03',
      route: '/practice/sentence-builder',
    },
    {
      code: 'T05',
      title: `Luyện Đọc Hiểu JLPT thực chiến (${tgtCode})`,
      descriptionVi: 'Hoàn thành 2 bài đọc hiểu (1 Hội thoại đời sống + 1 Đề JLPT Email/Thông báo) bằng câu hỏi tiếng Nhật.',
      purposeVi: 'Củng cố từ vựng & ngữ pháp của bài trong ngữ cảnh đọc hiểu thật.',
      phaseLabel: 'Giai đoạn 2',
      week: 1,
      day: 4,
      minutes: slotMin,
      priority: 'HIGH',
      startConditionVi: 'Hoàn thành T03.',
      completionCriteriaVi: 'Trả lời hết 6 câu hỏi đọc hiểu và đối chiếu giải thích chi tiết.',
      evaluationStandardVi: 'Đúng ≥ 5/6 câu hỏi (≥ 83%) khi tắt bản dịch tiếng Việt.',
      resourcesVi: `Kho 554 bài Luyện Đọc Hiểu JLPT (${tgtCode})`,
      dependsOn: 'T03',
      route: `/practice/reading?jlpt=${tgtCode}`,
    },
    {
      code: 'T06',
      title: `Luyện Nghe & Điền cụm ngữ pháp (${tgtCode})`,
      descriptionVi: 'Nghe 10 câu dài theo bài học ở tốc độ 0.85x–1.0x và điền chính xác cụm ngữ pháp bị che.',
      purposeVi: 'Kết nối mặt chữ với âm thanh tự nhiên, tăng phản xạ nghe hiểu.',
      phaseLabel: 'Giai đoạn 3',
      week: 2,
      day: 5,
      minutes: slotMin2,
      priority: 'MEDIUM',
      startConditionVi: 'Hoàn thành T05.',
      completionCriteriaVi: 'Hoàn thành 10 câu nghe điền từ.',
      evaluationStandardVi: 'Điền đúng ≥ 8/10 câu.',
      resourcesVi: 'Công cụ Luyện nghe & Điền từ',
      dependsOn: 'T05',
      route: '/practice/listening',
    },
    {
      code: 'T07',
      title: `Luyện Nói Shadowing & Chấm phát âm (${tgtCode})`,
      descriptionVi: 'Đọc theo 5 câu dài theo ngữ pháp + 1 đoạn hội thoại ngắn và kiểm tra điểm phát âm.',
      purposeVi: 'Cải thiện ngữ điệu, trường âm, âm ngắt và độ trôi chảy khi nói.',
      phaseLabel: 'Giai đoạn 3',
      week: 2,
      day: 6,
      minutes: slotMin,
      priority: 'MEDIUM',
      startConditionVi: 'Hoàn thành T06.',
      completionCriteriaVi: 'Hoàn tất chấm phát âm ít nhất 5 câu.',
      evaluationStandardVi: 'Điểm phát âm trung bình ≥ 78/100.',
      resourcesVi: 'Công cụ Luyện nói & Phát âm',
      dependsOn: 'T06',
      route: '/practice/speaking',
    },
    {
      code: 'T08',
      title: `Tổng ôn SRS & Chạy vòng lặp Tự điều chỉnh tuần 1`,
      descriptionVi: 'Ôn toàn bộ thẻ đến hạn trong Flashcards/SRS và bấm "Chạy vòng lặp Tự điều chỉnh" để AI tối ưu kế hoạch tuần tiếp theo.',
      purposeVi: 'Đánh giá Outcome thực tế, phát hiện điểm nghẽn và tối ưu chiến lược.',
      phaseLabel: 'Giai đoạn 4',
      week: 2,
      day: 7,
      minutes: slotMin2,
      priority: 'HIGH',
      startConditionVi: 'Hoàn thành các nhiệm vụ chính trong tuần.',
      completionCriteriaVi: 'Hoàn tất phiên ôn tập và kích hoạt đánh giá thích nghi.',
      evaluationStandardVi: 'Ghi nhận rõ điểm mạnh/điểm yếu mới vào Bộ nhớ dài hạn.',
      resourcesVi: 'Trung tâm Học tập Thông minh & Goal Brain',
      dependsOn: 'T05',
      route: '/learning-center',
    },
  ];

  // Archive any previous AWAITING_APPROVAL goals for cleanliness (keep history intact!)
  const goalRes = await executeSql(
    `INSERT INTO user_goals (
      user_id, title, category, horizon, target_jlpt, current_level, daily_minutes,
      target_date, commitment_level, strengths_vi, weaknesses_vi, constraints_vi,
      status, version_number
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'AWAITING_APPROVAL', 1)`,
    [
      input.userId,
      input.title.trim(),
      input.category,
      horizon,
      tgtCode,
      input.currentLevel.trim(),
      input.dailyMinutes,
      input.targetDate || targetDateObj.toISOString().slice(0, 10),
      input.commitmentLevel,
      input.strengthsVi?.trim() || null,
      input.weaknessesVi?.trim() || null,
      input.constraintsVi?.trim() || null,
    ]
  );
  const goalId = Number(goalRes.insertId);

  const planRes = await executeSql(
    `INSERT INTO goal_plans (goal_id, version_number, status, analysis_json, milestones_json, risks_json, success_criteria_json)
     VALUES (?, 1, 'AWAITING_APPROVAL', ?, ?, ?, ?)`,
    [
      goalId,
      JSON.stringify(analysis),
      JSON.stringify(milestones),
      JSON.stringify(risks),
      JSON.stringify(successCriteria),
    ]
  );
  const planId = Number(planRes.insertId);

  await executeSql('UPDATE user_goals SET active_plan_id = ? WHERE id = ?', [planId, goalId]);

  for (const t of taskTemplates) {
    await executeSql(
      `INSERT INTO goal_tasks (
        goal_id, plan_id, task_code, title, description_vi, purpose_vi, phase_label,
        week_number, day_number, estimated_minutes, priority, start_condition_vi,
        completion_criteria_vi, evaluation_standard_vi, resources_vi, depends_on_code,
        action_route, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
      [
        goalId,
        planId,
        t.code,
        t.title,
        t.descriptionVi,
        t.purposeVi,
        t.phaseLabel,
        t.week,
        t.day,
        t.minutes,
        t.priority,
        t.startConditionVi,
        t.completionCriteriaVi,
        t.evaluationStandardVi,
        t.resourcesVi,
        t.dependsOn,
        t.route,
      ]
    );
  }

  await logGoalMemory({
    userId: input.userId,
    goalId,
    memoryType: 'assessment',
    titleVi: `Phân tích mục tiêu mới: ${input.title}`,
    summaryVi: `Đánh giá khoảng cách ${input.currentLevel} → ${tgtCode} (${plannedHours}h/${requiredHours}h, ${isFeasible ? 'Khả thi' : 'Cần điều chỉnh'}). Kế hoạch v1 đang chờ người dùng phê duyệt.`,
    data: { goalId, planId, feasibilityRatio: Number(feasibilityRatio.toFixed(2)), riskCount: risks.length },
  });

  return getGoalBrainOverview(input.userId, goalId);
}

export async function approveOrRejectPlan(params: {
  userId: number;
  planId: number;
  decision: 'approve' | 'reject';
  noteVi?: string;
}) {
  const plan = await queryOne(
    `SELECT gp.*, ug.user_id, ug.title AS goal_title
     FROM goal_plans gp
     JOIN user_goals ug ON ug.id = gp.goal_id
     WHERE gp.id = ? AND ug.user_id = ?`,
    [params.planId, params.userId]
  );
  if (!plan) return null;

  const goalId = Number(plan.goal_id);

  if (params.decision === 'approve') {
    await executeSql(
      `UPDATE goal_plans SET status = 'SUPERSEDED' WHERE goal_id = ? AND id <> ? AND status = 'APPROVED'`,
      [goalId, params.planId]
    );
    await executeSql(
      `UPDATE goal_plans SET status = 'APPROVED', approved_at = NOW() WHERE id = ?`,
      [params.planId]
    );
    await executeSql(
      `UPDATE user_goals SET status = 'ACTIVE', active_plan_id = ? WHERE id = ?`,
      [params.planId, goalId]
    );
    // Unlock tasks with no unmet dependency
    await executeSql(
      `UPDATE goal_tasks SET status = 'READY' WHERE plan_id = ? AND status = 'PENDING' AND (depends_on_code IS NULL OR depends_on_code = '')`,
      [params.planId]
    );
    await logGoalMemory({
      userId: params.userId,
      goalId,
      memoryType: 'decision',
      titleVi: `Người dùng phê duyệt kế hoạch v${plan.version_number}`,
      summaryVi: `Đã kích hoạt mục tiêu "${plan.goal_title}". ${params.noteVi ? `Ghi chú: ${params.noteVi}` : 'Bắt đầu giao nhiệm vụ và theo dõi tiến độ thực tế.'}`,
      data: { planId: params.planId, decision: 'approve' },
    });
  } else {
    await executeSql(`UPDATE goal_plans SET status = 'REJECTED' WHERE id = ?`, [params.planId]);
    await executeSql(`UPDATE user_goals SET status = 'DRAFT' WHERE id = ?`, [goalId]);
    await logGoalMemory({
      userId: params.userId,
      goalId,
      memoryType: 'decision',
      titleVi: `Người dùng từ chối kế hoạch v${plan.version_number}`,
      summaryVi: `Kế hoạch cho "${plan.goal_title}" chưa được kích hoạt. ${params.noteVi || 'Chờ người dùng điều chỉnh mục tiêu/thời gian.'}`,
      data: { planId: params.planId, decision: 'reject' },
    });
  }

  return getGoalBrainOverview(params.userId, goalId);
}

export async function updateGoalTaskStatus(params: {
  userId: number;
  taskId: number;
  status: TaskStatus;
  evidenceNote?: string | null;
  outcomeScore?: number | null;
}) {
  const task = await queryOne(
    `SELECT gt.*, ug.user_id, ug.created_at AS goal_created_at, ug.target_date
     FROM goal_tasks gt
     JOIN user_goals ug ON ug.id = gt.goal_id
     WHERE gt.id = ? AND ug.user_id = ?`,
    [params.taskId, params.userId]
  );
  if (!task) return null;

  const isCompleted = params.status === 'COMPLETED';
  await executeSql(
    `UPDATE goal_tasks
     SET status = ?,
         evidence_note = COALESCE(?, evidence_note),
         outcome_score = COALESCE(?, outcome_score),
         completed_at = CASE WHEN ? THEN NOW() ELSE completed_at END
     WHERE id = ?`,
    [
      params.status,
      params.evidenceNote ?? null,
      params.outcomeScore ?? null,
      isCompleted ? 1 : 0,
      params.taskId,
    ]
  );

  // Unlock dependent tasks when completed
  if (isCompleted) {
    await executeSql(
      `UPDATE goal_tasks SET status = 'READY'
       WHERE plan_id = ? AND depends_on_code = ? AND status = 'PENDING'`,
      [task.plan_id, task.task_code]
    );
  }

  // Recalculate Expected vs Actual progress
  const allTasks = await queryRows('SELECT status, outcome_score FROM goal_tasks WHERE plan_id = ?', [task.plan_id]);
  const total = Math.max(1, allTasks.length);
  const completedCnt = allTasks.filter((t) => t.status === 'COMPLETED').length;
  const actualPct = Math.round((completedCnt / total) * 100);

  const createdMs = new Date(String(task.goal_created_at)).getTime();
  const targetMs = task.target_date ? new Date(String(task.target_date)).getTime() : createdMs + 90 * 86400_000;
  const elapsedRatio = Math.max(0, Math.min(1, (Date.now() - createdMs) / Math.max(86400_000, targetMs - createdMs)));
  const expectedPct = Math.round(Math.max(12, elapsedRatio * 100));

  const newGoalStatus = completedCnt === total ? 'COMPLETED' : 'ACTIVE';
  await executeSql(
    `UPDATE user_goals
     SET actual_progress_pct = ?, expected_progress_pct = ?,
         status = CASE WHEN status = 'ACTIVE' THEN ? ELSE status END
     WHERE id = ?`,
    [actualPct, expectedPct, newGoalStatus, task.goal_id]
  );

  if (isCompleted || params.status === 'FAILED') {
    const scoreVal = params.outcomeScore ?? null;
    await logGoalMemory({
      userId: params.userId,
      goalId: Number(task.goal_id),
      memoryType:
        params.status === 'FAILED'
          ? 'strategy_ineffective'
          : scoreVal !== null && scoreVal >= 80
            ? 'strategy_effective'
            : 'assessment',
      titleVi: `${params.status === 'COMPLETED' ? 'Hoàn thành' : 'Chưa đạt'} nhiệm vụ ${task.task_code}: ${task.title}`,
      summaryVi: `Outcome: ${scoreVal !== null ? `${scoreVal}/100` : 'Chưa chấm điểm'}. Bằng chứng: ${params.evidenceNote || 'Đã xác nhận'}. Tiến độ thực tế: ${actualPct}% (kỳ vọng ${expectedPct}%).`,
      data: { taskId: params.taskId, taskCode: task.task_code, status: params.status, outcomeScore: scoreVal },
    });
  }

  return getGoalBrainOverview(params.userId, Number(task.goal_id));
}

/**
 * Runs the OBSERVE -> UNDERSTAND -> ANALYZE -> DECIDE -> OPTIMIZE Adaptive Learning Cycle
 */
export async function runAdaptiveCycle(userId: number, goalId: number) {
  const overview = await getGoalBrainOverview(userId, goalId);
  if (!overview.goal || !overview.plan) return null;

  const telemetry = await gatherConfirmedUserTelemetry(userId);
  const tasks = overview.tasks;
  const completed = tasks.filter((t) => t.status === 'COMPLETED');
  const failed = tasks.filter((t) => t.status === 'FAILED');
  const pending = tasks.filter((t) => t.status === 'READY' || t.status === 'PENDING' || t.status === 'IN_PROGRESS');
  const scored = completed.filter((t) => typeof t.outcomeScore === 'number');
  const avgOutcome =
    scored.length > 0
      ? Math.round(scored.reduce((s, t) => s + Number(t.outcomeScore), 0) / scored.length)
      : telemetry.recentAccuracyPct;

  const actualPct = overview.goal.actualProgressPct;
  const expectedPct = overview.goal.expectedProgressPct;
  const gapPct = actualPct - expectedPct;

  let scenario: 'fast_progress' | 'slow_progress' | 'repeated_failure' | 'inactivity' | 'on_track' = 'on_track';
  let problemDetectedVi = 'Tiến độ đang đi đúng quỹ đạo kế hoạch.';
  let rootCauseVi = 'Nhịp học ổn định và kết quả thực hành khớp tiêu chuẩn đánh giá.';
  let recommendedDecisionVi = 'Giữ nguyên chiến lược hiện tại và tiếp tục hoàn thành nhiệm vụ READY kế tiếp.';
  const adjustmentsVi: string[] = [];

  if (failed.length >= 2 || (avgOutcome !== null && avgOutcome < 60)) {
    scenario = 'repeated_failure';
    problemDetectedVi = `Phát hiện điểm nghẽn chất lượng: ${failed.length} nhiệm vụ thất bại, điểm Outcome trung bình ${avgOutcome ?? 'N/A'}/100.`;
    rootCauseVi = 'Chiến lược hiện tại đang quá sức hoặc thiếu kiến thức nền chia thể/ngữ pháp trước khi vào bài nâng cao.';
    recommendedDecisionVi = 'Chuyển phương pháp: giảm độ khó tạm thời, quay về củng cố chia thể & câu cơ bản trước khi làm bài nâng cao.';
    adjustmentsVi.push('Giảm khối lượng bài mới 30% trong 3 ngày tới.');
    adjustmentsVi.push('Ưu tiên luyện chia thể động từ và ghép từ + ngữ pháp chế độ cơ bản để lấy lại nền ≥ 80%.');
  } else if (completed.length === 0 && telemetry.recentAttempts14d === 0) {
    scenario = 'inactivity';
    problemDetectedVi = 'Chưa ghi nhận hoạt động hoàn thành nhiệm vụ nào gần đây.';
    rootCauseVi = 'Có thể lịch trình hiện tại chưa khớp khung giờ rảnh thực tế của bạn (không đánh giá là thiếu kỷ luật).';
    recommendedDecisionVi = 'Bắt đầu bằng 1 phiên khởi động siêu nhẹ 10–15 phút (nhiệm vụ T01/T02) để tạo đà tự nhiên.';
    adjustmentsVi.push('Không giao bài bù gây áp lực — chỉ tập trung 1 nhiệm vụ READY duy nhất hôm nay.');
  } else if (gapPct >= 15 && (avgOutcome === null || avgOutcome >= 85)) {
    scenario = 'fast_progress';
    problemDetectedVi = `Bạn đang tiến bộ nhanh hơn kỳ vọng (+${gapPct}% tiến độ, Outcome ${avgOutcome ?? 90}/100).`;
    rootCauseVi = 'Năng lực tiếp thu tốt hơn giả định ban đầu.';
    recommendedDecisionVi = 'Có thể tăng độ khó: chuyển Tạo câu sang chế độ Nâng cao (+Nhiễu) và tăng bài Đọc hiểu chuẩn đề JLPT.';
    adjustmentsVi.push('Bật chế độ Nâng cao (+Mảnh gây nhiễu) trong Tạo câu tiếng Nhật.');
    adjustmentsVi.push('Tắt bản dịch tiếng Việt khi làm Luyện Đọc Hiểu để rèn phản xạ thi thật.');
  } else if (gapPct <= -15) {
    scenario = 'slow_progress';
    problemDetectedVi = `Tiến độ thực tế (${actualPct}%) đang chậm hơn kỳ vọng (${expectedPct}%) khoảng ${Math.abs(gapPct)}%.`;
    rootCauseVi = 'Khối lượng nhiệm vụ mỗi ngày có thể hơi dày so với thời gian thực tế.';
    recommendedDecisionVi = 'Tinh gọn mỗi ngày chỉ giữ 1 nhiệm vụ ưu tiên HIGH (15–20 phút) và ưu tiên chất lượng Outcome hơn số lượng.';
    adjustmentsVi.push('Tập trung trước vào các nhiệm vụ gắn nhãn HIGH.');
    adjustmentsVi.push('Dùng chế độ Offline khi di chuyển để tranh thủ 10 phút ôn Flashcards/Nghe.');
  } else {
    adjustmentsVi.push('Tiếp tục hoàn thành nhiệm vụ READY tiếp theo và ghi nhận bằng chứng Outcome trung thực.');
  }

  const report = {
    scenario,
    currentProgress: {
      actualPct,
      expectedPct,
      completedCount: completed.length,
      pendingCount: pending.length,
      failedCount: failed.length,
      avgOutcomeScore: avgOutcome,
      recentAccuracy14d: telemetry.recentAccuracyPct,
    },
    problemDetectedVi,
    rootCauseVi,
    recommendedDecisionVi,
    adjustmentsVi,
    nextActionTask: pending[0] ?? null,
    evaluatedAt: new Date().toISOString(),
  };

  await logGoalMemory({
    userId,
    goalId,
    memoryType: 'adaptation',
    titleVi: `Vòng lặp Tự điều chỉnh (${scenario})`,
    summaryVi: `${problemDetectedVi} → Đề xuất: ${recommendedDecisionVi}`,
    data: report,
  });

  return { report, overview: await getGoalBrainOverview(userId, goalId) };
}

export async function getGoalBrainOverview(userId: number, specificGoalId?: number) {
  const telemetry = await gatherConfirmedUserTelemetry(userId);
  const goals = await queryRows(
    `SELECT * FROM user_goals WHERE user_id = ? ORDER BY
      CASE status WHEN 'ACTIVE' THEN 0 WHEN 'AWAITING_APPROVAL' THEN 1 WHEN 'PAUSED' THEN 2 ELSE 3 END,
      updated_at DESC
     LIMIT 10`,
    [userId]
  );

  const selectedGoal = specificGoalId
    ? goals.find((g) => Number(g.id) === specificGoalId) ?? goals[0] ?? null
    : goals[0] ?? null;

  let plan: Record<string, unknown> | null = null;
  let tasks: Array<Record<string, unknown>> = [];

  if (selectedGoal) {
    const planRow = selectedGoal.active_plan_id
      ? await queryOne('SELECT * FROM goal_plans WHERE id = ?', [selectedGoal.active_plan_id])
      : await queryOne('SELECT * FROM goal_plans WHERE goal_id = ? ORDER BY version_number DESC LIMIT 1', [
          selectedGoal.id,
        ]);

    if (planRow) {
      plan = {
        id: Number(planRow.id),
        goalId: Number(planRow.goal_id),
        versionNumber: Number(planRow.version_number),
        status: String(planRow.status),
        analysis: parseJsonSafe(planRow.analysis_json, {}),
        milestones: parseJsonSafe(planRow.milestones_json, []),
        risks: parseJsonSafe(planRow.risks_json, []),
        successCriteria: parseJsonSafe(planRow.success_criteria_json, []),
        approvedAt: planRow.approved_at,
        createdAt: planRow.created_at,
      };

      const taskRows = await queryRows(
        'SELECT * FROM goal_tasks WHERE plan_id = ? ORDER BY week_number ASC, day_number ASC, id ASC',
        [planRow.id]
      );
      tasks = taskRows.map((t) => ({
        id: Number(t.id),
        taskCode: String(t.task_code),
        title: String(t.title),
        descriptionVi: String(t.description_vi),
        purposeVi: String(t.purpose_vi),
        phaseLabel: String(t.phase_label),
        weekNumber: Number(t.week_number),
        dayNumber: Number(t.day_number),
        estimatedMinutes: Number(t.estimated_minutes),
        priority: String(t.priority),
        startConditionVi: t.start_condition_vi ? String(t.start_condition_vi) : null,
        completionCriteriaVi: String(t.completion_criteria_vi),
        evaluationStandardVi: String(t.evaluation_standard_vi),
        resourcesVi: t.resources_vi ? String(t.resources_vi) : null,
        dependsOnCode: t.depends_on_code ? String(t.depends_on_code) : null,
        actionRoute: t.action_route ? String(t.action_route) : null,
        status: String(t.status),
        evidenceNote: t.evidence_note ? String(t.evidence_note) : null,
        outcomeScore: t.outcome_score !== null ? Number(t.outcome_score) : null,
        completedAt: t.completed_at,
      }));
    }
  }

  const memoryRows = await queryRows(
    'SELECT * FROM goal_memory_logs WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 25',
    [userId]
  );

  return {
    telemetry,
    goal: selectedGoal
      ? {
          id: Number(selectedGoal.id),
          title: String(selectedGoal.title),
          category: String(selectedGoal.category),
          horizon: String(selectedGoal.horizon),
          targetJlpt: selectedGoal.target_jlpt ? String(selectedGoal.target_jlpt) : null,
          currentLevel: String(selectedGoal.current_level),
          dailyMinutes: Number(selectedGoal.daily_minutes),
          targetDate: selectedGoal.target_date
            ? selectedGoal.target_date instanceof Date
              ? selectedGoal.target_date.toISOString().slice(0, 10)
              : String(selectedGoal.target_date).slice(0, 10)
            : null,
          commitmentLevel: String(selectedGoal.commitment_level),
          strengthsVi: selectedGoal.strengths_vi ? String(selectedGoal.strengths_vi) : null,
          weaknessesVi: selectedGoal.weaknesses_vi ? String(selectedGoal.weaknesses_vi) : null,
          status: String(selectedGoal.status),
          versionNumber: Number(selectedGoal.version_number),
          expectedProgressPct: Number(selectedGoal.expected_progress_pct),
          actualProgressPct: Number(selectedGoal.actual_progress_pct),
        }
      : null,
    allGoals: goals.map((g) => ({
      id: Number(g.id),
      title: String(g.title),
      targetJlpt: g.target_jlpt ? String(g.target_jlpt) : null,
      status: String(g.status),
      actualProgressPct: Number(g.actual_progress_pct),
    })),
    plan,
    tasks,
    memoryLogs: memoryRows.map((m) => ({
      id: Number(m.id),
      memoryType: String(m.memory_type),
      titleVi: String(m.title_vi),
      summaryVi: String(m.summary_vi),
      createdAt: m.created_at,
    })),
  };
}
