import type {
  ConjugationFormCode,
  GrammarCompatibilityRule,
  GrammarItem,
  VocabularyItem,
} from "../../types/index.js";
import { conjugateWord } from "../conjugation.js";
import {
  type CanonicalPos,
  LEADING_PARTICLE_RE,
  REPEATING_CONNECTORS,
  toCanonicalPos,
  toCommonKana,
} from "./core.js";

export interface GrammarVariantSpec {
  id: string;
  particleJa: string;
  coreJa: string;
  coreKana: string;
  endingJa: string;
  fullSuffixJa: string;
  fullSuffixKana: string;
  polarity: "affirmative" | "negative" | "past" | "negative_past";
  politeness: "polite" | "plain";
}

export interface StructuredGrammarSpec {
  grammarId: number;
  titleJa: string;
  vocabulary_slot: {
    wordTypeCode: string;
    requiredConjugation: ConjugationFormCode;
  };
  particle_slot: string | null;
  grammar_core: string;
  grammar_variants: GrammarVariantSpec[];
  conjugation_rules: {
    requiredConjugation: ConjugationFormCode;
    prefixJa: string;
  };
  sentence_extension: {
    allowContextPrefix: boolean;
    allowDegreeModifier: boolean;
    allowContextSuffix: boolean;
  };
  semantic_constraints: {
    requiredTag: string | null;
    excludedTag: string | null;
  };
  validation_rules: {
    allowPlainForm: boolean;
    allowNegativeVariants: boolean;
  };
}

export interface GrammarSlotSpec {
  label: string;
  pos: CanonicalPos | "ANY";
  required: boolean;
  connectorAfter?: string;
}

export interface MultiSlotTemplate {
  patternJa: string;
  slots: GrammarSlotSpec[];
  connector: string;
  connectors: string[];
  ending: string;
  endingOptional: boolean;
  optionalEnding: boolean;
  allowRepeatingConnector: boolean;
}

export function splitCoreAndEnding(branchNoParticle: string): {
  core: string;
  ending: string;
} {
  const endings = [
    "ではありませんでした",
    "じゃありませんでした",
    "ではありません",
    "じゃありません",
    "じゃなかったです",
    "ではなかったです",
    "くありませんでした",
    "くありません",
    "くなかったです",
    "くないです",
    "ませんでした",
    "じゃなかった",
    "ではなかった",
    "じゃないです",
    "ではないです",
    "くなかった",
    "じゃない",
    "ではない",
    "くない",
    "ました",
    "ません",
    "でした",
    "でしょう",
    "ます",
    "です",
    "だった",
    "だ",
  ];
  for (const end of endings) {
    if (
      branchNoParticle.endsWith(end) &&
      branchNoParticle.length > end.length
    ) {
      return {
        core: branchNoParticle.slice(0, -end.length),
        ending: end,
      };
    }
  }
  return { core: branchNoParticle, ending: "" };
}

export function buildVariantsForBranch(
  branchIdx: number,
  particleJa: string,
  branchNoParticle: string,
): GrammarVariantSpec[] {
  const { core, ending } = splitCoreAndEnding(branchNoParticle);
  const coreKana = toCommonKana(core);
  const variants: GrammarVariantSpec[] = [];
  const seen = new Set<string>();

  const pushVar = (
    end: string,
    polarity: GrammarVariantSpec["polarity"],
    politeness: GrammarVariantSpec["politeness"],
  ) => {
    const fullSuffixJa = `${particleJa}${core}${end}`;
    if (seen.has(fullSuffixJa)) return;
    seen.add(fullSuffixJa);
    variants.push({
      id: `b${branchIdx}_${polarity}_${politeness}_${end || "bare"}`,
      particleJa,
      coreJa: core,
      coreKana,
      endingJa: end,
      fullSuffixJa,
      fullSuffixKana: `${particleJa}${coreKana}${end}`,
      polarity,
      politeness,
    });
  };

  const basePoliteness: GrammarVariantSpec["politeness"] =
    ending.includes("です") ||
    ending.includes("ます") ||
    ending.includes("ません") ||
    ending.includes("でした")
      ? "polite"
      : "plain";
  const basePolarity: GrammarVariantSpec["polarity"] =
    ending.includes("じゃなかった") ||
    ending.includes("ではなかった") ||
    ending.includes("くなかった") ||
    ending.includes("ませんでした")
      ? "negative_past"
      : ending.includes("じゃない") ||
          ending.includes("ではない") ||
          ending.includes("くない") ||
          ending.includes("ません") ||
          ending.includes("ありません")
        ? "negative"
        : ending.includes("でした") ||
            ending.includes("だった") ||
            ending.includes("ました")
          ? "past"
          : "affirmative";

  pushVar(ending, basePolarity, basePoliteness);

  if (ending === "です" || ending === "だ") {
    pushVar("です", "affirmative", "polite");
    pushVar("だ", "affirmative", "plain");
    pushVar("", "affirmative", "plain");
    pushVar("ではありません", "negative", "polite");
    pushVar("じゃありません", "negative", "polite");
    pushVar("じゃないです", "negative", "polite");
    pushVar("ではないです", "negative", "polite");
    pushVar("じゃない", "negative", "plain");
    pushVar("ではない", "negative", "plain");
    pushVar("でした", "past", "polite");
    pushVar("だった", "past", "plain");
    pushVar("ではありませんでした", "negative_past", "polite");
    pushVar("じゃありませんでした", "negative_past", "polite");
    pushVar("じゃなかった", "negative_past", "plain");
  } else if (ending === "ます") {
    pushVar("ません", "negative", "polite");
    pushVar("ました", "past", "polite");
    pushVar("ませんでした", "negative_past", "polite");
  } else if (ending === "ません") {
    pushVar("ます", "affirmative", "polite");
    pushVar("ませんでした", "negative_past", "polite");
  }

  return variants;
}

