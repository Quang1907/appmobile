import {
  analyzeJapaneseSentenceWithReasoning,
  DEFAULT_ERROR_PATTERNS,
  DEFAULT_IDIOMS,
  DEFAULT_VERB_FRAMES,
  type NounSemanticCategory,
  type NounSemanticSubtype,
  type ReasoningAnalysisInput,
  type ReasoningAnalysisResult,
  type ReasoningErrorPattern,
  type ReasoningIdiomRule,
  type ReasoningKnowledgeOverride,
  type ReasoningVerbFrame,
  type VerbSemanticCategory,
} from '@sakura/shared';
import { executeSql, queryRows } from '../../db/pool.js';

function parseJsonArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

let cachedKnowledge: {
  at: number;
  verbFrames: ReasoningVerbFrame[];
  idioms: ReasoningIdiomRule[];
  errorPatterns: ReasoningErrorPattern[];
  grammarCatalog: Array<{ slug: string; titleJa: string; meaningVi: string; jlptCode: string; detailedExplanationVi: string | null }>;
} | null = null;

const CACHE_TTL_MS = 60_000;

export function invalidateReasoningKnowledgeCache() {
  cachedKnowledge = null;
}

async function loadStaticReasoningKnowledge() {
  if (cachedKnowledge && Date.now() - cachedKnowledge.at < CACHE_TTL_MS) {
    return cachedKnowledge;
  }

  const [vfRows, idRows, epRows, gRows] = await Promise.all([
    queryRows('SELECT * FROM verb_frames'),
    queryRows('SELECT * FROM idioms_expressions'),
    queryRows('SELECT * FROM semantic_error_patterns ORDER BY severity DESC, id ASC'),
    queryRows(
      `SELECT g.slug, g.title_ja, g.meaning_vi, g.detailed_explanation_vi, jl.code AS jlpt_code
       FROM grammar g
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       WHERE g.is_official = 1
       ORDER BY jl.sort_order ASC, g.id ASC
       LIMIT 350`
    ),
  ]);

  // Merge MySQL records over built-in ontology so DB rows customize/extend without dropping curated frames (e.g. 歌う/笑う).
  const frameMap = new Map<string, ReasoningVerbFrame>();
  for (const f of DEFAULT_VERB_FRAMES) frameMap.set(f.lemmaJa, f);
  for (const r of vfRows) {
    const f: ReasoningVerbFrame = {
      lemmaJa: String(r.lemma_ja),
      readingKana: String(r.reading_kana),
      verbGroupCode: r.verb_group_code ? String(r.verb_group_code) : null,
      semanticCategory: String(r.semantic_category) as VerbSemanticCategory,
      meaningVi: String(r.meaning_vi),
      subjectCategories: parseJsonArray<NounSemanticCategory>(r.subject_categories_json),
      subjectSubtypes: parseJsonArray<NounSemanticSubtype>(r.subject_subtypes_json),
      objectCategories: parseJsonArray<NounSemanticCategory>(r.object_categories_json),
      requiredParticles: parseJsonArray<string>(r.required_particles_json),
      literalSenseVi: String(r.literal_sense_vi),
      figurativeSenses: parseJsonArray<string>(r.figurative_senses_json),
      specialNotesVi: r.special_notes_vi ? String(r.special_notes_vi) : null,
      exampleJa: r.example_ja ? String(r.example_ja) : null,
      exampleVi: r.example_vi ? String(r.example_vi) : null,
    };
    frameMap.set(f.lemmaJa, f);
  }

  const idiomMap = new Map<string, ReasoningIdiomRule>();
  for (const i of DEFAULT_IDIOMS) idiomMap.set(i.expressionJa, i);
  for (const r of idRows) {
    idiomMap.set(String(r.expression_ja), {
      expressionJa: String(r.expression_ja),
      readingKana: String(r.reading_kana),
      patternRegex: r.pattern_regex ? String(r.pattern_regex) : null,
      category: String(r.category),
      literalMeaningVi: r.literal_meaning_vi ? String(r.literal_meaning_vi) : null,
      figurativeMeaningVi: String(r.figurative_meaning_vi),
      nuanceVi: r.nuance_vi ? String(r.nuance_vi) : null,
      exampleJa: String(r.example_ja),
      exampleVi: String(r.example_vi),
      jlptCode: String(r.jlpt_code),
    });
  }

  const errorMap = new Map<string, ReasoningErrorPattern>();
  for (const e of DEFAULT_ERROR_PATTERNS) errorMap.set(e.errorCode, e);
  for (const r of epRows) {
    errorMap.set(String(r.error_code), {
      errorCode: String(r.error_code),
      errorType: String(r.error_type) as ReasoningErrorPattern['errorType'],
      matchRegex: String(r.match_regex),
      titleVi: String(r.title_vi),
      explanationVi: String(r.explanation_vi),
      suggestedCorrectionJa: r.suggested_correction_ja ? String(r.suggested_correction_ja) : null,
      contrastNoteVi: r.contrast_note_vi ? String(r.contrast_note_vi) : null,
      jlptCode: String(r.jlpt_code),
      severity: Number(r.severity ?? 2),
    });
  }

  cachedKnowledge = {
    at: Date.now(),
    verbFrames: Array.from(frameMap.values()),
    idioms: Array.from(idiomMap.values()),
    errorPatterns: Array.from(errorMap.values()),
    grammarCatalog: gRows.map((r) => ({
      slug: String(r.slug),
      titleJa: String(r.title_ja),
      meaningVi: String(r.meaning_vi),
      jlptCode: String(r.jlpt_code),
      detailedExplanationVi: r.detailed_explanation_vi ? String(r.detailed_explanation_vi) : null,
    })),
  };

  return cachedKnowledge;
}

