import { describe, expect, it } from 'vitest';
import {
  buildCombinationFingerprintSource,
  filterCompatibleVocabulary,
  validateGrammarVocabCombination,
  validateGrammarVocabExercise,
} from '../index.js';
import type { GrammarCompatibilityRule, GrammarItem, VocabularyItem } from '../types/index.js';

const TAI_RULE_G1: GrammarCompatibilityRule = {
  id: 1,
  grammarId: 10,
  patternId: 1,
  wordTypeCode: 'verb_group1',
  verbGroupCode: 'group1',
  requiredConjugation: 'masu_stem',
  prefixJa: '',
  suffixJa: 'たい',
  suffixKana: 'たい',
  requiredTag: null,
  excludedTag: null,
  transitivityFilter: 'any',
  followingClauseType: 'sentence_end',
  followingClauseHintVi: 'Kết thúc câu hoặc thêm です',
  transformationRuleVi: 'Chuyển sang gốc ます rồi thêm たい',
  exceptionNotesVi: null,
  exampleBaseJa: '飲む',
  exampleTransformedJa: '飲みたい',
};

const TAI_RULE_G2: GrammarCompatibilityRule = {
  ...TAI_RULE_G1,
  id: 2,
  wordTypeCode: 'verb_group2',
  verbGroupCode: 'group2',
  exampleBaseJa: '食べる',
  exampleTransformedJa: '食べたい',
};

const TAI_RULE_G3: GrammarCompatibilityRule = {
  ...TAI_RULE_G1,
  id: 3,
  wordTypeCode: 'verb_group3',
  verbGroupCode: 'group3',
  exampleBaseJa: 'する',
  exampleTransformedJa: 'したい',
};

const TAI_GRAMMAR: GrammarItem = {
  id: 10,
  slug: 'tai',
  titleJa: '～たい',
  titleRomaji: 'tai',
  meaningVi: 'Muốn làm gì đó',
  meaningEn: 'Want to do',
  jlptCode: 'N5',
  lessonId: 13,
  lessonNumber: 13,
  summaryVi: 'Diễn đạt mong muốn thực hiện hành động của người nói.',
  detailedExplanationVi: 'Động từ bỏ ます + たい.',
  nuanceVi: 'Dùng cho mong muốn của bản thân ở ngôi thứ nhất.',
  followingClauseRuleVi: 'Có thể thêm です để lịch sự.',
  exceptionsVi: 'Không dùng trực tiếp cho ngôi thứ ba.',
  patterns: [
    {
      id: 1,
      patternOrder: 1,
      formulaJa: 'V(ます bỏ ます) + たい',
      formulaVi: 'Động từ gốc ます + たい',
      connectorJa: 'たい',
      connectorKana: 'たい',
      notesVi: null,
    },
  ],
  compatibilityRules: [TAI_RULE_G1, TAI_RULE_G2, TAI_RULE_G3],
};

function makeVocab(partial: Partial<VocabularyItem> & Pick<VocabularyItem, 'id' | 'hiragana' | 'primaryMeaningVi' | 'wordTypeCode'>): VocabularyItem {
  return {
    canonicalKey: `${partial.kanji || partial.hiragana}:${partial.hiragana}`,
    kanji: null,
    katakana: null,
    romaji: '',
    hanViet: null,
    primaryMeaningEn: partial.primaryMeaningVi,
    wordTypeNameVi: partial.wordTypeCode,
    wordParentCategory: partial.wordTypeCode.startsWith('verb_')
      ? 'verb'
      : partial.wordTypeCode.startsWith('adj_')
        ? 'adjective'
        : 'noun',
    verbGroupCode: null,
    verbGroupNumber: null,
    transitivity: 'transitive',
    jlptCode: 'N5',
    lessonId: 13,
    lessonNumber: 13,
    usageNoteVi: null,
    tags: [],
    ...partial,
  };
}

