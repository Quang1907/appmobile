import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import crypto from 'crypto';
import mysql, { RowDataPacket } from 'mysql2/promise';
import dotenv from 'dotenv';
import { DATA_SOURCES } from './datasets/metadata.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../../apps/backend/.env') });

const CACHE_DIR = path.resolve(__dirname, '../cache');
const VI_DICTS_DIR = path.resolve(CACHE_DIR, 'vi-dicts');
const TRANSLATION_BUNDLE_PATH = path.resolve(__dirname, '../data/vi-translations.json.gz');
const QUEUE_OUTPUT_PATH =
  process.env.SAKURA_QUEUE_OUT ||
  path.resolve(CACHE_DIR, 'untranslated_vocab_queue.json');

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3307),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'sakura_japanese',
  charset: 'utf8mb4',
};

// Explicit manual overrides for the 4 ultra-rare/kokuji Kanji not in Unihan/KanjiDictVN
const MANUAL_KANJI_HV: Record<string, string> = {
  '凪': 'CHỈ', // Quốc tự Nhật Bản (gió lặng)
  '蕗': 'LỘ',
  '椋': 'LƯƠNG',
  '𠮟': 'SẤT',
  '叱': 'SẤT',
};

const MANUAL_KANJI_MEANING_VI: Record<string, string> = {
  '𠮟': 'mắng mỏ, khiển trách',
  '凪': 'gió lặng, yên tĩnh (quốc tự)',
  '蕗': 'cây ngải bướm (fuki)',
  '椋': 'cây phác, chim sáo đá',
};

interface JlptKanjiItem {
  kanji: string;
  jlpt?: string;
  meanings?: { en?: string; vi?: string };
  words?: Array<{ word?: string; reading?: string; meanings?: { en?: string; vi?: string } }>;
}

interface KanjiDictVnEntry {
  hv: string;
  defs: string[];
}

export interface TranslationBundleEntry {
  primaryVi: string;
  sensesVi: Record<string, string>; // sense_id -> Vietnamese meaning
}

export interface TranslationBundle {
  version: string;
  generatedAt: string;
  entries: Record<string, TranslationBundleEntry>; // vocabulary_id -> translation
}

function loadJlptKanjiVi(): {
  kanjiViMap: Map<string, string>;
  wordViMap: Map<string, string>;
} {
  const filePath = path.join(VI_DICTS_DIR, 'jlpt-kanji.json');
  const kanjiViMap = new Map<string, string>();
  const wordViMap = new Map<string, string>();
  if (!fs.existsSync(filePath)) return { kanjiViMap, wordViMap };

  const items = JSON.parse(fs.readFileSync(filePath, 'utf8')) as JlptKanjiItem[];
  for (const item of items) {
    if (item.kanji && item.meanings?.vi) {
      kanjiViMap.set(item.kanji, cleanViGloss(item.meanings.vi));
    }
    for (const w of item.words ?? []) {
      if (w.word && w.meanings?.vi) {
        const cleaned = cleanViGloss(w.meanings.vi);
        if (!cleaned) continue;
        if (w.reading) {
          wordViMap.set(`${w.word}:${w.reading}`, cleaned);
        }
        if (!wordViMap.has(w.word)) {
          wordViMap.set(w.word, cleaned);
        }
      }
    }
  }
  return { kanjiViMap, wordViMap };
}

function loadKanjiDictVn(): Map<string, KanjiDictVnEntry> {
  const dir = path.join(VI_DICTS_DIR, 'kanjidic_vn');
  const map = new Map<string, KanjiDictVnEntry>();
  if (!fs.existsSync(dir)) return map;

  for (const fname of fs.readdirSync(dir).filter((f) => f.startsWith('kanji_bank_'))) {
    const rows = JSON.parse(fs.readFileSync(path.join(dir, fname), 'utf8')) as Array<unknown[]>;
    for (const row of rows) {
      const ch = String(row[0] ?? '');
      const hvRaw = String(row[1] ?? '').trim();
      const defsRaw = Array.isArray(row[4]) ? row[4].map((d) => String(d)) : [];
      if (!ch) continue;
      const cleanedDefs = defsRaw
        .map((d) => d.replace(/^\[[^\]]+\]\s*/, '').trim())
        .filter((d) => d.length > 0 && d.length <= 60);
      map.set(ch, { hv: hvRaw, defs: cleanedDefs });
    }
  }
  return map;
}

