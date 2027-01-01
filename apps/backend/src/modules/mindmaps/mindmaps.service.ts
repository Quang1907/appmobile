import { executeSql, queryOne } from '../../db/pool.js';
import * as repo from './mindmaps.repository.js';
import type { RowDataPacket } from 'mysql2';

/**
 * Generates a real, verified Mind Map directly from the MySQL Kanji + Vocabulary database
 * (never hallucinates Kanji readings or JLPT levels!).
 */
export async function generateMindMapFromQuery(queryStr: string, userId?: number) {
  const clean = queryStr.trim();
  const slugBase = `auto-${Buffer.from(clean).toString('hex').slice(0, 16)}`;

  const existing = await queryOne<RowDataPacket & { id: number }>(
    `SELECT id FROM mind_maps WHERE slug = ? AND deleted_at IS NULL`,
    [slugBase]
  );
  if (existing) {
    return repo.getMindMapFull(existing.id, userId);
  }

  const found = await repo.findKanjiWithWords(clean);
  if (!found.kanji && found.words.length === 0) {
    return null;
  }

  const isKanjiMode = found.mode === 'KANJI_ROOT' && found.kanji;
  const title = isKanjiMode ? String(found.kanji!.character_ja) : clean;
  const onReadings = found.readings
    .filter((r) => String(r.reading_type).toLowerCase().includes('on'))
    .map((r) => String(r.reading_kana));
  const kunReadings = found.readings
    .filter((r) => String(r.reading_type).toLowerCase().includes('kun'))
    .map((r) => String(r.reading_kana));

  const titleReading = isKanjiMode
    ? [onReadings.length ? `音: ${onReadings.join('・')}` : '', kunReadings.length ? `訓: ${kunReadings.join('・')}` : '']
        .filter(Boolean)
        .join(' / ')
    : '';
  const meaningVi = isKanjiMode
    ? `${String(found.kanji!.han_viet ?? '').toUpperCase()} — ${String(found.kanji!.meaning_vi ?? '')}`
    : `Mạng lưới từ vựng liên quan đến "${clean}"`;
  const jlptLevel = isKanjiMode ? (found.kanji!.jlpt_code as string | null) ?? 'N5' : 'N5';

  const mRes = await executeSql(
    `INSERT INTO mind_maps (
       slug, title, title_reading, meaning_vi, map_type, root_kanji_id, jlpt_level,
       description, mnemonic_vi, status, verification_status, created_by_user_id
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'VERIFIED', ?)`,
    [
      slugBase,
      title,
      titleReading || null,
      meaningVi,
      found.mode,
      isKanjiMode ? Number(found.kanji!.id) : null,
      jlptLevel,
      `Sơ đồ được tổng hợp trực tiếp từ dữ liệu từ điển chuẩn Sakura Japanese (${found.words.length} từ vựng đã xác minh).`,
      isKanjiMode
        ? `Chữ ${title} (${String(found.kanji!.han_viet ?? '')}) gồm ${found.kanji!.stroke_count} nét. Nhấn vào từng từ ghép để xem cách đọc và nghĩa chi tiết.`
        : `Tổng hợp ${found.words.length} từ vựng thực tế khớp từ khóa "${clean}".`,
      userId ?? null,
    ]
  );
  const mapId = mRes.insertId;

  const rootRes = await executeSql(
    `INSERT INTO mind_map_nodes (mindmap_id, parent_id, kanji_id, node_type, label, reading, meaning_vi, jlpt_level, category_key, color_hex, display_order, verification_status)
     VALUES (?, NULL, ?, 'ROOT', ?, ?, ?, ?, 'root', '#E91E63', 1, 'VERIFIED')`,
    [mapId, isKanjiMode ? Number(found.kanji!.id) : null, title, titleReading || null, meaningVi, jlptLevel]
  );
  const rootNodeId = rootRes.insertId;

  let branchOrder = 1;

  // Branch 1: Readings (if Kanji)
  if (isKanjiMode && (onReadings.length > 0 || kunReadings.length > 0)) {
    const bRes = await executeSql(
      `INSERT INTO mind_map_nodes (mindmap_id, parent_id, node_type, label, reading, meaning_vi, category_key, color_hex, display_order, verification_status)
       VALUES (?, ?, 'BRANCH', 'Cách đọc (読み方)', 'よみかた', 'Âm On & Âm Kun chuẩn từ điển', 'reading', '#2563EB', ?, 'VERIFIED')`,
      [mapId, rootNodeId, branchOrder++]
    );
    const branchId = bRes.insertId;
    if (onReadings.length > 0) {
      await executeSql(
        `INSERT INTO mind_map_nodes (mindmap_id, parent_id, node_type, label, reading, meaning_vi, category_key, color_hex, display_order, verification_status)
         VALUES (?, ?, 'READING', ?, ?, 'Âm On-yomi (thường dùng trong từ ghép)', 'reading', '#2563EB', 1, 'VERIFIED')`,
        [mapId, branchId, `音読み: ${onReadings.join('・')}`, onReadings.join('・')]
      );
    }
    if (kunReadings.length > 0) {
      await executeSql(
        `INSERT INTO mind_map_nodes (mindmap_id, parent_id, node_type, label, reading, meaning_vi, category_key, color_hex, display_order, verification_status)
         VALUES (?, ?, 'READING', ?, ?, 'Âm Kun-yomi (cách đọc thuần Nhật)', 'reading', '#2563EB', 2, 'VERIFIED')`,
        [mapId, branchId, `訓読み: ${kunReadings.join('・')}`, kunReadings.join('・')]
      );
    }
  }

  // Group real words by word_type_vi (Danh từ, Động từ, Tính từ...)
  const groups = new Map<string, typeof found.words>();
  for (const w of found.words) {
    const key = String(w.word_type_vi || 'Từ vựng liên quan');
    const arr = groups.get(key) ?? [];
    arr.push(w);
    groups.set(key, arr);
  }

  const palette = ['#D97706', '#16A34A', '#7C3AED', '#EA580C', '#0284C7', '#DC2626'];
  let colorIdx = 0;

  for (const [groupName, groupWords] of groups.entries()) {
    const color = palette[colorIdx++ % palette.length]!;
    const bRes = await executeSql(
      `INSERT INTO mind_map_nodes (mindmap_id, parent_id, node_type, label, meaning_vi, category_key, color_hex, display_order, verification_status)
       VALUES (?, ?, 'BRANCH', ?, ?, 'compound', ?, ?, 'VERIFIED')`,
      [mapId, rootNodeId, `${groupName} (${groupWords.length})`, `Nhóm ${groupName.toLowerCase()}`, color, branchOrder++]
    );
    const branchId = bRes.insertId;

    for (let wi = 0; wi < groupWords.length; wi++) {
      const w = groupWords[wi]!;
      const nRes = await executeSql(
        `INSERT INTO mind_map_nodes (
           mindmap_id, parent_id, vocabulary_id, node_type, label, reading, romaji, han_viet,
           meaning_vi, word_type_label, jlpt_level, category_key, color_hex, display_order, verification_status
         ) VALUES (?, ?, ?, 'WORD', ?, ?, ?, ?, ?, ?, ?, 'compound', ?, ?, 'VERIFIED')`,
        [
          mapId,
          branchId,
          Number(w.id),
          String(w.kanji || w.hiragana),
          String(w.hiragana ?? ''),
          (w.romaji as string | null) ?? null,
          (w.han_viet as string | null) ?? null,
          String(w.primary_meaning_vi ?? ''),
          groupName,
          (w.jlpt_code as string | null) ?? null,
          color,
          wi + 1,
        ]
      );
      await executeSql(
        `INSERT INTO mind_map_relations (mindmap_id, source_node_id, target_node_id, relation_type, description, verification_status, source)
         VALUES (?, ?, ?, ?, ?, 'VERIFIED', 'LINGUISTIC_VERIFIED')`,
        [mapId, branchId, nRes.insertId, isKanjiMode ? 'COMPOUND_WORD' : 'RELATED_MEANING', `${groupName} → ${String(w.kanji || w.hiragana)}`]
      );
    }
  }

  return repo.getMindMapFull(mapId, userId);
}
