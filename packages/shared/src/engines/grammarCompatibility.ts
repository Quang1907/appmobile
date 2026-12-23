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

interface ClauseTemplate {
  objectPrefixJa: string;
  objectPrefixKana: string;
  objectPrefixVi: string;
  followJa: string;
  followKana: string;
  followVi: string;
}

function buildNaturalSentenceTemplate(
  vocab: VocabularyItem,
  rule: GrammarCompatibilityRule,
  grammar?: Pick<GrammarItem, 'slug' | 'titleJa' | 'meaningVi'>
): ClauseTemplate {
  const key = vocab.kanji || vocab.hiragana;
  const slug = grammar?.slug ?? '';
  const meaningShort = cleanVietnameseGloss(vocab.primaryMeaningVi);
  const wt = vocab.wordTypeCode;

  // 1. Word-type-aware copula sentence (N1はN2です)
  if (slug === 'wa-desu' || (wt.startsWith('noun_') && rule.suffixJa === 'です' && rule.followingClauseType === 'sentence_end')) {
    if (wt === 'noun_person') {
      return {
        objectPrefixJa: '田中さんは',
        objectPrefixKana: 'たなかさんは',
        objectPrefixVi: 'anh Tanaka là',
        followJa: '。',
        followKana: '。',
        followVi: `Anh Tanaka là ${meaningShort}.`,
      };
    }
    if (wt === 'noun_place') {
      return {
        objectPrefixJa: 'あそこは',
        objectPrefixKana: 'あそこは',
        objectPrefixVi: 'đằng kia là',
        followJa: '。',
        followKana: '。',
        followVi: `Đằng kia là ${meaningShort}.`,
      };
    }
    if (wt === 'noun_time') {
      return {
        objectPrefixJa: '試験は',
        objectPrefixKana: 'しけんは',
        objectPrefixVi: 'kỳ thi là',
        followJa: '。',
        followKana: '。',
        followVi: `Kỳ thi là ${meaningShort}.`,
      };
    }
    return {
      objectPrefixJa: 'これは',
      objectPrefixKana: 'これは',
      objectPrefixVi: 'đây là',
      followJa: '。',
      followKana: '。',
      followVi: `Đây là ${meaningShort}.`,
    };
  }

  // 2. Contextually natural object/subject pairings by common verb semantics
  const objectMap: Record<string, { ja: string; kana: string; vi: string }> = {
    食べる: { ja: 'ご飯を', kana: 'ごはんを', vi: 'ăn cơm' },
    飲む: { ja: 'コーヒーを', kana: 'コーヒーを', vi: 'uống cà phê' },
    読む: { ja: '本を', kana: 'ほんを', vi: 'đọc sách' },
    書く: { ja: '手紙を', kana: 'てがみを', vi: 'viết thư' },
    見る: { ja: '映画を', kana: 'えいがを', vi: 'xem phim' },
    聞く: { ja: '音楽を', kana: 'おんがくを', vi: 'nghe nhạc' },
    買う: { ja: '新しい靴を', kana: 'あたらしいくつを', vi: 'mua đôi giày mới' },
    行く: { ja: '日本へ', kana: 'にほんへ', vi: 'đi đến Nhật Bản' },
    来る: { ja: '友達が家へ', kana: 'ともだちがいえへ', vi: 'bạn đến nhà' },
    帰る: { ja: '家へ', kana: 'いえへ', vi: 'về nhà' },
    勉強する: { ja: '日本語を', kana: 'にほんごを', vi: 'học tiếng Nhật' },
    話す: { ja: '日本語で', kana: 'にほんごで', vi: 'nói bằng tiếng Nhật' },
    泳ぐ: { ja: '海で', kana: 'うみで', vi: 'bơi ở biển' },
    走る: { ja: '公園を', kana: 'こうえんを', vi: 'chạy trong công viên' },
    寝る: { ja: '夜十一時に', kana: 'よるじゅういちじに', vi: 'ngủ lúc 11 giờ tối' },
    起きる: { ja: '毎朝六時に', kana: 'まいあさろくじに', vi: 'dậy lúc 6 giờ sáng' },
    作る: { ja: '料理を', kana: 'りょうりを', vi: 'nấu ăn' },
    使う: { ja: 'パソコンを', kana: 'パソコンを', vi: 'dùng máy tính' },
    待つ: { ja: '駅で友達を', kana: 'えきでともだちを', vi: 'chờ bạn ở nhà ga' },
    撮る: { ja: '写真を', kana: 'しゃしんを', vi: 'chụp ảnh' },
    弾く: { ja: 'ピアノを', kana: 'ピアノを', vi: 'chơi đàn piano' },
    運転する: { ja: '車を', kana: 'くるまを', vi: 'lái ô tô' },
    練習する: { ja: '毎日会話を', kana: 'まいにちかいわを', vi: 'luyện hội thoại mỗi ngày' },
    準備する: { ja: '旅行を', kana: 'りょこうを', vi: 'chuẩn bị chuyến du lịch' },
  };

  const obj = wt.startsWith('verb_') ? (objectMap[key] ?? { ja: '', kana: '', vi: '' }) : { ja: '', kana: '', vi: '' };
  const actionVi = obj.vi || meaningShort;

  const followMap: Record<string, { ja: string; kana: string; vi: string }> = {
    after_action: {
      ja: '、勉強します。',
      kana: '、べんきょうします。',
      vi: wt.startsWith('verb_') ? `Sau khi ${actionVi}, tôi sẽ học bài.` : `Sau ${meaningShort}, tôi sẽ học bài.`,
    },
    sequential_action: {
      ja: '、出かけます。',
      kana: '、でかけます。',
      vi: `Sau khi ${actionVi} xong, tôi sẽ ra ngoài.`,
    },
    simultaneous_action: {
      ja: '、ノートを取ります。',
      kana: '、ノートをとります。',
      vi: `Tôi vừa ${actionVi} vừa ghi chép bài.`,
    },
    without_action: {
      ja: '、学校へ行きました。',
      kana: '、がっこうへいきました。',
      vi: `Tôi đã đến trường mà không ${actionVi}.`,
    },
    purpose_action: {
      ja: '、毎日貯金しています。',
      kana: '、まいにちちょきんしています。',
      vi: `Để ${actionVi}, tôi tiết kiệm tiền mỗi ngày.`,
    },
    reason_result: {
      ja: '、今日は休みます。',
      kana: '、きょうはやすみます。',
      vi: `Vì ${actionVi} nên hôm nay tôi xin nghỉ.`,
    },
    contrast_result: {
      ja: '、まだ上手になりません。',
      kana: '、まだじょうずになりません。',
      vi: `Dù ${actionVi} thế mà vẫn chưa giỏi lên.`,
    },
    sentence_end: {
      ja: '。',
      kana: '。',
      vi: '',
    },
    tari_pair: {
      ja: '、休んだりします。',
      kana: '、やすんだりします。',
      vi: `Tôi ${actionVi} và nghỉ ngơi.`,
    },
  };

  const follow = followMap[rule.followingClauseType] ?? {
    ja: '。',
    kana: '。',
    vi: '',
  };

  let sentenceVi = follow.vi;
  if (!sentenceVi) {
    if (slug === 'tai' || rule.suffixJa === 'たいです') sentenceVi = `Tôi muốn ${actionVi}.`;
    else if (slug === 'koto-ga-dekimasu') sentenceVi = `Tôi có thể ${actionVi}.`;
    else if (slug === 'nakereba-narimasen') sentenceVi = `Tôi phải ${actionVi}.`;
    else if (slug === 'te-mo-ii-desu') sentenceVi = `Bạn ${actionVi} cũng được.`;
    else if (slug === 'te-wa-ikemasen') sentenceVi = `Không được ${actionVi}.`;
    else if (slug === 'te-kudasai') sentenceVi = `Hãy ${actionVi} nhé.`;
    else if (slug === 'naide-kudasai') sentenceVi = `Xin đừng ${actionVi}.`;
    else if (slug === 'ta-koto-ga-aru') sentenceVi = `Tôi đã từng ${actionVi}.`;
    else if (slug === 'te-imasu') sentenceVi = `Bây giờ tôi đang ${actionVi}.`;
    else if (slug === 'to-omoimasu') sentenceVi = `Tôi nghĩ là sẽ ${actionVi}.`;
    else if (wt === 'adj_i' || wt === 'adj_na') {
      return {
        objectPrefixJa: 'これはとても',
        objectPrefixKana: 'これはとても',
        objectPrefixVi: 'cái này rất',
        followJa: '。',
        followKana: '。',
        followVi: `Cái này rất ${meaningShort}.`,
      };
    } else if (wt.startsWith('noun_') && rule.suffixJa === 'があります') {
      return {
        objectPrefixJa: 'ここに',
        objectPrefixKana: 'ここに',
        objectPrefixVi: 'ở đây có',
        followJa: '。',
        followKana: '。',
        followVi: `Ở đây có ${meaningShort}.`,
      };
    } else if (wt.startsWith('noun_') && rule.suffixJa === 'がいます') {
      return {
        objectPrefixJa: 'あそこに',
        objectPrefixKana: 'あそこに',
        objectPrefixVi: 'ở đằng kia có',
        followJa: '。',
        followKana: '。',
        followVi: `Ở đằng kia có ${meaningShort}.`,
      };
    } else {
      sentenceVi = `${grammar?.meaningVi ? cleanVietnameseGloss(grammar.meaningVi) : 'Mẫu câu'}: ${actionVi}.`;
    }
  }

  return {
    objectPrefixJa: obj.ja,
    objectPrefixKana: obj.kana,
    objectPrefixVi: obj.vi,
    followJa: follow.ja,
    followKana: follow.kana,
    followVi: sentenceVi,
  };
}

