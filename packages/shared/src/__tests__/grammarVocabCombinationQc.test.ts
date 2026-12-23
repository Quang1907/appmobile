import { describe, expect, it } from 'vitest';
import {
  buildCombinationFingerprintSource,
  detectDuplicateSuruError,
  generateGrammarVocabCombination,
  parseAndVerifyCombinationQcJson,
  runIndependentCombinationQc,
  validateGrammarVocabCombination,
  type GrammarCompatibilityRule,
  type GrammarItem,
  type VocabularyItem,
} from '../index.js';

function makeVocab(overrides: Partial<VocabularyItem>): VocabularyItem {
  return {
    id: 1,
    canonicalKey: 'v-yomu',
    kanji: '読む',
    hiragana: 'よむ',
    katakana: null,
    romaji: 'yomu',
    hanViet: 'ĐỘC',
    primaryMeaningVi: 'đọc',
    primaryMeaningEn: 'read',
    wordTypeCode: 'verb_group1',
    wordTypeNameVi: 'Động từ nhóm 1',
    wordParentCategory: 'verb',
    verbGroupCode: 'group1',
    verbGroupNumber: 1,
    transitivity: 'transitive',
    jlptCode: 'N5',
    lessonId: 1,
    lessonNumber: 1,
    usageNoteVi: null,
    tags: [],
    ...overrides,
  };
}

function makeGrammar(overrides: Partial<GrammarItem>): GrammarItem {
  return {
    id: 1,
    slug: 'tabi-ni',
    titleJa: '～たびに',
    titleRomaji: '~tabi ni',
    meaningVi: 'mỗi lần ~ lại ~',
    meaningEn: 'every time ~',
    jlptCode: 'N3',
    lessonId: 50,
    lessonNumber: 50,
    summaryVi: 'Diễn tả hành động hoặc sự kiện lặp lại mỗi khi điều kiện xảy ra.',
    detailedExplanationVi: 'Vる / Nの + たびに.',
    nuanceVi: null,
    followingClauseRuleVi: 'Vế sau là kết quả lặp lại.',
    exceptionsVi: null,
    patterns: [
      {
        id: 1,
        patternOrder: 1,
        formulaJa: 'Vる + たびに',
        formulaVi: 'Động từ thể từ điển + たびに',
        connectorJa: 'たびに',
        connectorKana: 'たびに',
        notesVi: null,
      },
    ],
    compatibilityRules: [],
    ...overrides,
  };
}

function makeRule(overrides: Partial<GrammarCompatibilityRule>): GrammarCompatibilityRule {
  return {
    id: 1,
    grammarId: 1,
    patternId: 1,
    wordTypeCode: 'verb_group1',
    verbGroupCode: 'group1',
    requiredConjugation: 'dictionary',
    prefixJa: '',
    suffixJa: 'たびに',
    suffixKana: 'たびに',
    requiredTag: null,
    excludedTag: null,
    transitivityFilter: 'any',
    followingClauseType: 'result_clause',
    followingClauseHintVi: 'Kết quả lặp lại',
    transformationRuleVi: 'Vる + たびに',
    exceptionNotesVi: null,
    exampleBaseJa: null,
    exampleTransformedJa: null,
    ...overrides,
  };
}

