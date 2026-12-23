import type { SentenceQualityAuditResult } from '../types/index.js';
import { auditSentenceQuality, inferSentenceContextDomain } from './sentenceQualityAudit.js';

export const AI_VALIDATION_VERSION = 'ai-qc-v1.0.0';
export const AI_PROMPT_VERSION = 'prompt-v1.0.0';

export type AiValidationStatus = 'APPROVED' | 'REJECTED' | 'NEEDS_REVIEW' | 'PENDING' | 'STALE';

export type AiValidationErrorType =
  | 'GRAMMAR'
  | 'VOCABULARY'
  | 'SEMANTIC'
  | 'CONTEXT'
  | 'PARTICLE'
  | 'LOGIC'
  | 'NATURALNESS'
  | 'TRANSLATION'
  | 'HIRAGANA'
  | 'SCHEMA';

export interface AiValidationErrorItem {
  type: AiValidationErrorType;
  description: string;
}

export interface AiValidationScores {
  grammar: number;
  vocabulary: number;
  semantic: number;
  context: number;
  naturalness: number;
  translation: number;
  hiragana: number;
}

export interface AiSentenceValidationPayload {
  sentence_id: string;
  status: 'APPROVED' | 'REJECTED' | 'NEEDS_REVIEW';
  scores: AiValidationScores;
  errors: AiValidationErrorItem[];
  explanation: string;
  suggested_correction: string | null;
  context_requirements: string[];
  confidence: number;
}

/**
 * Deterministic fingerprint input (Section XI):
 * Combines Japanese sentence + Hiragana + Vietnamese translation + Grammar ID + Context + Validation Version
 * so identical sentences under different grammar targets or contexts are evaluated independently.
 */
export function buildSentenceFingerprintSource(params: {
  japaneseSentence: string;
  hiragana: string;
  vietnameseTranslation: string;
  grammarId: number | null;
  contextDomain?: string | null;
  validationVersion?: string;
}): string {
  return [
    params.validationVersion ?? AI_VALIDATION_VERSION,
    String(params.grammarId ?? 0),
    (params.contextDomain ?? 'auto').trim().toLowerCase(),
    (params.japaneseSentence ?? '').trim(),
    (params.hiragana ?? '').trim(),
    (params.vietnameseTranslation ?? '').trim(),
  ].join('||');
}

/**
 * Criterion 9: Hiragana Reading Validation
 * Detects missing Hiragana, un-converted Kanji left in Hiragana, extra/missing する,
 * invalid Latin/broken characters, or extreme reading length mismatch.
 */
