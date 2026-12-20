import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import dotenv from 'dotenv';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import { kanaToRomaji } from '@sakura/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../apps/backend/.env') });

const LESSON_SENTENCES_ARCHIVE = path.resolve(__dirname, '../data/lesson-sentences-massive-vi.json.gz');
const WRITING_PROMPTS_ARCHIVE = path.resolve(__dirname, '../data/writing-prompts-massive.json.gz');

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3307),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'sakura_japanese',
  charset: 'utf8mb4',
};

interface LessonSentenceEntry {
  lessonCode: string;
  grammarSlug: string;
  textJa: string;
  readingKana: string;
  meaningVi: string;
  conjugatedSegmentJa: string;
  explanationVi: string;
}

function readGzJson<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(filePath)).toString('utf8')) as T;
}

function buildSentenceTokens(
  textJa: string,
  readingKana: string,
  segmentJa: string,
  grammarTitleJa: string
): Array<{
  surfaceJa: string;
  readingKana: string;
  wordTypeCode: string;
  grammaticalRoleVi: string;
  isGrammarTarget: boolean;
}> {
  const seg = (segmentJa || '').trim();
  const idx = seg ? textJa.indexOf(seg) : -1;
  if (idx === -1 || !seg) {
    return [
      {
        surfaceJa: textJa.slice(0, 120),
        readingKana: readingKana.slice(0, 160),
        wordTypeCode: 'other',
        grammaticalRoleVi: `Câu mẫu áp dụng 「${grammarTitleJa}」`,
        isGrammarTarget: true,
      },
    ];
  }
  const out = [];
  const before = textJa.slice(0, idx).trim();
  const after = textJa.slice(idx + seg.length).trim();
  if (before) {
    out.push({
      surfaceJa: before.slice(0, 120),
      readingKana: before.slice(0, 160),
      wordTypeCode: 'noun_common',
      grammaticalRoleVi: 'Bối cảnh / thành phần mở đầu',
      isGrammarTarget: false,
    });
  }
  out.push({
    surfaceJa: seg.slice(0, 120),
    readingKana: seg.slice(0, 160),
    wordTypeCode: 'grammar_target',
    grammaticalRoleVi: `Trọng tâm ngữ pháp 「${grammarTitleJa}」`,
    isGrammarTarget: true,
  });
  if (after) {
    out.push({
      surfaceJa: after.slice(0, 120),
      readingKana: after.slice(0, 160),
      wordTypeCode: 'other',
      grammaticalRoleVi: 'Vế sau hoàn chỉnh ý nghĩa',
      isGrammarTarget: false,
    });
  }
  return out;
}

