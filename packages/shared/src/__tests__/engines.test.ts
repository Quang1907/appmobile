import { describe, expect, it } from 'vitest';
import {
  analyzeJapaneseSentenceWithReasoning,
  calculateReviewPriority,
  checkConjugationAnswer,
  conjugateAllForms,
  conjugateWord,
  createInitialSrsState,
  evaluateSentenceTileOrder,
  filterCompatibleVocabulary,
  kanaToRomaji,
  parseSvgPathToPoints,
  updateSrsCard,
  validateGrammarVocabExercise,
  validateKanjiDrawing,
} from '../index.js';
import type { GrammarItem, KanjiStrokeData, VocabularyItem } from '../index.js';

describe('Kana & Romaji Engine', () => {
  it('converts hiragana, katakana, digraphs and small tsu accurately', () => {
    expect(kanaToRomaji('たべた')).toBe('tabeta');
    expect(kanaToRomaji('いった')).toBe('itta');
    expect(kanaToRomaji('べんきょうする')).toBe('benkyousuru');
    expect(kanaToRomaji('コーヒー')).toBe('koohii');
    expect(kanaToRomaji('じゅぎょう')).toBe('jugyou');
  });
});

describe('Verb, Adjective & Noun Conjugation Engine', () => {
  it('conjugates all 9 Godan (Group 1) endings accurately into ta/te/nai/masu/potential/volitional', () => {
    expect(conjugateWord({ kanji: '買う', hiragana: 'かう', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'ta').conjugatedKanji).toBe('買った');
    expect(conjugateWord({ kanji: '買う', hiragana: 'かう', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'nai').conjugatedKanji).toBe('買わない');
    expect(conjugateWord({ kanji: '書く', hiragana: 'かく', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'ta').conjugatedKanji).toBe('書いた');
    expect(conjugateWord({ kanji: '泳ぐ', hiragana: 'およぐ', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'ta').conjugatedKanji).toBe('泳いだ');
    expect(conjugateWord({ kanji: '話す', hiragana: 'はなす', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'ta').conjugatedKanji).toBe('話した');
    expect(conjugateWord({ kanji: '待つ', hiragana: 'まつ', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'te').conjugatedKanji).toBe('待って');
    expect(conjugateWord({ kanji: '死ぬ', hiragana: 'しぬ', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'ta').conjugatedKanji).toBe('死んだ');
    expect(conjugateWord({ kanji: '遊ぶ', hiragana: 'あそぶ', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'te').conjugatedKanji).toBe('遊んで');
    expect(conjugateWord({ kanji: '飲む', hiragana: 'のむ', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'ta').conjugatedKanji).toBe('飲んだ');
    expect(conjugateWord({ kanji: '帰る', hiragana: 'かえる', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'ta').conjugatedKanji).toBe('帰った');
    expect(conjugateWord({ kanji: '飲む', hiragana: 'のむ', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'potential').conjugatedKanji).toBe('飲める');
    expect(conjugateWord({ kanji: '飲む', hiragana: 'のむ', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'volitional').conjugatedKanji).toBe('飲もう');
  });

  it('handles critical Group 1 exceptions (行く, ある, いらっしゃる)', () => {
    const ikuTa = conjugateWord({ kanji: '行く', hiragana: 'いく', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'ta');
    expect(ikuTa.conjugatedKanji).toBe('行った');
    expect(ikuTa.conjugatedKana).toBe('いった');
    expect(ikuTa.isIrregular).toBe(true);

    const aruNai = conjugateWord({ kanji: 'ある', hiragana: 'ある', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'nai');
    expect(aruNai.conjugatedKana).toBe('ない');

    const irassharu = conjugateWord({ kanji: 'いらっしゃる', hiragana: 'いらっしゃる', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }, 'masu');
    expect(irassharu.conjugatedKana).toBe('いらっしゃいます');
  });

  it('conjugates Group 2 (Ichidan) verbs correctly', () => {
    const taberu = { kanji: '食べる', hiragana: 'たべる', wordTypeCode: 'verb_group2' as const, verbGroupCode: 'group2' as const };
    expect(conjugateWord(taberu, 'ta').conjugatedKanji).toBe('食べた');
    expect(conjugateWord(taberu, 'te').conjugatedKanji).toBe('食べて');
    expect(conjugateWord(taberu, 'nai').conjugatedKanji).toBe('食べない');
    expect(conjugateWord(taberu, 'masu_stem').conjugatedKanji).toBe('食べ');
    expect(conjugateWord(taberu, 'potential').conjugatedKanji).toBe('食べられる');
    expect(conjugateWord(taberu, 'causative_passive').conjugatedKanji).toBe('食べさせられる');
    expect(conjugateAllForms(taberu).length).toBeGreaterThanOrEqual(15);
  });

  it('conjugates Group 3 (Irregular: する, 勉強する, 来る) correctly including reading shifts', () => {
    const benkyou = { kanji: '勉強する', hiragana: 'べんきょうする', wordTypeCode: 'verb_group3' as const, verbGroupCode: 'group3' as const };
    expect(conjugateWord(benkyou, 'ta').conjugatedKanji).toBe('勉強した');
    expect(conjugateWord(benkyou, 'potential').conjugatedKanji).toBe('勉強できる');

    const kuru = { kanji: '来る', hiragana: 'くる', wordTypeCode: 'verb_group3' as const, verbGroupCode: 'group3' as const };
    expect(conjugateWord(kuru, 'ta').conjugatedKanji).toBe('来た');
    expect(conjugateWord(kuru, 'ta').conjugatedKana).toBe('きた');
    expect(conjugateWord(kuru, 'nai').conjugatedKanji).toBe('来ない');
    expect(conjugateWord(kuru, 'nai').conjugatedKana).toBe('こない');
    expect(conjugateWord(kuru, 'imperative').conjugatedKana).toBe('こい');
  });

  it('conjugates い-adjectives (including いい), な-adjectives, and nouns accurately', () => {
    const ii = { kanji: 'いい', hiragana: 'いい', wordTypeCode: 'adj_i' as const };
    expect(conjugateWord(ii, 'ta').conjugatedKana).toBe('よかった');
    expect(conjugateWord(ii, 'nai').conjugatedKana).toBe('よくない');

    const shizuka = { kanji: '静か', hiragana: 'しずか', wordTypeCode: 'adj_na' as const };
    expect(conjugateWord(shizuka, 'adj_na_modifier').conjugatedKanji).toBe('静かな');
    expect(conjugateWord(shizuka, 'ta').conjugatedKanji).toBe('静かだった');

    const shigoto = { kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common' as const };
    expect(conjugateWord(shigoto, 'noun_no').conjugatedKanji).toBe('仕事の');
  });

  it('diagnoses exact Vietnamese mistake categories when learner answers incorrectly', () => {
    // Confusing Group 1 -ru verb 帰る as Group 2
    const r1 = checkConjugationAnswer(
      { kanji: '帰る', hiragana: 'かえる', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' },
      'ta',
      '帰た'
    );
    expect(r1.isCorrect).toBe(false);
    expect(r1.errorCategory).toBe('wrong_verb_group');

    // Forgetting irregular exception 行く → 行いた
    const r2 = checkConjugationAnswer(
      { kanji: '行く', hiragana: 'いく', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' },
      'ta',
      '行いた'
    );
    expect(r2.isCorrect).toBe(false);
    expect(r2.errorCategory).toBe('wrong_irregular');

    // Entering te-form when ta-form is required
    const r3 = checkConjugationAnswer(
      { kanji: '食べる', hiragana: 'たべる', wordTypeCode: 'verb_group2', verbGroupCode: 'group2' },
      'ta',
      '食べて'
    );
    expect(r3.isCorrect).toBe(false);
    expect(r3.errorCategory).toBe('wrong_form');

    // Correct kana input accepted
    const r4 = checkConjugationAnswer(
      { kanji: '食べる', hiragana: 'たべる', wordTypeCode: 'verb_group2', verbGroupCode: 'group2' },
      'ta',
      'たべた'
    );
    expect(r4.isCorrect).toBe(true);
    expect(r4.matchedBy).toBe('kana');

    // Missing の particle on noun_no
    const r5 = checkConjugationAnswer(
      { kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common' },
      'noun_no',
      '仕事'
    );
    expect(r5.isCorrect).toBe(false);
    expect(r5.errorCategory).toBe('missing_particle');
  });
});

describe('Grammar Compatibility & Exercise Engine', () => {
  const sampleGrammar: GrammarItem = {
    id: 1,
    slug: 'ta-ato-de',
    titleJa: '～たあとで / Nのあとで',
    titleRomaji: '~ta ato de / N no ato de',
    meaningVi: 'Sau khi làm gì / Sau sự kiện gì',
    meaningEn: 'After doing / After N',
    jlptCode: 'N4',
    lessonId: 1,
    summaryVi: 'Diễn tả hành động xảy ra sau khi một hành động/sự kiện khác kết thúc.',
    detailedExplanationVi: 'Động từ chia thể た + あとで. Danh từ chỉ sự kiện/hành động + の + あとで.',
    followingClauseRuleVi: 'Vế sau là hành động diễn ra tiếp theo.',
    patterns: [],
    compatibilityRules: [
      {
        id: 101,
        grammarId: 1,
        wordTypeCode: 'verb_group2',
        verbGroupCode: 'group2',
        requiredConjugation: 'ta',
        prefixJa: '',
        suffixJa: 'あとで',
        suffixKana: 'あとで',
        requiredTag: null,
        excludedTag: null,
        transitivityFilter: 'any',
        followingClauseType: 'after_action',
        followingClauseHintVi: 'Hành động xảy ra sau đó (vd: 勉強します)',
        transformationRuleVi: 'Động từ nhóm 2 chia thể た + あとで',
      },
      {
        id: 102,
        grammarId: 1,
        wordTypeCode: 'noun_common',
        verbGroupCode: null,
        requiredConjugation: 'noun_no',
        prefixJa: '',
        suffixJa: 'あとで',
        suffixKana: 'あとで',
        requiredTag: 'event_action',
        excludedTag: null,
        transitivityFilter: 'any',
        followingClauseType: 'after_action',
        followingClauseHintVi: 'Hành động xảy ra sau sự kiện (vd: 映画を見ます)',
        transformationRuleVi: 'Danh từ sự kiện + の + あとで',
      },
    ],
  };

  const vocabPool: VocabularyItem[] = [
    {
      id: 1,
      canonicalKey: '食べる:たべる',
      kanji: '食べる',
      hiragana: 'たべる',
      katakana: null,
      romaji: 'taberu',
      hanViet: 'THỰC',
      primaryMeaningVi: 'ăn',
      primaryMeaningEn: 'to eat',
      wordTypeCode: 'verb_group2',
      wordTypeNameVi: 'Động từ nhóm 2',
      wordParentCategory: 'verb',
      verbGroupCode: 'group2',
      transitivity: 'transitive',
      jlptCode: 'N5',
      lessonId: 1,
      tags: ['daily_action'],
    },
    {
      id: 2,
      canonicalKey: '仕事:しごと',
      kanji: '仕事',
      hiragana: 'しごと',
      katakana: null,
      romaji: 'shigoto',
      hanViet: 'SĨ SỰ',
      primaryMeaningVi: 'công việc',
      primaryMeaningEn: 'work',
      wordTypeCode: 'noun_common',
      wordTypeNameVi: 'Danh từ thông thường',
      wordParentCategory: 'noun',
      verbGroupCode: null,
      transitivity: 'none',
      jlptCode: 'N5',
      lessonId: 1,
      tags: ['event_action'],
    },
    {
      id: 3,
      canonicalKey: '机:つくえ',
      kanji: '机',
      hiragana: 'つくえ',
      katakana: null,
      romaji: 'tsukue',
      hanViet: 'CƠ',
      primaryMeaningVi: 'cái bàn',
      primaryMeaningEn: 'desk',
      wordTypeCode: 'noun_common',
      wordTypeNameVi: 'Danh từ thông thường',
      wordParentCategory: 'noun',
      verbGroupCode: null,
      transitivity: 'none',
      jlptCode: 'N5',
      lessonId: 1,
      tags: ['object'],
    },
  ];

  it('strictly excludes incompatible object nouns and dirty affix/multi-reading entries', () => {
    const dirtyEntries: VocabularyItem[] = [
      {
        id: 99,
        canonicalKey: '～語',
        kanji: '～語',
        hiragana: '～ご',
        romaji: '~go',
        primaryMeaningVi: 'tiếng ...; ngôn ngữ ...; từ',
        primaryMeaningEn: 'language',
        wordTypeCode: 'noun_common',
        wordTypeNameVi: 'Danh từ thông thường',
        wordParentCategory: 'noun',
        jlptCode: 'N5',
        transitivity: 'none',
        tags: ['event_action'],
      },
      {
        id: 100,
        canonicalKey: 'いく;ゆく',
        kanji: '行く',
        hiragana: 'いく; ゆく',
        romaji: 'iku',
        primaryMeaningVi: 'đi',
        primaryMeaningEn: 'to go',
        wordTypeCode: 'verb_group2',
        wordTypeNameVi: 'Động từ nhóm 2',
        wordParentCategory: 'verb',
        verbGroupCode: 'group2',
        jlptCode: 'N5',
        transitivity: 'none',
        tags: [],
      },
    ];
    const matches = filterCompatibleVocabulary(sampleGrammar, [...vocabPool, ...dirtyEntries]);
    const matchedIds = matches.map((m) => m.vocabulary.id);
    expect(matchedIds).toEqual([1, 2]);
    expect(matchedIds).not.toContain(3); // 机 (desk) must NOT appear for ～たあとで / Nのあとで!
    expect(matchedIds).not.toContain(99); // ～語 affix must NOT appear!
    expect(matchedIds).not.toContain(100); // multi-reading ';' entry must NOT appear!
    expect(matches[0]!.expectedSegmentKanji).toBe('食べたあとで');
    expect(matches[1]!.expectedSegmentKanji).toBe('仕事のあとで');
  });

  it('requires full grammar segment (conjugated word + grammar pattern) and diagnoses missing suffix', () => {
    const matches = filterCompatibleVocabulary(sampleGrammar, vocabPool);
    const eatMatch = matches[0]!;
    const workMatch = matches[1]!;

    // Full grammar segment + full sentence passes
    const ok = validateGrammarVocabExercise({
      grammar: sampleGrammar,
      rule: eatMatch.rule,
      vocabulary: eatMatch.vocabulary,
      userConjugatedInput: '食べたあとで',
      userFullSentence: 'ご飯を食べたあとで、勉強します。',
    });
    expect(ok.overallPassed).toBe(true);
    expect(ok.isConjugationCorrect).toBe(true);
    expect(ok.isGrammarCorrect).toBe(true);
    expect(ok.isSentenceNatural).toBe(true);

    // Noun + の + あとで passes in full kana or kanji
    const okNoun = validateGrammarVocabExercise({
      grammar: sampleGrammar,
      rule: workMatch.rule,
      vocabulary: workMatch.vocabulary,
      userConjugatedInput: '仕事のあとで',
    });
    expect(okNoun.overallPassed).toBe(true);

    // Typing ONLY conjugated verb without grammar pattern (食べた) fails grammar check with clear hint
    const missingPattern = validateGrammarVocabExercise({
      grammar: sampleGrammar,
      rule: eatMatch.rule,
      vocabulary: eatMatch.vocabulary,
      userConjugatedInput: '食べた',
    });
    expect(missingPattern.isConjugationCorrect).toBe(true);
    expect(missingPattern.isGrammarCorrect).toBe(false);
    expect(missingPattern.overallPassed).toBe(false);

    // Incomplete following clause fails naturalness check
    const incomplete = validateGrammarVocabExercise({
      grammar: sampleGrammar,
      rule: eatMatch.rule,
      vocabulary: eatMatch.vocabulary,
      userConjugatedInput: '食べたあとで',
      userFullSentence: 'ご飯を食べたあとで',
    });
    expect(incomplete.isConjugationCorrect).toBe(true);
    expect(incomplete.isGrammarCorrect).toBe(true);
    expect(incomplete.isSentenceNatural).toBe(false);
    expect(incomplete.overallPassed).toBe(false);
    expect(incomplete.sentenceEvaluation?.hasFollowingClause).toBe(false);
    expect(incomplete.sentenceEvaluation?.suggestionsVi.length).toBeGreaterThan(0);
  });

  it('handles prefixJa rules (e.g. なかなか～ない) without duplication and evaluates full sentences thoroughly', () => {
    const nakanakaGrammar: GrammarItem = {
      id: 999,
      slug: 'nakanaka-nai',
      titleJa: 'なかなか～ない',
      titleRomaji: 'nakanaka ~ nai',
      meaningVi: 'mãi mà không / khó mà',
      meaningEn: 'not easily / hard to',
      jlptCode: 'N4',
      lessonId: 30,
      summaryVi: 'Diễn tả việc gì đó mãi không xảy ra như mong đợi.',
      detailedExplanationVi: 'Đặt なかなか trước động từ chia thể ない.',
      followingClauseRuleVi: 'Thường kết thúc câu bằng thể phủ định.',
      patterns: [],
      compatibilityRules: [
        {
          id: 901,
          grammarId: 999,
          wordTypeCode: 'verb_group1',
          verbGroupCode: 'group1',
          requiredConjugation: 'nai',
          prefixJa: 'なかなか',
          suffixJa: '',
          suffixKana: '',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'sentence_end',
          followingClauseHintVi: 'Kết thúc câu ở thể phủ định.',
          transformationRuleVi: 'Đặt 「なかなか」 phía trước, chia Động từ nhóm 1 sang thể ない.',
        },
      ],
    };

    const tsukauVocab: VocabularyItem = {
      id: 500,
      canonicalKey: '使う:つかう',
      kanji: '使う',
      hiragana: 'つかう',
      katakana: null,
      romaji: 'tsukau',
      hanViet: 'SỬ',
      primaryMeaningVi: 'sử dụng',
      primaryMeaningEn: 'to use',
      wordTypeCode: 'verb_group1',
      wordTypeNameVi: 'Động từ nhóm 1',
      wordParentCategory: 'verb',
      verbGroupCode: 'group1',
      transitivity: 'transitive',
      jlptCode: 'N5',
      lessonId: 10,
      tags: [],
    };

    const res = validateGrammarVocabExercise({
      grammar: nakanakaGrammar,
      rule: nakanakaGrammar.compatibilityRules[0]!,
      vocabulary: tsukauVocab,
      userConjugatedInput: 'なかなか使わない',
      userFullSentence: '毎日パソコンをなかなか使わない。',
    });

    expect(res.expectedSegmentKanji).toBe('なかなか使わない');
    expect(res.expectedSegmentKana).toBe('なかなかつかわない');
    expect(res.isConjugationCorrect).toBe(true);
    expect(res.isGrammarCorrect).toBe(true);
    expect(res.isSentenceNatural).toBe(true);
    expect(res.overallPassed).toBe(true);
    expect(res.sentenceEvaluation).toBeTruthy();
    expect(res.sentenceEvaluation?.status).toBe('excellent');
    expect(res.sentenceEvaluation?.score).toBeGreaterThanOrEqual(85);
    expect(res.sentenceEvaluation?.hasTargetSegment).toBe(true);
    expect(res.sentenceEvaluation?.hasContextBefore).toBe(true);

    // Submitting ONLY Field #2 (full sentence) without Field #1 also evaluates cleanly
    const sentOnly = validateGrammarVocabExercise({
      grammar: nakanakaGrammar,
      rule: nakanakaGrammar.compatibilityRules[0]!,
      vocabulary: tsukauVocab,
      userConjugatedInput: '',
      userFullSentence: '毎日パソコンをなかなか使わない。',
    });
    expect(sentOnly.overallPassed).toBe(true);
    expect(sentOnly.sentenceEvaluation?.status).toBe('excellent');
  });

  it('evaluates sentence tile order accurately', () => {
    const res = evaluateSentenceTileOrder(
      ['ご飯を', '食べたあとで、', '勉強します。'],
      ['ご飯を', '食べたあとで、', '勉強します。']
    );
    expect(res.isCorrect).toBe(true);

    const wrong = evaluateSentenceTileOrder(
      ['勉強します。', 'ご飯を', '食べたあとで、'],
      ['ご飯を', '食べたあとで、', '勉強します。']
    );
    expect(wrong.isCorrect).toBe(false);
  });
});

describe('KanjiVG Stroke Parser & Validator', () => {
  const kanjiOne: KanjiStrokeData[] = [
    { strokeNumber: 1, svgPath: 'M11,54.25c3.19,0.62,6.25,0.75,9.73,0.5c20.64-1.5,50.39-5.12,68.58-5.24c3.6-0.02,5.77,0.24,7.57,0.49' },
  ];

  it('parses KanjiVG cubic bezier SVG path into smooth coordinates', () => {
    const pts = parseSvgPathToPoints(kanjiOne[0]!.svgPath, 10);
    expect(pts.length).toBeGreaterThan(20);
    expect(pts[0]!.x).toBeCloseTo(11, 1);
    expect(pts[pts.length - 1]!.x).toBeGreaterThan(90);
  });

  it('passes accurate left-to-right stroke and rejects reversed stroke direction', () => {
    const goodStroke = [
      { x: 12, y: 54 },
      { x: 50, y: 52 },
      { x: 92, y: 50 },
    ];
    const goodRes = validateKanjiDrawing(kanjiOne, [goodStroke], 109);
    expect(goodRes.passed).toBe(true);
    expect(goodRes.overallScore).toBeGreaterThan(75);

    const reversedStroke = [
      { x: 92, y: 50 },
      { x: 50, y: 52 },
      { x: 12, y: 54 },
    ];
    const badRes = validateKanjiDrawing(kanjiOne, [reversedStroke], 109);
    expect(badRes.passed).toBe(false);
    expect(badRes.perStrokeResults[0]!.directionScore).toBeLessThan(30);
  });
});

describe('Adaptive Spaced Repetition (SRS) Engine', () => {
  it('advances card mastery on consecutive correct reviews and prioritizes missed cards', () => {
    const baseTime = new Date('2026-12-19T00:00:00.000Z');
    let card = createInitialSrsState(baseTime);

    // Simulate a frequently missed card
    const failed = updateSrsCard(card, 1, baseTime);
    expect(failed.wrongCount).toBe(1);
    expect(failed.streak).toBe(0);

    // Simulate a strong card
    let strong = createInitialSrsState(baseTime);
    for (let i = 0; i < 4; i += 1) {
      strong = updateSrsCard(strong, 5, new Date(baseTime.getTime() + i * 86400000));
    }
    expect(strong.status).toBe('mastered');

    // Missed card MUST have significantly higher review priority than mastered card
    const failPriority = calculateReviewPriority(failed, new Date(baseTime.getTime() + 3600000));
    const strongPriority = calculateReviewPriority(strong, new Date(baseTime.getTime() + 3600000));
    expect(failPriority).toBeGreaterThan(strongPriority);
  });
});

describe('Japanese Language Reasoning Engine (6 Engines · 12 Steps)', () => {
  it('Case A: 手袋が行った。 flags semantic anomaly without hard failure and proposes 4 distinct intent fixes', () => {
    const res = analyzeJapaneseSentenceWithReasoning({ sentence: '手袋が行った。' });
    expect(res.verdict).toBe('SEMANTIC_ERROR');
    expect(res.grammar.isGrammaticallyValid).toBe(true);
    expect(res.semantics.agentCategory).toBe('OBJECT');
    expect(res.semantics.agentSubtype).toBe('CLOTHING');
    expect(res.semantics.actionCategory).toBe('MOVEMENT');
    expect(res.semantics.supportsFigurativeOrPersonification).toBe(true);
    const fixes = res.suggestedCorrections.map((s) => s.sentenceJa);
    expect(fixes).toContain('手袋をなくした。');
    expect(fixes).toContain('手袋がなくなった。');
    expect(fixes).toContain('手袋を持って行った。');
    expect(fixes).toContain('手袋が落ちた。');
    expect(res.context.hypotheses.length).toBeGreaterThanOrEqual(2);
    expect(res.exercises.length).toBeGreaterThanOrEqual(1);
  });

  it('Case B: 箱ないまで、買います。 detects calque/grammar error and explains まで vs たら', () => {
    const res = analyzeJapaneseSentenceWithReasoning({ sentence: '箱ないまで、買います。' });
    expect(res.verdict).toBe('GRAMMAR_ERROR');
    expect(res.naturalness.possibleCalque).toBe(true);
    expect(res.suggestedCorrections[0]?.sentenceJa).toBe('箱がなくなったら、買います。');
    expect(res.explanationVi).toContain('まで');
    expect(res.explanationVi).toContain('たら');
    expect(res.exercises.length).toBeGreaterThanOrEqual(1);
  });

  it('Case C: 日本語を勉強したあとで、寝ます。 parses Group 3 verb + ta + あとで as CORRECT', () => {
    const res = analyzeJapaneseSentenceWithReasoning({ sentence: '日本語を勉強したあとで、寝ます。' });
    expect(res.verdict).toBe('CORRECT');
    expect(res.grammar.isGrammaticallyValid).toBe(true);
    expect(res.semantics.isSemanticallySound).toBe(true);
    const studyTok = res.tokens.find((t) => t.lemma === '勉強する');
    expect(studyTok?.verbGroupNumber).toBe(3);
    expect(studyTok?.conjugationForm).toBe('ta');
  });

  it('Case D: 船が行った。 recognizes VEHICLE mobility and marks CORRECT', () => {
    const res = analyzeJapaneseSentenceWithReasoning({ sentence: '船が行った。' });
    expect(res.verdict).toBe('CORRECT');
    expect(res.semantics.agentSubtype).toBe('VEHICLE');
    expect(res.semantics.isSemanticallySound).toBe(true);
  });

  it('Case E: 時計が進んだ。 recognizes domain figurative meaning (running fast) instead of walking', () => {
    const res = analyzeJapaneseSentenceWithReasoning({ sentence: '時計が進んだ。' });
    expect(res.verdict).toBe('CORRECT');
    expect(res.semantics.matchedIdioms.some((i) => i.expressionJa === '時計が進む')).toBe(true);
    expect(res.translationVi).toContain('chạy nhanh');
  });

  it('Handles personification (風が歌った。), non-Japanese input, and fast latency', () => {
    const personif = analyzeJapaneseSentenceWithReasoning({ sentence: '風が歌った。' });
    expect(personif.verdict).toBe('CONTEXT_DEPENDENT');
    expect(personif.semantics.supportsFigurativeOrPersonification).toBe(true);

    const nonJa = analyzeJapaneseSentenceWithReasoning({ sentence: 'Hello world' });
    expect(nonJa.verdict).toBe('INSUFFICIENT_CONTEXT');
    expect(nonJa.processingTimeMs).toBeLessThan(200);
  });
});

describe('Structural Grammar-Vocab Composition & Position Engine', () => {
  const makeVocab = (overrides: Partial<VocabularyItem> & Pick<VocabularyItem, 'id' | 'kanji' | 'hiragana' | 'wordTypeCode'>): VocabularyItem => ({
    canonicalKey: `${overrides.kanji || overrides.hiragana}:${overrides.hiragana}`,
    katakana: null,
    romaji: kanaToRomaji(overrides.hiragana),
    hanViet: null,
    primaryMeaningVi: 'nghĩa mẫu',
    primaryMeaningEn: 'sample',
    wordTypeNameVi: 'Từ loại',
    wordParentCategory: overrides.wordTypeCode.startsWith('verb_')
      ? 'verb'
      : overrides.wordTypeCode.startsWith('adj_')
        ? 'adjective'
        : 'noun',
    verbGroupCode:
      overrides.wordTypeCode === 'verb_group1'
        ? 'group1'
        : overrides.wordTypeCode === 'verb_group2'
          ? 'group2'
          : overrides.wordTypeCode === 'verb_group3'
            ? 'group3'
            : null,
    transitivity: 'none',
    jlptCode: 'N5',
    lessonId: 1,
    tags: [],
    ...overrides,
  });

  const makeGrammar = (overrides: Partial<GrammarItem> & Pick<GrammarItem, 'id' | 'slug' | 'titleJa' | 'compatibilityRules'>): GrammarItem => ({
    titleRomaji: overrides.slug,
    meaningVi: 'mẫu ngữ pháp',
    meaningEn: 'grammar pattern',
    jlptCode: 'N5',
    lessonId: 1,
    summaryVi: '',
    detailedExplanationVi: '',
    followingClauseRuleVi: '',
    patterns: [],
    ...overrides,
  });

  const nomu = makeVocab({ id: 10, kanji: '飲む', hiragana: 'のむ', wordTypeCode: 'verb_group1', transitivity: 'transitive', primaryMeaningVi: 'uống' });
  const taberu = makeVocab({ id: 11, kanji: '食べる', hiragana: 'たべる', wordTypeCode: 'verb_group2', transitivity: 'transitive', primaryMeaningVi: 'ăn' });
  const benkyou = makeVocab({ id: 12, kanji: '勉強する', hiragana: 'べんきょうする', wordTypeCode: 'verb_group3', transitivity: 'transitive', primaryMeaningVi: 'học' });
  const kiku = makeVocab({ id: 13, kanji: '聞く', hiragana: 'きく', wordTypeCode: 'verb_group1', transitivity: 'transitive', primaryMeaningVi: 'nghe' });
  const iku = makeVocab({ id: 14, kanji: '行く', hiragana: 'いく', wordTypeCode: 'verb_group1', transitivity: 'intransitive', primaryMeaningVi: 'đi' });
  const hon = makeVocab({ id: 15, kanji: '本', hiragana: 'ほん', wordTypeCode: 'noun_common', primaryMeaningVi: 'sách' });
  const takai = makeVocab({ id: 16, kanji: '高い', hiragana: 'たかい', wordTypeCode: 'adj_i', primaryMeaningVi: 'đắt; cao' });

  it('1. Demonstrative pronoun + transitive verb (飲む + これ -> これを飲む, NEVER 飲むこれ) + detects reversed order & missing particle', () => {
    const gKore = makeGrammar({
      id: 593,
      slug: 'kore-sore-are-dore',
      titleJa: 'これ / それ / あれ / どれ',
      meaningVi: 'cái này / cái đó / cái kia / cái nào',
      compatibilityRules: [
        {
          id: 5931,
          grammarId: 593,
          wordTypeCode: 'verb_group1',
          verbGroupCode: null,
          requiredConjugation: 'dictionary',
          prefixJa: '',
          suffixJa: 'これ', // Legacy DB rule placed pronoun in suffixJa!
          suffixKana: 'これ',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'sentence_end',
          followingClauseHintVi: '',
          transformationRuleVi: 'これ',
        },
        {
          id: 5932,
          grammarId: 593,
          wordTypeCode: 'noun_common',
          verbGroupCode: null,
          requiredConjugation: 'dictionary',
          prefixJa: '',
          suffixJa: 'これ',
          suffixKana: 'これ',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'sentence_end',
          followingClauseHintVi: '',
          transformationRuleVi: 'これ',
        },
      ],
    });

    const matches = filterCompatibleVocabulary(gKore, [nomu, hon, iku]);
    const nomuMatch = matches.find((m) => m.vocabulary.id === nomu.id)!;
    expect(nomuMatch.expectedSegmentKanji).toBe('これを飲む');
    expect(nomuMatch.expectedSegmentKana).toBe('これをのむ');
    expect(nomuMatch.composition?.position).toBe('pre_word_argument');
    expect(nomuMatch.composition?.particleJa).toBe('を');
    expect(nomuMatch.composition?.needsVerification).toBe(false);

    // Correct answer passes for ALL 4 variants: これ / それ / あれ / どれ (Kanji & Kana)!
    for (const ans of ['これを飲む', 'それを飲む', 'あれを飲む', 'どれを飲む', 'これをのむ', 'それをのむ', 'あれをのむ', 'どれをのむ']) {
      expect(
        validateGrammarVocabExercise({ grammar: gKore, rule: nomuMatch.rule, vocabulary: nomu, userConjugatedInput: ans }).overallPassed
      ).toBe(true);
    }

    // Reversed word order "飲むこれ" / "飲むそれ" / "飲むあれ" / "飲むどれ" MUST fail and explicitly diagnose wordOrderError!
    for (const revAns of ['飲むこれ', '飲むそれ', '飲むあれ', '飲むどれ']) {
      const reversed = validateGrammarVocabExercise({ grammar: gKore, rule: nomuMatch.rule, vocabulary: nomu, userConjugatedInput: revAns });
      expect(reversed.overallPassed).toBe(false);
      expect(reversed.wordOrderError).toBe(true);
      expect(reversed.feedbackVi.join(' ')).toContain('trật tự từ');
    }

    // Missing particle "これ飲む" / "それ飲む" MUST fail with specific missing particle hint for を!
    for (const noPt of ['これ飲む', 'それ飲む', 'あれ飲む']) {
      const missingParticle = validateGrammarVocabExercise({ grammar: gKore, rule: nomuMatch.rule, vocabulary: nomu, userConjugatedInput: noPt });
      expect(missingParticle.overallPassed).toBe(false);
      expect(missingParticle.missingParticleHintVi).toContain('を');
    }

    // Multi-usage: これ / それ / あれ / どれ + 名詞 (本) -> これは本です / それは本です / あれは本です / どれが本ですか
    const honMatch = matches.find((m) => m.vocabulary.id === hon.id)!;
    expect(honMatch.expectedSegmentKanji).toBe('これは本です');
    for (const nounAns of ['これは本です', 'それは本です', 'あれは本です', 'どれが本ですか', 'これは本だ']) {
      expect(
        validateGrammarVocabExercise({ grammar: gKore, rule: honMatch.rule, vocabulary: hon, userConjugatedInput: nounAns }).overallPassed
      ).toBe(true);
    }

    // Intransitive verb (行く) MUST be excluded from これ / それ / あれ / どれ compatible list so unnatural combos never appear!
    expect(matches.find((m) => m.vocabulary.id === iku.id)).toBeUndefined();
  });

  it('2. Sentence-initial conjunctions (勉強する + そして / だから -> そして、勉強する) + comma equivalence + reversed order check', () => {
    const gSoshite = makeGrammar({
      id: 1416,
      slug: 'soshite',
      titleJa: 'そして',
      meaningVi: 'và rồi, sau đó',
      patterns: [{ id: 1, patternOrder: 1, formulaJa: 'Sentence + そして + Sentence', formulaVi: 'Câu 1 + そして + Câu 2', connectorJa: 'そして', connectorKana: 'そして' }],
      compatibilityRules: [
        {
          id: 14161,
          grammarId: 1416,
          wordTypeCode: 'verb_group3',
          verbGroupCode: null,
          requiredConjugation: 'dictionary',
          prefixJa: '',
          suffixJa: 'そして', // Legacy DB rule placed conjunction in suffixJa!
          suffixKana: 'そして',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'general_clause',
          followingClauseHintVi: '',
          transformationRuleVi: 'そして',
        },
      ],
    });

    const m = filterCompatibleVocabulary(gSoshite, [benkyou])[0]!;
    expect(m.expectedSegmentKanji).toBe('そして、勉強する');
    expect(m.composition?.position).toBe('sentence_initial');

    // Accepts both with comma and without comma
    expect(
      validateGrammarVocabExercise({ grammar: gSoshite, rule: m.rule, vocabulary: benkyou, userConjugatedInput: 'そして、勉強する' }).overallPassed
    ).toBe(true);
    expect(
      validateGrammarVocabExercise({ grammar: gSoshite, rule: m.rule, vocabulary: benkyou, userConjugatedInput: 'そして勉強する' }).overallPassed
    ).toBe(true);

    // Rejects reversed order "勉強するそして"
    const rev = validateGrammarVocabExercise({ grammar: gSoshite, rule: m.rule, vocabulary: benkyou, userConjugatedInput: '勉強するそして' });
    expect(rev.overallPassed).toBe(false);
    expect(rev.wordOrderError).toBe(true);
  });

  it('3. Noun + existence predicate (本 + あります -> 本があります) & Verb + auxiliary suffix (食べる + たいです -> 食べたいです)', () => {
    const gArimasu = makeGrammar({
      id: 117,
      slug: 'ga-arimasu-imasu',
      titleJa: 'Nがあります / Nがいます',
      meaningVi: 'có N',
      compatibilityRules: [
        {
          id: 1171,
          grammarId: 117,
          wordTypeCode: 'noun_common',
          verbGroupCode: null,
          requiredConjugation: 'dictionary',
          prefixJa: '',
          suffixJa: 'があります',
          suffixKana: 'があります',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'sentence_end',
          followingClauseHintVi: '',
          transformationRuleVi: 'N + があります',
        },
      ],
    });

    const mHon = filterCompatibleVocabulary(gArimasu, [hon])[0]!;
    expect(mHon.expectedSegmentKanji).toBe('本があります');
    expect(mHon.composition?.particleJa).toBe('が');
    expect(
      validateGrammarVocabExercise({ grammar: gArimasu, rule: mHon.rule, vocabulary: hon, userConjugatedInput: '本があります' }).overallPassed
    ).toBe(true);
    // Missing particle が
    const noGa = validateGrammarVocabExercise({ grammar: gArimasu, rule: mHon.rule, vocabulary: hon, userConjugatedInput: '本あります' });
    expect(noGa.overallPassed).toBe(false);
    expect(noGa.missingParticleHintVi).toContain('が');

    // 食べる + たいです -> 食べたいです (and equivalent plain form 食べたい)
    const gTai = makeGrammar({
      id: 2,
      slug: 'tai',
      titleJa: '～たいです',
      meaningVi: 'muốn làm',
      compatibilityRules: [
        {
          id: 21,
          grammarId: 2,
          wordTypeCode: 'verb_group2',
          verbGroupCode: 'group2',
          requiredConjugation: 'masu_stem',
          prefixJa: '',
          suffixJa: 'たいです',
          suffixKana: 'たいです',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'sentence_end',
          followingClauseHintVi: '',
          transformationRuleVi: 'V(ます stem) + たいです',
        },
      ],
    });

    const mEat = filterCompatibleVocabulary(gTai, [taberu])[0]!;
    expect(mEat.expectedSegmentKanji).toBe('食べたいです');
    expect(mEat.composition?.position).toBe('post_word_suffix');
    expect(
      validateGrammarVocabExercise({ grammar: gTai, rule: mEat.rule, vocabulary: taberu, userConjugatedInput: '食べたいです' }).overallPassed
    ).toBe(true);
    expect(
      validateGrammarVocabExercise({ grammar: gTai, rule: mEat.rule, vocabulary: taberu, userConjugatedInput: '食べたい' }).overallPassed
    ).toBe(true);
    // Reversed order たいです食べ
    const revTai = validateGrammarVocabExercise({ grammar: gTai, rule: mEat.rule, vocabulary: taberu, userConjugatedInput: 'たいです食べ' });
    expect(revTai.overallPassed).toBe(false);
    expect(revTai.wordOrderError).toBe(true);
  });

  it('4. Mid-sentence clause connector (聞く + ながら -> 聞きながら / 音楽を聞きながら勉強します) & parallel deduplication (～か～か)', () => {
    const gNagara = makeGrammar({
      id: 3,
      slug: 'nagara',
      titleJa: '～ながら、～',
      meaningVi: 'vừa làm V1 vừa làm V2',
      compatibilityRules: [
        {
          id: 31,
          grammarId: 3,
          wordTypeCode: 'verb_group1',
          verbGroupCode: 'group1',
          requiredConjugation: 'masu_stem',
          prefixJa: '',
          suffixJa: 'ながら',
          suffixKana: 'ながら',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'simultaneous_action',
          followingClauseHintVi: 'Hành động chính xảy ra đồng thời',
          transformationRuleVi: 'V(ます stem) + ながら',
        },
      ],
    });

    const mKiku = filterCompatibleVocabulary(gNagara, [kiku])[0]!;
    expect(mKiku.expectedSegmentKanji).toBe('聞きながら');
    expect(mKiku.composition?.position).toBe('mid_clause_connector');
    expect(mKiku.composition?.suggestedFullSentenceJa).toBe('音楽を聞きながら勉強します。');

    const fullOk = validateGrammarVocabExercise({
      grammar: gNagara,
      rule: mKiku.rule,
      vocabulary: kiku,
      userConjugatedInput: '聞きながら',
      userFullSentence: '音楽を聞きながら勉強する。',
    });
    expect(fullOk.overallPassed).toBe(true);

    // Parallel deduplication: ～か～か stored with suffixJa='かか' -> deduplicated to 'か'
    const gKaKa = makeGrammar({
      id: 1438,
      slug: 'jgc-n5-202',
      titleJa: '～か～か',
      meaningVi: 'A hay B',
      compatibilityRules: [
        {
          id: 14381,
          grammarId: 1438,
          wordTypeCode: 'noun_common',
          verbGroupCode: null,
          requiredConjugation: 'dictionary',
          prefixJa: '',
          suffixJa: 'かか',
          suffixKana: 'かか',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'general_clause',
          followingClauseHintVi: '',
          transformationRuleVi: 'NかNか',
        },
      ],
    });
    const mKa = filterCompatibleVocabulary(gKaKa, [hon])[0]!;
    expect(mKa.expectedSegmentKanji).toBe('本か');
    expect(mKa.composition?.position).toBe('mid_clause_connector');
  });

  it('5. Place demonstrative multi-usage (ここ + 行く -> ここに行く vs ここ + 食べる -> ここで食べる), circumfix repair & adjective meta-label strip', () => {
    const gKoko = makeGrammar({
      id: 595,
      slug: 'koko-soko-asoko-doko',
      titleJa: 'ここ / そこ / あそこ / どこ',
      meaningVi: 'ở đây / ở đó / ở kia / ở đâu',
      compatibilityRules: [
        {
          id: 5951,
          grammarId: 595,
          wordTypeCode: 'verb_group1',
          verbGroupCode: null,
          requiredConjugation: 'dictionary',
          prefixJa: '',
          suffixJa: 'ここ',
          suffixKana: 'ここ',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'sentence_end',
          followingClauseHintVi: '',
          transformationRuleVi: 'ここ',
        },
        {
          id: 5952,
          grammarId: 595,
          wordTypeCode: 'verb_group2',
          verbGroupCode: null,
          requiredConjugation: 'dictionary',
          prefixJa: '',
          suffixJa: 'ここ',
          suffixKana: 'ここ',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'sentence_end',
          followingClauseHintVi: '',
          transformationRuleVi: 'ここ',
        },
      ],
    });
    const kokoMatches = filterCompatibleVocabulary(gKoko, [iku, taberu]);
    expect(kokoMatches.find((m) => m.vocabulary.id === iku.id)?.expectedSegmentKanji).toBe('ここに行く');
    expect(kokoMatches.find((m) => m.vocabulary.id === taberu.id)?.expectedSegmentKanji).toBe('ここで食べる');

    // Circumfix repair: keigo-sonkeigo stored with suffixJa='お' -> お飲みになります
    const gSonkei = makeGrammar({
      id: 388,
      slug: 'keigo-sonkeigo',
      titleJa: 'おVになります（尊敬語）',
      meaningVi: 'Tôn kính ngữ',
      compatibilityRules: [
        {
          id: 3881,
          grammarId: 388,
          wordTypeCode: 'verb_group1',
          verbGroupCode: 'group1',
          requiredConjugation: 'masu_stem',
          prefixJa: '',
          suffixJa: 'お',
          suffixKana: 'お',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'sentence_end',
          followingClauseHintVi: '',
          transformationRuleVi: 'お + Vますstem + になります',
        },
      ],
    });
    const mSonkei = filterCompatibleVocabulary(gSonkei, [nomu])[0]!;
    expect(mSonkei.expectedSegmentKanji).toBe('お飲みになります');
    expect(mSonkei.composition?.position).toBe('circumfix');

    // Adjective + meta-label (い形容詞) -> strips meta-label so it outputs 高い, NEVER 高い形容詞
    const gIAdj = makeGrammar({
      id: 1434,
      slug: 'jgc-n5-197',
      titleJa: 'い形容詞（～い）',
      meaningVi: 'Tính từ đuôi い',
      compatibilityRules: [
        {
          id: 14341,
          grammarId: 1434,
          wordTypeCode: 'adj_i',
          verbGroupCode: null,
          requiredConjugation: 'dictionary',
          prefixJa: '',
          suffixJa: 'い形容詞',
          suffixKana: 'い形容詞',
          requiredTag: null,
          excludedTag: null,
          transitivityFilter: 'any',
          followingClauseType: 'sentence_end',
          followingClauseHintVi: '',
          transformationRuleVi: 'Tính từ đuôi い',
        },
      ],
    });
    const mAdj = filterCompatibleVocabulary(gIAdj, [takai])[0]!;
    expect(mAdj.expectedSegmentKanji).toBe('高い');
    expect(mAdj.composition?.position).toBe('conjugation_only');
  });

  it('6. Semantic noun filtering blocks meaningless combos like 運動にある / 仕事にある while allowing 家にある, and multi-variant この/その/あの/どの & ここ/そこ/あそこ/どこ accept all variants', () => {
    const undou = makeVocab({ id: 20, kanji: '運動', hiragana: 'うんどう', wordTypeCode: 'noun_suru', primaryMeaningVi: 'vận động', primaryMeaningEn: 'exercise' });
    const shigoto = makeVocab({ id: 21, kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_suru', primaryMeaningVi: 'công việc', primaryMeaningEn: 'work' });
    const ie = makeVocab({ id: 22, kanji: '家', hiragana: 'いえ', wordTypeCode: 'noun_common', primaryMeaningVi: 'nhà', primaryMeaningEn: 'house' });

    const gNiLoc = makeGrammar({
      id: 543,
      slug: 'ni-location',
      titleJa: '～に (Nơi tồn tại)',
      meaningVi: 'ở (địa điểm tồn tại)',
      compatibilityRules: [
        {
          id: 5431, grammarId: 543, wordTypeCode: 'noun_common', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: '', suffixJa: 'にある', suffixKana: 'にある',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'general_clause', followingClauseHintVi: '', transformationRuleVi: 'Nにある',
        },
        {
          id: 5432, grammarId: 543, wordTypeCode: 'noun_suru', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: '', suffixJa: 'にある', suffixKana: 'にある',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'general_clause', followingClauseHintVi: '', transformationRuleVi: 'Nにある',
        },
      ],
    });

    const niMatches = filterCompatibleVocabulary(gNiLoc, [undou, shigoto, ie]);
    expect(niMatches.map((m) => m.vocabulary.kanji)).toEqual(['家']);
    expect(niMatches[0]!.expectedSegmentKanji).toBe('家にある');
    expect(niMatches[0]!.composition?.suggestedFullSentenceJa).toBe('本は家にある。');

    // この / その / あの / どの accepts all 4 determiners
    const gKono = makeGrammar({
      id: 594,
      slug: 'kono-sono-ano-dono',
      titleJa: 'この / その / あの / どの',
      meaningVi: 'này / đó / kia / nào',
      compatibilityRules: [
        {
          id: 5941, grammarId: 594, wordTypeCode: 'noun_common', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: 'どの', suffixJa: '', suffixKana: '',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'general_clause', followingClauseHintVi: '', transformationRuleVi: 'この/その/あの/どの + N',
        },
      ],
    });
    const konoMatch = filterCompatibleVocabulary(gKono, [hon])[0]!;
    expect(konoMatch.expectedSegmentKanji).toBe('この本');
    for (const det of ['この本', 'その本', 'あの本', 'どの本']) {
      expect(
        validateGrammarVocabExercise({ grammar: gKono, rule: konoMatch.rule, vocabulary: hon, userConjugatedInput: det }).overallPassed
      ).toBe(true);
    }
  });

  it('7. Analyzes BOTH Hiragana & Kanji user input, echoes exact input, approves realistic custom words, and rejects unrealistic sentences', () => {
    const gKore = makeGrammar({
      id: 593,
      slug: 'kore-sore-are-dore',
      titleJa: 'これ / それ / あれ / どれ',
      meaningVi: 'cái này / cái đó / cái kia / cái nào',
      compatibilityRules: [
        {
          id: 5931, grammarId: 593, wordTypeCode: 'verb_group1', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: '', suffixJa: 'これ', suffixKana: 'これ',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'これ',
        },
        {
          id: 5932, grammarId: 593, wordTypeCode: 'verb_group2', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: '', suffixJa: 'これ', suffixKana: 'これ',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'これ',
        },
      ],
    });
    const nomuRule = gKore.compatibilityRules[0]!;

    // A. Hiragana input & polite variation echoed accurately (not just default string)
    const hiraOk = validateGrammarVocabExercise({
      grammar: gKore,
      rule: nomuRule,
      vocabulary: nomu,
      userConjugatedInput: 'それをのみます',
    });
    expect(hiraOk.overallPassed).toBe(true);
    expect(hiraOk.userInputAnalysis?.submittedInput).toBe('それをのみます');
    expect(hiraOk.userInputAnalysis?.inputScript).toBe('hiragana');
    expect(hiraOk.userInputAnalysis?.isSemanticallyPlausible).toBe(true);

    // B. User types ANOTHER valid word (食べる in Kanji OR Hiragana!) while 飲む was selected -> APPROVED!
    const customKanji = validateGrammarVocabExercise({
      grammar: gKore,
      rule: nomuRule,
      vocabulary: nomu,
      userConjugatedInput: 'これを食べる',
      alternateVocabularyPool: [nomu, taberu],
    });
    expect(customKanji.overallPassed).toBe(true);
    expect(customKanji.userInputAnalysis?.isCustomWordAccepted).toBe(true);
    expect(customKanji.userInputAnalysis?.matchedAlternativeWord?.kanji).toBe('食べる');

    const customHira = validateGrammarVocabExercise({
      grammar: gKore,
      rule: nomuRule,
      vocabulary: nomu,
      userConjugatedInput: 'それをたべます',
      alternateVocabularyPool: [nomu, taberu],
    });
    expect(customHira.overallPassed).toBe(true);
    expect(customHira.userInputAnalysis?.isCustomWordAccepted).toBe(true);
    expect(customHira.userInputAnalysis?.inputScript).toBe('hiragana');

    // C. Unrealistic / meaningless sentences MUST be rejected in BOTH Kanji and Hiragana!
    const gTai = makeGrammar({
      id: 2,
      slug: 'tai',
      titleJa: '～たいです',
      meaningVi: 'muốn làm',
      compatibilityRules: [
        {
          id: 21, grammarId: 2, wordTypeCode: 'verb_group2', verbGroupCode: 'group2',
          requiredConjugation: 'masu_stem', prefixJa: '', suffixJa: 'たいです', suffixKana: 'たいです',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'Vますstem + たいです',
        },
      ],
    });

    const absurdKanji = validateGrammarVocabExercise({
      grammar: gTai,
      rule: gTai.compatibilityRules[0]!,
      vocabulary: taberu,
      userConjugatedInput: '食べたいです',
      userFullSentence: '机を食べたいです。',
    });
    expect(absurdKanji.overallPassed).toBe(false);
    expect(absurdKanji.userInputAnalysis?.isSemanticallyPlausible).toBe(false);

    const absurdHira = validateGrammarVocabExercise({
      grammar: gTai,
      rule: gTai.compatibilityRules[0]!,
      vocabulary: taberu,
      userConjugatedInput: 'たべたいです',
      userFullSentence: 'つくえをたべたいです。',
    });
    expect(absurdHira.overallPassed).toBe(false);
    expect(absurdHira.userInputAnalysis?.isSemanticallyPlausible).toBe(false);

    // D. Realistic full sentence in Hiragana passes!
    const realisticHira = validateGrammarVocabExercise({
      grammar: gTai,
      rule: gTai.compatibilityRules[0]!,
      vocabulary: taberu,
      userConjugatedInput: 'たべたいです',
      userFullSentence: 'りんごをたべたいです。',
    });
    expect(realisticHira.overallPassed).toBe(true);
    expect(realisticHira.userInputAnalysis?.isSemanticallyPlausible).toBe(true);
  });

  it('8. Blocks misclassified interjections/greetings/determiners (いいえ, あの, はい, ありがとう, いただきます) from noun grammar slots', () => {
    const gO = makeGrammar({
      id: 540,
      slug: 'o',
      titleJa: '～を',
      meaningVi: 'chỉ tân ngữ trực tiếp',
      compatibilityRules: [
        {
          id: 5401, grammarId: 540, wordTypeCode: 'noun_common', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: '', suffixJa: 'を', suffixKana: 'を',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'general_clause', followingClauseHintVi: '', transformationRuleVi: 'Nを + V',
        },
      ],
    });
    const fakeNouns: VocabularyItem[] = [
      makeVocab({ id: 518, kanji: null, hiragana: 'あの', wordTypeCode: 'noun_common', primaryMeaningVi: 'ấy', primaryMeaningEn: 'that' }),
      makeVocab({ id: 528, kanji: null, hiragana: 'いいえ', wordTypeCode: 'noun_common', primaryMeaningVi: 'không', primaryMeaningEn: 'no' }),
      makeVocab({ id: 954, kanji: null, hiragana: 'はい', wordTypeCode: 'noun_common', primaryMeaningVi: 'vâng', primaryMeaningEn: 'yes' }),
      makeVocab({ id: 2125, kanji: null, hiragana: 'ありがとう', wordTypeCode: 'noun_common', primaryMeaningVi: 'cảm ơn', primaryMeaningEn: 'thank you' }),
      makeVocab({ id: 2163, kanji: null, hiragana: 'いただきます', wordTypeCode: 'noun_common', primaryMeaningVi: 'xin phép dùng bữa', primaryMeaningEn: 'thank you for meal' }),
      makeVocab({ id: 2242, kanji: '運', hiragana: 'うん', wordTypeCode: 'noun_common', primaryMeaningVi: 'vận may', primaryMeaningEn: 'luck' }),
      hon,
    ];
    const matches = filterCompatibleVocabulary(gO, fakeNouns);
    const surfaces = matches.map((m) => m.vocabulary.kanji || m.vocabulary.hiragana);
    expect(surfaces).toEqual(['運', '本']);
    expect(surfaces).not.toContain('いいえ');
    expect(surfaces).not.toContain('あの');
    expect(surfaces).not.toContain('はい');
    expect(surfaces).not.toContain('ありがとう');
    expect(surfaces).not.toContain('いただきます');
  });

  it('9. Produces natural Vietnamese combined meanings (書いてもいい -> viết cũng được / được phép viết) & blocks redundant action+action combos', () => {
    const kaku = makeVocab({ id: 30, kanji: '書く', hiragana: 'かく', wordTypeCode: 'verb_group1', transitivity: 'transitive', primaryMeaningVi: 'viết' });
    const furu = makeVocab({ id: 31, kanji: '降る', hiragana: 'ふる', wordTypeCode: 'verb_group1', transitivity: 'intransitive', primaryMeaningVi: 'rơi (mưa, tuyết)' });
    const aru = makeVocab({ id: 32, kanji: 'ある', hiragana: 'ある', wordTypeCode: 'verb_group1', transitivity: 'intransitive', primaryMeaningVi: 'có' });
    const shigoto = makeVocab({ id: 33, kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_suru', primaryMeaningVi: 'công việc', primaryMeaningEn: 'work' });

    // A. V + てもいい -> 書いてもいい ("viết cũng được / được phép viết")
    const gTeMoIi = makeGrammar({
      id: 96,
      slug: 'te-mo-ii-desu',
      titleJa: '～てもいいです',
      meaningVi: 'Làm gì cũng được / Được phép làm gì',
      compatibilityRules: [
        {
          id: 961, grammarId: 96, wordTypeCode: 'verb_group1', verbGroupCode: 'group1',
          requiredConjugation: 'te', prefixJa: '', suffixJa: 'もいいです', suffixKana: 'もいいです',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'Vて + もいいです',
        },
      ],
    });
    const mWrite = filterCompatibleVocabulary(gTeMoIi, [kaku])[0]!;
    expect(mWrite.expectedSegmentKanji).toBe('書いてもいいです');
    expect(mWrite.expectedSegmentMeaningVi).toBe('viết cũng được / được phép viết');

    // B. ～に行く blocks redundant motion verb 行く (行きに行く) & non-volitional 降る (降りに行く)
    const gNiIku = makeGrammar({
      id: 580,
      slug: 'ni-iku',
      titleJa: '～に行く',
      meaningVi: 'Đi để làm gì',
      compatibilityRules: [
        {
          id: 5801, grammarId: 580, wordTypeCode: 'verb_group1', verbGroupCode: 'group1',
          requiredConjugation: 'masu_stem', prefixJa: '', suffixJa: 'に行く', suffixKana: 'にいく',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'Vますstem + に行く',
        },
      ],
    });
    const niIkuMatches = filterCompatibleVocabulary(gNiIku, [kaku, iku, furu, aru]);
    expect(niIkuMatches.map((m) => m.vocabulary.kanji)).toEqual(['書く']);
    expect(niIkuMatches[0]!.expectedSegmentMeaningVi).toBe('đi để viết');

    // C. ～をください blocks action noun 仕事 (仕事をください) while allowing tangible noun 本 (本をください)
    const gOKudasai = makeGrammar({
      id: 571,
      slug: 'o-kudasai',
      titleJa: '～をください',
      meaningVi: 'Vui lòng cho tôi...',
      compatibilityRules: [
        {
          id: 5711, grammarId: 571, wordTypeCode: 'noun_common', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: '', suffixJa: 'をください', suffixKana: 'をください',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'N + をください',
        },
        {
          id: 5712, grammarId: 571, wordTypeCode: 'noun_suru', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: '', suffixJa: 'をください', suffixKana: 'をください',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'N + をください',
        },
      ],
    });
    const kudasaiMatches = filterCompatibleVocabulary(gOKudasai, [shigoto, hon]);
    expect(kudasaiMatches.map((m) => m.vocabulary.kanji)).toEqual(['本']);
    expect(kudasaiMatches[0]!.expectedSegmentMeaningVi).toBe('xin cho tôi sách');

    // D. Lesson-aware semantic filtering: Nが下手です / 上手です blocks 机 (desk) and allows 料理 / 日本語 / 運転!
    const tsukue = makeVocab({ id: 34, kanji: '机', hiragana: 'つくえ', wordTypeCode: 'noun_common', primaryMeaningVi: 'cái bàn', primaryMeaningEn: 'desk' });
    const ryouri = makeVocab({ id: 35, kanji: '料理', hiragana: 'りょうり', wordTypeCode: 'noun_suru', primaryMeaningVi: 'nấu ăn', primaryMeaningEn: 'cooking' });
    const nihongo = makeVocab({ id: 36, kanji: '日本語', hiragana: 'にほんご', wordTypeCode: 'noun_common', primaryMeaningVi: 'tiếng Nhật', primaryMeaningEn: 'Japanese language' });
    const gHeta = makeGrammar({
      id: 379,
      slug: 'ga-jouzu-heta',
      titleJa: 'Nが上手です / 下手です',
      meaningVi: 'Giỏi / Kém về kỹ năng N',
      summaryVi: 'Dùng với danh từ chỉ kỹ năng, năng lực hoặc bộ môn mà con người có thể rèn luyện.',
      compatibilityRules: [
        {
          id: 3791, grammarId: 379, wordTypeCode: 'noun_common', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: '', suffixJa: 'が下手です', suffixKana: 'がへたです',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'N + が下手です',
        },
        {
          id: 3792, grammarId: 379, wordTypeCode: 'noun_suru', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: '', suffixJa: 'が下手です', suffixKana: 'がへたです',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'N + が下手です',
        },
      ],
    });
    const hetaMatches = filterCompatibleVocabulary(gHeta, [tsukue, ryouri, nihongo]);
    expect(hetaMatches.map((m) => m.vocabulary.kanji)).toEqual(['料理', '日本語']);
    expect(hetaMatches.map((m) => m.vocabulary.kanji)).not.toContain('机');
    expect(hetaMatches[0]!.expectedSegmentMeaningVi).toBe('kém nấu ăn');
    expect(hetaMatches[0]!.composition?.quality?.tier).toBe('compatible');
    expect(hetaMatches[0]!.composition?.quality?.scores.overall).toBeGreaterThanOrEqual(90);

    // E. Reject eating liquids (水を食べたいです / みずをたべたいです) while approving realistic sentences (ラーメンを食べたいです)
    const gTai = makeGrammar({
      id: 2, slug: 'tai', titleJa: '～たいです', meaningVi: 'muốn làm',
      compatibilityRules: [
        {
          id: 21, grammarId: 2, wordTypeCode: 'verb_group2', verbGroupCode: 'group2',
          requiredConjugation: 'masu_stem', prefixJa: '', suffixJa: 'たいです', suffixKana: 'たいです',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'Vますstem + たいです',
        },
      ],
    });
    const mizuTaberu = validateGrammarVocabExercise({
      grammar: gTai, rule: gTai.compatibilityRules[0]!, vocabulary: taberu,
      userConjugatedInput: '食べたいです', userFullSentence: '水を食べたいです。',
    });
    expect(mizuTaberu.overallPassed).toBe(false);
    expect(mizuTaberu.userInputAnalysis?.isSemanticallyPlausible).toBe(false);

    const ramenTaberu = validateGrammarVocabExercise({
      grammar: gTai, rule: gTai.compatibilityRules[0]!, vocabulary: taberu,
      userConjugatedInput: '食べたいです', userFullSentence: 'ラーメンを食べたいです。',
    });
    expect(ramenTaberu.overallPassed).toBe(true);
    expect(ramenTaberu.userInputAnalysis?.isSemanticallyPlausible).toBe(true);
  });

  it('10. Distinguishes verb aspect classes (existence/stative/change_of_state/psychological) and enforces Keigo social hierarchy', () => {
    const aru = makeVocab({ id: 40, kanji: 'ある', hiragana: 'ある', wordTypeCode: 'verb_group1', transitivity: 'intransitive', primaryMeaningVi: 'có' });
    const shinu = makeVocab({ id: 41, kanji: '死ぬ', hiragana: 'しぬ', wordTypeCode: 'verb_group1', transitivity: 'intransitive', primaryMeaningVi: 'chết' });
    const kekkon = makeVocab({ id: 42, kanji: '結婚する', hiragana: 'けっこんする', wordTypeCode: 'verb_group3', transitivity: 'intransitive', primaryMeaningVi: 'kết hôn' });
    const shiru = makeVocab({ id: 43, kanji: '知る', hiragana: 'しる', wordTypeCode: 'verb_group1', transitivity: 'transitive', primaryMeaningVi: 'biết' });
    const odoroku = makeVocab({ id: 44, kanji: '驚く', hiragana: 'おどろく', wordTypeCode: 'verb_group1', transitivity: 'intransitive', primaryMeaningVi: 'ngạc nhiên' });
    const yomu = makeVocab({ id: 45, kanji: '読む', hiragana: 'よむ', wordTypeCode: 'verb_group1', transitivity: 'transitive', primaryMeaningVi: 'đọc' });
    const miru = makeVocab({ id: 46, kanji: '見る', hiragana: 'みる', wordTypeCode: 'verb_group2', transitivity: 'transitive', primaryMeaningVi: 'xem' });

    // A. ～ている blocks existence verb ある, translates 結婚している as resulting state & 知っている as state of knowing!
    const gTeIru = makeGrammar({
      id: 576, slug: 'te-iru', titleJa: '～ている', meaningVi: 'đang làm / đang ở trạng thái',
      compatibilityRules: [
        { id: 5761, grammarId: 576, wordTypeCode: 'verb_group1', verbGroupCode: 'group1', requiredConjugation: 'te', prefixJa: '', suffixJa: 'いる', suffixKana: 'いる', requiredTag: null, excludedTag: null, transitivityFilter: 'any', followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'Vて + いる' },
        { id: 5762, grammarId: 576, wordTypeCode: 'verb_group3', verbGroupCode: 'group3', requiredConjugation: 'te', prefixJa: '', suffixJa: 'いる', suffixKana: 'いる', requiredTag: null, excludedTag: null, transitivityFilter: 'any', followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'Vて + いる' },
      ],
    });
    const teIruMatches = filterCompatibleVocabulary(gTeIru, [aru, kekkon, shiru, yomu]);
    expect(teIruMatches.map((m) => m.vocabulary.kanji)).toEqual(['結婚する', '知る', '読む']);
    expect(teIruMatches.find((m) => m.vocabulary.kanji === '結婚する')?.expectedSegmentMeaningVi).toContain('trạng thái');
    expect(teIruMatches.find((m) => m.vocabulary.kanji === '知る')?.expectedSegmentMeaningVi).toContain('biết');

    // B. ～ながら blocks instantaneous change_of_state (死ぬ, 結婚する) and existence (ある)
    const gNagara = makeGrammar({
      id: 3, slug: 'nagara', titleJa: '～ながら、～', meaningVi: 'vừa làm V1 vừa làm V2',
      compatibilityRules: [
        { id: 31, grammarId: 3, wordTypeCode: 'verb_group1', verbGroupCode: 'group1', requiredConjugation: 'masu_stem', prefixJa: '', suffixJa: 'ながら', suffixKana: 'ながら', requiredTag: null, excludedTag: null, transitivityFilter: 'any', followingClauseType: 'simultaneous_action', followingClauseHintVi: '', transformationRuleVi: 'Vますstem + ながら' },
      ],
    });
    expect(filterCompatibleVocabulary(gNagara, [aru, shinu, yomu]).map((m) => m.vocabulary.kanji)).toEqual(['読む']);

    // C. ～たい blocks uncontrolled psychological reaction 驚く
    const gTai = makeGrammar({
      id: 2, slug: 'tai', titleJa: '～たいです', meaningVi: 'muốn làm',
      compatibilityRules: [
        { id: 21, grammarId: 2, wordTypeCode: 'verb_group1', verbGroupCode: 'group1', requiredConjugation: 'masu_stem', prefixJa: '', suffixJa: 'たいです', suffixKana: 'たいです', requiredTag: null, excludedTag: null, transitivityFilter: 'any', followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'Vますstem + たいです' },
      ],
    });
    expect(filterCompatibleVocabulary(gTai, [odoroku, yomu]).map((m) => m.vocabulary.kanji)).toEqual(['読む']);

    // D. Keigo おVになります blocks suppletive/1-mora verbs (行く, 見る, 食べる) & uses superior subject 先生は, rejecting 私は!
    const gSonkei = makeGrammar({
      id: 388, slug: 'keigo-sonkeigo', titleJa: 'おVになります（尊敬語）', meaningVi: 'Tôn kính ngữ',
      compatibilityRules: [
        { id: 3881, grammarId: 388, wordTypeCode: 'verb_group1', verbGroupCode: 'group1', requiredConjugation: 'masu_stem', prefixJa: 'お', suffixJa: 'になります', suffixKana: 'になります', requiredTag: null, excludedTag: null, transitivityFilter: 'any', followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'お + Vますstem + になります' },
        { id: 3882, grammarId: 388, wordTypeCode: 'verb_group2', verbGroupCode: 'group2', requiredConjugation: 'masu_stem', prefixJa: 'お', suffixJa: 'になります', suffixKana: 'になります', requiredTag: null, excludedTag: null, transitivityFilter: 'any', followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'お + Vますstem + になります' },
      ],
    });
    const sonkeiMatches = filterCompatibleVocabulary(gSonkei, [iku, miru, taberu, yomu]);
    expect(sonkeiMatches.map((m) => m.vocabulary.kanji)).toEqual(['読む']);
    expect(sonkeiMatches[0]!.composition?.socialContext?.register).toBe('sonkeigo');
    expect(sonkeiMatches[0]!.composition?.suggestedFullSentenceJa).toBe('先生は本をお読みになります。');

    // Reject self-subject with Sonkeigo (私は本をお読みになります。) and approve superior subject (先生は本をお読みになります。)
    const badKeigoSelf = validateGrammarVocabExercise({
      grammar: gSonkei, rule: gSonkei.compatibilityRules[0]!, vocabulary: yomu,
      userConjugatedInput: 'お読みになります', userFullSentence: '私は本をお読みになります。',
    });
    expect(badKeigoSelf.overallPassed).toBe(false);
    expect(badKeigoSelf.userInputAnalysis?.isSemanticallyPlausible).toBe(false);

    const goodKeigoSuperior = validateGrammarVocabExercise({
      grammar: gSonkei, rule: gSonkei.compatibilityRules[0]!, vocabulary: yomu,
      userConjugatedInput: 'お読みになります', userFullSentence: '先生は本をお読みになります。',
    });
    expect(goodKeigoSuperior.overallPassed).toBe(true);
  });
});
