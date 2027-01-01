import type { RowDataPacket } from 'mysql2';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';

type AnyRow = RowDataPacket & Record<string, unknown>;

export async function listMindMaps(params: {
  type?: string;
  search?: string;
  jlpt?: string;
  userId?: number;
}) {
  const conds: string[] = [`m.deleted_at IS NULL`, `m.status = 'ACTIVE'`];
  const vals: unknown[] = [];

  if (params.type && params.type !== 'ALL') {
    conds.push(`m.map_type = ?`);
    vals.push(params.type);
  }
  if (params.jlpt && params.jlpt !== 'ALL') {
    conds.push(`m.jlpt_level = ?`);
    vals.push(params.jlpt);
  }
  if (params.search && params.search.trim()) {
    const like = `%${params.search.trim()}%`;
    conds.push(`(m.title LIKE ? OR m.title_reading LIKE ? OR m.meaning_vi LIKE ? OR m.description LIKE ?)`);
    vals.push(like, like, like, like);
  }

  const learnedSql = params.userId
    ? `(SELECT COUNT(*) FROM mind_map_node_progress p JOIN mind_map_nodes n2 ON n2.id = p.node_id WHERE p.user_id = ? AND n2.mindmap_id = m.id AND p.status IN ('LEARNED', 'MASTERED')) AS learned_count`
    : `0 AS learned_count`;
  const allVals = params.userId ? [params.userId, ...vals] : vals;

  return queryRows<AnyRow>(
    `SELECT m.*,
      (SELECT COUNT(*) FROM mind_map_nodes n WHERE n.mindmap_id = m.id AND n.node_type = 'WORD') AS word_count,
      ${learnedSql}
     FROM mind_maps m
     WHERE ${conds.join(' AND ')}
     ORDER BY m.verification_status = 'VERIFIED' DESC, m.id ASC`,
    allVals
  );
}

export async function getMindMapFull(mapId: number, userId?: number) {
  const map = await queryOne<AnyRow>(
    `SELECT m.*, k.character_ja AS root_kanji_char, k.han_viet AS root_kanji_han_viet,
            k.stroke_count AS root_kanji_strokes, k.meaning_vi AS root_kanji_meaning
     FROM mind_maps m
     LEFT JOIN kanji k ON k.id = m.root_kanji_id
     WHERE m.id = ? AND m.deleted_at IS NULL`,
    [mapId]
  );
  if (!map) return null;

  const progressJoin = userId
    ? `LEFT JOIN mind_map_node_progress p ON p.node_id = n.id AND p.user_id = ?`
    : '';
  const progressSelect = userId
    ? `COALESCE(p.status, 'NEW') AS progress_status`
    : `'NEW' AS progress_status`;
  const nodeVals = userId ? [userId, mapId] : [mapId];

  const [nodes, relations] = await Promise.all([
    queryRows<AnyRow>(
      `SELECT n.*, ${progressSelect},
              v.kanji AS vocab_kanji, v.hiragana AS vocab_hiragana, v.romaji AS vocab_romaji,
              v.han_viet AS vocab_han_viet, v.primary_meaning_vi AS vocab_meaning_vi
       FROM mind_map_nodes n
       ${progressJoin}
       LEFT JOIN vocabulary v ON v.id = n.vocabulary_id
       WHERE n.mindmap_id = ?
       ORDER BY n.parent_id IS NOT NULL, n.display_order ASC, n.id ASC`,
      nodeVals
    ),
    queryRows<AnyRow>(
      `SELECT * FROM mind_map_relations WHERE mindmap_id = ? ORDER BY id ASC`,
      [mapId]
    ),
  ]);

  return { map, nodes, relations };
}

export async function upsertNodeProgress(userId: number, nodeId: number, status: string) {
  await executeSql(
    `INSERT INTO mind_map_node_progress (user_id, node_id, status, review_count, last_studied_at)
     VALUES (?, ?, ?, 1, NOW())
     ON DUPLICATE KEY UPDATE
       status = VALUES(status),
       review_count = review_count + 1,
       last_studied_at = NOW()`,
    [userId, nodeId, status]
  );
}

