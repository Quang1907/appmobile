import { analyzeJapaneseSentenceWithReasoning } from '../reasoning/engine.js';
import type { ErrorAnalysisInput, ErrorAnalysisOutcome, ErrorCategoryCode } from './types.js';

function normalizeCompact(text: string | null | undefined): string {
  return (text ?? '')
    .trim()
    .replace(/[\s　。、！？,.!?]+/g, '')
    .toLowerCase();
}

export interface BuiltInErrorPatternDef {
  code: string;
  categoryCode: ErrorCategoryCode;
  clusterTitleVi: string;
  errorSubtype: string;
  rootCauseVi: string;
  recommendedLessonVi: string;
  relatedPatterns: string[];
  severity: 'low' | 'medium' | 'high';
}

export const BUILTIN_ERROR_PATTERNS: Record<string, BuiltInErrorPatternDef> = {
  GRAMMAR_CONFUSION_TARA_ATODE: {
    code: 'GRAMMAR_CONFUSION_TARA_ATODE',
    categoryCode: 'grammar',
    clusterTitleVi: 'Nhầm lẫn ～たら và ～たあとで',
    errorSubtype: 'grammar_condition_vs_sequence',
    rootCauseVi:
      'Chưa phân biệt rõ sắc thái điều kiện/giả định (～たら) với trình tự thời gian sau khi xong việc (～たあとで / ～てから).',
    recommendedLessonVi: 'Ôn đối chiếu: ～たら (điều kiện/khi xong) vs ～たあとで (sau khi) & ～てから',
    relatedPatterns: ['～たら', '～たあとで', '～てから'],
    severity: 'high',
  },
  GRAMMAR_CONFUSION_MADE_TARA: {
    code: 'GRAMMAR_CONFUSION_MADE_TARA',
    categoryCode: 'grammar',
    clusterTitleVi: 'Nhầm giới hạn thời gian まで với điều kiện たら',
    errorSubtype: 'grammar_limit_vs_condition',
    rootCauseVi:
      'Dùng まで (cho đến khi) thay cho mệnh đề điều kiện たら (nếu/khi hết thì...) do ảnh hưởng dịch trực tiếp từ tiếng Việt.',
    recommendedLessonVi: 'Ôn phân biệt: ～まで (mốc kết thúc hành động liên tục) vs ～たら (khi xảy ra thì làm)',
    relatedPatterns: ['～まで', '～たら', '～なくなったら'],
    severity: 'high',
  },
  PARTICLE_NI_DE: {
    code: 'PARTICLE_NI_DE',
    categoryCode: 'particle',
    clusterTitleVi: 'Nhầm trợ từ に và で',
    errorSubtype: 'particle_location_ni_de',
    rootCauseVi:
      'Chưa phân biệt rõ に (điểm tồn tại います/あります, đích đến) với で (nơi diễn ra hành động, phương tiện/công cụ).',
    recommendedLessonVi: 'Bài tập chuyên sâu trợ từ địa điểm & phương tiện: に vs で',
    relatedPatterns: ['に', 'で'],
    severity: 'high',
  },
  PARTICLE_WA_GA: {
    code: 'PARTICLE_WA_GA',
    categoryCode: 'particle',
    clusterTitleVi: 'Nhầm trợ từ chủ đề は và chủ ngữ が',
    errorSubtype: 'particle_topic_subject_wa_ga',
    rootCauseVi:
      'Nhầm vai trò chủ đề đã biết/đối chiếu (は) với chủ thể mới/nhấn mạnh/trạng thái tự động từ (が).',
    recommendedLessonVi: 'Ôn chuyên sâu: Phân biệt trợ từ は và が trong câu miêu tả & tự động từ',
    relatedPatterns: ['は', 'が'],
    severity: 'medium',
  },
  PARTICLE_WO_GA: {
    code: 'PARTICLE_WO_GA',
    categoryCode: 'particle',
    clusterTitleVi: 'Nhầm trợ từ tân ngữ を và đối tượng が',
    errorSubtype: 'particle_object_wo_ga',
    rootCauseVi:
      'Dùng を với tính từ cảm xúc/năng lực (好き・上手・わかる・できる) hoặc tự động từ vốn yêu cầu trợ từ が.',
    recommendedLessonVi: 'Ôn chuyên sâu: Trợ từ が đi với 好き/嫌い/わかる/できる & Tự động từ',
    relatedPatterns: ['を', 'が'],
    severity: 'high',
  },
  CONJ_VERB_GROUP_1_2: {
    code: 'CONJ_VERB_GROUP_1_2',
    categoryCode: 'conjugation',
    clusterTitleVi: 'Nhầm nhóm động từ 1 (五段) và nhóm 2 (一段)',
    errorSubtype: 'verb_group_confusion',
    rootCauseVi:
      'Nhầm động từ đuôi る thuộc nhóm 1 (như 帰る・入る・走る・切る) sang quy tắc bỏ る của nhóm 2 hoặc ngược lại.',
    recommendedLessonVi: 'Ôn quy tắc phân biệt Động từ Nhóm 1 (Godan) vs Nhóm 2 (Ichidan) & ngoại lệ đuôi る',
    relatedPatterns: ['五段動詞', '一段動詞'],
    severity: 'high',
  },
  CONJ_TA_FORM: {
    code: 'CONJ_TA_FORM',
    categoryCode: 'conjugation',
    clusterTitleVi: 'Chia sai thể た (quá khứ / ～たあとで)',
    errorSubtype: 'conjugation_ta_error',
    rootCauseVi:
      'Chưa vững quy tắc biến âm thể た của động từ nhóm 1 (う・つ・る→った, む・ぶ・ぬ→んだ, く→いた, ぐ→いだ, 行く→行った).',
    recommendedLessonVi: 'Luyện phản xạ chia thể た (Nhóm 1, 2, 3 & ngoại lệ 行く)',
    relatedPatterns: ['体た', '～たあとで', '～たり'],
    severity: 'high',
  },
  CONJ_TE_FORM: {
    code: 'CONJ_TE_FORM',
    categoryCode: 'conjugation',
    clusterTitleVi: 'Chia sai thể て (nối câu / ～てください)',
    errorSubtype: 'conjugation_te_error',
    rootCauseVi:
      'Nhầm biến âm thể て hoặc nhầm quy tắc nối với danh từ / tính từ い (くて) / tính từ な (で).',
    recommendedLessonVi: 'Luyện phản xạ chia thể て cho động từ nhóm 1–3 và tính từ い/な',
    relatedPatterns: ['体て', '～てから', '～てもいい'],
    severity: 'high',
  },
  CONJ_NAI_FORM: {
    code: 'CONJ_NAI_FORM',
    categoryCode: 'conjugation',
    clusterTitleVi: 'Chia sai thể ない (phủ định)',
    errorSubtype: 'conjugation_nai_error',
    rootCauseVi:
      'Quên đổi đuôi う→わない (không phải あない), ある→ない, hoặc bỏ sai đuôi tính từ い→くない.',
    recommendedLessonVi: 'Luyện chia thể ない & cấu trúc ～ないで / ～なければなりません',
    relatedPatterns: ['体ない', '～ないで', '～なければならない'],
    severity: 'medium',
  },
  GRAMMAR_COMBINATION_ERROR: {
    code: 'GRAMMAR_COMBINATION_ERROR',
    categoryCode: 'grammar',
    clusterTitleVi: 'Sai cách kết hợp từ loại vào mẫu ngữ pháp',
    errorSubtype: 'grammar_attachment_error',
    rootCauseVi:
      'Nối sai dạng chia hoặc thiếu trợ từ nối (ví dụ: quên の sau danh từ, giữ だ trước ので/のに, hoặc thiếu đuôi mẫu ngữ pháp).',
    recommendedLessonVi: 'Luyện Ghép Từ Vựng + Ngữ Pháp để nắm chắc quy tắc nối từng loại từ',
    relatedPatterns: ['Nの + ngữ pháp', 'V体 + ngữ pháp'],
    severity: 'high',
  },
  SEMANTIC_MISMATCH: {
    code: 'SEMANTIC_MISMATCH',
    categoryCode: 'sentence',
    clusterTitleVi: 'Bất thường ngữ nghĩa giữa chủ thể và động từ',
    errorSubtype: 'semantic_compatibility_mismatch',
    rootCauseVi:
      'Kết hợp danh từ đồ vật vô tri với động từ hành động/di chuyển có chủ đích (ví dụ: 手袋が行った thay vì 手袋をなくした).',
    recommendedLessonVi: 'Ôn quan hệ Chủ thể – Động từ – Tân ngữ và tự động từ/tha động từ',
    relatedPatterns: ['Tự động từ vs Tha động từ', 'Ngữ nghĩa động từ'],
    severity: 'medium',
  },
  VI_CALQUE: {
    code: 'VI_CALQUE',
    categoryCode: 'sentence',
    clusterTitleVi: 'Dịch từng từ từ tiếng Việt sang tiếng Nhật',
    errorSubtype: 'vietnamese_word_by_word_calque',
    rootCauseVi:
      'Giữ nguyên trật tự từ hoặc lối ghép chữ kiểu tiếng Việt khiến câu tiếng Nhật kém tự nhiên hoặc sai cấu trúc.',
    recommendedLessonVi: 'Luyện viết câu theo mẫu tự nhiên của người Nhật trong Writing Studio',
    relatedPatterns: ['Trật tự câu S-O-V', 'Cách diễn đạt tự nhiên'],
    severity: 'medium',
  },
  VOCAB_READING_CONFUSION: {
    code: 'VOCAB_READING_CONFUSION',
    categoryCode: 'vocabulary',
    clusterTitleVi: 'Nhầm cách đọc Hiragana / âm trường âm / xúc âm',
    errorSubtype: 'vocab_reading_error',
    rootCauseVi:
      'Nhớ nghĩa nhưng nhầm cách đọc từ vựng (thiếu trường âm う/い, nhầm っ nhỏ hoặc âm đục 濁音).',
    recommendedLessonVi: 'Ôn nghe & gõ cách đọc Hiragana chuẩn cho nhóm từ hay nhầm',
    relatedPatterns: ['Trường âm', 'Xúc âm っ', 'Âm đục'],
    severity: 'medium',
  },
  VOCAB_MEANING_FORGOTTEN: {
    code: 'VOCAB_MEANING_FORGOTTEN',
    categoryCode: 'vocabulary',
    clusterTitleVi: 'Quên nghĩa từ vựng hoặc nhầm từ gần nghĩa',
    errorSubtype: 'vocab_meaning_recall_error',
    rootCauseVi:
      'Chưa ghi nhớ vững nghĩa tiếng Việt hoặc nhầm lẫn giữa các từ cùng chủ đề/từ gần nghĩa.',
    recommendedLessonVi: 'Ôn Flashcard kết hợp đặt câu thực tế cho nhóm từ vựng yếu',
    relatedPatterns: ['Flashcard SRS', 'Từ vựng theo ngữ cảnh'],
    severity: 'medium',
  },
  KANJI_STROKE_ORDER: {
    code: 'KANJI_STROKE_ORDER',
    categoryCode: 'kanji',
    clusterTitleVi: 'Sai thứ tự nét hoặc hướng nét chữ Kanji',
    errorSubtype: 'kanji_writing_stroke_error',
    rootCauseVi:
      'Viết ngược hướng nét (phải→trái thay vì trái→phải, dưới→trên) hoặc sai thứ tự bộ thủ theo chuẩn KanjiVG.',
    recommendedLessonVi: 'Luyện viết đè theo mẫu KanjiVG (quy tắc trên→dưới, trái→phải)',
    relatedPatterns: ['KanjiVG Stroke Order', 'Bộ thủ'],
    severity: 'medium',
  },
  KANJI_READING_ON_KUN: {
    code: 'KANJI_READING_ON_KUN',
    categoryCode: 'kanji',
    clusterTitleVi: 'Nhầm âm On/Kun hoặc không nhận diện được Kanji',
    errorSubtype: 'kanji_recognition_reading_error',
    rootCauseVi:
      'Nhầm lẫn chữ Hán gần giống bộ thủ hoặc nhầm âm On (từ ghép) với âm Kun (đứng độc lập).',
    recommendedLessonVi: 'Ôn bộ thủ cấu thành Kanji và từ ghép tiêu biểu',
    relatedPatterns: ['Âm On', 'Âm Kun', 'Bộ thủ'],
    severity: 'medium',
  },
  LISTENING_COMPREHENSION_GAP: {
    code: 'LISTENING_COMPREHENSION_GAP',
    categoryCode: 'listening',
    clusterTitleVi: 'Chưa nghe kịp từ khóa hoặc nhầm âm thanh',
    errorSubtype: 'listening_keyword_miss',
    rootCauseVi:
      'Tốc độ nghe hoặc âm nối khiến bỏ sót trợ từ/từ khóa chính trong câu.',
    recommendedLessonVi: 'Luyện nghe chậm 0.75x kết hợp điền từ vào chỗ trống',
    relatedPatterns: ['Nghe hiểu', 'Điền từ'],
    severity: 'low',
  },
  READING_COMPREHENSION_GAP: {
    code: 'READING_COMPREHENSION_GAP',
    categoryCode: 'reading',
    clusterTitleVi: 'Hiểu nhầm ý chính hoặc chi tiết đoạn văn',
    errorSubtype: 'reading_detail_miss',
    rootCauseVi:
      'Bỏ sót từ nối chuyển ý (しかし・けれども・のに) hoặc phủ định cuối câu khi đọc hiểu.',
    recommendedLessonVi: 'Luyện đọc hiểu JLPT chú ý từ nối & vị ngữ cuối câu',
    relatedPatterns: ['Từ nối', 'Vị ngữ cuối câu'],
    severity: 'low',
  },
  SPEAKING_PRONUNCIATION_GAP: {
    code: 'SPEAKING_PRONUNCIATION_GAP',
    categoryCode: 'speaking',
    clusterTitleVi: 'Phát âm chưa rõ trường âm hoặc ngắt nhịp',
    errorSubtype: 'speaking_articulation_error',
    rootCauseVi:
      'Độ dài trường âm, xúc âm hoặc ngữ điệu câu tiếng Nhật chưa khớp mẫu chuẩn.',
    recommendedLessonVi: 'Nghe lặp lại câu mẫu và luyện nói từng cụm ngắn',
    relatedPatterns: ['Phát âm ja-JP', 'Ngữ điệu'],
    severity: 'low',
  },
  UNDETERMINED_CAUSE: {
    code: 'UNDETERMINED_CAUSE',
    categoryCode: 'vocabulary',
    clusterTitleVi: 'Chưa đủ dữ liệu xác định nguyên nhân gốc',
    errorSubtype: 'undetermined',
    rootCauseVi:
      'Chưa đủ bằng chứng ngữ cảnh để kết luận nguyên nhân gốc cụ thể; hệ thống sẽ tự cập nhật khi có thêm lượt luyện tập.',
    recommendedLessonVi: 'Tiếp tục luyện tập thêm 1–2 lượt để hệ thống gom đủ bằng chứng phân tích.',
    relatedPatterns: [],
    severity: 'low',
  },
};