export async function runFullReasoningAnalysis(
  input: ReasoningAnalysisInput,
  options?: { userId?: number | null; persist?: boolean }
): Promise<ReasoningAnalysisResult> {
  const staticKb = await loadStaticReasoningKnowledge();

  // Pull real MySQL vocabulary entries matching substrings of the input sentence
  const vocabRows = await queryRows(
    `SELECT v.kanji, v.hiragana, v.romaji, v.primary_meaning_vi, wt.code AS word_type_code, vg.group_number AS verb_group_number
     FROM vocabulary v
     JOIN word_types wt ON wt.id = v.word_type_id
     LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
     WHERE v.is_official = 1
       AND ((v.kanji IS NOT NULL AND CHAR_LENGTH(v.kanji) >= 1 AND ? LIKE CONCAT('%', v.kanji, '%'))
            OR (CHAR_LENGTH(v.hiragana) >= 2 AND ? LIKE CONCAT('%', v.hiragana, '%')))
     ORDER BY CHAR_LENGTH(COALESCE(v.kanji, v.hiragana)) DESC
     LIMIT 35`,
    [input.sentence, input.sentence]
  );

  // Pull authentic similar sentences from MySQL sharing key substrings
  const probePattern = input.sentence.replace(/[、。！？\s]/g, '');
  const anchorA = probePattern.slice(0, 2);
  const anchorB = probePattern.length >= 4 ? probePattern.slice(-3, -1) : '';
  const similarRows = anchorA
    ? await queryRows(
        `SELECT s.text_ja, s.reading_kana, s.meaning_vi, jl.code AS jlpt_code
         FROM sentences s
         JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
         WHERE s.is_official = 1
           AND s.text_ja <> ?
           AND (s.text_ja LIKE ? ${anchorB ? 'OR s.text_ja LIKE ?' : ''})
         ORDER BY CHAR_LENGTH(s.text_ja) ASC
         LIMIT 4`,
        anchorB ? [input.sentence, `%${anchorA}%`, `%${anchorB}%`] : [input.sentence, `%${anchorA}%`]
      )
    : [];

  const knowledge: ReasoningKnowledgeOverride = {
    dictionary: vocabRows.map((v) => ({
      kanji: v.kanji ? String(v.kanji) : null,
      hiragana: String(v.hiragana),
      romaji: v.romaji ? String(v.romaji) : null,
      meaningVi: String(v.primary_meaning_vi),
      wordTypeCode: String(v.word_type_code),
      verbGroupNumber: v.verb_group_number ? Number(v.verb_group_number) : null,
    })),
    grammarCatalog: staticKb.grammarCatalog,
    verbFrames: staticKb.verbFrames,
    idioms: staticKb.idioms,
    errorPatterns: staticKb.errorPatterns,
    similarSentences: similarRows.map((s) => ({
      textJa: String(s.text_ja),
      readingKana: String(s.reading_kana || s.text_ja),
      meaningVi: String(s.meaning_vi),
      jlptCode: String(s.jlpt_code),
    })),
  };

  const result = analyzeJapaneseSentenceWithReasoning(input, knowledge);

  if (options?.persist && options.userId) {
    const errorCodes = [
      ...result.grammar.findings.map((f) => f.code),
      ...result.semantics.anomalies.filter((a) => a.severity !== 'info').map((a) => a.code),
    ];
    await executeSql(
      `INSERT INTO reasoning_analyses (
         user_id, input_sentence, previous_sentence, next_sentence, situation_hint,
         verdict, grammar_score, semantic_score, naturalness_score, confidence_score,
         detected_error_codes_json, analysis_json, provider, processing_time_ms
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sakura_reasoning_engine', ?)`,
      [
        options.userId,
        input.sentence.slice(0, 600),
        input.previousSentence ? input.previousSentence.slice(0, 600) : null,
        input.nextSentence ? input.nextSentence.slice(0, 600) : null,
        input.situation ? input.situation.slice(0, 300) : null,
        result.verdict,
        result.scores.grammar,
        result.scores.semantic,
        result.scores.naturalness,
        result.scores.confidence,
        JSON.stringify(errorCodes),
        JSON.stringify(result),
        result.processingTimeMs,
      ]
    ).catch(() => {
      // Do not fail analysis response if history logging encounters a transient issue
    });
  }

  return result;
}

export async function getUserReasoningHistory(userId: number, limit = 25) {
  const safeLim = Math.min(100, Math.max(1, limit));
  const rows = await queryRows(
    `SELECT id, input_sentence, verdict, grammar_score, semantic_score, naturalness_score,
            confidence_score, detected_error_codes_json, processing_time_ms, created_at
     FROM reasoning_analyses
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT ?`,
    [userId, safeLim]
  );

  return rows.map((r) => ({
    id: Number(r.id),
    inputSentence: String(r.input_sentence),
    verdict: String(r.verdict),
    scores: {
      grammar: Number(r.grammar_score),
      semantic: Number(r.semantic_score),
      naturalness: Number(r.naturalness_score),
      confidence: Number(r.confidence_score),
    },
    errorCodes: parseJsonArray<string>(r.detected_error_codes_json),
    processingTimeMs: Number(r.processing_time_ms),
    createdAt: r.created_at,
  }));
}
