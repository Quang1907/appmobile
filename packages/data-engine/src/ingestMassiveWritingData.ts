import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import dotenv from 'dotenv';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import { kanaToRomaji } from '@sakura/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../apps/backend/.env') });

const GRAMMAR_FILES = [
  path.resolve(__dirname, '../data/expanded-grammar-75.json.gz'),
  path.resolve(__dirname, '../data/expanded-grammar-wave2-86.json.gz'),
];
const PROMPTS_FILES = [
  path.resolve(__dirname, '../data/writing-prompts-massive.json.gz'),
  path.resolve(__dirname, '../data/writing-prompts-wave2-344.json.gz'),
];

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3307),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'sakura_japanese',
  charset: 'utf8mb4',
};

const VALID_FORMS = new Set([
  'dictionary', 'masu', 'masu_stem', 'masu_negative', 'masu_past', 'masu_past_negative',
  'te', 'ta', 'nai', 'nai_stem', 'nakatta', 'naide', 'nakute', 'potential', 'volitional',
  'polite_volitional', 'imperative', 'prohibitive', 'conditional_ba', 'conditional_tara',
  'passive', 'causative', 'causative_passive', 'noun_no', 'noun_da', 'noun_dewa_nai',
  'noun_datta', 'adj_adverb', 'adj_na_modifier', 'plain_present', 'plain_past', 'plain_negative',
]);

function normalizeForm(f: string): string {
  if (VALID_FORMS.has(f)) return f;
  if (f === 'adverbial') return 'adj_adverb';
  if (f === 'noun_modifier') return 'adj_na_modifier';
  return 'dictionary';
}

function readGzJson<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(filePath)).toString('utf8')) as T;
}

