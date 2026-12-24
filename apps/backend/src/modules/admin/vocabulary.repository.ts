import {
  conjugateAllForms,
  kanaToRomaji,
  type VerbGroupCode,
  type WordTypeCode,
} from '@sakura/shared';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { executeSql, pool, queryOne, queryRows } from '../../db/pool.js';
import { AppError } from '../../shared/errors/AppError.js';
import type { VocabUpsertInput } from './vocabulary.types.js';

export async function findVocabularyById(id: number) {
  return queryOne(
    `SELECT v.*, jl.code AS jlpt_code, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi,
            vg.code AS verb_group_code, vg.name_vi AS verb_group_name_vi,
            ls.lesson_number, ls.title_vi AS lesson_title_vi, tp.name_vi AS topic_name_vi
     FROM vocabulary v
     JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
     JOIN word_types wt ON wt.id = v.word_type_id
     LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
     LEFT JOIN lessons ls ON ls.id = v.lesson_id
     LEFT JOIN topics tp ON tp.id = v.topic_id
     WHERE v.id = ?`,
    [id]
  );
}

export async function findVocabularyChildren(id: number) {
  return Promise.all([
    queryRows(
      `SELECT id, sense_order, meaning_vi, meaning_en, word_type_id, jlpt_level_id, nuance_vi, example_ja, example_vi
       FROM vocabulary_senses WHERE vocabulary_id = ? ORDER BY sense_order ASC`,
      [id]
    ),
    queryRows('SELECT id, tag FROM vocabulary_tags WHERE vocabulary_id = ? ORDER BY tag ASC', [id]),
    queryRows(
      'SELECT id, form_code, form_name_vi, form_name_ja, conjugated_kanji, conjugated_kana, conjugated_romaji, rule_explanation_vi, is_irregular FROM verb_conjugations WHERE vocabulary_id = ? ORDER BY id ASC',
      [id]
    ),
    queryRows(
      `SELECT kv.kanji_id, kv.is_primary_example, k.character_ja, k.han_viet, k.meaning_vi
       FROM kanji_vocabulary kv JOIN kanji k ON k.id = kv.kanji_id
       WHERE kv.vocabulary_id = ?
       ORDER BY kv.is_primary_example DESC, k.id ASC`,
      [id]
    ),
  ]);
}