function buildOutcome(
  patternCode: string,
  input: ErrorAnalysisInput,
  overrides: Partial<ErrorAnalysisOutcome> = {}
): ErrorAnalysisOutcome {
  const def = BUILTIN_ERROR_PATTERNS[patternCode] ?? BUILTIN_ERROR_PATTERNS.UNDETERMINED_CAUSE!;
  const normUser = normalizeCompact(input.userAnswer);
  const normExp = normalizeCompact(input.expectedAnswer);
  const dedupKey = `${def.code}|${input.skillDomain}|${input.knowledgeId ?? 0}|${normUser.slice(0, 48)}|${normExp.slice(0, 48)}`;

  return {
    categoryCode: overrides.categoryCode ?? def.categoryCode,
    rootCauseCode: def.code,
    clusterTitleVi: overrides.clusterTitleVi ?? def.clusterTitleVi,
    errorSubtype: overrides.errorSubtype ?? def.errorSubtype,
    positionInfo: overrides.positionInfo ?? null,
    rootCauseVi: overrides.rootCauseVi ?? def.rootCauseVi,
    explanationVi:
      overrides.explanationVi ??
      input.errorHintVi ??
      `${def.rootCauseVi}${input.expectedAnswer ? ` Đáp án chuẩn: ${input.expectedAnswer}.` : ''}`,
    severity: overrides.severity ?? def.severity,
    confidence: overrides.confidence ?? 0.85,
    isUndetermined: def.code === 'UNDETERMINED_CAUSE',
    relatedPatterns: overrides.relatedPatterns ?? def.relatedPatterns,
    recommendedLessonVi: overrides.recommendedLessonVi ?? def.recommendedLessonVi,
    dedupKey,
  };
}

