import type {
  GrammarCompatibilityRule,
  GrammarItem,
  VocabularyItem,
} from "../../types/index.js";
import { conjugateWord } from "../conjugation.js";
import { katakanaToHiragana, normalizeJapaneseInput } from "../kanaRomaji.js";
import {
  type ComponentValidationDetail,
  type CompositionToken,
  type CompositionValidationStatus,
  DEGREE_MODIFIERS,
  LEADING_PARTICLE_RE,
  stripInlineFuriganaAndPunct,
  toCommonKana,
} from "./core.js";
import {
  type GrammarVariantSpec,
  type MultiSlotTemplate,
  detectMultiSlotTemplate,
  parseGrammarStructure,
} from "./rules.js";

export interface ParsedCompositionResult {
  status: CompositionValidationStatus;
  isValid: boolean;
  normalizedInput: string;
  tokens: CompositionToken[];
  matchedVariant: GrammarVariantSpec | null;
  detectedParticle: string | null;
  missingParts: string[];
  suggestedFixJa: string | null;
  vocabularyValidation: ComponentValidationDetail;
  particleValidation: ComponentValidationDetail;
  grammarValidation: ComponentValidationDetail;
  diagnosticVi: string;
}


/**
 * Parses and evaluates a learner's Japanese input against a StructuredGrammarSpec + VocabularyItem.
 * Supports Kanji, Hiragana, inline Furigana, extended context sentences, degree modifiers,
 * and all valid grammar branches/variants — returning token-level structural breakdown.
 */
