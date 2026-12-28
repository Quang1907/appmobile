import type {
  CompatibleVocabMatch,
  GrammarCompatibilityRule,
  GrammarItem,
  UserInputAnalysis,
  VocabularyItem,
} from '../../types/index.js';
import { conjugateWord } from '../conjugation.js';
import {
  isSemanticallyCompatiblePair,
  resolveGrammarComposition,
} from '../grammarComposition.js';
import { katakanaToHiragana } from '../kanaRomaji.js';
import { analyzeJapaneseSentenceWithReasoning } from '../reasoning/index.js';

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
    if (
      vocab.transitivity !== rule.transitivityFilter &&
      vocab.transitivity !== 'both'
    ) {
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
        | 'slug'
        | 'titleJa'
        | 'meaningVi'
        | 'summaryVi'
        | 'detailedExplanationVi'
        | 'nuanceVi'
        | 'patterns'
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
        break;
      } catch {
        // Skip words that cannot legally conjugate into required form
      }
    }
  }

  return matches;
}

/**
 * Checks real-world semantic plausibility for BOTH Kanji and Hiragana user inputs
 * (e.g. rejects "机を食べたいです / つくえをたべたいです", "本を飲む / ほんをのむ", "運動にある", "手袋が行った").
 */
export function evaluateSemanticPlausibility(text: string): {
  isPlausible: boolean;
  verdict: UserInputAnalysis['semanticVerdict'];
  reasonVi: string;
  translationEstimateVi: string | null;
} {
  const clean = (text || '').trim();
  if (!clean) {
    return {
      isPlausible: true,
      verdict: 'plausible',
      reasonVi: '',
      translationEstimateVi: null,
    };
  }

  const hiraNorm = katakanaToHiragana(clean).replace(/\s+/g, '');

  const IMPLAUSIBLE_RULES: Array<{ re: RegExp; reasonVi: string }> = [
    {
      re: /(本|ほん|机|つくえ|車|くるま|猫|ねこ|犬|いぬ|靴|くつ|服|ふく|石|いし|電話|でんわ|ぱそこん|傘|かさ|時計|とけい|鉛筆|えんぴつ|家|いえ|学校|がっこう|駅|えき)を(飲|の)(む|み|ん|ま|め|も)/,
      reasonVi:
        'Câu không hợp thực tế: động từ 「飲む (uống)」 chỉ dùng cho chất lỏng/đồ uống hoặc thuốc, không thể uống đồ vật rắn/địa điểm.',
    },
    {
      re: /(水|みず|お茶|おちゃ|こーひー|じゅーす|お酒|おさけ|びーる|牛乳|ぎゅうにゅう|紅茶|こうちゃ|本|ほん|机|つくえ|車|くるま|靴|くつ|服|ふく|石|いし|電話|でんわ|ぱそこん|傘|かさ|時計|とけい|鉛筆|えんぴつ|家|いえ|学校|がっこう|駅|えき|仕事|しごと|勉強|べんきょう)を(食|た)べ/,
      reasonVi:
        'Câu không hợp thực tế: động từ 「食べる (ăn)」 chỉ dùng cho thức ăn rắn/món ăn, không thể 「ăn」 đồ uống (như 水, お茶, コーヒー) hay đồ vật không ăn được (như 机, 本). Với đồ uống hãy dùng 「飲む (uống)」!',
    },
    {
      re: /(水|みず|お茶|おちゃ|こーひー|ご飯|ごはん|机|つくえ|車|くるま|靴|くつ|りんご)を(読|よ)(む|み|ん|ま|め|も)/,
      reasonVi:
        'Câu không hợp thực tế: động từ 「読む (đọc)」 phải đi với văn bản như sách (本), báo (新聞), thư (手紙), tài liệu...',
    },
    {
      re: /(運動|うんどう|仕事|しごと|勉強|べんきょう|食事|しょくじ)にある/,
      reasonVi:
        'Câu không tự nhiên: 「にある」 dùng để chỉ nơi tồn tại (địa điểm cụ thể như 家にある, 公園にある), không gắn sau danh từ hành động.',
    },
    {
      re: /(私|わたし|僕|ぼく)(は|が)[^。]{0,12}(お[^。]{1,6}にな(る|り)|いらっしゃ|おっしゃ|なさ(る|い)|召し上が|めしあが|ご覧にな|ごらんにな)/,
      reasonVi:
        'Lỗi vị thế Tôn kính ngữ (尊敬語): Không được dùng Tôn kính ngữ cho hành động của chính bản thân (私/僕)! Tôn kính ngữ chỉ dùng cho người trên (先生 / 社長 / お客様).',
    },
    {
      re: /(先生|せんせい|社長|しゃちょう|部長|ぶちょう|お客様|おきゃくさま)(は|が)[^。]{0,12}(お[^。]{1,6}しま|いたしま|参りま|まいりま|拝見|はいけん|申し上げ|もうしあげ|伺いま|うかがいま)/,
      reasonVi:
        'Lỗi vị thế Khiêm nhường ngữ (謙譲語): Không được dùng Khiêm nhường ngữ cho hành động của người trên (先生 / 社長 / お客様)! Khiêm nhường ngữ chỉ dùng để hạ hành động của bản thân (私).',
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

  if (
    /[\u3040-\u309f\u30a0-\u30ff\u4e00-\u9faf]/.test(clean) &&
    clean.length >= 4
  ) {
    try {
      const reasoning = analyzeJapaneseSentenceWithReasoning({
        sentence: clean,
      });
      if (reasoning.verdict === 'SEMANTIC_ERROR') {
        return {
          isPlausible: false,
          verdict: 'implausible',
          reasonVi:
            reasoning.explanationVi ||
            'Câu chưa hợp logic thực tế theo ngữ nghĩa tiếng Nhật.',
          translationEstimateVi: reasoning.translationVi || null,
        };
      }
      if (
        reasoning.verdict === 'GRAMMAR_ERROR' &&
        reasoning.naturalness?.possibleCalque
      ) {
        return {
          isPlausible: false,
          verdict: 'grammar_error',
          reasonVi:
            reasoning.explanationVi ||
            'Câu có lỗi cấu trúc ngữ pháp hoặc dịch thẳng từng chữ (calque).',
          translationEstimateVi: reasoning.translationVi || null,
        };
      }
      return {
        isPlausible: true,
        verdict:
          reasoning.verdict === 'CONTEXT_DEPENDENT'
            ? 'context_dependent'
            : 'plausible',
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
