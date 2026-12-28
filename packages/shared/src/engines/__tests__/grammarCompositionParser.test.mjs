import assert from 'node:assert/strict';
import { validateGrammarVocabExercise } from '../../../dist/engines/grammarCompatibility.js';
import {
  parseAndEvaluateComposition,
  parseGrammarStructure,
} from '../../../dist/engines/grammarCompositionParser.js';

const mockGrammar = (overrides) => ({
  id: 1,
  slug: 'test',
  titleJa: 'Nが上手です / 下手です',
  titleRomaji: 'N ga jouzu desu / heta desu',
  meaningVi: 'Giỏi / Kém việc N',
  summaryVi: '',
  jlptCode: 'N5',
  patterns: [],
  compatibilityRules: [],
  ...overrides,
});

const mockRule = (overrides) => ({
  id: 1,
  grammarId: 1,
  patternId: 1,
  wordTypeCode: 'noun_suru',
  verbGroupCode: null,
  requiredConjugation: 'dictionary',
  prefixJa: '',
  suffixJa: 'が上手です',
  suffixKana: 'がじょうずです',
  requiredTag: null,
  excludedTag: null,
  transitivityFilter: 'any',
  followingClauseType: 'none',
  followingClauseHintVi: '',
  transformationRuleVi: '',
  exceptionNotesVi: null,
  exampleBaseJa: '掃除',
  exampleTransformedJa: '掃除が上手です',
  ...overrides,
});

const mockVocab = (overrides) => ({
  id: 1,
  kanji: '掃除',
  hiragana: 'そうじ',
  romaji: 'souji',
  primaryMeaningVi: 'dọn dẹp',
  wordTypeCode: 'noun_suru',
  verbGroupCode: null,
  transitivity: null,
  jlptCode: 'N5',
  ...overrides,
});

