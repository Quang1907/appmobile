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

export type GrammarPositionType =
  | 'sentence_initial'
  | 'pre_word_argument'
  | 'pre_noun_modifier'
  | 'pre_predicate_adverb'
  | 'post_word_suffix'
  | 'mid_clause_connector'
  | 'circumfix'
  | 'conjugation_only'
  | 'flexible';

export type GrammarOrderPattern =
  | 'grammar_before_word'
  | 'word_before_grammar'
  | 'circumfix'
  | 'word_only'
  | 'clause_bridge';

export type VerbSemanticClass =
  | 'stative'
  | 'existence'
  | 'change_of_state'
  | 'psychological'
  | 'durative_volitional'
  | 'motion'
  | 'keigo_suppletive';

export type SocialRegisterType =
  | 'sonkeigo'
  | 'kenjougo'
  | 'teineigo'
  | 'casual_peer'
  | 'formal_written';

export interface SocialHierarchyContext {
  register: SocialRegisterType;
  registerLabelVi: string;
  speakerRoleVi: string;
  subjectGuidanceVi: string;
  usageCautionVi?: string | null;
}

export type FiveStateVerdict = 'VALID' | 'CONDITIONAL' | 'UNNATURAL' | 'INVALID' | 'UNKNOWN';

export interface LayerCheckItem {
  layerId: number;
  layerKey:
    | 'pos'
    | 'morphology'
    | 'semanticType'
    | 'collocation'
    | 'particle'
    | 'semanticRoles'
    | 'subjectCompatibility'
    | 'objectCompatibility'
    | 'context'
    | 'honorific'
    | 'temporal'
    | 'purposeCausality'
    | 'pragmatic'
    | 'sentenceLogic'
    | 'naturalness';
  layerNameVi: string;
  passed: boolean;
  status: FiveStateVerdict;
  detailVi: string;
}

export interface FifteenLayerAnalysisResult {
  sentenceJa: string;
  translationVi?: string | null;
  verdict: FiveStateVerdict;
  overallScore: number;
  naturalnessCategory:
    | 'natural'
    | 'grammatical_rare'
    | 'context_special'
    | 'unnatural'
    | 'grammatical_error'
    | 'semantic_error';
  conditionalNoteVi: string | null;
  translationAligned: boolean;
  translationFeedbackVi: string | null;
  layers: LayerCheckItem[];
  failedLayers: LayerCheckItem[];
  summaryVi: string;
}

export interface GrammarStructuredRuleProfile {
  ruleVersion: string;
  grammarId: number;
  slug: string;
  titleJa: string;
  meaningVi: string;
  sensesVi: string[];
  formulaJa: string;
  allowedPosVi: string[];
  requiredConjugations: string[];
  relatedParticles: string[];
  compatibleSemanticDomains: string[];
  suitableSubjectsVi: string[];
  suitableObjectsVi: string[];
  contextsVi: string[];
  pragmaticNuanceVi: string;
  prohibitedCasesVi: string[];
  conditionalCasesVi: string[];
  validExamples: Array<{ ja: string; vi: string }>;
  invalidExamples: Array<{ ja: string; reasonVi: string }>;
  confusableGrammarsVi: string[];
}

export type CompatibilityTier = 'compatible' | 'conditional' | 'incompatible';

export interface CompatibilityQualityAssessment {
  tier: CompatibilityTier;
  scores: {
    structure: number;
    semantics: number;
    context: number;
    naturalness: number;
    overall: number;
  };
  conditionalNoteVi: string | null;
  missingDataFlag: boolean;
}

export interface GrammarCompositionPlan {
  position: GrammarPositionType;
  positionLabelVi: string;
  orderPattern: GrammarOrderPattern;
  leadingJa: string;
  leadingKana: string;
  particleJa: string;
  particleKana: string;
  trailingJa: string;
  trailingKana: string;
  expectedSegmentKanji: string;
  expectedSegmentKana: string;
  expectedSegmentMeaningVi: string;
  acceptedEquivalentKanji: string[];
  acceptedEquivalentKana: string[];
  suggestedFullSentenceJa: string;
  suggestedFullSentenceKana: string;
  suggestedFullSentenceVi: string;
  needsVerification: boolean;
  verificationReasonVi: string | null;
  analysisStepsVi: string[];
  quality?: CompatibilityQualityAssessment;
  socialContext?: SocialHierarchyContext;
}

