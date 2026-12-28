import type {
  ConjugationFormCode,
  GrammarCompatibilityRule,
  GrammarItem,
  VocabularyItem,
} from '../types/index.js';
import { conjugateWord } from './conjugation.js';
import { normalizeJapaneseInput } from './kanaRomaji.js';

export type CompositionValidationStatus =
  | 'CORRECT'
  | 'PARTIALLY_CORRECT'
  | 'INCORRECT'
  | 'AMBIGUOUS';

export type CompositionTokenRole =
  | 'context_prefix'
  | 'vocabulary'
  | 'particle'
  | 'modifier'
  | 'grammar_core'
  | 'politeness_ending'
  | 'context_suffix';

export interface CompositionToken {
  surface: string;
  role: CompositionTokenRole;
  labelVi: string;
  start: number;
  end: number;
}

export interface GrammarVariantSpec {
  id: string;
  particleJa: string;
  coreJa: string;
  coreKana: string;
  endingJa: string;
  fullSuffixJa: string;
  fullSuffixKana: string;
  polarity: 'affirmative' | 'negative' | 'past' | 'negative_past';
  politeness: 'polite' | 'plain';
}

export interface StructuredGrammarSpec {
  grammarId: number;
  titleJa: string;
  vocabulary_slot: {
    wordTypeCode: string;
    requiredConjugation: ConjugationFormCode;
  };
  particle_slot: string | null;
  grammar_core: string;
  grammar_variants: GrammarVariantSpec[];
  conjugation_rules: {
    requiredConjugation: ConjugationFormCode;
    prefixJa: string;
  };
  sentence_extension: {
    allowContextPrefix: boolean;
    allowDegreeModifier: boolean;
    allowContextSuffix: boolean;
  };
  semantic_constraints: {
    requiredTag: string | null;
    excludedTag: string | null;
  };
  validation_rules: {
    allowPlainForm: boolean;
    allowNegativeVariants: boolean;
  };
}

export interface ComponentValidationDetail {
  passed: boolean;
  expected?: string | null;
  found?: string | null;
  detailVi: string;
}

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

const LEADING_PARTICLE_RE = /^(は|が|を|に|で|へ|と|も|の|から|まで|より)/;
const DEGREE_MODIFIERS = [
  'あまり',
  'ぜんぜん',
  '全然',
  'とても',
  'すごく',
  'すこし',
  '少し',
  'ちょっと',
  '本当に',
  'ほんとうに',
  '一番',
  'いちばん',
  'かなり',
  'まあまあ',
  'ほとんど',
  'まったく',
  '全く',
];

const COMMON_KANJI_TO_KANA: Array<[string, string]> = [
  ['上手', 'じょうず'],
  ['下手', 'へた'],
  ['好き', 'すき'],
  ['嫌い', 'きらい'],
  ['得意', 'とくい'],
  ['苦手', 'にがて'],
  ['欲しい', 'ほしい'],
  ['必要', 'ひつよう'],
  ['大切', 'たいせつ'],
  ['大変', 'たいへん'],
  ['簡単', 'かんたん'],
  ['便利', 'べんり'],
  ['有名', 'ゆうめい'],
  ['元気', 'げんき'],
  ['静か', 'しずか'],
  ['方', 'ほう'],
  ['前', 'まえ'],
  ['後', 'あと'],
  ['時', 'とき'],
  ['間', 'あいだ'],
  ['中', 'なか'],
  ['為', 'ため'],
  ['様', 'よう'],
  ['事', 'こと'],
  ['物', 'もの'],
  ['度', 'たび'],
  ['通', 'とお'],
  ['限', 'かぎ'],
];