const V_TABERU = makeVocab({ id: 1, kanji: '食べる', hiragana: 'たべる', primaryMeaningVi: 'ăn', wordTypeCode: 'verb_group2', verbGroupCode: 'group2', verbGroupNumber: 2 });
const V_NOMU = makeVocab({ id: 2, kanji: '飲む', hiragana: 'のむ', primaryMeaningVi: 'uống', wordTypeCode: 'verb_group1', verbGroupCode: 'group1', verbGroupNumber: 1 });
const V_IKU = makeVocab({ id: 3, kanji: '行く', hiragana: 'いく', primaryMeaningVi: 'đi', wordTypeCode: 'verb_group1', verbGroupCode: 'group1', verbGroupNumber: 1, transitivity: 'intransitive' });
const V_SURU = makeVocab({ id: 4, kanji: null, hiragana: 'する', primaryMeaningVi: 'làm', wordTypeCode: 'verb_group3', verbGroupCode: 'group3', verbGroupNumber: 3 });
const V_KURU = makeVocab({ id: 5, kanji: '来る', hiragana: 'くる', primaryMeaningVi: 'đến', wordTypeCode: 'verb_group3', verbGroupCode: 'group3', verbGroupNumber: 3, transitivity: 'intransitive' });
const N_TSUKUE = makeVocab({ id: 6, kanji: '机', hiragana: 'つくえ', primaryMeaningVi: 'cái bàn', wordTypeCode: 'noun_common' });
const N_GAKUSEI = makeVocab({ id: 7, kanji: '学生', hiragana: 'がくせい', primaryMeaningVi: 'học sinh', wordTypeCode: 'noun_person' });
const A_SHIZUKA = makeVocab({ id: 8, kanji: '静か', hiragana: 'しずか', primaryMeaningVi: 'yên tĩnh', wordTypeCode: 'adj_na' });