function loadUnihanHvAndVariants(): {
  unihanHv: Map<string, string>;
  variants: Map<string, string[]>;
} {
  const unihanHv = new Map<string, string>();
  const variants = new Map<string, string[]>();

  const readingsPath = path.join(CACHE_DIR, 'Unihan_Readings.txt');
  if (fs.existsSync(readingsPath)) {
    for (const line of fs.readFileSync(readingsPath, 'utf8').split('\n')) {
      if (!line || line.startsWith('#')) continue;
      const [cp, field, val] = line.split('\t');
      if (field === 'kVietnamese' && val) {
        const ch = String.fromCodePoint(parseInt(cp.slice(2), 16));
        const first = val.trim().split(/\s+/)[0]?.toUpperCase();
        if (first) unihanHv.set(ch, first);
      }
    }
  }

  const variantsPath = path.join(CACHE_DIR, 'Unihan_Variants.txt');
  if (fs.existsSync(variantsPath)) {
    for (const line of fs.readFileSync(variantsPath, 'utf8').split('\n')) {
      if (!line || line.startsWith('#')) continue;
      const [cp, field, val] = line.split('\t');
      if (
        (field === 'kTraditionalVariant' || field === 'kSemanticVariant' || field === 'kZVariant') &&
        val
      ) {
        const ch = String.fromCodePoint(parseInt(cp.slice(2), 16));
        const list = variants.get(ch) ?? [];
        for (const tok of val.split(/\s+/)) {
          const m = tok.match(/U\+([0-9A-F]+)/i);
          if (m) list.push(String.fromCodePoint(parseInt(m[1], 16)));
        }
        variants.set(ch, list);
      }
    }
  }

  return { unihanHv, variants };
}

function loadCleanNativeNhatViet(): Map<string, string> {
  const dir = path.join(VI_DICTS_DIR, 'star_nhatviet');
  const map = new Map<string, string>();
  if (!fs.existsSync(dir)) return map;

  for (const fname of fs.readdirSync(dir).filter((f) => f.startsWith('term_bank_'))) {
    const rows = JSON.parse(fs.readFileSync(path.join(dir, fname), 'utf8')) as Array<unknown[]>;
    for (const row of rows) {
      const term = String(row[0] ?? '').trim();
      const raw = Array.isArray(row[5]) ? String(row[5][0] ?? '') : '';
      // Strictly keep ONLY hand-written native Japanese-Vietnamese entries (no `{...}` auto-merged English blocks)
      if (!term || !raw || raw.includes('{') || raw.includes('}')) continue;
      const cleaned = cleanViGloss(
        raw
          .replace(/^\s*-\s*/gm, '')
          .replace(/\s+-\s+/g, '; ')
          .replace(/\.$/, '')
      );
      if (cleaned && cleaned.length <= 160 && !map.has(term)) {
        map.set(term, cleaned);
      }
    }
  }
  return map;
}

function cleanViGloss(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s*;\s*/g, '; ')
    .replace(/[.,;:\s]+$/, '')
    .trim();
}

function isCuratedCleanKanjiMnemonic(mnemonic: string | null): boolean {
  if (!mnemonic) return false;
  return !mnemonic.startsWith('Âm Hán Việt:');
}

