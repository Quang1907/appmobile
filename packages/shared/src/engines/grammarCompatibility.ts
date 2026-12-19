import type {
  CompatibleVocabMatch,
  GrammarCompatibilityRule,
  GrammarExerciseCheckResult,
  GrammarItem,
  VocabularyItem,
} from '../types/index.js';
import { checkConjugationAnswer, conjugateWord, getFormMetadata } from './conjugation.js';
import { kanaToRomaji, katakanaToHiragana, normalizeJapaneseInput, normalizeRomajiInput } from './kanaRomaji.js';

/**
 * Checks whether a single vocabulary entry strictly satisfies a grammar compatibility rule.
 * Guarantees nouns are NEVER placed into verb conjugation rules, and semantic tags
 * (e.g. 'event_action' for Nのあとで) are enforced cleanly.
 */
export function isVocabCompatibleWithRule(
  vocab: VocabularyItem,
  rule: GrammarCompatibilityRule
): boolean {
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
  rule: GrammarCompatibilityRule
): ClauseTemplate {
  const key = vocab.kanji || vocab.hiragana;

  // Contextually natural object/subject pairings by common verb/noun semantics
  const objectMap: Record<string, { ja: string; kana: string; vi: string }> = {
    食べる: { ja: 'ご飯を', kana: 'ごはんを', vi: 'cơm' },
    飲む: { ja: 'コーヒーを', kana: 'コーヒーを', vi: 'cà phê' },
    読む: { ja: '本を', kana: 'ほんを', vi: 'sách' },
    書く: { ja: '手紙を', kana: 'てがみを', vi: 'thư' },
    見る: { ja: '映画を', kana: 'えいがを', vi: 'phim' },
    聞く: { ja: '音楽を', kana: 'おんがくを', vi: 'nhạc' },
    買う: { ja: '新しい靴を', kana: 'あたらしいくつを', vi: 'đôi giày mới' },
    行く: { ja: '日本へ', kana: 'にほんへ', vi: 'đến Nhật Bản' },
    来る: { ja: '友達が家へ', kana: 'ともだちがいえへ', vi: 'bạn đến nhà' },
    帰る: { ja: '家へ', kana: 'いえへ', vi: 'về nhà' },
    勉強する: { ja: '日本語を', kana: 'にほんごを', vi: 'tiếng Nhật' },
    話す: { ja: '日本語で', kana: 'にほんごで', vi: 'bằng tiếng Nhật' },
    泳ぐ: { ja: '海で', kana: 'うみで', vi: 'ở biển' },
    走る: { ja: '公園を', kana: 'こうえんを', vi: 'trong công viên' },
    寝る: { ja: '夜十一時に', kana: 'よるじゅういちじに', vi: 'lúc 11 giờ tối' },
    起きる: { ja: '毎朝六時に', kana: 'まいあさろくじに', vi: 'mỗi sáng lúc 6 giờ' },
    作る: { ja: '料理を', kana: 'りょうりを', vi: 'món ăn' },
    使う: { ja: 'パソコンを', kana: 'パソコンを', vi: 'máy tính' },
    待つ: { ja: '駅で友達を', kana: 'えきでともだちを', vi: 'bạn ở nhà ga' },
    撮る: { ja: '写真を', kana: 'しゃしんを', vi: 'ảnh' },
    弾く: { ja: 'ピアノを', kana: 'ピアノを', vi: 'đàn piano' },
    運転する: { ja: '車を', kana: 'くるまを', vi: 'xe ô tô' },
    練習する: { ja: '毎日会話を', kana: 'まいにちかいわを', vi: 'hội thoại mỗi ngày' },
    準備する: { ja: '旅行を', kana: 'りょこうを', vi: 'chuyến du lịch' },
  };

  const obj = objectMap[key] ?? { ja: '', kana: '', vi: '' };

  const followMap: Record<string, { ja: string; kana: string; vi: string }> = {
    after_action: { ja: '、勉強します。', kana: '、べんきょうします。', vi: 'tôi sẽ học bài.' },
    sequential_action: { ja: '、出かけます。', kana: '、でかけます。', vi: 'tôi sẽ ra ngoài.' },
    simultaneous_action: { ja: '、ノートを取ります。', kana: '、ノートをとります。', vi: 'tôi ghi chép bài.' },
    without_action: { ja: '、学校へ行きました。', kana: '、がっこうへいきました。', vi: 'tôi đã đi đến trường.' },
    purpose_action: { ja: '、毎日貯金しています。', kana: '、まいにちちょきんしています。', vi: 'tôi tiết kiệm tiền mỗi ngày.' },
    reason_result: { ja: '、今日は休みます。', kana: '、きょうはやすみます。', vi: 'nên hôm nay tôi xin nghỉ.' },
    contrast_result: { ja: '、まだ上手になりません。', kana: '、まだじょうずになりません。', vi: 'thế mà vẫn chưa giỏi lên.' },
    sentence_end: { ja: '。', kana: '。', vi: '.' },
    tari_pair: { ja: '、休んだりします。', kana: '、やすんだりします。', vi: 'và nghỉ ngơi.' },
  };

  const follow = followMap[rule.followingClauseType] ?? {
    ja: '。',
    kana: '。',
    vi: '.',
  };

  return {
    objectPrefixJa: obj.ja,
    objectPrefixKana: obj.kana,
    objectPrefixVi: obj.vi,
    followJa: follow.ja,
    followKana: follow.kana,
    followVi: follow.vi,
  };
}