export async function findVocabularyPaginated(
  whereClause: string,
  params: unknown[],
  limit: number,
  offset: number
) {
  return Promise.all([
    queryOne(
      `SELECT COUNT(*) AS total FROM vocabulary v JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id ${whereClause}`,
      params
    ),
    queryRows(
      `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.han_viet, v.primary_meaning_vi, v.primary_meaning_en,
              v.word_type_id, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi,
              v.verb_group_id, vg.code AS verb_group_code, v.jlpt_level_id, jl.code AS jlpt_code,
              v.lesson_id, ls.lesson_number, v.topic_id, v.is_official,
              (SELECT COUNT(*) FROM vocabulary_senses vs WHERE vs.vocabulary_id = v.id) AS sense_count,
              (SELECT COUNT(*) FROM verb_conjugations vc WHERE vc.vocabulary_id = v.id) AS conj_count,
              (SELECT COUNT(*) FROM vocabulary_tags vt WHERE vt.vocabulary_id = v.id) AS tag_count
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       LEFT JOIN lessons ls ON ls.id = v.lesson_id
       ${whereClause}
       ORDER BY v.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    ),
  ]);
}

export async function vocabularyExists(id: number): Promise<boolean> {
  const row = await queryOne('SELECT id FROM vocabulary WHERE id = ?', [id]);
  return Boolean(row);
}

async function syncVocabChildren(
  conn: PoolConnection,
  vocabId: number,
  data: VocabUpsertInput,
  wordTypeCode: string,
  verbGroupCode: string | null
) {
  const senses =
    data.senses && data.senses.length > 0
      ? data.senses
      : [
          {
            senseOrder: 1,
            meaningVi: data.primaryMeaningVi,
            meaningEn: data.primaryMeaningEn || data.primaryMeaningVi,
            wordTypeId: data.wordTypeId,
            jlptLevelId: data.jlptLevelId,
            nuanceVi: null,
            exampleJa: null,
            exampleVi: null,
          },
        ];
  await conn.execute('DELETE FROM vocabulary_senses WHERE vocabulary_id = ?', [vocabId]);
  for (let i = 0; i < senses.length; i++) {
    const s = senses[i]!;
    await conn.execute(
      `INSERT INTO vocabulary_senses (vocabulary_id, sense_order, meaning_vi, meaning_en, word_type_id, jlpt_level_id, nuance_vi, example_ja, example_vi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        vocabId,
        s.senseOrder ?? i + 1,
        s.meaningVi,
        s.meaningEn || s.meaningVi,
        s.wordTypeId ?? data.wordTypeId,
        s.jlptLevelId ?? data.jlptLevelId,
        s.nuanceVi ?? null,
        s.exampleJa ?? null,
        s.exampleVi ?? null,
      ]
    );
  }

  if (data.tags !== undefined) {
    await conn.execute('DELETE FROM vocabulary_tags WHERE vocabulary_id = ?', [vocabId]);
    const uniqueTags = Array.from(new Set(data.tags.map((t) => t.trim()).filter(Boolean)));
    for (const tag of uniqueTags) {
      await conn.execute('INSERT IGNORE INTO vocabulary_tags (vocabulary_id, tag) VALUES (?, ?)', [
        vocabId,
        tag,
      ]);
    }
  }

  if (data.conjugations && data.conjugations.length > 0) {
    await conn.execute('DELETE FROM verb_conjugations WHERE vocabulary_id = ?', [vocabId]);
    for (const c of data.conjugations) {
      await conn.execute(
        `INSERT IGNORE INTO verb_conjugations (vocabulary_id, form_code, form_name_vi, form_name_ja, conjugated_kanji, conjugated_kana, conjugated_romaji, rule_explanation_vi, is_irregular)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          vocabId,
          c.formCode,
          c.formNameVi,
          c.formNameJa,
          c.conjugatedKanji,
          c.conjugatedKana,
          (c.conjugatedRomaji && c.conjugatedRomaji.trim()) || kanaToRomaji(c.conjugatedKana),
          c.ruleExplanationVi || '',
          c.isIrregular ? 1 : 0,
        ]
      );
    }
  } else if (data.autoGenerateConjugations) {
    await conn.execute('DELETE FROM verb_conjugations WHERE vocabulary_id = ?', [vocabId]);
    const isConjugatable =
      wordTypeCode.startsWith('verb_') ||
      wordTypeCode === 'noun_suru' ||
      wordTypeCode === 'adj_i' ||
      wordTypeCode === 'adj_na';
    if (isConjugatable) {
      try {
        const list = conjugateAllForms({
          kanji: data.kanji || null,
          hiragana: data.hiragana,
          wordTypeCode: wordTypeCode as WordTypeCode,
          verbGroupCode: (verbGroupCode as VerbGroupCode) ?? null,
        });
        for (const c of list) {
          await conn.execute(
            `INSERT IGNORE INTO verb_conjugations (vocabulary_id, form_code, form_name_vi, form_name_ja, conjugated_kanji, conjugated_kana, conjugated_romaji, rule_explanation_vi, is_irregular)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              vocabId,
              c.formCode,
              c.formNameVi,
              c.formNameJa,
              c.conjugatedKanji,
              c.conjugatedKana,
              c.conjugatedRomaji,
              c.ruleExplanationVi,
              c.isIrregular ? 1 : 0,
            ]
          );
        }
      } catch {
        // Non-standard lexical entry — skip auto-conjugation cleanly
      }
    }
  } else if (data.conjugations !== undefined && data.conjugations.length === 0) {
    await conn.execute('DELETE FROM verb_conjugations WHERE vocabulary_id = ?', [vocabId]);
  }

  if (data.kanjiLinks && data.kanjiLinks.length > 0) {
    await conn.execute('DELETE FROM kanji_vocabulary WHERE vocabulary_id = ?', [vocabId]);
    for (const kl of data.kanjiLinks) {
      await conn.execute(
        'INSERT IGNORE INTO kanji_vocabulary (kanji_id, vocabulary_id, is_primary_example) VALUES (?, ?, ?)',
        [kl.kanjiId, vocabId, kl.isPrimaryExample ? 1 : 0]
      );
    }
  } else if (data.kanji) {
    const chars = Array.from(
      new Set(Array.from(data.kanji).filter((c) => /[\u4e00-\u9faf\u3400-\u4dbf]/.test(c)))
    );
    await conn.execute('DELETE FROM kanji_vocabulary WHERE vocabulary_id = ?', [vocabId]);
    if (chars.length > 0) {
      const [kRows] = await conn.query<RowDataPacket[]>(
        `SELECT id FROM kanji WHERE character_ja IN (${chars.map(() => '?').join(',')})`,
        chars
      );
      for (const kr of kRows) {
        await conn.execute(
          'INSERT IGNORE INTO kanji_vocabulary (kanji_id, vocabulary_id) VALUES (?, ?)',
          [Number(kr.id), vocabId]
        );
      }
    }
  } else {
    await conn.execute('DELETE FROM kanji_vocabulary WHERE vocabulary_id = ?', [vocabId]);
  }
}

