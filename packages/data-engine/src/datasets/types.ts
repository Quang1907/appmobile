import type { ConjugationFormCode, JlptCode, Transitivity, VerbGroupCode, WordTypeCode } from '@sakura/shared';

export interface KanjiSeed {
  characterJa: string;
  hanViet: string;
  meaningVi: string;
  meaningEn: string;
  jlptCode: JlptCode;
  grade: number | null;
  frequencyRank: number;
  primaryRadicalNumber: number;
  componentRadicalNumbers: number[];
  onReadings: string[];
  kunReadings: string[];
  mnemonicVi: string;
}

export interface VocabSenseSeed {
  meaningVi: string;
  meaningEn: string;
  nuanceVi?: string;
  exampleJa?: string;
  exampleVi?: string;
}

export interface VocabularySeed {
  kanji: string | null;
  hiragana: string;
  katakana?: string | null;
  hanViet?: string | null;
  primaryMeaningVi: string;
  primaryMeaningEn: string;
  wordTypeCode: WordTypeCode;
  verbGroupCode?: VerbGroupCode | null;
  transitivity?: Transitivity;
  jlptCode: JlptCode;
  lessonCode: string;
  topicSlug: string;
  pitchAccent?: string;
  usageNoteVi?: string;
  tags: string[];
  senses?: VocabSenseSeed[];
}

export interface GrammarCompatibilitySeed {
  wordTypeCode: WordTypeCode;
  verbGroupCode?: VerbGroupCode | null;
  requiredConjugation: ConjugationFormCode;
  prefixJa?: string;
  suffixJa: string;
  suffixKana: string;
  requiredTag?: string | null;
  excludedTag?: string | null;
  transitivityFilter?: 'any' | 'transitive' | 'intransitive';
  followingClauseType: string;
  followingClauseHintVi: string;
  transformationRuleVi: string;
  exceptionNotesVi?: string;
  exampleBaseJa?: string;
  exampleTransformedJa?: string;
}

export interface GrammarExampleSeed {
  textJa: string;
  readingKana: string;
  meaningVi: string;
  meaningEn: string;
  targetVocabKanjiOrKana: string;
  conjugatedSegmentJa: string;
  explanationVi: string;
  tokens: Array<{
    surfaceJa: string;
    readingKana: string;
    wordTypeCode: WordTypeCode;
    grammaticalRoleVi: string;
    isGrammarTarget?: boolean;
  }>;
}

export interface GrammarSeed {
  slug: string;
  titleJa: string;
  titleRomaji: string;
  meaningVi: string;
  meaningEn: string;
  jlptCode: JlptCode;
  lessonCode: string;
  summaryVi: string;
  detailedExplanationVi: string;
  nuanceVi?: string;
  followingClauseRuleVi: string;
  exceptionsVi?: string;
  patterns: Array<{
    formulaJa: string;
    formulaVi: string;
    connectorJa: string;
    connectorKana: string;
    notesVi?: string;
  }>;
  compatibilityRules: GrammarCompatibilitySeed[];
  examples: GrammarExampleSeed[];
}