const PREFIX_KANA_MAP: Record<string, string> = {
  何も: 'なにも',
  誰も: 'だれも',
  一番: 'いちばん',
  約: 'やく',
  別に: 'べつに',
  一度に: 'いちどに',
  一体: 'いったい',
  決して: 'けっして',
  結局: 'けっきょく',
  確かに: 'たしかに',
  例えば: 'たとえば',
  再び: 'ふたたび',
  逆に: 'ぎゃくに',
  果たして: 'はたして',
  一応: 'いちおう',
  一気に: 'いっきに',
  全く: 'まったく',
  少しも: 'すこしも',
  必ず: 'かならず',
  必ずしも: 'かならずしも',
  絶対に: 'ぜったいに',
  特に: 'とくに',
  実に: 'じつに',
  本当に: 'ほんとうに',
  非常に: 'ひじょうに',
  大変: 'たいへん',
  最も: 'もっとも',
  既に: 'すでに',
  直ちに: 'ただちに',
  恐らく: 'おそらく',
  案の定: 'あんのじょう',
  案外: 'あんがい',
  相変わらず: 'あいかわらず',
  万一: 'まんいち',
  仮に: 'かりに',
  例え: 'たとえ',
};

function resolvePrefixKana(prefixJa: string): string {
  const clean = (prefixJa || '').trim();
  if (!clean) return '';
  return PREFIX_KANA_MAP[clean] ?? katakanaToHiragana(clean);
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

  const rawPhraseInput = (userConjugatedInput || '').trim();
  const rawSentenceInput = (userFullSentence || '').trim();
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

  if (!matchedSelectedDirect && alternateVocabularyPool.length > 0) {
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
    activeVocab.id === vocabulary.id && activeRule.id === rule.id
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
    activeVocab.id === vocabulary.id && activeRule.id === rule.id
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

  return {
    isConjugationCorrect: conjugationCheck.isCorrect,
    isGrammarCorrect,
    isSentenceNatural,
    overallPassed: conjugationCheck.isCorrect && isGrammarCorrect && isSentenceNatural && semanticCheck.isPlausible,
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
