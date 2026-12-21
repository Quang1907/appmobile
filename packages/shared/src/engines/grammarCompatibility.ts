import type {
  CompatibleVocabMatch,
  GrammarCompatibilityRule,
  GrammarExerciseCheckResult,
  GrammarItem,
  SentenceEvaluationResult,
  VocabularyItem,
} from '../types/index.js';
import { checkConjugationAnswer, conjugateWord, getFormMetadata } from './conjugation.js';
import { kanaToRomaji, katakanaToHiragana, normalizeJapaneseInput, normalizeRomajiInput } from './kanaRomaji.js';

/**
 * Rejects dictionary affix/counter/placeholder/multi-reading entries such as
 * `～語`, `お～`, `～円`, `(な) じゅう`, `いく; ゆく`, `いい; よい` so they never
 * pollute Grammar-Vocab or Conjugation practice exercises.
 */
const DIRTY_ENTRY_RE = /^[~～〜\-・…(（]|[~～〜…\-]$|[;；]|(\.\.\.|…)/;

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
  grammar: Pick<GrammarItem, 'id' | 'compatibilityRules'>,
  vocabularyList: VocabularyItem[]
): CompatibleVocabMatch[] {
  const matches: CompatibleVocabMatch[] = [];
  const seenVocabRule = new Set<string>();

  for (const vocab of vocabularyList) {
    for (const rule of grammar.compatibilityRules) {
      if (!isVocabCompatibleWithRule(vocab, rule)) continue;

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

        const expectedSegmentKanji = `${rule.prefixJa}${conj.conjugatedKanji}${rule.suffixJa}`;
        const expectedSegmentKana = `${rule.prefixJa}${conj.conjugatedKana}${rule.suffixKana}`;

        seenVocabRule.add(key);
        matches.push({
          vocabulary: vocab,
          rule,
          expectedConjugatedKanji: conj.conjugatedKanji,
          expectedConjugatedKana: conj.conjugatedKana,
          expectedSegmentKanji,
          expectedSegmentKana,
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

/**
 * Validates the core Sakura Japanese exercise:
 * 1. Did the learner conjugate the vocabulary correctly according to verb group / POS rules?
 * 2. Did they type the FULL grammar pattern (prefix + conjugated word + grammar suffix, e.g. なかなか使わない / 食べたあとで / 仕事のあとで)?
 * 3. If they supplied a completed sentence, evaluate target segment match, context before, following clause, ending, score, and actionable suggestions!
 */
export function validateGrammarVocabExercise(params: {
  grammar: GrammarItem;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  userConjugatedInput: string;
  userFullSentence?: string;
  requireFullGrammarSegment?: boolean;
}): GrammarExerciseCheckResult {
  const {
    grammar,
    rule,
    vocabulary,
    userConjugatedInput,
    userFullSentence,
    requireFullGrammarSegment = true,
  } = params;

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

  const prefixJa = (rule.prefixJa || '').trim();
  const prefixKana = resolvePrefixKana(prefixJa);
  const suffixJa = (rule.suffixJa || '').trim();
  const suffixKana = (rule.suffixKana || suffixJa).trim();

  const expectedSegmentKanji = `${prefixJa}${conj.conjugatedKanji}${suffixJa}`;
  const expectedSegmentKana = `${prefixKana}${conj.conjugatedKana}${suffixKana}`;

  const rawPhraseInput = (userConjugatedInput || '').trim();
  const rawSentenceInput = (userFullSentence || '').trim();

  const normSegKanji = normalizeJapaneseInput(katakanaToHiragana(expectedSegmentKanji));
  const normSegKana = normalizeJapaneseInput(katakanaToHiragana(expectedSegmentKana));
  const normRomajiSeg = normalizeRomajiInput(kanaToRomaji(expectedSegmentKana));

  const prefixJaNorm = normalizeJapaneseInput(katakanaToHiragana(prefixJa));
  const prefixKanaNorm = normalizeJapaneseInput(katakanaToHiragana(prefixKana));
  const suffixJaNorm = normalizeJapaneseInput(katakanaToHiragana(suffixJa));
  const suffixKanaNorm = normalizeJapaneseInput(katakanaToHiragana(suffixKana));

  // If learner left Field #1 empty and only typed Field #2 (full sentence),
  // extract the matching segment from the full sentence if present so they are still graded fairly!
  let effectivePhraseInput = rawPhraseInput;
  if (!effectivePhraseInput && rawSentenceInput) {
    const normSent = normalizeJapaneseInput(katakanaToHiragana(rawSentenceInput));
    if (normSent.includes(normSegKanji)) {
      effectivePhraseInput = expectedSegmentKanji;
    } else if (normSent.includes(normSegKana)) {
      effectivePhraseInput = expectedSegmentKana;
    } else {
      effectivePhraseInput = rawSentenceInput;
    }
  }

  const normUser = normalizeJapaneseInput(katakanaToHiragana(effectivePhraseInput));
  const normRomajiUser = normalizeRomajiInput(effectivePhraseInput);

  const hasPrefix =
    !prefixJaNorm ||
    normUser.startsWith(prefixJaNorm) ||
    (prefixKanaNorm.length > 0 && normUser.startsWith(prefixKanaNorm)) ||
    (normRomajiUser.length > 0 && normRomajiUser === normRomajiSeg);

  const hasSuffix =
    !suffixJaNorm ||
    normUser.endsWith(suffixJaNorm) ||
    (suffixKanaNorm.length > 0 && normUser.endsWith(suffixKanaNorm)) ||
    (normRomajiUser.length > 0 && normRomajiUser === normRomajiSeg);

  let strippedUserForConj = normUser;
  if (normRomajiUser.length > 0 && normRomajiUser === normRomajiSeg) {
    strippedUserForConj = conj.conjugatedKana;
  } else {
    // Strip prefix first
    if (prefixJaNorm && strippedUserForConj.startsWith(prefixJaNorm) && strippedUserForConj.length > prefixJaNorm.length) {
      strippedUserForConj = strippedUserForConj.slice(prefixJaNorm.length);
    } else if (
      prefixKanaNorm &&
      strippedUserForConj.startsWith(prefixKanaNorm) &&
      strippedUserForConj.length > prefixKanaNorm.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(prefixKanaNorm.length);
    }
    // Then strip suffix
    if (suffixJaNorm && strippedUserForConj.endsWith(suffixJaNorm) && strippedUserForConj.length > suffixJaNorm.length) {
      strippedUserForConj = strippedUserForConj.slice(0, strippedUserForConj.length - suffixJaNorm.length);
    } else if (
      suffixKanaNorm &&
      strippedUserForConj.endsWith(suffixKanaNorm) &&
      strippedUserForConj.length > suffixKanaNorm.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(0, strippedUserForConj.length - suffixKanaNorm.length);
    }
  }

  const conjugationCheck = checkConjugationAnswer(
    {
      id: vocabulary.id,
      kanji: vocabulary.kanji,
      hiragana: vocabulary.hiragana,
      wordTypeCode: vocabulary.wordTypeCode,
      verbGroupCode: vocabulary.verbGroupCode,
      transitivity: vocabulary.transitivity,
    },
    rule.requiredConjugation,
    strippedUserForConj || effectivePhraseInput
  );

  const matchedFullSegment =
    normUser === normSegKanji ||
    normUser === normSegKana ||
    (normRomajiUser.length > 0 && normRomajiUser === normRomajiSeg);

  const isGrammarCorrect = requireFullGrammarSegment
    ? conjugationCheck.isCorrect && matchedFullSegment
    : conjugationCheck.isCorrect &&
      (matchedFullSegment ||
        normUser === normalizeJapaneseInput(conj.conjugatedKanji) ||
        normUser === normalizeJapaneseInput(conj.conjugatedKana) ||
        conjugationCheck.matchedBy === 'romaji');

  // Build suggested natural full sentence
  const tpl = buildNaturalSentenceTemplate(vocabulary, rule, grammar);
  const suggestedFullSentenceJa = `${tpl.objectPrefixJa}${expectedSegmentKanji}${tpl.followJa}`;
  const suggestedFullSentenceKana = `${tpl.objectPrefixKana}${expectedSegmentKana}${tpl.followKana}`;
  const suggestedFullSentenceVi = tpl.followVi;

  // Build phrase-level feedback
  let isSentenceNatural = true;
  const feedbackVi: string[] = [];

  if (conjugationCheck.isCorrect && isGrammarCorrect) {
    feedbackVi.push(`✅ Chia thể chuẩn xác: ${conj.conjugatedKanji} (${conj.conjugatedKana}).`);
    feedbackVi.push(`✅ Nhập trọn cụm ngữ pháp chính xác: ${expectedSegmentKanji} (${expectedSegmentKana}).`);
  } else if (conjugationCheck.isCorrect && !isGrammarCorrect) {
    feedbackVi.push(`✅ Bạn đã chia đúng dạng từ gốc: ${conj.conjugatedKanji} (${conj.conjugatedKana}).`);
    if (!hasPrefix && prefixJa) {
      feedbackVi.push(
        `⚠️ Bạn chưa nhập kèm tiền tố/phó từ "${prefixJa}" ở đầu! Hãy gõ trọn cụm "${expectedSegmentKanji}" (${expectedSegmentKana}).`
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
    feedbackVi.push(`❌ ${conjugationCheck.explanationVi}`);
    if (!hasPrefix && prefixJa) {
      feedbackVi.push(`⚠️ Nhớ đặt tiền tố "${prefixJa}" trước từ đã chia.`);
    }
    if (!hasSuffix && suffixJa) {
      feedbackVi.push(
        `⚠️ Đồng thời nhớ ghép mẫu ngữ pháp "${suffixJa}" vào sau → trọn cụm đúng là: ${expectedSegmentKanji} (${expectedSegmentKana}).`
      );
    } else {
      feedbackVi.push(`👉 Cụm ngữ pháp đúng đầy đủ: ${expectedSegmentKanji} (${expectedSegmentKana}).`);
    }
  }

  // Detailed Full-Sentence Evaluation (Field #2)
  let sentenceEvaluation: SentenceEvaluationResult | null = null;
  if (rawSentenceInput.length > 0) {
    const normSentence = normalizeJapaneseInput(katakanaToHiragana(rawSentenceInput));
    const sentFeedback: string[] = [];
    const sentSuggestions: string[] = [];

    // Locate target segment in sentence (Kanji or Kana)
    let matchedSegment: string | null = null;
    let segIdx = -1;
    let segLen = 0;

    const kanjiIdx = normSentence.indexOf(normSegKanji);
    const kanaIdx = normSentence.indexOf(normSegKana);
    if (kanjiIdx !== -1) {
      matchedSegment = expectedSegmentKanji;
      segIdx = kanjiIdx;
      segLen = normSegKanji.length;
    } else if (kanaIdx !== -1) {
      matchedSegment = expectedSegmentKana;
      segIdx = kanaIdx;
      segLen = normSegKana.length;
    }

    const hasTargetSegment = matchedSegment !== null;
    let score = 0;

    if (hasTargetSegment) {
      score += 50;
      sentFeedback.push(`✅ Câu có chứa đúng cụm ngữ pháp mục tiêu 「${matchedSegment}」.`);
    } else {
      // Helpful diagnosis: did they include the conjugated word without prefix/suffix, or use polite negative?
      const normConjKanji = normalizeJapaneseInput(katakanaToHiragana(conj.conjugatedKanji));
      const normConjKana = normalizeJapaneseInput(katakanaToHiragana(conj.conjugatedKana));
      if (normSentence.includes(normConjKanji) || normSentence.includes(normConjKana)) {
        sentFeedback.push(
          `⚠️ Câu đã có dạng chia "${conj.conjugatedKanji}" nhưng thiếu đầy đủ khung mẫu "${expectedSegmentKanji}".`
        );
        if (prefixJa && !normSentence.includes(prefixJaNorm) && !normSentence.includes(prefixKanaNorm)) {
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
      rule.followingClauseType === 'sentence_end' ||
      tpl.followJa === '。' ||
      /(です|ます|ません|ました|でした|ない|たい|ください|ましょう|だ|た|か|ね|よ)$/.test(expectedSegmentKanji);
    const needsFollowingClause = !segmentCanEndSentence;
    const hasFollowingClause = needsFollowingClause ? afterText.length >= 2 : true;

    if (hasTargetSegment) {
      if (hasContextBefore) {
        score += 20;
        sentFeedback.push('✅ Đã bổ sung ngữ cảnh/chủ ngữ/tân ngữ phía trước tự nhiên.');
      } else if (!needsFollowingClause) {
        sentFeedback.push('⚠️ Câu mới chỉ lặp lại cụm ngữ pháp — nên thêm chủ ngữ, thời gian hoặc tân ngữ phía trước để thành câu hoàn chỉnh.');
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
      /(ます|ません|ました|でした|です|ない|ないよ|ないね|た|だ|よ|ね|か|ください|ましょう|たい|思う|思います)$/.test(
        rawSentenceInput.replace(/[。！？!?\s]+$/, '')
      );

    if (hasTargetSegment && hasProperEnding) {
      score += 10;
    } else if (hasTargetSegment && !hasProperEnding) {
      sentSuggestions.push('Nên kết thúc câu bằng dấu chấm 「。」 hoặc đuôi vị ngữ hoàn chỉnh (ます/です/た/ない...).');
    }

    // If user ONLY pasted the bare segment with zero extra words for a sentence_end grammar, don't fail them harshly but guide them
    if (hasTargetSegment && !hasContextBefore && afterText.length === 0) {
      score = Math.min(score, 65);
    }

    const status: SentenceEvaluationResult['status'] =
      score >= 85 ? 'excellent' : score >= 65 ? 'good' : 'needs_improvement';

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

  const formMeta = getFormMetadata(rule.requiredConjugation);
  const breakdownVi: Array<{ segment: string; roleVi: string }> = [];
  if (prefixJa) {
    breakdownVi.push({
      segment: prefixJa !== prefixKana ? `${prefixJa} (${prefixKana})` : prefixJa,
      roleVi: `Phó từ / Tiền tố đi kèm mẫu "${grammar.titleJa}" (${grammar.meaningVi})`,
    });
  }
  breakdownVi.push(
    {
      segment: vocabulary.kanji ? `${vocabulary.kanji} (${vocabulary.hiragana})` : vocabulary.hiragana,
      roleVi: `${vocabulary.wordTypeNameVi} — nghĩa: "${vocabulary.primaryMeaningVi}"`,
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
  if (tpl.followJa !== '。') {
    breakdownVi.push({
      segment: tpl.followJa.replace(/^、/, ''),
      roleVi: `Vế sau: ${rule.followingClauseHintVi}`,
    });
  }

  return {
    isConjugationCorrect: conjugationCheck.isCorrect,
    isGrammarCorrect,
    isSentenceNatural,
    overallPassed: conjugationCheck.isCorrect && isGrammarCorrect && isSentenceNatural,
    conjugationCheck,
    expectedSegmentKanji,
    expectedSegmentKana,
    suggestedFullSentenceJa,
    suggestedFullSentenceKana,
    suggestedFullSentenceVi,
    breakdownVi,
    feedbackVi,
    sentenceEvaluation,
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
