import { kanaToRomaji, parseSvgPathToPoints } from '@sakura/shared';
import type { PoolConnection, ResultSetHeader } from 'mysql2/promise';
import { executeSql, pool, queryOne, queryRows } from '../../db/pool.js';
import type { KanjiUpsertInput, RadicalUpsertInput } from './kanji.types.js';

export async function findKanjiById(id: number) {
  return queryOne(
    `SELECT k.*, jl.code AS jlpt_code, r.character_ja AS primary_radical_char, r.name_vi AS primary_radical_name_vi
     FROM kanji k
     JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
     LEFT JOIN radicals r ON r.id = k.primary_radical_id
     WHERE k.id = ?`,
    [id]
  );
}

export async function findKanjiChildren(id: number) {
  return Promise.all([
    queryRows(
      'SELECT id, reading_type, reading_kana, reading_romaji, is_common FROM kanji_readings WHERE kanji_id = ? ORDER BY reading_type ASC, id ASC',
      [id]
    ),
    queryRows(
      `SELECT kr.radical_id, kr.is_primary, kr.position, r.radical_number, r.character_ja, r.name_vi, r.meaning_vi
       FROM kanji_radicals kr JOIN radicals r ON r.id = kr.radical_id
       WHERE kr.kanji_id = ? ORDER BY kr.is_primary DESC, r.radical_number ASC`,
      [id]
    ),
    queryRows(
      'SELECT id, stroke_number, svg_path, stroke_type, start_x, start_y, label_x, label_y FROM kanji_strokes WHERE kanji_id = ? ORDER BY stroke_number ASC',
      [id]
    ),
    queryRows(
      `SELECT kv.vocabulary_id, kv.is_primary_example, v.kanji, v.hiragana, v.primary_meaning_vi
       FROM kanji_vocabulary kv JOIN vocabulary v ON v.id = kv.vocabulary_id
       WHERE kv.kanji_id = ?
       ORDER BY kv.is_primary_example DESC, v.id ASC`,
      [id]
    ),
  ]);
}

export async function findKanjiPaginated(
  whereClause: string,
  params: unknown[],
  limit: number,
  offset: number
) {
  return Promise.all([
    queryOne(
      `SELECT COUNT(*) AS total FROM kanji k JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id ${whereClause}`,
      params
    ),
    queryRows(
      `SELECT k.id, k.character_ja, k.unicode_hex, k.han_viet, k.meaning_vi, k.meaning_en, k.stroke_count,
              k.jlpt_level_id, jl.code AS jlpt_code, k.primary_radical_id, r.name_vi AS primary_radical_name_vi,
              k.is_official,
              (SELECT COUNT(*) FROM kanji_strokes ks WHERE ks.kanji_id = k.id) AS svg_stroke_count,
              (SELECT COUNT(*) FROM kanji_readings kr WHERE kr.kanji_id = k.id) AS reading_count
       FROM kanji k
       JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
       LEFT JOIN radicals r ON r.id = k.primary_radical_id
       ${whereClause}
       ORDER BY k.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    ),
  ]);
}

export async function kanjiExists(id: number): Promise<boolean> {
  const row = await queryOne('SELECT id FROM kanji WHERE id = ?', [id]);
  return Boolean(row);
}

async function syncKanjiChildren(conn: PoolConnection, kanjiId: number, data: KanjiUpsertInput) {
  if (data.readings !== undefined) {
    await conn.execute('DELETE FROM kanji_readings WHERE kanji_id = ?', [kanjiId]);
    for (const r of data.readings) {
      const romaji =
        (r.readingRomaji && r.readingRomaji.trim()) ||
        kanaToRomaji(r.readingKana.replace(/\./g, ''));
      await conn.execute(
        'INSERT IGNORE INTO kanji_readings (kanji_id, reading_type, reading_kana, reading_romaji, is_common) VALUES (?, ?, ?, ?, ?)',
        [kanjiId, r.readingType, r.readingKana, romaji, r.isCommon ? 1 : 0]
      );
    }
  }

  if (data.radicals !== undefined) {
    await conn.execute('DELETE FROM kanji_radicals WHERE kanji_id = ?', [kanjiId]);
    for (const rad of data.radicals) {
      await conn.execute(
        'INSERT IGNORE INTO kanji_radicals (kanji_id, radical_id, is_primary, position) VALUES (?, ?, ?, ?)',
        [kanjiId, rad.radicalId, rad.isPrimary ? 1 : 0, rad.position ?? null]
      );
    }
  } else if (data.primaryRadicalId) {
    await conn.execute(
      'INSERT IGNORE INTO kanji_radicals (kanji_id, radical_id, is_primary) VALUES (?, ?, 1)',
      [kanjiId, data.primaryRadicalId]
    );
  }

  if (data.strokes !== undefined) {
    await conn.execute('DELETE FROM kanji_strokes WHERE kanji_id = ?', [kanjiId]);
    for (const s of data.strokes) {
      let startX: number | null = s.startX ?? null;
      let startY: number | null = s.startY ?? null;
      if (startX === null || startY === null) {
        try {
          const pts = parseSvgPathToPoints(s.svgPath, 8);
          if (pts.length > 0) {
            if (startX === null) startX = Number(pts[0]!.x.toFixed(2));
            if (startY === null) startY = Number(pts[0]!.y.toFixed(2));
          }
        } catch {
          // leave coordinates null if custom SVG syntax
        }
      }
      const labelX = s.labelX ?? startX;
      const labelY = s.labelY ?? startY;
      await conn.execute(
        `INSERT INTO kanji_strokes (kanji_id, stroke_number, svg_path, stroke_type, start_x, start_y, label_x, label_y)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [kanjiId, s.strokeNumber, s.svgPath, s.strokeType ?? null, startX, startY, labelX, labelY]
      );
    }
  }

  if (data.compoundVocabulary !== undefined) {
    await conn.execute('DELETE FROM kanji_vocabulary WHERE kanji_id = ?', [kanjiId]);
    for (const cv of data.compoundVocabulary) {
      await conn.execute(
        'INSERT IGNORE INTO kanji_vocabulary (kanji_id, vocabulary_id, is_primary_example) VALUES (?, ?, ?)',
        [kanjiId, cv.vocabularyId, cv.isPrimaryExample ? 1 : 0]
      );
    }
  }
}

