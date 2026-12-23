import {
  COMBO_QC_VERSION,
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
 * Regenerates all APPROVED grammar_vocab_combinations rows to COMBO_QC_VERSION (v2.0.0)
 * so EVERY vocabulary × grammar pair gets a distinct, natural Japanese sentence,
 * pure Hiragana, natural Vietnamese translation, and tailored explanation + usage context!
 */
async function main() {
  await ensureGrammarVocabQcSchema();

  const [approvedPairs, grammarRows, patternRows, ruleRows, vocabRows, tagRows] = await Promise.all([
    queryRows(
      `SELECT grammar_id, vocabulary_id
       FROM grammar_vocab_combinations
       WHERE validation_status = 'APPROVED' AND validation_version <> ?
       ORDER BY grammar_id ASC, vocabulary_id ASC`,
      [COMBO_QC_VERSION]
    ),
    queryRows(
      `SELECT g.*, jl.code AS jlpt_code, ls.lesson_number
       FROM grammar g
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = g.lesson_id
       WHERE g.is_official = 1`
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
       WHERE v.is_official = 1`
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

  const grammarMap = new Map<number, GrammarItem>();
  for (const row of grammarRows) {
    const id = Number(row.id);
    grammarMap.set(id, {
      id,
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
      patterns: patternsByGrammar.get(id) ?? [],
      compatibilityRules: rulesByGrammar.get(id) ?? [],
    });
  }

  const vocabMap = new Map<number, VocabularyItem>();
  for (const r of vocabRows) {
    const id = Number(r.id);
    vocabMap.set(id, {
      id,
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
      tags: tagMap.get(id) ?? [],
    });
  }

  let processed = 0;
  let approved = 0;
  let rejected = 0;
  let errors = 0;

  for (const pair of approvedPairs) {
    const gid = Number(pair.grammar_id);
    const vid = Number(pair.vocabulary_id);
    const g = grammarMap.get(gid);
    const v = vocabMap.get(vid);
    if (!g || !v) continue;

    const rule = g.compatibilityRules.find(
      (r) => r.wordTypeCode === v.wordTypeCode && (!r.verbGroupCode || r.verbGroupCode === v.verbGroupCode)
    );
    if (!rule) continue;

    processed += 1;
    try {
      const out = await validateAndPersistCombination({
        grammar: g,
        rule,
        vocabulary: v,
        force: true,
        aiModel: 'sakura-combo-ai-regenerator-v2',
      });
      if (out.status === 'APPROVED') approved += 1;
      else rejected += 1;
    } catch {
      errors += 1;
    }
  }

  console.log(
    JSON.stringify(
      {
        version: COMBO_QC_VERSION,
        candidatesFound: approvedPairs.length,
        processed,
        approved,
        rejected,
        errors,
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
