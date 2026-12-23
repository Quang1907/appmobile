/**
 * Persistent Versioned 15-Layer Grammar & Vocabulary Compatibility Audit Script.
 *
 * - Strictly preserves ALL existing tables and records (additive `grammar_analysis_profiles` table only).
 * - Uses SHA-256 `source_hash` + `FIFTEEN_LAYER_RULE_VERSION` so unchanged grammars are skipped on re-runs!
 * - Stores 17-field structured rule profiles + 5-state compatibility counts (VALID/CONDITIONAL/UNNATURAL/INVALID/UNKNOWN).
 */
import crypto from 'crypto';
import mysql from 'mysql2/promise';
import {
  buildGrammarRuleProfile,
  FIFTEEN_LAYER_RULE_VERSION,
  filterCompatibleVocabulary,
  type ConjugationFormCode,
  type GrammarCompatibilityRule,
  type JlptCode,
  type Transitivity,
  type VerbGroupCode,
  type VocabularyItem,
  type WordParentCategory,
  type WordTypeCode,
} from '@sakura/shared';
import { env } from '../config/env.js';

async function run() {
  const conn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    charset: 'utf8mb4',
  });

  // Additive cache table — zero changes to any existing schema or data!
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS grammar_analysis_profiles (
      grammar_id INT UNSIGNED NOT NULL PRIMARY KEY,
      rule_version VARCHAR(16) NOT NULL,
      source_hash CHAR(64) NOT NULL,
      profile_json LONGTEXT NOT NULL,
      valid_count INT UNSIGNED NOT NULL DEFAULT 0,
      conditional_count INT UNSIGNED NOT NULL DEFAULT 0,
      unnatural_count INT UNSIGNED NOT NULL DEFAULT 0,
      invalid_count INT UNSIGNED NOT NULL DEFAULT 0,
      unknown_count INT UNSIGNED NOT NULL DEFAULT 0,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_gap_version (rule_version)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [[lessonRow]] = await conn.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM lessons');
  const [grammars] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT g.id, g.slug, g.title_ja, g.meaning_vi, g.summary_vi, g.detailed_explanation_vi, g.nuance_vi
     FROM grammar g WHERE g.is_official = 1 ORDER BY g.id ASC`
  );
  const [patterns] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT grammar_id, id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana
     FROM grammar_patterns ORDER BY grammar_id, pattern_order ASC`
  );
  const [rules] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT gc.*, wt.code AS word_type_code, vg.code AS verb_group_code
     FROM grammar_compatibility gc
     JOIN word_types wt ON wt.id = gc.word_type_id
     LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id`
  );
  const [vocabs] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT v.id, v.canonical_key, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet,
            v.primary_meaning_vi, v.primary_meaning_en, v.transitivity,
            wt.code AS word_type_code, wt.parent_category AS word_parent_category, wt.name_vi AS word_type_name_vi,
            vg.code AS verb_group_code, jl.code AS jlpt_code
     FROM vocabulary v
     JOIN word_types wt ON wt.id = v.word_type_id
     LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
     JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
     WHERE v.is_official = 1`
  );
  const [tagRows] = await conn.query<mysql.RowDataPacket[]>('SELECT vocabulary_id, tag FROM vocabulary_tags');
  const [existingProfiles] = await conn.query<mysql.RowDataPacket[]>(
    'SELECT grammar_id, rule_version, source_hash, valid_count, conditional_count, unnatural_count, invalid_count, unknown_count FROM grammar_analysis_profiles'
  );

  const existingMap = new Map<number, mysql.RowDataPacket>();
  for (const ep of existingProfiles) existingMap.set(Number(ep.grammar_id), ep);

  const tagMap = new Map<number, string[]>();
  for (const t of tagRows) {
    const vid = Number(t.vocabulary_id);
    const list = tagMap.get(vid) ?? [];
    list.push(String(t.tag));
    tagMap.set(vid, list);
  }

  const vocabByWt = new Map<string, VocabularyItem[]>();
  for (const r of vocabs) {
    const item: VocabularyItem = {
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
      transitivity: r.transitivity as Transitivity,
      jlptCode: r.jlpt_code as JlptCode,
      lessonId: null,
      tags: tagMap.get(Number(r.id)) ?? [],
    };
    const bucket = vocabByWt.get(item.wordTypeCode) ?? [];
    bucket.push(item);
    vocabByWt.set(item.wordTypeCode, bucket);
  }

  const pMap = new Map<number, Array<{ id: number; patternOrder: number; formulaJa: string; formulaVi: string; connectorJa: string; connectorKana: string }>>();
  for (const p of patterns) {
    const gid = Number(p.grammar_id);
    const list = pMap.get(gid) ?? [];
    list.push({
      id: Number(p.id),
      patternOrder: Number(p.pattern_order),
      formulaJa: String(p.formula_ja ?? ''),
      formulaVi: String(p.formula_vi ?? ''),
      connectorJa: String(p.connector_ja ?? ''),
      connectorKana: String(p.connector_kana ?? ''),
    });
    pMap.set(gid, list);
  }

  const rMap = new Map<number, GrammarCompatibilityRule[]>();
  for (const r of rules) {
    const gid = Number(r.grammar_id);
    const list = rMap.get(gid) ?? [];
    list.push({
      id: Number(r.id),
      grammarId: gid,
      wordTypeCode: r.word_type_code as WordTypeCode,
      verbGroupCode: (r.verb_group_code as VerbGroupCode) ?? null,
      requiredConjugation: r.required_conjugation as ConjugationFormCode,
      prefixJa: String(r.prefix_ja ?? ''),
      suffixJa: String(r.suffix_ja ?? ''),
      suffixKana: String(r.suffix_kana ?? ''),
      requiredTag: r.required_tag ? String(r.required_tag) : null,
      excludedTag: r.excluded_tag ? String(r.excluded_tag) : null,
      transitivityFilter: (r.transitivity_filter as 'any' | 'transitive' | 'intransitive') ?? 'any',
      followingClauseType: String(r.following_clause_type ?? 'sentence_end'),
      followingClauseHintVi: String(r.following_clause_hint_vi ?? ''),
      transformationRuleVi: String(r.transformation_rule_vi ?? ''),
    });
    rMap.set(gid, list);
  }

  let computed = 0;
  let skippedCached = 0;
  let totalValid = 0;
  let totalConditional = 0;
  let totalUnnatural = 0;
  let totalInvalid = 0;
  let totalUnknown = 0;

  for (const g of grammars) {
    const gid = Number(g.id);
    const gPatterns = pMap.get(gid) ?? [];
    const gRules = rMap.get(gid) ?? [];
    const hashPayload = JSON.stringify({
      title: g.title_ja,
      meaning: g.meaning_vi,
      summary: g.summary_vi,
      formula: gPatterns[0]?.formulaJa ?? '',
      rules: gRules.map((r) => [r.wordTypeCode, r.requiredConjugation, r.prefixJa, r.suffixJa, r.requiredTag]),
      vocabTotal: vocabs.length,
    });
    const sourceHash = crypto.createHash('sha256').update(hashPayload).digest('hex');

    const prev = existingMap.get(gid);
    if (prev && prev.rule_version === FIFTEEN_LAYER_RULE_VERSION && prev.source_hash === sourceHash) {
      skippedCached++;
      totalValid += Number(prev.valid_count);
      totalConditional += Number(prev.conditional_count);
      totalUnnatural += Number(prev.unnatural_count);
      totalInvalid += Number(prev.invalid_count);
      totalUnknown += Number(prev.unknown_count);
      continue;
    }

    const relevantWts = Array.from(new Set(gRules.map((r) => r.wordTypeCode)));
    const candidatePool: VocabularyItem[] = [];
    for (const wt of relevantWts) candidatePool.push(...(vocabByWt.get(wt) ?? []));

    const gObj = {
      id: gid,
      slug: String(g.slug),
      titleJa: String(g.title_ja),
      meaningVi: String(g.meaning_vi),
      summaryVi: String(g.summary_vi ?? ''),
      detailedExplanationVi: String(g.detailed_explanation_vi ?? ''),
      nuanceVi: g.nuance_vi ? String(g.nuance_vi) : null,
      patterns: gPatterns,
      compatibilityRules: gRules,
    };

    const matched = filterCompatibleVocabulary(gObj, candidatePool);
    let validCnt = 0;
    let condCnt = 0;
    let unnaturalCnt = 0;
    let unknownCnt = 0;

    for (const m of matched) {
      const q = m.composition?.quality;
      if (!q) {
        unknownCnt++;
      } else if (q.tier === 'conditional') {
        condCnt++;
      } else if (q.missingDataFlag) {
        unnaturalCnt++;
      } else {
        validCnt++;
      }
    }
    const invalidCnt = Math.max(0, candidatePool.length - matched.length);

    const profile = buildGrammarRuleProfile({
      grammar: gObj,
      sampleValidExamples: matched.slice(0, 3).map((m) => ({
        ja: m.composition?.suggestedFullSentenceJa ?? m.expectedSegmentKanji,
        vi: m.composition?.suggestedFullSentenceVi ?? m.expectedSegmentMeaningVi ?? '',
      })),
    });

    await conn.execute(
      `INSERT INTO grammar_analysis_profiles
       (grammar_id, rule_version, source_hash, profile_json, valid_count, conditional_count, unnatural_count, invalid_count, unknown_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         rule_version = VALUES(rule_version),
         source_hash = VALUES(source_hash),
         profile_json = VALUES(profile_json),
         valid_count = VALUES(valid_count),
         conditional_count = VALUES(conditional_count),
         unnatural_count = VALUES(unnatural_count),
         invalid_count = VALUES(invalid_count),
         unknown_count = VALUES(unknown_count)`,
      [gid, FIFTEEN_LAYER_RULE_VERSION, sourceHash, JSON.stringify(profile), validCnt, condCnt, unnaturalCnt, invalidCnt, unknownCnt]
    );

    computed++;
    totalValid += validCnt;
    totalConditional += condCnt;
    totalUnnatural += unnaturalCnt;
    totalInvalid += invalidCnt;
    totalUnknown += unknownCnt;
  }

  console.log(
    JSON.stringify(
      {
        ruleVersion: FIFTEEN_LAYER_RULE_VERSION,
        lessonsAnalyzed: Number(lessonRow?.cnt ?? 0),
        grammarsAnalyzed: grammars.length,
        vocabClassified: vocabs.length,
        profilesComputed: computed,
        profilesSkippedUnchanged: skippedCached,
        totalRuleProfilesStored: computed + skippedCached,
        counts: {
          VALID: totalValid,
          CONDITIONAL: totalConditional,
          UNNATURAL: totalUnnatural,
          INVALID: totalInvalid,
          UNKNOWN: totalUnknown,
        },
      },
      null,
      2
    )
  );

  await conn.end();
}

run().catch((err) => {
  console.error('❌ 15-Layer Audit failed:', err);
  process.exit(1);
});