export function detectBranchPos(rawBranch: string): CanonicalPos | "ANY" {
  const s = rawBranch.replace(/^[〜～~\s]+/, "").trim();
  if (/^(?:N[12]?|名詞)(?=[^A-Za-z]|$)/.test(s)) return "NOUN";
  if (/^(?:V(?:ます|て|た|ない|る|辞書形|普通形)?|動詞)(?=[^A-Za-z]|$)/.test(s))
    return "VERB";
  if (/^(?:Aい|いA|イA|い形容詞)/.test(s)) return "ADJ_I";
  if (/^(?:Aな|なA|ナA|な形容詞)/.test(s)) return "ADJ_NA";
  return "ANY";
}

/**
 * Dynamically decomposes ANY JLPT N5–N1 grammar pattern + rule into POS-scoped structured slots
 * (`vocabulary_slot`, `particle_slot`, `grammar_core`, `grammar_variants`, etc.).
 */
export function parseGrammarStructure(
  grammar: GrammarItem,
  rule: GrammarCompatibilityRule,
): StructuredGrammarSpec {
  const targetPos = toCanonicalPos(rule.wordTypeCode);
  const cleanRuleSuffix = (rule.suffixJa || "").trim();
  const ruleParticleMatch = cleanRuleSuffix.match(LEADING_PARTICLE_RE);

  const rawBranches = grammar.titleJa
    .split(/[\/／]/)
    .map((raw) => {
      const branchPos = detectBranchPos(raw);
      const cleaned = raw
        .replace(
          /^[〜～~\s]*(?:V(?:ます|て|た|ない|る|辞書形|普通形)?|N[12]?|Aい|Aな|いA|なA|イA|ナA|名詞|動詞|い形容詞|な形容詞)?[\s・＋+]*/i,
          "",
        )
        .replace(/[〜～~\s]+$/g, "")
        .trim();
      return { branchPos, cleaned };
    })
    .filter((b) => {
      if (!b.cleaned) return false;
      if (
        b.branchPos !== "ANY" &&
        targetPos !== "OTHER" &&
        b.branchPos !== targetPos
      ) {
        return false;
      }
      if (
        ruleParticleMatch &&
        !LEADING_PARTICLE_RE.test(b.cleaned) &&
        b.branchPos === "ANY"
      ) {
        return true;
      }
      return true;
    })
    .map((b) => b.cleaned);

  if (cleanRuleSuffix && !rawBranches.includes(cleanRuleSuffix)) {
    rawBranches.unshift(cleanRuleSuffix);
  }

  const firstParticleMatch =
    ruleParticleMatch ||
    (!cleanRuleSuffix ? rawBranches[0]?.match(LEADING_PARTICLE_RE) : null);
  const sharedParticle = firstParticleMatch ? firstParticleMatch[1]! : "";

  const allVariants: GrammarVariantSpec[] = [];
  rawBranches.forEach((br, idx) => {
    const ownMatch = br.match(LEADING_PARTICLE_RE);
    if (
      targetPos === "VERB" &&
      !sharedParticle &&
      ownMatch &&
      ownMatch[1] === "の" &&
      br !== "のです"
    ) {
      return;
    }
    const particle = ownMatch ? ownMatch[1]! : sharedParticle;
    const body = ownMatch ? br.slice(ownMatch[1]!.length) : br;
    if (!body && !particle) return;
    allVariants.push(...buildVariantsForBranch(idx, particle, body));
  });

  allVariants.sort((a, b) => b.fullSuffixJa.length - a.fullSuffixJa.length);

  return {
    grammarId: grammar.id,
    titleJa: grammar.titleJa,
    vocabulary_slot: {
      wordTypeCode: rule.wordTypeCode,
      requiredConjugation: rule.requiredConjugation,
    },
    particle_slot: sharedParticle || null,
    grammar_core: allVariants[0]?.coreJa || cleanRuleSuffix,
    grammar_variants: allVariants,
    conjugation_rules: {
      requiredConjugation: rule.requiredConjugation,
      prefixJa: (rule.prefixJa || "").trim(),
    },
    sentence_extension: {
      allowContextPrefix: true,
      allowDegreeModifier: true,
      allowContextSuffix: true,
    },
    semantic_constraints: {
      requiredTag: rule.requiredTag ?? null,
      excludedTag: rule.excludedTag ?? null,
    },
    validation_rules: {
      allowPlainForm: true,
      allowNegativeVariants: true,
    },
  };
}

