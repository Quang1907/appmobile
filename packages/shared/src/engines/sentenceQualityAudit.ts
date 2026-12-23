import type {
  GrammarCommonMistakeItem,
  GrammarContextDomain,
  GrammarItem,
  GrammarRichExampleItem,
  InterClauseRelationAnalysis,
  MistakeErrorCategory,
  QualityCriterionScore,
  SentenceAuditStatus,
  SentenceQualityAuditResult,
} from '../types/index.js';

export const SENTENCE_AUDIT_VERSION = 'v1.0.1';

export const CONTEXT_DOMAIN_LABELS_VI: Record<GrammarContextDomain, string> = {
  family: 'Sinh hoạt gia đình',
  school: 'Trường học & học tập',
  office: 'Công ty & môi trường làm việc',
  restaurant: 'Nhà hàng & ăn uống',
  shopping: 'Mua sắm & cửa hàng',
  hospital: 'Bệnh viện & sức khỏe',
  travel: 'Du lịch & tham quan',
  transport: 'Giao thông & đi lại',
  friends: 'Giao tiếp với bạn bè',
  boss_keigo: 'Giao tiếp với cấp trên / đối tác',
  daily_work: 'Công việc hằng ngày',
  everyday_life: 'Tình huống phát sinh trong đời sống',
};

export const MISTAKE_CATEGORY_LABELS_VI: Record<MistakeErrorCategory, string> = {
  structure: 'Sai cấu trúc',
  vocabulary: 'Sai từ vựng',
  particle: 'Sai trợ từ',
  semantic: 'Sai ngữ nghĩa',
  logic: 'Sai logic giữa các vế',
  context: 'Sai hoàn cảnh giao tiếp',
  unnatural: 'Diễn đạt không tự nhiên',
};

interface ConnectorSpec {
  connector: string;
  regex: RegExp;
  type: InterClauseRelationAnalysis['connectorType'];
}

const CLAUSE_CONNECTORS: ConnectorSpec[] = [
  { connector: 'てから', regex: /てから[、,]?/, type: 'temporal_sequence' },
  { connector: 'ながら', regex: /ながら[、,]?/, type: 'simultaneous' },
  { connector: 'ために', regex: /ために[、,]?/, type: 'purpose' },
  { connector: 'ように', regex: /ように[、,]?/, type: 'purpose' },
  { connector: 'けれど', regex: /(?:けれども|けれど|けど)[、,]?/, type: 'contrast' },
  { connector: 'のに', regex: /のに[、,]?/, type: 'contrast' },
  { connector: 'ものの', regex: /ものの[、,]?/, type: 'contrast' },
  { connector: 'ても', regex: /(?:ても|でも)[、,]/, type: 'contrast' },
  { connector: 'ので', regex: /ので[、,]?/, type: 'cause_effect' },
  { connector: 'から', regex: /(?:ますから|ませんから|ですから|でしたから|たから|ないから|いから|だから|から)[、,]/, type: 'cause_effect' },
  { connector: 'せいで', regex: /せいで[、,]?/, type: 'cause_effect' },
  { connector: 'おかげで', regex: /おかげで[、,]?/, type: 'cause_effect' },
  { connector: 'たら', regex: /(?:たら|だら)[、,]?/, type: 'conditional' },
  { connector: 'なら', regex: /なら[、,]/, type: 'conditional' },
  { connector: 'ば', regex: /[えけせてねへめれげぜでべぺ]ば[、,]/, type: 'conditional' },
  { connector: 'と', regex: /(?:ると|うと|く|ぐ|す|つ|ぬ|ぶ|む|いと|だと)[、,]/, type: 'conditional' },
  { connector: 'し', regex: /(?:ますし|ですし|いし|だし|たし|ないし|るし)[、,]/, type: 'parallel_reason' },
  { connector: 'て', regex: /(?:って|いて|いで|して|んで|えて|けて|せて|ねて|べて|めて|れて|くて|なくて)[、,]/, type: 'temporal_sequence' },
  { connector: 'が', regex: /(?:ますが|ですが|ましたが|でしたが|たが|ないが|いが)[、,]/, type: 'contrast' },
];

interface ContradictionRule {
  id: string;
  connectorTypes: Array<InterClauseRelationAnalysis['connectorType']>;
  clause1Pattern: RegExp;
  clause2Pattern: RegExp;
  severity: 'needs_context' | 'needs_fix';
  reasonVi: string;
  requiredContextVi?: string;
  suggestedFixJa?: string;
  suggestedFixVi?: string;
}

