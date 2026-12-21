import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import dotenv from 'dotenv';
import mysql, { type RowDataPacket } from 'mysql2/promise';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../apps/backend/.env') });

const READINGS_ARCHIVE_PATH = path.resolve(__dirname, '../data/lesson-reading-passages-vi.json.gz');

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3307),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'sakura_japanese',
  charset: 'utf8mb4',
};

interface ReadingQuestionEntry {
  questionOrder: number;
  questionJa: string;
  questionKana: string;
  questionVi: string;
  optionsJa: string[];
  optionsKana: string[];
  optionsVi: string[];
  correctIndex: number;
  explanationVi: string;
}

interface ReadingPassageEntry {
  slug: string;
  lessonCode: string;
  passageIndex: number;
  titleJa: string;
  titleVi: string;
  textJa: string;
  readingKana: string;
  translationVi: string;
  questions: ReadingQuestionEntry[];
}

async function ensureColumns(conn: mysql.Connection) {
  const [cols] = await conn.query<RowDataPacket[]>('SHOW COLUMNS FROM reading_passage_questions');
  const names = new Set(cols.map((c) => String(c.Field)));
  if (!names.has('question_ja')) {
    await conn.query('ALTER TABLE reading_passage_questions ADD COLUMN question_ja VARCHAR(500) NULL AFTER question_order');
  }
  if (!names.has('question_kana')) {
    await conn.query('ALTER TABLE reading_passage_questions ADD COLUMN question_kana VARCHAR(500) NULL AFTER question_ja');
  }
  if (!names.has('options_ja_json')) {
    await conn.query('ALTER TABLE reading_passage_questions ADD COLUMN options_ja_json JSON NULL AFTER question_vi');
  }
  if (!names.has('options_kana_json')) {
    await conn.query('ALTER TABLE reading_passage_questions ADD COLUMN options_kana_json JSON NULL AFTER options_ja_json');
  }
}

async function main() {
  if (!fs.existsSync(READINGS_ARCHIVE_PATH)) {
    throw new Error(`Missing reading passages archive at ${READINGS_ARCHIVE_PATH}`);
  }
  const archive = JSON.parse(zlib.gunzipSync(fs.readFileSync(READINGS_ARCHIVE_PATH)).toString('utf8')) as {
    passages: ReadingPassageEntry[];
  };

  const conn = await mysql.createConnection(DB_CONFIG);
  try {
    await ensureColumns(conn);

    const [lessonRows] = await conn.query<RowDataPacket[]>(
      'SELECT l.id, l.code, l.jlpt_level_id, jl.code AS jlpt_code FROM lessons l JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id'
    );
    const lessonByCode = new Map(
      lessonRows.map((r) => [
        String(r.code),
        { id: Number(r.id), jlptLevelId: Number(r.jlpt_level_id), jlptCode: String(r.jlpt_code) },
      ])
    );

    let passagesUpserted = 0;
    let questionsInserted = 0;

    for (const p of archive.passages) {
      const lInfo = lessonByCode.get(p.lessonCode);
      if (!lInfo || !p.titleJa || !p.textJa) continue;

      await conn.execute(
        `INSERT INTO reading_passages (
           slug, jlpt_level_id, lesson_id, title_ja, title_vi, text_ja, reading_kana, translation_vi, sort_order, is_official
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE
           lesson_id = VALUES(lesson_id),
           title_ja = VALUES(title_ja),
           title_vi = VALUES(title_vi),
           text_ja = VALUES(text_ja),
           reading_kana = VALUES(reading_kana),
           translation_vi = VALUES(translation_vi),
           sort_order = VALUES(sort_order)`,
        [
          p.slug.slice(0, 96),
          lInfo.jlptLevelId,
          lInfo.id,
          p.titleJa.slice(0, 200),
          p.titleVi.slice(0, 200),
          p.textJa,
          p.readingKana,
          p.translationVi,
          p.passageIndex,
        ]
      );

      const [[pRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM reading_passages WHERE slug = ?', [p.slug.slice(0, 96)]);
      const passageId = Number(pRow.id);
      passagesUpserted++;

      await conn.execute('DELETE FROM reading_passage_questions WHERE passage_id = ?', [passageId]);
      for (let qi = 0; qi < p.questions.length; qi++) {
        const q = p.questions[qi]!;
        if (!q.questionJa || q.optionsJa.length < 2) continue;
        await conn.execute(
          `INSERT INTO reading_passage_questions (
             passage_id, question_order, question_ja, question_kana, question_vi,
             options_ja_json, options_kana_json, options_json, correct_index, explanation_vi
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            passageId,
            qi + 1,
            q.questionJa.slice(0, 500),
            (q.questionKana || q.questionJa).slice(0, 500),
            (q.questionVi || q.questionJa).slice(0, 500),
            JSON.stringify(q.optionsJa),
            JSON.stringify(q.optionsKana.length === q.optionsJa.length ? q.optionsKana : q.optionsJa),
            JSON.stringify(q.optionsVi.length === q.optionsJa.length ? q.optionsVi : q.optionsJa),
            Math.max(0, Math.min(q.optionsJa.length - 1, q.correctIndex)),
            q.explanationVi || 'Xem lại thông tin chi tiết trong đoạn văn trên.',
          ]
        );
        questionsInserted++;
      }
    }

    const [summary] = await conn.query<RowDataPacket[]>(`
      SELECT jl.code AS jlpt,
             COUNT(DISTINCT l.id) AS lessons,
             (SELECT COUNT(*) FROM reading_passages rp WHERE rp.jlpt_level_id = jl.id AND rp.is_official = 1) AS total_passages,
             MIN((SELECT COUNT(*) FROM reading_passages rp WHERE rp.lesson_id = l.id AND rp.is_official = 1)) AS min_p_per_lesson,
             (SELECT COUNT(*) FROM reading_passage_questions rq JOIN reading_passages rp ON rp.id = rq.passage_id WHERE rp.jlpt_level_id = jl.id) AS total_questions
      FROM jlpt_levels jl
      JOIN lessons l ON l.jlpt_level_id = jl.id
      GROUP BY jl.id, jl.code, jl.sort_order
      ORDER BY jl.sort_order ASC
    `);

    console.log('✅ LESSON READING PASSAGES INGESTED:', {
      passagesUpserted,
      questionsInserted,
    });
    console.table(summary);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('❌ ingestLessonReadings failed:', err);
  process.exit(1);
});
