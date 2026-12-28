import assert from 'node:assert/strict';
import { validateGrammarVocabExercise } from '../../../dist/engines/grammarCompatibility.js';
import {
  detectMultiSlotTemplate,
  evaluateMultiSlotComposition,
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

// MULTI-SLOT GRAMMAR TESTS (N1やN2など, N1もN2も, N1からN2まで, N1だけでなくN2も, N1よりN2のほうが)
const ameVocab = mockVocab({ kanji: '飴', hiragana: 'あめ', romaji: 'ame', primaryMeaningVi: 'kẹo', wordTypeCode: 'noun_common' });
const yaNadoGrammar = mockGrammar({ titleJa: 'N1やN2など', meaningVi: 'N1, N2 và những thứ tương tự' });
const yaNadoRule = mockRule({ wordTypeCode: 'noun_common', requiredConjugation: 'dictionary', suffixJa: 'や', suffixKana: 'や' });

const multiSlotCases = [
  { name: 'MS1. 飴や本などがあります -> CORRECT', grammar: yaNadoGrammar, vocab: ameVocab, input: '飴や本などがあります', expectStatus: 'CORRECT', expectPhrase: '飴や本など' },
  { name: 'MS2. 飴や本や雑誌などがあります (3 nouns) -> CORRECT', grammar: yaNadoGrammar, vocab: ameVocab, input: '飴や本や雑誌などがあります', expectStatus: 'CORRECT', expectPhrase: '飴や本や雑誌など' },
  { name: 'MS3. 飴や本 (missing など) -> PARTIALLY_CORRECT', grammar: yaNadoGrammar, vocab: ameVocab, input: '飴や本', expectStatus: 'PARTIALLY_CORRECT' },
  { name: 'MS4. 飴本などがあります (missing や) -> INCORRECT', grammar: yaNadoGrammar, vocab: ameVocab, input: '飴本などがあります', expectStatus: 'INCORRECT' },
  { name: 'MS5. 飴やなどがあります (missing N2) -> INCORRECT', grammar: yaNadoGrammar, vocab: ameVocab, input: '飴やなどがあります', expectStatus: 'INCORRECT' },
  { name: 'MS6. 飴と本などがあります (と vs や) -> INCORRECT', grammar: yaNadoGrammar, vocab: ameVocab, input: '飴と本などがあります', expectStatus: 'INCORRECT' },
  { name: 'MS7. あめやほんながあります (Hiragana) -> PARTIALLY_CORRECT (missing など)', grammar: yaNadoGrammar, vocab: ameVocab, input: 'あめやほんながあります', expectStatus: 'PARTIALLY_CORRECT' },
  { name: 'MS8. あめやほんなどがあります (Hiragana) -> CORRECT', grammar: yaNadoGrammar, vocab: ameVocab, input: 'あめやほんなどがあります', expectStatus: 'CORRECT', expectPhrase: 'あめやほんなど' },
  { name: 'MS9. N1もN2も (飴も本も) -> CORRECT', grammar: mockGrammar({ titleJa: 'N1もN2も' }), vocab: ameVocab, input: '飴も本もあります', expectStatus: 'CORRECT', expectPhrase: '飴も本も' },
  { name: 'MS10. N1からN2まで (東京から大阪まで) -> CORRECT', grammar: mockGrammar({ titleJa: 'N1からN2まで' }), vocab: mockVocab({ kanji: '東京', hiragana: 'とうきょう', wordTypeCode: 'noun_common' }), input: '東京から大阪まで行きます', expectStatus: 'CORRECT', expectPhrase: '東京から大阪まで' },
  { name: 'MS11. N1だけでなくN2も -> CORRECT', grammar: mockGrammar({ titleJa: 'N1だけでなくN2も' }), vocab: ameVocab, input: '飴だけでなく本もあります', expectStatus: 'CORRECT', expectPhrase: '飴だけでなく本も' },
  { name: 'MS12. N1よりN2のほうが -> CORRECT', grammar: mockGrammar({ titleJa: 'N1よりN2のほうが' }), vocab: ameVocab, input: '飴より本のほうが好きです', expectStatus: 'CORRECT', expectPhrase: '飴より本のほうが' },
  // Mandatory ～やら～やら multi-component tests (NOUN, VERB, I-ADJ, full sentence, errors)
  { name: 'MS13. ～やら～やら NOUN (仕事やら試験やら) -> CORRECT', grammar: mockGrammar({ titleJa: '～やら～やら' }), vocab: mockVocab({ kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common' }), input: '仕事やら試験やら', expectStatus: 'CORRECT', expectPhrase: '仕事やら試験やら' },
  { name: 'MS14. ～やら～やら FULL SENTENCE (仕事やら試験やらで、毎日忙しいです。) -> CORRECT', grammar: mockGrammar({ titleJa: '～やら～やら' }), vocab: mockVocab({ kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common' }), input: '仕事やら試験やらで、毎日忙しいです。', expectStatus: 'CORRECT', expectPhrase: '仕事やら試験やら' },
  { name: 'MS15. ～やら～やら missing slot 2 (仕事やら) -> PARTIALLY_CORRECT', grammar: mockGrammar({ titleJa: '～やら～やら' }), vocab: mockVocab({ kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common' }), input: '仕事やら', expectStatus: 'PARTIALLY_CORRECT' },
  { name: 'MS16. ～やら～やら missing connector 1 (仕事試験やら) -> INCORRECT', grammar: mockGrammar({ titleJa: '～やら～やら' }), vocab: mockVocab({ kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common' }), input: '仕事試験やら', expectStatus: 'INCORRECT' },
  { name: 'MS17. ～やら～やら missing connector 2 (仕事やら試験) -> PARTIALLY_CORRECT', grammar: mockGrammar({ titleJa: '～やら～やら' }), vocab: mockVocab({ kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common' }), input: '仕事やら試験', expectStatus: 'PARTIALLY_CORRECT' },
  { name: 'MS18. ～やら～やら wrong connector (仕事と試験) -> INCORRECT', grammar: mockGrammar({ titleJa: '～やら～やら' }), vocab: mockVocab({ kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common' }), input: '仕事と試験', expectStatus: 'INCORRECT' },
  { name: 'MS19. ～やら～やら VERB (食べるやら飲むやら) -> CORRECT', grammar: mockGrammar({ titleJa: '～やら～やら' }), vocab: mockVocab({ kanji: '食べる', hiragana: 'たべる', wordTypeCode: 'verb_group2', verbGroupCode: 'group2' }), input: '食べるやら飲むやら', expectStatus: 'CORRECT', expectPhrase: '食べるやら飲むやら' },
  { name: 'MS20. ～やら～やら I-ADJ (暑いやら寒いやら) -> CORRECT', grammar: mockGrammar({ titleJa: '～やら～やら' }), vocab: mockVocab({ kanji: '暑い', hiragana: 'あつい', wordTypeCode: 'adj_i' }), input: '暑いやら寒いやら', expectStatus: 'CORRECT', expectPhrase: '暑いやら寒いやら' },
  // Branch D: Nominalized verb clauses (Vるのやら...) & Elliptical fragment rule
  { name: 'MS21. ～やら～やら Nominalized 1-clause fragment (本を読むのやら) -> PARTIALLY_CORRECT', grammar: mockGrammar({ titleJa: '～やら～やら' }), vocab: mockVocab({ kanji: '読む', hiragana: 'よむ', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }), input: '本を読むのやら', expectStatus: 'PARTIALLY_CORRECT' },
  { name: 'MS22. ～やら～やら Nominalized 2-clause complete (本を読むのやら、映画を見るのやら) -> CORRECT', grammar: mockGrammar({ titleJa: '～やら～やら' }), vocab: mockVocab({ kanji: '読む', hiragana: 'よむ', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' }), input: '本を読むのやら、映画を見るのやら', expectStatus: 'CORRECT', expectPhrase: '本を読むのやら映画を見るのやら' },
];

for (const tc of multiSlotCases) {
  assert.ok(detectMultiSlotTemplate(tc.grammar.titleJa), `Template not detected for ${tc.grammar.titleJa}`);
  const res = evaluateMultiSlotComposition({ grammar: tc.grammar, vocabulary: tc.vocab, userInput: tc.input });
  assert.ok(res, `Null result for ${tc.name}`);
  assert.equal(res.status, tc.expectStatus, `FAIL [${tc.name}]: got ${res.status}, expected ${tc.expectStatus} (${res.diagnosticVi})`);
  if (tc.expectPhrase) {
    assert.equal(res.matched_grammar_phrase, tc.expectPhrase, `FAIL phrase [${tc.name}]: got ${res.matched_grammar_phrase}`);
  }
}

// End-to-end validateGrammarVocabExercise for N1やN2など
const e2eYaNado = validateGrammarVocabExercise({
  grammar: yaNadoGrammar,
  rule: yaNadoRule,
  vocabulary: ameVocab,
  userConjugatedInput: '飴や本などがあります',
});
assert.equal(e2eYaNado.overallPassed, true);
assert.equal(e2eYaNado.expectedSegmentKanji, '飴や本など');

console.log(`✅ ALL ${passed + multiSlotCases.length}/${cases.length + multiSlotCases.length} Single-Slot + Multi-Slot Parser tests PASSED!`);
console.log('Token breakdown for 掃除が下手です:', roles.join(' | '));
console.log('Multi-slot phrase for 飴や本などがあります:', e2eYaNado.expectedSegmentKanji);

// MANDATORY POTENTIAL FORM (可能形) & INVALID INPUT REGRESSION TESTS (Section 8)
const potentialGrammar = mockGrammar({ titleJa: 'Vられる / Vえる（可能形）', meaningVi: 'Có thể làm gì' });
const makePotRule = (wt, vg) =>
  mockRule({
    wordTypeCode: wt,
    verbGroupCode: vg,
    requiredConjugation: 'potential',
    suffixJa: '',
    suffixKana: '',
  });
const makePotVocab = (kj, hira, wt, vg) =>
  mockVocab({ kanji: kj, hiragana: hira, wordTypeCode: wt, verbGroupCode: vg });

const potCases = [
  { name: 'P1. 行く -> 行ける', v: makePotVocab('行く', 'いく', 'verb_group1', 'group1'), r: makePotRule('verb_group1', 'group1'), in: '行ける', ok: true },
  { name: 'P2. 書く -> 書ける', v: makePotVocab('書く', 'かく', 'verb_group1', 'group1'), r: makePotRule('verb_group1', 'group1'), in: '書ける', ok: true },
  { name: 'P3. 飲む -> 飲める', v: makePotVocab('飲む', 'のむ', 'verb_group1', 'group1'), r: makePotRule('verb_group1', 'group1'), in: '飲める', ok: true },
  { name: 'P4. 話す -> 話せる', v: makePotVocab('話す', 'はなす', 'verb_group1', 'group1'), r: makePotRule('verb_group1', 'group1'), in: '話せる', ok: true },
  { name: 'P5. 食べる -> 食べられる', v: makePotVocab('食べる', 'たべる', 'verb_group2', 'group2'), r: makePotRule('verb_group2', 'group2'), in: '食べられる', ok: true },
  { name: 'P6. 見る -> 見られる', v: makePotVocab('見る', 'みる', 'verb_group2', 'group2'), r: makePotRule('verb_group2', 'group2'), in: '見られる', ok: true },
  { name: 'P7. 帰る (Group 1 -ru) -> 帰れる', v: makePotVocab('帰る', 'かえる', 'verb_group1', 'group1'), r: makePotRule('verb_group1', 'group1'), in: '帰れる', ok: true },
  { name: 'P8. する -> できる', v: makePotVocab('する', 'する', 'verb_group3', 'group3'), r: makePotRule('verb_group3', 'group3'), in: 'できる', ok: true },
  { name: 'P9. 来る -> 来られる', v: makePotVocab('来る', 'くる', 'verb_group3', 'group3'), r: makePotRule('verb_group3', 'group3'), in: '来られる', ok: true },
  { name: 'P10. 行く -> 行くられる (WRONG_MORPHOLOGY)', v: makePotVocab('行く', 'いく', 'verb_group1', 'group1'), r: makePotRule('verb_group1', 'group1'), in: '行くられる', ok: false },
  { name: 'P11. 行く -> 行けられる (WRONG_MORPHOLOGY)', v: makePotVocab('行く', 'いく', 'verb_group1', 'group1'), r: makePotRule('verb_group1', 'group1'), in: '行けられる', ok: false },
  { name: 'P12. 食べる -> 食べれる (ら抜き言葉 non-standard)', v: makePotVocab('食べる', 'たべる', 'verb_group2', 'group2'), r: makePotRule('verb_group2', 'group2'), in: '食べれる', ok: false },
  { name: 'P13. 行く -> s (INVALID_INPUT)', v: makePotVocab('行く', 'いく', 'verb_group1', 'group1'), r: makePotRule('verb_group1', 'group1'), in: 's', ok: false, checkInvalid: true },
  { name: 'P14. 行く -> abc (INVALID_INPUT)', v: makePotVocab('行く', 'いく', 'verb_group1', 'group1'), r: makePotRule('verb_group1', 'group1'), in: 'abc', ok: false, checkInvalid: true },
];

for (const tc of potCases) {
  const res = validateGrammarVocabExercise({
    grammar: potentialGrammar,
    rule: tc.r,
    vocabulary: tc.v,
    userConjugatedInput: tc.in,
  });
  assert.equal(res.overallPassed, tc.ok, `FAIL [${tc.name}]: got overallPassed=${res.overallPassed}, expected ${tc.ok}`);
  if (tc.checkInvalid) {
    assert.equal(res.userInputAnalysis?.isSemanticallyPlausible, false, `FAIL [${tc.name}]: invalid input marked plausible!`);
  }
}
console.log(`✅ ALL ${potCases.length}/${potCases.length} Potential Form & INVALID_INPUT tests PASSED!`);

// MANDATORY ～反面 TWO-CLAUSE CONTRASTIVE REGRESSION TESTS
const hanmenGrammar = mockGrammar({ titleJa: '～反面', meaningVi: 'Một mặt... nhưng mặt khác...' });
const atarashiiVocab = mockVocab({ kanji: '新しい', hiragana: 'あたらしい', primaryMeaningVi: 'mới', wordTypeCode: 'adj_i' });
const hanmenRuleAdjI = mockRule({ wordTypeCode: 'adj_i', requiredConjugation: 'dictionary', suffixJa: '反面', suffixKana: 'はんめん' });

const hanmenRes = validateGrammarVocabExercise({
  grammar: hanmenGrammar,
  rule: hanmenRuleAdjI,
  vocabulary: atarashiiVocab,
  userConjugatedInput: '新しい反面',
});
assert.equal(hanmenRes.overallPassed, true, 'FAIL: 新しい反面 morphology/connection should pass');
assert.ok(
  !hanmenRes.suggestedFullSentenceJa.endsWith('反面。'),
  `FAIL: suggestedFullSentenceJa must be 2-clause, got: ${hanmenRes.suggestedFullSentenceJa}`
);
assert.ok(
  hanmenRes.suggestedFullSentenceJa.includes('、'),
  `FAIL: suggestedFullSentenceJa must contain 2nd clause, got: ${hanmenRes.suggestedFullSentenceJa}`
);

const hanmenFullRes = validateGrammarVocabExercise({
  grammar: hanmenGrammar,
  rule: hanmenRuleAdjI,
  vocabulary: atarashiiVocab,
  userConjugatedInput: '新しい反面',
  userFullSentence: 'この製品は新しい反面、値段が高いです。',
});
assert.equal(hanmenFullRes.overallPassed, true, 'FAIL: full 2-clause ～反面 sentence should pass');

console.log('✅ ALL ～反面 2-clause contrastive tests PASSED! Example:', hanmenRes.suggestedFullSentenceJa, '|', hanmenRes.suggestedFullSentenceVi);

// MANDATORY CONTEXT-AWARE RANDOMIZED EXAMPLE & ANTI-REPEAT TEST (～代わりに)
const kawariniGrammar = mockGrammar({ titleJa: '～代わりに', meaningVi: 'Thay vì...' });
const nomuVocab = mockVocab({ kanji: '飲む', hiragana: 'のむ', primaryMeaningVi: 'uống', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' });
const kawariniRule = mockRule({ wordTypeCode: 'verb_group1', verbGroupCode: 'group1', requiredConjugation: 'dictionary', suffixJa: '代わりに', suffixKana: 'かわりに' });

const generatedSet = new Set();
for (let i = 0; i < 4; i++) {
  const r = validateGrammarVocabExercise({
    grammar: kawariniGrammar,
    rule: kawariniRule,
    vocabulary: nomuVocab,
    userConjugatedInput: '飲む代わりに',
  });
  assert.equal(r.overallPassed, true);
  assert.ok(!r.suggestedFullSentenceJa.includes('詳しく調べています'), `FAIL: hardcoded 詳しく調べています appeared: ${r.suggestedFullSentenceJa}`);
  generatedSet.add(r.suggestedFullSentenceJa);
}
assert.ok(generatedSet.size >= 3, `FAIL: expected >=3 distinct randomized examples, got ${generatedSet.size}`);
console.log('✅ ALL ～代わりに randomized anti-repeat tests PASSED! Distinct examples:', generatedSet.size);