const INTER_CLAUSE_CONTRADICTION_RULES: ContradictionRule[] = [
  {
    id: 'return-home-then-go-out-immediately',
    connectorTypes: ['cause_effect', 'temporal_sequence'],
    clause1Pattern: /(家へ帰|家に帰|帰宅|かえります|かえって)/,
    clause2Pattern: /(すぐに出かけ|すぐにでかけ|出かけます|でかけます)/,
    severity: 'needs_context',
    reasonVi:
      'Vế 1 diễn đạt "về nhà" còn vế 2 là "ngay lập tức ra ngoài" — hai hành động đối nghịch hướng di chuyển, thiếu bối cảnh giải thích (ví dụ: về nhà lấy đồ quên rồi đi ngay).',
    requiredContextVi:
      'Chỉ hợp lý khi bổ sung ngữ cảnh trung gian rõ ràng (ví dụ: về nhà lấy hộ chiếu/thay đồ rồi mới ra ngoài ngay).',
    suggestedFixJa: '雨が降っていますから、傘を持って行きます。',
    suggestedFixVi: 'Vì trời đang mưa nên tôi mang ô đi.',
  },
  {
    id: 'healthy-so-rest-or-hospital',
    connectorTypes: ['cause_effect'],
    clause1Pattern: /(元気|げんき|健康|けんこう|大丈夫|だいじょうぶ)/,
    clause2Pattern: /(今日は休みます|会社を休みます|学校を休みます|病院へ行きます|薬を飲みます)/,
    severity: 'needs_fix',
    reasonVi:
      'Vế 1 mang nghĩa tích cực (khỏe mạnh / ổn) nhưng vế 2 lại là hệ quả của việc ốm mệt (nghỉ làm / đi bệnh viện), gây mâu thuẫn quan hệ nguyên nhân – kết quả.',
    suggestedFixJa: '疲れていますから、今日は早く寝ます。',
    suggestedFixVi: 'Vì mệt nên hôm nay tôi đi ngủ sớm.',
  },
  {
    id: 'sleep-purpose-save-money',
    connectorTypes: ['purpose'],
    clause1Pattern: /(寝る|ねる|眠る|ねむる)/,
    clause2Pattern: /(貯金|ちょきん|お金を貯め|アルバイト)/,
    severity: 'needs_fix',
    reasonVi:
      'Mục đích "để ngủ" không có mối liên hệ nhân quả thực tế với hành động "tiết kiệm tiền mỗi ngày".',
    suggestedFixJa: 'よく寝るために、夜はコーヒーを飲みません。',
    suggestedFixVi: 'Để ngủ ngon giấc, buổi tối tôi không uống cà phê.',
  },
  {
    id: 'rain-so-no-umbrella',
    connectorTypes: ['cause_effect'],
    clause1Pattern: /(雨が降|あめがふ|大雨)/,
    clause2Pattern: /(傘を持たない|傘を持って行きません|洗濯物を外に干)/,
    severity: 'needs_fix',
    reasonVi:
      'Trời đang mưa nhưng vế kết quả lại là không mang ô / phơi đồ ngoài trời — trái logic nhân quả thông thường (nếu cố ý phải dùng liên từ tương phản như のに / けれど).',
    suggestedFixJa: '雨が降っていますから、傘を持って行きます。',
    suggestedFixVi: 'Vì trời đang mưa nên tôi mang ô đi.',
  },
  {
    id: 'cheap-so-cannot-buy',
    connectorTypes: ['cause_effect'],
    clause1Pattern: /(安い|やすい|無料|ただ)/,
    clause2Pattern: /(買えません|買えない|高くて買え)/,
    severity: 'needs_fix',
    reasonVi:
      'Vế 1 là "rẻ / miễn phí" nhưng vế 2 lại kết luận "không thể mua" theo quan hệ nhân quả (cần đổi sang tương phản のに hoặc sửa vế 1 thành 高い).',
    suggestedFixJa: '値段が高いので、買えませんでした。',
    suggestedFixVi: 'Vì giá đắt nên tôi đã không thể mua được.',
  },
  {
    id: 'positive-okagede-negative-outcome',
    connectorTypes: ['cause_effect'],
    clause1Pattern: /おかげで/,
    clause2Pattern: /(失敗|しっぱい|遅刻|ちこく|落ちました|おちました|風邪をひ|事故|困って|だめでした)/,
    severity: 'needs_context',
    reasonVi:
      'Mẫu ～おかげで vốn mang sắc thái biết ơn/tích cực, nhưng vế 2 lại là kết quả tiêu cực (chỉ dùng được trong ngữ cảnh châm biếm/mỉa mai; thông thường phải dùng ～せいで).',
    requiredContextVi: 'Chỉ chấp nhận khi người nói cố ý dùng giọng châm biếm; trong giao tiếp chuẩn hãy thay bằng ～せいで.',
  },
  {
    id: 'negative-seide-positive-outcome',
    connectorTypes: ['cause_effect'],
    clause1Pattern: /せいで/,
    clause2Pattern: /(合格|ごうかく|成功|せいこう|優勝|うれし|助かりました|良くなりました)/,
    severity: 'needs_fix',
    reasonVi:
      'Mẫu ～せいで chỉ dùng cho nguyên nhân dẫn tới kết quả xấu; không phù hợp với kết quả tích cực (hãy dùng ～おかげで).',
  },
];

function summarizeClauseVi(clauseJa: string): string {
  const clean = clauseJa.replace(/[。！？、,\s]+$/g, '').trim();
  if (!clean) return 'Vế trống';
  if (/雨|雪|天気|暑|寒/.test(clean)) return `Diễn đạt thời tiết/môi trường (${clean})`;
  if (/帰|帰宅/.test(clean)) return `Diễn đạt hành động về nhà (${clean})`;
  if (/出かけ|行|来|出発/.test(clean)) return `Diễn đạt hành động di chuyển/ra ngoài (${clean})`;
  if (/疲|眠|熱|風邪|痛|病/.test(clean)) return `Diễn đạt tình trạng sức khỏe/mệt mỏi (${clean})`;
  if (/試験|テスト|勉強|宿題|授業|学校/.test(clean)) return `Diễn đạt học tập/thi cử (${clean})`;
  if (/仕事|会議|会社|残業|報告/.test(clean)) return `Diễn đạt công việc/công sở (${clean})`;
  if (/食べ|飲|料理|レストラン/.test(clean)) return `Diễn đạt ăn uống (${clean})`;
  if (/買|安|高|店|お金/.test(clean)) return `Diễn đạt mua sắm/giá cả (${clean})`;
  return `Mệnh đề: 「${clean}」`;
}

/**
 * Section 2: 10-point Inter-Clause Relation Analysis
 */