export function validateHiraganaReading(
  japaneseSentence: string,
  hiragana: string
): { passed: boolean; score: number; errors: AiValidationErrorItem[] } {
  const ja = (japaneseSentence || '').trim();
  const hira = (hiragana || '').trim();
  const errors: AiValidationErrorItem[] = [];

  if (!hira || hira.length < 2) {
    errors.push({
      type: 'HIRAGANA',
      description: 'Thiếu dữ liệu cách đọc Hiragana cho câu tiếng Nhật.',
    });
    return { passed: false, score: 0, errors };
  }

  // Must not leave CJK Kanji characters unconverted inside the Hiragana reading
  if (/[\u4e00-\u9faf]/.test(hira)) {
    errors.push({
      type: 'HIRAGANA',
      description: 'Chuỗi Hiragana vẫn còn sót chữ Hán (Kanji) chưa được chuyển sang cách đọc kana.',
    });
  }

  // Must not contain Latin romaji letters mixed into Hiragana (unless Japanese sentence itself has ASCII like N3/PC/CD)
  const jaHasAscii = /[A-Za-z]/.test(ja);
  if (!jaHasAscii && /[A-Za-z]{2,}/.test(hira)) {
    errors.push({
      type: 'HIRAGANA',
      description: 'Chuỗi Hiragana chứa ký tự chữ cái Latin không hợp lệ.',
    });
  }

  // Check unauthorized addition or omission of する / します at verb endings
  const jaHasSuru = /(する|します|した|しない|して|される|させる)/.test(ja);
  const hiraHasSuru = /(する|します|した|しない|して|される|させる)/.test(hira);
  if (!jaHasSuru && /(する|します)[。！？]?$/.test(hira) && !/(する|します)[。！？]?$/.test(ja)) {
    errors.push({
      type: 'HIRAGANA',
      description: 'Cách đọc Hiragana tự ý thêm 「する/します」 không có trong câu gốc.',
    });
  } else if (jaHasSuru && !hiraHasSuru && ja.endsWith('する。') && !hira.endsWith('する。')) {
    errors.push({
      type: 'HIRAGANA',
      description: 'Cách đọc Hiragana bị thiếu đuôi 「する」 so với câu tiếng Nhật gốc.',
    });
  }

  // Check extreme length ratio mismatch (e.g. truncated reading or wrong sentence reading)
  const jaCoreLen = ja.replace(/[。、！？「」『』\s]/g, '').length;
  const hiraCoreLen = hira.replace(/[。、！？「」『』\s]/g, '').length;
  if (jaCoreLen >= 6 && (hiraCoreLen < Math.max(3, Math.floor(jaCoreLen * 0.55)) || hiraCoreLen > jaCoreLen * 4.5)) {
    errors.push({
      type: 'HIRAGANA',
      description: 'Độ dài chuỗi Hiragana lệch bất thường so với câu tiếng Nhật gốc (nghi sai cách đọc hoặc cắt cụt).',
    });
  }

  // Check obvious common verb reading errors (e.g. 食べる read as しょくべる, 行く read as こうく)
  if (ja.includes('食べ') && hira.includes('しょくべ')) {
    errors.push({ type: 'HIRAGANA', description: 'Sai cách đọc động từ 「食べる」 (đúng là たべる, không phải しょくべる).' });
  }
  if (ja.includes('行く') && hira.includes('こうく')) {
    errors.push({ type: 'HIRAGANA', description: 'Sai cách đọc động từ 「行く」 (đúng là いく, không phải こうく).' });
  }
  if (ja.includes('今日') && hira.includes('こんにち') && !ja.includes('今日的')) {
    errors.push({ type: 'HIRAGANA', description: 'Sai cách đọc từ ghép 「今日」 trong ngữ cảnh thường ngày (đúng là きょう).' });
  }

  const passed = errors.length === 0;
  return {
    passed,
    score: passed ? 100 : Math.max(15, 100 - errors.length * 45),
    errors,
  };
}

/**
 * Section X: Strict Backend JSON Schema & Consistency Guard
 * Never blindly trusts AI self-reported status or malformed JSON!
 */