export async function findKanjiWithWords(queryStr: string) {
  const clean = queryStr.trim();
  const kanjiChar = Array.from(clean).find((ch) => /[\u4e00-\u9faf]/.test(ch));

  const kanji = kanjiChar
    ? await queryOne<AnyRow>(
        `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count, j.code AS jlpt_code
         FROM kanji k
         LEFT JOIN jlpt_levels j ON j.id = k.jlpt_level_id
         WHERE k.character_ja = ? LIMIT 1`,
        [kanjiChar]
      )
    : null;

  if (kanji) {
    const [readings, words] = await Promise.all([
      queryRows<AnyRow>(
        `SELECT reading_type, reading_kana FROM kanji_readings WHERE kanji_id = ? ORDER BY reading_type ASC`,
        [kanji.id]
      ),
      queryRows<AnyRow>(
        `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.han_viet, v.primary_meaning_vi,
                wt.name_vi AS word_type_vi, j.code AS jlpt_code
         FROM kanji_vocabulary kv
         JOIN vocabulary v ON v.id = kv.vocabulary_id
         LEFT JOIN word_types wt ON wt.id = v.word_type_id
         LEFT JOIN jlpt_levels j ON j.id = v.jlpt_level_id
         WHERE kv.kanji_id = ? AND v.kanji IS NOT NULL
         ORDER BY j.id ASC, v.id ASC
         LIMIT 24`,
        [kanji.id]
      ),
    ]);
    return { mode: 'KANJI_ROOT' as const, kanji, readings, words };
  }

  // Fallback: semantic search across real vocabulary table (Japanese or Vietnamese keyword)
  const like = `%${clean}%`;
  const words = await queryRows<AnyRow>(
    `SELECT v.id, v.kanji, v.hiragana, v.romaji, v.han_viet, v.primary_meaning_vi,
            wt.name_vi AS word_type_vi, j.code AS jlpt_code
     FROM vocabulary v
     LEFT JOIN word_types wt ON wt.id = v.word_type_id
     LEFT JOIN jlpt_levels j ON j.id = v.jlpt_level_id
     WHERE v.kanji LIKE ? OR v.hiragana LIKE ? OR v.primary_meaning_vi LIKE ? OR v.han_viet LIKE ?
     ORDER BY j.id ASC, v.id ASC
     LIMIT 24`,
    [like, like, like, like]
  );

  return { mode: 'SEMANTIC_NETWORK' as const, kanji: null, readings: [], words };
}

export async function addNodeToMindMap(mindmapId: number, data: Record<string, unknown>) {
  const res = await executeSql(
    `INSERT INTO mind_map_nodes (
       mindmap_id, parent_id, vocabulary_id, kanji_id, node_type, label, reading, romaji,
       han_viet, meaning_vi, word_type_label, jlpt_level, category_key, color_hex,
       example_ja, example_vi, usage_note_vi, display_order, verification_status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      mindmapId,
      data.parentId ?? null,
      data.vocabularyId ?? null,
      data.kanjiId ?? null,
      data.nodeType ?? 'WORD',
      data.label,
      data.reading ?? null,
      data.romaji ?? null,
      data.hanViet ?? null,
      data.meaningVi ?? null,
      data.wordTypeLabel ?? null,
      data.jlptLevel ?? null,
      data.categoryKey ?? 'related',
      data.colorHex ?? '#E91E63',
      data.exampleJa ?? null,
      data.exampleVi ?? null,
      data.usageNoteVi ?? null,
      data.displayOrder ?? 99,
      data.verificationStatus ?? 'USER_CREATED',
    ]
  );
  return res.insertId;
}

export async function deleteMindMapNode(nodeId: number) {
  await executeSql(`DELETE FROM mind_map_nodes WHERE id = ?`, [nodeId]);
}