describe('Grammar × Vocabulary Independent Generator + Validator QC Engine', () => {
  it('Case 1: ～たびに + 読む (dictionary form) -> APPROVED with natural example & full explanation', () => {
    const g = makeGrammar({});
    const v = makeVocab({});
    const r = makeRule({});
    const { payload } = runIndependentCombinationQc({ grammar: g, rule: r, vocabulary: v });
    expect(payload.status).toBe('APPROVED');
    expect(payload.japanese_example).toBe('本を読むたびに、新しいことを学びます。');
    expect(payload.hiragana).toBe('ほんをよむたびに、あたらしいことをまなびます。');
    expect(payload.scores.grammar).toBe(100);
    expect(payload.scores.reading).toBe(100);
    expect(payload.grammar_explanation.length).toBeGreaterThan(10);
    expect(payload.vocabulary_explanation.length).toBeGreaterThan(10);
  });

  it('Case 2: ～たびに + 読んだ (past tense surface) -> REJECTED', () => {
    const g = makeGrammar({});
    const v = makeVocab({});
    const r = makeRule({});
    const { payload } = runIndependentCombinationQc({
      grammar: g,
      rule: r,
      vocabulary: v,
      overrideSurfaceJa: '読んだ',
    });
    expect(payload.status).toBe('REJECTED');
    expect(payload.errors.some((e) => e.type === 'CONJUGATION')).toBe(true);
  });

  it('Case 3: Detects duplicate する error 「まだ運動するしていません。」 -> REJECTED, and corrected 「まだ運動していません。」 -> APPROVED', () => {
    const dup = detectDuplicateSuruError('まだ運動するしていません。');
    expect(dup.hasDuplicateSuru).toBe(true);
    expect(dup.fixedJa).toBe('まだ運動していません。');

    const g = makeGrammar({ id: 2, slug: 'te-imasen', titleJa: '～ていません', meaningVi: 'chưa làm ~', patterns: [{ id: 2, patternOrder: 1, formulaJa: 'Vて + いません', formulaVi: 'Vて + いません', connectorJa: 'ていません', connectorKana: 'ていません', notesVi: null }] });
    const v = makeVocab({ id: 2, kanji: '運動する', hiragana: 'うんどうする', primaryMeaningVi: 'tập thể dục', wordTypeCode: 'verb_group3', verbGroupCode: 'group3', verbGroupNumber: 3 });
    const r = makeRule({ grammarId: 2, wordTypeCode: 'verb_group3', verbGroupCode: 'group3', requiredConjugation: 'te', suffixJa: 'いません', suffixKana: 'いません', followingClauseType: 'sentence_end' });

    // Wrong draft with duplicate する must be REJECTED by independent validator
    const badDraft = generateGrammarVocabCombination({ grammar: g, rule: r, vocabulary: v });
    badDraft.japanese_example = 'まだ運動するしていません。';
    badDraft.hiragana = 'まだうんどうするしていません。';
    const badVerdict = validateGrammarVocabCombination({ grammar: g, rule: r, vocabulary: v, draft: badDraft });
    expect(badVerdict.status).toBe('REJECTED');
    expect(badVerdict.correction_suggestion).toBe('まだ運動していません。');

    // Clean pipeline produces APPROVED 「まだ運動していません。」
    const good = runIndependentCombinationQc({ grammar: g, rule: r, vocabulary: v });
    expect(good.payload.status).toBe('APPROVED');
    expect(good.payload.japanese_example).toBe('まだ運動していません。');
  });

  it('Case 4: ～一方で + 働く -> APPROVED with authentic natural example', () => {
    const g = makeGrammar({ id: 3, slug: 'ippou-de', titleJa: '～一方で', meaningVi: 'một mặt ~ mặt khác ~', patterns: [{ id: 3, patternOrder: 1, formulaJa: 'Vる + 一方で', formulaVi: 'Vる + 一方で', connectorJa: '一方で', connectorKana: 'いっぽうで', notesVi: null }] });
    const v = makeVocab({ id: 3, kanji: '働く', hiragana: 'はたらく', primaryMeaningVi: 'làm việc' });
    const r = makeRule({ grammarId: 3, suffixJa: '一方で', suffixKana: 'いっぽうで' });
    const { payload } = runIndependentCombinationQc({ grammar: g, rule: r, vocabulary: v });
    expect(payload.status).toBe('APPROVED');
    expect(payload.japanese_example).toBe('彼は会社で働く一方で、大学にも通っています。');
  });

  it('Case 5: Semantic mismatch (机 + が下手です) -> REJECTED', () => {
    const g = makeGrammar({ id: 4, slug: 'ga-heta-desu', titleJa: 'Nが下手です', meaningVi: 'kém về ~', patterns: [{ id: 4, patternOrder: 1, formulaJa: 'N + が下手です', formulaVi: 'Danh từ kỹ năng + が下手です', connectorJa: 'が下手です', connectorKana: 'がへたです', notesVi: null }] });
    const v = makeVocab({ id: 4, kanji: '机', hiragana: 'つくえ', primaryMeaningVi: 'cái bàn', wordTypeCode: 'noun_common', wordParentCategory: 'noun', verbGroupCode: null, verbGroupNumber: null });
    const r = makeRule({ grammarId: 4, wordTypeCode: 'noun_common', verbGroupCode: null, requiredConjugation: 'dictionary', suffixJa: 'が下手です', suffixKana: 'がへたです', followingClauseType: 'sentence_end' });
    const { payload } = runIndependentCombinationQc({ grammar: g, rule: r, vocabulary: v });
    expect(payload.status).toBe('REJECTED');
  });

  it('Case 6: Strict JSON schema rejects malformed or contradictory AI payload', () => {
    const bad = parseAndVerifyCombinationQcJson('not-json', { grammarId: '1', vocabularyId: '1' });
    expect(bad.valid).toBe(false);
    expect(bad.payload.status).toBe('NEEDS_REVIEW');

    const fp1 = buildCombinationFingerprintSource({
      grammarId: 1, vocabularyId: 1, grammarTitleJa: '～たびに', grammarFormulaJa: 'Vる + たびに',
      vocabSurfaceJa: '読む', vocabHiragana: 'よむ', vocabMeaningVi: 'đọc',
      ruleRequiredConjugation: 'dictionary', ruleSuffixJa: 'たびに',
    });
    const fp2 = buildCombinationFingerprintSource({
      grammarId: 1, vocabularyId: 1, grammarTitleJa: '～たびに', grammarFormulaJa: 'Vる + たびに',
      vocabSurfaceJa: '読む', vocabHiragana: 'よむ', vocabMeaningVi: 'đọc sách',
      ruleRequiredConjugation: 'dictionary', ruleSuffixJa: 'たびに',
    });
    expect(fp1).not.toBe(fp2);
  });

  it('Case 7: Generates distinct real-life meanings & explanations across different verbs for the same grammar (no repeated generic ending)', () => {
    const g = makeGrammar({
      id: 1,
      slug: 'ta-atode',
      titleJa: '～たあとで / Nのあとで',
      meaningVi: 'sau khi ~',
      patterns: [{ id: 1, patternOrder: 1, formulaJa: 'Vた + あとで', formulaVi: 'Vた + あとで', connectorJa: 'あとで', connectorKana: 'あとで', notesVi: null }],
    });
    const r = makeRule({
      grammarId: 1,
      requiredConjugation: 'ta',
      suffixJa: 'あとで',
      suffixKana: 'あとで',
      followingClauseType: 'after_action',
    });

    const verbs = [
      makeVocab({ id: 10, kanji: '飲む', hiragana: 'のむ', primaryMeaningVi: 'uống' }),
      makeVocab({ id: 11, kanji: '泳ぐ', hiragana: 'およぐ', primaryMeaningVi: 'bơi' }),
      makeVocab({ id: 12, kanji: '買う', hiragana: 'かう', primaryMeaningVi: 'mua' }),
      makeVocab({ id: 13, kanji: '撮る', hiragana: 'とる', primaryMeaningVi: 'chụp ảnh' }),
      makeVocab({ id: 14, kanji: '走る', hiragana: 'はしる', primaryMeaningVi: 'chạy bộ' }),
    ];

    const endings = new Set<string>();
    for (const v of verbs) {
      const { payload } = runIndependentCombinationQc({ grammar: g, rule: r, vocabulary: v });
      expect(payload.status).toBe('APPROVED');
      const parts = payload.japanese_example.split('、');
      expect(parts.length).toBeGreaterThanOrEqual(2);
      endings.add(parts[parts.length - 1]!);
      expect(payload.usage_context.length).toBeGreaterThan(15);
      expect(payload.grammar_explanation.length).toBeGreaterThan(20);
    }
    // Every single verb gets its own distinct second clause!
    expect(endings.size).toBe(5);
  });
});