export function parseAndEvaluateComposition(params: {
  grammar: GrammarItem;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  userInput: string;
}): ParsedCompositionResult {
  const { grammar, rule, vocabulary, userInput } = params;
  const spec = parseGrammarStructure(grammar, rule);
  const cleaned = stripInlineFuriganaAndPunct(userInput || '');
  const normInput = normalizeJapaneseInput(katakanaToHiragana(cleaned));

  if (!normInput) {
    return {
      status: 'INCORRECT',
      isValid: false,
      normalizedInput: '',
      tokens: [],
      matchedVariant: null,
      detectedParticle: null,
      missingParts: ['vocabulary', 'grammar_core'],
      suggestedFixJa: null,
      vocabularyValidation: { passed: false, detailVi: 'Từ vựng: Chưa nhập.' },
      particleValidation: { passed: !spec.particle_slot, expected: spec.particle_slot, found: null, detailVi: spec.particle_slot ? `Trợ từ: Yêu cầu "${spec.particle_slot}".` : 'Trợ từ: Không bắt buộc.' },
      grammarValidation: { passed: false, expected: spec.grammar_core, found: null, detailVi: 'Ngữ pháp: Chưa nhập.' },
      diagnosticVi: 'Bạn chưa nhập câu trả lời.',
    };
  }

  const conj = conjugateWord(
    {
      id: vocabulary.id,
      kanji: vocabulary.kanji,
      hiragana: vocabulary.hiragana,
      wordTypeCode: vocabulary.wordTypeCode,
      verbGroupCode: vocabulary.verbGroupCode,
      transitivity: vocabulary.transitivity,
    },
    rule.requiredConjugation
  );

  // Build candidate vocabulary surfaces (Kanji conjugated, Kana conjugated, raw Kanji, raw Hiragana)
  const vocabCandidates = Array.from(
    new Set(
      [
        conj.conjugatedKanji,
        conj.conjugatedKana,
        vocabulary.kanji || '',
        vocabulary.hiragana,
      ]
        .map((s) => normalizeJapaneseInput(katakanaToHiragana(s)))
        .filter(Boolean)
    )
  ).sort((a, b) => b.length - a.length);

  // 1. Locate vocabulary_slot boundary inside the input (supports context prefix like 私は...)
  let vocabStart = -1;
  let vocabSurface = '';
  for (const cand of vocabCandidates) {
    const pos = normInput.indexOf(cand);
    if (pos >= 0) {
      vocabStart = pos;
      vocabSurface = cand;
      break;
    }
  }

  if (vocabStart < 0) {
    return {
      status: 'INCORRECT',
      isValid: false,
      normalizedInput: normInput,
      tokens: [],
      matchedVariant: null,
      detectedParticle: null,
      missingParts: ['vocabulary'],
      suggestedFixJa: null,
      vocabularyValidation: { passed: false, expected: vocabulary.kanji || vocabulary.hiragana, found: null, detailVi: `Từ vựng: Không tìm thấy "${vocabulary.kanji || vocabulary.hiragana}".` },
      particleValidation: { passed: !spec.particle_slot, expected: spec.particle_slot, found: null, detailVi: spec.particle_slot ? `Trợ từ: Yêu cầu "${spec.particle_slot}".` : 'Trợ từ: Không bắt buộc.' },
      grammarValidation: { passed: false, expected: spec.grammar_core, found: null, detailVi: 'Ngữ pháp: Chưa xác định.' },
      diagnosticVi: `Không tìm thấy từ vựng "${vocabulary.kanji || vocabulary.hiragana}" (${vocabulary.hiragana}) trong câu bạn nhập.`,
    };
  }

  const vocabEnd = vocabStart + vocabSurface.length;
  const contextPrefix = normInput.slice(0, vocabStart);
  const afterVocab = normInput.slice(vocabEnd);

  const tokens: CompositionToken[] = [];
  if (contextPrefix) {
    tokens.push({
      surface: contextPrefix,
      role: 'context_prefix',
      labelVi: 'Ngữ cảnh / Chủ ngữ mở rộng',
      start: 0,
      end: vocabStart,
    });
  }
  tokens.push({
    surface: vocabSurface,
    role: 'vocabulary',
    labelVi: `Từ vựng (${vocabulary.wordTypeCode})`,
    start: vocabStart,
    end: vocabEnd,
  });

  // 2. Check particle_slot STRICTLY if required by the grammar structure
  let cursor = vocabEnd;
  let rem = afterVocab;
  let detectedParticle: string | null = null;
  let missingRequiredParticle = false;

  if (spec.particle_slot) {
    if (rem.startsWith(spec.particle_slot)) {
      detectedParticle = spec.particle_slot;
      tokens.push({
        surface: spec.particle_slot,
        role: 'particle',
        labelVi: `Trợ từ bắt buộc "${spec.particle_slot}"`,
        start: cursor,
        end: cursor + spec.particle_slot.length,
      });
      cursor += spec.particle_slot.length;
      rem = rem.slice(spec.particle_slot.length);
    } else {
      const wrongP = rem.match(LEADING_PARTICLE_RE);
      if (wrongP) {
        return {
          status: 'INCORRECT',
          isValid: false,
          normalizedInput: normInput,
          tokens,
          matchedVariant: null,
          detectedParticle: wrongP[1]!,
          missingParts: [`particle:${spec.particle_slot}`],
          suggestedFixJa: `${contextPrefix}${vocabSurface}${spec.particle_slot}${rem.slice(wrongP[1]!.length)}`,
          vocabularyValidation: { passed: true, expected: vocabSurface, found: vocabSurface, detailVi: `Từ vựng: ${vocabSurface} – Đúng.` },
          particleValidation: { passed: false, expected: spec.particle_slot, found: wrongP[1]!, detailVi: `Trợ từ: Sai ("${wrongP[1]!}" → phải dùng "${spec.particle_slot}").` },
          grammarValidation: { passed: false, expected: spec.grammar_core, found: rem.slice(wrongP[1]!.length), detailVi: 'Ngữ pháp: Sai trợ từ kết nối.' },
          diagnosticVi: `Sai trợ từ: bạn dùng "${wrongP[1]!}", nhưng cấu trúc "${grammar.titleJa}" yêu cầu trợ từ "${spec.particle_slot}".`,
        };
      }
      // Particle is MISSING! Do NOT allow returning CORRECT!
      missingRequiredParticle = true;
    }
  }

  // 3. Check optional degree/negation modifier between particle and grammar_core (e.g. あまり, とても)
  for (const mod of DEGREE_MODIFIERS) {
    const nMod = normalizeJapaneseInput(katakanaToHiragana(mod));
    if (rem.startsWith(nMod) && rem.length > nMod.length) {
      tokens.push({
        surface: nMod,
        role: 'modifier',
        labelVi: `Phó từ bổ nghĩa "${mod}"`,
        start: cursor,
        end: cursor + nMod.length,
      });
      cursor += nMod.length;
      rem = rem.slice(nMod.length);
      break;
    }
  }

  // If nothing remains after vocab (+ particle), it's PARTIALLY_CORRECT (missing grammar_core)
  if (!rem) {
    return {
      status: 'PARTIALLY_CORRECT',
      isValid: false,
      normalizedInput: normInput,
      tokens,
      matchedVariant: null,
      detectedParticle,
      missingParts: missingRequiredParticle
        ? [`particle:${spec.particle_slot}`, 'grammar_core']
        : ['grammar_core'],
      suggestedFixJa: `${contextPrefix}${vocabSurface}${spec.particle_slot || ''}${spec.grammar_core}`,
      vocabularyValidation: { passed: true, expected: vocabSurface, found: vocabSurface, detailVi: `Từ vựng: ${vocabSurface} – Đúng.` },
      particleValidation: {
        passed: !missingRequiredParticle,
        expected: spec.particle_slot,
        found: detectedParticle,
        detailVi: missingRequiredParticle
          ? `Trợ từ: Thiếu "${spec.particle_slot}".`
          : spec.particle_slot
            ? `Trợ từ: "${detectedParticle}" – Đúng.`
            : 'Trợ từ: Không bắt buộc.',
      },
      grammarValidation: { passed: false, expected: spec.grammar_core, found: null, detailVi: `Ngữ pháp: Thiếu "${spec.grammar_core}".` },
      diagnosticVi: `Bạn đã nhập đúng từ vựng${detectedParticle ? ` và trợ từ "${detectedParticle}"` : ''}, nhưng còn thiếu thành phần ngữ pháp "${spec.grammar_core}".`,
    };
  }

  // 4. Match against all structured grammar_variants (both Kanji and Kana forms)
  for (const v of spec.grammar_variants) {
    // If particle was already consumed in step 2 OR is missing, compare against core + ending;
    // otherwise (when grammar has no global particle_slot, e.g. んです/のです), compare fullSuffix.
    const useFull = !detectedParticle && !missingRequiredParticle;
    const targetKanji = normalizeJapaneseInput(
      katakanaToHiragana(useFull ? v.fullSuffixJa : `${v.coreJa}${v.endingJa}`)
    );
    const targetKana = normalizeJapaneseInput(
      katakanaToHiragana(useFull ? v.fullSuffixKana : `${v.coreKana}${v.endingJa}`)
    );

    const matchedSurface =
      targetKanji && rem.startsWith(targetKanji)
        ? targetKanji
        : targetKana && rem.startsWith(targetKana)
          ? targetKana
          : null;

    if (matchedSurface) {
      const coreSurface =
        v.endingJa && matchedSurface.endsWith(v.endingJa)
          ? matchedSurface.slice(0, -v.endingJa.length)
          : matchedSurface;

      if (coreSurface) {
        tokens.push({
          surface: coreSurface,
          role: 'grammar_core',
          labelVi: `Thành phần ngữ pháp (${grammar.titleJa})`,
          start: cursor,
          end: cursor + coreSurface.length,
        });
        cursor += coreSurface.length;
      }
      if (v.endingJa) {
        tokens.push({
          surface: v.endingJa,
          role: 'politeness_ending',
          labelVi:
            v.politeness === 'polite'
              ? `Đuôi lịch sự (${v.polarity})`
              : `Đuôi thể ngắn (${v.polarity})`,
          start: cursor,
          end: cursor + v.endingJa.length,
        });
        cursor += v.endingJa.length;
      }

      const trailing = rem.slice(matchedSurface.length);
      if (trailing) {
        tokens.push({
          surface: trailing,
          role: 'context_suffix',
          labelVi: 'Mở rộng vế sau',
          start: cursor,
          end: cursor + trailing.length,
        });
      }

      // STRICT STRUCTURAL VALIDATION: Missing required particle -> NEVER CORRECT!
      if (missingRequiredParticle && spec.particle_slot) {
        const fixJa = `${contextPrefix}${vocabSurface}${spec.particle_slot}${v.coreJa}${v.endingJa}${trailing}`;
        return {
          status: 'PARTIALLY_CORRECT',
          isValid: false,
          normalizedInput: normInput,
          tokens,
          matchedVariant: v,
          detectedParticle: null,
          missingParts: [`particle:${spec.particle_slot}`],
          suggestedFixJa: fixJa,
          vocabularyValidation: { passed: true, expected: vocabSurface, found: vocabSurface, detailVi: `Từ vựng: ${vocabSurface} – Đúng.` },
          particleValidation: { passed: false, expected: spec.particle_slot, found: null, detailVi: `Trợ từ: Thiếu trợ từ bắt buộc "${spec.particle_slot}".` },
          grammarValidation: { passed: true, expected: `${v.coreJa}${v.endingJa}`, found: matchedSurface, detailVi: `Ngữ pháp: ${matchedSurface} – Nhận diện được.` },
          diagnosticVi: `Chưa hoàn chỉnh: Từ vựng "${vocabSurface}" đúng và nhận diện được ngữ pháp "${matchedSurface}", nhưng THIẾU trợ từ bắt buộc "${spec.particle_slot}". Gợi ý sửa: ${fixJa}。`,
        };
      }

      return {
        status: 'CORRECT',
        isValid: true,
        normalizedInput: normInput,
        tokens,
        matchedVariant: v,
        detectedParticle,
        missingParts: [],
        suggestedFixJa: null,
        vocabularyValidation: { passed: true, expected: vocabSurface, found: vocabSurface, detailVi: `Từ vựng: ${vocabSurface} – Đúng.` },
        particleValidation: {
          passed: true,
          expected: spec.particle_slot,
          found: detectedParticle,
          detailVi: spec.particle_slot ? `Trợ từ: "${detectedParticle}" – Đúng.` : 'Trợ từ: Không bắt buộc.',
        },
        grammarValidation: { passed: true, expected: `${v.coreJa}${v.endingJa}`, found: matchedSurface, detailVi: `Ngữ pháp: ${matchedSurface} – Đúng.` },
        diagnosticVi: `Chính xác! Đã nhận diện từ vựng "${vocabSurface}"${detectedParticle ? ` + trợ từ "${detectedParticle}"` : ''} + mẫu "${v.coreJa}${v.endingJa}".`,
      };
    }
  }

  return {
    status: detectedParticle ? 'PARTIALLY_CORRECT' : 'INCORRECT',
    isValid: false,
    normalizedInput: normInput,
    tokens,
    matchedVariant: null,
    detectedParticle,
    missingParts: missingRequiredParticle
      ? [`particle:${spec.particle_slot}`, 'grammar_core']
      : ['grammar_core'],
    suggestedFixJa: `${contextPrefix}${vocabSurface}${spec.particle_slot || ''}${spec.grammar_core}`,
    vocabularyValidation: { passed: true, expected: vocabSurface, found: vocabSurface, detailVi: `Từ vựng: ${vocabSurface} – Đúng.` },
    particleValidation: {
      passed: !missingRequiredParticle,
      expected: spec.particle_slot,
      found: detectedParticle,
      detailVi: missingRequiredParticle
        ? `Trợ từ: Thiếu "${spec.particle_slot}".`
        : spec.particle_slot
          ? `Trợ từ: "${detectedParticle}" – Đúng.`
          : 'Trợ từ: Không bắt buộc.',
    },
    grammarValidation: { passed: false, expected: spec.grammar_core, found: rem, detailVi: `Ngữ pháp: "${rem}" chưa khớp "${grammar.titleJa}".` },
    diagnosticVi: `Chưa khớp mẫu ngữ pháp "${grammar.titleJa}". Phần sau từ vựng "${rem}" chưa đúng cấu trúc.`,
  };
}

