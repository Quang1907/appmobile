/**
 * SAKURA AI – Japanese Language Reasoning Engine Types.
 * Shared across Backend (Node.js), iOS, Android, and Web/PWA (works offline too).
 */

export type ReasoningVerdict =
  | 'CORRECT'
  | 'GRAMMAR_ERROR'
  | 'SEMANTIC_ERROR'
  | 'UNNATURAL'
  | 'CONTEXT_DEPENDENT'
  | 'AMBIGUOUS'
  | 'INSUFFICIENT_CONTEXT';

export type NounSemanticCategory =
  | 'HUMAN'
  | 'ANIMAL'
  | 'OBJECT'
  | 'LOCATION'
  | 'ORGANIZATION'
  | 'ABSTRACT'
  | 'NATURAL_PHENOMENON'
  | 'TIME'
  | 'EVENT';

export type NounSemanticSubtype =
  | 'VEHICLE'
  | 'TIMEPIECE'
  | 'CLOTHING'
  | 'CONTAINER'
  | 'FOOD_DRINK'
  | 'DEVICE'
  | 'LANGUAGE'
  | 'BODY_PART'
  | 'NONE';

export type VerbSemanticCategory =
  | 'MOVEMENT'
  | 'ACTION'
  | 'COGNITION'
  | 'EMOTION'
  | 'EXISTENCE'
  | 'CHANGE'
  | 'COMMUNICATION'
  | 'POSSESSION'
  | 'CREATION'
  | 'DESTRUCTION';

export type ReasoningPosCode =
  | 'noun'
  | 'verb_group1'
  | 'verb_group2'
  | 'verb_group3'
  | 'adj_i'
  | 'adj_na'
  | 'adverb'
  | 'pronoun'
  | 'particle'
  | 'conjunction'
  | 'time_word'
  | 'place_word'
  | 'direction_word'
  | 'onomatopoeia'
  | 'grammar_pattern'
  | 'auxiliary'
  | 'punctuation'
  | 'unknown';

export interface LexicalToken {
  surface: string;
  lemma: string;
  kanji: string | null;
  hiragana: string;
  romaji: string;
  meaningVi: string;
  wordTypeCode: ReasoningPosCode;
  wordTypeLabelVi: string;
  verbGroupNumber: 1 | 2 | 3 | null;
  conjugationForm?: string | null;
  conjugationLabelVi?: string | null;
  canConjugate: boolean;
  nounCategory?: NounSemanticCategory | null;
  nounSubtype?: NounSemanticSubtype | null;
  verbCategory?: VerbSemanticCategory | null;
  collocationHintVi?: string | null;
  contextHintVi?: string | null;
  exampleJa?: string | null;
  exampleVi?: string | null;
  roleInSentenceVi: string;
  source: 'mysql_dictionary' | 'core_lexicon' | 'morphology_rule' | 'unknown';
}

export interface GrammarFinding {
  code: string;
  severity: 'info' | 'warning' | 'error';
  messageVi: string;
  span?: string;
  suggestedFix?: string;
  ruleExplanationVi?: string;
}

export interface GrammarClauseAnalysis {
  subject: string | null;
  topic: string | null;
  objects: string[];
  complements: string[];
  particles: Array<{ particle: string; attachedTo: string; roleVi: string }>;
  predicate: string | null;
  mainClause: string;
  subordinateClause: string | null;
  tense: 'present_future' | 'past' | 'ongoing' | 'unknown';
  polarity: 'affirmative' | 'negative' | 'unknown';
  politeness: 'polite' | 'plain' | 'mixed' | 'unknown';
  relationType: 'simple' | 'temporal_after' | 'temporal_before' | 'simultaneous' | 'causal' | 'contrast' | 'conditional' | 'purpose' | 'quote' | 'unknown';
  detectedPatterns: Array<{
    titleJa: string;
    meaningVi: string;
    jlptCode: string;
    isValid: boolean;
    noteVi: string;
  }>;
  findings: GrammarFinding[];
  isGrammaticallyValid: boolean;
  score: number;
}

export interface SemanticAnomaly {
  code: string;
  kind: 'selectional_mismatch' | 'animacy_tension' | 'particle_semantic_conflict' | 'idiomatic_override' | 'personification_possible' | 'metonymy_note';
  severity: 'info' | 'warning' | 'error';
  subject: string | null;
  verb: string | null;
  explanationVi: string;
  isHardError: boolean;
}

export interface SemanticAnalysis {
  agentOrSubject: string | null;
  agentCategory: NounSemanticCategory | null;
  agentSubtype: NounSemanticSubtype | null;
  actionPredicate: string | null;
  actionLemma: string | null;
  actionCategory: VerbSemanticCategory | null;
  objectOrPatient: string | null;
  objectCategory: NounSemanticCategory | null;
  locationOrDirection: string | null;
  timeAnchor: string | null;
  relationSummaryVi: string;
  matchedIdioms: Array<{
    expressionJa: string;
    category: string;
    literalMeaningVi: string | null;
    figurativeMeaningVi: string;
    nuanceVi: string | null;
  }>;
  anomalies: SemanticAnomaly[];
  supportsFigurativeOrPersonification: boolean;
  isSemanticallySound: boolean;
  score: number;
}