async function main() {
  const conn = await mysql.createConnection(DB_CONFIG);
  try {
    const [jlptRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM jlpt_levels');
    const jlptIdByCode = new Map(jlptRows.map((r) => [String(r.code), Number(r.id)]));

    const [lessonRows] = await conn.query<RowDataPacket[]>('SELECT id, code, jlpt_level_id FROM lessons');
    const lessonIdByCode = new Map(lessonRows.map((r) => [String(r.code), Number(r.id)]));

    const [wtRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM word_types');
    const wtIdByCode = new Map(wtRows.map((r) => [String(r.code), Number(r.id)]));

    const [vgRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM verb_groups');
    const vgIdByCode = new Map(vgRows.map((r) => [String(r.code), Number(r.id)]));

    const [dsRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM data_sources');
    const dsIdByCode = new Map(dsRows.map((r) => [String(r.code), Number(r.id)]));
    const sourceId = dsIdByCode.get('openjlpt_vnjp') ?? dsIdByCode.get('sakura_curated') ?? 1;

    const [vocabRows] = await conn.query<RowDataPacket[]>('SELECT id, kanji, hiragana FROM vocabulary');
    const vocabIdByText = new Map<string, number>();
    for (const v of vocabRows) {
      if (v.kanji && !vocabIdByText.has(String(v.kanji))) vocabIdByText.set(String(v.kanji), Number(v.id));
      if (!vocabIdByText.has(String(v.hiragana))) vocabIdByText.set(String(v.hiragana), Number(v.id));
    }

    // 1. Ingest all expanded grammar archives (Wave 1 + Wave 2 -> 250 total N5–N1 grammar structures!)
    const mergedBySlug: Record<string, any> = {};
    for (const file of GRAMMAR_FILES) {
      const gData = readGzJson<{ bySlug?: Record<string, any> }>(file);
      if (gData?.bySlug) Object.assign(mergedBySlug, gData.bySlug);
    }
    let grammarInserted = 0;
    let patternsInserted = 0;
    let compatInserted = 0;
    let grammarExamplesInserted = 0;

    if (Object.keys(mergedBySlug).length > 0) {
      const entries = Object.values(mergedBySlug);
      for (let i = 0; i < entries.length; i++) {
        const g = entries[i];
        const jlptId = jlptIdByCode.get(String(g.jlptCode || 'N5').toUpperCase()) ?? 1;
        const lessonId = lessonIdByCode.get(String(g.lessonCode || '')) ?? null;
        if (!g.slug || !g.titleJa || !g.meaningVi) continue;

        const cleanSlug = String(g.slug).slice(0, 96);
        await conn.execute(
          `INSERT INTO grammar (
             slug, title_ja, title_romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id,
             summary_vi, detailed_explanation_vi, nuance_vi, following_clause_rule_vi, exceptions_vi, sort_order, is_official
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
           ON DUPLICATE KEY UPDATE
             title_ja = VALUES(title_ja),
             meaning_vi = VALUES(meaning_vi),
             lesson_id = COALESCE(VALUES(lesson_id), lesson_id),
             summary_vi = VALUES(summary_vi),
             detailed_explanation_vi = VALUES(detailed_explanation_vi),
             nuance_vi = VALUES(nuance_vi),
             following_clause_rule_vi = VALUES(following_clause_rule_vi),
             exceptions_vi = VALUES(exceptions_vi)`,
          [
            cleanSlug,
            String(g.titleJa).slice(0, 200),
            String(g.titleRomaji || cleanSlug).slice(0, 200),
            String(g.meaningVi).slice(0, 300),
            String(g.meaningEn || g.meaningVi).slice(0, 300),
            jlptId,
            lessonId,
            String(g.summaryVi || g.meaningVi),
            String(g.detailedExplanationVi || g.summaryVi || g.meaningVi),
            g.nuanceVi ? String(g.nuanceVi) : null,
            String(g.followingClauseRuleVi || 'Kết thúc câu tự nhiên.'),
            g.exceptionsVi ? String(g.exceptionsVi) : null,
            200 + i,
          ]
        );
        const [[gRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM grammar WHERE slug = ?', [cleanSlug]);
        if (!gRow) continue;
        const grammarId = Number(gRow.id);
        grammarInserted++;

        await conn.execute(
          'INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id) VALUES (?, ?, ?, ?)',
          ['grammar', grammarId, sourceId, cleanSlug]
        );

        // Insert patterns
        let firstPatternId: number | null = null;
        const patterns = Array.isArray(g.patterns) ? g.patterns : [];
        for (let pi = 0; pi < patterns.length; pi++) {
          const pat = patterns[pi];
          if (!pat?.formulaJa) continue;
          await conn.execute(
            `INSERT INTO grammar_patterns (grammar_id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana, notes_vi)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               formula_ja = VALUES(formula_ja),
               formula_vi = VALUES(formula_vi),
               connector_ja = VALUES(connector_ja),
               connector_kana = VALUES(connector_kana)`,
            [
              grammarId,
              pi + 1,
              String(pat.formulaJa).slice(0, 200),
              String(pat.formulaVi || pat.formulaJa).slice(0, 255),
              String(pat.connectorJa || g.titleJa).slice(0, 80),
              String(pat.connectorKana || pat.connectorJa || g.titleJa).slice(0, 80),
              pat.notesVi ? String(pat.notesVi).slice(0, 500) : null,
            ]
          );
          if (pi === 0) {
            const [[pRow]] = await conn.query<RowDataPacket[]>(
              'SELECT id FROM grammar_patterns WHERE grammar_id = ? AND pattern_order = 1',
              [grammarId]
            );
            if (pRow) firstPatternId = Number(pRow.id);
          }
          patternsInserted++;
        }

        // Insert compatibility rules (only if this grammar has 0 rules so re-running is 100% idempotent)
        const [[existingCompat]] = await conn.query<RowDataPacket[]>(
          'SELECT COUNT(*) AS cnt FROM grammar_compatibility WHERE grammar_id = ?',
          [grammarId]
        );
        const rules = Array.isArray(g.compatibilityRules) ? g.compatibilityRules : [];
        if (Number(existingCompat.cnt) === 0) {
          for (const rule of rules) {
            const wtId = wtIdByCode.get(String(rule.wordTypeCode || ''));
            if (!wtId) continue;
            const vgId = rule.verbGroupCode ? vgIdByCode.get(String(rule.verbGroupCode)) ?? null : null;
            await conn.execute(
              `INSERT INTO grammar_compatibility (
                 grammar_id, pattern_id, word_type_id, verb_group_id, required_conjugation,
                 prefix_ja, suffix_ja, suffix_kana, following_clause_type,
                 following_clause_hint_vi, transformation_rule_vi, example_base_ja, example_transformed_ja
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                grammarId,
                firstPatternId,
                wtId,
                vgId,
                normalizeForm(String(rule.requiredConjugation || 'dictionary')),
                String(rule.prefixJa || '').slice(0, 40),
                String(rule.suffixJa || '').slice(0, 80),
                String(rule.suffixKana || rule.suffixJa || '').slice(0, 80),
                String(rule.followingClauseType || 'action_clause').slice(0, 64),
                String(rule.followingClauseHintVi || g.followingClauseRuleVi || 'Mệnh đề tiếp theo').slice(0, 300),
                String(rule.transformationRuleVi || 'Chia đúng thể trước khi nối ngữ pháp.').slice(0, 400),
                rule.exampleBaseJa ? String(rule.exampleBaseJa).slice(0, 80) : null,
                rule.exampleTransformedJa ? String(rule.exampleTransformedJa).slice(0, 120) : null,
              ]
            );
            compatInserted++;
          }
        }

        // Insert tokenized grammar examples into sentences + sentence_words + grammar_examples
        const examples = Array.isArray(g.examples) ? g.examples : [];
        for (let ei = 0; ei < examples.length; ei++) {
          const ex = examples[ei];
          if (!ex?.textJa || !ex?.meaningVi) continue;
          const textJa = String(ex.textJa).slice(0, 500);
          const readingKana = String(ex.readingKana || textJa).slice(0, 600);
          const romaji = kanaToRomaji(readingKana).slice(0, 600);
          const hash = crypto.createHash('sha256').update(textJa).digest('hex');

          await conn.execute(
            `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id, grammar_id, is_official)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE lesson_id = COALESCE(VALUES(lesson_id), lesson_id), grammar_id = COALESCE(VALUES(grammar_id), grammar_id)`,
            [
              hash,
              textJa,
              readingKana,
              romaji,
              String(ex.meaningVi).slice(0, 500),
              ex.meaningEn ? String(ex.meaningEn).slice(0, 500) : null,
              jlptId,
              lessonId,
              grammarId,
            ]
          );
          const [[sRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM sentences WHERE canonical_hash = ?', [hash]);
          if (!sRow) continue;
          const sentenceId = Number(sRow.id);

          await conn.execute(
            `INSERT IGNORE INTO grammar_examples (grammar_id, pattern_id, sentence_id, conjugated_segment_ja, explanation_vi, sort_order)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              grammarId,
              firstPatternId,
              sentenceId,
              String(ex.conjugatedSegmentJa || g.titleJa).slice(0, 120),
              String(ex.explanationVi || ex.meaningVi),
              ei + 1,
            ]
          );
          grammarExamplesInserted++;

          if (Array.isArray(ex.tokens) && ex.tokens.length >= 2) {
            const [[tokCnt]] = await conn.query<RowDataPacket[]>(
              'SELECT COUNT(*) AS cnt FROM sentence_words WHERE sentence_id = ?',
              [sentenceId]
            );
            if (Number(tokCnt.cnt) === 0) {
              for (let ti = 0; ti < ex.tokens.length; ti++) {
                const t = ex.tokens[ti];
                if (!t?.surfaceJa) continue;
                const cleanSurf = String(t.surfaceJa).replace(/[、。]/g, '');
                await conn.execute(
                  `INSERT IGNORE INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                  [
                    sentenceId,
                    ti + 1,
                    String(t.surfaceJa).slice(0, 80),
                    String(t.readingKana || t.surfaceJa).slice(0, 80),
                    vocabIdByText.get(cleanSurf) ?? null,
                    String(t.wordTypeCode || 'noun_common').slice(0, 48),
                    String(t.grammaticalRoleVi || 'Thành phần câu').slice(0, 150),
                    t.isGrammarTarget ? 1 : 0,
                  ]
                );
              }
            }
          }
        }
      }
    }

    // Reload grammar map (slug -> { id, jlpt_level_id, lesson_id })
    const [allGrammarRows] = await conn.query<RowDataPacket[]>(
      'SELECT id, slug, jlpt_level_id, lesson_id FROM grammar'
    );
    const grammarMetaBySlug = new Map(
      allGrammarRows.map((r) => [
        String(r.slug),
        { id: Number(r.id), jlptLevelId: Number(r.jlpt_level_id), lessonId: r.lesson_id ? Number(r.lesson_id) : null },
      ])
    );

    // 2. Ingest massive writing_prompts across all archives (Wave 1 + Wave 2 -> 1,000+ prompts!)
    const mergedPromptsByGrammar: Record<string, any[]> = {};
    for (const file of PROMPTS_FILES) {
      const pData = readGzJson<{ byGrammarSlug?: Record<string, any[]> }>(file);
      if (pData?.byGrammarSlug) {
        for (const [gSlug, list] of Object.entries(pData.byGrammarSlug)) {
          const arr = mergedPromptsByGrammar[gSlug] ?? [];
          for (const item of Array.isArray(list) ? list : []) {
            if (!arr.some((x) => x.slug === item.slug)) arr.push(item);
          }
          mergedPromptsByGrammar[gSlug] = arr;
        }
      }
    }
    let promptsInserted = 0;
    let promptSentencesInserted = 0;

    if (Object.keys(mergedPromptsByGrammar).length > 0) {
      for (const [gSlug, list] of Object.entries(mergedPromptsByGrammar)) {
        const gMeta = grammarMetaBySlug.get(gSlug);
        for (let idx = 0; idx < (Array.isArray(list) ? list.length : 0); idx++) {
          const p = list[idx];
          if (!p?.topicVi || !p?.modelAnswerJa) continue;
          const slug = String(p.slug || `${gSlug}-w${idx + 1}`).slice(0, 120);
          const jlptLevelId = gMeta?.jlptLevelId ?? jlptIdByCode.get(String(p.jlptCode || 'N5').toUpperCase()) ?? 1;
          const lessonId = gMeta?.lessonId ?? null;
          const grammarId = gMeta?.id ?? null;

          const modelJa = String(p.modelAnswerJa).slice(0, 500);
          const modelKana = String(p.modelAnswerKana || modelJa).slice(0, 600);
          const modelVi = String(p.modelAnswerVi || '').slice(0, 500);

          await conn.execute(
            `INSERT INTO writing_prompts (
               slug, jlpt_level_id, lesson_id, grammar_id, category, difficulty,
               topic_vi, scenario_vi, target_pattern_ja, formula_ja, hint_starter_ja,
               suggested_vocab_json, model_answer_ja, model_answer_kana, model_answer_vi,
               common_mistake_ja, mistake_explanation_vi, is_official
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE
               lesson_id = COALESCE(VALUES(lesson_id), lesson_id),
               grammar_id = COALESCE(VALUES(grammar_id), grammar_id),
               topic_vi = VALUES(topic_vi),
               scenario_vi = VALUES(scenario_vi),
               formula_ja = VALUES(formula_ja),
               hint_starter_ja = VALUES(hint_starter_ja),
               suggested_vocab_json = VALUES(suggested_vocab_json),
               model_answer_ja = VALUES(model_answer_ja),
               model_answer_kana = VALUES(model_answer_kana),
               model_answer_vi = VALUES(model_answer_vi),
               common_mistake_ja = VALUES(common_mistake_ja),
               mistake_explanation_vi = VALUES(mistake_explanation_vi)`,
            [
              slug,
              jlptLevelId,
              lessonId,
              grammarId,
              String(p.category || 'daily_life').slice(0, 48),
              Math.min(3, Math.max(1, Number(p.difficulty) || 1)),
              String(p.topicVi).slice(0, 500),
              p.scenarioVi ? String(p.scenarioVi) : null,
              String(p.targetPatternJa || '').slice(0, 160),
              String(p.formulaJa || '').slice(0, 220),
              String(p.hintStarterJa || '').slice(0, 300),
              JSON.stringify(Array.isArray(p.suggestedVocab) ? p.suggestedVocab : []),
              modelJa,
              modelKana,
              modelVi,
              p.commonMistakeJa ? String(p.commonMistakeJa).slice(0, 300) : null,
              p.mistakeExplanationVi ? String(p.mistakeExplanationVi).slice(0, 500) : null,
            ]
          );
          promptsInserted++;

          // Dual-ingest model answer into sentences + sentence_words for Sentence Builder / Listening / Reading
          const hash = crypto.createHash('sha256').update(modelJa).digest('hex');
          const romaji = kanaToRomaji(modelKana).slice(0, 600);
          await conn.execute(
            `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, jlpt_level_id, lesson_id, grammar_id, is_official)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE lesson_id = COALESCE(VALUES(lesson_id), lesson_id), grammar_id = COALESCE(VALUES(grammar_id), grammar_id)`,
            [hash, modelJa, modelKana, romaji, modelVi, jlptLevelId, lessonId, grammarId]
          );
          const [[sRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM sentences WHERE canonical_hash = ?', [hash]);
          if (sRow && Array.isArray(p.tokens) && p.tokens.length >= 2) {
            const sentenceId = Number(sRow.id);
            const [[tokCnt]] = await conn.query<RowDataPacket[]>(
              'SELECT COUNT(*) AS cnt FROM sentence_words WHERE sentence_id = ?',
              [sentenceId]
            );
            if (Number(tokCnt.cnt) === 0) {
              for (let ti = 0; ti < p.tokens.length; ti++) {
                const t = p.tokens[ti];
                if (!t?.surfaceJa) continue;
                const cleanSurf = String(t.surfaceJa).replace(/[、。]/g, '');
                await conn.execute(
                  `INSERT IGNORE INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                  [
                    sentenceId,
                    ti + 1,
                    String(t.surfaceJa).slice(0, 80),
                    String(t.readingKana || t.surfaceJa).slice(0, 80),
                    vocabIdByText.get(cleanSurf) ?? null,
                    String(t.wordTypeCode || 'noun_common').slice(0, 48),
                    String(t.grammaticalRoleVi || 'Thành phần câu').slice(0, 150),
                    t.isGrammarTarget ? 1 : 0,
                  ]
                );
              }
              promptSentencesInserted++;
            }
          }
        }
      }
    }

    // 3. Sync jlpt_levels & offline_packages (v2.3.0)
    const [levels] = await conn.query<RowDataPacket[]>('SELECT id, code FROM jlpt_levels ORDER BY sort_order ASC');
    for (const lv of levels) {
      const levelId = Number(lv.id);
      const code = String(lv.code);
      const [[vRow]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM vocabulary WHERE jlpt_level_id = ? AND is_official = 1', [levelId]);
      const [[kRow]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM kanji WHERE jlpt_level_id = ? AND is_official = 1', [levelId]);
      const [[gRow]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM grammar WHERE jlpt_level_id = ? AND is_official = 1', [levelId]);
      const [[sRow]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM sentences WHERE jlpt_level_id = ? AND is_official = 1', [levelId]);
      const vCount = Number(vRow.cnt);
      const kCount = Number(kRow.cnt);
      const gCount = Number(gRow.cnt);
      const sCount = Number(sRow.cnt);
      await conn.execute(
        'UPDATE jlpt_levels SET target_vocab_count = ?, target_kanji_count = ?, target_grammar_count = ? WHERE id = ?',
        [vCount, kCount, gCount, levelId]
      );
      const sizeBytes = vCount * 380 + kCount * 2200 + gCount * 1600 + sCount * 280;
      const checksum = crypto.createHash('sha256').update(`sakura-offline-v2.3.0-writing:${code}:${vCount}:${kCount}:${gCount}:${sCount}`).digest('hex');
      await conn.execute(
        `UPDATE offline_packages SET version = '2.3.0', vocab_count = ?, kanji_count = ?, grammar_count = ?, sentence_count = ?, size_bytes = ?, checksum_sha256 = ?, updated_at = NOW() WHERE jlpt_code = ?`,
        [vCount, kCount, gCount, sCount, sizeBytes, checksum, code]
      );
    }

    const [[summary]] = await conn.query<RowDataPacket[]>(`
      SELECT
        (SELECT COUNT(*) FROM grammar) AS total_grammar,
        (SELECT COUNT(*) FROM grammar_patterns) AS total_patterns,
        (SELECT COUNT(*) FROM grammar_compatibility) AS total_compat_rules,
        (SELECT COUNT(*) FROM grammar_examples) AS total_grammar_examples,
        (SELECT COUNT(*) FROM writing_prompts) AS total_writing_prompts,
        (SELECT COUNT(*) FROM sentences) AS total_sentences,
        (SELECT COUNT(DISTINCT sentence_id) FROM sentence_words) AS tokenized_sentences
    `);

    console.log('✅ MASSIVE WRITING & GRAMMAR DATA INGESTED:', {
      grammarInserted,
      patternsInserted,
      compatInserted,
      grammarExamplesInserted,
      promptsInserted,
      promptSentencesInserted,
      dbTotals: summary,
    });
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('❌ ingestMassiveWritingData failed:', err);
  process.exit(1);
});
