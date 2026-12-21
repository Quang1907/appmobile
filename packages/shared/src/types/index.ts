export type JlptCode = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

export type WordParentCategory = 'noun' | 'verb' | 'adjective' | 'other';

export type WordTypeCode =
  | 'noun_common'
  | 'noun_person'
  | 'noun_place'
  | 'noun_time'
  | 'noun_thing'
  | 'noun_suru'
  | 'verb_group1'
  | 'verb_group2'
  | 'verb_group3'
  | 'adj_i'
  | 'adj_na'
  | 'adverb'
  | 'particle'
  | 'conjunction'
  | 'pronoun'
  | 'auxiliary_verb'
  | 'onomatopoeia';

export type VerbGroupCode = 'group1' | 'group2' | 'group3';

export type Transitivity = 'none' | 'intransitive' | 'transitive' | 'both';

export type ConjugationFormCode =
  | 'dictionary'
  | 'masu'
  | 'masu_stem'
  | 'masu_negative'
  | 'masu_past'
  | 'masu_past_negative'
  | 'te'
  | 'ta'
  | 'nai'
  | 'nai_stem'
  | 'nakatta'
  | 'naide'
  | 'nakute'
  | 'potential'
  | 'volitional'
  | 'polite_volitional'
  | 'imperative'
  | 'prohibitive'
  | 'conditional_ba'
  | 'conditional_tara'
  | 'passive'
  | 'causative'
  | 'causative_passive'
  | 'noun_no'
  | 'noun_da'
  | 'noun_dewa_nai'
  | 'noun_datta'
  | 'adj_adverb'
  | 'adj_na_modifier'
  | 'plain_present'
  | 'plain_past'
  | 'plain_negative';

export type SkillDomain =
  | 'kanji'
  | 'vocabulary'
  | 'grammar'
  | 'conjugation'
  | 'sentence'
  | 'listening'
  | 'speaking'
  | 'reading'
  | 'writing';

export type StudyStatus = 'new' | 'learning' | 'reviewing' | 'mastered';

export type UserPlan = 'FREE' | 'PRO';
export type UserRole = 'user' | 'admin';

export interface ConjugatableWord {
  id?: number;
  kanji?: string | null;
  hiragana: string;
  wordTypeCode: WordTypeCode;
  verbGroupCode?: VerbGroupCode | null;
  transitivity?: Transitivity;
}

export interface ConjugationOutput {
  formCode: ConjugationFormCode;
  formNameVi: string;
  formNameJa: string;
  conjugatedKanji: string;
  conjugatedKana: string;
  conjugatedRomaji: string;
  ruleExplanationVi: string;
  isIrregular: boolean;
}

export interface ConjugationCheckResult {
  isCorrect: boolean;
  expectedKanji: string;
  expectedKana: string;
  expectedRomaji: string;
  userInputNormalized: string;
  matchedBy: 'kanji' | 'kana' | 'romaji' | 'none';
  errorCategory?:
    | 'wrong_verb_group'
    | 'wrong_godan_onbin'
    | 'wrong_form'
    | 'missing_particle'
    | 'wrong_irregular'
    | 'wrong_adj_rule'
    | 'spelling_mismatch';
  explanationVi: string;
  ruleStepsVi: string[];
}

export interface VocabularySenseItem {
  id?: number;
  senseOrder: number;
  meaningVi: string;
  meaningEn: string;
  nuanceVi?: string | null;
  exampleJa?: string | null;
  exampleVi?: string | null;
}

export interface VocabularyItem {
  id: number;
  canonicalKey: string;
  kanji: string | null;
  hiragana: string;
  katakana: string | null;
  romaji: string;
  hanViet: string | null;
  primaryMeaningVi: string;
  primaryMeaningEn: string;
  wordTypeCode: WordTypeCode;
  wordTypeNameVi: string;
  wordParentCategory: WordParentCategory;
  verbGroupCode: VerbGroupCode | null;
  verbGroupNumber?: number | null;
  transitivity: Transitivity;
  jlptCode: JlptCode;
  lessonId: number | null;
  lessonNumber?: number | null;
  topicSlug?: string | null;
  topicNameVi?: string | null;
  usageNoteVi?: string | null;
  tags: string[];
  senses?: VocabularySenseItem[];
  conjugations?: ConjugationOutput[];
  studyStatus?: StudyStatus;
  audioUrl?: string | null;
}

