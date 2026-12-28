import type {
  CompatibleVocabMatch,
  GrammarCompatibilityRule,
  GrammarExerciseCheckResult,
  GrammarItem,
  SentenceEvaluationResult,
  UserInputAnalysis,
  VocabularyItem,
} from '../types/index.js';
import { checkConjugationAnswer, conjugateWord, getFormMetadata } from './conjugation.js';
import { isSemanticallyCompatiblePair, resolveGrammarComposition } from './grammarComposition.js';
import { parseAndEvaluateComposition, stripInlineFuriganaAndPunct } from './grammarCompositionParser.js';
import { kanaToRomaji, katakanaToHiragana, normalizeJapaneseInput, normalizeRomajiInput } from './kanaRomaji.js';
import { analyzeJapaneseSentenceWithReasoning } from './reasoning/index.js';

/**
 * Rejects dictionary affix/counter/placeholder/multi-reading entries such as
 * `～語`, `お～`, `～円`, `(な) じゅう`, `いく; ゆく`, `いい; よい` so they never
 * pollute Grammar-Vocab or Conjugation practice exercises.
 */
const DIRTY_ENTRY_RE = /^[~～〜\-・…(（]|[~～〜…\-]$|[;；(（)）]|(\.\.\.|…)/;

export function isLearnableExerciseWord(
  vocab: Pick<VocabularyItem, 'kanji' | 'hiragana'>
): boolean {
  const hiragana = (vocab.hiragana ?? '').trim();
  if (!hiragana) return false;
  if (DIRTY_ENTRY_RE.test(hiragana)) return false;
  if (vocab.kanji && DIRTY_ENTRY_RE.test(vocab.kanji.trim())) return false;
  return true;
}

/**
 * Cleans dictionary glosses like "tiếng ...; ngôn ngữ ...; từ" or "đi; đến (nơi nào)"
 * into a concise Vietnamese phrase suitable for composing natural example translations.
 */
export function cleanVietnameseGloss(raw: string): string {
  const first = String(raw || '')
    .split(/[;；,，、/／]|\s\(|（/)[0]!
    .replace(/[~～〜…]/g, '')
    .replace(/\.\.\./g, '')
    .replace(/^(to |sự |việc )/i, '')
    .trim();
  return first.length > 0 ? first.toLowerCase() : String(raw || '').replace(/[~～〜…]/g, '').trim().toLowerCase();
}

/**
 * Checks whether a single vocabulary entry strictly satisfies a grammar compatibility rule.
 * Guarantees nouns are NEVER placed into verb conjugation rules, and semantic tags
 * (e.g. 'event_action' for Nのあとで) are enforced cleanly.
 */
export function isVocabCompatibleWithRule(
  vocab: VocabularyItem,
  rule: GrammarCompatibilityRule
): boolean {
  if (!isLearnableExerciseWord(vocab)) {
    return false;
  }

  if (vocab.wordTypeCode !== rule.wordTypeCode) {
    return false;
  }

  if (rule.verbGroupCode && vocab.verbGroupCode !== rule.verbGroupCode) {
    return false;
  }

  if (rule.transitivityFilter !== 'any') {
    if (vocab.transitivity !== rule.transitivityFilter && vocab.transitivity !== 'both') {
      return false;
    }
  }

  if (rule.requiredTag) {
    if (!vocab.tags || !vocab.tags.includes(rule.requiredTag)) {
      return false;
    }
  }

  if (rule.excludedTag) {
    if (vocab.tags && vocab.tags.includes(rule.excludedTag)) {
      return false;
    }
  }

  return true;
}

/**
 * Given a grammar point and a vocabulary corpus, returns ONLY strictly compatible
 * words paired with their matching compatibility rule and precomputed target forms.
 */
export function filterCompatibleVocabulary(
  grammar: Pick<GrammarItem, 'id' | 'compatibilityRules'> &
    Partial<
      Pick<
        GrammarItem,
        'slug' | 'titleJa' | 'meaningVi' | 'summaryVi' | 'detailedExplanationVi' | 'nuanceVi' | 'patterns'
      >
    >,
  vocabularyList: VocabularyItem[]
): CompatibleVocabMatch[] {
  const matches: CompatibleVocabMatch[] = [];
  const seenVocabRule = new Set<string>();

  for (const vocab of vocabularyList) {
    for (const rule of grammar.compatibilityRules) {
      if (!isVocabCompatibleWithRule(vocab, rule)) continue;
      if (!isSemanticallyCompatiblePair(grammar, rule, vocab)) continue;

      const key = `${vocab.id}:${rule.id}`;
      if (seenVocabRule.has(key)) continue;

      try {
        const conj = conjugateWord(
          {
            id: vocab.id,
            kanji: vocab.kanji,
            hiragana: vocab.hiragana,
            wordTypeCode: vocab.wordTypeCode,
            verbGroupCode: vocab.verbGroupCode,
            transitivity: vocab.transitivity,
          },
          rule.requiredConjugation
        );

        const composition = resolveGrammarComposition({
          grammar,
          rule,
          vocabulary: vocab,
          conjugation: conj,
        });

        seenVocabRule.add(key);
        matches.push({
          vocabulary: vocab,
          rule,
          expectedConjugatedKanji: conj.conjugatedKanji,
          expectedConjugatedKana: conj.conjugatedKana,
          expectedSegmentKanji: composition.expectedSegmentKanji,
          expectedSegmentKana: composition.expectedSegmentKana,
          expectedSegmentMeaningVi: composition.expectedSegmentMeaningVi,
          composition,
        });
        break; // One primary matching rule per vocabulary item for this grammar
      } catch {
        // Skip words that cannot legally conjugate into required form
      }
    }
  }

  return matches;
}

function detectInputScript(text: string): UserInputAnalysis['inputScript'] {
  const s = (text || '').trim();
  if (!s) return 'other';
  if (/[\u4e00-\u9faf]/.test(s)) return 'kanji_mixed';
  if (/[\u3040-\u309f]/.test(s)) return 'hiragana';
  if (/[\u30a0-\u30ff]/.test(s)) return 'katakana';
  if (/[A-Za-z]/.test(s)) return 'romaji';
  return 'other';
}

/**
 * Checks real-world semantic plausibility for BOTH Kanji and Hiragana user inputs
 * (e.g. rejects "机を食べたいです / つくえをたべたいです", "本を飲む / ほんをのむ", "運動にある", "手袋が行った").
 */
function evaluateSemanticPlausibility(text: string): {
  isPlausible: boolean;
  verdict: UserInputAnalysis['semanticVerdict'];
  reasonVi: string;
  translationEstimateVi: string | null;
} {
  const clean = (text || '').trim();
  if (!clean) {
    return { isPlausible: true, verdict: 'plausible', reasonVi: '', translationEstimateVi: null };
  }

  const hiraNorm = katakanaToHiragana(clean).replace(/\s+/g, '');

  // 1. Real-world object-verb & location-existence plausibility checks (works for BOTH Kanji & Hiragana!)
  const IMPLAUSIBLE_RULES: Array<{ re: RegExp; reasonVi: string }> = [
    {
      re: /(本|ほん|机|つくえ|車|くるま|猫|ねこ|犬|いぬ|靴|くつ|服|ふく|石|いし|電話|でんわ|ぱそこん|傘|かさ|時計|とけい|鉛筆|えんぴつ|家|いえ|学校|がっこう|駅|えき)を(飲|の)(む|み|ん|ま|め|も)/,
      reasonVi: 'Câu không hợp thực tế: động từ 「飲む (uống)」 chỉ dùng cho chất lỏng/đồ uống hoặc thuốc, không thể uống đồ vật rắn/địa điểm.',
    },
    {
      re: /(水|みず|お茶|おちゃ|こーひー|じゅーす|お酒|おさけ|びーる|牛乳|ぎゅうにゅう|紅茶|こうちゃ|本|ほん|机|つくえ|車|くるま|靴|くつ|服|ふく|石|いし|電話|でんわ|ぱそこん|傘|かさ|時計|とけい|鉛筆|えんぴつ|家|いえ|学校|がっこう|駅|えき|仕事|しごと|勉強|べんきょう)を(食|た)べ/,
      reasonVi: 'Câu không hợp thực tế: động từ 「食べる (ăn)」 chỉ dùng cho thức ăn rắn/món ăn, không thể 「ăn」 đồ uống (như 水, お茶, コーヒー) hay đồ vật không ăn được (như 机, 本). Với đồ uống hãy dùng 「飲む (uống)」!',
    },
    {
      re: /(水|みず|お茶|おちゃ|こーひー|ご飯|ごはん|机|つくえ|車|くるま|靴|くつ|りんご)を(読|よ)(む|み|ん|ま|め|も)/,
      reasonVi: 'Câu không hợp thực tế: động từ 「読む (đọc)」 phải đi với văn bản như sách (本), báo (新聞), thư (手紙), tài liệu...',
    },
    {
      re: /(運動|うんどう|仕事|しごと|勉強|べんきょう|食事|しょくじ)にある/,
      reasonVi: 'Câu không tự nhiên: 「にある」 dùng để chỉ nơi tồn tại (địa điểm cụ thể như 家にある, 公園にある), không gắn sau danh từ hành động.',
    },
    {
      re: /(私|わたし|僕|ぼく)(は|が)[^。]{0,12}(お[^。]{1,6}にな(る|り)|いらっしゃ|おっしゃ|なさ(る|い)|召し上が|めしあが|ご覧にな|ごらんにな)/,
      reasonVi: 'Lỗi vị thế Tôn kính ngữ (尊敬語): Không được dùng Tôn kính ngữ cho hành động của chính bản thân (私/僕)! Tôn kính ngữ chỉ dùng cho người trên (先生 / 社長 / お客様).',
    },
    {
      re: /(先生|せんせい|社長|しゃちょう|部長|ぶちょう|お客様|おきゃくさま)(は|が)[^。]{0,12}(お[^。]{1,6}しま|いたしま|参りま|まいりま|拝見|はいけん|申し上げ|もうしあげ|伺いま|うかがいま)/,
      reasonVi: 'Lỗi vị thế Khiêm nhường ngữ (謙譲語): Không được dùng Khiêm nhường ngữ cho hành động của người trên (先生 / 社長 / お客様)! Khiêm nhường ngữ chỉ dùng để hạ hành động của bản thân (私).',
    },
  ];

  for (const r of IMPLAUSIBLE_RULES) {
    if (r.re.test(hiraNorm)) {
      return {
        isPlausible: false,
        verdict: 'implausible',
        reasonVi: r.reasonVi,
        translationEstimateVi: null,
      };
    }
  }

  // 2. Run fast Sakura Reasoning Engine (<2ms) for deeper grammatical & semantic checks
  if (/[\u3040-\u309f\u30a0-\u30ff\u4e00-\u9faf]/.test(clean) && clean.length >= 4) {
    try {
      const reasoning = analyzeJapaneseSentenceWithReasoning({ sentence: clean });
      if (reasoning.verdict === 'SEMANTIC_ERROR') {
        return {
          isPlausible: false,
          verdict: 'implausible',
          reasonVi: reasoning.explanationVi || 'Câu chưa hợp logic thực tế theo ngữ nghĩa tiếng Nhật.',
          translationEstimateVi: reasoning.translationVi || null,
        };
      }
      if (reasoning.verdict === 'GRAMMAR_ERROR' && reasoning.naturalness?.possibleCalque) {
        return {
          isPlausible: false,
          verdict: 'grammar_error',
          reasonVi: reasoning.explanationVi || 'Câu có lỗi cấu trúc ngữ pháp hoặc dịch thẳng từng chữ (calque).',
          translationEstimateVi: reasoning.translationVi || null,
        };
      }
      return {
        isPlausible: true,
        verdict: reasoning.verdict === 'CONTEXT_DEPENDENT' ? 'context_dependent' : 'plausible',
        reasonVi: 'Câu có cấu trúc hợp lệ và mang ý nghĩa thực tế tự nhiên.',
        translationEstimateVi: reasoning.translationVi || null,
      };
    } catch {
      // Fall through safely if reasoning parser encounters an unknown fragment
    }
  }

  return {
    isPlausible: true,
    verdict: 'plausible',
    reasonVi: 'Câu có cấu trúc hợp lệ và mang ý nghĩa thực tế.',
    translationEstimateVi: null,
  };
}

/**
 * Generates additional natural polite/plain equivalents for a verb/noun + grammar pair
 * (e.g. `これを飲む` also naturally accepts `これを飲みます` / `それを飲みます` / `これをのみます`,
 * `そして、勉強する` accepts `そして、勉強します` / `そしてべんきょうします`).
 */
function expandNaturalPoliteEquivalents(
  vocabulary: VocabularyItem,
  rule: GrammarCompatibilityRule,
  baseKanjiList: string[],
  baseKanaList: string[]
): { kanji: string[]; kana: string[] } {
  const outKanji = [...baseKanjiList];
  const outKana = [...baseKanaList];
  if (
    vocabulary.wordTypeCode.startsWith('verb_') &&
    (rule.requiredConjugation === 'dictionary' || rule.requiredConjugation === 'plain_present')
  ) {
    try {
      const dictConj = conjugateWord(vocabulary, 'dictionary');
      const masuConj = conjugateWord(vocabulary, 'masu');
      for (const s of baseKanjiList) {
        if (s.includes(dictConj.conjugatedKanji)) {
          outKanji.push(s.replace(dictConj.conjugatedKanji, masuConj.conjugatedKanji));
        }
      }
      for (const s of baseKanaList) {
        if (s.includes(dictConj.conjugatedKana)) {
          outKana.push(s.replace(dictConj.conjugatedKana, masuConj.conjugatedKana));
        }
      }
    } catch {
      // ignore if verb cannot form masu
    }
  }
  return { kanji: Array.from(new Set(outKanji)), kana: Array.from(new Set(outKana)) };
}

/**
 * Validates the core Sakura Japanese exercise:
 * 1. Analyzes BOTH Kanji and Hiragana (and mixed Kanji+Hiragana) user inputs.
 * 2. Echoes and analyzes what the learner ACTUALLY typed instead of only showing default templates.
 * 3. If the learner chose ANOTHER valid Japanese word from `alternateVocabularyPool` that is
 *    grammatically compatible AND semantically plausible/realistic, approves it cleanly!
 * 4. Rejects semantically implausible / unrealistic sentences (e.g. 机を食べたいです, 本を飲む).
 */
export function validateGrammarVocabExercise(params: {
  grammar: GrammarItem;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  userConjugatedInput: string;
  userFullSentence?: string;
  requireFullGrammarSegment?: boolean;
  alternateVocabularyPool?: VocabularyItem[];
}): GrammarExerciseCheckResult {
  const {
    grammar,
    rule,
    vocabulary,
    userConjugatedInput,
    userFullSentence,
    requireFullGrammarSegment = true,
    alternateVocabularyPool = [],
  } = params;

  const rawPhraseInput = stripInlineFuriganaAndPunct(userConjugatedInput || '');
  const rawSentenceInput = stripInlineFuriganaAndPunct(userFullSentence || '');
  const primarySubmittedText = rawSentenceInput || rawPhraseInput;
  const inputScript = detectInputScript(rawPhraseInput || rawSentenceInput);

  // Check if learner used ANOTHER valid vocabulary word from alternateVocabularyPool (Kanji OR Hiragana!)
  let activeVocab = vocabulary;
  let activeRule = rule;
  let matchedAltWord: UserInputAnalysis['matchedAlternativeWord'] = null;
  let isCustomWordAccepted = false;

  const primaryConj = conjugateWord(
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
  const primaryComp = resolveGrammarComposition({
    grammar,
    rule,
    vocabulary,
    conjugation: primaryConj,
  });
  const primaryExpanded = expandNaturalPoliteEquivalents(
    vocabulary,
    rule,
    primaryComp.acceptedEquivalentKanji,
    primaryComp.acceptedEquivalentKana
  );

  const checkMatchesList = (inputStr: string, kanjiList: string[], kanaList: string[]): boolean => {
    const nIn = normalizeJapaneseInput(katakanaToHiragana(inputStr)).replace(/[、,。.\s]/g, '');
    if (!nIn) return false;
    for (const c of [...kanjiList, ...kanaList]) {
      const nC = normalizeJapaneseInput(katakanaToHiragana(c)).replace(/[、,。.\s]/g, '');
      if (nIn === nC || (rawSentenceInput && nIn.includes(nC))) return true;
    }
    return false;
  };

  const matchedSelectedDirect =
    checkMatchesList(rawPhraseInput, primaryExpanded.kanji, primaryExpanded.kana) ||
    (rawSentenceInput.length > 0 && checkMatchesList(rawSentenceInput, primaryExpanded.kanji, primaryExpanded.kana));

  // If user matched via an equivalent variant (e.g. typed "行くのです" when default suffix is "んです",
  // or "元気ではありません" when default suffix is "じゃありません"), sync activeRule.suffixJa/suffixKana
  // so the explanation, expected phrase, and example sentence reflect EXACTLY what the user typed!
  if (matchedSelectedDirect && rawPhraseInput.length > 0 && !rule.prefixJa) {
    const nIn = normalizeJapaneseInput(katakanaToHiragana(rawPhraseInput)).replace(/[、,。.\s]/g, '');
    const nBaseK = normalizeJapaneseInput(katakanaToHiragana(primaryConj.conjugatedKanji));
    const nBaseH = normalizeJapaneseInput(katakanaToHiragana(primaryConj.conjugatedKana));
    let typedSuffix = '';
    if (nBaseK && nIn.startsWith(nBaseK)) typedSuffix = nIn.slice(nBaseK.length);
    else if (nBaseH && nIn.startsWith(nBaseH)) typedSuffix = nIn.slice(nBaseH.length);
    const nDefSuffix = normalizeJapaneseInput(katakanaToHiragana(rule.suffixJa || ''));
    if (typedSuffix && typedSuffix !== nDefSuffix) {
      activeRule = {
        ...rule,
        suffixJa: typedSuffix,
        suffixKana: typedSuffix,
      };
    }
  }

  // Check ALL other compatible rules in grammar.compatibilityRules for the SAME vocabulary
  // (e.g. multi-branch grammars like "Aい・Aな + です / くないです" or "～ます / ～ません")
  let matchedOtherRuleForSameVocab = false;
  if (!matchedSelectedDirect && grammar.compatibilityRules.length > 1) {
    for (const otherRule of grammar.compatibilityRules) {
      if (otherRule.id === rule.id) continue;
      if (!isVocabCompatibleWithRule(vocabulary, otherRule)) continue;
      try {
        const otherConj = conjugateWord(
          {
            id: vocabulary.id,
            kanji: vocabulary.kanji,
            hiragana: vocabulary.hiragana,
            wordTypeCode: vocabulary.wordTypeCode,
            verbGroupCode: vocabulary.verbGroupCode,
            transitivity: vocabulary.transitivity,
          },
          otherRule.requiredConjugation
        );
        const otherComp = resolveGrammarComposition({
          grammar,
          rule: otherRule,
          vocabulary,
          conjugation: otherConj,
        });
        const otherExpanded = expandNaturalPoliteEquivalents(
          vocabulary,
          otherRule,
          otherComp.acceptedEquivalentKanji,
          otherComp.acceptedEquivalentKana
        );
        if (
          checkMatchesList(rawPhraseInput, otherExpanded.kanji, otherExpanded.kana) ||
          (rawSentenceInput.length > 0 && checkMatchesList(rawSentenceInput, otherExpanded.kanji, otherExpanded.kana))
        ) {
          activeRule = otherRule;
          matchedOtherRuleForSameVocab = true;
          break;
        }
      } catch {
        // ignore incompatible branch
      }
    }
  }

  // Universal slash-branch matcher for ANY multi-variant grammar title across the entire DB
  // (e.g. "Nが上手です / 下手です", "Nが好きです / 嫌いです", "Nがあります / います", "～んです / ～のです", etc.)
  if (!matchedSelectedDirect && !matchedOtherRuleForSameVocab && /[\/／]/.test(grammar.titleJa)) {
    const KANJI_SUFFIX_TO_KANA: Array<[string, string]> = [
      ['上手', 'じょうず'],
      ['下手', 'へた'],
      ['好き', 'すき'],
      ['嫌い', 'きらい'],
      ['得意', 'とくい'],
      ['苦手', 'にがて'],
      ['欲しい', 'ほしい'],
      ['必要', 'ひつよう'],
      ['方', 'ほう'],
      ['前', 'まえ'],
      ['後', 'あと'],
      ['時', 'とき'],
      ['間', 'あいだ'],
      ['為', 'ため'],
      ['様', 'よう'],
      ['事', 'こと'],
      ['度', 'たび'],
    ];
    const toSuffixKana = (s: string) => {
      let out = s;
      for (const [kj, kn] of KANJI_SUFFIX_TO_KANA) out = out.split(kj).join(kn);
      return out;
    };

    const vocabPosFamily = vocabulary.wordTypeCode.startsWith('verb')
      ? 'VERB'
      : vocabulary.wordTypeCode.startsWith('noun') || vocabulary.wordTypeCode === 'pronoun'
        ? 'NOUN'
        : vocabulary.wordTypeCode === 'adj_i'
          ? 'ADJ_I'
          : vocabulary.wordTypeCode === 'adj_na'
            ? 'ADJ_NA'
            : 'OTHER';

    const rawBranches = grammar.titleJa
      .split(/[\/／]/)
      .filter((raw) => {
        const s = raw.replace(/^[〜～~\s]+/, '').trim();
        if (/^(?:N[12]?|名詞)(?=[^A-Za-z]|$)/.test(s) && vocabPosFamily !== 'NOUN') return false;
        if (/^(?:V(?:ます|て|た|ない|る|辞書形|普通形)?|動詞)(?=[^A-Za-z]|$)/.test(s) && vocabPosFamily !== 'VERB') return false;
        if (/^(?:Aい|いA|イA)/.test(s) && vocabPosFamily !== 'ADJ_I') return false;
        if (/^(?:Aな|なA|ナA)/.test(s) && vocabPosFamily !== 'ADJ_NA') return false;
        return true;
      })
      .map((b) =>
        b
          .replace(/^[〜～~\s]*(?:V(?:ます|て|た|ない|る|辞書形|普通形)?|N[12]?|Aい|Aな|いA|なA|イA|ナA)?[\s・＋+]*/i, '')
          .replace(/[〜～~\s]+$/g, '')
          .trim()
      )
      .filter(Boolean);

    // Detect leading particle strictly from rule.suffixJa (for this POS) or branch 0
    const leadParticleMatch =
      (rule.suffixJa || '').match(/^(は|が|を|に|で|へ|と|も|の|から|まで)/) ||
      rawBranches[0]?.match(/^(は|が|を|に|で|へ|と|も|の|から|まで)/);
    const leadParticle = leadParticleMatch ? leadParticleMatch[1] : '';

    const expandedBranches: Array<{ ja: string; kana: string }> = [];
    for (let bi = 0; bi < rawBranches.length; bi++) {
      const br = rawBranches[bi]!;
      const hasOwnParticle = /^(は|が|を|に|で|へ|と|も|の|から|まで)/.test(br);
      const jaFull = bi > 0 && leadParticle && !hasOwnParticle ? `${leadParticle}${br}` : br;
      expandedBranches.push({ ja: jaFull, kana: toSuffixKana(jaFull) });
      // Also allow plain/polite toggle (です <-> だ / bare), preserving required leadParticle!
      if (jaFull.endsWith('です')) {
        const stem = jaFull.slice(0, -2);
        expandedBranches.push({ ja: `${stem}だ`, kana: toSuffixKana(`${stem}だ`) });
        expandedBranches.push({ ja: stem, kana: toSuffixKana(stem) });
      }
    }

    for (const br of expandedBranches) {
      const candK = `${primaryConj.conjugatedKanji}${br.ja}`;
      const candH = `${primaryConj.conjugatedKana}${br.kana}`;
      if (checkMatchesList(rawPhraseInput || rawSentenceInput, [candK], [candH])) {
        activeRule = {
          ...rule,
          suffixJa: br.ja,
          suffixKana: br.kana,
        };
        matchedOtherRuleForSameVocab = true;
        break;
      }
    }
  }

  // Also support slash-separated dual-branch grammar titles for adj_na / adj_i affirmative & negative
  if (!matchedSelectedDirect && !matchedOtherRuleForSameVocab && /[\/／]/.test(grammar.titleJa)) {
    const title = grammar.titleJa;
    const baseKanji = vocabulary.kanji || vocabulary.hiragana;
    const baseKana = vocabulary.hiragana;
    const branchCandidates: Array<{ suffixJa: string; suffixKana: string; form: GrammarCompatibilityRule['requiredConjugation'] }> = [];

    if (vocabulary.wordTypeCode === 'adj_na') {
      const stemK = baseKanji.endsWith('な') ? baseKanji.slice(0, -1) : baseKanji;
      const stemH = baseKana.endsWith('な') ? baseKana.slice(0, -1) : baseKana;
      if (title.includes('です')) {
        branchCandidates.push({ suffixJa: 'です', suffixKana: 'です', form: 'dictionary' });
      }
      if (title.includes('くない') || title.includes('じゃありません') || title.includes('ではありません')) {
        branchCandidates.push({ suffixJa: 'じゃありません', suffixKana: 'じゃありません', form: 'dictionary' });
        branchCandidates.push({ suffixJa: 'ではありません', suffixKana: 'ではありません', form: 'dictionary' });
        branchCandidates.push({ suffixJa: 'じゃないです', suffixKana: 'じゃないです', form: 'dictionary' });
      }
      const extraK = branchCandidates.map((b) => `${stemK}${b.suffixJa}`);
      const extraH = branchCandidates.map((b) => `${stemH}${b.suffixKana}`);
      if (checkMatchesList(rawPhraseInput || rawSentenceInput, extraK, extraH)) {
        const matchedBranch = branchCandidates.find((b) =>
          checkMatchesList(rawPhraseInput || rawSentenceInput, [`${stemK}${b.suffixJa}`], [`${stemH}${b.suffixKana}`])
        );
        if (matchedBranch) {
          activeRule = { ...rule, requiredConjugation: matchedBranch.form, suffixJa: matchedBranch.suffixJa, suffixKana: matchedBranch.suffixKana };
          matchedOtherRuleForSameVocab = true;
        }
      }
    } else if (vocabulary.wordTypeCode === 'adj_i') {
      if (title.includes('です') && !title.includes('くない')) {
        branchCandidates.push({ suffixJa: 'です', suffixKana: 'です', form: 'dictionary' });
      }
      if (title.includes('です') && title.includes('くない')) {
        branchCandidates.push({ suffixJa: 'です', suffixKana: 'です', form: 'dictionary' });
        branchCandidates.push({ suffixJa: 'です', suffixKana: 'です', form: 'nai' });
      }
      for (const b of branchCandidates) {
        try {
          const c = conjugateWord(
            {
              id: vocabulary.id,
              kanji: vocabulary.kanji,
              hiragana: vocabulary.hiragana,
              wordTypeCode: vocabulary.wordTypeCode,
              verbGroupCode: vocabulary.verbGroupCode,
              transitivity: vocabulary.transitivity,
            },
            b.form
          );
          if (
            checkMatchesList(
              rawPhraseInput || rawSentenceInput,
              [`${c.conjugatedKanji}${b.suffixJa}`],
              [`${c.conjugatedKana}${b.suffixKana}`]
            )
          ) {
            activeRule = { ...rule, requiredConjugation: b.form, suffixJa: b.suffixJa, suffixKana: b.suffixKana };
            matchedOtherRuleForSameVocab = true;
            break;
          }
        } catch {
          // ignore
        }
      }
    }
  }

  // Structured Vocabulary + Particle + Grammar Core + Variant Parser (JLPT N5–N1)
  const parsedStruct =
    rawPhraseInput || rawSentenceInput
      ? parseAndEvaluateComposition({
          grammar,
          rule,
          vocabulary,
          userInput: rawPhraseInput || rawSentenceInput,
        })
      : null;

  if (!matchedSelectedDirect && !matchedOtherRuleForSameVocab && parsedStruct) {
    if (parsedStruct.status === 'CORRECT' && parsedStruct.matchedVariant) {
      activeRule = {
        ...rule,
        suffixJa: parsedStruct.matchedVariant.fullSuffixJa,
        suffixKana: parsedStruct.matchedVariant.fullSuffixKana,
      };
      matchedOtherRuleForSameVocab = true;
    }
  }

  if (!matchedSelectedDirect && !matchedOtherRuleForSameVocab && alternateVocabularyPool.length > 0) {
    const candidateRules = grammar.compatibilityRules.length > 0 ? grammar.compatibilityRules : [rule];
    for (const altV of alternateVocabularyPool) {
      if (altV.id === vocabulary.id) continue;
      for (const altR of candidateRules) {
        if (!isVocabCompatibleWithRule(altV, altR)) continue;
        if (!isSemanticallyCompatiblePair(grammar, altR, altV)) continue;
        try {
          const altConj = conjugateWord(
            {
              id: altV.id,
              kanji: altV.kanji,
              hiragana: altV.hiragana,
              wordTypeCode: altV.wordTypeCode,
              verbGroupCode: altV.verbGroupCode,
              transitivity: altV.transitivity,
            },
            altR.requiredConjugation
          );
          const altComp = resolveGrammarComposition({
            grammar,
            rule: altR,
            vocabulary: altV,
            conjugation: altConj,
          });
          const altExpanded = expandNaturalPoliteEquivalents(
            altV,
            altR,
            altComp.acceptedEquivalentKanji,
            altComp.acceptedEquivalentKana
          );
          if (
            checkMatchesList(rawPhraseInput || rawSentenceInput, altExpanded.kanji, altExpanded.kana)
          ) {
            activeVocab = altV;
            activeRule = altR;
            matchedAltWord = {
              kanji: altV.kanji,
              hiragana: altV.hiragana,
              meaningVi: altV.primaryMeaningVi,
              wordTypeCode: altV.wordTypeCode,
            };
            isCustomWordAccepted = true;
            break;
          }
        } catch {
          // skip incompatible conjugation
        }
      }
      if (isCustomWordAccepted) break;
    }
  }

  const conj =
    activeVocab.id === vocabulary.id && activeRule === rule
      ? primaryConj
      : conjugateWord(
          {
            id: activeVocab.id,
            kanji: activeVocab.kanji,
            hiragana: activeVocab.hiragana,
            wordTypeCode: activeVocab.wordTypeCode,
            verbGroupCode: activeVocab.verbGroupCode,
            transitivity: activeVocab.transitivity,
          },
          activeRule.requiredConjugation
        );

  const composition =
    activeVocab.id === vocabulary.id && activeRule === rule
      ? primaryComp
      : resolveGrammarComposition({
          grammar,
          rule: activeRule,
          vocabulary: activeVocab,
          conjugation: conj,
        });

  const expandedEquiv = expandNaturalPoliteEquivalents(
    activeVocab,
    activeRule,
    composition.acceptedEquivalentKanji,
    composition.acceptedEquivalentKana
  );

  const prefixJa = composition.leadingJa;
  const prefixKana = composition.leadingKana;
  const suffixJa = composition.trailingJa;
  const suffixKana = composition.trailingKana;

  const expectedSegmentKanji = composition.expectedSegmentKanji;
  const expectedSegmentKana = composition.expectedSegmentKana;

  const normSegKanji = normalizeJapaneseInput(katakanaToHiragana(expectedSegmentKanji));
  const normSegKana = normalizeJapaneseInput(katakanaToHiragana(expectedSegmentKana));
  const normRomajiSeg = normalizeRomajiInput(kanaToRomaji(expectedSegmentKana));

  const acceptedNormSet = new Set<string>([normSegKanji, normSegKana]);
  const acceptedRomajiSet = new Set<string>([normRomajiSeg]);
  for (const eq of expandedEquiv.kanji) {
    acceptedNormSet.add(normalizeJapaneseInput(katakanaToHiragana(eq)));
  }
  for (const eq of expandedEquiv.kana) {
    const n = normalizeJapaneseInput(katakanaToHiragana(eq));
    acceptedNormSet.add(n);
    acceptedRomajiSet.add(normalizeRomajiInput(kanaToRomaji(eq)));
  }

  // Evaluate real-world semantic plausibility of what the user ACTUALLY typed (Kanji OR Hiragana!)
  const semanticCheck = evaluateSemanticPlausibility(primarySubmittedText);

  const prefixJaNorm = normalizeJapaneseInput(katakanaToHiragana(prefixJa));
  const prefixKanaNorm = normalizeJapaneseInput(katakanaToHiragana(prefixKana));
  const prefixBareNorm = prefixJaNorm.replace(/[、,。.\s]+$/g, '');
  const prefixBareKanaNorm = prefixKanaNorm.replace(/[、,。.\s]+$/g, '');
  const suffixJaNorm = normalizeJapaneseInput(katakanaToHiragana(suffixJa));
  const suffixKanaNorm = normalizeJapaneseInput(katakanaToHiragana(suffixKana));

  // If learner left Field #1 empty and only typed Field #2 (full sentence),
  // extract the matching segment from the full sentence if present so they are still graded fairly!
  let effectivePhraseInput = rawPhraseInput;
  if (!effectivePhraseInput && rawSentenceInput) {
    const normSent = normalizeJapaneseInput(katakanaToHiragana(rawSentenceInput));
    let foundEq: string | null = null;
    for (const eq of composition.acceptedEquivalentKanji) {
      if (normSent.includes(normalizeJapaneseInput(katakanaToHiragana(eq)))) {
        foundEq = eq;
        break;
      }
    }
    if (!foundEq) {
      for (const eq of composition.acceptedEquivalentKana) {
        if (normSent.includes(normalizeJapaneseInput(katakanaToHiragana(eq)))) {
          foundEq = eq;
          break;
        }
      }
    }
    effectivePhraseInput = foundEq ?? rawSentenceInput;
  }

  const normUser = normalizeJapaneseInput(katakanaToHiragana(effectivePhraseInput));
  const normUserNoComma = normUser.replace(/[、,。.\s]/g, '');
  const normRomajiUser = normalizeRomajiInput(effectivePhraseInput);

  const matchedFullSegment =
    acceptedNormSet.has(normUser) ||
    Array.from(acceptedNormSet).some((acc) => acc.replace(/[、,。.\s]/g, '') === normUserNoComma) ||
    (normRomajiUser.length > 0 && acceptedRomajiSet.has(normRomajiUser));

  // Detect WORD-ORDER REVERSAL (e.g. typing 飲むこれ instead of これを飲む, or 勉強するそして instead of そして、勉強する, or たいです食べ instead of 食べたいです)
  const normConjKanji = normalizeJapaneseInput(katakanaToHiragana(conj.conjugatedKanji));
  const normConjKana = normalizeJapaneseInput(katakanaToHiragana(conj.conjugatedKana));
  const prefixTokenNoParticle =
    composition.particleJa && prefixBareNorm.endsWith(composition.particleJa)
      ? prefixBareNorm.slice(0, -composition.particleJa.length)
      : prefixBareNorm;
  const prefixTokenKanaNoParticle =
    composition.particleKana && prefixBareKanaNorm.endsWith(composition.particleKana)
      ? prefixBareKanaNorm.slice(0, -composition.particleKana.length)
      : prefixBareKanaNorm;

  // Collect all valid leading/trailing variant tokens from accepted equivalents so reversed-order & missing-particle
  // checks work across ALL variants (e.g. これ/それ/あれ/どれ, この/その/あの/どの, ここ/そこ/あそこ/どこ)!
  const variantLeadingTokens = new Set<string>([prefixBareNorm, prefixBareKanaNorm, prefixTokenNoParticle, prefixTokenKanaNoParticle].filter(Boolean));
  const variantTrailingTokens = new Set<string>([suffixJaNorm, suffixKanaNorm].filter(Boolean));
  for (const eq of [...composition.acceptedEquivalentKanji, ...composition.acceptedEquivalentKana]) {
    const nEq = normalizeJapaneseInput(katakanaToHiragana(eq)).replace(/[、,。.\s]/g, '');
    const kIdx = nEq.indexOf(normConjKanji);
    const hIdx = kIdx === -1 ? nEq.indexOf(normConjKana) : -1;
    const wIdx = kIdx !== -1 ? kIdx : hIdx;
    const wLen = kIdx !== -1 ? normConjKanji.length : normConjKana.length;
    if (wIdx > 0) {
      const lead = nEq.slice(0, wIdx);
      variantLeadingTokens.add(lead);
      if (composition.particleJa && lead.endsWith(composition.particleJa)) {
        variantLeadingTokens.add(lead.slice(0, -composition.particleJa.length));
      }
    }
    if (wIdx !== -1 && wIdx + wLen < nEq.length) {
      variantTrailingTokens.add(nEq.slice(wIdx + wLen));
    }
  }

  let wordOrderError = false;
  if (!matchedFullSegment) {
    // Case A: grammar_before_word reversed -> user put conjugated word BEFORE ANY leading grammar variant (e.g. 飲むこれ / 飲むそれ / 飲むあれ / 飲むどれ / 本この)
    for (const leadTok of variantLeadingTokens) {
      if (
        leadTok.length > 0 &&
        ((normUserNoComma.startsWith(normConjKanji) && normUserNoComma.endsWith(leadTok)) ||
          (normUserNoComma.startsWith(normConjKana) && normUserNoComma.endsWith(leadTok)))
      ) {
        wordOrderError = true;
        break;
      }
    }
    // Case B: word_before_grammar reversed -> user put trailing grammar token BEFORE conjugated word
    if (!wordOrderError) {
      for (const trailTok of variantTrailingTokens) {
        if (
          trailTok.length > 0 &&
          ((normUserNoComma.startsWith(trailTok) && normUserNoComma.endsWith(normConjKanji)) ||
            (normUserNoComma.startsWith(trailTok) && normUserNoComma.endsWith(normConjKana)))
        ) {
          wordOrderError = true;
          break;
        }
      }
    }
  }

  // Detect MISSING PARTICLE (e.g. これ飲む / それ飲む / あれ飲む missing を, or 本あります missing が)
  let missingParticleHintVi: string | null = null;
  if (!matchedFullSegment && !wordOrderError && composition.particleJa) {
    for (const eq of [...composition.acceptedEquivalentKanji, ...composition.acceptedEquivalentKana]) {
      const nEq = normalizeJapaneseInput(katakanaToHiragana(eq)).replace(/[、,。.\s]/g, '');
      const kIdx = nEq.indexOf(normConjKanji);
      const hIdx = kIdx === -1 ? nEq.indexOf(normConjKana) : -1;
      const wIdx = kIdx !== -1 ? kIdx : hIdx;
      const wLen = kIdx !== -1 ? normConjKanji.length : normConjKana.length;
      if (wIdx === -1) continue;
      const lead = nEq.slice(0, wIdx);
      const word = nEq.slice(wIdx, wIdx + wLen);
      const trail = nEq.slice(wIdx + wLen);
      const leadNoPt = lead.endsWith(composition.particleJa) ? lead.slice(0, -composition.particleJa.length) : lead;
      const trailNoPt = trail.startsWith(composition.particleJa) ? trail.slice(composition.particleJa.length) : trail;
      if (normUserNoComma === `${leadNoPt}${word}${trailNoPt}` && normUserNoComma !== nEq) {
        missingParticleHintVi = `Bạn đã đúng thứ tự từ nhưng thiếu trợ từ 「${composition.particleJa}」! Hãy thêm 「${composition.particleJa}」 để thành 「${eq}」.`;
        break;
      }
    }
  }

  const hasPrefix =
    !prefixBareNorm ||
    normUserNoComma.startsWith(prefixBareNorm) ||
    (prefixBareKanaNorm.length > 0 && normUserNoComma.startsWith(prefixBareKanaNorm)) ||
    matchedFullSegment;

  const hasSuffix =
    !suffixJaNorm ||
    normUserNoComma.endsWith(suffixJaNorm) ||
    (suffixKanaNorm.length > 0 && normUserNoComma.endsWith(suffixKanaNorm)) ||
    matchedFullSegment;

  let strippedUserForConj = normUserNoComma;
  if (matchedFullSegment) {
    strippedUserForConj = conj.conjugatedKana;
  } else if (wordOrderError) {
    // Extract the conjugated word part even when reversed so we can tell them conjugation was right but ORDER was wrong!
    if (normUserNoComma.startsWith(normConjKanji)) strippedUserForConj = normConjKanji;
    else if (normUserNoComma.startsWith(normConjKana)) strippedUserForConj = normConjKana;
    else if (normUserNoComma.endsWith(normConjKanji)) strippedUserForConj = normConjKanji;
    else if (normUserNoComma.endsWith(normConjKana)) strippedUserForConj = normConjKana;
  } else {
    // Strip leading grammar (with or without particle)
    if (prefixBareNorm && strippedUserForConj.startsWith(prefixBareNorm) && strippedUserForConj.length > prefixBareNorm.length) {
      strippedUserForConj = strippedUserForConj.slice(prefixBareNorm.length);
    } else if (
      prefixBareKanaNorm &&
      strippedUserForConj.startsWith(prefixBareKanaNorm) &&
      strippedUserForConj.length > prefixBareKanaNorm.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(prefixBareKanaNorm.length);
    } else if (
      prefixTokenNoParticle &&
      strippedUserForConj.startsWith(prefixTokenNoParticle) &&
      strippedUserForConj.length > prefixTokenNoParticle.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(prefixTokenNoParticle.length);
    } else if (
      prefixTokenKanaNoParticle &&
      strippedUserForConj.startsWith(prefixTokenKanaNoParticle) &&
      strippedUserForConj.length > prefixTokenKanaNoParticle.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(prefixTokenKanaNoParticle.length);
    }
    // Strip trailing grammar (with or without leading particle)
    const suffixWithoutParticle =
      composition.particleJa && suffixJaNorm.startsWith(composition.particleJa)
        ? suffixJaNorm.slice(composition.particleJa.length)
        : '';
    if (suffixJaNorm && strippedUserForConj.endsWith(suffixJaNorm) && strippedUserForConj.length > suffixJaNorm.length) {
      strippedUserForConj = strippedUserForConj.slice(0, strippedUserForConj.length - suffixJaNorm.length);
    } else if (
      suffixKanaNorm &&
      strippedUserForConj.endsWith(suffixKanaNorm) &&
      strippedUserForConj.length > suffixKanaNorm.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(0, strippedUserForConj.length - suffixKanaNorm.length);
    } else if (
      suffixWithoutParticle &&
      strippedUserForConj.endsWith(suffixWithoutParticle) &&
      strippedUserForConj.length > suffixWithoutParticle.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(0, strippedUserForConj.length - suffixWithoutParticle.length);
    }
  }

  const conjugationCheck = checkConjugationAnswer(
    {
      id: activeVocab.id,
      kanji: activeVocab.kanji,
      hiragana: activeVocab.hiragana,
      wordTypeCode: activeVocab.wordTypeCode,
      verbGroupCode: activeVocab.verbGroupCode,
      transitivity: activeVocab.transitivity,
    },
    activeRule.requiredConjugation,
    strippedUserForConj || effectivePhraseInput
  );

  const isGrammarCorrect = requireFullGrammarSegment
    ? conjugationCheck.isCorrect && matchedFullSegment
    : conjugationCheck.isCorrect &&
      (matchedFullSegment ||
        normUser === normalizeJapaneseInput(conj.conjugatedKanji) ||
        normUser === normalizeJapaneseInput(conj.conjugatedKana) ||
        conjugationCheck.matchedBy === 'romaji');

  const suggestedFullSentenceJa = composition.suggestedFullSentenceJa;
  const suggestedFullSentenceKana = composition.suggestedFullSentenceKana;
  const suggestedFullSentenceVi = composition.suggestedFullSentenceVi;

  // Build phrase-level feedback (ALWAYS echoing what the learner actually typed!)
  let isSentenceNatural = semanticCheck.isPlausible;
  const feedbackVi: string[] = [];
  const displayedUserInput = rawPhraseInput || rawSentenceInput;
  const scriptBadgeVi =
    inputScript === 'hiragana'
      ? 'Hiragana'
      : inputScript === 'kanji_mixed'
        ? 'Kanji/Hiragana'
        : inputScript === 'katakana'
          ? 'Katakana'
          : inputScript === 'romaji'
            ? 'Romaji'
            : 'Văn bản';

  if (!semanticCheck.isPlausible) {
    feedbackVi.push(`📝 Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」.`);
    feedbackVi.push(`❌ ${semanticCheck.reasonVi}`);
  } else if (conjugationCheck.isCorrect && isGrammarCorrect) {
    if (isCustomWordAccepted && matchedAltWord) {
      feedbackVi.push(
        `✅ Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」 — sử dụng từ khác 「${matchedAltWord.kanji || matchedAltWord.hiragana} (${matchedAltWord.hiragana}: ${matchedAltWord.meaningVi})」 với mẫu 「${grammar.titleJa}」 hoàn toàn đúng ngữ pháp và hợp nghĩa thực tế!`
      );
    } else {
      feedbackVi.push(
        `✅ Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」 — chia thể & ghép đúng vị trí (${composition.positionLabelVi})!`
      );
    }
    feedbackVi.push(`✅ Dạng chia chuẩn: ${conj.conjugatedKanji} (${conj.conjugatedKana}) · Trọn cụm: ${expectedSegmentKanji} (${expectedSegmentKana}).`);
  } else if (wordOrderError) {
    feedbackVi.push(`📝 Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」.`);
    feedbackVi.push(
      `❌ Sai trật tự từ tiếng Nhật! Bạn đang đặt ngược vị trí giữa từ vựng và mẫu ngữ pháp.`
    );
    feedbackVi.push(
      `👉 Quy tắc vị trí (${composition.positionLabelVi}): ${composition.analysisStepsVi[0] ?? ''} Cụm đúng phải là 「${expectedSegmentKanji}」 (${expectedSegmentKana}).`
    );
  } else if (missingParticleHintVi) {
    feedbackVi.push(`📝 Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」.`);
    feedbackVi.push(`⚠️ ${missingParticleHintVi}`);
  } else if (conjugationCheck.isCorrect && !isGrammarCorrect) {
    feedbackVi.push(`📝 Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」.`);
    feedbackVi.push(`✅ Bạn đã chia đúng dạng từ gốc: ${conj.conjugatedKanji} (${conj.conjugatedKana}).`);
    if (!hasPrefix && prefixJa) {
      feedbackVi.push(
        `⚠️ Bạn chưa đặt thành phần đứng trước "${prefixJa}"! Hãy gõ trọn cụm "${expectedSegmentKanji}" (${expectedSegmentKana}).`
      );
    }
    if (!hasSuffix && suffixJa) {
      feedbackVi.push(
        `⚠️ Bạn chưa nhập kèm đầy đủ mẫu ngữ pháp "${suffixJa}" ở sau! Hãy gõ trọn cụm "${expectedSegmentKanji}" (${expectedSegmentKana}).`
      );
    }
    if (hasPrefix && hasSuffix) {
      feedbackVi.push(`👉 Cụm ngữ pháp đúng đầy đủ: ${expectedSegmentKanji} (${expectedSegmentKana}).`);
    }
  } else {
    feedbackVi.push(`📝 Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」.`);
    feedbackVi.push(`❌ ${conjugationCheck.explanationVi}`);
    if (!hasPrefix && prefixJa) {
      feedbackVi.push(`⚠️ Nhớ đặt "${prefixJa}" đứng TRƯỚC từ đã chia.`);
    }
    if (!hasSuffix && suffixJa) {
      feedbackVi.push(
        `⚠️ Đồng thời nhớ ghép mẫu ngữ pháp "${suffixJa}" vào sau → trọn cụm đúng là: ${expectedSegmentKanji} (${expectedSegmentKana}).`
      );
    } else {
      feedbackVi.push(`👉 Cụm ngữ pháp đúng đầy đủ: ${expectedSegmentKanji} (${expectedSegmentKana}).`);
    }
  }

  if (composition.needsVerification && composition.verificationReasonVi) {
    feedbackVi.push(`🔎 Lưu ý kiểm chứng ngữ cảnh: ${composition.verificationReasonVi}`);
  }

  // Detailed Full-Sentence Evaluation (Field #2)
  let sentenceEvaluation: SentenceEvaluationResult | null = null;
  if (rawSentenceInput.length > 0) {
    const normSentence = normalizeJapaneseInput(katakanaToHiragana(rawSentenceInput));
    const sentFeedback: string[] = [];
    const sentSuggestions: string[] = [];

    // Locate target segment in sentence (Kanji, Kana, or accepted equivalent)
    let matchedSegment: string | null = null;
    let segIdx = -1;
    let segLen = 0;

    for (const candidate of [...expandedEquiv.kanji, ...expandedEquiv.kana]) {
      const normCand = normalizeJapaneseInput(katakanaToHiragana(candidate));
      const idx = normSentence.indexOf(normCand);
      if (idx !== -1) {
        matchedSegment = candidate;
        segIdx = idx;
        segLen = normCand.length;
        break;
      }
    }

    const hasTargetSegment = matchedSegment !== null;
    let score = 0;

    if (hasTargetSegment) {
      score += 50;
      sentFeedback.push(`✅ Câu có chứa đúng cụm ngữ pháp mục tiêu 「${matchedSegment}」.`);
    } else {
      if (normSentence.includes(normConjKanji) || normSentence.includes(normConjKana)) {
        sentFeedback.push(
          `⚠️ Câu đã có dạng chia "${conj.conjugatedKanji}" nhưng thiếu đầy đủ khung mẫu "${expectedSegmentKanji}".`
        );
        if (prefixJa && !normSentence.includes(prefixBareNorm) && !normSentence.includes(prefixBareKanaNorm)) {
          sentSuggestions.push(`Thêm 「${prefixJa}」 vào trước "${conj.conjugatedKanji}".`);
        }
        if (suffixJa && !normSentence.includes(suffixJaNorm) && !normSentence.includes(suffixKanaNorm)) {
          sentSuggestions.push(`Ghép thêm 「${suffixJa}」 vào sau "${conj.conjugatedKanji}".`);
        }
      } else {
        sentFeedback.push(
          `❌ Câu hoàn chỉnh chưa chứa cụm ngữ pháp chuẩn "${expectedSegmentKanji}" (${expectedSegmentKana}).`
        );
        sentSuggestions.push(`Hãy đưa cụm "${expectedSegmentKanji}" vào đúng vị trí trong câu.`);
      }
      isSentenceNatural = false;
    }

    const beforeText = hasTargetSegment
      ? normSentence.slice(0, segIdx).replace(/[、。！？,.!?\s]/g, '')
      : '';
    const afterText = hasTargetSegment
      ? normSentence.slice(segIdx + segLen).replace(/[、。！？,.!?\s]/g, '')
      : '';

    const hasContextBefore = beforeText.length >= 2;
    const segmentCanEndSentence =
      composition.position === 'sentence_initial' ||
      composition.position === 'pre_word_argument' ||
      rule.followingClauseType === 'sentence_end' ||
      /(です|ます|ません|ました|でした|ない|たい|ください|ましょう|だ|た|か|ね|よ|る|う|く|ぐ|す|つ|ぬ|ぶ|む)$/.test(expectedSegmentKanji) &&
        composition.position !== 'mid_clause_connector';
    const needsFollowingClause = !segmentCanEndSentence;
    const hasFollowingClause = needsFollowingClause ? afterText.length >= 2 : true;

    if (hasTargetSegment) {
      if (hasContextBefore) {
        score += 20;
        sentFeedback.push('✅ Đã bổ sung ngữ cảnh/chủ ngữ/tân ngữ phía trước tự nhiên.');
      } else if (!needsFollowingClause) {
        sentFeedback.push('⚠️ Câu mới chỉ lặp lại cụm ngữ pháp — nên thêm chủ ngữ, thời gian hoặc ngữ cảnh để thành câu hoàn chỉnh.');
        sentSuggestions.push(`Ví dụ mẫu: ${suggestedFullSentenceJa}`);
      } else {
        score += 10;
      }

      if (needsFollowingClause) {
        if (hasFollowingClause) {
          score += 20;
          sentFeedback.push('✅ Đã có vế sau hoàn chỉnh phù hợp với cấu trúc mẫu ngữ pháp!');
        } else {
          isSentenceNatural = false;
          sentFeedback.push(
            `⚠️ Mẫu "${grammar.titleJa}" cần có vế sau hoàn chỉnh. Gợi ý: ${rule.followingClauseHintVi}`
          );
          sentSuggestions.push(`Thêm vế kết quả/hành động phía sau "${matchedSegment}", ví dụ: ${suggestedFullSentenceJa}`);
        }
      } else {
        score += 20;
      }
    }

    const hasProperEnding =
      /[。！？!?]$/.test(rawSentenceInput) ||
      /(ます|ません|ました|でした|です|ない|ないよ|ないね|た|だ|よ|ね|か|ください|ましょう|たい|思う|思います|る|う|く|ぐ|す|つ|ぬ|ぶ|む)$/.test(
        rawSentenceInput.replace(/[。！？!?\s]+$/, '')
      );

    if (hasTargetSegment && hasProperEnding) {
      score += 10;
    } else if (hasTargetSegment && !hasProperEnding) {
      sentSuggestions.push('Nên kết thúc câu bằng dấu chấm 「。」 hoặc đuôi vị ngữ hoàn chỉnh (ます/です/た/ない...).');
    }

    if (hasTargetSegment && !hasContextBefore && afterText.length === 0) {
      score = Math.min(score, 65);
    }

    if (!semanticCheck.isPlausible) {
      score = Math.min(score, 35);
      isSentenceNatural = false;
      sentFeedback.push(`❌ Kiểm tra ngữ nghĩa thực tế: ${semanticCheck.reasonVi}`);
      sentSuggestions.push(`Thay đổi từ vựng hoặc trợ từ để câu mang ý nghĩa hợp lý ngoài thực tế (VD: ${suggestedFullSentenceJa}).`);
    }

    const status: SentenceEvaluationResult['status'] =
      !semanticCheck.isPlausible
        ? 'needs_improvement'
        : score >= 85
          ? 'excellent'
          : score >= 65
            ? 'good'
            : 'needs_improvement';

    sentenceEvaluation = {
      submittedSentence: rawSentenceInput,
      hasTargetSegment,
      matchedSegment,
      hasContextBefore,
      hasFollowingClause,
      hasProperEnding,
      score,
      status,
      feedbackVi: sentFeedback,
      suggestionsVi: sentSuggestions,
    };

    if (!hasTargetSegment) {
      feedbackVi.push(
        `⚠️ Câu tự đặt chưa chứa cụm ngữ pháp đúng "${expectedSegmentKanji}" (${expectedSegmentKana}).`
      );
    } else if (!hasFollowingClause) {
      feedbackVi.push(
        `⚠️ Mẫu "${grammar.titleJa}" cần có vế sau hoàn chỉnh. Gợi ý: ${rule.followingClauseHintVi}`
      );
    } else if (status === 'excellent') {
      feedbackVi.push(`🌟 Câu hoàn chỉnh bạn tự đặt rất tự nhiên (${score}/100 điểm)!`);
    } else {
      feedbackVi.push(`👍 Câu hoàn chỉnh đạt ${score}/100 điểm — xem gợi ý nâng cấp bên dưới.`);
    }
  }

  const formMeta = getFormMetadata(activeRule.requiredConjugation);
  const breakdownVi: Array<{ segment: string; roleVi: string }> = [];
  if (prefixJa) {
    breakdownVi.push({
      segment: prefixJa !== prefixKana ? `${prefixJa} (${prefixKana})` : prefixJa,
      roleVi: `${composition.positionLabelVi} — đứng trước từ cho mẫu "${grammar.titleJa}" (${grammar.meaningVi})`,
    });
  }
  breakdownVi.push(
    {
      segment: activeVocab.kanji ? `${activeVocab.kanji} (${activeVocab.hiragana})` : activeVocab.hiragana,
      roleVi: `${activeVocab.wordTypeNameVi} — nghĩa: "${activeVocab.primaryMeaningVi}"`,
    },
    {
      segment: `${conj.conjugatedKanji} (${conj.conjugatedKana})`,
      roleVi: `${formMeta.nameVi} (${formMeta.nameJa}) — ${conj.ruleExplanationVi}`,
    }
  );
  if (suffixJa) {
    breakdownVi.push({
      segment: suffixJa !== suffixKana ? `${suffixJa} (${suffixKana})` : suffixJa,
      roleVi: `Thành phần ngữ pháp "${grammar.titleJa}" (${grammar.meaningVi})`,
    });
  }

  const userInputAnalysis: UserInputAnalysis = {
    submittedInput: displayedUserInput,
    inputScript,
    matchedAlternativeWord: matchedAltWord,
    isCustomWordAccepted,
    isSemanticallyPlausible: semanticCheck.isPlausible,
    semanticVerdict: semanticCheck.verdict,
    semanticReasonVi: semanticCheck.reasonVi,
    translationEstimateVi: semanticCheck.translationEstimateVi,
  };

  // STRICT STRUCTURAL GATE: If the Structural Parser detected a missing or wrong required particle,
  // NEVER mark overallPassed = true (and never award completion XP).
  const structuralParticleFailed =
    !isCustomWordAccepted &&
    parsedStruct !== null &&
    !parsedStruct.particleValidation.passed;

  const finalGrammarCorrect = structuralParticleFailed ? false : isGrammarCorrect;
  if (structuralParticleFailed && parsedStruct) {
    feedbackVi.unshift(`❌ ${parsedStruct.diagnosticVi}`);
  }

  return {
    isConjugationCorrect: conjugationCheck.isCorrect,
    isGrammarCorrect: finalGrammarCorrect,
    isSentenceNatural,
    overallPassed:
      !structuralParticleFailed &&
      conjugationCheck.isCorrect &&
      finalGrammarCorrect &&
      isSentenceNatural &&
      semanticCheck.isPlausible,
    conjugationCheck,
    expectedSegmentKanji,
    expectedSegmentKana,
    expectedSegmentMeaningVi: composition.expectedSegmentMeaningVi,
    suggestedFullSentenceJa,
    suggestedFullSentenceKana,
    suggestedFullSentenceVi,
    breakdownVi,
    feedbackVi,
    sentenceEvaluation,
    composition,
    wordOrderError,
    missingParticleHintVi,
    needsVerification: composition.needsVerification,
    userInputAnalysis,
  };
}

export interface SentenceOrderCheckResult {
  isCorrect: boolean;
  assembledJa: string;
  expectedJa: string;
  explanationVi: string;
}

export function evaluateSentenceTileOrder(
  selectedTokens: string[],
  expectedTokens: string[]
): SentenceOrderCheckResult {
  const assembledJa = selectedTokens.join('');
  const expectedJa = expectedTokens.join('');
  const isCorrect =
    normalizeJapaneseInput(assembledJa) === normalizeJapaneseInput(expectedJa);

  if (isCorrect) {
    return {
      isCorrect: true,
      assembledJa,
      expectedJa,
      explanationVi: 'Chính xác! Trật tự từ và trợ từ hoàn toàn tự nhiên theo ngữ pháp tiếng Nhật.',
    };
  }

  // Find first mismatch index for helpful guidance
  let firstMismatch = 0;
  while (
    firstMismatch < selectedTokens.length &&
    firstMismatch < expectedTokens.length &&
    selectedTokens[firstMismatch] === expectedTokens[firstMismatch]
  ) {
    firstMismatch += 1;
  }

  return {
    isCorrect: false,
    assembledJa,
    expectedJa,
    explanationVi: `Chưa đúng ở vị trí số ${firstMismatch + 1}: cần đặt "${expectedTokens[firstMismatch] ?? ''}" trước. Câu chuẩn: ${expectedJa}`,
  };
}
