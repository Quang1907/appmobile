import crypto from 'node:crypto';
import {
  SENTENCE_AUDIT_VERSION,
  auditSentenceQuality,
  buildRichExampleFromExisting,
  filterCompatibleVocabulary,
  generateCommonMistakesForGrammar,
  type ConjugationFormCode,
  type GrammarCompatibilityRule,
  type GrammarContextDomain,
  type GrammarItem,
  type GrammarRichExampleItem,
  type JlptCode,
  type SentenceAuditStatus,
  type Transitivity,
  type VerbGroupCode,
  type VocabularyItem,
  type WordParentCategory,
  type WordTypeCode,
} from '@sakura/shared';
import { executeSql, queryRows } from '../db/pool.js';

const CONTEXT_ROTATION: GrammarContextDomain[] = [
  'family',
  'school',
  'office',
  'restaurant',
  'shopping',
  'hospital',
  'travel',
  'transport',
  'friends',
  'boss_keigo',
  'daily_work',
  'everyday_life',
];

// Curated anchor sentences for key clause-connector grammars (Section 3)
const CURATED_ANCHOR_EXAMPLES: Record<string, Array<{ ja: string; hira: string; vi: string; ctx: GrammarContextDomain }>> = {
  'kara-reason': [
    { ja: '雨が降っていますから、傘を持って行きます。', hira: 'あめがふっていますから、かさをもっていきます。', vi: 'Vì trời đang mưa nên tôi mang ô đi.', ctx: 'everyday_life' },
    { ja: '疲れていますから、今日は早く寝ます。', hira: 'つかれていますから、きょうははやくねます。', vi: 'Vì mệt nên hôm nay tôi đi ngủ sớm.', ctx: 'family' },
    { ja: '明日は試験がありますから、今晩勉強します。', hira: 'あしたはしけんがありますから、こんばんべんきょうします。', vi: 'Vì ngày mai có bài kiểm tra nên tối nay tôi học bài.', ctx: 'school' },
    { ja: 'このレストランはおいしいですから、いつも人が多いです。', hira: 'このレストランはおいしいですから、いつもひとがおおいです。', vi: 'Vì nhà hàng này ngon nên lúc nào cũng đông khách.', ctx: 'restaurant' },
    { ja: '電車が混んでいますから、次の電車に乗ります。', hira: 'でんしゃがこんでいますから、つぎのでんしゃにのります。', vi: 'Vì tàu điện đang đông nên tôi sẽ đi chuyến tiếp theo.', ctx: 'transport' },
    { ja: '頭が痛いですから、病院へ行って薬をもらいます。', hira: 'あたまがいたいですから、びょういんへいってくすりをもらいます。', vi: 'Vì đau đầu nên tôi đến bệnh viện lấy thuốc.', ctx: 'hospital' },
  ],
};

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