export function parseAndVerifyAiValidationJson(
  raw: unknown,
  fallbackSentenceId: string
): { valid: boolean; payload: AiSentenceValidationPayload; schemaErrors: string[] } {
  const schemaErrors: string[] = [];
  let obj: Record<string, unknown> | null = null;

  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      } else {
        schemaErrors.push('AI trả về JSON không phải đối tượng hợp lệ.');
      }
    } catch {
      schemaErrors.push('AI trả về chuỗi JSON sai định dạng (parse error).');
    }
  } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  } else {
    schemaErrors.push('Kết quả AI trống hoặc sai kiểu dữ liệu.');
  }

  if (!obj) {
    return {
      valid: false,
      schemaErrors,
      payload: {
        sentence_id: fallbackSentenceId,
        status: 'NEEDS_REVIEW',
        scores: { grammar: 0, vocabulary: 0, semantic: 0, context: 0, naturalness: 0, translation: 0, hiragana: 0 },
        errors: [{ type: 'SCHEMA', description: schemaErrors.join(' ') }],
        explanation: 'Kết quả AI không hợp lệ về định dạng JSON nên hệ thống từ chối tự động phê duyệt.',
        suggested_correction: null,
        context_requirements: [],
        confidence: 0,
      },
    };
  }

  const rawStatus = String(obj.status ?? '');
  if (!['APPROVED', 'REJECTED', 'NEEDS_REVIEW'].includes(rawStatus)) {
    schemaErrors.push(`Trạng thái "${rawStatus}" không thuộc tập hợp lệ (APPROVED | REJECTED | NEEDS_REVIEW).`);
  }

  const scoresRaw = (obj.scores && typeof obj.scores === 'object' ? obj.scores : null) as Record<string, unknown> | null;
  const requiredScoreKeys: Array<keyof AiValidationScores> = [
    'grammar',
    'vocabulary',
    'semantic',
    'context',
    'naturalness',
    'translation',
    'hiragana',
  ];
  const scores: AiValidationScores = {
    grammar: 0,
    vocabulary: 0,
    semantic: 0,
    context: 0,
    naturalness: 0,
    translation: 0,
    hiragana: 0,
  };

  if (!scoresRaw) {
    schemaErrors.push('Thiếu đối tượng scores.');
  } else {
    for (const k of requiredScoreKeys) {
      const v = Number(scoresRaw[k]);
      if (!Number.isFinite(v) || v < 0 || v > 100) {
        schemaErrors.push(`Điểm scores.${k} không hợp lệ.`);
      } else {
        scores[k] = Math.round(v);
      }
    }
  }

  const errorsList: AiValidationErrorItem[] = Array.isArray(obj.errors)
    ? obj.errors
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .map((e) => ({
          type: (String(e.type ?? 'SEMANTIC').toUpperCase() as AiValidationErrorType) || 'SEMANTIC',
          description: String(e.description ?? '').trim(),
        }))
        .filter((e) => e.description.length > 0)
    : [];

  const explanation = typeof obj.explanation === 'string' && obj.explanation.trim().length > 0
    ? obj.explanation.trim()
    : '';
  if (!explanation) {
    schemaErrors.push('Thiếu trường explanation.');
  }

  const confidence = Number(obj.confidence);
  const safeConfidence = Number.isFinite(confidence) && confidence >= 0 && confidence <= 1 ? confidence : 0.5;
  const contextReqs = Array.isArray(obj.context_requirements) ? obj.context_requirements.map(String) : [];
  const suggestedCorrection =
    typeof obj.suggested_correction === 'string' && obj.suggested_correction.trim().length > 0
      ? obj.suggested_correction.trim()
      : null;

  // Consistency check: NEVER allow APPROVED if any core score < 70, if errors exist, or if schema failed!
  let finalStatus = (['APPROVED', 'REJECTED', 'NEEDS_REVIEW'].includes(rawStatus)
    ? rawStatus
    : 'NEEDS_REVIEW') as 'APPROVED' | 'REJECTED' | 'NEEDS_REVIEW';

  const minScore = Math.min(...Object.values(scores));
  if (schemaErrors.length > 0) {
    finalStatus = 'NEEDS_REVIEW';
    errorsList.push({ type: 'SCHEMA', description: schemaErrors.join(' ') });
  } else if (finalStatus === 'APPROVED' && (minScore < 70 || errorsList.length > 0)) {
    schemaErrors.push('Kết quả AI mâu thuẫn: đánh dấu APPROVED nhưng có lỗi hoặc điểm tiêu chí dưới 70.');
    finalStatus = minScore < 50 ? 'REJECTED' : 'NEEDS_REVIEW';
    errorsList.push({ type: 'SCHEMA', description: 'Kết quả AI mâu thuẫn giữa điểm số và trạng thái APPROVED.' });
  }

  return {
    valid: schemaErrors.length === 0,
    schemaErrors,
    payload: {
      sentence_id: String(obj.sentence_id ?? fallbackSentenceId),
      status: finalStatus,
      scores,
      errors: errorsList,
      explanation: explanation || 'Cần rà soát lại vì thiếu giải thích hợp lệ từ AI.',
      suggested_correction: suggestedCorrection,
      context_requirements: contextReqs,
      confidence: safeConfidence,
    },
  };
}

/**
 * Full 9-Criterion Deterministic + Guardrail Sentence Validation Engine (Section III & X)
 */