export function analyzeInterClauseRelation(sentenceJa: string, grammarTitleJa = ''): InterClauseRelationAnalysis {
  const normalized = (sentenceJa || '').trim();
  if (!normalized) {
    return {
      isMultiClause: false,
      connectorJa: null,
      connectorType: 'single_clause',
      clause1Ja: '',
      clause2Ja: '',
      clause1SummaryVi: 'Không có nội dung',
      clause2SummaryVi: 'Không có nội dung',
      hasCauseEffect: false,
      hasContrast: false,
      hasCondition: false,
      hasTemporalSequence: false,
      hasPurpose: false,
      hasContradiction: false,
      contradictionReasonVi: null,
      listenerCanUnderstandLink: false,
      needsExtraContext: false,
      requiredContextVi: null,
    };
  }

  let matchedSpec: ConnectorSpec | null = null;
  let matchIndex = -1;
  let matchLength = 0;

  for (const spec of CLAUSE_CONNECTORS) {
    const m = normalized.match(spec.regex);
    if (m && m.index !== undefined) {
      const after = normalized.slice(m.index + m[0].length).replace(/[。！？\s]/g, '');
      // Ensure there really is a meaningful second clause after the connector
      if (after.length >= 2) {
        matchedSpec = spec;
        matchIndex = m.index;
        matchLength = m[0].length;
        break;
      }
    }
  }

  if (!matchedSpec || matchIndex < 0) {
    return {
      isMultiClause: false,
      connectorJa: null,
      connectorType: 'single_clause',
      clause1Ja: normalized,
      clause2Ja: '',
      clause1SummaryVi: summarizeClauseVi(normalized),
      clause2SummaryVi: 'Câu đơn (không có vế phụ nối câu)',
      hasCauseEffect: false,
      hasContrast: false,
      hasCondition: false,
      hasTemporalSequence: false,
      hasPurpose: false,
      hasContradiction: false,
      contradictionReasonVi: null,
      listenerCanUnderstandLink: true,
      needsExtraContext: false,
      requiredContextVi: null,
    };
  }

  const clause1Ja = normalized.slice(0, matchIndex + matchLength).replace(/[、,\s]+$/, '');
  const clause2Ja = normalized.slice(matchIndex + matchLength).trim();
  const cType = matchedSpec.type;

  // Check same-verb tautology in ながら (e.g., 食べながら食べます, 走りながら走ります)
  let hasContradiction = false;
  let contradictionReasonVi: string | null = null;
  let needsExtraContext = false;
  let requiredContextVi: string | null = null;

  if (cType === 'simultaneous' && !/さることながら/.test(clause1Ja)) {
    const c1Stem = clause1Ja.replace(/ながら$/, '').slice(-2);
    if (c1Stem.length >= 2 && clause2Ja.includes(c1Stem) && !/話|聞|見|こと/.test(c1Stem)) {
      hasContradiction = true;
      contradictionReasonVi = `Hai vế của 「ながら」 lặp lại cùng một hành động (${c1Stem}) nên không tạo ra hai hành động song song hợp lý.`;
    }
  }

  // Check semantic contradiction rules
  if (!hasContradiction) {
    for (const rule of INTER_CLAUSE_CONTRADICTION_RULES) {
      if (!rule.connectorTypes.includes(cType)) continue;
      if (rule.clause1Pattern.test(clause1Ja) && rule.clause2Pattern.test(clause2Ja)) {
        hasContradiction = true;
        contradictionReasonVi = rule.reasonVi;
        if (rule.severity === 'needs_context') {
          needsExtraContext = true;
          requiredContextVi = rule.requiredContextVi ?? rule.reasonVi;
        }
        break;
      }
    }
  }

  // Check contrast connector used with identical polarity/no contrast hint when clearly tautological
  if (!hasContradiction && cType === 'contrast' && clause1Ja.replace(/[^一-龯ぁ-んァ-ン]/g, '') === clause2Ja.replace(/[^一-龯ぁ-んァ-ン]/g, '')) {
    hasContradiction = true;
    contradictionReasonVi = 'Hai vế câu có nội dung trùng lặp hoàn toàn, không thể hiện sự tương phản.';
  }

  // Also check if grammar is ～から / ～ので but clause 2 is literally an imperative/volitional with ので (formal nuance check)
  if (!hasContradiction && matchedSpec.connector === 'ので' && /(しろ|しなさい|するな)[。！]?$/.test(clause2Ja)) {
    hasContradiction = true;
    contradictionReasonVi = 'Sau 「～ので」 không dùng thể mệnh lệnh trực tiếp gay gắt (nên dùng 「～から」 hoặc đổi vế sau sang yêu cầu lịch sự).';
  }

  // Suppress unused param lint while allowing grammar-aware future rules
  void grammarTitleJa;

  return {
    isMultiClause: true,
    connectorJa: matchedSpec.connector,
    connectorType: cType,
    clause1Ja,
    clause2Ja,
    clause1SummaryVi: summarizeClauseVi(clause1Ja),
    clause2SummaryVi: summarizeClauseVi(clause2Ja),
    hasCauseEffect: cType === 'cause_effect' || cType === 'parallel_reason',
    hasContrast: cType === 'contrast',
    hasCondition: cType === 'conditional',
    hasTemporalSequence: cType === 'temporal_sequence' || cType === 'simultaneous',
    hasPurpose: cType === 'purpose',
    hasContradiction,
    contradictionReasonVi,
    listenerCanUnderstandLink: !hasContradiction,
    needsExtraContext,
    requiredContextVi,
  };
}