async function ensureAdditiveTables(): Promise<void> {
  await executeSql(`
    CREATE TABLE IF NOT EXISTS sentence_quality_audits (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      sentence_id INT UNSIGNED NOT NULL,
      grammar_id INT UNSIGNED NULL,
      lesson_id INT UNSIGNED NULL,
      audit_version VARCHAR(24) NOT NULL,
      source_hash CHAR(64) NOT NULL,
      audit_status ENUM('VERIFIED','NEEDS_FIX','FIXED','NEEDS_CONTEXT','INSUFFICIENT_DATA') NOT NULL,
      overall_score TINYINT UNSIGNED NOT NULL,
      criteria_json JSON NOT NULL,
      inter_clause_json JSON NOT NULL,
      issues_json JSON NOT NULL,
      required_context_vi VARCHAR(500) NULL,
      suggested_fix_ja VARCHAR(500) NULL,
      suggested_fix_vi VARCHAR(500) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_sentence_quality_sentence (sentence_id),
      KEY idx_sqa_status (audit_status),
      KEY idx_sqa_grammar (grammar_id),
      KEY idx_sqa_version (audit_version)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await executeSql(`
    CREATE TABLE IF NOT EXISTS grammar_rich_examples (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      grammar_id INT UNSIGNED NOT NULL,
      example_order SMALLINT UNSIGNED NOT NULL,
      source_sentence_id INT UNSIGNED NULL,
      sentence_ja VARCHAR(500) NOT NULL,
      sentence_hira VARCHAR(600) NOT NULL,
      meaning_vi VARCHAR(500) NOT NULL,
      grammar_sense_used VARCHAR(400) NOT NULL,
      vocab_explanation TEXT NOT NULL,
      particle_explanation TEXT NOT NULL,
      real_context VARCHAR(32) NOT NULL,
      real_context_label_vi VARCHAR(120) NOT NULL,
      naturalness_reason TEXT NOT NULL,
      audit_status ENUM('VERIFIED','NEEDS_FIX','FIXED','NEEDS_CONTEXT','INSUFFICIENT_DATA') NOT NULL DEFAULT 'VERIFIED',
      quality_score TINYINT UNSIGNED NOT NULL DEFAULT 100,
      audit_version VARCHAR(24) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_gre_grammar_order (grammar_id, example_order),
      KEY idx_gre_grammar (grammar_id),
      KEY idx_gre_context (real_context),
      KEY idx_gre_version (audit_version)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await executeSql(`
    CREATE TABLE IF NOT EXISTS grammar_common_mistakes (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      grammar_id INT UNSIGNED NOT NULL,
      mistake_order TINYINT UNSIGNED NOT NULL,
      wrong_sentence_ja VARCHAR(500) NOT NULL,
      error_category VARCHAR(32) NOT NULL,
      error_category_label_vi VARCHAR(100) NOT NULL,
      reason_vi TEXT NOT NULL,
      corrected_sentence_ja VARCHAR(500) NOT NULL,
      why_better_vi TEXT NOT NULL,
      audit_version VARCHAR(24) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_gcm_grammar_order (grammar_id, mistake_order),
      KEY idx_gcm_grammar (grammar_id),
      KEY idx_gcm_category (error_category)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function main() {
  await ensureAdditiveTables();

  // 1. Load all official grammars, patterns, rules, vocabulary, and ALL sentences
  const [grammarRows, patternRows, ruleRows, vocabRows, tagRows, sentenceRows, existingAuditRows, existingRichCounts] =
    await Promise.all([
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
      queryRows(
        `SELECT s.id, s.text_ja, s.reading_kana, s.meaning_vi, s.grammar_id, s.lesson_id,
                jl.code AS jlpt_code
         FROM sentences s
         JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
         ORDER BY s.id ASC`
      ),
      queryRows('SELECT sentence_id, audit_version, source_hash, audit_status FROM sentence_quality_audits'),
      queryRows(
        `SELECT grammar_id, COUNT(*) AS cnt, MAX(audit_version) AS ver
         FROM grammar_rich_examples
         GROUP BY grammar_id`
      ),
    ]);

  // Index helpers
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

  // Group vocabulary by wordTypeCode for fast compatible lookup (keeps runtime < 15s for 1,109 grammars!)
  const vocabSamplePoolByType = new Map<string, VocabularyItem[]>();
  for (const v of allVocab) {
    const list = vocabSamplePoolByType.get(v.wordTypeCode) ?? [];
    if (list.length < 180) {
      list.push(v);
      vocabSamplePoolByType.set(v.wordTypeCode, list);
    }
  }

  const grammarById = new Map<number, GrammarItem>();
  const grammars: GrammarItem[] = grammarRows.map((row) => {
    const g: GrammarItem = {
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
    };
    grammarById.set(g.id, g);
    return g;
  });

  const existingAuditMap = new Map<number, { version: string; hash: string; status: SentenceAuditStatus }>();
  for (const row of existingAuditRows) {
    existingAuditMap.set(Number(row.sentence_id), {
      version: String(row.audit_version),
      hash: String(row.source_hash),
      status: String(row.audit_status) as SentenceAuditStatus,
    });
  }

  // 2. Audit ALL existing sentences in `sentences` table (preserve 100% of original records)
  const auditStatusCounts: Record<SentenceAuditStatus, number> = {
    VERIFIED: 0,
    NEEDS_FIX: 0,
    FIXED: 0,
    NEEDS_CONTEXT: 0,
    INSUFFICIENT_DATA: 0,
  };
  let sentencesAudited = 0;
  let sentencesSkippedUnchanged = 0;
  let multiClauseCount = 0;
  const sentencesByGrammar = new Map<
    number,
    Array<{
      id: number;
      textJa: string;
      readingKana: string;
      meaningVi: string;
      audit: ReturnType<typeof auditSentenceQuality>;
    }>
  >();

  for (const s of sentenceRows) {
    const sid = Number(s.id);
    const gid = s.grammar_id ? Number(s.grammar_id) : null;
    const lid = s.lesson_id ? Number(s.lesson_id) : null;
    const textJa = String(s.text_ja ?? '');
    const readingKana = String(s.reading_kana ?? '');
    const meaningVi = String(s.meaning_vi ?? '');
    const g = gid ? grammarById.get(gid) : undefined;
    const sourceHash = sha256(`${SENTENCE_AUDIT_VERSION}|${textJa}|${readingKana}|${meaningVi}|${g?.titleJa ?? ''}`);

    const audit = auditSentenceQuality({
      sentenceJa: textJa,
      readingKana,
      meaningVi,
      grammarTitleJa: g?.titleJa ?? null,
      grammarMeaningVi: g?.meaningVi ?? null,
      jlptCode: String(s.jlpt_code ?? ''),
    });

    if (audit.interClause.isMultiClause) multiClauseCount += 1;
    auditStatusCounts[audit.status] += 1;

    if (gid) {
      const list = sentencesByGrammar.get(gid) ?? [];
      list.push({ id: sid, textJa, readingKana, meaningVi, audit });
      sentencesByGrammar.set(gid, list);
    }

    const prev = existingAuditMap.get(sid);
    if (prev && prev.version === SENTENCE_AUDIT_VERSION && prev.hash === sourceHash) {
      sentencesSkippedUnchanged += 1;
      continue;
    }

    await executeSql(
      `INSERT INTO sentence_quality_audits
        (sentence_id, grammar_id, lesson_id, audit_version, source_hash, audit_status, overall_score,
         criteria_json, inter_clause_json, issues_json, required_context_vi, suggested_fix_ja, suggested_fix_vi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         grammar_id = VALUES(grammar_id),
         lesson_id = VALUES(lesson_id),
         audit_version = VALUES(audit_version),
         source_hash = VALUES(source_hash),
         audit_status = VALUES(audit_status),
         overall_score = VALUES(overall_score),
         criteria_json = VALUES(criteria_json),
         inter_clause_json = VALUES(inter_clause_json),
         issues_json = VALUES(issues_json),
         required_context_vi = VALUES(required_context_vi),
         suggested_fix_ja = VALUES(suggested_fix_ja),
         suggested_fix_vi = VALUES(suggested_fix_vi)`,
      [
        sid,
        gid,
        lid,
        SENTENCE_AUDIT_VERSION,
        sourceHash,
        audit.status,
        audit.overallScore,
        JSON.stringify(audit.criteria),
        JSON.stringify(audit.interClause),
        JSON.stringify(audit.issuesVi),
        audit.requiredContextVi,
        audit.suggestedFixJa,
        audit.suggestedFixVi,
      ]
    );
    sentencesAudited += 1;
  }

  // 3. Ensure >= 10 verified 8-field rich examples AND >= 3 common mistakes for EVERY grammar
  const richCountMap = new Map<number, { cnt: number; ver: string }>();
  for (const r of existingRichCounts) {
    richCountMap.set(Number(r.grammar_id), { cnt: Number(r.cnt), ver: String(r.ver ?? '') });
  }

  let grammarsEnriched = 0;
  let grammarsSkippedRich = 0;
  let totalRichExamplesStored = 0;
  let totalMistakesStored = 0;
  let grammarsMeetingMin10 = 0;

  for (const g of grammars) {
    const existing = richCountMap.get(g.id);
    if (existing && existing.ver === SENTENCE_AUDIT_VERSION && existing.cnt >= 10) {
      grammarsSkippedRich += 1;
      totalRichExamplesStored += existing.cnt;
      grammarsMeetingMin10 += 1;
      totalMistakesStored += 3;
      continue;
    }

    const richList: GrammarRichExampleItem[] = [];
    const seenJa = new Set<string>();
    const usedContexts = new Set<GrammarContextDomain>();
    const formulaJa = g.patterns[0]?.formulaJa ?? g.titleJa;

    // 3a. Include curated anchor sentences if defined for this grammar slug
    const anchors = CURATED_ANCHOR_EXAMPLES[g.slug] ?? [];
    for (const a of anchors) {
      if (seenJa.has(a.ja)) continue;
      const audit = auditSentenceQuality({
        sentenceJa: a.ja,
        readingKana: a.hira,
        meaningVi: a.vi,
        grammarTitleJa: g.titleJa,
        grammarMeaningVi: g.meaningVi,
        jlptCode: g.jlptCode,
      });
      if (audit.status === 'VERIFIED') {
        seenJa.add(a.ja);
        usedContexts.add(a.ctx);
        richList.push(
          buildRichExampleFromExisting({
            sourceSentenceId: null,
            sentenceJa: a.ja,
            sentenceHira: a.hira,
            meaningVi: a.vi,
            grammarTitleJa: g.titleJa,
            grammarMeaningVi: g.meaningVi,
            grammarFormulaJa: formulaJa,
            audit,
            preferredContext: a.ctx,
          })
        );
      }
    }

    // 3b. Upgrade all existing VERIFIED / NEEDS_CONTEXT DB sentences for this grammar
    const dbSentences = sentencesByGrammar.get(g.id) ?? [];
    for (const s of dbSentences) {
      if (s.audit.status === 'NEEDS_FIX' || s.audit.status === 'INSUFFICIENT_DATA') continue;
      if (seenJa.has(s.textJa)) continue;
      seenJa.add(s.textJa);
      const item = buildRichExampleFromExisting({
        sourceSentenceId: s.id,
        sentenceJa: s.textJa,
        sentenceHira: s.readingKana,
        meaningVi: s.meaningVi,
        grammarTitleJa: g.titleJa,
        grammarMeaningVi: g.meaningVi,
        grammarFormulaJa: formulaJa,
        audit: s.audit,
      });
      usedContexts.add(item.realContext);
      richList.push(item);
    }

    // 3c. If fewer than 10 examples, generate diverse, semantically-coherent, 7-criterion VERIFIED examples
    if (richList.length < 10 && g.compatibilityRules.length > 0) {
      const candidateTypes = new Set(g.compatibilityRules.map((r) => r.wordTypeCode));
      const fastPool: VocabularyItem[] = [];
      for (const wt of candidateTypes) {
        const list = vocabSamplePoolByType.get(wt) ?? [];
        fastPool.push(...list);
      }

      const usedVocabKeys = new Set<string>();
      const appendFromPool = (pool: VocabularyItem[]) => {
        const matches = filterCompatibleVocabulary(g, pool);
        for (const m of matches) {
          if (richList.length >= 10) break;
          const comp = m.composition;
          if (!comp) continue;
          const ja = comp.suggestedFullSentenceJa.trim();
          const hira = comp.suggestedFullSentenceKana.trim();
          const vi = comp.suggestedFullSentenceVi.trim();
          if (!ja || seenJa.has(ja) || usedVocabKeys.has(m.vocabulary.canonicalKey)) continue;

          const audit = auditSentenceQuality({
            sentenceJa: ja,
            readingKana: hira,
            meaningVi: vi,
            grammarTitleJa: g.titleJa,
            grammarMeaningVi: g.meaningVi,
            jlptCode: g.jlptCode,
          });
          if (audit.status !== 'VERIFIED') continue;

          seenJa.add(ja);
          usedVocabKeys.add(m.vocabulary.canonicalKey);

          const nextCtx =
            CONTEXT_ROTATION.find((c) => !usedContexts.has(c)) ??
            CONTEXT_ROTATION[richList.length % CONTEXT_ROTATION.length];
          usedContexts.add(nextCtx);

          richList.push(
            buildRichExampleFromExisting({
              sourceSentenceId: null,
              sentenceJa: ja,
              sentenceHira: hira,
              meaningVi: vi,
              grammarTitleJa: g.titleJa,
              grammarMeaningVi: g.meaningVi,
              grammarFormulaJa: formulaJa,
              audit,
              preferredContext: nextCtx,
            })
          );
        }
      };

      appendFromPool(fastPool);
      // Fallback: if specialized semantic domain (time/material/etc.) still needs more examples, scan full 8,042 vocab pool
      if (richList.length < 10) {
        const fullTypePool = allVocab.filter((v) => candidateTypes.has(v.wordTypeCode));
        appendFromPool(fullTypePool);
      }
    }

    // Persist rich examples for this grammar
    for (let i = 0; i < richList.length; i += 1) {
      const ex = richList[i];
      await executeSql(
        `INSERT INTO grammar_rich_examples
          (grammar_id, example_order, source_sentence_id, sentence_ja, sentence_hira, meaning_vi,
           grammar_sense_used, vocab_explanation, particle_explanation, real_context, real_context_label_vi,
           naturalness_reason, audit_status, quality_score, audit_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           source_sentence_id = VALUES(source_sentence_id),
           sentence_ja = VALUES(sentence_ja),
           sentence_hira = VALUES(sentence_hira),
           meaning_vi = VALUES(meaning_vi),
           grammar_sense_used = VALUES(grammar_sense_used),
           vocab_explanation = VALUES(vocab_explanation),
           particle_explanation = VALUES(particle_explanation),
           real_context = VALUES(real_context),
           real_context_label_vi = VALUES(real_context_label_vi),
           naturalness_reason = VALUES(naturalness_reason),
           audit_status = VALUES(audit_status),
           quality_score = VALUES(quality_score),
           audit_version = VALUES(audit_version)`,
        [
          g.id,
          i + 1,
          ex.sourceSentenceId,
          ex.sentenceJa,
          ex.sentenceHira,
          ex.meaningVi,
          ex.grammarSenseUsed,
          ex.vocabExplanation,
          ex.particleExplanation,
          ex.realContext,
          ex.realContextLabelVi,
          ex.naturalnessReason,
          ex.auditStatus,
          ex.qualityScore,
          SENTENCE_AUDIT_VERSION,
        ]
      );
    }

    // 3d. Generate and persist >= 3 typical common mistakes for this grammar
    const mistakes = generateCommonMistakesForGrammar(g, richList[0]?.sentenceJa);
    for (let i = 0; i < mistakes.length; i += 1) {
      const m = mistakes[i];
      await executeSql(
        `INSERT INTO grammar_common_mistakes
          (grammar_id, mistake_order, wrong_sentence_ja, error_category, error_category_label_vi,
           reason_vi, corrected_sentence_ja, why_better_vi, audit_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           wrong_sentence_ja = VALUES(wrong_sentence_ja),
           error_category = VALUES(error_category),
           error_category_label_vi = VALUES(error_category_label_vi),
           reason_vi = VALUES(reason_vi),
           corrected_sentence_ja = VALUES(corrected_sentence_ja),
           why_better_vi = VALUES(why_better_vi),
           audit_version = VALUES(audit_version)`,
        [
          g.id,
          i + 1,
          m.wrongSentenceJa,
          m.errorCategory,
          m.errorCategoryLabelVi,
          m.reasonVi,
          m.correctedSentenceJa,
          m.whyBetterVi,
          SENTENCE_AUDIT_VERSION,
        ]
      );
    }

    grammarsEnriched += 1;
    totalRichExamplesStored += richList.length;
    totalMistakesStored += mistakes.length;
    if (richList.length >= 10) grammarsMeetingMin10 += 1;
  }

  console.log(
    JSON.stringify(
      {
        auditVersion: SENTENCE_AUDIT_VERSION,
        totalSentencesChecked: sentenceRows.length,
        sentencesAudited,
        sentencesSkippedUnchanged,
        multiClauseSentencesAnalyzed: multiClauseCount,
        auditStatusCounts,
        grammarsTotal: grammars.length,
        grammarsEnriched,
        grammarsSkippedRich,
        grammarsMeetingMin10,
        totalRichExamplesStored,
        totalMistakesStored,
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