// ============================================================================
// MULTI-SLOT JAPANESE GRAMMAR PARSING ENGINE (N1 + CONNECTOR + N2 + ENDING)
// ============================================================================


export interface MultiSlotParseResult {
  status: CompositionValidationStatus;
  resultCategory:
    | 'FULL_SENTENCE_CORRECT'
    | 'GRAMMAR_PHRASE_CORRECT'
    | 'PARTIALLY_CORRECT'
    | 'INCORRECT';
  isValid: boolean;
  user_input: string;
  matched_grammar_phrase: string;
  slot_values: Record<string, string>;
  grammar_connectors: string[];
  sentence_predicate: string;
  full_sentence: string;
  normalized_sentence: string;
  missingParts: string[];
  diagnosticVi: string;
  breakdownVi: Array<{ segment: string; roleVi: string }>;
}


export function evaluateMultiSlotComposition(params: {
  grammar: GrammarItem;
  vocabulary: VocabularyItem;
  userInput: string;
}): MultiSlotParseResult | null {
  const { grammar, vocabulary, userInput } = params;
  const tpl = detectMultiSlotTemplate(grammar.titleJa);
  if (!tpl) return null;

  const raw = (userInput || '').trim();
  const cleaned = stripInlineFuriganaAndPunct(raw);
  const norm = normalizeJapaneseInput(katakanaToHiragana(cleaned));

  const n1Candidates = Array.from(
    new Set(
      [vocabulary.kanji || '', vocabulary.hiragana]
        .map((s) => normalizeJapaneseInput(katakanaToHiragana(s)))
        .filter(Boolean)
    )
  ).sort((a, b) => b.length - a.length);

  let n1Pos = -1;
  let n1Surface = '';
  for (const c of n1Candidates) {
    const idx = norm.indexOf(c);
    if (idx >= 0) {
      n1Pos = idx;
      n1Surface = c;
      break;
    }
  }

  if (n1Pos < 0) {
    return {
      status: 'INCORRECT',
      resultCategory: 'INCORRECT',
      isValid: false,
      user_input: raw,
      matched_grammar_phrase: '',
      slot_values: {},
      grammar_connectors: [],
      sentence_predicate: '',
      full_sentence: norm,
      normalized_sentence: norm,
      missingParts: ['N1'],
      diagnosticVi: `Không tìm thấy danh từ N1 "${vocabulary.kanji || vocabulary.hiragana}" (${vocabulary.hiragana}) trong câu bạn nhập.`,
      breakdownVi: [],
    };
  }

  const afterN1Raw = norm.slice(n1Pos + n1Surface.length);
  // Support nominalized verb clauses (e.g. 本を読むのやら、映画を見るのやら) where の/こと precedes connector
  const nominalizerMatch =
    vocabulary.wordTypeCode.startsWith('verb') &&
    (afterN1Raw.startsWith(`の${tpl.connector}`) || afterN1Raw.startsWith(`こと${tpl.connector}`))
      ? afterN1Raw.startsWith(`の${tpl.connector}`)
        ? 'の'
        : 'こと'
      : '';
  const slot1FullSurface = nominalizerMatch
    ? `${norm.slice(0, n1Pos + n1Surface.length)}${nominalizerMatch}`
    : n1Surface;
  const afterN1 = nominalizerMatch ? afterN1Raw.slice(nominalizerMatch.length) : afterN1Raw;

  // 1. STRICT connector check (e.g. や vs と!)
  if (!afterN1.startsWith(tpl.connector)) {
    const wrongConn = afterN1.match(/^(と|や|も|か|から|まで|より|は|が|を|に|で)/);
    if (wrongConn) {
      const extraNote =
        tpl.connector === 'や' && wrongConn[1] === 'と'
          ? ' ("や" dùng để liệt kê ví dụ tiêu biểu còn nữa, khác với "と" liệt kê đầy đủ).'
          : '';
      return {
        status: 'INCORRECT',
        resultCategory: 'INCORRECT',
        isValid: false,
        user_input: raw,
        matched_grammar_phrase: '',
        slot_values: { N1: n1Surface },
        grammar_connectors: [],
        sentence_predicate: '',
        full_sentence: norm,
        normalized_sentence: norm,
        missingParts: [`connector:${tpl.connector}`],
        diagnosticVi: `Sai trợ từ kết nối: bạn dùng "${wrongConn[1]}", nhưng mẫu "${grammar.titleJa}" yêu cầu "${tpl.connector}"${extraNote}`,
        breakdownVi: [{ segment: n1Surface, roleVi: 'Danh từ N1' }],
      };
    }
    return {
      status: 'INCORRECT',
      resultCategory: 'INCORRECT',
      isValid: false,
      user_input: raw,
      matched_grammar_phrase: '',
      slot_values: { N1: n1Surface },
      grammar_connectors: [],
      sentence_predicate: '',
      full_sentence: norm,
      normalized_sentence: norm,
      missingParts: [`connector:${tpl.connector}`],
      diagnosticVi: `Thiếu thành phần kết nối "${tpl.connector}" sau danh từ N1 "${n1Surface}" trong mẫu "${grammar.titleJa}".`,
      breakdownVi: [{ segment: n1Surface, roleVi: 'Danh từ N1' }],
    };
  }

  const afterConnector = afterN1.slice(tpl.connector.length);

  // 2. Extract N2 (and optional N3...) + ending + sentence_predicate
  let n2Chunk = '';
  let predicate = '';

  if (tpl.ending) {
    const endIdx = afterConnector.indexOf(tpl.ending);
    if (endIdx < 0) {
      // Missing required ending (e.g. "飴や本", "仕事やら", "本を読むのやら")
      const isEllipticalFragment = !afterConnector && tpl.connector === tpl.ending;
      const fragmentNote = isEllipticalFragment
        ? ' (Lưu ý: Trong hội thoại thực tế có thể nói lửng 1 vế, nhưng trong bài tập kiểm tra cấu trúc chuẩn cần đủ ít nhất 2 vế).'
        : '';
      return {
        status: 'PARTIALLY_CORRECT',
        resultCategory: 'PARTIALLY_CORRECT',
        isValid: false,
        user_input: raw,
        matched_grammar_phrase: '',
        slot_values: { N1: slot1FullSurface, ...(afterConnector ? { N2: afterConnector } : {}) },
        grammar_connectors: [tpl.connector],
        sentence_predicate: '',
        full_sentence: norm,
        normalized_sentence: norm,
        missingParts: afterConnector ? [`ending:${tpl.ending}`] : ['N2', `ending:${tpl.ending}`],
        diagnosticVi: `Chưa hoàn chỉnh mẫu "${grammar.titleJa}": đã có vế 1 "${slot1FullSurface}" + "${tpl.connector}", nhưng THIẾU ${afterConnector ? `thành phần kết thúc "${tpl.ending}"` : `vế thứ hai và "${tpl.ending}"`}.${fragmentNote}`,
        breakdownVi: [
          { segment: slot1FullSurface, roleVi: nominalizerMatch ? 'Vế 1 (Cụm động từ danh từ hóa)' : 'Thành phần 1' },
          { segment: tpl.connector, roleVi: `Thành phần kết nối "${tpl.connector}"` },
        ],
      };
    }
    n2Chunk = afterConnector.slice(0, endIdx).trim();
    predicate = afterConnector.slice(endIdx + tpl.ending.length).trim();
  } else {
    // No explicit ending (e.g. N1かN2, N1またはN2) -> split before common predicate particles if present
    const predMatch = afterConnector.match(/(があります|がいます|です|ます|を買います|を食べます|を見ます|にします)/);
    if (predMatch && predMatch.index !== undefined && predMatch.index > 0) {
      n2Chunk = afterConnector.slice(0, predMatch.index).trim();
      predicate = afterConnector.slice(predMatch.index).trim();
    } else {
      n2Chunk = afterConnector.trim();
      predicate = '';
    }
  }

  // 3. STRICT N2 presence check (e.g. "飴やなどがあります" -> n2Chunk === '' -> INCORRECT!)
  if (!n2Chunk) {
    return {
      status: 'INCORRECT',
      resultCategory: 'INCORRECT',
      isValid: false,
      user_input: raw,
      matched_grammar_phrase: '',
      slot_values: { N1: n1Surface },
      grammar_connectors: [tpl.connector, ...(tpl.ending ? [tpl.ending] : [])],
      sentence_predicate: predicate,
      full_sentence: norm,
      normalized_sentence: norm,
      missingParts: ['N2'],
      diagnosticVi: `Thiếu danh từ N2 giữa "${tpl.connector}" và "${tpl.ending || 'cuối cụm'}" trong mẫu "${grammar.titleJa}".`,
      breakdownVi: [
        { segment: n1Surface, roleVi: 'Danh từ N1' },
        { segment: tpl.connector, roleVi: `Thành phần kết nối "${tpl.connector}"` },
      ],
    };
  }

  // Support repeating connectors (e.g. N1やN2やN3など -> N2 = 本, N3 = 雑誌)
  const extraSlots = tpl.allowRepeatingConnector
    ? n2Chunk.split(tpl.connector).map((s) => s.trim()).filter(Boolean)
    : [n2Chunk];

  if (extraSlots.length === 0) {
    return {
      status: 'INCORRECT',
      resultCategory: 'INCORRECT',
      isValid: false,
      user_input: raw,
      matched_grammar_phrase: '',
      slot_values: { N1: n1Surface },
      grammar_connectors: [tpl.connector],
      sentence_predicate: predicate,
      full_sentence: norm,
      normalized_sentence: norm,
      missingParts: ['N2'],
      diagnosticVi: `Thiếu danh từ N2 hợp lệ sau "${tpl.connector}".`,
      breakdownVi: [],
    };
  }

  const slotValues: Record<string, string> = { N1: slot1FullSurface };
  extraSlots.forEach((val, idx) => {
    slotValues[`N${idx + 2}`] = val;
  });

  const matchedPhrase = `${slot1FullSurface}${tpl.connector}${n2Chunk}${tpl.ending}`;
  const connectors = [tpl.connector, ...(tpl.ending ? [tpl.ending] : [])];
  const breakdownVi: Array<{ segment: string; roleVi: string }> = [
    { segment: vocabulary.kanji ? `${vocabulary.kanji} (${vocabulary.hiragana})` : vocabulary.hiragana, roleVi: `Danh từ N1 — nghĩa: "${vocabulary.primaryMeaningVi}"` },
    { segment: tpl.connector, roleVi: tpl.connector === 'や' ? 'Trợ từ liệt kê không đầy đủ (や)' : `Thành phần kết nối "${tpl.connector}"` },
  ];
  extraSlots.forEach((val, idx) => {
    breakdownVi.push({ segment: val, roleVi: `Danh từ N${idx + 2}` });
  });
  if (tpl.ending) {
    breakdownVi.push({
      segment: tpl.ending,
      roleVi: tpl.ending === 'など' ? 'Thành phần kết thúc liệt kê (vân vân)' : `Thành phần kết thúc "${tpl.ending}"`,
    });
  }
  if (predicate) {
    breakdownVi.push({ segment: predicate, roleVi: 'Vế câu / Vị ngữ mở rộng' });
  }

  return {
    status: 'CORRECT',
    resultCategory: predicate ? 'FULL_SENTENCE_CORRECT' : 'GRAMMAR_PHRASE_CORRECT',
    isValid: true,
    user_input: raw,
    matched_grammar_phrase: matchedPhrase,
    slot_values: slotValues,
    grammar_connectors: connectors,
    sentence_predicate: predicate,
    full_sentence: norm,
    normalized_sentence: norm,
    missingParts: [],
    diagnosticVi: `Chính xác! Đã nhận diện đầy đủ cấu trúc ${grammar.titleJa}: ${Object.entries(slotValues).map(([k, v]) => `${k}="${v}"`).join(', ')}, cụm ngữ pháp chuẩn "${matchedPhrase}"${predicate ? ` + vế câu "${predicate}"` : ''}.`,
    breakdownVi,
  };
}