// Semantic collocation errors in full Japanese sentences
const FULL_SENTENCE_SEMANTIC_ERRORS: Array<{
  pattern: RegExp;
  category: 'vocabulary' | 'semantic' | 'particle' | 'logic';
  reasonVi: string;
}> = [
  { pattern: /(水|お茶|コーヒー|ジュース|牛乳|酒|ビール|薬)を(食べ|たべ)/, category: 'semantic', reasonVi: 'Chất lỏng hoặc thuốc trong tiếng Nhật phải dùng động từ 飲む, không dùng 食べる.' },
  { pattern: /(本|机|椅子|車|パソコン|テレビ|鉛筆|靴)を(食べ|たべ|飲|の)/, category: 'semantic', reasonVi: 'Đồ vật vô tri không thể là tân ngữ của hành động ăn/uống trong ngữ cảnh thông thường.' },
  { pattern: /(机|椅子|本|ドア|鉛筆|車|山|川)は.{0,12}(分かり|わかり|勉強し|食べ|飲み|考え)/, category: 'semantic', reasonVi: 'Chủ thể vô tri không thể thực hiện hành động nhận thức/ý chí của con người.' },
  { pattern: /(机|椅子|本|鉛筆|水|お茶|パン)が(上手|じょうず|下手|へた)/, category: 'semantic', reasonVi: 'Mẫu ～が上手/下手 chỉ dùng cho kỹ năng, bộ môn hoặc hoạt động con người có thể rèn luyện, không dùng cho đồ vật.' },
  { pattern: /(いいえ|はい|あの|その|この|おはよう|こんにちは|ありがとう)を(確認|食べ|飲み|使い|見)/, category: 'vocabulary', reasonVi: 'Thán từ, lời chào hoặc định từ không thể làm tân ngữ trực tiếp trước trợ từ を.' },
  { pattern: /(運動|仕事|勉強|食事)にある/, category: 'particle', reasonVi: 'Danh từ hành động/sự kiện không đi với trợ từ tồn tại địa điểm にある.' },
  { pattern: /(私|わたし|僕|ぼく|俺|おれ)は.{0,18}(お.{1,4}になり|いらっしゃい|召し上がり|おっしゃい|ご覧になり)/, category: 'semantic', reasonVi: 'Sai kính ngữ: không dùng Tôn kính ngữ (尊敬語) cho hành động của chính bản thân người nói.' },
];