const cases = [
  // Mandatory Section 8 cases: Nが上手です / 下手です
  {
    name: '1. Kanji + branch 1 (掃除が上手です)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({}),
    input: '掃除が上手です',
    expectStatus: 'CORRECT',
  },
  {
    name: '2. Kanji + branch 2 (掃除が下手です)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({}),
    input: '掃除が下手です',
    expectStatus: 'CORRECT',
  },
  {
    name: '3. Hiragana + branch 1 (そうじが上手です)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({}),
    input: 'そうじが上手です',
    expectStatus: 'CORRECT',
  },
  {
    name: '4. Hiragana + branch 2 (そうじが下手です)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({}),
    input: 'そうじが下手です',
    expectStatus: 'CORRECT',
  },
  {
    name: '5. Context prefix + branch 2 (私は掃除が下手です)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({}),
    input: '私は掃除が下手です',
    expectStatus: 'CORRECT',
  },
  {
    name: '6. Degree modifier + negative polite (私は掃除があまり上手ではありません)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({}),
    input: '私は掃除があまり上手ではありません',
    expectStatus: 'CORRECT',
  },
  {
    name: '7. Wrong particle (掃除を下手です)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({}),
    input: '掃除を下手です',
    expectStatus: 'INCORRECT',
  },
  {
    name: '8. Missing grammar core (掃除が)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({}),
    input: '掃除が',
    expectStatus: 'PARTIALLY_CORRECT',
  },
  {
    name: '9. Plain form (掃除が上手)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({}),
    input: '掃除が上手',
    expectStatus: 'CORRECT',
  },
  {
    name: '10. Inline Furigana (掃除（そうじ）が下手です。)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({}),
    input: '掃除（そうじ）が下手です。',
    expectStatus: 'CORRECT',
  },
  // Additional N5-N1 multi-group cases
  {
    name: '11. N5 Verb + んです / のです (日本へ行くのです)',
    grammar: mockGrammar({ titleJa: '～んです / ～のです' }),
    rule: mockRule({ wordTypeCode: 'verb_group1', verbGroupCode: 'group1', requiredConjugation: 'dictionary', suffixJa: 'んです', suffixKana: 'んです' }),
    vocab: mockVocab({ kanji: '行く', hiragana: 'いく', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }),
    input: '日本へ行くのです',
    expectStatus: 'CORRECT',
  },
  {
    name: '12. N4 Verb-ta + あとで (ご飯を食べたあとで)',
    grammar: mockGrammar({ titleJa: '～たあとで / Nのあとで' }),
    rule: mockRule({ wordTypeCode: 'verb_group2', verbGroupCode: 'group2', requiredConjugation: 'ta', suffixJa: 'あとで', suffixKana: 'あとで' }),
    vocab: mockVocab({ kanji: '食べる', hiragana: 'たべる', wordTypeCode: 'verb_group2', verbGroupCode: 'group2' }),
    input: 'ご飯を食べたあとで',
    expectStatus: 'CORRECT',
  },
  {
    name: '13. N4 Noun + のあとで (仕事のあとで)',
    grammar: mockGrammar({ titleJa: '～たあとで / Nのあとで' }),
    rule: mockRule({ wordTypeCode: 'noun_common', requiredConjugation: 'dictionary', suffixJa: 'のあとで', suffixKana: 'のあとで' }),
    vocab: mockVocab({ kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common' }),
    input: '仕事のあとで',
    expectStatus: 'CORRECT',
  },
  {
    name: '14. N3 Noun + にとって (学生にとって)',
    grammar: mockGrammar({ titleJa: '～にとって' }),
    rule: mockRule({ wordTypeCode: 'noun_common', requiredConjugation: 'dictionary', suffixJa: 'にとって', suffixKana: 'にとって' }),
    vocab: mockVocab({ kanji: '学生', hiragana: 'がくせい', wordTypeCode: 'noun_common' }),
    input: '学生にとって',
    expectStatus: 'CORRECT',
  },
  {
    name: '15. N2 Noun + に基づいて (経験に基づいて)',
    grammar: mockGrammar({ titleJa: '～に基づいて' }),
    rule: mockRule({ wordTypeCode: 'noun_common', requiredConjugation: 'dictionary', suffixJa: 'に基づいて', suffixKana: 'にもとづいて' }),
    vocab: mockVocab({ kanji: '経験', hiragana: 'けいけん', wordTypeCode: 'noun_common' }),
    input: '経験に基づいて',
    expectStatus: 'CORRECT',
  },
  {
    name: '16. N1 Noun + をもって (本日をもって)',
    grammar: mockGrammar({ titleJa: '～をもって' }),
    rule: mockRule({ wordTypeCode: 'noun_common', requiredConjugation: 'dictionary', suffixJa: 'をもって', suffixKana: 'をもって' }),
    vocab: mockVocab({ kanji: '本日', hiragana: 'ほんじつ', wordTypeCode: 'noun_common' }),
    input: '本日をもって',
    expectStatus: 'CORRECT',
  },
  // Critical missing-particle cases (MUST NEVER BE CORRECT!)
  {
    name: '17. Missing required particle が (料理下手です -> PARTIALLY_CORRECT)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({ kanji: '料理', hiragana: 'りょうり', romaji: 'ryouri', primaryMeaningVi: 'nấu ăn' }),
    input: '料理下手です',
    expectStatus: 'PARTIALLY_CORRECT',
  },
  {
    name: '18. Missing required particle が (料理上手です -> PARTIALLY_CORRECT)',
    grammar: mockGrammar({}),
    rule: mockRule({}),
    vocab: mockVocab({ kanji: '料理', hiragana: 'りょうり', romaji: 'ryouri', primaryMeaningVi: 'nấu ăn' }),
    input: '料理上手です',
    expectStatus: 'PARTIALLY_CORRECT',
  },
  // Mandatory POS-based Connection Engine cases: ～たびに / Nのたびに
  {
    name: '19. VERB 調べる + たびに (調べるたびに -> CORRECT)',
    grammar: mockGrammar({ titleJa: '～たびに / Nのたびに' }),
    rule: mockRule({ wordTypeCode: 'verb_group2', verbGroupCode: 'group2', requiredConjugation: 'dictionary', suffixJa: 'たびに', suffixKana: 'たびに' }),
    vocab: mockVocab({ kanji: '調べる', hiragana: 'しらべる', wordTypeCode: 'verb_group2', verbGroupCode: 'group2' }),
    input: '調べるたびに',
    expectStatus: 'CORRECT',
  },
  {
    name: '20. VERB 調べる + のたびに FORBIDDEN (調べるのたびに -> INCORRECT)',
    grammar: mockGrammar({ titleJa: '～たびに / Nのたびに' }),
    rule: mockRule({ wordTypeCode: 'verb_group2', verbGroupCode: 'group2', requiredConjugation: 'dictionary', suffixJa: 'たびに', suffixKana: 'たびに' }),
    vocab: mockVocab({ kanji: '調べる', hiragana: 'しらべる', wordTypeCode: 'verb_group2', verbGroupCode: 'group2' }),
    input: '調べるのたびに',
    expectStatus: 'INCORRECT',
  },
  {
    name: '21. VERB3 勉強する + たびに (勉強するたびに -> CORRECT)',
    grammar: mockGrammar({ titleJa: '～たびに / Nのたびに' }),
    rule: mockRule({ wordTypeCode: 'verb_group3', verbGroupCode: 'group3', requiredConjugation: 'dictionary', suffixJa: 'たびに', suffixKana: 'たびに' }),
    vocab: mockVocab({ kanji: '勉強する', hiragana: 'べんきょうする', wordTypeCode: 'verb_group3', verbGroupCode: 'group3' }),
    input: '勉強するたびに',
    expectStatus: 'CORRECT',
  },
  {
    name: '22. VERB3 勉強する + のたびに FORBIDDEN (勉強するのたびに -> INCORRECT)',
    grammar: mockGrammar({ titleJa: '～たびに / Nのたびに' }),
    rule: mockRule({ wordTypeCode: 'verb_group3', verbGroupCode: 'group3', requiredConjugation: 'dictionary', suffixJa: 'たびに', suffixKana: 'たびに' }),
    vocab: mockVocab({ kanji: '勉強する', hiragana: 'べんきょうする', wordTypeCode: 'verb_group3', verbGroupCode: 'group3' }),
    input: '勉強するのたびに',
    expectStatus: 'INCORRECT',
  },
  {
    name: '23. NOUN 試験 + のたびに (試験のたびに -> CORRECT)',
    grammar: mockGrammar({ titleJa: '～たびに / Nのたびに' }),
    rule: mockRule({ wordTypeCode: 'noun_common', requiredConjugation: 'dictionary', suffixJa: 'のたびに', suffixKana: 'のたびに' }),
    vocab: mockVocab({ kanji: '試験', hiragana: 'しけん', wordTypeCode: 'noun_common' }),
    input: '試験のたびに',
    expectStatus: 'CORRECT',
  },
  {
    name: '24. NOUN 試験 missing の (試験たびに -> PARTIALLY_CORRECT)',
    grammar: mockGrammar({ titleJa: '～たびに / Nのたびに' }),
    rule: mockRule({ wordTypeCode: 'noun_common', requiredConjugation: 'dictionary', suffixJa: 'のたびに', suffixKana: 'のたびに' }),
    vocab: mockVocab({ kanji: '試験', hiragana: 'しけん', wordTypeCode: 'noun_common' }),
    input: '試験たびに',
    expectStatus: 'PARTIALLY_CORRECT',
  },
];

let passed = 0;
for (const tc of cases) {
  const res = parseAndEvaluateComposition({
    grammar: tc.grammar,
    rule: tc.rule,
    vocabulary: tc.vocab,
    userInput: tc.input,
  });
  assert.equal(res.status, tc.expectStatus, `FAIL [${tc.name}]: got ${res.status}, expected ${tc.expectStatus} (${res.diagnosticVi})`);
  passed++;
}

// End-to-end check on validateGrammarVocabExercise: 料理下手です MUST be rejected (isCorrect: false)!
const ryouriVocab = mockVocab({ kanji: '料理', hiragana: 'りょうり', romaji: 'ryouri', primaryMeaningVi: 'nấu ăn' });
const missingParticleE2E = validateGrammarVocabExercise({
  grammar: mockGrammar({}),
  rule: mockRule({}),
  vocabulary: ryouriVocab,
  userConjugatedInput: '料理下手です',
});
assert.equal(missingParticleE2E.overallPassed, false, 'CRITICAL FAIL: 料理下手です was marked overallPassed=true!');

const validHetaE2E = validateGrammarVocabExercise({
  grammar: mockGrammar({}),
  rule: mockRule({}),
  vocabulary: ryouriVocab,
  userConjugatedInput: '料理が下手です',
});
assert.equal(validHetaE2E.overallPassed, true, 'FAIL: 料理が下手です should be overallPassed=true!');

// Verify token-level breakdown for 掃除が下手です
const detailRes = parseAndEvaluateComposition({
  grammar: mockGrammar({}),
  rule: mockRule({}),
  vocabulary: mockVocab({}),
  userInput: '掃除が下手です',
});
const roles = detailRes.tokens.map((t) => `${t.surface}:${t.role}`);
assert.deepEqual(roles, ['掃除:vocabulary', 'が:particle', '下手:grammar_core', 'です:politeness_ending']);

// Verify parseGrammarStructure produces structured spec
const spec = parseGrammarStructure(mockGrammar({}), mockRule({}));
assert.equal(spec.particle_slot, 'が');
assert.ok(spec.grammar_variants.length >= 20);

console.log(`✅ ALL ${passed}/${cases.length} Composition Parser tests PASSED!`);
console.log('Token breakdown for 掃除が下手です:', roles.join(' | '));
