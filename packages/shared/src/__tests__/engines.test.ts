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