// Detect glaring translation mismatches between Japanese and Vietnamese
function checkTranslationAlignment(sentenceJa: string, meaningVi: string): { passed: boolean; noteVi: string } {
  const ja = (sentenceJa || '').trim();
  const vi = (meaningVi || '').trim();
  if (!vi || vi.length < 4) {
    return { passed: false, noteVi: 'Thiếu bản dịch tiếng Việt hoặc bản dịch quá ngắn.' };
  }
  if (/[\u3040-\u30ff\u4e00-\u9faf]{4,}/.test(vi) && vi.length < 15) {
    return { passed: false, noteVi: 'Bản dịch tiếng Việt còn sót chuỗi tiếng Nhật chưa được dịch.' };
  }
  if (/(TODO|TBD|undefined|null|\[object)/i.test(vi)) {
    return { passed: false, noteVi: 'Bản dịch chứa chuỗi lỗi kỹ thuật.' };
  }
  // Key domain alignment sanity checks (rain vs sunny, eat vs sleep, etc.)
  const viLower = vi.toLowerCase();
  if (/(雨が降|あめがふ)/.test(ja) && /(trời nắng|đi biển|tuyết rơi)/.test(viLower) && !/mưa/.test(viLower)) {
    return { passed: false, noteVi: 'Bản dịch tiếng Việt sai lệch nội dung cốt lõi so với câu tiếng Nhật (tiếng Nhật nói về trời mưa).' };
  }
  if (/(試験|テスト)/.test(ja) && /mưa|bệnh viện|nhà hàng/.test(viLower) && !/(thi|kiểm tra|bài test)/.test(viLower)) {
    return { passed: false, noteVi: 'Bản dịch tiếng Việt không phản ánh đúng nội dung kỳ thi/kiểm tra trong câu tiếng Nhật.' };
  }
  if (/(傘|かさ)/.test(ja) && !/(ô|dù)/.test(viLower) && /(xe đạp|mũ bảo hiểm|điện thoại)/.test(viLower)) {
    return { passed: false, noteVi: 'Bản dịch tiếng Việt dịch sai danh từ cốt lõi (傘 = ô/dù).' };
  }
  return { passed: true, noteVi: 'Bản dịch tiếng Việt truyền tải đúng và tự nhiên ý nghĩa câu tiếng Nhật.' };
}

/**
 * Section 8: 7-Criterion Quality Evaluation Engine (A–G)
 */
export function auditSentenceQuality(input: {
  sentenceJa: string;
  readingKana?: string | null;
  meaningVi: string;
  grammarTitleJa?: string | null;
  grammarMeaningVi?: string | null;
  jlptCode?: string | null;
}): SentenceQualityAuditResult {
  const ja = (input.sentenceJa || '').trim();
  const vi = (input.meaningVi || '').trim();
  const grammarTitle = (input.grammarTitleJa || '').trim();

  if (!ja || ja.length < 3 || !/[\u3040-\u30ff\u4e00-\u9faf]/.test(ja)) {
    return {
      auditVersion: SENTENCE_AUDIT_VERSION,
      status: 'INSUFFICIENT_DATA',
      overallScore: 0,
      criteria: [
        { criterion: 'grammar', code: 'A', labelVi: 'Ngữ pháp', passed: false, score: 0, noteVi: 'Thiếu dữ liệu câu tiếng Nhật hợp lệ.' },
        { criterion: 'vocabulary', code: 'B', labelVi: 'Từ vựng', passed: false, score: 0, noteVi: 'Chưa đủ dữ liệu xác minh.' },
        { criterion: 'semantic', code: 'C', labelVi: 'Ngữ nghĩa', passed: false, score: 0, noteVi: 'Chưa đủ dữ liệu xác minh.' },
        { criterion: 'context', code: 'D', labelVi: 'Hoàn cảnh', passed: false, score: 0, noteVi: 'Chưa đủ dữ liệu xác minh.' },
        { criterion: 'logic', code: 'E', labelVi: 'Logic câu & vế', passed: false, score: 0, noteVi: 'Chưa đủ dữ liệu xác minh.' },
        { criterion: 'naturalness', code: 'F', labelVi: 'Tính tự nhiên', passed: false, score: 0, noteVi: 'Chưa đủ dữ liệu xác minh.' },
        { criterion: 'translation', code: 'G', labelVi: 'Bản dịch tiếng Việt', passed: false, score: 0, noteVi: 'Chưa đủ dữ liệu xác minh.' },
      ],
      interClause: analyzeInterClauseRelation(ja, grammarTitle),
      issuesVi: ['Câu tiếng Nhật trống hoặc không đủ ký tự tiếng Nhật để xác minh.'],
      requiredContextVi: null,
      suggestedFixJa: null,
      suggestedFixVi: null,
    };
  }

  const interClause = analyzeInterClauseRelation(ja, grammarTitle);
  const issuesVi: string[] = [];
  let suggestedFixJa: string | null = null;
  let suggestedFixVi: string | null = null;

  // A. Grammar structure check
  let grammarPassed = true;
  let grammarNote = 'Cấu trúc ngữ pháp và kết thúc câu đầy đủ, chuẩn tiếng Nhật.';
  if (/(。。|\,\,|、、|undefined|null|\[|\])/.test(ja)) {
    grammarPassed = false;
    grammarNote = 'Phát hiện ký tự rác hoặc dấu câu lặp bất thường trong câu.';
    issuesVi.push(grammarNote);
  } else if (/(ので|ながら|ために|てから)[。]?$/.test(ja)) {
    grammarPassed = false;
    grammarNote = 'Câu bị cụt vế sau sau liên từ nối mệnh đề.';
    issuesVi.push(grammarNote);
  } else if (/(なかなかない|ないない|ですです|(?:食べ|飲み|行き|来|し|読み|書き)ますます)/.test(ja)) {
    grammarPassed = false;
    grammarNote = 'Phát hiện lặp đuôi ngữ pháp do ghép chuỗi sai.';
    issuesVi.push(grammarNote);
  }

  // B & C. Vocabulary collocation & Semantic checks
  let vocabPassed = true;
  let vocabNote = 'Kết hợp từ vựng và trợ từ hợp lý.';
  let semanticPassed = true;
  let semanticNote = 'Ý nghĩa câu rõ ràng, đúng bản chất từ vựng và kính ngữ.';

  for (const err of FULL_SENTENCE_SEMANTIC_ERRORS) {
    if (err.pattern.test(ja)) {
      if (err.category === 'vocabulary' || err.category === 'particle') {
        vocabPassed = false;
        vocabNote = err.reasonVi;
      } else {
        semanticPassed = false;
        semanticNote = err.reasonVi;
      }
      issuesVi.push(err.reasonVi);
    }
  }

  // Check duplicate consecutive particles (excluding natural Japanese substrings like までです, でできて, ででき得る)
  const sanitizedForParticleDup = ja
    .replace(/までです/g, 'まで■す')
    .replace(/ででき/g, 'で■き');
  if (/(をを|がが|にに|でで|へへ|ははは)/.test(sanitizedForParticleDup)) {
    vocabPassed = false;
    vocabNote = 'Phát hiện lặp trợ từ bất hợp lệ trong câu.';
    issuesVi.push(vocabNote);
  }

  // D. Context check
  let contextPassed = true;
  let contextNote = 'Phù hợp hoàn cảnh giao tiếp thực tế.';
  let requiredContextVi: string | null = interClause.requiredContextVi;

  if (interClause.needsExtraContext && interClause.requiredContextVi) {
    contextPassed = false;
    contextNote = interClause.requiredContextVi;
    issuesVi.push(interClause.requiredContextVi);
  }

  // E. Logic (including inter-clause logic!)
  let logicPassed = true;
  let logicNote = interClause.isMultiClause
    ? `Quan hệ 2 vế qua 「${interClause.connectorJa}」 hợp lý và dễ hiểu.`
    : 'Cấu trúc logic câu đơn nhất quán.';

  if (interClause.hasContradiction && interClause.contradictionReasonVi) {
    logicPassed = false;
    logicNote = interClause.contradictionReasonVi;
    if (!issuesVi.includes(logicNote)) issuesVi.push(logicNote);

    // Attach suggested fix from matching contradiction rule if available
    for (const r of INTER_CLAUSE_CONTRADICTION_RULES) {
      if (
        r.connectorTypes.includes(interClause.connectorType) &&
        r.clause1Pattern.test(interClause.clause1Ja) &&
        r.clause2Pattern.test(interClause.clause2Ja)
      ) {
        suggestedFixJa = r.suggestedFixJa ?? null;
        suggestedFixVi = r.suggestedFixVi ?? null;
        break;
      }
    }
  }

  // F. Naturalness check
  let naturalPassed = true;
  let naturalNote = 'Cách diễn đạt tự nhiên như tiếng Nhật giao tiếp thực tế.';
  if (!logicPassed || !semanticPassed || !vocabPassed) {
    naturalPassed = false;
    naturalNote = 'Câu không tự nhiên do lỗi kết hợp từ vựng, ngữ nghĩa hoặc logic giữa các vế.';
  } else if (/(仕事をください|運動をください|勉強をください)/.test(ja)) {
    naturalPassed = false;
    naturalNote = 'Không tự nhiên: danh từ hành động không đi với ～をください như đồ vật mua bán.';
    issuesVi.push(naturalNote);
  } else if (interClause.needsExtraContext) {
    naturalPassed = false;
    naturalNote = 'Thiếu ngữ cảnh giải thích nên nghe không tự nhiên khi đứng độc lập.';
  }

  // G. Translation alignment check
  const transCheck = checkTranslationAlignment(ja, vi);
  if (!transCheck.passed) {
    issuesVi.push(transCheck.noteVi);
  }

  const criteria: QualityCriterionScore[] = [
    { criterion: 'grammar', code: 'A', labelVi: 'Ngữ pháp', passed: grammarPassed, score: grammarPassed ? 100 : 25, noteVi: grammarNote },
    { criterion: 'vocabulary', code: 'B', labelVi: 'Từ vựng', passed: vocabPassed, score: vocabPassed ? 100 : 25, noteVi: vocabNote },
    { criterion: 'semantic', code: 'C', labelVi: 'Ngữ nghĩa', passed: semanticPassed, score: semanticPassed ? 100 : 20, noteVi: semanticNote },
    { criterion: 'context', code: 'D', labelVi: 'Hoàn cảnh', passed: contextPassed, score: contextPassed ? 100 : 50, noteVi: contextNote },
    { criterion: 'logic', code: 'E', labelVi: 'Logic câu & vế', passed: logicPassed, score: logicPassed ? 100 : 20, noteVi: logicNote },
    { criterion: 'naturalness', code: 'F', labelVi: 'Tính tự nhiên', passed: naturalPassed, score: naturalPassed ? 100 : 35, noteVi: naturalNote },
    { criterion: 'translation', code: 'G', labelVi: 'Bản dịch tiếng Việt', passed: transCheck.passed, score: transCheck.passed ? 100 : 30, noteVi: transCheck.noteVi },
  ];

  const overallScore = Math.round(criteria.reduce((s, c) => s + c.score, 0) / criteria.length);

  let status: SentenceAuditStatus = 'VERIFIED';
  if (!grammarPassed || !vocabPassed || !semanticPassed || !transCheck.passed) {
    status = 'NEEDS_FIX';
  } else if (interClause.needsExtraContext) {
    status = 'NEEDS_CONTEXT';
  } else if (!logicPassed || !naturalPassed) {
    status = 'NEEDS_FIX';
  }

  return {
    auditVersion: SENTENCE_AUDIT_VERSION,
    status,
    overallScore,
    criteria,
    interClause,
    issuesVi,
    requiredContextVi,
    suggestedFixJa,
    suggestedFixVi,
  };
}

/**
 * Infer real-life context domain of a Japanese sentence (Section 6: 12 real-life contexts)
 */
export function inferSentenceContextDomain(sentenceJa: string, meaningVi = ''): GrammarContextDomain {
  const s = `${sentenceJa} ${meaningVi}`.toLowerCase();
  if (/社長|部長|課長|お客様|いらっしゃい|申し上げ|ご覧|おっしゃ|cấp trên|sếp|giám đốc|khách hàng/.test(s)) return 'boss_keigo';
  if (/病院|熱|風邪|薬|医者|頭が痛|診察|bệnh viện|bác sĩ|uống thuốc|cảm cúm|sốt/.test(s)) return 'hospital';
  if (/レストラン|料理|ラーメン|食べ|飲|コーヒー|お茶|寿司|nhà hàng|quán ăn|món ăn|cà phê/.test(s)) return 'restaurant';
  if (/スーパー|デパート|店|値段|買|安い|高い|円|mua sắm|cửa hàng|siêu thị|giá/.test(s)) return 'shopping';
  if (/電車|駅|バス|地下鉄|空港|飛行機|切符|自転車|tàu điện|nhà ga|xe buýt|sân bay/.test(s)) return 'transport';
  if (/旅行|京都|東京|観光|ホテル|旅館|富士山|du lịch|tham quan|khách sạn/.test(s)) return 'travel';
  if (/学校|大学|先生|授業|試験|テスト|宿題|図書館|trường|đại học|kỳ thi|bài kiểm tra|thư viện/.test(s)) return 'school';
  if (/会社|会議|資料|上司|残業|出張|メール|報告|công ty|cuộc họp|tài liệu|báo cáo/.test(s)) return 'office';
  if (/家族|母|父|兄|姉|弟|妹|家|朝ご飯|晩ご飯|gia đình|bố|mẹ|ở nhà|bữa tối/.test(s)) return 'family';
  if (/友達|友だち|映画|ゲーム|パーティー|遊び|bạn bè|xem phim|đi chơi/.test(s)) return 'friends';
  if (/仕事|アルバイト|スケジュール|準備|予定|công việc|làm thêm|lịch trình/.test(s)) return 'daily_work';
  return 'everyday_life';
}

/**
 * Explain particles used in a Japanese sentence for the 8-field Rich Example format (Section 5)
 */
export function explainParticlesInSentence(sentenceJa: string): string {
  const notes: string[] = [];
  if (sentenceJa.includes('は')) notes.push('「は」 đánh dấu chủ đề của câu');
  if (sentenceJa.includes('が')) notes.push('「が」 đánh dấu chủ ngữ/đối tượng trọng tâm');
  if (sentenceJa.includes('を')) notes.push('「を」 đánh dấu tân ngữ trực tiếp của hành động');
  if (sentenceJa.includes('に')) notes.push('「に」 chỉ thời điểm, đích đến hoặc đối tượng tiếp nhận');
  if (sentenceJa.includes('で')) notes.push('「で」 chỉ địa điểm diễn ra hành động hoặc phương tiện/công cụ');
  if (sentenceJa.includes('へ')) notes.push('「へ」 chỉ phương hướng di chuyển');
  if (sentenceJa.includes('と')) notes.push('「と」 chỉ người cùng thực hiện hoặc trích dẫn/liệt kê');
  if (sentenceJa.includes('の')) notes.push('「の」 nối bổ nghĩa danh từ / sở hữu');
  if (notes.length === 0) return 'Câu sử dụng trực tiếp cấu trúc liên kết ngữ pháp mà không cần thêm trợ từ phụ.';
  return `${notes.slice(0, 4).join('; ')}.`;
}

/**
 * Section 7: Generate at least 3 categorized typical mistakes for any grammar pattern
 */
export function generateCommonMistakesForGrammar(
  grammar: Pick<GrammarItem, 'id' | 'slug' | 'titleJa' | 'meaningVi' | 'jlptCode' | 'patterns' | 'compatibilityRules'>,
  anchorVerifiedSentenceJa?: string
): GrammarCommonMistakeItem[] {
  const title = grammar.titleJa;
  const formula = grammar.patterns?.[0]?.formulaJa ?? title;
  const acceptedTypes = new Set((grammar.compatibilityRules ?? []).map((r) => r.wordTypeCode));
  const correctSample =
    anchorVerifiedSentenceJa ||
    (title.includes('から')
      ? '雨が降っていますから、傘を持って行きます。'
      : title.includes('ので')
        ? '電車が遅れたので、会議に間に合いませんでした。'
        : title.includes('のに')
          ? 'たくさん勉強したのに、試験が難しかったです。'
          : title.includes('ながら')
            ? '音楽を聞きながら、勉強します。'
            : title.includes('たい')
              ? '日本へ行きたいです。'
              : `（Mẫu chuẩn ${title} theo công thức ${formula}）`);

  const mistakes: GrammarCommonMistakeItem[] = [];

  // 1. Clause-connector / Logic mistake if multi-clause grammar, else Structure/Conjugation mistake
  if (/から|ので/.test(title)) {
    mistakes.push({
      wrongSentenceJa: '家へ帰りますから、すぐに出かけます。',
      errorCategory: 'logic',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.logic,
      reasonVi:
        'Hai vế "về nhà" và "ngay lập tức ra ngoài" mâu thuẫn hướng di chuyển nếu không có bối cảnh trung gian (như về nhà lấy đồ quên).',
      correctedSentenceJa: '雨が降っていますから、傘を持って行きます。',
      whyBetterVi:
        'Vế 1 (trời đang mưa) là nguyên nhân trực tiếp, hợp lý dẫn tới vế 2 (mang theo ô) mà người nghe hiểu ngay lập tức.',
    });
  } else if (/のに|けれど|けど|ものの/.test(title)) {
    mistakes.push({
      wrongSentenceJa: '雨が降っているのに、傘を持って行きます。',
      errorCategory: 'logic',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.logic,
      reasonVi:
        'Trời mưa thì mang ô là quan hệ nguyên nhân – kết quả thuận chiều, không phải tương phản để dùng mẫu nghịch tiếp.',
      correctedSentenceJa: '雨が降っているのに、傘を持たずに出かけました。',
      whyBetterVi:
        'Thể hiện rõ sự trái ngược giữa điều kiện (trời mưa) và kết quả ngoài mong đợi (ra ngoài không mang ô).',
    });
  } else if (/ながら/.test(title)) {
    mistakes.push({
      wrongSentenceJa: 'ご飯を食べながら、ご飯を食べます。',
      errorCategory: 'logic',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.logic,
      reasonVi:
        'Hai vế lặp lại cùng một hành động nên không tạo ra hai hành động song song khác nhau (hành động phụ + hành động chính).',
      correctedSentenceJa: '音楽を聞きながら、レポートを書いています。',
      whyBetterVi:
        'Tách rõ hành động phụ làm nền (nghe nhạc) và hành động chính trọng tâm (viết báo cáo).',
    });
  } else if (/ために|ように/.test(title)) {
    mistakes.push({
      wrongSentenceJa: 'よく寝るために、毎日貯金しています。',
      errorCategory: 'logic',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.logic,
      reasonVi:
        'Hành động ở vế 2 (tiết kiệm tiền mỗi ngày) không phải phương tiện hợp lý để đạt mục đích ở vế 1 (ngủ ngon).',
      correctedSentenceJa: 'よく寝るために、夜はコーヒーを飲みません。',
      whyBetterVi:
        'Mục đích (ngủ ngon) gắn trực tiếp với biện pháp thực tế (không uống cà phê buổi tối).',
    });
  } else {
    const hasVerbType = Array.from(acceptedTypes).some((t) => String(t).startsWith('verb_'));
    const wrongFormJa = hasVerbType
      ? `（Sai dạng chia động từ trước ${title} — ví dụ giữ nguyên thể từ điển/ます khi công thức yêu cầu ${formula}）`
      : `（Sai hình thái từ loại đứng trước ${title} — không tuân thủ công thức ${formula}）`;
    mistakes.push({
      wrongSentenceJa: wrongFormJa,
      errorCategory: 'structure',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.structure,
      reasonVi: `Mẫu 「${title}」 yêu cầu chia đúng dạng theo công thức 「${formula}」; ghép trực tiếp nguyên thể sai quy tắc sẽ làm câu sai ngữ pháp.`,
      correctedSentenceJa: correctSample,
      whyBetterVi: `Chia đúng hình thái trước 「${title}」 giúp câu vừa đúng cấu trúc vừa tự nhiên.`,
    });
  }

  // 2. Vocabulary / Semantic collocation mistake
  if (/下手|上手|得意|苦手/.test(title)) {
    mistakes.push({
      wrongSentenceJa: '私は机が下手です。',
      errorCategory: 'semantic',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.semantic,
      reasonVi: '「机」(cái bàn) là đồ vật vô tri, không phải kỹ năng/bộ môn con người có thể giỏi hay kém.',
      correctedSentenceJa: '私は料理が下手です。',
      whyBetterVi: '「料理」(nấu ăn) là kỹ năng thực tế nên kết hợp với が下手です hoàn toàn tự nhiên.',
    });
  } else if (/たい/.test(title)) {
    mistakes.push({
      wrongSentenceJa: '水を食ベたいです。',
      errorCategory: 'vocabulary',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.vocabulary,
      reasonVi: '「水」(nước) là chất lỏng nên phải kết hợp với động từ 飲む, không đi với 食べる.',
      correctedSentenceJa: '冷たい水を飲みたいです。',
      whyBetterVi: 'Kết hợp chuẩn 水を飲む + たいです diễn đạt tự nhiên mong muốn uống nước mát.',
    });
  } else if (/お.+になる|いらっしゃる|召し上がる|おっしゃる/.test(title)) {
    mistakes.push({
      wrongSentenceJa: '私は昨日その本をお読みになりました。',
      errorCategory: 'context',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.context,
      reasonVi: 'Tôn kính ngữ (尊敬語) chỉ dùng để nâng cao hành động của người khác (thầy cô, cấp trên), tuyệt đối không dùng cho bản thân.',
      correctedSentenceJa: '先生は昨日その本をお読みになりました。',
      whyBetterVi: 'Chủ thể là 先生 (thầy/cô) phù hợp hoàn toàn với cấp độ tôn kính ngữ.',
    });
  } else {
    mistakes.push({
      wrongSentenceJa: '机は日本語が分かります。',
      errorCategory: 'semantic',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.semantic,
      reasonVi: 'Ghép chủ thể vô tri (cái bàn) với hành động nhận thức của con người gây sai bản chất ngữ nghĩa dù bề mặt đúng công thức.',
      correctedSentenceJa: correctSample,
      whyBetterVi: 'Chủ thể và đối tượng tương thích thực tế, truyền tải đúng ý nghĩa của mẫu ngữ pháp.',
    });
  }

  // 3. Particle / Context / Naturalness mistake
  if (/に/.test(title) && !/のに|ために|ように/.test(title)) {
    mistakes.push({
      wrongSentenceJa: '運動にある。',
      errorCategory: 'particle',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.particle,
      reasonVi: '「運動」 là danh từ chỉ hoạt động, không phải địa điểm nên không thể kết hợp với trợ từ vị trí tồn tại にある.',
      correctedSentenceJa: '公園にベンチがあります。',
      whyBetterVi: '「公園」 là địa điểm cụ thể nên dùng 公園に…があります đúng chuẩn và tự nhiên.',
    });
  } else if (/ください/.test(title)) {
    mistakes.push({
      wrongSentenceJa: '仕事をください。',
      errorCategory: 'unnatural',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.unnatural,
      reasonVi: 'Dùng ～をください trực tiếp với danh từ trừu tượng như 仕事 nghe máy móc, thiếu tự nhiên trong môi trường công sở Nhật Bản.',
      correctedSentenceJa: '新しいプロジェクトを担当させていただけますか。',
      whyBetterVi: 'Diễn đạt lịch sự, đúng văn hóa giao tiếp công sở khi đề nghị nhận thêm công việc.',
    });
  } else {
    mistakes.push({
      wrongSentenceJa: `（Dùng 「${title}」 trong hoàn cảnh sai sắc thái trang trọng/thân mật hoặc thiếu trợ từ liên kết cần thiết）`,
      errorCategory: 'context',
      errorCategoryLabelVi: MISTAKE_CATEGORY_LABELS_VI.context,
      reasonVi: `Mỗi mẫu ngữ pháp tiếng Nhật (như 「${title}」 — ${grammar.meaningVi}) có mức độ trang trọng và bối cảnh giao tiếp riêng; dùng sai đối tượng nghe sẽ gây thiếu tự nhiên.`,
      correctedSentenceJa: correctSample,
      whyBetterVi: 'Đúng trợ từ, đúng ngữ cảnh giao tiếp thực tế và sắc thái biểu đạt của người Nhật.',
    });
  }

  return mistakes;
}

/**
 * Upgrade an existing verified sentence into the full 8-field GrammarRichExampleItem format (Section 5)
 */
export function buildRichExampleFromExisting(params: {
  sourceSentenceId: number | null;
  sentenceJa: string;
  sentenceHira: string;
  meaningVi: string;
  grammarTitleJa: string;
  grammarMeaningVi: string;
  grammarFormulaJa?: string | null;
  audit: SentenceQualityAuditResult;
  preferredContext?: GrammarContextDomain;
}): GrammarRichExampleItem {
  const realContext = params.preferredContext ?? inferSentenceContextDomain(params.sentenceJa, params.meaningVi);
  const realContextLabelVi = CONTEXT_DOMAIN_LABELS_VI[realContext];
  const interClause = params.audit.interClause;
  const formulaHint = params.grammarFormulaJa ? ` (công thức: ${params.grammarFormulaJa})` : '';

  const vocabExplanation = interClause.isMultiClause
    ? `Kết hợp từ vựng phù hợp ở cả hai vế qua liên từ 「${interClause.connectorJa}」: ${interClause.clause1SummaryVi} → ${interClause.clause2SummaryVi}.`
    : `Từ vựng trong câu tương thích đúng từ loại và ngữ nghĩa với mẫu 「${params.grammarTitleJa}」${formulaHint}.`;

  const naturalnessReason =
    params.audit.status === 'NEEDS_CONTEXT' && params.audit.requiredContextVi
      ? `Hợp lý có điều kiện: ${params.audit.requiredContextVi}`
      : interClause.isMultiClause
        ? `Hai vế liên kết tự nhiên qua 「${interClause.connectorJa}」, không mâu thuẫn logic và người Nhật dùng trực tiếp trong bối cảnh ${realContextLabelVi.toLowerCase()}.`
        : `Đạt đủ 7 tiêu chí chất lượng (A–G), diễn đạt tự nhiên và sát thực tế trong bối cảnh ${realContextLabelVi.toLowerCase()}.`;

  return {
    sentenceJa: params.sentenceJa,
    sentenceHira: params.sentenceHira || params.sentenceJa,
    meaningVi: params.meaningVi,
    grammarSenseUsed: `${params.grammarTitleJa}: ${params.grammarMeaningVi}`,
    vocabExplanation,
    particleExplanation: explainParticlesInSentence(params.sentenceJa),
    realContext,
    realContextLabelVi,
    naturalnessReason,
    sourceSentenceId: params.sourceSentenceId,
    auditStatus: params.audit.status,
    qualityScore: params.audit.overallScore,
  };
}