export interface CompatibleVocabMatch {
  vocabulary: VocabularyItem;
  rule: GrammarCompatibilityRule;
  expectedConjugatedKanji: string;
  expectedConjugatedKana: string;
  expectedSegmentKanji: string;
  expectedSegmentKana: string;
  expectedSegmentMeaningVi?: string;
  composition?: GrammarCompositionPlan;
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

export interface UserInputAnalysis {
  submittedInput: string;
  inputScript: 'kanji_mixed' | 'hiragana' | 'katakana' | 'romaji' | 'other';
  matchedAlternativeWord?: {
    kanji: string | null;
    hiragana: string;
    meaningVi: string;
    wordTypeCode: string;
  } | null;
  isCustomWordAccepted: boolean;
  isSemanticallyPlausible: boolean;
  semanticVerdict: 'plausible' | 'implausible' | 'grammar_error' | 'context_dependent';
  semanticReasonVi: string;
  translationEstimateVi?: string | null;
}

export interface GrammarExerciseCheckResult {
  isConjugationCorrect: boolean;
  isGrammarCorrect: boolean;
  isSentenceNatural: boolean;
  overallPassed: boolean;
  conjugationCheck: ConjugationCheckResult;
  expectedSegmentKanji: string;
  expectedSegmentKana: string;
  expectedSegmentMeaningVi?: string;
  suggestedFullSentenceJa: string;
  suggestedFullSentenceKana: string;
  suggestedFullSentenceVi: string;
  breakdownVi: Array<{
    segment: string;
    roleVi: string;
  }>;
  feedbackVi: string[];
  sentenceEvaluation?: SentenceEvaluationResult | null;
  composition?: GrammarCompositionPlan;
  wordOrderError?: boolean;
  missingParticleHintVi?: string | null;
  needsVerification?: boolean;
  userInputAnalysis?: UserInputAnalysis;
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

export type SentenceAuditStatus =
  | 'VERIFIED'
  | 'NEEDS_FIX'
  | 'FIXED'
  | 'NEEDS_CONTEXT'
  | 'INSUFFICIENT_DATA';

export type GrammarContextDomain =
  | 'family'
  | 'school'
  | 'office'
  | 'restaurant'
  | 'shopping'
  | 'hospital'
  | 'travel'
  | 'transport'
  | 'friends'
  | 'boss_keigo'
  | 'daily_work'
  | 'everyday_life';

export type MistakeErrorCategory =
  | 'structure'
  | 'vocabulary'
  | 'particle'
  | 'semantic'
  | 'logic'
  | 'context'
  | 'unnatural';

export interface QualityCriterionScore {
  criterion: 'grammar' | 'vocabulary' | 'semantic' | 'context' | 'logic' | 'naturalness' | 'translation';
  code: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
  labelVi: string;
  passed: boolean;
  score: number; // 0..100
  noteVi: string;
}

export interface InterClauseRelationAnalysis {
  isMultiClause: boolean;
  connectorJa: string | null;
  connectorType:
    | 'cause_effect'
    | 'contrast'
    | 'conditional'
    | 'temporal_sequence'
    | 'simultaneous'
    | 'purpose'
    | 'parallel_reason'
    | 'single_clause';
  clause1Ja: string;
  clause2Ja: string;
  clause1SummaryVi: string;
  clause2SummaryVi: string;
  hasCauseEffect: boolean;
  hasContrast: boolean;
  hasCondition: boolean;
  hasTemporalSequence: boolean;
  hasPurpose: boolean;
  hasContradiction: boolean;
  contradictionReasonVi: string | null;
  listenerCanUnderstandLink: boolean;
  needsExtraContext: boolean;
  requiredContextVi: string | null;
}

export interface SentenceQualityAuditResult {
  auditVersion: string;
  status: SentenceAuditStatus;
  overallScore: number; // 0..100
  criteria: QualityCriterionScore[];
  interClause: InterClauseRelationAnalysis;
  issuesVi: string[];
  requiredContextVi: string | null;
  suggestedFixJa: string | null;
  suggestedFixVi: string | null;
}

export interface GrammarRichExampleItem {
  sentenceJa: string;
  sentenceHira: string;
  meaningVi: string;
  grammarSenseUsed: string;
  vocabExplanation: string;
  particleExplanation: string;
  realContext: GrammarContextDomain;
  realContextLabelVi: string;
  naturalnessReason: string;
  sourceSentenceId: number | null;
  auditStatus: SentenceAuditStatus;
  qualityScore: number;
}

export interface GrammarCommonMistakeItem {
  wrongSentenceJa: string;
  errorCategory: MistakeErrorCategory;
  errorCategoryLabelVi: string;
  reasonVi: string;
  correctedSentenceJa: string;
  whyBetterVi: string;
}
