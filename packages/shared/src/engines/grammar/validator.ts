import type {
  GrammarCompatibilityRule,
  GrammarExerciseCheckResult,
  GrammarItem,
  SentenceEvaluationResult,
  UserInputAnalysis,
  VocabularyItem,
} from "../../types/index.js";
import {
  checkConjugationAnswer,
  conjugateWord,
  getFormMetadata,
} from "../conjugation.js";
import {
  isSemanticallyCompatiblePair,
  resolveGrammarComposition,
} from "../grammarComposition.js";
import {
  kanaToRomaji,
  katakanaToHiragana,
  normalizeJapaneseInput,
  normalizeRomajiInput,
} from "../kanaRomaji.js";
import {
  detectInputScript,
  stripInlineFuriganaAndPunct,
} from "./core.js";
import {
  detectMultiSlotTemplate,
  expandNaturalPoliteEquivalents,
} from "./rules.js";
import {
  evaluateMultiSlotComposition,
  parseAndEvaluateComposition,
} from "./parser.js";
import {
  evaluateSemanticPlausibility,
  isVocabCompatibleWithRule,
} from "./semantic.js";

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

  const rawPhraseInput = stripInlineFuriganaAndPunct(userConjugatedInput || "");
  const rawSentenceInput = stripInlineFuriganaAndPunct(userFullSentence || "");
  const primarySubmittedText = rawSentenceInput || rawPhraseInput;
  const inputScript = detectInputScript(rawPhraseInput || rawSentenceInput);

  // LAYER 1 — STRICT INPUT VALIDATION: Reject empty or non-Japanese gibberish (e.g. "s", "abc")
  // Never mark invalid Latin input as semantically plausible or correct!
  const hasJapaneseChar = /[\u3040-\u30ff\u4e00-\u9faf]/.test(
    primarySubmittedText,
  );
  if (!primarySubmittedText || !hasJapaneseChar) {
    const expectedConj = conjugateWord(
      {
        id: vocabulary.id,
        kanji: vocabulary.kanji,
        hiragana: vocabulary.hiragana,
        wordTypeCode: vocabulary.wordTypeCode,
        verbGroupCode: vocabulary.verbGroupCode,
        transitivity: vocabulary.transitivity,
      },
      rule.requiredConjugation,
    );
    const expectedComp = resolveGrammarComposition({
      grammar,
      rule,
      vocabulary,
      conjugation: expectedConj,
    });
    const normRomajiIn = normalizeRomajiInput(primarySubmittedText);
    const expectedRomajiFull = normalizeRomajiInput(
      kanaToRomaji(expectedComp.expectedSegmentKana),
    );
    const expectedRomajiConj = normalizeRomajiInput(
      expectedConj.conjugatedRomaji,
    );
    const isExactValidRomaji =
      normRomajiIn.length >= 3 &&
      (normRomajiIn === expectedRomajiFull ||
        normRomajiIn === expectedRomajiConj);

    if (!primarySubmittedText || !isExactValidRomaji) {
      const formMeta = getFormMetadata(rule.requiredConjugation);
      const invalidMsg = `Input không hợp lệ ("${primarySubmittedText || "(trống)"}"): Chưa nhập đáp án tiếng Nhật (Kanji/Hiragana) có thể kiểm tra. Đáp án chuẩn: ${expectedComp.expectedSegmentKanji} (${expectedComp.expectedSegmentKana}).`;
      return {
        isConjugationCorrect: false,
        isGrammarCorrect: false,
        isSentenceNatural: false,
        overallPassed: false,
        conjugationCheck: {
          isCorrect: false,
          userInputNormalized: primarySubmittedText,
          matchedBy: "none",
          expectedKanji: expectedConj.conjugatedKanji,
          expectedKana: expectedConj.conjugatedKana,
          expectedRomaji: expectedConj.conjugatedRomaji,
          explanationVi: invalidMsg,
          ruleStepsVi: [
            `Động từ/Từ gốc: ${vocabulary.kanji || vocabulary.hiragana} (${vocabulary.hiragana})`,
            `Dạng yêu cầu: ${formMeta.nameVi} (${formMeta.nameJa}) — ${expectedConj.ruleExplanationVi}`,
            `Đáp án chuẩn: ${expectedComp.expectedSegmentKanji} (${expectedComp.expectedSegmentKana})`,
          ],
        },
        expectedSegmentKanji: expectedComp.expectedSegmentKanji,
        expectedSegmentKana: expectedComp.expectedSegmentKana,
        expectedSegmentMeaningVi: expectedComp.expectedSegmentMeaningVi,
        suggestedFullSentenceJa: expectedComp.suggestedFullSentenceJa,
        suggestedFullSentenceKana: expectedComp.suggestedFullSentenceKana,
        suggestedFullSentenceVi: expectedComp.suggestedFullSentenceVi,
        feedbackVi: [
          `❌ Trạng thái: INVALID_INPUT — Input "${primarySubmittedText || "(trống)"}" không phải tiếng Nhật hợp lệ.`,
          `💡 Gợi ý: ${vocabulary.kanji || vocabulary.hiragana} (${vocabulary.hiragana}) → ${expectedComp.expectedSegmentKanji} (${expectedComp.expectedSegmentKana}).`,
        ],
        breakdownVi: [
          {
            segment: vocabulary.kanji
              ? `${vocabulary.kanji} (${vocabulary.hiragana})`
              : vocabulary.hiragana,
            roleVi: `${vocabulary.wordTypeNameVi} — nghĩa: "${vocabulary.primaryMeaningVi}"`,
          },
          {
            segment: `${expectedComp.expectedSegmentKanji} (${expectedComp.expectedSegmentKana})`,
            roleVi: `Đáp án chuẩn của mẫu "${grammar.titleJa}"`,
          },
        ],
        userInputAnalysis: {
          submittedInput: primarySubmittedText,
          inputScript,
          matchedAlternativeWord: null,
          isCustomWordAccepted: false,
          isSemanticallyPlausible: false,
          semanticVerdict: "grammar_error",
          semanticReasonVi: invalidMsg,
          translationEstimateVi: "",
        },
      };
    }
  }

  // MULTI-SLOT GRAMMAR SHORT-CIRCUIT (e.g. N1やN2など, N1もN2も, N1からN2まで, N1だけでなくN2も, N1よりN2のほうが)
  if (detectMultiSlotTemplate(grammar.titleJa)) {
    const ms = evaluateMultiSlotComposition({
      grammar,
      vocabulary,
      userInput: primarySubmittedText,
    });
    if (ms) {
      const expectedPhrase =
        ms.matched_grammar_phrase ||
        `${vocabulary.kanji || vocabulary.hiragana}${rule.suffixJa || ""}`;
      const fullSent = ms.full_sentence
        ? `${ms.full_sentence}。`
        : `${expectedPhrase}。`;
      return {
        isConjugationCorrect: ms.isValid,
        isGrammarCorrect: ms.isValid,
        isSentenceNatural: ms.isValid,
        overallPassed: ms.isValid,
        conjugationCheck: {
          isCorrect: ms.isValid,
          userInputNormalized: ms.normalized_sentence,
          matchedBy: ms.isValid ? "kanji" : "none",
          expectedKanji: vocabulary.kanji || vocabulary.hiragana,
          expectedKana: vocabulary.hiragana,
          expectedRomaji: vocabulary.romaji,
          explanationVi: ms.diagnosticVi,
          ruleStepsVi: ms.breakdownVi.map((b) => `${b.segment}: ${b.roleVi}`),
        },
        expectedSegmentKanji: expectedPhrase,
        expectedSegmentKana: expectedPhrase,
        expectedSegmentMeaningVi: grammar.meaningVi,
        suggestedFullSentenceJa: fullSent,
        suggestedFullSentenceKana: fullSent,
        suggestedFullSentenceVi: `${grammar.meaningVi} (${Object.entries(
          ms.slot_values,
        )
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ")})`,
        feedbackVi: [
          ms.isValid ? `✅ ${ms.diagnosticVi}` : `❌ ${ms.diagnosticVi}`,
        ],
        breakdownVi: ms.breakdownVi,
        userInputAnalysis: {
          submittedInput: primarySubmittedText,
          inputScript,
          matchedAlternativeWord: null,
          isCustomWordAccepted: false,
          isSemanticallyPlausible: ms.isValid,
          semanticVerdict: ms.isValid ? "plausible" : "grammar_error",
          semanticReasonVi: ms.diagnosticVi,
          translationEstimateVi: grammar.meaningVi,
        },
      };
    }
  }

  // Check if learner used ANOTHER valid vocabulary word from alternateVocabularyPool (Kanji OR Hiragana!)
  let activeVocab = vocabulary;
  let activeRule = rule;
  let matchedAltWord: UserInputAnalysis["matchedAlternativeWord"] = null;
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
    rule.requiredConjugation,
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
    primaryComp.acceptedEquivalentKana,
  );

  const checkMatchesList = (
    inputStr: string,
    kanjiList: string[],
    kanaList: string[],
  ): boolean => {
    const nIn = normalizeJapaneseInput(katakanaToHiragana(inputStr)).replace(
      /[、,。.\s]/g,
      "",
    );
    if (!nIn) return false;
    for (const c of [...kanjiList, ...kanaList]) {
      const nC = normalizeJapaneseInput(katakanaToHiragana(c)).replace(
        /[、,。.\s]/g,
        "",
      );
      if (nIn === nC || (rawSentenceInput && nIn.includes(nC))) return true;
    }
    return false;
  };

  const matchedSelectedDirect =
    checkMatchesList(
      rawPhraseInput,
      primaryExpanded.kanji,
      primaryExpanded.kana,
    ) ||
    (rawSentenceInput.length > 0 &&
      checkMatchesList(
        rawSentenceInput,
        primaryExpanded.kanji,
        primaryExpanded.kana,
      ));

  // If user matched via an equivalent variant (e.g. typed "行くのです" when default suffix is "んです",
  // or "元気ではありません" when default suffix is "じゃありません"), sync activeRule.suffixJa/suffixKana
  // so the explanation, expected phrase, and example sentence reflect EXACTLY what the user typed!
  if (matchedSelectedDirect && rawPhraseInput.length > 0 && !rule.prefixJa) {
    const nIn = normalizeJapaneseInput(
      katakanaToHiragana(rawPhraseInput),
    ).replace(/[、,。.\s]/g, "");
    const nBaseK = normalizeJapaneseInput(
      katakanaToHiragana(primaryConj.conjugatedKanji),
    );
    const nBaseH = normalizeJapaneseInput(
      katakanaToHiragana(primaryConj.conjugatedKana),
    );
    let typedSuffix = "";
    if (nBaseK && nIn.startsWith(nBaseK))
      typedSuffix = nIn.slice(nBaseK.length);
    else if (nBaseH && nIn.startsWith(nBaseH))
      typedSuffix = nIn.slice(nBaseH.length);
    const nDefSuffix = normalizeJapaneseInput(
      katakanaToHiragana(rule.suffixJa || ""),
    );
    if (typedSuffix && typedSuffix !== nDefSuffix) {
      activeRule = {
        ...rule,
        suffixJa: typedSuffix,
        suffixKana: typedSuffix,
      };
    }
  }

  // Check ALL other compatible rules in grammar.compatibilityRules for the SAME vocabulary
  // (e.g. multi-branch grammars like "Aい・Aな + です / くないです" or "～ます / ～ません")
  let matchedOtherRuleForSameVocab = false;
  if (!matchedSelectedDirect && grammar.compatibilityRules.length > 1) {
    for (const otherRule of grammar.compatibilityRules) {
      if (otherRule.id === rule.id) continue;
      if (!isVocabCompatibleWithRule(vocabulary, otherRule)) continue;
      try {
        const otherConj = conjugateWord(
          {
            id: vocabulary.id,
            kanji: vocabulary.kanji,
            hiragana: vocabulary.hiragana,
            wordTypeCode: vocabulary.wordTypeCode,
            verbGroupCode: vocabulary.verbGroupCode,
            transitivity: vocabulary.transitivity,
          },
          otherRule.requiredConjugation,
        );
        const otherComp = resolveGrammarComposition({
          grammar,
          rule: otherRule,
          vocabulary,
          conjugation: otherConj,
        });
        const otherExpanded = expandNaturalPoliteEquivalents(
          vocabulary,
          otherRule,
          otherComp.acceptedEquivalentKanji,
          otherComp.acceptedEquivalentKana,
        );
        if (
          checkMatchesList(
            rawPhraseInput,
            otherExpanded.kanji,
            otherExpanded.kana,
          ) ||
          (rawSentenceInput.length > 0 &&
            checkMatchesList(
              rawSentenceInput,
              otherExpanded.kanji,
              otherExpanded.kana,
            ))
        ) {
          activeRule = otherRule;
          matchedOtherRuleForSameVocab = true;
          break;
        }
      } catch {
        // ignore incompatible branch
      }
    }
  }

  // Slash-branch, POS-scoped variant, and structural parsing is delegated to grammarCompositionParser.ts
  // (Single Source of Truth). Here we only keep the adj_i/adj_na dual-form conjugation switch
  // (e.g. dictionary "大きいです" vs nai "大きくないです") when requiredConjugation changes.
  if (
    !matchedSelectedDirect &&
    !matchedOtherRuleForSameVocab &&
    /[\/／]/.test(grammar.titleJa)
  ) {
    const title = grammar.titleJa;
    const baseKanji = vocabulary.kanji || vocabulary.hiragana;
    const baseKana = vocabulary.hiragana;
    const branchCandidates: Array<{
      suffixJa: string;
      suffixKana: string;
      form: GrammarCompatibilityRule["requiredConjugation"];
    }> = [];

    if (vocabulary.wordTypeCode === "adj_na") {
      const stemK = baseKanji.endsWith("な")
        ? baseKanji.slice(0, -1)
        : baseKanji;
      const stemH = baseKana.endsWith("な") ? baseKana.slice(0, -1) : baseKana;
      if (title.includes("です")) {
        branchCandidates.push({
          suffixJa: "です",
          suffixKana: "です",
          form: "dictionary",
        });
      }
      if (
        title.includes("くない") ||
        title.includes("じゃありません") ||
        title.includes("ではありません")
      ) {
        branchCandidates.push({
          suffixJa: "じゃありません",
          suffixKana: "じゃありません",
          form: "dictionary",
        });
        branchCandidates.push({
          suffixJa: "ではありません",
          suffixKana: "ではありません",
          form: "dictionary",
        });
        branchCandidates.push({
          suffixJa: "じゃないです",
          suffixKana: "じゃないです",
          form: "dictionary",
        });
      }
      const extraK = branchCandidates.map((b) => `${stemK}${b.suffixJa}`);
      const extraH = branchCandidates.map((b) => `${stemH}${b.suffixKana}`);
      if (
        checkMatchesList(rawPhraseInput || rawSentenceInput, extraK, extraH)
      ) {
        const matchedBranch = branchCandidates.find((b) =>
          checkMatchesList(
            rawPhraseInput || rawSentenceInput,
            [`${stemK}${b.suffixJa}`],
            [`${stemH}${b.suffixKana}`],
          ),
        );
        if (matchedBranch) {
          activeRule = {
            ...rule,
            requiredConjugation: matchedBranch.form,
            suffixJa: matchedBranch.suffixJa,
            suffixKana: matchedBranch.suffixKana,
          };
          matchedOtherRuleForSameVocab = true;
        }
      }
    } else if (vocabulary.wordTypeCode === "adj_i") {
      if (title.includes("です") && !title.includes("くない")) {
        branchCandidates.push({
          suffixJa: "です",
          suffixKana: "です",
          form: "dictionary",
        });
      }
      if (title.includes("です") && title.includes("くない")) {
        branchCandidates.push({
          suffixJa: "です",
          suffixKana: "です",
          form: "dictionary",
        });
        branchCandidates.push({
          suffixJa: "です",
          suffixKana: "です",
          form: "nai",
        });
      }
      for (const b of branchCandidates) {
        try {
          const c = conjugateWord(
            {
              id: vocabulary.id,
              kanji: vocabulary.kanji,
              hiragana: vocabulary.hiragana,
              wordTypeCode: vocabulary.wordTypeCode,
              verbGroupCode: vocabulary.verbGroupCode,
              transitivity: vocabulary.transitivity,
            },
            b.form,
          );
          if (
            checkMatchesList(
              rawPhraseInput || rawSentenceInput,
              [`${c.conjugatedKanji}${b.suffixJa}`],
              [`${c.conjugatedKana}${b.suffixKana}`],
            )
          ) {
            activeRule = {
              ...rule,
              requiredConjugation: b.form,
              suffixJa: b.suffixJa,
              suffixKana: b.suffixKana,
            };
            matchedOtherRuleForSameVocab = true;
            break;
          }
        } catch {
          // ignore
        }
      }
    }
  }

  // Structured Vocabulary + Particle + Grammar Core + Variant Parser (JLPT N5–N1)
  const parsedStruct =
    rawPhraseInput || rawSentenceInput
      ? parseAndEvaluateComposition({
          grammar,
          rule,
          vocabulary,
          userInput: rawPhraseInput || rawSentenceInput,
        })
      : null;

  if (!matchedSelectedDirect && !matchedOtherRuleForSameVocab && parsedStruct) {
    if (parsedStruct.status === "CORRECT" && parsedStruct.matchedVariant) {
      activeRule = {
        ...rule,
        suffixJa: parsedStruct.matchedVariant.fullSuffixJa,
        suffixKana: parsedStruct.matchedVariant.fullSuffixKana,
      };
      matchedOtherRuleForSameVocab = true;
    }
  }

  if (
    !matchedSelectedDirect &&
    !matchedOtherRuleForSameVocab &&
    alternateVocabularyPool.length > 0
  ) {
    const candidateRules =
      grammar.compatibilityRules.length > 0
        ? grammar.compatibilityRules
        : [rule];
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
            altR.requiredConjugation,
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
            altComp.acceptedEquivalentKana,
          );
          if (
            checkMatchesList(
              rawPhraseInput || rawSentenceInput,
              altExpanded.kanji,
              altExpanded.kana,
            )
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
    activeVocab.id === vocabulary.id && activeRule === rule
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
          activeRule.requiredConjugation,
        );

  const composition =
    activeVocab.id === vocabulary.id && activeRule === rule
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
    composition.acceptedEquivalentKana,
  );

  const prefixJa = composition.leadingJa;
  const prefixKana = composition.leadingKana;
  const suffixJa = composition.trailingJa;
  const suffixKana = composition.trailingKana;

  const expectedSegmentKanji = composition.expectedSegmentKanji;
  const expectedSegmentKana = composition.expectedSegmentKana;

  const normSegKanji = normalizeJapaneseInput(
    katakanaToHiragana(expectedSegmentKanji),
  );
  const normSegKana = normalizeJapaneseInput(
    katakanaToHiragana(expectedSegmentKana),
  );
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
  const prefixBareNorm = prefixJaNorm.replace(/[、,。.\s]+$/g, "");
  const prefixBareKanaNorm = prefixKanaNorm.replace(/[、,。.\s]+$/g, "");
  const suffixJaNorm = normalizeJapaneseInput(katakanaToHiragana(suffixJa));
  const suffixKanaNorm = normalizeJapaneseInput(katakanaToHiragana(suffixKana));

  // If learner left Field #1 empty and only typed Field #2 (full sentence),
  // extract the matching segment from the full sentence if present so they are still graded fairly!
  let effectivePhraseInput = rawPhraseInput;
  if (!effectivePhraseInput && rawSentenceInput) {
    const normSent = normalizeJapaneseInput(
      katakanaToHiragana(rawSentenceInput),
    );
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

  const normUser = normalizeJapaneseInput(
    katakanaToHiragana(effectivePhraseInput),
  );
  const normUserNoComma = normUser.replace(/[、,。.\s]/g, "");
  const normRomajiUser = normalizeRomajiInput(effectivePhraseInput);

  const matchedFullSegment =
    acceptedNormSet.has(normUser) ||
    Array.from(acceptedNormSet).some(
      (acc) => acc.replace(/[、,。.\s]/g, "") === normUserNoComma,
    ) ||
    (normRomajiUser.length > 0 && acceptedRomajiSet.has(normRomajiUser));

  // Detect WORD-ORDER REVERSAL (e.g. typing 飲むこれ instead of これを飲む, or 勉強するそして instead of そして、勉強する, or たいです食べ instead of 食べたいです)
  const normConjKanji = normalizeJapaneseInput(
    katakanaToHiragana(conj.conjugatedKanji),
  );
  const normConjKana = normalizeJapaneseInput(
    katakanaToHiragana(conj.conjugatedKana),
  );
  const prefixTokenNoParticle =
    composition.particleJa && prefixBareNorm.endsWith(composition.particleJa)
      ? prefixBareNorm.slice(0, -composition.particleJa.length)
      : prefixBareNorm;
  const prefixTokenKanaNoParticle =
    composition.particleKana &&
    prefixBareKanaNorm.endsWith(composition.particleKana)
      ? prefixBareKanaNorm.slice(0, -composition.particleKana.length)
      : prefixBareKanaNorm;

  // Collect all valid leading/trailing variant tokens from accepted equivalents so reversed-order & missing-particle
  // checks work across ALL variants (e.g. これ/それ/あれ/どれ, この/その/あの/どの, ここ/そこ/あそこ/どこ)!
  const variantLeadingTokens = new Set<string>(
    [
      prefixBareNorm,
      prefixBareKanaNorm,
      prefixTokenNoParticle,
      prefixTokenKanaNoParticle,
    ].filter(Boolean),
  );
  const variantTrailingTokens = new Set<string>(
    [suffixJaNorm, suffixKanaNorm].filter(Boolean),
  );
  for (const eq of [
    ...composition.acceptedEquivalentKanji,
    ...composition.acceptedEquivalentKana,
  ]) {
    const nEq = normalizeJapaneseInput(katakanaToHiragana(eq)).replace(
      /[、,。.\s]/g,
      "",
    );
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
        ((normUserNoComma.startsWith(normConjKanji) &&
          normUserNoComma.endsWith(leadTok)) ||
          (normUserNoComma.startsWith(normConjKana) &&
            normUserNoComma.endsWith(leadTok)))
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
          ((normUserNoComma.startsWith(trailTok) &&
            normUserNoComma.endsWith(normConjKanji)) ||
            (normUserNoComma.startsWith(trailTok) &&
              normUserNoComma.endsWith(normConjKana)))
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
    for (const eq of [
      ...composition.acceptedEquivalentKanji,
      ...composition.acceptedEquivalentKana,
    ]) {
      const nEq = normalizeJapaneseInput(katakanaToHiragana(eq)).replace(
        /[、,。.\s]/g,
        "",
      );
      const kIdx = nEq.indexOf(normConjKanji);
      const hIdx = kIdx === -1 ? nEq.indexOf(normConjKana) : -1;
      const wIdx = kIdx !== -1 ? kIdx : hIdx;
      const wLen = kIdx !== -1 ? normConjKanji.length : normConjKana.length;
      if (wIdx === -1) continue;
      const lead = nEq.slice(0, wIdx);
      const word = nEq.slice(wIdx, wIdx + wLen);
      const trail = nEq.slice(wIdx + wLen);
      const leadNoPt = lead.endsWith(composition.particleJa)
        ? lead.slice(0, -composition.particleJa.length)
        : lead;
      const trailNoPt = trail.startsWith(composition.particleJa)
        ? trail.slice(composition.particleJa.length)
        : trail;
      if (
        normUserNoComma === `${leadNoPt}${word}${trailNoPt}` &&
        normUserNoComma !== nEq
      ) {
        missingParticleHintVi = `Bạn đã đúng thứ tự từ nhưng thiếu trợ từ 「${composition.particleJa}」! Hãy thêm 「${composition.particleJa}」 để thành 「${eq}」.`;
        break;
      }
    }
  }

  const hasPrefix =
    !prefixBareNorm ||
    normUserNoComma.startsWith(prefixBareNorm) ||
    (prefixBareKanaNorm.length > 0 &&
      normUserNoComma.startsWith(prefixBareKanaNorm)) ||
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
    if (normUserNoComma.startsWith(normConjKanji))
      strippedUserForConj = normConjKanji;
    else if (normUserNoComma.startsWith(normConjKana))
      strippedUserForConj = normConjKana;
    else if (normUserNoComma.endsWith(normConjKanji))
      strippedUserForConj = normConjKanji;
    else if (normUserNoComma.endsWith(normConjKana))
      strippedUserForConj = normConjKana;
  } else {
    // Strip leading grammar (with or without particle)
    if (
      prefixBareNorm &&
      strippedUserForConj.startsWith(prefixBareNorm) &&
      strippedUserForConj.length > prefixBareNorm.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(prefixBareNorm.length);
    } else if (
      prefixBareKanaNorm &&
      strippedUserForConj.startsWith(prefixBareKanaNorm) &&
      strippedUserForConj.length > prefixBareKanaNorm.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(
        prefixBareKanaNorm.length,
      );
    } else if (
      prefixTokenNoParticle &&
      strippedUserForConj.startsWith(prefixTokenNoParticle) &&
      strippedUserForConj.length > prefixTokenNoParticle.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(
        prefixTokenNoParticle.length,
      );
    } else if (
      prefixTokenKanaNoParticle &&
      strippedUserForConj.startsWith(prefixTokenKanaNoParticle) &&
      strippedUserForConj.length > prefixTokenKanaNoParticle.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(
        prefixTokenKanaNoParticle.length,
      );
    }
    // Strip trailing grammar (with or without leading particle)
    const suffixWithoutParticle =
      composition.particleJa && suffixJaNorm.startsWith(composition.particleJa)
        ? suffixJaNorm.slice(composition.particleJa.length)
        : "";
    if (
      suffixJaNorm &&
      strippedUserForConj.endsWith(suffixJaNorm) &&
      strippedUserForConj.length > suffixJaNorm.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(
        0,
        strippedUserForConj.length - suffixJaNorm.length,
      );
    } else if (
      suffixKanaNorm &&
      strippedUserForConj.endsWith(suffixKanaNorm) &&
      strippedUserForConj.length > suffixKanaNorm.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(
        0,
        strippedUserForConj.length - suffixKanaNorm.length,
      );
    } else if (
      suffixWithoutParticle &&
      strippedUserForConj.endsWith(suffixWithoutParticle) &&
      strippedUserForConj.length > suffixWithoutParticle.length
    ) {
      strippedUserForConj = strippedUserForConj.slice(
        0,
        strippedUserForConj.length - suffixWithoutParticle.length,
      );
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
    strippedUserForConj || effectivePhraseInput,
  );

  const isGrammarCorrect = requireFullGrammarSegment
    ? conjugationCheck.isCorrect && matchedFullSegment
    : conjugationCheck.isCorrect &&
      (matchedFullSegment ||
        normUser === normalizeJapaneseInput(conj.conjugatedKanji) ||
        normUser === normalizeJapaneseInput(conj.conjugatedKana) ||
        conjugationCheck.matchedBy === "romaji");

  const suggestedFullSentenceJa = composition.suggestedFullSentenceJa;
  const suggestedFullSentenceKana = composition.suggestedFullSentenceKana;
  const suggestedFullSentenceVi = composition.suggestedFullSentenceVi;

  // Build phrase-level feedback (ALWAYS echoing what the learner actually typed!)
  let isSentenceNatural = semanticCheck.isPlausible;
  const feedbackVi: string[] = [];
  const displayedUserInput = rawPhraseInput || rawSentenceInput;
  const scriptBadgeVi =
    inputScript === "hiragana"
      ? "Hiragana"
      : inputScript === "kanji_mixed"
        ? "Kanji/Hiragana"
        : inputScript === "katakana"
          ? "Katakana"
          : inputScript === "romaji"
            ? "Romaji"
            : "Văn bản";

  if (!semanticCheck.isPlausible) {
    feedbackVi.push(
      `📝 Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」.`,
    );
    feedbackVi.push(`❌ ${semanticCheck.reasonVi}`);
  } else if (conjugationCheck.isCorrect && isGrammarCorrect) {
    if (isCustomWordAccepted && matchedAltWord) {
      feedbackVi.push(
        `✅ Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」 — sử dụng từ khác 「${matchedAltWord.kanji || matchedAltWord.hiragana} (${matchedAltWord.hiragana}: ${matchedAltWord.meaningVi})」 với mẫu 「${grammar.titleJa}」 hoàn toàn đúng ngữ pháp và hợp nghĩa thực tế!`,
      );
    } else {
      feedbackVi.push(
        `✅ Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」 — chia thể & ghép đúng vị trí (${composition.positionLabelVi})!`,
      );
    }
    feedbackVi.push(
      `✅ Dạng chia chuẩn: ${conj.conjugatedKanji} (${conj.conjugatedKana}) · Trọn cụm: ${expectedSegmentKanji} (${expectedSegmentKana}).`,
    );
  } else if (wordOrderError) {
    feedbackVi.push(
      `📝 Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」.`,
    );
    feedbackVi.push(
      `❌ Sai trật tự từ tiếng Nhật! Bạn đang đặt ngược vị trí giữa từ vựng và mẫu ngữ pháp.`,
    );
    feedbackVi.push(
      `👉 Quy tắc vị trí (${composition.positionLabelVi}): ${composition.analysisStepsVi[0] ?? ""} Cụm đúng phải là 「${expectedSegmentKanji}」 (${expectedSegmentKana}).`,
    );
  } else if (missingParticleHintVi) {
    feedbackVi.push(
      `📝 Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」.`,
    );
    feedbackVi.push(`⚠️ ${missingParticleHintVi}`);
  } else if (conjugationCheck.isCorrect && !isGrammarCorrect) {
    feedbackVi.push(
      `📝 Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」.`,
    );
    feedbackVi.push(
      `✅ Bạn đã chia đúng dạng từ gốc: ${conj.conjugatedKanji} (${conj.conjugatedKana}).`,
    );
    if (!hasPrefix && prefixJa) {
      feedbackVi.push(
        `⚠️ Bạn chưa đặt thành phần đứng trước "${prefixJa}"! Hãy gõ trọn cụm "${expectedSegmentKanji}" (${expectedSegmentKana}).`,
      );
    }
    if (!hasSuffix && suffixJa) {
      feedbackVi.push(
        `⚠️ Bạn chưa nhập kèm đầy đủ mẫu ngữ pháp "${suffixJa}" ở sau! Hãy gõ trọn cụm "${expectedSegmentKanji}" (${expectedSegmentKana}).`,
      );
    }
    if (hasPrefix && hasSuffix) {
      feedbackVi.push(
        `👉 Cụm ngữ pháp đúng đầy đủ: ${expectedSegmentKanji} (${expectedSegmentKana}).`,
      );
    }
  } else {
    feedbackVi.push(
      `📝 Bạn đã nhập (${scriptBadgeVi}): 「${displayedUserInput}」.`,
    );
    feedbackVi.push(`❌ ${conjugationCheck.explanationVi}`);
    if (!hasPrefix && prefixJa) {
      feedbackVi.push(`⚠️ Nhớ đặt "${prefixJa}" đứng TRƯỚC từ đã chia.`);
    }
    if (!hasSuffix && suffixJa) {
      feedbackVi.push(
        `⚠️ Đồng thời nhớ ghép mẫu ngữ pháp "${suffixJa}" vào sau → trọn cụm đúng là: ${expectedSegmentKanji} (${expectedSegmentKana}).`,
      );
    } else {
      feedbackVi.push(
        `👉 Cụm ngữ pháp đúng đầy đủ: ${expectedSegmentKanji} (${expectedSegmentKana}).`,
      );
    }
  }

  if (composition.needsVerification && composition.verificationReasonVi) {
    feedbackVi.push(
      `🔎 Lưu ý kiểm chứng ngữ cảnh: ${composition.verificationReasonVi}`,
    );
  }

  // Detailed Full-Sentence Evaluation (Field #2)
  let sentenceEvaluation: SentenceEvaluationResult | null = null;
  if (rawSentenceInput.length > 0) {
    const normSentence = normalizeJapaneseInput(
      katakanaToHiragana(rawSentenceInput),
    );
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
      sentFeedback.push(
        `✅ Câu có chứa đúng cụm ngữ pháp mục tiêu 「${matchedSegment}」.`,
      );
    } else {
      if (
        normSentence.includes(normConjKanji) ||
        normSentence.includes(normConjKana)
      ) {
        sentFeedback.push(
          `⚠️ Câu đã có dạng chia "${conj.conjugatedKanji}" nhưng thiếu đầy đủ khung mẫu "${expectedSegmentKanji}".`,
        );
        if (
          prefixJa &&
          !normSentence.includes(prefixBareNorm) &&
          !normSentence.includes(prefixBareKanaNorm)
        ) {
          sentSuggestions.push(
            `Thêm 「${prefixJa}」 vào trước "${conj.conjugatedKanji}".`,
          );
        }
        if (
          suffixJa &&
          !normSentence.includes(suffixJaNorm) &&
          !normSentence.includes(suffixKanaNorm)
        ) {
          sentSuggestions.push(
            `Ghép thêm 「${suffixJa}」 vào sau "${conj.conjugatedKanji}".`,
          );
        }
      } else {
        sentFeedback.push(
          `❌ Câu hoàn chỉnh chưa chứa cụm ngữ pháp chuẩn "${expectedSegmentKanji}" (${expectedSegmentKana}).`,
        );
        sentSuggestions.push(
          `Hãy đưa cụm "${expectedSegmentKanji}" vào đúng vị trí trong câu.`,
        );
      }
      isSentenceNatural = false;
    }

    const beforeText = hasTargetSegment
      ? normSentence.slice(0, segIdx).replace(/[、。！？,.!?\s]/g, "")
      : "";
    const afterText = hasTargetSegment
      ? normSentence.slice(segIdx + segLen).replace(/[、。！？,.!?\s]/g, "")
      : "";

    const hasContextBefore = beforeText.length >= 2;
    const segmentCanEndSentence =
      composition.position === "sentence_initial" ||
      composition.position === "pre_word_argument" ||
      rule.followingClauseType === "sentence_end" ||
      (/(です|ます|ません|ました|でした|ない|たい|ください|ましょう|だ|た|か|ね|よ|る|う|く|ぐ|す|つ|ぬ|ぶ|む)$/.test(
        expectedSegmentKanji,
      ) &&
        composition.position !== "mid_clause_connector");
    const needsFollowingClause = !segmentCanEndSentence;
    const hasFollowingClause = needsFollowingClause
      ? afterText.length >= 2
      : true;

    if (hasTargetSegment) {
      if (hasContextBefore) {
        score += 20;
        sentFeedback.push(
          "✅ Đã bổ sung ngữ cảnh/chủ ngữ/tân ngữ phía trước tự nhiên.",
        );
      } else if (!needsFollowingClause) {
        sentFeedback.push(
          "⚠️ Câu mới chỉ lặp lại cụm ngữ pháp — nên thêm chủ ngữ, thời gian hoặc ngữ cảnh để thành câu hoàn chỉnh.",
        );
        sentSuggestions.push(`Ví dụ mẫu: ${suggestedFullSentenceJa}`);
      } else {
        score += 10;
      }

      if (needsFollowingClause) {
        if (hasFollowingClause) {
          score += 20;
          sentFeedback.push(
            "✅ Đã có vế sau hoàn chỉnh phù hợp với cấu trúc mẫu ngữ pháp!",
          );
        } else {
          isSentenceNatural = false;
          sentFeedback.push(
            `⚠️ Mẫu "${grammar.titleJa}" cần có vế sau hoàn chỉnh. Gợi ý: ${rule.followingClauseHintVi}`,
          );
          sentSuggestions.push(
            `Thêm vế kết quả/hành động phía sau "${matchedSegment}", ví dụ: ${suggestedFullSentenceJa}`,
          );
        }
      } else {
        score += 20;
      }
    }

    const hasProperEnding =
      /[。！？!?]$/.test(rawSentenceInput) ||
      /(ます|ません|ました|でした|です|ない|ないよ|ないね|た|だ|よ|ね|か|ください|ましょう|たい|思う|思います|る|う|く|ぐ|す|つ|ぬ|ぶ|む)$/.test(
        rawSentenceInput.replace(/[。！？!?\s]+$/, ""),
      );

    if (hasTargetSegment && hasProperEnding) {
      score += 10;
    } else if (hasTargetSegment && !hasProperEnding) {
      sentSuggestions.push(
        "Nên kết thúc câu bằng dấu chấm 「。」 hoặc đuôi vị ngữ hoàn chỉnh (ます/です/た/ない...).",
      );
    }

    if (hasTargetSegment && !hasContextBefore && afterText.length === 0) {
      score = Math.min(score, 65);
    }

    if (!semanticCheck.isPlausible) {
      score = Math.min(score, 35);
      isSentenceNatural = false;
      sentFeedback.push(
        `❌ Kiểm tra ngữ nghĩa thực tế: ${semanticCheck.reasonVi}`,
      );
      sentSuggestions.push(
        `Thay đổi từ vựng hoặc trợ từ để câu mang ý nghĩa hợp lý ngoài thực tế (VD: ${suggestedFullSentenceJa}).`,
      );
    }

    const status: SentenceEvaluationResult["status"] =
      !semanticCheck.isPlausible
        ? "needs_improvement"
        : score >= 85
          ? "excellent"
          : score >= 65
            ? "good"
            : "needs_improvement";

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
        `⚠️ Câu tự đặt chưa chứa cụm ngữ pháp đúng "${expectedSegmentKanji}" (${expectedSegmentKana}).`,
      );
    } else if (!hasFollowingClause) {
      feedbackVi.push(
        `⚠️ Mẫu "${grammar.titleJa}" cần có vế sau hoàn chỉnh. Gợi ý: ${rule.followingClauseHintVi}`,
      );
    } else if (status === "excellent") {
      feedbackVi.push(
        `🌟 Câu hoàn chỉnh bạn tự đặt rất tự nhiên (${score}/100 điểm)!`,
      );
    } else {
      feedbackVi.push(
        `👍 Câu hoàn chỉnh đạt ${score}/100 điểm — xem gợi ý nâng cấp bên dưới.`,
      );
    }
  }

  const formMeta = getFormMetadata(activeRule.requiredConjugation);
  const breakdownVi: Array<{ segment: string; roleVi: string }> = [];
  if (prefixJa) {
    breakdownVi.push({
      segment:
        prefixJa !== prefixKana ? `${prefixJa} (${prefixKana})` : prefixJa,
      roleVi: `${composition.positionLabelVi} — đứng trước từ cho mẫu "${grammar.titleJa}" (${grammar.meaningVi})`,
    });
  }
  breakdownVi.push(
    {
      segment: activeVocab.kanji
        ? `${activeVocab.kanji} (${activeVocab.hiragana})`
        : activeVocab.hiragana,
      roleVi: `${activeVocab.wordTypeNameVi} — nghĩa: "${activeVocab.primaryMeaningVi}"`,
    },
    {
      segment: `${conj.conjugatedKanji} (${conj.conjugatedKana})`,
      roleVi: `${formMeta.nameVi} (${formMeta.nameJa}) — ${conj.ruleExplanationVi}`,
    },
  );
  if (suffixJa) {
    breakdownVi.push({
      segment:
        suffixJa !== suffixKana ? `${suffixJa} (${suffixKana})` : suffixJa,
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

  // STRICT STRUCTURAL GATE: If the Structural Parser detected a missing or wrong required particle,
  // NEVER mark overallPassed = true (and never award completion XP).
  const structuralParticleFailed =
    !isCustomWordAccepted &&
    parsedStruct !== null &&
    !parsedStruct.particleValidation.passed;

  const finalGrammarCorrect = structuralParticleFailed
    ? false
    : isGrammarCorrect;
  if (structuralParticleFailed && parsedStruct) {
    feedbackVi.unshift(`❌ ${parsedStruct.diagnosticVi}`);
  }

  return {
    isConjugationCorrect: conjugationCheck.isCorrect,
    isGrammarCorrect: finalGrammarCorrect,
    isSentenceNatural,
    overallPassed:
      !structuralParticleFailed &&
      conjugationCheck.isCorrect &&
      finalGrammarCorrect &&
      isSentenceNatural &&
      semanticCheck.isPlausible,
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
  expectedTokens: string[],
): SentenceOrderCheckResult {
  const assembledJa = selectedTokens.join("");
  const expectedJa = expectedTokens.join("");
  const isCorrect =
    normalizeJapaneseInput(assembledJa) === normalizeJapaneseInput(expectedJa);

  if (isCorrect) {
    return {
      isCorrect: true,
      assembledJa,
      expectedJa,
      explanationVi:
        "Chính xác! Trật tự từ và trợ từ hoàn toàn tự nhiên theo ngữ pháp tiếng Nhật.",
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
    explanationVi: `Chưa đúng ở vị trí số ${firstMismatch + 1}: cần đặt "${expectedTokens[firstMismatch] ?? ""}" trước. Câu chuẩn: ${expectedJa}`,
  };
}

