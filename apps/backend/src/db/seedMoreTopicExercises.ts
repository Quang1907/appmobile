import type { RowDataPacket } from 'mysql2';
import { executeSql, queryRows } from './pool.js';

type LessonRow = RowDataPacket & { id: number };
type ContentRow = RowDataPacket & {
  id: number;
  japanese_text: string;
  reading: string | null;
  vietnamese_meaning: string;
  explanation: string | null;
};
type ExRow = RowDataPacket & { question: string };

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

async function main() {
  const lessons = await queryRows<LessonRow>(`SELECT id FROM learning_lessons WHERE deleted_at IS NULL`);
  let added = 0;

  for (const lesson of lessons) {
    const existing = await queryRows<ExRow>(
      `SELECT question FROM learning_exercises WHERE lesson_id = ?`,
      [lesson.id]
    );
    const existingQuestions = new Set(existing.map((e) => e.question));
    let count = existing.length;
    if (count >= 5) continue;

    const contents = await queryRows<ContentRow>(
      `SELECT id, japanese_text, reading, vietnamese_meaning, explanation
       FROM learning_contents WHERE lesson_id = ? ORDER BY display_order ASC`,
      [lesson.id]
    );
    if (contents.length < 3) continue;

    // 1. Reading-match questions (Kanji/Japanese -> Hiragana reading)
    for (const c of contents) {
      if (count >= 6) break;
      if (!c.reading || c.reading === c.japanese_text) continue;
      const qText = `Cách đọc chuẩn của 「${c.japanese_text}」 là gì?`;
      if (existingQuestions.has(qText)) continue;
      const distractors = shuffle(
        Array.from(new Set(contents.filter((x) => x.reading && x.reading !== c.reading).map((x) => x.reading!)))
      ).slice(0, 3);
      if (distractors.length < 2) continue;
      const opts = shuffle([c.reading, ...distractors]);
      await executeSql(
        `INSERT INTO learning_exercises (lesson_id, exercise_type, question, options, correct_answer, explanation, difficulty, display_order, source_status)
         VALUES (?, 'READING_MATCH', ?, ?, ?, ?, 'EASY', ?, 'VERIFIED')`,
        [
          lesson.id,
          qText,
          JSON.stringify(opts),
          c.reading,
          c.explanation || `${c.japanese_text} đọc là ${c.reading} (${c.vietnamese_meaning}).`,
          count + 1,
        ]
      );
      existingQuestions.add(qText);
      count++;
      added++;
    }

    // 2. Meaning-to-Japanese questions (Vietnamese -> Japanese)
    for (const c of contents) {
      if (count >= 6) break;
      const qText = `Từ tiếng Nhật nào có nghĩa là 「${c.vietnamese_meaning}」?`;
      if (existingQuestions.has(qText)) continue;
      const label = (x: ContentRow) => (x.reading && x.reading !== x.japanese_text ? `${x.japanese_text} (${x.reading})` : x.japanese_text);
      const correct = label(c);
      const distractors = shuffle(
        Array.from(new Set(contents.filter((x) => label(x) !== correct).map(label)))
      ).slice(0, 3);
      if (distractors.length < 2) continue;
      const opts = shuffle([correct, ...distractors]);
      await executeSql(
        `INSERT INTO learning_exercises (lesson_id, exercise_type, question, options, correct_answer, explanation, difficulty, display_order, source_status)
         VALUES (?, 'MULTIPLE_CHOICE', ?, ?, ?, ?, 'MEDIUM', ?, 'VERIFIED')`,
        [
          lesson.id,
          qText,
          JSON.stringify(opts),
          correct,
          c.explanation || `${correct} có nghĩa là "${c.vietnamese_meaning}".`,
          count + 1,
        ]
      );
      existingQuestions.add(qText);
      count++;
      added++;
    }
  }

  console.log(`✅ Added ${added} verified quiz questions across learning_lessons.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ seedMoreTopicExercises failed:', err);
  process.exit(1);
});