async function main() {
  const conn = await mysql.createConnection(DB_CONFIG);
  try {
    const [lessonRows] = await conn.query<RowDataPacket[]>(
      'SELECT l.id, l.code, l.jlpt_level_id, jl.code AS jlpt_code FROM lessons l JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id'
    );
    const lessonByCode = new Map(
      lessonRows.map((r) => [
        String(r.code),
        { id: Number(r.id), jlptLevelId: Number(r.jlpt_level_id), jlptCode: String(r.jlpt_code) },
      ])
    );

    const [grammarRows] = await conn.query<RowDataPacket[]>(
      'SELECT g.id, g.slug, g.title_ja, g.jlpt_level_id, g.lesson_id, (SELECT id FROM grammar_patterns gp WHERE gp.grammar_id = g.id ORDER BY pattern_order ASC LIMIT 1) AS first_pattern_id FROM grammar g'
    );
    const grammarBySlug = new Map(
      grammarRows.map((r) => [
        String(r.slug),
        {
          id: Number(r.id),
          titleJa: String(r.title_ja),
          jlptLevelId: Number(r.jlpt_level_id),
          lessonId: r.lesson_id ? Number(r.lesson_id) : null,
          firstPatternId: r.first_pattern_id ? Number(r.first_pattern_id) : null,
        },
      ])
    );

    // Track current max sort_order per grammar_id in grammar_examples
    const [exOrderRows] = await conn.query<RowDataPacket[]>(
      'SELECT grammar_id, MAX(sort_order) AS max_ord FROM grammar_examples GROUP BY grammar_id'
    );
    const nextOrderByGrammar = new Map<number, number>(
      exOrderRows.map((r) => [Number(r.grammar_id), Number(r.max_ord || 0) + 1])
    );

    let writingPromptSentencesInserted = 0;
    let lessonArchiveSentencesInserted = 0;
    let grammarExamplesLinked = 0;

    // 1. Ingest curated model sentences from writing-prompts-massive.json.gz (656 sentences)
    const wpData = readGzJson<{ byGrammarSlug?: Record<string, Array<any>> }>(WRITING_PROMPTS_ARCHIVE);
    if (wpData?.byGrammarSlug) {
      for (const [slug, prompts] of Object.entries(wpData.byGrammarSlug)) {
        const gInfo = grammarBySlug.get(slug);
        if (!gInfo) continue;
        for (const p of prompts ?? []) {
          const textJa = String(p.modelAnswerJa || '').trim();
          const readingKana = String(p.modelAnswerKana || textJa).trim();
          const meaningVi = String(p.modelAnswerVi || '').trim();
          if (!textJa || !meaningVi) continue;

          const hash = crypto.createHash('sha256').update(textJa).digest('hex');
          const romaji = kanaToRomaji(readingKana);
          await conn.execute(
            `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, jlpt_level_id, lesson_id, grammar_id, is_official)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE
               lesson_id = COALESCE(VALUES(lesson_id), lesson_id),
               grammar_id = COALESCE(VALUES(grammar_id), grammar_id)`,
            [hash, textJa, readingKana, romaji, meaningVi, gInfo.jlptLevelId, gInfo.lessonId, gInfo.id]
          );
          const [[sRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM sentences WHERE canonical_hash = ?', [hash]);
          const sentenceId = Number(sRow.id);
          writingPromptSentencesInserted++;

          const ord = nextOrderByGrammar.get(gInfo.id) ?? 1;
          nextOrderByGrammar.set(gInfo.id, ord + 1);
          await conn.execute(
            `INSERT IGNORE INTO grammar_examples (grammar_id, pattern_id, sentence_id, target_vocabulary_id, conjugated_segment_ja, explanation_vi, sort_order)
             VALUES (?, ?, ?, NULL, ?, ?, ?)`,
            [
              gInfo.id,
              gInfo.firstPatternId,
              sentenceId,
              String(p.targetPatternJa || gInfo.titleJa).slice(0, 160),
              String(p.scenarioVi || p.topicVi || '').slice(0, 500),
              ord,
            ]
          );
          grammarExamplesLinked++;

          if (Array.isArray(p.tokens) && p.tokens.length > 0) {
            const [[tokCnt]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM sentence_words WHERE sentence_id = ?', [sentenceId]);
            if (Number(tokCnt.cnt) === 0) {
              for (let ti = 0; ti < p.tokens.length; ti++) {
                const tok = p.tokens[ti];
                await conn.execute(
                  `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
                   VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`,
                  [
                    sentenceId,
                    ti + 1,
                    String(tok.surfaceJa || tok.surface || '').slice(0, 120),
                    String(tok.readingKana || tok.surfaceJa || tok.surface || '').slice(0, 160),
                    String(tok.wordTypeCode || 'other').slice(0, 48),
                    String(tok.grammaticalRoleVi || '').slice(0, 200),
                    tok.isGrammarTarget ? 1 : 0,
                  ]
                );
              }
            }
          }
        }
      }
    }

    // 2. Ingest 2,750 freshly compiled lesson-tailored example sentences across all 110 lessons
    const lessonArchive = readGzJson<{ sentences?: LessonSentenceEntry[] }>(LESSON_SENTENCES_ARCHIVE);
    if (!lessonArchive?.sentences?.length) {
      throw new Error(`Missing or empty archive at ${LESSON_SENTENCES_ARCHIVE}`);
    }

    for (const entry of lessonArchive.sentences) {
      const lInfo = lessonByCode.get(entry.lessonCode);
      const gInfo = grammarBySlug.get(entry.grammarSlug);
      const jlptLevelId = lInfo?.jlptLevelId ?? gInfo?.jlptLevelId;
      const lessonId = lInfo?.id ?? gInfo?.lessonId ?? null;
      if (!jlptLevelId || !entry.textJa || !entry.meaningVi) continue;

      const hash = crypto.createHash('sha256').update(entry.textJa).digest('hex');
      const readingKana = entry.readingKana || entry.textJa;
      const romaji = kanaToRomaji(readingKana);

      await conn.execute(
        `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, jlpt_level_id, lesson_id, grammar_id, is_official)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE
           lesson_id = COALESCE(VALUES(lesson_id), lesson_id),
           grammar_id = COALESCE(VALUES(grammar_id), grammar_id),
           reading_kana = VALUES(reading_kana),
           meaning_vi = VALUES(meaning_vi)`,
        [hash, entry.textJa, readingKana, romaji, entry.meaningVi, jlptLevelId, lessonId, gInfo?.id ?? null]
      );
      const [[sRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM sentences WHERE canonical_hash = ?', [hash]);
      const sentenceId = Number(sRow.id);
      lessonArchiveSentencesInserted++;

      if (gInfo) {
        const ord = nextOrderByGrammar.get(gInfo.id) ?? 1;
        nextOrderByGrammar.set(gInfo.id, ord + 1);
        await conn.execute(
          `INSERT IGNORE INTO grammar_examples (grammar_id, pattern_id, sentence_id, target_vocabulary_id, conjugated_segment_ja, explanation_vi, sort_order)
           VALUES (?, ?, ?, NULL, ?, ?, ?)`,
          [
            gInfo.id,
            gInfo.firstPatternId,
            sentenceId,
            (entry.conjugatedSegmentJa || gInfo.titleJa).slice(0, 160),
            (entry.explanationVi || '').slice(0, 500),
            ord,
          ]
        );
        grammarExamplesLinked++;
      }

      const [[tokCnt]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM sentence_words WHERE sentence_id = ?', [sentenceId]);
      if (Number(tokCnt.cnt) === 0) {
        const tokens = buildSentenceTokens(
          entry.textJa,
          readingKana,
          entry.conjugatedSegmentJa,
          gInfo?.titleJa ?? entry.grammarSlug
        );
        for (let ti = 0; ti < tokens.length; ti++) {
          const tok = tokens[ti]!;
          await conn.execute(
            `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
             VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`,
            [
              sentenceId,
              ti + 1,
              tok.surfaceJa,
              tok.readingKana,
              tok.wordTypeCode,
              tok.grammaticalRoleVi,
              tok.isGrammarTarget ? 1 : 0,
            ]
          );
        }
      }
    }

    // 3. Sync offline_packages sentence counts & checksums (v2.6.0)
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

      const sizeBytes = vCount * 380 + kCount * 2200 + gCount * 1900 + sCount * 320;
      const checksum = crypto
        .createHash('sha256')
        .update(`sakura-offline-v2.6.0-sentences:${code}:${vCount}:${kCount}:${gCount}:${sCount}`)
        .digest('hex');

      await conn.execute(
        `UPDATE offline_packages
         SET version = '2.6.0', vocab_count = ?, kanji_count = ?, grammar_count = ?, sentence_count = ?,
             size_bytes = ?, checksum_sha256 = ?, updated_at = NOW()
         WHERE jlpt_code = ?`,
        [vCount, kCount, gCount, sCount, sizeBytes, checksum, code]
      );
    }

    // 4. Print complete verification table
    const [summary] = await conn.query<RowDataPacket[]>(`
      SELECT jl.code AS jlpt,
             COUNT(DISTINCT l.id) AS lessons,
             (SELECT COUNT(*) FROM sentences s WHERE s.jlpt_level_id = jl.id) AS total_sentences,
             MIN((SELECT COUNT(*) FROM sentences s WHERE s.lesson_id = l.id)) AS min_s_per_lesson,
             ROUND(AVG((SELECT COUNT(*) FROM sentences s WHERE s.lesson_id = l.id)), 1) AS avg_s_per_lesson,
             MAX((SELECT COUNT(*) FROM sentences s WHERE s.lesson_id = l.id)) AS max_s_per_lesson
      FROM jlpt_levels jl
      JOIN lessons l ON l.jlpt_level_id = jl.id
      GROUP BY jl.id, jl.code, jl.sort_order
      ORDER BY jl.sort_order ASC
    `);

    const [[totals]] = await conn.query<RowDataPacket[]>(`
      SELECT (SELECT COUNT(*) FROM sentences) AS total_sentences,
             (SELECT COUNT(*) FROM grammar_examples) AS total_grammar_examples,
             (SELECT COUNT(*) FROM sentences WHERE lesson_id IS NULL) AS null_lesson_sentences
    `);

    console.log('✅ MASSIVE LESSON EXAMPLE SENTENCES INGESTED:', {
      writingPromptSentencesInserted,
      lessonArchiveSentencesInserted,
      grammarExamplesLinked,
      totals,
    });
    console.table(summary);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('❌ ingestLessonSentences failed:', err);
  process.exit(1);
});