function toHiragana(input: string): string {
  return input.replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

function toCommonKana(input: string): string {
  let out = toHiragana(input);
  for (const [kj, kn] of COMMON_KANJI_TO_KANA) {
    out = out.split(kj).join(kn);
  }
  return out;
}

/**
 * Strips inline furigana annotations like 掃除（そうじ）が下手です -> 掃除が下手です
 * and normalizes whitespace / sentence-ending punctuation.
 */
export function stripInlineFuriganaAndPunct(raw: string): string {
  return raw
    .replace(/[（(][ぁ-ゖァ-ヶー\s]+[）)]/g, '')
    .replace(/[。．.！!？?、,\s\u3000]+/g, '')
    .trim();
}

function splitCoreAndEnding(branchNoParticle: string): { core: string; ending: string } {
  const endings = [
    'ではありませんでした',
    'じゃありませんでした',
    'ではありません',
    'じゃありません',
    'じゃなかったです',
    'ではなかったです',
    'くありませんでした',
    'くありません',
    'くなかったです',
    'くないです',
    'ませんでした',
    'じゃなかった',
    'ではなかった',
    'じゃないです',
    'ではないです',
    'くなかった',
    'じゃない',
    'ではない',
    'くない',
    'ました',
    'ません',
    'でした',
    'でしょう',
    'ます',
    'です',
    'だった',
    'だ',
  ];
  for (const end of endings) {
    if (branchNoParticle.endsWith(end) && branchNoParticle.length > end.length) {
      return {
        core: branchNoParticle.slice(0, -end.length),
        ending: end,
      };
    }
  }
  return { core: branchNoParticle, ending: '' };
}

function buildVariantsForBranch(
  branchIdx: number,
  particleJa: string,
  branchNoParticle: string
): GrammarVariantSpec[] {
  const { core, ending } = splitCoreAndEnding(branchNoParticle);
  const coreKana = toCommonKana(core);
  const variants: GrammarVariantSpec[] = [];
  const seen = new Set<string>();

  const pushVar = (
    end: string,
    polarity: GrammarVariantSpec['polarity'],
    politeness: GrammarVariantSpec['politeness']
  ) => {
    const fullSuffixJa = `${particleJa}${core}${end}`;
    if (seen.has(fullSuffixJa)) return;
    seen.add(fullSuffixJa);
    variants.push({
      id: `b${branchIdx}_${polarity}_${politeness}_${end || 'bare'}`,
      particleJa,
      coreJa: core,
      coreKana,
      endingJa: end,
      fullSuffixJa,
      fullSuffixKana: `${particleJa}${coreKana}${end}`,
      polarity,
      politeness,
    });
  };

  // Base form from branch
  const basePoliteness: GrammarVariantSpec['politeness'] =
    ending.includes('です') || ending.includes('ます') || ending.includes('ません') || ending.includes('でした')
      ? 'polite'
      : 'plain';
  const basePolarity: GrammarVariantSpec['polarity'] =
    ending.includes('じゃなかった') || ending.includes('ではなかった') || ending.includes('くなかった') || ending.includes('ませんでした')
      ? 'negative_past'
      : ending.includes('じゃない') || ending.includes('ではない') || ending.includes('くない') || ending.includes('ません') || ending.includes('ありません')
        ? 'negative'
        : ending.includes('でした') || ending.includes('だった') || ending.includes('ました')
          ? 'past'
          : 'affirmative';

  pushVar(ending, basePolarity, basePoliteness);

  // If ending is copula です / だ (e.g. 上手です, 下手です, 好きです, 嫌いです, 元気です),
  // automatically derive natural polite/plain/negative/past inflections!
  if (ending === 'です' || ending === 'だ') {
    pushVar('です', 'affirmative', 'polite');
    pushVar('だ', 'affirmative', 'plain');
    pushVar('', 'affirmative', 'plain');
    pushVar('ではありません', 'negative', 'polite');
    pushVar('じゃありません', 'negative', 'polite');
    pushVar('じゃないです', 'negative', 'polite');
    pushVar('ではないです', 'negative', 'polite');
    pushVar('じゃない', 'negative', 'plain');
    pushVar('ではない', 'negative', 'plain');
    pushVar('でした', 'past', 'polite');
    pushVar('だった', 'past', 'plain');
    pushVar('ではありませんでした', 'negative_past', 'polite');
    pushVar('じゃありませんでした', 'negative_past', 'polite');
    pushVar('じゃなかった', 'negative_past', 'plain');
  } else if (ending === 'ます') {
    pushVar('ません', 'negative', 'polite');
    pushVar('ました', 'past', 'polite');
    pushVar('ませんでした', 'negative_past', 'polite');
  } else if (ending === 'ません') {
    pushVar('ます', 'affirmative', 'polite');
    pushVar('ませんでした', 'negative_past', 'polite');
  }

  return variants;
}

type CanonicalPos = 'VERB' | 'NOUN' | 'ADJ_I' | 'ADJ_NA' | 'OTHER';

function toCanonicalPos(wordTypeCode: string): CanonicalPos {
  if (wordTypeCode.startsWith('verb')) return 'VERB';
  if (wordTypeCode.startsWith('noun') || wordTypeCode === 'pronoun') return 'NOUN';
  if (wordTypeCode === 'adj_i') return 'ADJ_I';
  if (wordTypeCode === 'adj_na') return 'ADJ_NA';
  return 'OTHER';
}

function detectBranchPos(rawBranch: string): CanonicalPos | 'ANY' {
  const s = rawBranch.replace(/^[〜～~\s]+/, '').trim();
  if (/^(?:N[12]?|名詞)(?=[^A-Za-z]|$)/.test(s)) return 'NOUN';
  if (/^(?:V(?:ます|て|た|ない|る|辞書形|普通形)?|動詞)(?=[^A-Za-z]|$)/.test(s)) return 'VERB';
  if (/^(?:Aい|いA|イA|い形容詞)/.test(s)) return 'ADJ_I';
  if (/^(?:Aな|なA|ナA|な形容詞)/.test(s)) return 'ADJ_NA';
  return 'ANY';
}

/**
 * Dynamically decomposes ANY JLPT N5–N1 grammar pattern + rule into POS-scoped structured slots
 * (`vocabulary_slot`, `particle_slot`, `grammar_core`, `grammar_variants`, etc.).
 * Strictly filters branches by Part of Speech so VERB never inherits NOUN branches (e.g. Nのたびに)
 * and NOUN never drops required connecting particles (e.g. の in Nのたびに).
 */
export function parseGrammarStructure(
  grammar: GrammarItem,
  rule: GrammarCompatibilityRule
): StructuredGrammarSpec {
  const targetPos = toCanonicalPos(rule.wordTypeCode);
  const cleanRuleSuffix = (rule.suffixJa || '').trim();
  const ruleParticleMatch = cleanRuleSuffix.match(LEADING_PARTICLE_RE);

  const rawBranches = grammar.titleJa
    .split(/[\/／]/)
    .map((raw) => {
      const branchPos = detectBranchPos(raw);
      const cleaned = raw
        .replace(
          /^[〜～~\s]*(?:V(?:ます|て|た|ない|る|辞書形|普通形)?|N[12]?|Aい|Aな|いA|なA|イA|ナA|名詞|動詞|い形容詞|な形容詞)?[\s・＋+]*/i,
          ''
        )
        .replace(/[〜～~\s]+$/g, '')
        .trim();
      return { branchPos, cleaned };
    })
    .filter((b) => {
      if (!b.cleaned) return false;
      // STRICT POS FILTER: never allow a NOUN-only branch for a VERB (or vice versa)
      if (b.branchPos !== 'ANY' && targetPos !== 'OTHER' && b.branchPos !== targetPos) {
        return false;
      }
      // If the rule itself requires a leading particle (e.g. N + の + たびに),
      // do not allow a particle-less generic branch to bypass it!
      if (ruleParticleMatch && !LEADING_PARTICLE_RE.test(b.cleaned) && b.branchPos === 'ANY') {
        // Keep only if it's a shortened second branch of the SAME POS (like "下手です" in "Nが上手です / 下手です")
        // where we will prepend sharedParticle below.
        return true;
      }
      return true;
    })
    .map((b) => b.cleaned);

  // Ensure rule.suffixJa is also included as primary branch
  if (cleanRuleSuffix && !rawBranches.includes(cleanRuleSuffix)) {
    rawBranches.unshift(cleanRuleSuffix);
  }

  // Detect shared leading particle strictly from rule.suffixJa (authoritative for this POS!),
  // falling back to branch 0 only if rule.suffixJa is empty.
  const firstParticleMatch =
    ruleParticleMatch || (!cleanRuleSuffix ? rawBranches[0]?.match(LEADING_PARTICLE_RE) : null);
  const sharedParticle = firstParticleMatch ? firstParticleMatch[1]! : '';

  const allVariants: GrammarVariantSpec[] = [];
  rawBranches.forEach((br, idx) => {
    const ownMatch = br.match(LEADING_PARTICLE_RE);
    // For VERB when rule has NO particle (e.g. Vる + たびに), never allow stray "の" branch
    if (targetPos === 'VERB' && !sharedParticle && ownMatch && ownMatch[1] === 'の' && br !== 'のです') {
      return;
    }
    const particle = ownMatch ? ownMatch[1]! : sharedParticle;
    const body = ownMatch ? br.slice(ownMatch[1]!.length) : br;
    if (!body && !particle) return;
    allVariants.push(...buildVariantsForBranch(idx, particle, body));
  });

  // Sort longest suffix first so greedy matching prefers full endings (e.g. ではありません before では)
  allVariants.sort((a, b) => b.fullSuffixJa.length - a.fullSuffixJa.length);

  return {
    grammarId: grammar.id,
    titleJa: grammar.titleJa,
    vocabulary_slot: {
      wordTypeCode: rule.wordTypeCode,
      requiredConjugation: rule.requiredConjugation,
    },
    particle_slot: sharedParticle || null,
    grammar_core: allVariants[0]?.coreJa || cleanRuleSuffix,
    grammar_variants: allVariants,
    conjugation_rules: {
      requiredConjugation: rule.requiredConjugation,
      prefixJa: (rule.prefixJa || '').trim(),
    },
    sentence_extension: {
      allowContextPrefix: true,
      allowDegreeModifier: true,
      allowContextSuffix: true,
    },
    semantic_constraints: {
      requiredTag: rule.requiredTag ?? null,
      excludedTag: rule.excludedTag ?? null,
    },
    validation_rules: {
      allowPlainForm: true,
      allowNegativeVariants: true,
    },
  };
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
  const normInput = normalizeJapaneseInput(toHiragana(cleaned));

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
        .map((s) => normalizeJapaneseInput(toHiragana(s)))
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
    const nMod = normalizeJapaneseInput(toHiragana(mod));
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
      toHiragana(useFull ? v.fullSuffixJa : `${v.coreJa}${v.endingJa}`)
    );
    const targetKana = normalizeJapaneseInput(
      toHiragana(useFull ? v.fullSuffixKana : `${v.coreKana}${v.endingJa}`)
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