function computeCompoundHanViet(
  kanjiStr: string | null,
  charHvMap: Map<string, string>
): string | null {
  if (!kanjiStr) return null;
  const parts: string[] = [];
  for (const ch of Array.from(kanjiStr)) {
    const hv = charHvMap.get(ch);
    if (hv) parts.push(hv);
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

async function ensureDataSources(conn: mysql.Connection): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  for (const ds of DATA_SOURCES) {
    await conn.execute(
      `INSERT INTO data_sources (code, name, source_type, license_name, license_url, source_url, version, attribution_text, is_official)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), license_name = VALUES(license_name), version = VALUES(version), attribution_text = VALUES(attribution_text)`,
      [
        ds.code,
        ds.name,
        ds.sourceType,
        ds.licenseName,
        ds.licenseUrl,
        ds.sourceUrl,
        ds.version,
        ds.attributionText,
        ds.isOfficial ? 1 : 0,
      ]
    );
  }
  const [rows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM data_sources');
  for (const r of rows) {
    map.set(String(r.code), Number(r.id));
  }
  return map;
}

async function translateKanjiAndHanViet(
  conn: mysql.Connection,
  sourceIds: Map<string, number>
): Promise<{ charHvMap: Map<string, string>; kanjiUpdated: number; vocabHvUpdated: number }> {
  const { kanjiViMap } = loadJlptKanjiVi();
  const kvnMap = loadKanjiDictVn();
  const { unihanHv, variants } = loadUnihanHvAndVariants();

  // Build master char -> Hán Việt map (covering Shinjitai via KanjiDictVN + Unihan_Variants)
  const charHvMap = new Map<string, string>();
  for (const [ch, hv] of unihanHv.entries()) charHvMap.set(ch, hv);
  for (const [ch, entry] of kvnMap.entries()) {
    const first = entry.hv.trim().split(/\s+/)[0]?.toUpperCase();
    if (first && !charHvMap.has(ch)) charHvMap.set(ch, first);
  }
  for (const [ch, hv] of Object.entries(MANUAL_KANJI_HV)) charHvMap.set(ch, hv);

  // Load radical names for clean Vietnamese mnemonics
  const [radRows] = await conn.query<RowDataPacket[]>('SELECT id, name_vi FROM radicals');
  const radicalNameById = new Map<number, string>();
  for (const r of radRows) radicalNameById.set(Number(r.id), String(r.name_vi));

  // Load all kanji
  const [kanjis] = await conn.query<RowDataPacket[]>(
    `SELECT id, character_ja, han_viet, meaning_vi, meaning_en, stroke_count, primary_radical_id, mnemonic_vi
     FROM kanji ORDER BY id ASC`
  );

  // Load curated kanji IDs (the original ~51 curated seed kanji with custom mnemonics)
  let kanjiUpdated = 0;
  const provBatch: Array<[string, number, number, string]> = [];
  const kvnSourceId = sourceIds.get('kanjidic_vn');
  const jkSourceId = sourceIds.get('jlpt_kanji_vi');

  for (const k of kanjis) {
    const id = Number(k.id);
    const ch = String(k.character_ja);
    const curHv = String(k.han_viet ?? '').trim();
    const curMeaningVi = String(k.meaning_vi ?? '').trim();
    const curMnemonic = k.mnemonic_vi ? String(k.mnemonic_vi) : null;
    const isCurated = isCuratedCleanKanjiMnemonic(curMnemonic);

    // 1. Resolve authoritative Âm Hán Việt
    let hv = curHv && curHv !== ch ? curHv : '';
    const kvn = kvnMap.get(ch);
    if (!hv && kvn?.hv) {
      hv = kvn.hv.trim().split(/\s+/)[0]?.toUpperCase() || '';
    }
    if (!hv && unihanHv.has(ch)) {
      hv = unihanHv.get(ch)!;
    }
    if (!hv && variants.has(ch)) {
      for (const v of variants.get(ch)!) {
        if (unihanHv.has(v)) {
          hv = unihanHv.get(v)!;
          break;
        }
        const vKvn = kvnMap.get(v);
        if (vKvn?.hv) {
          hv = vKvn.hv.trim().split(/\s+/)[0]?.toUpperCase() || '';
          break;
        }
      }
    }
    if (!hv && MANUAL_KANJI_HV[ch]) {
      hv = MANUAL_KANJI_HV[ch];
    }
    if (hv) charHvMap.set(ch, hv);

    // 2. Resolve authoritative clean Vietnamese meaning_vi
    let newMeaningVi = curMeaningVi;
    if (!isCurated) {
      const jkVi = kanjiViMap.get(ch);
      const kvnDefs = kvn?.defs?.slice(0, 3).join(', ');
      if (MANUAL_KANJI_MEANING_VI[ch]) {
        newMeaningVi = MANUAL_KANJI_MEANING_VI[ch];
      } else if (jkVi) {
        newMeaningVi = jkVi;
      } else if (kvnDefs) {
        newMeaningVi = kvnDefs;
      }
      if (jkVi && jkSourceId) provBatch.push(['kanji', id, jkSourceId, ch]);
      if (kvn && kvnSourceId) provBatch.push(['kanji', id, kvnSourceId, ch]);
    }

    // 3. Rebuild auto-generated mnemonic_vi cleanly in 100% Vietnamese (preserve curated mnemonics)
    let newMnemonic = curMnemonic;
    if (!isCurated) {
      const radName = k.primary_radical_id ? radicalNameById.get(Number(k.primary_radical_id)) : null;
      const parts = [
        `Âm Hán Việt: ${hv || ch}`,
        radName ? radName : null,
        `Số nét chuẩn KanjiVG: ${Number(k.stroke_count)} nét`,
        `Nghĩa cốt lõi: ${newMeaningVi}`,
      ].filter(Boolean);
      newMnemonic = `${parts.join(' · ')}.`;
    }

    if (hv !== curHv || newMeaningVi !== curMeaningVi || newMnemonic !== curMnemonic) {
      await conn.execute(
        `UPDATE kanji SET han_viet = ?, meaning_vi = ?, mnemonic_vi = ? WHERE id = ?`,
        [hv || curHv, newMeaningVi, newMnemonic, id]
      );
      kanjiUpdated++;
    }
  }

  // Batch insert kanji provenance
  if (provBatch.length > 0) {
    const chunkSize = 500;
    for (let i = 0; i < provBatch.length; i += chunkSize) {
      const chunk = provBatch.slice(i, i + chunkSize);
      const placeholders = chunk.map(() => '(?, ?, ?, ?)').join(',');
      await conn.execute(
        `INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id) VALUES ${placeholders}`,
        chunk.flat()
      );
    }
  }

  // Refresh vocabulary.han_viet using complete Shinjitai-aware charHvMap
  const [vocabs] = await conn.query<RowDataPacket[]>(
    'SELECT id, kanji, han_viet FROM vocabulary WHERE kanji IS NOT NULL'
  );
  let vocabHvUpdated = 0;
  for (const v of vocabs) {
    const computed = computeCompoundHanViet(String(v.kanji), charHvMap);
    if (computed && computed !== v.han_viet) {
      await conn.execute('UPDATE vocabulary SET han_viet = ? WHERE id = ?', [computed, Number(v.id)]);
      vocabHvUpdated++;
    }
  }

  return { charHvMap, kanjiUpdated, vocabHvUpdated };
}

async function exportVocabTranslationQueue(conn: mysql.Connection): Promise<void> {
  const { wordViMap } = loadJlptKanjiVi();
  const nativeNvMap = loadCleanNativeNhatViet();

  // Check if we already have partial/complete translations saved
  let existingEntries: Record<string, TranslationBundleEntry> = {};
  if (fs.existsSync(TRANSLATION_BUNDLE_PATH)) {
    const parsed = JSON.parse(zlib.gunzipSync(fs.readFileSync(TRANSLATION_BUNDLE_PATH)).toString('utf8')) as TranslationBundle;
    existingEntries = parsed.entries || {};
  }

  const [vocabs] = await conn.query<RowDataPacket[]>(
    `SELECT v.id, v.kanji, v.hiragana, v.katakana, v.han_viet, v.primary_meaning_vi, v.primary_meaning_en,
            wt.code AS word_type_code, jl.code AS jlpt_code
     FROM vocabulary v
     JOIN word_types wt ON wt.id = v.word_type_id
     JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
     ORDER BY v.id ASC`
  );

  const [senses] = await conn.query<RowDataPacket[]>(
    `SELECT id, vocabulary_id, sense_order, meaning_vi, meaning_en
     FROM vocabulary_senses
     ORDER BY vocabulary_id ASC, sense_order ASC`
  );

  const sensesByVocab = new Map<number, Array<{ id: number; order: number; vi: string; en: string }>>();
  for (const s of senses) {
    const vid = Number(s.vocabulary_id);
    const arr = sensesByVocab.get(vid) ?? [];
    arr.push({
      id: Number(s.id),
      order: Number(s.sense_order),
      vi: String(s.meaning_vi ?? ''),
      en: String(s.meaning_en ?? ''),
    });
    sensesByVocab.set(vid, arr);
  }

  // First identify curated hand-written Sakura core seed vocab (id <= 48 — verified clean Vietnamese)
  const queue: Array<{
    id: number;
    jp: string;
    reading: string;
    pos: string;
    jlpt: string;
    primaryEn: string;
    dictHintVi?: string;
    secondarySenses: Array<{ sid: number; en: string }>;
  }> = [];

  let autoMatchedExact = 0;
  let alreadyCurated = 0;

  for (const v of vocabs) {
    const id = Number(v.id);
    const kanji = v.kanji ? String(v.kanji) : null;
    const hiragana = String(v.hiragana);
    const katakana = v.katakana ? String(v.katakana) : null;
    const jp = kanji || katakana || hiragana;
    const primaryEn = String(v.primary_meaning_en ?? '').trim();
    const vSenses = sensesByVocab.get(id) ?? [];

    // Original hand-curated core vocabulary (id <= 48) already has clean Vietnamese primary & senses
    const isCoreCurated = id <= 48;
    if (isCoreCurated) {
      alreadyCurated++;
      continue;
    }

    // Check exact verified JP-VI dictionary match (orme-jp/jlpt-kanji exact kanji:reading or star_nhatviet native)
    let exactDictVi: string | undefined;
    if (kanji && wordViMap.has(`${kanji}:${hiragana}`)) {
      exactDictVi = wordViMap.get(`${kanji}:${hiragana}`);
    } else if (kanji && nativeNvMap.has(kanji)) {
      exactDictVi = nativeNvMap.get(kanji);
    } else if (!kanji && katakana && nativeNvMap.has(katakana)) {
      exactDictVi = nativeNvMap.get(katakana);
    } else if (!kanji && nativeNvMap.has(hiragana)) {
      exactDictVi = nativeNvMap.get(hiragana);
    }

    // Collect secondary senses (sense_order > 1) that need Vietnamese translation
    const secondarySenses = vSenses
      .filter((s) => s.order > 1 && s.en.length > 0)
      .map((s) => ({ sid: s.id, en: s.en }));

    // If exact dictionary matched AND no secondary senses exist, no queue item needed!
    const existing = existingEntries[String(id)];
    const hasPrimaryCovered = Boolean(exactDictVi || existing?.primaryVi);
    const missingSecondary = secondarySenses.filter((s) => !existing?.sensesVi?.[String(s.sid)]);

    if (hasPrimaryCovered && missingSecondary.length === 0) {
      autoMatchedExact++;
      continue;
    }

    queue.push({
      id,
      jp,
      reading: hiragana,
      pos: String(v.word_type_code),
      jlpt: String(v.jlpt_code),
      primaryEn,
      ...(exactDictVi ? { dictHintVi: exactDictVi } : {}),
      secondarySenses: missingSecondary,
    });
  }

  fs.mkdirSync(path.dirname(QUEUE_OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(QUEUE_OUTPUT_PATH, JSON.stringify(queue, null, 2), 'utf8');
  console.log(
    JSON.stringify({
      totalVocabs: vocabs.length,
      alreadyCurated,
      autoMatchedExact,
      queueItems: queue.length,
      totalSecondarySensesInQueue: queue.reduce((acc, q) => acc + q.secondarySenses.length, 0),
      queueFile: QUEUE_OUTPUT_PATH,
    })
  );
}

async function applyVocabTranslations(
  conn: mysql.Connection,
  sourceIds: Map<string, number>
): Promise<{ vocabUpdated: number; sensesUpdated: number }> {
  const { wordViMap } = loadJlptKanjiVi();
  const nativeNvMap = loadCleanNativeNhatViet();

  let bundle: TranslationBundle = { version: '1.0.0', generatedAt: '', entries: {} };
  if (fs.existsSync(TRANSLATION_BUNDLE_PATH)) {
    bundle = JSON.parse(zlib.gunzipSync(fs.readFileSync(TRANSLATION_BUNDLE_PATH)).toString('utf8')) as TranslationBundle;
  }

  const [vocabs] = await conn.query<RowDataPacket[]>(
    `SELECT id, kanji, hiragana, katakana, primary_meaning_vi, primary_meaning_en FROM vocabulary ORDER BY id ASC`
  );
  const [senses] = await conn.query<RowDataPacket[]>(
    `SELECT id, vocabulary_id, sense_order, meaning_vi, meaning_en FROM vocabulary_senses ORDER BY vocabulary_id ASC, sense_order ASC`
  );

  const sensesByVocab = new Map<number, Array<{ id: number; order: number; vi: string; en: string }>>();
  for (const s of senses) {
    const vid = Number(s.vocabulary_id);
    const arr = sensesByVocab.get(vid) ?? [];
    arr.push({
      id: Number(s.id),
      order: Number(s.sense_order),
      vi: String(s.meaning_vi ?? ''),
      en: String(s.meaning_en ?? ''),
    });
    sensesByVocab.set(vid, arr);
  }

  let vocabUpdated = 0;
  let sensesUpdated = 0;
  const provBatch: Array<[string, number, number, string]> = [];
  const jkSourceId = sourceIds.get('jlpt_kanji_vi');
  const nvSourceId = sourceIds.get('ovdp_nhatviet');

  for (const v of vocabs) {
    const id = Number(v.id);
    if (id <= 48) continue; // preserve original hand-curated core vocabulary

    const kanji = v.kanji ? String(v.kanji) : null;
    const hiragana = String(v.hiragana);
    const katakana = v.katakana ? String(v.katakana) : null;
    const curVi = String(v.primary_meaning_vi ?? '');

    const bundled = bundle.entries[String(id)];
    let newPrimaryVi: string | null = null;
    let matchedSourceId: number | undefined;

    if (kanji && wordViMap.has(`${kanji}:${hiragana}`)) {
      newPrimaryVi = wordViMap.get(`${kanji}:${hiragana}`)!;
      matchedSourceId = jkSourceId;
    } else if (kanji && nativeNvMap.has(kanji)) {
      newPrimaryVi = nativeNvMap.get(kanji)!;
      matchedSourceId = nvSourceId;
    } else if (!kanji && katakana && nativeNvMap.has(katakana)) {
      newPrimaryVi = nativeNvMap.get(katakana)!;
      matchedSourceId = nvSourceId;
    } else if (!kanji && nativeNvMap.has(hiragana)) {
      newPrimaryVi = nativeNvMap.get(hiragana)!;
      matchedSourceId = nvSourceId;
    } else if (bundled?.primaryVi) {
      newPrimaryVi = cleanViGloss(bundled.primaryVi);
    }

    if (newPrimaryVi && newPrimaryVi !== curVi) {
      await conn.execute('UPDATE vocabulary SET primary_meaning_vi = ? WHERE id = ?', [newPrimaryVi, id]);
      vocabUpdated++;
    }
    if (matchedSourceId) {
      provBatch.push(['vocabulary', id, matchedSourceId, kanji || hiragana]);
    }

    const vSenses = sensesByVocab.get(id) ?? [];
    for (const s of vSenses) {
      let newSenseVi: string | null = null;
      if (s.order === 1 && newPrimaryVi) {
        newSenseVi = newPrimaryVi;
      } else if (bundled?.sensesVi?.[String(s.id)]) {
        newSenseVi = cleanViGloss(bundled.sensesVi[String(s.id)]);
      }
      if (newSenseVi && newSenseVi !== s.vi) {
        await conn.execute('UPDATE vocabulary_senses SET meaning_vi = ? WHERE id = ?', [newSenseVi, s.id]);
        sensesUpdated++;
      }
    }
  }

  if (provBatch.length > 0) {
    const chunkSize = 500;
    for (let i = 0; i < provBatch.length; i += chunkSize) {
      const chunk = provBatch.slice(i, i + chunkSize);
      const placeholders = chunk.map(() => '(?, ?, ?, ?)').join(',');
      await conn.execute(
        `INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id) VALUES ${placeholders}`,
        chunk.flat()
      );
    }
  }

  return { vocabUpdated, sensesUpdated };
}

async function recalculateOfflinePackages(conn: mysql.Connection): Promise<void> {
  const [levels] = await conn.query<RowDataPacket[]>('SELECT id, code FROM jlpt_levels ORDER BY sort_order ASC');
  for (const lv of levels) {
    const levelId = Number(lv.id);
    const code = String(lv.code);
    const [[vRow]] = await conn.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM vocabulary WHERE jlpt_level_id = ? AND is_official = 1',
      [levelId]
    );
    const [[kRow]] = await conn.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM kanji WHERE jlpt_level_id = ? AND is_official = 1',
      [levelId]
    );
    const [[gRow]] = await conn.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM grammar WHERE jlpt_level_id = ? AND is_official = 1',
      [levelId]
    );
    const [[sRow]] = await conn.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM sentences WHERE jlpt_level_id = ? AND is_official = 1',
      [levelId]
    );

    const vCount = Number(vRow.cnt);
    const kCount = Number(kRow.cnt);
    const gCount = Number(gRow.cnt);
    const sCount = Number(sRow.cnt);
    const estBytes = vCount * 380 + kCount * 2200 + gCount * 1600 + sCount * 280;
    const checksum = crypto
      .createHash('sha256')
      .update(`sakura-offline-v2.1.0-vi:${code}:${vCount}:${kCount}:${gCount}:${sCount}`)
      .digest('hex');

    await conn.execute(
      `UPDATE offline_packages
       SET version = '2.1.0',
           vocab_count = ?,
           kanji_count = ?,
           grammar_count = ?,
           sentence_count = ?,
           size_bytes = ?,
           checksum_sha256 = ?,
           updated_at = NOW()
       WHERE jlpt_code = ?`,
      [vCount, kCount, gCount, sCount, estBytes, checksum, code]
    );
  }
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const conn = await mysql.createConnection(DB_CONFIG);
  try {
    const sourceIds = await ensureDataSources(conn);

    if (args.has('--kanji') || args.has('--all') || args.size === 0) {
      const res = await translateKanjiAndHanViet(conn, sourceIds);
      console.log(`✅ Kanji & Hán Việt updated: kanji=${res.kanjiUpdated}, vocab_han_viet=${res.vocabHvUpdated}`);
    }

    if (args.has('--export-queue')) {
      await exportVocabTranslationQueue(conn);
    }

    if (args.has('--apply-vocab') || args.has('--all') || args.size === 0) {
      const res = await applyVocabTranslations(conn, sourceIds);
      console.log(`✅ Vocabulary Vietnamese updated: vocab=${res.vocabUpdated}, senses=${res.sensesUpdated}`);
      await recalculateOfflinePackages(conn);
      console.log('✅ Offline packages recalculated (v2.1.0)');
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('❌ translateDatabaseVi failed:', err);
  process.exit(1);
});