/**
 * Validates the core Sakura Japanese exercise:
 * 1. Did the learner conjugate the vocabulary correctly according to verb group / POS rules?
 * 2. Did they type the FULL grammar pattern (conjugated word + grammar connector, e.g. 食べたあとで / 仕事のあとで) to retain the grammar structure?
 * 3. If they supplied a completed sentence, does it contain the right grammar segment & natural following clause?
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

  const expectedSegmentKanji = `${rule.prefixJa}${conj.conjugatedKanji}${rule.suffixJa}`;
  const expectedSegmentKana = `${rule.prefixJa}${conj.conjugatedKana}${rule.suffixKana}`;

  const normUser = normalizeJapaneseInput(katakanaToHiragana(userConjugatedInput));
  const normSegKanji = normalizeJapaneseInput(expectedSegmentKanji);
  const normSegKana = normalizeJapaneseInput(expectedSegmentKana);
  const normRomajiUser = normalizeRomajiInput(userConjugatedInput);
  const normRomajiSeg = normalizeRomajiInput(kanaToRomaji(expectedSegmentKana));

  const suffixJaNorm = normalizeJapaneseInput(rule.suffixJa);
  const suffixKanaNorm = normalizeJapaneseInput(rule.suffixKana);
  const hasSuffix =
    !suffixJaNorm ||
    normUser.endsWith(suffixJaNorm) ||
    (suffixKanaNorm.length > 0 && normUser.endsWith(suffixKanaNorm)) ||
    (normRomajiUser.length > 0 && normRomajiUser === normRomajiSeg);

  let strippedUserForConj = userConjugatedInput.trim();
  if (suffixJaNorm && normUser.endsWith(suffixJaNorm) && normUser.length > suffixJaNorm.length) {
    strippedUserForConj = normUser.slice(0, normUser.length - suffixJaNorm.length);
  } else if (suffixKanaNorm && normUser.endsWith(suffixKanaNorm) && normUser.length > suffixKanaNorm.length) {
    strippedUserForConj = normUser.slice(0, normUser.length - suffixKanaNorm.length);
  } else if (normRomajiUser.length > 0 && normRomajiUser === normRomajiSeg) {
    strippedUserForConj = conj.conjugatedKana;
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
    strippedUserForConj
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
  const tpl = buildNaturalSentenceTemplate(vocabulary, rule);
  const suggestedFullSentenceJa = `${tpl.objectPrefixJa}${expectedSegmentKanji}${tpl.followJa}`;
  const suggestedFullSentenceKana = `${tpl.objectPrefixKana}${expectedSegmentKana}${tpl.followKana}`;
  const suggestedFullSentenceVi = `${grammar.meaningVi}: ${vocabulary.primaryMeaningVi}${tpl.objectPrefixVi ? ` (${tpl.objectPrefixVi})` : ''}${tpl.followVi !== '.' ? `, ${tpl.followVi}` : '.'}`;

  // Check optional user-composed full sentence
  let isSentenceNatural = true;
  const feedbackVi: string[] = [];

  if (conjugationCheck.isCorrect && isGrammarCorrect) {
    feedbackVi.push(`✅ Chia thể chuẩn xác: ${conj.conjugatedKanji} (${conj.conjugatedKana}).`);
    feedbackVi.push(`✅ Nhập trọn cụm ngữ pháp chính xác: ${expectedSegmentKanji} (${expectedSegmentKana}).`);
  } else if (conjugationCheck.isCorrect && !isGrammarCorrect) {
    feedbackVi.push(`✅ Bạn đã chia đúng dạng từ gốc: ${conj.conjugatedKanji} (${conj.conjugatedKana}).`);
    feedbackVi.push(
      `⚠️ Bạn chưa nhập kèm đầy đủ mẫu ngữ pháp "${rule.suffixJa}"! Hãy tự gõ trọn cụm "${expectedSegmentKanji}" (${expectedSegmentKana}) để ghi nhớ chắc mẫu ngữ pháp.`
    );
  } else {
    feedbackVi.push(`❌ ${conjugationCheck.explanationVi}`);
    if (!hasSuffix && rule.suffixJa) {
      feedbackVi.push(
        `⚠️ Đồng thời nhớ ghép mẫu ngữ pháp "${rule.suffixJa}" vào sau → trọn cụm đúng là: ${expectedSegmentKanji} (${expectedSegmentKana}).`
      );
    } else {
      feedbackVi.push(`👉 Cụm ngữ pháp đúng đầy đủ: ${expectedSegmentKanji} (${expectedSegmentKana}).`);
    }
  }

  if (userFullSentence && userFullSentence.trim().length > 0) {
    const normSentence = normalizeJapaneseInput(katakanaToHiragana(userFullSentence));
    const hasSegment =
      normSentence.includes(normSegKanji) || normSentence.includes(normSegKana);

    if (!hasSegment) {
      isSentenceNatural = false;
      feedbackVi.push(
        `⚠️ Câu hoàn chỉnh chưa chứa cụm ngữ pháp đúng "${expectedSegmentKanji}" (${expectedSegmentKana}).`
      );
    } else if (rule.followingClauseType !== 'sentence_end') {
      const segIdx = Math.max(
        normSentence.indexOf(normSegKanji),
        normSentence.indexOf(normSegKana)
      );
      const segLen = normSentence.includes(normSegKanji)
        ? normSegKanji.length
        : normSegKana.length;
      const remainder = normSentence.slice(segIdx + segLen);
      if (remainder.length < 2) {
        isSentenceNatural = false;
        feedbackVi.push(
          `⚠️ Mẫu "${grammar.titleJa}" cần có vế sau hoàn chỉnh. Gợi ý: ${rule.followingClauseHintVi}`
        );
      } else {
        feedbackVi.push('✅ Cấu trúc câu hoàn chỉnh và có vế sau phù hợp ngữ cảnh!');
      }
    } else {
      feedbackVi.push('✅ Câu hoàn chỉnh tự nhiên, đúng cấu trúc ngữ pháp!');
    }
  }

  const formMeta = getFormMetadata(rule.requiredConjugation);
  const breakdownVi: Array<{ segment: string; roleVi: string }> = [
    {
      segment: vocabulary.kanji ? `${vocabulary.kanji} (${vocabulary.hiragana})` : vocabulary.hiragana,
      roleVi: `${vocabulary.wordTypeNameVi} — nghĩa: "${vocabulary.primaryMeaningVi}"`,
    },
    {
      segment: `${conj.conjugatedKanji} (${conj.conjugatedKana})`,
      roleVi: `${formMeta.nameVi} (${formMeta.nameJa}) — ${conj.ruleExplanationVi}`,
    },
  ];
  if (rule.suffixJa) {
    breakdownVi.push({
      segment: rule.suffixJa,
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
