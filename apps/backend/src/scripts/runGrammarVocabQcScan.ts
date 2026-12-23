import {
  isSemanticallyCompatiblePair,
  type ConjugationFormCode,
  type GrammarCompatibilityRule,
  type GrammarItem,
  type JlptCode,
  type Transitivity,
  type VerbGroupCode,
  type VocabularyItem,
  type WordParentCategory,
  type WordTypeCode,
} from '@sakura/shared';
import { queryRows } from '../db/pool.js';
import {
  ensureGrammarVocabQcSchema,
  validateAndPersistCombination,
} from '../modules/ai/grammarVocabQc.service.js';

/**
 * Background Scanner CLI for Grammar × Vocabulary Combinations (Section 8 & 12):
 * Reads ALL 1,109 official grammars and ALL 8,042 official vocabulary items,
 * builds candidate combinations per grammar (covering both compatible & boundary pairs),
 * validates via independent Generator + Validator, persists APPROVED/REJECTED/NEEDS_REVIEW
 * into `grammar_vocab_combinations` + `grammar_vocab_combination_history`, and reuses
 * unchanged APPROVED rows via SHA-256 fingerprint on re-runs!
 */
async function main() {
  await ensureGrammarVocabQcSchema();

  const [grammarRows, patternRows, ruleRows, vocabRows, tagRows] = await Promise.all([
    queryRows(
      `SELECT g.*, jl.code AS jlpt_code, ls.lesson_number
       FROM grammar g
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = g.lesson_id
       WHERE g.is_official = 1
       ORDER BY g.id ASC`
    ),
    queryRows('SELECT * FROM grammar_patterns ORDER BY grammar_id ASC, pattern_order ASC'),
    queryRows(
      `SELECT gc.*, wt.code AS word_type_code, vg.code AS verb_group_code
       FROM grammar_compatibility gc
       JOIN word_types wt ON wt.id = gc.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id
       ORDER BY gc.grammar_id ASC, gc.id ASC`
    ),
    queryRows(
      `SELECT v.id, v.canonical_key, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet,
              v.primary_meaning_vi, v.primary_meaning_en, v.transitivity, v.lesson_id, v.usage_note_vi,
              wt.code AS word_type_code, wt.name_vi AS word_type_name_vi, wt.parent_category AS word_parent_category,
              vg.code AS verb_group_code, vg.group_number AS verb_group_number,
              jl.code AS jlpt_code, ls.lesson_number
       FROM vocabulary v
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = v.lesson_id
       WHERE v.is_official = 1
       ORDER BY v.id ASC`
    ),
    queryRows('SELECT vocabulary_id, tag FROM vocabulary_tags'),
  ]);

  const patternsByGrammar = new Map<number, GrammarItem['patterns']>();
  for (const p of patternRows) {
    const gid = Number(p.grammar_id);
    const list = patternsByGrammar.get(gid) ?? [];
    list.push({
      id: Number(p.id),
      patternOrder: Number(p.pattern_order),
      formulaJa: String(p.formula_ja),
      formulaVi: String(p.formula_vi),
      connectorJa: String(p.connector_ja),
      connectorKana: String(p.connector_kana),
      notesVi: p.notes_vi ? String(p.notes_vi) : null,
    });
    patternsByGrammar.set(gid, list);
  }

  const rulesByGrammar = new Map<number, GrammarCompatibilityRule[]>();
  for (const r of ruleRows) {
    const gid = Number(r.grammar_id);
    const list = rulesByGrammar.get(gid) ?? [];
    list.push({
      id: Number(r.id),
      grammarId: gid,
      patternId: r.pattern_id ? Number(r.pattern_id) : null,
      wordTypeCode: r.word_type_code as WordTypeCode,
      verbGroupCode: (r.verb_group_code as VerbGroupCode) ?? null,
      requiredConjugation: r.required_conjugation as ConjugationFormCode,
      prefixJa: String(r.prefix_ja ?? ''),
      suffixJa: String(r.suffix_ja ?? ''),
      suffixKana: String(r.suffix_kana ?? ''),
      requiredTag: r.required_tag ? String(r.required_tag) : null,
      excludedTag: r.excluded_tag ? String(r.excluded_tag) : null,
      transitivityFilter: (r.transitivity_filter as 'any' | 'transitive' | 'intransitive') ?? 'any',
      followingClauseType: String(r.following_clause_type),
      followingClauseHintVi: String(r.following_clause_hint_vi),
      transformationRuleVi: String(r.transformation_rule_vi),
      exceptionNotesVi: r.exception_notes_vi ? String(r.exception_notes_vi) : null,
      exampleBaseJa: r.example_base_ja ? String(r.example_base_ja) : null,
      exampleTransformedJa: r.example_transformed_ja ? String(r.example_transformed_ja) : null,
    });
    rulesByGrammar.set(gid, list);
  }

  const tagMap = new Map<number, string[]>();
  for (const t of tagRows) {
    const vid = Number(t.vocabulary_id);
    const list = tagMap.get(vid) ?? [];
    list.push(String(t.tag));
    tagMap.set(vid, list);
  }

  const allVocab: VocabularyItem[] = vocabRows.map((r) => ({
    id: Number(r.id),
    canonicalKey: String(r.canonical_key),
    kanji: r.kanji ? String(r.kanji) : null,
    hiragana: String(r.hiragana),
    katakana: r.katakana ? String(r.katakana) : null,
    romaji: String(r.romaji),
    hanViet: r.han_viet ? String(r.han_viet) : null,
    primaryMeaningVi: String(r.primary_meaning_vi),
    primaryMeaningEn: String(r.primary_meaning_en),
    wordTypeCode: r.word_type_code as WordTypeCode,
    wordTypeNameVi: String(r.word_type_name_vi),
    wordParentCategory: r.word_parent_category as WordParentCategory,
    verbGroupCode: (r.verb_group_code as VerbGroupCode) ?? null,
    verbGroupNumber: r.verb_group_number ? Number(r.verb_group_number) : null,
    transitivity: r.transitivity as Transitivity,
    jlptCode: r.jlpt_code as JlptCode,
    lessonId: r.lesson_id ? Number(r.lesson_id) : null,
    lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
    usageNoteVi: r.usage_note_vi ? String(r.usage_note_vi) : null,
    tags: tagMap.get(Number(r.id)) ?? [],
  }));

  const vocabByType = new Map<string, VocabularyItem[]>();
  for (const v of allVocab) {
    const list = vocabByType.get(v.wordTypeCode) ?? [];
    list.push(v);
    vocabByType.set(v.wordTypeCode, list);
  }

  const grammars: GrammarItem[] = grammarRows.map((row) => ({
    id: Number(row.id),
    slug: String(row.slug),
    titleJa: String(row.title_ja),
    titleRomaji: String(row.title_romaji),
    meaningVi: String(row.meaning_vi),
    meaningEn: String(row.meaning_en),
    jlptCode: row.jlpt_code as JlptCode,
    lessonId: row.lesson_id ? Number(row.lesson_id) : null,
    lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
    summaryVi: String(row.summary_vi),
    detailedExplanationVi: String(row.detailed_explanation_vi),
    nuanceVi: row.nuance_vi ? String(row.nuance_vi) : null,
    followingClauseRuleVi: String(row.following_clause_rule_vi),
    exceptionsVi: row.exceptions_vi ? String(row.exceptions_vi) : null,
    patterns: patternsByGrammar.get(Number(row.id)) ?? [],
    compatibilityRules: rulesByGrammar.get(Number(row.id)) ?? [],
  }));

  let totalChecked = 0;
  let totalApproved = 0;
  let totalRejected = 0;
  let totalNeedsReview = 0;
  let totalReused = 0;
  let grammarsWithApproved = 0;

  // Target up to 35 APPROVED combinations per grammar, while recording up to 15 REJECTED candidates per grammar
  // so specialized semantic-domain grammars (place/time/material/skill) scan until they find true matches!
  const MAX_APPROVED_PER_GRAMMAR = 35;
  const MAX_REJECTED_RECORDED_PER_GRAMMAR = 15;

  for (const g of grammars) {
    if (g.compatibilityRules.length === 0) continue;

    let approvedForG = 0;
    let rejectedRecordedForG = 0;
    const seenVocab = new Set<number>();

    for (const rule of g.compatibilityRules) {
      const list = vocabByType.get(rule.wordTypeCode) ?? [];
      for (const v of list) {
        if (approvedForG >= MAX_APPROVED_PER_GRAMMAR) break;
        if (seenVocab.has(v.id)) continue;
        if (rule.verbGroupCode && v.verbGroupCode && rule.verbGroupCode !== v.verbGroupCode) continue;
        if (rule.requiredTag && !(v.tags ?? []).includes(rule.requiredTag)) continue;
        if (rule.excludedTag && (v.tags ?? []).includes(rule.excludedTag)) continue;
        if (rule.transitivityFilter && rule.transitivityFilter !== 'any' && v.transitivity !== rule.transitivityFilter) continue;

        seenVocab.add(v.id);

        if (rejectedRecordedForG >= MAX_REJECTED_RECORDED_PER_GRAMMAR) {
          if (!isSemanticallyCompatiblePair(g, rule, v)) continue;
        }

        totalChecked += 1;
        try {
          const out = await validateAndPersistCombination({ grammar: g, rule, vocabulary: v });
          if (out.reusedFromCache) totalReused += 1;
          if (out.status === 'APPROVED') {
            approvedForG += 1;
            totalApproved += 1;
          } else if (out.status === 'REJECTED') {
            rejectedRecordedForG += 1;
            totalRejected += 1;
          } else {
            totalNeedsReview += 1;
          }
        } catch {
          // Section 8: Never let a single conjugation/API error halt the background scan!
          rejectedRecordedForG += 1;
          totalRejected += 1;
        }
      }
      if (approvedForG >= MAX_APPROVED_PER_GRAMMAR) break;
    }

    if (approvedForG > 0) grammarsWithApproved += 1;
  }

  console.log(
    JSON.stringify(
      {
        grammarsRead: grammars.length,
        vocabRead: allVocab.length,
        grammarsWithApproved,
        totalCombinationsChecked: totalChecked,
        totalApproved,
        totalRejected,
        totalNeedsReview,
        totalReusedFromCache: totalReused,
      },
      null,
      2
    )
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