export interface GrammarCompatibilityRule {
  id: number;
  grammarId: number;
  patternId?: number | null;
  wordTypeCode: WordTypeCode;
  verbGroupCode: VerbGroupCode | null;
  requiredConjugation: ConjugationFormCode;
  prefixJa: string;
  suffixJa: string;
  suffixKana: string;
  requiredTag: string | null;
  excludedTag: string | null;
  transitivityFilter: 'any' | 'transitive' | 'intransitive';
  followingClauseType: string;
  followingClauseHintVi: string;
  transformationRuleVi: string;
  exceptionNotesVi?: string | null;
  exampleBaseJa?: string | null;
  exampleTransformedJa?: string | null;
}

export interface GrammarPatternItem {
  id: number;
  patternOrder: number;
  formulaJa: string;
  formulaVi: string;
  connectorJa: string;
  connectorKana: string;
  notesVi?: string | null;
}

export interface GrammarItem {
  id: number;
  slug: string;
  titleJa: string;
  titleRomaji: string;
  meaningVi: string;
  meaningEn: string;
  jlptCode: JlptCode;
  lessonId: number | null;
  lessonNumber?: number | null;
  summaryVi: string;
  detailedExplanationVi: string;
  nuanceVi?: string | null;
  followingClauseRuleVi: string;
  exceptionsVi?: string | null;
  patterns: GrammarPatternItem[];
  compatibilityRules: GrammarCompatibilityRule[];
}

export interface CompatibleVocabMatch {
  vocabulary: VocabularyItem;
  rule: GrammarCompatibilityRule;
  expectedConjugatedKanji: string;
  expectedConjugatedKana: string;
  expectedSegmentKanji: string;
  expectedSegmentKana: string;
}

export interface SentenceEvaluationResult {
  submittedSentence: string;
  hasTargetSegment: boolean;
  matchedSegment: string | null;
  hasContextBefore: boolean;
  hasFollowingClause: boolean;
  hasProperEnding: boolean;
  score: number;
  status: 'excellent' | 'good' | 'needs_improvement';
  feedbackVi: string[];
  suggestionsVi: string[];
}

export interface GrammarExerciseCheckResult {
  isConjugationCorrect: boolean;
  isGrammarCorrect: boolean;
  isSentenceNatural: boolean;
  overallPassed: boolean;
  conjugationCheck: ConjugationCheckResult;
  expectedSegmentKanji: string;
  expectedSegmentKana: string;
  suggestedFullSentenceJa: string;
  suggestedFullSentenceKana: string;
  suggestedFullSentenceVi: string;
  breakdownVi: Array<{
    segment: string;
    roleVi: string;
  }>;
  feedbackVi: string[];
  sentenceEvaluation?: SentenceEvaluationResult | null;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface KanjiStrokeData {
  strokeNumber: number;
  svgPath: string;
  strokeType?: string | null;
  startX?: number | null;
  startY?: number | null;
}

export interface StrokeValidationResult {
  passed: boolean;
  overallScore: number;
  strokeCountMatched: boolean;
  expectedStrokeCount: number;
  drawnStrokeCount: number;
  perStrokeResults: Array<{
    strokeNumber: number;
    score: number;
    passed: boolean;
    directionScore: number;
    shapeScore: number;
    feedbackVi: string;
  }>;
  summaryVi: string;
}

export interface SrsCardState {
  status: StudyStatus;
  correctCount: number;
  wrongCount: number;
  lapseCount: number;
  streak: number;
  confidenceLevel: number; // 0..5
  easeFactor: number; // 1.3..3.0
  intervalDays: number;
  lastReviewedAt: string | null;
  nextReviewAt: string;
}

export interface SrsReviewOutcome extends SrsCardState {
  priorityScore: number;
  xpEarned: number;
}

export interface DisplayVisibilitySettings {
  showKanji: boolean;
  showHiragana: boolean;
  showKatakana: boolean;
  showRomaji: boolean;
  showHanViet: boolean;
  showMeaningVi: boolean;
  showAudio: boolean;
  showExample: boolean;
}

export interface ChibiAssetConfig {
  id: string;
  nameVi: string;
  roleVi: string;
  unlockXp: number;
}

export interface ChibiOutfitConfig {
  id: string;
  nameVi: string;
  descriptionVi: string;
  unlockXp: number;
  badgeColor: string;
}