/**
 * AI Error Detection & Root Cause Analysis Engine (runs both on server and offline).
 * Inspects user answer vs expected answer, mistake metadata, and runs the 6-engine
 * Japanese Language Reasoning Engine on full sentences when applicable.
 */
export function analyzeLearningError(input: ErrorAnalysisInput): ErrorAnalysisOutcome {
  const userText = (input.userAnswer ?? '').trim();
  const expectedText = (input.expectedAnswer ?? '').trim();
  const promptText = (input.promptJa ?? '').trim();
  const combinedHint = `${input.errorHintVi ?? ''} ${input.mistakeType ?? ''} ${input.contextSentence ?? ''}`.toLowerCase();

  // 1. Specific Grammar Confusion: ～たら vs ～たあとで (Mandatory Root Cause Case!)
  const hasTara = /たら/.test(userText) || /たら/.test(promptText) || combinedHint.includes('たら');
  const hasAtode =
    /あとで|後で/.test(expectedText) ||
    /あとで|後で/.test(promptText) ||
    combinedHint.includes('あとで') ||
    combinedHint.includes('tara_atode') ||
    (hasTara && (combinedHint.includes('trình tự') || combinedHint.includes('điều kiện')));
  if (hasTara && hasAtode) {
    return buildOutcome('GRAMMAR_CONFUSION_TARA_ATODE', input, {
      positionInfo: 'Mệnh đề phụ ～たら / ～たあとで',
      confidence: 0.92,
    });
  }

  // 2. Grammar Confusion: まで vs たら
  if (/まで/.test(userText) && (/たら/.test(expectedText) || /ないまで/.test(userText))) {
    return buildOutcome('GRAMMAR_CONFUSION_MADE_TARA', input, {
      positionInfo: 'Liên kết mệnh đề まで → たら',
      confidence: 0.93,
    });
  }

  // 3. Particle Confusions (に/で, は/が, を/が)
  if (
    (userText.includes('に') && expectedText.includes('で')) ||
    (userText.includes('で') && expectedText.includes('に')) ||
    combinedHint.includes('ni_de') ||
    combinedHint.includes('に và で')
  ) {
    return buildOutcome('PARTICLE_NI_DE', input, {
      positionInfo: 'Trợ từ に / で',
      confidence: 0.91,
    });
  }
  if (
    (userText.includes('は') && expectedText.includes('が')) ||
    (userText.includes('が') && expectedText.includes('は')) ||
    combinedHint.includes('wa_ga')
  ) {
    return buildOutcome('PARTICLE_WA_GA', input, {
      positionInfo: 'Trợ từ は / が',
      confidence: 0.88,
    });
  }
  if (
    (userText.includes('を') && expectedText.includes('が')) ||
    (userText.includes('が') && expectedText.includes('を')) ||
    combinedHint.includes('wo_ga')
  ) {
    return buildOutcome('PARTICLE_WO_GA', input, {
      positionInfo: 'Trợ từ を / が',
      confidence: 0.89,
    });
  }

  // 4. Conjugation Root Causes (Group 1 vs 2, ta, te, nai)
  if (input.skillDomain === 'conjugation' || combinedHint.includes('conjugat') || combinedHint.includes('chia thể')) {
    if (combinedHint.includes('group') || combinedHint.includes('nhóm 1') || combinedHint.includes('nhóm 2')) {
      return buildOutcome('CONJ_VERB_GROUP_1_2', input, {
        positionInfo: 'Nhóm động từ (五段 / 一段)',
        confidence: 0.9,
      });
    }
    if (combinedHint.includes('thể た') || combinedHint.includes('ta_form') || /た$|だ$/.test(expectedText)) {
      return buildOutcome('CONJ_TA_FORM', input, {
        positionInfo: 'Đuôi chia thể た',
        confidence: 0.89,
      });
    }
    if (combinedHint.includes('thể て') || combinedHint.includes('te_form') || /て$|で$/.test(expectedText)) {
      return buildOutcome('CONJ_TE_FORM', input, {
        positionInfo: 'Đuôi chia thể て',
        confidence: 0.89,
      });
    }
    if (combinedHint.includes('thể ない') || combinedHint.includes('nai_form') || /ない$/.test(expectedText)) {
      return buildOutcome('CONJ_NAI_FORM', input, {
        positionInfo: 'Đuôi chia thể ない',
        confidence: 0.88,
      });
    }
    return buildOutcome('CONJ_VERB_GROUP_1_2', input, {
      positionInfo: 'Quy tắc biến đổi động từ',
      confidence: 0.78,
    });
  }

  // 5. Full Japanese sentence analysis via existing 6-Engine Japanese Language Reasoning Engine!
  const candidateSentence = userText.length >= 4 && /[\u3040-\u30ff\u4e00-\u9faf]/.test(userText)
    ? userText
    : null;
  if (
    candidateSentence &&
    (input.skillDomain === 'sentence' ||
      input.skillDomain === 'writing' ||
      input.skillDomain === 'grammar' ||
      input.module === 'ai_teacher' ||
      input.module === 'conversation')
  ) {
    const reasoning = analyzeJapaneseSentenceWithReasoning({
      sentence: candidateSentence,
      jlptTarget: input.jlptCode ?? 'N4',
    });

    if (reasoning.verdict === 'SEMANTIC_ERROR' || reasoning.semantics.anomalies.length > 0) {
      return buildOutcome('SEMANTIC_MISMATCH', input, {
        positionInfo: reasoning.semantics.agentOrSubject
          ? `${reasoning.semantics.agentOrSubject} + ${reasoning.semantics.actionPredicate ?? ''}`
          : 'Quan hệ chủ thể – hành động',
        explanationVi: reasoning.explanationVi,
        confidence: Math.max(0.8, reasoning.scores.confidence / 100),
      });
    }
    if (reasoning.naturalness.possibleCalque || reasoning.verdict === 'UNNATURAL') {
      return buildOutcome('VI_CALQUE', input, {
        positionInfo: 'Diễn đạt câu tiếng Nhật',
        explanationVi: reasoning.explanationVi,
        confidence: 0.82,
      });
    }
    if (reasoning.verdict === 'GRAMMAR_ERROR') {
      return buildOutcome('GRAMMAR_COMBINATION_ERROR', input, {
        positionInfo: reasoning.grammar.findings[0]?.messageVi ?? 'Cấu trúc ngữ pháp',
        explanationVi: reasoning.explanationVi,
        confidence: 0.86,
      });
    }
  }

  // 6. Skill-domain specific structured fallbacks (never fabricate when evidence is empty)
  if (input.skillDomain === 'grammar') {
    return buildOutcome('GRAMMAR_COMBINATION_ERROR', input, {
      positionInfo: promptText || 'Mẫu ngữ pháp',
      confidence: userText || expectedText ? 0.82 : 0.65,
    });
  }

  if (input.skillDomain === 'kanji') {
    if (input.competency === 'kanji_writing' || combinedHint.includes('nét') || combinedHint.includes('stroke')) {
      return buildOutcome('KANJI_STROKE_ORDER', input, {
        positionInfo: promptText ? `Nét chữ ${promptText}` : 'Thứ tự nét KanjiVG',
        confidence: 0.88,
      });
    }
    return buildOutcome('KANJI_READING_ON_KUN', input, {
      positionInfo: promptText ? `Chữ Kanji ${promptText}` : 'Nhận diện & âm đọc Kanji',
      confidence: 0.82,
    });
  }

  if (input.skillDomain === 'vocabulary') {
    if (
      input.competency === 'vocab_recall' ||
      (/[\u3040-\u309f]/.test(userText) && /[\u3040-\u309f]/.test(expectedText))
    ) {
      return buildOutcome('VOCAB_READING_CONFUSION', input, {
        positionInfo: promptText || 'Cách đọc Hiragana',
        confidence: 0.84,
      });
    }
    return buildOutcome('VOCAB_MEANING_FORGOTTEN', input, {
      positionInfo: promptText || 'Nghĩa từ vựng',
      confidence: 0.8,
    });
  }

  if (input.skillDomain === 'listening') {
    return buildOutcome('LISTENING_COMPREHENSION_GAP', input, { confidence: 0.78 });
  }
  if (input.skillDomain === 'reading') {
    return buildOutcome('READING_COMPREHENSION_GAP', input, { confidence: 0.78 });
  }
  if (input.skillDomain === 'speaking') {
    return buildOutcome('SPEAKING_PRONUNCIATION_GAP', input, { confidence: 0.78 });
  }

  // Insufficient evidence → explicitly mark undetermined instead of guessing
  return buildOutcome('UNDETERMINED_CAUSE', input, {
    categoryCode: 'vocabulary',
    confidence: 0.35,
  });
}
