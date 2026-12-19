import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mysql, { type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import { kanaToRomaji } from '@sakura/shared';
import {
  CURRICULUM_GRAMMAR_ADDITIONS,
  EXTENDED_CURRICULUM_LESSONS,
} from './datasets/grammarCurriculum.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../apps/backend/.env') });

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3307),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'sakura_japanese',
  charset: 'utf8mb4',
};

async function main() {
  const conn = await mysql.createConnection(DB_CONFIG);
  try {
    // 1. Load lookup maps
    const [jlptRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM jlpt_levels');
    const jlptIdByCode = new Map(jlptRows.map((r) => [String(r.code), Number(r.id)]));

    const [tbRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM textbooks');
    const tbIdByCode = new Map(tbRows.map((r) => [String(r.code), Number(r.id)]));

    const [wtRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM word_types');
    const wtIdByCode = new Map(wtRows.map((r) => [String(r.code), Number(r.id)]));

    const [vgRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM verb_groups');
    const vgIdByCode = new Map(vgRows.map((r) => [String(r.code), Number(r.id)]));

    const [dsRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM data_sources');
    const dsIdByCode = new Map(dsRows.map((r) => [String(r.code), Number(r.id)]));
    const curatedSourceId = dsIdByCode.get('openjlpt_vnjp') ?? dsIdByCode.get('sakura_curated') ?? 1;

    // 2. Upsert extended curriculum lessons (N4 L6..10, N3 L5..10, N2 L5..8, N1 L5..8)
    for (const ls of EXTENDED_CURRICULUM_LESSONS) {
      const tbId = tbIdByCode.get(ls.textbookCode);
      const jlptId = jlptIdByCode.get(ls.jlptCode);
      if (!tbId || !jlptId) continue;
      await conn.execute(
        `INSERT INTO lessons (textbook_id, jlpt_level_id, lesson_number, code, title_vi, title_ja, summary_vi, estimated_minutes, is_free, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           title_vi = VALUES(title_vi),
           title_ja = VALUES(title_ja),
           summary_vi = VALUES(summary_vi),
           estimated_minutes = VALUES(estimated_minutes)`,
        [
          tbId,
          jlptId,
          ls.lessonNumber,
          ls.code,
          ls.titleVi,
          ls.titleJa,
          ls.summaryVi,
          ls.estimatedMinutes,
          ls.isFree ? 1 : 0,
          ls.lessonNumber,
        ]
      );
    }

    // Sync textbooks.total_lessons to actual lesson counts
    await conn.execute(`
      UPDATE textbooks t
      SET total_lessons = (SELECT COUNT(*) FROM lessons l WHERE l.textbook_id = t.id)
    `);

    // Reload all lessons map
    const [lessonRows] = await conn.query<RowDataPacket[]>(
      `SELECT l.id, l.code, l.lesson_number, l.jlpt_level_id, jl.code AS jlpt_code
       FROM lessons l JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id
       ORDER BY jl.sort_order ASC, l.lesson_number ASC`
    );
    const lessonIdByCode = new Map(lessonRows.map((r) => [String(r.code), Number(r.id)]));
    const lessonsByJlpt = new Map<string, Array<{ id: number; code: string; lessonNumber: number }>>();
    for (const r of lessonRows) {
      const code = String(r.jlpt_code);
      const arr = lessonsByJlpt.get(code) ?? [];
      arr.push({ id: Number(r.id), code: String(r.code), lessonNumber: Number(r.lesson_number) });
      lessonsByJlpt.set(code, arr);
    }

    // 3. Upsert all new N5-N1 grammar patterns + patterns + compatibility rules + example sentences
    const [vocabLookupRows] = await conn.query<RowDataPacket[]>('SELECT id, kanji, hiragana FROM vocabulary');
    const vocabIdByText = new Map<string, number>();
    for (const v of vocabLookupRows) {
      if (v.kanji && !vocabIdByText.has(String(v.kanji))) vocabIdByText.set(String(v.kanji), Number(v.id));
      if (!vocabIdByText.has(String(v.hiragana))) vocabIdByText.set(String(v.hiragana), Number(v.id));
    }

    let grammarUpserted = 0;
    let newSentencesAdded = 0;
    for (let gi = 0; gi < CURRICULUM_GRAMMAR_ADDITIONS.length; gi++) {
      const g = CURRICULUM_GRAMMAR_ADDITIONS[gi]!;
      const jlptId = jlptIdByCode.get(g.jlptCode);
      const lessonId = lessonIdByCode.get(g.lessonCode) ?? null;
      if (!jlptId) continue;

      await conn.execute(
        `INSERT INTO grammar (
           slug, title_ja, title_romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id,
           summary_vi, detailed_explanation_vi, nuance_vi, following_clause_rule_vi, exceptions_vi, sort_order, is_official
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE
           title_ja = VALUES(title_ja),
           meaning_vi = VALUES(meaning_vi),
           lesson_id = VALUES(lesson_id),
           summary_vi = VALUES(summary_vi),
           detailed_explanation_vi = VALUES(detailed_explanation_vi),
           following_clause_rule_vi = VALUES(following_clause_rule_vi)`,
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
          100 + gi,
        ]
      );

      const [[gRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM grammar WHERE slug = ?', [g.slug]);
      const grammarId = Number(gRow.id);
      grammarUpserted++;

      await conn.execute(
        'INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id) VALUES (?, ?, ?, ?)',
        ['grammar', grammarId, curatedSourceId, g.slug]
      );

      // Patterns
      await conn.execute('DELETE FROM grammar_patterns WHERE grammar_id = ?', [grammarId]);
      let firstPatternId: number | null = null;
      for (let pi = 0; pi < g.patterns.length; pi++) {
        const p = g.patterns[pi]!;
        const [pRes] = await conn.execute<ResultSetHeader>(
          `INSERT INTO grammar_patterns (grammar_id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana, notes_vi)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [grammarId, pi + 1, p.formulaJa, p.formulaVi, p.connectorJa, p.connectorKana, p.notesVi ?? null]
        );
        if (pi === 0) firstPatternId = Number(pRes.insertId);
      }

      // Compatibility rules
      await conn.execute('DELETE FROM grammar_compatibility WHERE grammar_id = ?', [grammarId]);
      for (const r of g.compatibilityRules) {
        const wtId = wtIdByCode.get(r.wordTypeCode);
        if (!wtId) continue;
        const vgId = r.verbGroupCode ? vgIdByCode.get(r.verbGroupCode) ?? null : null;
        await conn.execute(
          `INSERT INTO grammar_compatibility (
             grammar_id, pattern_id, word_type_id, verb_group_id, required_conjugation,
             prefix_ja, suffix_ja, suffix_kana, required_tag, excluded_tag, transitivity_filter,
             following_clause_type, following_clause_hint_vi, transformation_rule_vi,
             exception_notes_vi, example_base_ja, example_transformed_ja
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            grammarId,
            firstPatternId,
            wtId,
            vgId,
            r.requiredConjugation,
            r.prefixJa ?? '',
            r.suffixJa,
            r.suffixKana,
            r.requiredTag ?? null,
            r.excludedTag ?? null,
            r.transitivityFilter ?? 'any',
            r.followingClauseType,
            r.followingClauseHintVi,
            r.transformationRuleVi,
            r.exceptionNotesVi ?? null,
            r.exampleBaseJa ?? null,
            r.exampleTransformedJa ?? null,
          ]
        );
      }

      // Example sentences + grammar_examples + sentence_words
      for (let ei = 0; ei < g.examples.length; ei++) {
        const ex = g.examples[ei]!;
        const hash = crypto.createHash('sha256').update(ex.textJa).digest('hex');
        const romaji = kanaToRomaji(ex.readingKana);

        await conn.execute(
          `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id, grammar_id, is_official)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
           ON DUPLICATE KEY UPDATE lesson_id = VALUES(lesson_id), grammar_id = VALUES(grammar_id), meaning_vi = VALUES(meaning_vi)`,
          [hash, ex.textJa, ex.readingKana, romaji, ex.meaningVi, ex.meaningEn ?? null, jlptId, lessonId, grammarId]
        );
        const [[sRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM sentences WHERE canonical_hash = ?', [hash]);
        const sentenceId = Number(sRow.id);
        newSentencesAdded++;

        const targetVocabId = vocabIdByText.get(ex.targetVocabKanjiOrKana) ?? null;
        await conn.execute(
          `INSERT INTO grammar_examples (grammar_id, pattern_id, sentence_id, target_vocabulary_id, conjugated_segment_ja, explanation_vi, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE conjugated_segment_ja = VALUES(conjugated_segment_ja), explanation_vi = VALUES(explanation_vi)`,
          [grammarId, firstPatternId, sentenceId, targetVocabId, ex.conjugatedSegmentJa, ex.explanationVi, ei + 1]
        );

        await conn.execute('DELETE FROM sentence_words WHERE sentence_id = ?', [sentenceId]);
        for (let ti = 0; ti < ex.tokens.length; ti++) {
          const tok = ex.tokens[ti]!;
          const tokVocabId = vocabIdByText.get(tok.surfaceJa.replace(/[、。]/g, '')) ?? null;
          await conn.execute(
            `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              sentenceId,
              ti + 1,
              tok.surfaceJa,
              tok.readingKana,
              tokVocabId,
              tok.wordTypeCode,
              tok.grammaticalRoleVi,
              tok.isGrammarTarget ? 1 : 0,
            ]
          );
        }
      }
    }

    // 4. Evenly & balancedly distribute N4, N3, N2, N1 vocabulary across their expanded lessons
    //    (Preserve N5's existing 20-lesson assignment so core curated lessons 1-5 and 10-20 stay 100% consistent)
    let vocabRebalanced = 0;
    for (const jlptCode of ['N4', 'N3', 'N2', 'N1'] as const) {
      const levelLessons = lessonsByJlpt.get(jlptCode) ?? [];
      const jlptId = jlptIdByCode.get(jlptCode);
      if (!jlptId || levelLessons.length === 0) continue;

      // Order by word_type_id, verb_group_id, id and round-robin assign so EVERY lesson has balanced Verbs (G1/G2/G3), Nouns, Adjectives, Adverbs!
      const [vRows] = await conn.query<RowDataPacket[]>(
        `SELECT id FROM vocabulary
         WHERE jlpt_level_id = ?
         ORDER BY word_type_id ASC, COALESCE(verb_group_id, 0) ASC, id ASC`,
        [jlptId]
      );

      // Batch update using CASE WHEN in chunks of 400 for speed
      const assignments: Array<{ id: number; lessonId: number }> = [];
      for (let i = 0; i < vRows.length; i++) {
        const targetLesson = levelLessons[i % levelLessons.length]!;
        assignments.push({ id: Number(vRows[i]!.id), lessonId: targetLesson.id });
      }

      for (let c = 0; c < assignments.length; c += 400) {
        const chunk = assignments.slice(c, c + 400);
        const cases = chunk.map(() => 'WHEN ? THEN ?').join(' ');
        const ids = chunk.map((a) => a.id);
        const params: number[] = [];
        for (const a of chunk) params.push(a.id, a.lessonId);
        params.push(...ids);
        await conn.execute(
          `UPDATE vocabulary SET lesson_id = CASE id ${cases} END WHERE id IN (${ids.map(() => '?').join(',')})`,
          params
        );
        vocabRebalanced += chunk.length;
      }
    }

    // 5. Sync sentence.lesson_id from grammar.lesson_id first, then distribute all orphan sentences across their JLPT lessons
    await conn.execute(`
      UPDATE sentences s
      JOIN grammar g ON g.id = s.grammar_id
      SET s.lesson_id = g.lesson_id
      WHERE g.lesson_id IS NOT NULL
    `);

    const [orphanSentences] = await conn.query<RowDataPacket[]>(
      `SELECT s.id, jl.code AS jlpt_code
       FROM sentences s JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
       WHERE s.lesson_id IS NULL
       ORDER BY s.id ASC`
    );
    const rrCursor = new Map<string, number>();
    for (const s of orphanSentences) {
      const jlptCode = String(s.jlpt_code);
      const list = lessonsByJlpt.get(jlptCode) ?? [];
      if (list.length === 0) continue;
      const idx = rrCursor.get(jlptCode) ?? 0;
      const target = list[idx % list.length]!;
      rrCursor.set(jlptCode, idx + 1);
      await conn.execute('UPDATE sentences SET lesson_id = ? WHERE id = ?', [target.id, Number(s.id)]);
    }

    // 6. Sync jlpt_levels target counts & offline_packages (v2.2.0)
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
      const checksum = crypto
        .createHash('sha256')
        .update(`sakura-offline-v2.2.0-lessons:${code}:${vCount}:${kCount}:${gCount}:${sCount}`)
        .digest('hex');

      await conn.execute(
        `UPDATE offline_packages
         SET version = '2.2.0', vocab_count = ?, kanji_count = ?, grammar_count = ?, sentence_count = ?,
             size_bytes = ?, checksum_sha256 = ?, updated_at = NOW()
         WHERE jlpt_code = ?`,
        [vCount, kCount, gCount, sCount, sizeBytes, checksum, code]
      );
    }

    // Print verification summary
    const [verifyLessons] = await conn.query<RowDataPacket[]>(`
      SELECT jl.code AS jlpt,
             COUNT(*) AS lessons,
             MIN((SELECT COUNT(*) FROM vocabulary v WHERE v.lesson_id = l.id)) AS min_v,
             MAX((SELECT COUNT(*) FROM vocabulary v WHERE v.lesson_id = l.id)) AS max_v,
             SUM((SELECT COUNT(*) FROM grammar g WHERE g.lesson_id = l.id)) AS total_g,
             MIN((SELECT COUNT(*) FROM grammar g WHERE g.lesson_id = l.id)) AS min_g,
             SUM((SELECT COUNT(*) FROM sentences s WHERE s.lesson_id = l.id)) AS total_s,
             MIN((SELECT COUNT(*) FROM sentences s WHERE s.lesson_id = l.id)) AS min_s
      FROM lessons l JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id
      GROUP BY jl.code, jl.sort_order
      ORDER BY jl.sort_order ASC
    `);
    const [[orphanCheck]] = await conn.query<RowDataPacket[]>(
      'SELECT (SELECT COUNT(*) FROM vocabulary WHERE lesson_id IS NULL) AS v_null, (SELECT COUNT(*) FROM grammar WHERE lesson_id IS NULL) AS g_null, (SELECT COUNT(*) FROM sentences WHERE lesson_id IS NULL) AS s_null'
    );

    console.log('✅ CURRICULUM ORGANIZED:', {
      totalLessons: lessonRows.length,
      grammarUpserted,
      newSentencesAdded,
      vocabRebalanced,
      orphanSentencesAssigned: orphanSentences.length,
      orphanCheck,
    });
    console.table(verifyLessons);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('❌ organizeCurriculumLessons failed:', err);
  process.exit(1);
});