export async function insertKanjiWithChildren(
  data: KanjiUpsertInput,
  unicodeHex: string
): Promise<number> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO kanji (character_ja, unicode_hex, han_viet, meaning_vi, meaning_en, stroke_count, jlpt_level_id, grade, frequency_rank, primary_radical_id, audio_asset_id, mnemonic_vi, is_official)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.characterJa,
        unicodeHex,
        data.hanViet.toUpperCase(),
        data.meaningVi,
        data.meaningEn || data.meaningVi,
        data.strokeCount,
        data.jlptLevelId,
        data.grade ?? null,
        data.frequencyRank ?? null,
        data.primaryRadicalId ?? null,
        data.audioAssetId ?? null,
        data.mnemonicVi ?? null,
        data.isOfficial ? 1 : 0,
      ]
    );
    const newId = Number(result.insertId);
    await syncKanjiChildren(conn, newId, data);
    await conn.commit();
    return newId;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateKanjiWithChildren(
  id: number,
  data: KanjiUpsertInput,
  unicodeHex: string
): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `UPDATE kanji
       SET character_ja = ?, unicode_hex = ?, han_viet = ?, meaning_vi = ?, meaning_en = ?,
           stroke_count = ?, jlpt_level_id = ?, grade = ?, frequency_rank = ?,
           primary_radical_id = ?, audio_asset_id = ?, mnemonic_vi = ?, is_official = ?
       WHERE id = ?`,
      [
        data.characterJa,
        unicodeHex,
        data.hanViet.toUpperCase(),
        data.meaningVi,
        data.meaningEn || data.meaningVi,
        data.strokeCount,
        data.jlptLevelId,
        data.grade ?? null,
        data.frequencyRank ?? null,
        data.primaryRadicalId ?? null,
        data.audioAssetId ?? null,
        data.mnemonicVi ?? null,
        data.isOfficial ? 1 : 0,
        id,
      ]
    );
    await syncKanjiChildren(conn, id, data);
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteKanjiById(id: number): Promise<number> {
  const result = await executeSql('DELETE FROM kanji WHERE id = ?', [id]);
  return result.affectedRows;
}

// Radicals
export async function findRadicals(whereClause: string, params: unknown[]) {
  return queryRows(
    `SELECT r.*, (SELECT COUNT(*) FROM kanji_radicals kr WHERE kr.radical_id = r.id) AS kanji_count
     FROM radicals r ${whereClause} ORDER BY r.radical_number ASC`,
    params
  );
}

export async function findRadicalById(id: number) {
  return queryOne('SELECT * FROM radicals WHERE id = ?', [id]);
}

export async function insertRadical(data: RadicalUpsertInput): Promise<number> {
  const result = await executeSql(
    `INSERT INTO radicals (radical_number, character_ja, variant_forms, name_vi, name_ja, meaning_vi, meaning_en, stroke_count, position_hint, mnemonic_vi)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.radicalNumber,
      data.characterJa,
      data.variantForms ?? null,
      data.nameVi,
      data.nameJa,
      data.meaningVi,
      data.meaningEn || data.meaningVi,
      data.strokeCount,
      data.positionHint ?? null,
      data.mnemonicVi ?? null,
    ]
  );
  return Number(result.insertId);
}

export async function updateRadicalById(id: number, data: RadicalUpsertInput): Promise<number> {
  const result = await executeSql(
    `UPDATE radicals
     SET radical_number = ?, character_ja = ?, variant_forms = ?, name_vi = ?, name_ja = ?,
         meaning_vi = ?, meaning_en = ?, stroke_count = ?, position_hint = ?, mnemonic_vi = ?
     WHERE id = ?`,
    [
      data.radicalNumber,
      data.characterJa,
      data.variantForms ?? null,
      data.nameVi,
      data.nameJa,
      data.meaningVi,
      data.meaningEn || data.meaningVi,
      data.strokeCount,
      data.positionHint ?? null,
      data.mnemonicVi ?? null,
      id,
    ]
  );
  return result.affectedRows;
}

export async function deleteRadicalById(id: number): Promise<number> {
  const result = await executeSql('DELETE FROM radicals WHERE id = ?', [id]);
  return result.affectedRows;
}