/**
 * Automatically detects multi-slot grammar patterns from `grammar.titleJa`:
 * - Explicit slots: `N1やN2など`, `N1もN2も`, `N1からN2まで`, `N1だけでなくN2も`, `N1かN2`, `N1とN2`
 * - Paired wave-dash templates: `～やら～やら`, `～たり～たりする`, `～し～し`, `～ば～ほど`, `～なら～ほど`
 */
export function detectMultiSlotTemplate(
  titleJa: string,
): MultiSlotTemplate | null {
  const primary = titleJa.split(/[\/／]/)[0]?.trim() ?? "";

  const mExplicit = primary.match(
    /^(N1|V1|A1|S1|X|A)([^\sNVA12XY]+)[\s]*(N2|V2|A2|S2|Y|B)([^\s]*)$/,
  );
  if (mExplicit) {
    const [, slot1Label, connector, slot2Label, rawEnding] = mExplicit;
    if (connector && connector.length <= 10) {
      const pos: CanonicalPos | "ANY" = slot1Label!.startsWith("N")
        ? "NOUN"
        : slot1Label!.startsWith("V")
          ? "VERB"
          : "ANY";
      const ending = (rawEnding || "").replace(/[（(][^）)]*[）)]/g, "").trim();
      const optionalEnding =
        ending === "など" || ending === "とか" || ending === "";
      return {
        patternJa: primary,
        slots: [
          {
            label: slot1Label!,
            pos,
            required: true,
            connectorAfter: connector,
          },
          { label: slot2Label!, pos, required: true },
        ],
        connector,
        connectors: [connector],
        ending,
        endingOptional: optionalEnding,
        optionalEnding,
        allowRepeatingConnector: REPEATING_CONNECTORS.has(connector),
      };
    }
  }

  const mWave = primary.match(
    /^[~～〜]+([^~～〜\s]{1,10})[~～〜]+([^~～〜\s]{1,12})$/,
  );
  if (mWave) {
    const [, connector, rawEnding] = mWave;
    if (connector && rawEnding) {
      const ending = rawEnding.replace(/[（(][^）)]*[）)]/g, "").trim();
      const isDoubleParticle =
        REPEATING_CONNECTORS.has(connector) && ending === connector;
      const optEnd = isDoubleParticle ? false : ending === "";
      return {
        patternJa: primary,
        slots: [
          {
            label: "X1",
            pos: "ANY",
            required: true,
            connectorAfter: connector,
          },
          { label: "X2", pos: "ANY", required: true },
        ],
        connector,
        connectors: [connector],
        ending,
        endingOptional: optEnd,
        optionalEnding: optEnd,
        allowRepeatingConnector: REPEATING_CONNECTORS.has(connector),
      };
    }
  }

  return null;
}

/**
 * Generates additional natural polite/plain equivalents for a verb/noun + grammar pair.
 */
export function expandNaturalPoliteEquivalents(
  vocabulary: VocabularyItem,
  rule: GrammarCompatibilityRule,
  baseKanjiList: string[],
  baseKanaList: string[],
): { kanji: string[]; kana: string[] } {
  const outKanji = [...baseKanjiList];
  const outKana = [...baseKanaList];
  if (
    vocabulary.wordTypeCode.startsWith("verb_") &&
    (rule.requiredConjugation === "dictionary" ||
      rule.requiredConjugation === "plain_present")
  ) {
    try {
      const dictConj = conjugateWord(vocabulary, "dictionary");
      const masuConj = conjugateWord(vocabulary, "masu");
      for (const s of baseKanjiList) {
        if (s.includes(dictConj.conjugatedKanji)) {
          outKanji.push(
            s.replace(dictConj.conjugatedKanji, masuConj.conjugatedKanji),
          );
        }
      }
      for (const s of baseKanaList) {
        if (s.includes(dictConj.conjugatedKana)) {
          outKana.push(
            s.replace(dictConj.conjugatedKana, masuConj.conjugatedKana),
          );
        }
      }
    } catch {
      // ignore if verb cannot form masu
    }
  }
  return {
    kanji: Array.from(new Set(outKanji)),
    kana: Array.from(new Set(outKana)),
  };
}