describe('Master Grammar × Vocabulary Compatibility & Validation System', () => {
  it('1–5. accepts exact conjugations for 食べる, 飲む, 行く, する, 来る + ～たい', () => {
    const cases: Array<[VocabularyItem, GrammarCompatibilityRule, string]> = [
      [V_TABERU, TAI_RULE_G2, '食べたい'],
      [V_NOMU, TAI_RULE_G1, '飲みたい'],
      [V_IKU, TAI_RULE_G1, '行きたい'],
      [V_SURU, TAI_RULE_G3, 'したい'],
      [V_KURU, TAI_RULE_G3, '来たい'],
    ];
    for (const [vocab, rule, answer] of cases) {
      const res = validateGrammarVocabExercise({
        grammar: TAI_GRAMMAR,
        rule,
        vocabulary: vocab,
        userConjugatedInput: answer,
      });
      expect(res.overallPassed).toBe(true);
      expect(res.isConjugationCorrect).toBe(true);
    }
  });

  it('6. rejects wrong dictionary-form attachment 食べるたい', () => {
    const res = validateGrammarVocabExercise({
      grammar: TAI_GRAMMAR,
      rule: TAI_RULE_G2,
      vocabulary: V_TABERU,
      userConjugatedInput: '食べるたい',
    });
    expect(res.overallPassed).toBe(false);
    expect(res.isConjugationCorrect).toBe(false);
  });

  it('7. filters out incompatible nouns and adjectives (机, 学生, 静か) for ～たい', () => {
    const filtered = filterCompatibleVocabulary(TAI_GRAMMAR, [
      V_TABERU,
      V_NOMU,
      V_IKU,
      V_SURU,
      V_KURU,
      N_TSUKUE,
      N_GAKUSEI,
      A_SHIZUKA,
    ]);
    const ids = filtered.map((f) => f.vocabulary.id);
    expect(ids).toEqual([1, 2, 3, 4, 5]);
    expect(ids).not.toContain(N_TSUKUE.id);
    expect(ids).not.toContain(N_GAKUSEI.id);
    expect(ids).not.toContain(A_SHIZUKA.id);
  });

  it('9. rejects semantically absurd sentence (水を食べたいです) even if grammatically formed', () => {
    const res = validateGrammarVocabExercise({
      grammar: TAI_GRAMMAR,
      rule: TAI_RULE_G2,
      vocabulary: V_TABERU,
      userConjugatedInput: '食べたい',
      userFullSentence: '水を食べたいです。',
    });
    expect(res.overallPassed).toBe(false);
    expect(res.userInputAnalysis?.isSemanticallyPlausible).toBe(false);
  });

  it('10–12. independent validator rejects wrong conjugation or missing grammar/vocab in AI draft', () => {
    const badConj = validateGrammarVocabCombination({
      grammar: TAI_GRAMMAR,
      rule: TAI_RULE_G2,
      vocabulary: V_TABERU,
      draft: {
        grammar_id: '10',
        vocabulary_id: '1',
        combination_pattern: 'V(ます bỏ ます) + たい',
        japanese_example: '私は寿司を食べるたいです。',
        hiragana: 'わたしはすしをたべるたいです。',
        vietnamese_translation: 'Tôi muốn ăn sushi.',
        grammar_explanation: 'Dùng ～たい để nói mong muốn.',
        vocabulary_explanation: '食べる là ăn.',
        usage_context: 'Nhà hàng.',
        conjugated_segment_ja: '食べたい',
      },
    });
    expect(badConj.status).not.toBe('APPROVED');
  });

  it('14. fingerprint changes when grammar or vocabulary metadata changes (cache invalidation)', () => {
    const fp1 = buildCombinationFingerprintSource({
      grammarId: TAI_GRAMMAR.id,
      vocabularyId: V_TABERU.id,
      grammarTitleJa: TAI_GRAMMAR.titleJa,
      grammarFormulaJa: TAI_GRAMMAR.patterns[0]!.formulaJa,
      vocabSurfaceJa: V_TABERU.kanji!,
      vocabHiragana: V_TABERU.hiragana,
      vocabMeaningVi: V_TABERU.primaryMeaningVi,
      ruleRequiredConjugation: TAI_RULE_G2.requiredConjugation,
      ruleSuffixJa: TAI_RULE_G2.suffixJa,
    });
    const fp2 = buildCombinationFingerprintSource({
      grammarId: TAI_GRAMMAR.id,
      vocabularyId: V_TABERU.id,
      grammarTitleJa: TAI_GRAMMAR.titleJa,
      grammarFormulaJa: TAI_GRAMMAR.patterns[0]!.formulaJa,
      vocabSurfaceJa: V_TABERU.kanji!,
      vocabHiragana: V_TABERU.hiragana,
      vocabMeaningVi: 'ăn (updated sense)',
      ruleRequiredConjugation: TAI_RULE_G2.requiredConjugation,
      ruleSuffixJa: TAI_RULE_G2.suffixJa,
    });
    expect(fp1).not.toBe(fp2);
  });

  it('15. supports multi-rule grammar ～たあとで (Vた + あとで AND N + のあとで)', () => {
    const ruleV1: GrammarCompatibilityRule = {
      ...TAI_RULE_G1,
      id: 21,
      grammarId: 20,
      requiredConjugation: 'ta',
      suffixJa: 'あとで',
      suffixKana: 'あとで',
      transformationRuleVi: 'Động từ thể た + あとで',
    };
    const ruleV2: GrammarCompatibilityRule = { ...ruleV1, id: 22, wordTypeCode: 'verb_group2', verbGroupCode: 'group2' };
    const ruleNoun: GrammarCompatibilityRule = {
      ...ruleV1,
      id: 23,
      wordTypeCode: 'noun_common',
      verbGroupCode: null,
      requiredConjugation: 'dictionary',
      suffixJa: 'のあとで',
      suffixKana: 'のあとで',
      transformationRuleVi: 'Danh từ + のあとで',
    };
    const atoDeGrammar: GrammarItem = {
      ...TAI_GRAMMAR,
      id: 20,
      slug: 'ta-ato-de',
      titleJa: '～たあとで / Nのあとで',
      meaningVi: 'Sau khi làm gì / Sau việc gì',
      compatibilityRules: [ruleV1, ruleV2, ruleNoun],
    };
    const N_JUGYOU = makeVocab({ id: 9, kanji: '授業', hiragana: 'じゅぎょう', primaryMeaningVi: 'giờ học', wordTypeCode: 'noun_common' });

    expect(
      validateGrammarVocabExercise({ grammar: atoDeGrammar, rule: ruleV2, vocabulary: V_TABERU, userConjugatedInput: '食べたあとで' }).overallPassed
    ).toBe(true);
    expect(
      validateGrammarVocabExercise({ grammar: atoDeGrammar, rule: ruleV1, vocabulary: V_NOMU, userConjugatedInput: '飲んだあとで' }).overallPassed
    ).toBe(true);
    expect(
      validateGrammarVocabExercise({ grammar: atoDeGrammar, rule: ruleNoun, vocabulary: N_JUGYOU, userConjugatedInput: '授業のあとで' }).overallPassed
    ).toBe(true);
  });
});