export interface ContextHypothesis {
  labelVi: string;
  interpretationVi: string;
  confidence: number; // 0..100
  basis: string;
}

export interface ContextAnalysis {
  speakerHint: string;
  aboutKind: 'human' | 'animal' | 'object' | 'vehicle' | 'event' | 'abstract' | 'unknown';
  subjectOmitted: boolean;
  locationContext: string | null;
  timeContext: string | null;
  speakerIntentVi: string;
  situationVi: string;
  hasExternalContext: boolean;
  hypotheses: ContextHypothesis[];
}

export interface NaturalnessAnalysis {
  score: number; // 0..100
  registerLabelVi: string;
  isCommonUsage: boolean;
  possibleCalque: boolean;
  notesVi: string[];
  moreNaturalAlternatives: string[];
}

export interface SuggestedCorrection {
  sentenceJa: string;
  readingKana: string;
  meaningVi: string;
  intentVi: string;
  differenceNoteVi: string;
  confidence: number;
}

export interface ReasoningExerciseItem {
  id: string;
  type: 'choice' | 'rewrite' | 'distinction';
  questionVi: string;
  targetSentenceJa?: string;
  options?: string[];
  correctAnswer: string;
  explanationVi: string;
}

export interface ReasoningEvidence {
  step: number;
  engine: 'lexical' | 'grammar' | 'semantic' | 'context' | 'naturalness' | 'teacher';
  labelVi: string;
  detailVi: string;
  origin: 'dictionary_verified' | 'rule_verified' | 'ai_inferred';
}

export interface ReasoningAnalysisInput {
  sentence: string;
  previousSentence?: string | null;
  nextSentence?: string | null;
  situation?: string | null;
  jlptTarget?: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
}

export interface ReasoningDictionaryEntry {
  kanji: string | null;
  hiragana: string;
  romaji?: string | null;
  meaningVi: string;
  wordTypeCode: string;
  verbGroupNumber?: number | null;
  tags?: string[];
}

export interface ReasoningGrammarRule {
  slug?: string;
  titleJa: string;
  meaningVi: string;
  jlptCode: string;
  detailedExplanationVi?: string | null;
}

export interface ReasoningVerbFrame {
  lemmaJa: string;
  readingKana: string;
  verbGroupCode: string | null;
  semanticCategory: VerbSemanticCategory;
  meaningVi: string;
  subjectCategories: NounSemanticCategory[];
  subjectSubtypes: NounSemanticSubtype[];
  objectCategories: NounSemanticCategory[];
  requiredParticles: string[];
  literalSenseVi: string;
  figurativeSenses: string[];
  specialNotesVi?: string | null;
  exampleJa?: string | null;
  exampleVi?: string | null;
}

export interface ReasoningIdiomRule {
  expressionJa: string;
  readingKana: string;
  patternRegex: string | null;
  category: string;
  literalMeaningVi: string | null;
  figurativeMeaningVi: string;
  nuanceVi: string | null;
  exampleJa: string;
  exampleVi: string;
  jlptCode: string;
}

export interface ReasoningErrorPattern {
  errorCode: string;
  errorType: 'GRAMMAR_ERROR' | 'SEMANTIC_ERROR' | 'UNNATURAL' | 'CONTEXT_DEPENDENT';
  matchRegex: string;
  titleVi: string;
  explanationVi: string;
  suggestedCorrectionJa: string | null;
  contrastNoteVi: string | null;
  jlptCode: string;
  severity: number;
}

export interface ReasoningKnowledgeOverride {
  dictionary?: ReasoningDictionaryEntry[];
  grammarCatalog?: ReasoningGrammarRule[];
  verbFrames?: ReasoningVerbFrame[];
  idioms?: ReasoningIdiomRule[];
  errorPatterns?: ReasoningErrorPattern[];
  similarSentences?: Array<{ textJa: string; readingKana: string; meaningVi: string; jlptCode: string }>;
}

export interface ReasoningAnalysisResult {
  pipelineSteps: string[];
  languageDetected: 'japanese' | 'mixed' | 'non_japanese' | 'empty';
  originalSentence: string;
  translationVi: string;
  verdict: ReasoningVerdict;
  verdictLabelVi: string;
  verdictSummaryVi: string;
  scores: {
    grammar: number;
    semantic: number;
    naturalness: number;
    confidence: number;
  };
  tokens: LexicalToken[];
  grammar: GrammarClauseAnalysis;
  semantics: SemanticAnalysis;
  context: ContextAnalysis;
  naturalness: NaturalnessAnalysis;
  suggestedCorrections: SuggestedCorrection[];
  explanationVi: string;
  comparisonVi: string | null;
  similarExamples: Array<{ textJa: string; readingKana: string; meaningVi: string; jlptCode: string }>;
  exercises: ReasoningExerciseItem[];
  evidence: ReasoningEvidence[];
  dataProvenance: {
    dictionaryTokens: number;
    verifiedRuleChecks: number;
    aiInferredChecks: number;
  };
  processingTimeMs: number;
}