export function validateSentenceNineCriteria(input: {
  sentenceId: string | number;
  japaneseSentence: string;
  hiragana: string;
  vietnameseTranslation: string;
  grammarTitleJa?: string | null;
  grammarMeaningVi?: string | null;
  jlptCode?: string | null;
}): {
  payload: AiSentenceValidationPayload;
  audit: SentenceQualityAuditResult;
  contextDomain: string;
} {
  const sid = String(input.sentenceId);
  const audit = auditSentenceQuality({
    sentenceJa: input.japaneseSentence,
    readingKana: input.hiragana,
    meaningVi: input.vietnameseTranslation,
    grammarTitleJa: input.grammarTitleJa,
    grammarMeaningVi: input.grammarMeaningVi,
    jlptCode: input.jlptCode,
  });

  const hiraCheck = validateHiraganaReading(input.japaneseSentence, input.hiragana);
  const contextDomain = inferSentenceContextDomain(input.japaneseSentence, input.vietnameseTranslation);

  const byCode = new Map(audit.criteria.map((c) => [c.code, c]));
  const scores: AiValidationScores = {
    grammar: byCode.get('A')?.score ?? 0,
    vocabulary: byCode.get('B')?.score ?? 0,
    semantic: Math.min(byCode.get('C')?.score ?? 0, byCode.get('E')?.score ?? 0),
    context: byCode.get('D')?.score ?? 0,
    naturalness: byCode.get('F')?.score ?? 0,
    translation: byCode.get('G')?.score ?? 0,
    hiragana: hiraCheck.score,
  };

  const errors: AiValidationErrorItem[] = [];
  if (!byCode.get('A')?.passed) errors.push({ type: 'GRAMMAR', description: byCode.get('A')?.noteVi ?? 'Lỗi ngữ pháp.' });
  if (!byCode.get('B')?.passed) errors.push({ type: 'VOCABULARY', description: byCode.get('B')?.noteVi ?? 'Lỗi từ vựng / trợ từ.' });
  if (!byCode.get('C')?.passed) errors.push({ type: 'SEMANTIC', description: byCode.get('C')?.noteVi ?? 'Lỗi ngữ nghĩa.' });
  if (!byCode.get('E')?.passed) errors.push({ type: 'LOGIC', description: byCode.get('E')?.noteVi ?? 'Lỗi logic giữa các vế câu.' });
  if (!byCode.get('D')?.passed) errors.push({ type: 'CONTEXT', description: byCode.get('D')?.noteVi ?? 'Thiếu ngữ cảnh phù hợp.' });
  if (!byCode.get('F')?.passed && errors.length === 0) {
    errors.push({ type: 'NATURALNESS', description: byCode.get('F')?.noteVi ?? 'Diễn đạt thiếu tự nhiên.' });
  }
  if (!byCode.get('G')?.passed) errors.push({ type: 'TRANSLATION', description: byCode.get('G')?.noteVi ?? 'Lỗi bản dịch tiếng Việt.' });
  errors.push(...hiraCheck.errors);

  const contextRequirements: string[] = [];
  if (audit.requiredContextVi) contextRequirements.push(audit.requiredContextVi);

  let status: 'APPROVED' | 'REJECTED' | 'NEEDS_REVIEW' = 'APPROVED';
  if (audit.status === 'INSUFFICIENT_DATA') {
    status = 'NEEDS_REVIEW';
  } else if (audit.status === 'NEEDS_CONTEXT') {
    // Section XIII #4 & #14: Context-dependent sentences are marked NEEDS_REVIEW (with context_requirements), NOT blindly REJECTED!
    status = 'NEEDS_REVIEW';
  } else if (audit.status === 'NEEDS_FIX' || !hiraCheck.passed) {
    status = 'REJECTED';
  }

  const explanation =
    status === 'APPROVED'
      ? 'Câu đạt chuẩn toàn bộ 9 tiêu chí: đúng ngữ pháp, từ vựng, ngữ nghĩa, trợ từ, logic nối vế, hoàn cảnh, tự nhiên, dịch nghĩa và cách đọc Hiragana.'
      : status === 'NEEDS_REVIEW'
        ? audit.requiredContextVi || 'Câu cần bổ sung ngữ cảnh cụ thể hoặc rà soát thêm trước khi xuất bản chính thức.'
        : errors.map((e) => e.description).join(' ');

  const confidence =
    status === 'APPROVED' ? 0.96 : status === 'REJECTED' ? 0.94 : 0.78;

  const verified = parseAndVerifyAiValidationJson(
    {
      sentence_id: sid,
      status,
      scores,
      errors,
      explanation,
      suggested_correction: audit.suggestedFixJa,
      context_requirements: contextRequirements,
      confidence,
    },
    sid
  );

  return {
    payload: verified.payload,
    audit,
    contextDomain,
  };
}