export async function insertVocabularyWithChildren(data: VocabUpsertInput): Promise<number> {
  const conn = await pool.getConnection();
  try {
    const [wtRows] = await conn.query<RowDataPacket[]>(
      'SELECT code FROM word_types WHERE id = ?',
      [data.wordTypeId]
    );
    if (!wtRows[0]) {
      throw new AppError(400, 'INVALID_WORD_TYPE', 'Loại từ không tồn tại.');
    }
    const wordTypeCode = String(wtRows[0].code);
    let verbGroupCode: string | null = null;
    if (data.verbGroupId) {
      const [vgRows] = await conn.query<RowDataPacket[]>(
        'SELECT code FROM verb_groups WHERE id = ?',
        [data.verbGroupId]
      );
      verbGroupCode = vgRows[0] ? String(vgRows[0].code) : null;
    }

    const romaji = (data.romaji && data.romaji.trim()) || kanaToRomaji(data.hiragana);
    const canonicalKey = `${data.kanji || data.hiragana}:${data.hiragana}`;
    const verbEnding = wordTypeCode.startsWith('verb_') ? data.hiragana.slice(-1) : null;

    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO vocabulary (
         canonical_key, kanji, hiragana, katakana, romaji, han_viet,
         primary_meaning_vi, primary_meaning_en, word_type_id, verb_group_id,
         transitivity, verb_ending, jlpt_level_id, lesson_id, topic_id,
         pitch_accent, frequency_rank, audio_asset_id, image_asset_id, usage_note_vi, is_official
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        canonicalKey,
        data.kanji || null,
        data.hiragana,
        data.katakana || null,
        romaji,
        data.hanViet || null,
        data.primaryMeaningVi,
        data.primaryMeaningEn || data.primaryMeaningVi,
        data.wordTypeId,
        data.verbGroupId ?? null,
        data.transitivity,
        verbEnding,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.topicId ?? null,
        data.pitchAccent || null,
        data.frequencyRank ?? null,
        data.audioAssetId ?? null,
        data.imageAssetId ?? null,
        data.usageNoteVi || null,
        data.isOfficial ? 1 : 0,
      ]
    );
    const newId = Number(result.insertId);
    await syncVocabChildren(conn, newId, data, wordTypeCode, verbGroupCode);
    await conn.commit();
    return newId;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateVocabularyWithChildren(
  id: number,
  data: VocabUpsertInput
): Promise<void> {
  const conn = await pool.getConnection();
  try {
    const [wtRows] = await conn.query<RowDataPacket[]>(
      'SELECT code FROM word_types WHERE id = ?',
      [data.wordTypeId]
    );
    if (!wtRows[0]) {
      throw new AppError(400, 'INVALID_WORD_TYPE', 'Loại từ không tồn tại.');
    }
    const wordTypeCode = String(wtRows[0].code);
    let verbGroupCode: string | null = null;
    if (data.verbGroupId) {
      const [vgRows] = await conn.query<RowDataPacket[]>(
        'SELECT code FROM verb_groups WHERE id = ?',
        [data.verbGroupId]
      );
      verbGroupCode = vgRows[0] ? String(vgRows[0].code) : null;
    }

    const romaji = (data.romaji && data.romaji.trim()) || kanaToRomaji(data.hiragana);
    const canonicalKey = `${data.kanji || data.hiragana}:${data.hiragana}`;
    const verbEnding = wordTypeCode.startsWith('verb_') ? data.hiragana.slice(-1) : null;

    await conn.beginTransaction();
    await conn.execute(
      `UPDATE vocabulary
       SET canonical_key = ?, kanji = ?, hiragana = ?, katakana = ?, romaji = ?, han_viet = ?,
           primary_meaning_vi = ?, primary_meaning_en = ?, word_type_id = ?, verb_group_id = ?,
           transitivity = ?, verb_ending = ?, jlpt_level_id = ?, lesson_id = ?, topic_id = ?,
           pitch_accent = ?, frequency_rank = ?, audio_asset_id = ?, image_asset_id = ?, usage_note_vi = ?, is_official = ?
       WHERE id = ?`,
      [
        canonicalKey,
        data.kanji || null,
        data.hiragana,
        data.katakana || null,
        romaji,
        data.hanViet || null,
        data.primaryMeaningVi,
        data.primaryMeaningEn || data.primaryMeaningVi,
        data.wordTypeId,
        data.verbGroupId ?? null,
        data.transitivity,
        verbEnding,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.topicId ?? null,
        data.pitchAccent || null,
        data.frequencyRank ?? null,
        data.audioAssetId ?? null,
        data.imageAssetId ?? null,
        data.usageNoteVi || null,
        data.isOfficial ? 1 : 0,
        id,
      ]
    );
    await syncVocabChildren(conn, id, data, wordTypeCode, verbGroupCode);
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteVocabularyById(id: number): Promise<number> {
  const result = await executeSql('DELETE FROM vocabulary WHERE id = ?', [id]);
  return result.affectedRows;
}
