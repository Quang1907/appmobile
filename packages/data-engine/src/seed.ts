import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import {
  conjugateAllForms,
  extractKanjiChars,
  kanaToRomaji,
} from '@sakura/shared';
import { GRAMMAR_DATASET } from './datasets/grammar.js';
import { KANJI_DATASET } from './datasets/kanji.js';
import {
  DATA_SOURCES,
  JLPT_LEVELS,
  LESSONS,
  TEXTBOOKS,
  TOPICS,
  VERB_GROUPS,
  WORD_TYPES,
} from './datasets/metadata.js';
import { RADICALS } from './datasets/radicals.js';
import { VOCABULARY_DATASET } from './datasets/vocabulary.js';
import type { ParsedKanjiVgEntry } from './parsers/kanjivgParser.js';
import { validateAllDatasets } from './scripts/validateData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../apps/backend/.env') });

const KANJIVG_JSON = path.resolve(__dirname, '../data/kanjivg-strokes.json');

export async function seedDatabase(options?: {
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
}) {
  const report = await validateAllDatasets();
  if (!report.valid) {
    throw new Error(`Data validation failed before seed:\n${report.errors.join('\n')}`);
  }

  const conn = await mysql.createConnection({
    host: options?.host ?? process.env.DB_HOST ?? '127.0.0.1',
    port: options?.port ?? Number(process.env.DB_PORT ?? 3307),
    user: options?.user ?? process.env.DB_USER ?? 'root',
    password: options?.password ?? process.env.DB_PASSWORD ?? '',
    database: options?.database ?? process.env.DB_NAME ?? 'sakura_japanese',
    charset: 'utf8mb4',
    multipleStatements: true,
  });

  try {
    console.log('🌸 Starting Sakura Japanese MySQL Data Seeding...');

    // 1. Data Sources
    const sourceIdByCode = new Map<string, number>();
    for (const s of DATA_SOURCES) {
      await conn.execute(
        `INSERT INTO data_sources (code, name, source_type, license_name, license_url, source_url, version, attribution_text, is_official)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name=VALUES(name), version=VALUES(version), attribution_text=VALUES(attribution_text)`,
        [s.code, s.name, s.sourceType, s.licenseName, s.licenseUrl, s.sourceUrl, s.version, s.attributionText, s.isOfficial ? 1 : 0]
      );
      const [rows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM data_sources WHERE code = ?', [s.code]);
      sourceIdByCode.set(s.code, Number(rows[0]!.id));
    }

    // 2. JLPT Levels
    const jlptIdByCode = new Map<string, number>();
    for (const lvl of JLPT_LEVELS) {
      await conn.execute(
        `INSERT INTO jlpt_levels (code, name_vi, name_ja, description_vi, sort_order, target_vocab_count, target_kanji_count, target_grammar_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name_vi=VALUES(name_vi), description_vi=VALUES(description_vi)`,
        [lvl.code, lvl.nameVi, lvl.nameJa, lvl.descriptionVi, lvl.sortOrder, lvl.targetVocabCount, lvl.targetKanjiCount, lvl.targetGrammarCount]
      );
      const [rows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM jlpt_levels WHERE code = ?', [lvl.code]);
      jlptIdByCode.set(lvl.code, Number(rows[0]!.id));
    }

    // 3. Textbooks & Lessons & Topics
    const textbookIdByCode = new Map<string, number>();
    for (const tb of TEXTBOOKS) {
      const jlptId = jlptIdByCode.get(tb.jlptCode)!;
      await conn.execute(
        `INSERT INTO textbooks (code, title, title_ja, jlpt_level_id, description_vi, total_lessons, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE title=VALUES(title), total_lessons=VALUES(total_lessons)`,
        [tb.code, tb.title, tb.titleJa, jlptId, tb.descriptionVi, tb.totalLessons, tb.sortOrder]
      );
      const [rows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM textbooks WHERE code = ?', [tb.code]);
      textbookIdByCode.set(tb.code, Number(rows[0]!.id));
    }

    const lessonIdByCode = new Map<string, number>();
    for (let i = 0; i < LESSONS.length; i += 1) {
      const ls = LESSONS[i]!;
      await conn.execute(
        `INSERT INTO lessons (textbook_id, jlpt_level_id, lesson_number, code, title_vi, title_ja, summary_vi, estimated_minutes, is_free, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE title_vi=VALUES(title_vi), summary_vi=VALUES(summary_vi)`,
        [
          textbookIdByCode.get(ls.textbookCode)!,
          jlptIdByCode.get(ls.jlptCode)!,
          ls.lessonNumber,
          ls.code,
          ls.titleVi,
          ls.titleJa,
          ls.summaryVi,
          ls.estimatedMinutes,
          ls.isFree ? 1 : 0,
          i + 1,
        ]
      );
      const [rows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM lessons WHERE code = ?', [ls.code]);
      lessonIdByCode.set(ls.code, Number(rows[0]!.id));
    }

    const topicIdBySlug = new Map<string, number>();
    for (const t of TOPICS) {
      await conn.execute(
        `INSERT INTO topics (slug, name_vi, name_ja, icon, color_hex, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name_vi=VALUES(name_vi), color_hex=VALUES(color_hex)`,
        [t.slug, t.nameVi, t.nameJa, t.icon, t.colorHex, t.sortOrder]
      );
      const [rows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM topics WHERE slug = ?', [t.slug]);
      topicIdBySlug.set(t.slug, Number(rows[0]!.id));
    }

    // 4. Word Types & Verb Groups
    const wordTypeIdByCode = new Map<string, number>();
    for (const wt of WORD_TYPES) {
      await conn.execute(
        `INSERT INTO word_types (code, parent_category, name_vi, name_ja, color_hex, description_vi)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name_vi=VALUES(name_vi), color_hex=VALUES(color_hex)`,
        [wt.code, wt.parentCategory, wt.nameVi, wt.nameJa, wt.colorHex, wt.descriptionVi]
      );
      const [rows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM word_types WHERE code = ?', [wt.code]);
      wordTypeIdByCode.set(wt.code, Number(rows[0]!.id));
    }

    const verbGroupIdByCode = new Map<string, number>();
    for (const vg of VERB_GROUPS) {
      await conn.execute(
        `INSERT INTO verb_groups (code, group_number, name_vi, name_ja, description_vi)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name_vi=VALUES(name_vi), description_vi=VALUES(description_vi)`,
        [vg.code, vg.groupNumber, vg.nameVi, vg.nameJa, vg.descriptionVi]
      );
      const [rows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM verb_groups WHERE code = ?', [vg.code]);
      verbGroupIdByCode.set(vg.code, Number(rows[0]!.id));
    }

    // 5. Image Assets (Chibi characters & Sakura UI artwork)
    const imageSeeds = [
      { key: 'chibi_sakura_guide', category: 'chibi', title: 'Sakura-chan Guide', url: '/assets/chibi/sakura-guide.png', w: 512, h: 512 },
      { key: 'chibi_sakura_sensei', category: 'chibi', title: 'Sensei Hana Teacher', url: '/assets/chibi/sakura-sensei.png', w: 512, h: 512 },
      { key: 'chibi_sakura_cheer', category: 'chibi', title: 'Momo-chan Cheer', url: '/assets/chibi/sakura-cheer.png', w: 512, h: 512 },
      { key: 'chibi_sakura_celebrate', category: 'chibi', title: 'Yuki-hime Celebrate', url: '/assets/chibi/sakura-celebrate.png', w: 512, h: 512 },
      { key: 'sakura_splash_bg', category: 'sakura_bg', title: 'Sakura Blossom Landscape', url: '/assets/images/splash-bg.png', w: 1024, h: 1024 },
    ];
    for (const img of imageSeeds) {
      await conn.execute(
        `INSERT INTO image_assets (asset_key, category, title, url, width, height, file_size_bytes)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE url=VALUES(url)`,
        [img.key, img.category, img.title, img.url, img.w, img.h, 128000]
      );
    }

    // 6. Radicals
    const radicalIdByNum = new Map<number, number>();
    for (const r of RADICALS) {
      await conn.execute(
        `INSERT INTO radicals (radical_number, character_ja, variant_forms, name_vi, name_ja, meaning_vi, meaning_en, stroke_count, position_hint, mnemonic_vi)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name_vi=VALUES(name_vi), mnemonic_vi=VALUES(mnemonic_vi)`,
        [r.radicalNumber, r.characterJa, r.variantForms, r.nameVi, r.nameJa, r.meaningVi, r.meaningEn, r.strokeCount, r.positionHint, r.mnemonicVi]
      );
      const [rows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM radicals WHERE radical_number = ?', [r.radicalNumber]);
      const radId = Number(rows[0]!.id);
      radicalIdByNum.set(r.radicalNumber, radId);

      await conn.execute(
        `INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id, confidence_score, verified)
         VALUES ('radical', ?, ?, ?, 1.000, 1)`,
        [radId, sourceIdByCode.get('kradfile')!, `rad-${r.radicalNumber}`]
      );
    }

    // 7. Kanji + Readings + Radicals + Real KanjiVG Strokes
    const vgRaw = JSON.parse(await fs.readFile(KANJIVG_JSON, 'utf-8')) as {
      entries: Record<string, ParsedKanjiVgEntry>;
    };
    const kanjiIdByChar = new Map<string, number>();

    for (const k of KANJI_DATASET) {
      const vg = vgRaw.entries[k.characterJa];
      const unicodeHex = k.characterJa.codePointAt(0)!.toString(16).toLowerCase().padStart(5, '0');
      const strokeCount = vg ? vg.strokeCount : 1;

      const audioKey = `kanji_${unicodeHex}`;
      await conn.execute(
        `INSERT INTO audio_assets (asset_key, entity_type, text_ja, voice_name, jlpt_code)
         VALUES (?, 'kanji', ?, 'ja-JP-Nanami', ?)
         ON DUPLICATE KEY UPDATE text_ja=VALUES(text_ja)`,
        [audioKey, k.kunReadings[0]?.replace('.', '') || k.onReadings[0] || k.characterJa, k.jlptCode]
      );
      const [aRows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM audio_assets WHERE asset_key = ?', [audioKey]);
      const audioId = Number(aRows[0]!.id);

      await conn.execute(
        `INSERT INTO kanji (character_ja, unicode_hex, han_viet, meaning_vi, meaning_en, stroke_count, jlpt_level_id, grade, frequency_rank, primary_radical_id, mnemonic_vi, audio_asset_id, is_official)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE han_viet=VALUES(han_viet), meaning_vi=VALUES(meaning_vi), stroke_count=VALUES(stroke_count), mnemonic_vi=VALUES(mnemonic_vi)`,
        [
          k.characterJa,
          unicodeHex,
          k.hanViet,
          k.meaningVi,
          k.meaningEn,
          strokeCount,
          jlptIdByCode.get(k.jlptCode)!,
          k.grade,
          k.frequencyRank,
          radicalIdByNum.get(k.primaryRadicalNumber)!,
          k.mnemonicVi,
          audioId,
        ]
      );
      const [kRows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM kanji WHERE character_ja = ?', [k.characterJa]);
      const kanjiId = Number(kRows[0]!.id);
      kanjiIdByChar.set(k.characterJa, kanjiId);

      await conn.execute('UPDATE audio_assets SET entity_id = ? WHERE id = ?', [kanjiId, audioId]);

      for (const on of k.onReadings) {
        await conn.execute(
          `INSERT IGNORE INTO kanji_readings (kanji_id, reading_type, reading_kana, reading_romaji, is_common)
           VALUES (?, 'on', ?, ?, 1)`,
          [kanjiId, on, kanaToRomaji(on)]
        );
      }
      for (const kun of k.kunReadings) {
        await conn.execute(
          `INSERT IGNORE INTO kanji_readings (kanji_id, reading_type, reading_kana, reading_romaji, is_common)
           VALUES (?, 'kun', ?, ?, 1)`,
          [kanjiId, kun, kanaToRomaji(kun.replace(/[.\-]/g, ''))]
        );
      }

      for (const compNum of k.componentRadicalNumbers) {
        const radId = radicalIdByNum.get(compNum);
        if (radId) {
          await conn.execute(
            `INSERT IGNORE INTO kanji_radicals (kanji_id, radical_id, is_primary)
             VALUES (?, ?, ?)`,
            [kanjiId, radId, compNum === k.primaryRadicalNumber ? 1 : 0]
          );
        }
      }

      if (vg) {
        for (const st of vg.strokes) {
          await conn.execute(
            `INSERT INTO kanji_strokes (kanji_id, stroke_number, svg_path, stroke_type, start_x, start_y, label_x, label_y)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE svg_path=VALUES(svg_path), stroke_type=VALUES(stroke_type), start_x=VALUES(start_x), start_y=VALUES(start_y)`,
            [kanjiId, st.strokeNumber, st.svgPath, st.strokeType, st.startX, st.startY, st.labelX, st.labelY]
          );
        }
      }

      await conn.execute(
        `INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id, confidence_score, verified)
         VALUES ('kanji', ?, ?, ?, 1.000, 1), ('kanji', ?, ?, ?, 1.000, 1)`,
        [kanjiId, sourceIdByCode.get('kanjidic2')!, unicodeHex, kanjiId, sourceIdByCode.get('kanjivg')!, `kvg:${unicodeHex}`]
      );
    }

    // 8. Vocabulary + Senses + Tags + Auto-computed Conjugations + Kanji Links
    const vocabIdByDisplay = new Map<string, number>();

    for (const v of VOCABULARY_DATASET) {
      const canonicalKey = `${v.kanji ?? v.hiragana}:${v.hiragana}`;
      const romaji = kanaToRomaji(v.hiragana);
      const jlptId = jlptIdByCode.get(v.jlptCode)!;
      const lessonId = lessonIdByCode.get(v.lessonCode) ?? null;
      const topicId = topicIdBySlug.get(v.topicSlug) ?? null;
      const wordTypeId = wordTypeIdByCode.get(v.wordTypeCode)!;
      const verbGroupId = v.verbGroupCode ? verbGroupIdByCode.get(v.verbGroupCode)! : null;
      const verbEnding = v.verbGroupCode ? v.hiragana.slice(-1) : null;

      const audioKey = `vocab_${crypto.createHash('md5').update(canonicalKey).digest('hex').slice(0, 12)}`;
      await conn.execute(
        `INSERT INTO audio_assets (asset_key, entity_type, text_ja, voice_name, jlpt_code)
         VALUES (?, 'vocabulary', ?, 'ja-JP-Nanami', ?)
         ON DUPLICATE KEY UPDATE text_ja=VALUES(text_ja)`,
        [audioKey, v.kanji ?? v.hiragana, v.jlptCode]
      );
      const [aRows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM audio_assets WHERE asset_key = ?', [audioKey]);
      const audioId = Number(aRows[0]!.id);

      await conn.execute(
        `INSERT INTO vocabulary (
          canonical_key, kanji, hiragana, katakana, romaji, han_viet,
          primary_meaning_vi, primary_meaning_en, word_type_id, verb_group_id,
          transitivity, verb_ending, jlpt_level_id, lesson_id, topic_id,
          pitch_accent, audio_asset_id, usage_note_vi, is_official
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        ON DUPLICATE KEY UPDATE
          primary_meaning_vi=VALUES(primary_meaning_vi),
          primary_meaning_en=VALUES(primary_meaning_en),
          lesson_id=VALUES(lesson_id),
          usage_note_vi=VALUES(usage_note_vi)`,
        [
          canonicalKey,
          v.kanji,
          v.hiragana,
          v.katakana ?? null,
          romaji,
          v.hanViet ?? null,
          v.primaryMeaningVi,
          v.primaryMeaningEn,
          wordTypeId,
          verbGroupId,
          v.transitivity ?? 'none',
          verbEnding,
          jlptId,
          lessonId,
          topicId,
          v.pitchAccent ?? null,
          audioId,
          v.usageNoteVi ?? null,
        ]
      );
      const [vRows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM vocabulary WHERE canonical_key = ?', [canonicalKey]);
      const vocabId = Number(vRows[0]!.id);
      vocabIdByDisplay.set(v.kanji ?? v.hiragana, vocabId);
      vocabIdByDisplay.set(v.hiragana, vocabId);

      await conn.execute('UPDATE audio_assets SET entity_id = ? WHERE id = ?', [vocabId, audioId]);

      // Multi-sense entries (at least sense #1)
      const senses = v.senses && v.senses.length > 0
        ? v.senses
        : [{ meaningVi: v.primaryMeaningVi, meaningEn: v.primaryMeaningEn }];

      for (let sIdx = 0; sIdx < senses.length; sIdx += 1) {
        const s = senses[sIdx]!;
        await conn.execute(
          `INSERT INTO vocabulary_senses (vocabulary_id, sense_order, meaning_vi, meaning_en, word_type_id, jlpt_level_id, nuance_vi, example_ja, example_vi)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE meaning_vi=VALUES(meaning_vi), meaning_en=VALUES(meaning_en)`,
          [vocabId, sIdx + 1, s.meaningVi, s.meaningEn, wordTypeId, jlptId, s.nuanceVi ?? null, s.exampleJa ?? null, s.exampleVi ?? null]
        );
      }

      // Semantic tags
      for (const tag of v.tags) {
        await conn.execute(
          'INSERT IGNORE INTO vocabulary_tags (vocabulary_id, tag) VALUES (?, ?)',
          [vocabId, tag]
        );
      }

      // Auto-populate verb_conjugations using real @sakura/shared Conjugation Engine
      const conjugations = conjugateAllForms({
        id: vocabId,
        kanji: v.kanji,
        hiragana: v.hiragana,
        wordTypeCode: v.wordTypeCode,
        verbGroupCode: v.verbGroupCode ?? null,
        transitivity: v.transitivity ?? 'none',
      });
      for (const c of conjugations) {
        await conn.execute(
          `INSERT INTO verb_conjugations (vocabulary_id, form_code, form_name_vi, form_name_ja, conjugated_kanji, conjugated_kana, conjugated_romaji, rule_explanation_vi, is_irregular)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE conjugated_kanji=VALUES(conjugated_kanji), conjugated_kana=VALUES(conjugated_kana), rule_explanation_vi=VALUES(rule_explanation_vi)`,
          [vocabId, c.formCode, c.formNameVi, c.formNameJa, c.conjugatedKanji, c.conjugatedKana, c.conjugatedRomaji, c.ruleExplanationVi, c.isIrregular ? 1 : 0]
        );
      }

      // Link Kanji → Vocabulary automatically
      if (v.kanji) {
        for (const ch of extractKanjiChars(v.kanji)) {
          const kId = kanjiIdByChar.get(ch);
          if (kId) {
            await conn.execute(
              'INSERT IGNORE INTO kanji_vocabulary (kanji_id, vocabulary_id, is_primary_example) VALUES (?, ?, 1)',
              [kId, vocabId]
            );
          }
        }
      }

      // Provenance
      await conn.execute(
        `INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id, confidence_score, verified)
         VALUES ('vocabulary', ?, ?, ?, 1.000, 1), ('vocabulary', ?, ?, ?, 1.000, 1)`,
        [vocabId, sourceIdByCode.get('jmdict')!, canonicalKey, vocabId, sourceIdByCode.get('openjlpt_vnjp')!, `${v.jlptCode}:${v.hiragana}`]
      );
    }

    // 9. Grammar + Patterns + Compatibility Rules + Sentences + Sentence Words + Grammar Examples
    for (let gIdx = 0; gIdx < GRAMMAR_DATASET.length; gIdx += 1) {
      const g = GRAMMAR_DATASET[gIdx]!;
      const jlptId = jlptIdByCode.get(g.jlptCode)!;
      const lessonId = lessonIdByCode.get(g.lessonCode) ?? null;

      await conn.execute(
        `INSERT INTO grammar (
          slug, title_ja, title_romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id,
          summary_vi, detailed_explanation_vi, nuance_vi, following_clause_rule_vi, exceptions_vi, sort_order, is_official
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        ON DUPLICATE KEY UPDATE
          title_ja=VALUES(title_ja), meaning_vi=VALUES(meaning_vi),
          detailed_explanation_vi=VALUES(detailed_explanation_vi), following_clause_rule_vi=VALUES(following_clause_rule_vi)`,
        [
          g.slug,
          g.titleJa,
          g.titleRomaji,
          g.meaningVi,
          g.meaningEn,
          jlptId,
          lessonId,
          g.summaryVi,
          g.detailedExplanationVi,
          g.nuanceVi ?? null,
          g.followingClauseRuleVi,
          g.exceptionsVi ?? null,
          gIdx + 1,
        ]
      );
      const [gRows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM grammar WHERE slug = ?', [g.slug]);
      const grammarId = Number(gRows[0]!.id);

      // Patterns
      const patternIds: number[] = [];
      for (let pIdx = 0; pIdx < g.patterns.length; pIdx += 1) {
        const p = g.patterns[pIdx]!;
        await conn.execute(
          `INSERT INTO grammar_patterns (grammar_id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana, notes_vi)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE formula_ja=VALUES(formula_ja), formula_vi=VALUES(formula_vi)`,
          [grammarId, pIdx + 1, p.formulaJa, p.formulaVi, p.connectorJa, p.connectorKana, p.notesVi ?? null]
        );
        const [pRows] = await conn.execute<mysql.RowDataPacket[]>(
          'SELECT id FROM grammar_patterns WHERE grammar_id = ? AND pattern_order = ?',
          [grammarId, pIdx + 1]
        );
        patternIds.push(Number(pRows[0]!.id));
      }

      // Reset & insert compatibility rules cleanly for idempotent re-seeding
      await conn.execute('DELETE FROM grammar_compatibility WHERE grammar_id = ?', [grammarId]);
      for (const rule of g.compatibilityRules) {
        await conn.execute(
          `INSERT INTO grammar_compatibility (
            grammar_id, pattern_id, word_type_id, verb_group_id, required_conjugation,
            prefix_ja, suffix_ja, suffix_kana, required_tag, excluded_tag,
            transitivity_filter, following_clause_type, following_clause_hint_vi,
            transformation_rule_vi, exception_notes_vi, example_base_ja, example_transformed_ja
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            grammarId,
            patternIds[0] ?? null,
            wordTypeIdByCode.get(rule.wordTypeCode)!,
            rule.verbGroupCode ? verbGroupIdByCode.get(rule.verbGroupCode)! : null,
            rule.requiredConjugation,
            rule.prefixJa ?? '',
            rule.suffixJa,
            rule.suffixKana,
            rule.requiredTag ?? null,
            rule.excludedTag ?? null,
            rule.transitivityFilter ?? 'any',
            rule.followingClauseType,
            rule.followingClauseHintVi,
            rule.transformationRuleVi,
            rule.exceptionNotesVi ?? null,
            rule.exampleBaseJa ?? null,
            rule.exampleTransformedJa ?? null,
          ]
        );
      }

      // Examples + Sentences + Sentence Words
      for (let eIdx = 0; eIdx < g.examples.length; eIdx += 1) {
        const ex = g.examples[eIdx]!;
        const canonicalHash = crypto.createHash('sha256').update(ex.textJa).digest('hex');
        const audioKey = `sent_${canonicalHash.slice(0, 12)}`;

        await conn.execute(
          `INSERT INTO audio_assets (asset_key, entity_type, text_ja, voice_name, jlpt_code)
           VALUES (?, 'sentence', ?, 'ja-JP-Nanami', ?)
           ON DUPLICATE KEY UPDATE text_ja=VALUES(text_ja)`,
          [audioKey, ex.textJa, g.jlptCode]
        );
        const [aRows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM audio_assets WHERE asset_key = ?', [audioKey]);
        const audioId = Number(aRows[0]!.id);

        await conn.execute(
          `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id, grammar_id, audio_asset_id, is_official)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
           ON DUPLICATE KEY UPDATE meaning_vi=VALUES(meaning_vi), grammar_id=VALUES(grammar_id)`,
          [canonicalHash, ex.textJa, ex.readingKana, kanaToRomaji(ex.readingKana), ex.meaningVi, ex.meaningEn, jlptId, lessonId, grammarId, audioId]
        );
        const [sRows] = await conn.execute<mysql.RowDataPacket[]>('SELECT id FROM sentences WHERE canonical_hash = ?', [canonicalHash]);
        const sentenceId = Number(sRows[0]!.id);
        await conn.execute('UPDATE audio_assets SET entity_id = ? WHERE id = ?', [sentenceId, audioId]);

        await conn.execute('DELETE FROM sentence_words WHERE sentence_id = ?', [sentenceId]);
        for (let tIdx = 0; tIdx < ex.tokens.length; tIdx += 1) {
          const tk = ex.tokens[tIdx]!;
          await conn.execute(
            `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              sentenceId,
              tIdx + 1,
              tk.surfaceJa,
              tk.readingKana,
              vocabIdByDisplay.get(tk.surfaceJa) ?? null,
              tk.wordTypeCode,
              tk.grammaticalRoleVi,
              tk.isGrammarTarget ? 1 : 0,
            ]
          );
        }

        const targetVocabId = vocabIdByDisplay.get(ex.targetVocabKanjiOrKana) ?? null;
        await conn.execute(
          `INSERT INTO grammar_examples (grammar_id, pattern_id, sentence_id, target_vocabulary_id, conjugated_segment_ja, explanation_vi, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE conjugated_segment_ja=VALUES(conjugated_segment_ja), explanation_vi=VALUES(explanation_vi)`,
          [grammarId, patternIds[0] ?? null, sentenceId, targetVocabId, ex.conjugatedSegmentJa, ex.explanationVi, eIdx + 1]
        );

        await conn.execute(
          `INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id, confidence_score, verified)
           VALUES ('sentence', ?, ?, ?, 1.000, 1)`,
          [sentenceId, sourceIdByCode.get('tatoeba')!, canonicalHash.slice(0, 16)]
        );
      }

      await conn.execute(
        `INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id, confidence_score, verified)
         VALUES ('grammar', ?, ?, ?, 1.000, 1), ('grammar', ?, ?, ?, 1.000, 1)`,
        [grammarId, sourceIdByCode.get('openjlpt_vnjp')!, g.slug, grammarId, sourceIdByCode.get('sakura_curated')!, g.slug]
      );
    }

    // 10. Generate Real Quiz Questions from seeded data
    await conn.execute('DELETE FROM quiz_questions');
    const [quizVocabRows] = await conn.execute<mysql.RowDataPacket[]>(
      `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, v.jlpt_level_id, v.lesson_id, vc.conjugated_kanji, vc.form_name_vi, vc.rule_explanation_vi
       FROM vocabulary v
       JOIN verb_conjugations vc ON vc.vocabulary_id = v.id AND vc.form_code = 'ta'
       WHERE v.verb_group_id IS NOT NULL
       LIMIT 20`
    );
    for (const row of quizVocabRows) {
      const display = row.kanji ? `${row.kanji}（${row.hiragana}）` : row.hiragana;
      await conn.execute(
        `INSERT INTO quiz_questions (jlpt_level_id, lesson_id, question_type, prompt_ja, prompt_vi, options_json, correct_answer, explanation_vi, related_entity_type, related_entity_id)
         VALUES (?, ?, 'conjugation', ?, ?, NULL, ?, ?, 'vocabulary', ?)`,
        [
          row.jlpt_level_id,
          row.lesson_id,
          `「${display}」の た形 は何ですか？`,
          `Chia động từ "${display}" (${row.primary_meaning_vi}) sang ${row.form_name_vi}:`,
          row.conjugated_kanji,
          row.rule_explanation_vi,
          row.id,
        ]
      );
    }

    // 11. Compute Real Offline Packages (N5..N1) with real byte size & SHA-256 checksum
    for (const lvl of JLPT_LEVELS) {
      const jlptId = jlptIdByCode.get(lvl.code)!;
      const [vCount] = await conn.execute<mysql.RowDataPacket[]>('SELECT COUNT(*) AS c FROM vocabulary WHERE jlpt_level_id = ?', [jlptId]);
      const [kCount] = await conn.execute<mysql.RowDataPacket[]>('SELECT COUNT(*) AS c FROM kanji WHERE jlpt_level_id = ?', [jlptId]);
      const [gCount] = await conn.execute<mysql.RowDataPacket[]>('SELECT COUNT(*) AS c FROM grammar WHERE jlpt_level_id = ?', [jlptId]);
      const [sCount] = await conn.execute<mysql.RowDataPacket[]>('SELECT COUNT(*) AS c FROM sentences WHERE jlpt_level_id = ?', [jlptId]);

      const [vPayload] = await conn.execute<mysql.RowDataPacket[]>('SELECT id, canonical_key, kanji, hiragana, primary_meaning_vi FROM vocabulary WHERE jlpt_level_id = ?', [jlptId]);
      const [kPayload] = await conn.execute<mysql.RowDataPacket[]>('SELECT k.id, k.character_ja, ks.svg_path FROM kanji k LEFT JOIN kanji_strokes ks ON ks.kanji_id = k.id WHERE k.jlpt_level_id = ?', [jlptId]);
      const [gPayload] = await conn.execute<mysql.RowDataPacket[]>('SELECT id, slug, title_ja, meaning_vi FROM grammar WHERE jlpt_level_id = ?', [jlptId]);

      const serialized = JSON.stringify({ level: lvl.code, vPayload, kPayload, gPayload });
      const sizeBytes = Buffer.byteLength(serialized, 'utf-8');
      const checksum = crypto.createHash('sha256').update(serialized).digest('hex');

      await conn.execute(
        `INSERT INTO offline_packages (package_code, jlpt_code, title_vi, version, vocab_count, kanji_count, grammar_count, sentence_count, size_bytes, checksum_sha256, is_pro_only)
         VALUES (?, ?, ?, '1.0.0', ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE vocab_count=VALUES(vocab_count), kanji_count=VALUES(kanji_count), grammar_count=VALUES(grammar_count), sentence_count=VALUES(sentence_count), size_bytes=VALUES(size_bytes), checksum_sha256=VALUES(checksum_sha256)`,
        [
          `pkg_${lvl.code.toLowerCase()}`,
          lvl.code,
          `Gói học Offline JLPT ${lvl.code} (Từ vựng + KanjiVG + Ngữ pháp + Câu ví dụ)`,
          Number(vCount[0]!.c),
          Number(kCount[0]!.c),
          Number(gCount[0]!.c),
          Number(sCount[0]!.c),
          sizeBytes,
          checksum,
          lvl.code === 'N5' ? 0 : 1,
        ]
      );
    }

    // 12. Seed default Admin & Demo Learner accounts for immediate verification
    const adminHash = await bcrypt.hash('AdminSakura123!', 10);
    const userHash = await bcrypt.hash('Sakura123!', 10);

    await conn.execute(
      `INSERT INTO users (email, password_hash, display_name, role, plan, target_jlpt, xp, streak_days)
       VALUES
         ('admin@sakurajapanese.app', ?, 'Sakura Admin', 'admin', 'PRO', 'N1', 1200, 14),
         ('learner@sakurajapanese.app', ?, 'Minh Anh', 'user', 'FREE', 'N5', 180, 5)
       ON DUPLICATE KEY UPDATE display_name=VALUES(display_name)`,
      [adminHash, userHash]
    );
    const [uRows] = await conn.execute<mysql.RowDataPacket[]>(
      `SELECT id FROM users WHERE email IN ('admin@sakurajapanese.app', 'learner@sakurajapanese.app')`
    );
    for (const u of uRows) {
      await conn.execute('INSERT IGNORE INTO user_settings (user_id) VALUES (?)', [u.id]);
    }

    console.log('✅ Sakura Japanese MySQL Seeding completed successfully!');
    console.log('   Stats:', report.stats);
  } finally {
    await conn.end();
  }
}

if (process.argv[1] && process.argv[1].endsWith('seed.ts')) {
  seedDatabase().catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  });
}
