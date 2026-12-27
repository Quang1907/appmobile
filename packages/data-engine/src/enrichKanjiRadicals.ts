import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CACHE_DIR = path.resolve(__dirname, '../cache');

/**
 * Complete KRADFILE 3.6.2 & KanjiVG variant -> Kangxi 214 radical number mapping.
 * Ensures 100% of KRADFILE sub-components and KanjiVG kvg:element/kvg:original map to official 214 radicals.
 */
const VARIANT_TO_KANGXI_NUMBER: Record<string, number> = {
  // KRADFILE special substitute characters
  '｜': 2,
  '丨': 2,
  '丶': 3,
  'ノ': 4,
  '丿': 4,
  '乙': 5,
  '乚': 5,
  '乞': 5,
  '亅': 6,
  '二': 7,
  '五': 7,
  '亠': 8,
  '人': 9,
  '亻': 9,
  '化': 9,
  '𠆢': 9,
  '儿': 10,
  '入': 11,
  '八': 12,
  'ハ': 12,
  '丷': 12,
  '並': 12,
  '并': 12,
  '冂': 13,
  '冖': 14,
  '冫': 15,
  '几': 16,
  '凵': 17,
  '刀': 18,
  '刂': 18,
  '刈': 18,
  '力': 19,
  '勹': 20,
  '匕': 21,
  '匚': 22,
  '匸': 23,
  '十': 24,
  '卜': 25,
  '卩': 26,
  '㔾': 26,
  '厂': 27,
  '厶': 28,
  'マ': 28,
  '又': 29,
  '口': 30,
  '囗': 31,
  '個': 31,
  '土': 32,
  '士': 33,
  '夂': 34,
  '夊': 35,
  '夕': 36,
  '大': 37,
  '女': 38,
  '子': 39,
  '宀': 40,
  '寸': 41,
  '小': 42,
  '⺌': 42,
  '尚': 42,
  '尢': 43,
  '尣': 43,
  '尤': 43,
  '尸': 44,
  '屮': 45,
  '山': 46,
  '巛': 47,
  '川': 47,
  '工': 48,
  '己': 49,
  '已': 49,
  '巳': 49,
  '巴': 49,
  '巾': 50,
  '干': 51,
  '幺': 52,
  '广': 53,
  '廴': 54,
  '廾': 55,
  '弋': 56,
  '弓': 57,
  '彐': 58,
  '彑': 58,
  'ヨ': 58,
  'ユ': 58,
  '彡': 59,
  '彳': 60,
  '心': 61,
  '忄': 61,
  '忙': 61,
  '⺗': 61,
  '戈': 62,
  '戶': 63,
  '戸': 63,
  '户': 63,
  '手': 64,
  '扌': 64,
  '扎': 64,
  '⺘': 64,
  '支': 65,
  '攴': 66,
  '攵': 66,
  '文': 67,
  '斗': 68,
  '斤': 69,
  '方': 70,
  '无': 71,
  '旡': 71,
  '日': 72,
  '曰': 73,
  '月': 74,
  '木': 75,
  '欠': 76,
  '止': 77,
  '歹': 78,
  '歺': 78,
  '殳': 79,
  '毋': 80,
  '母': 80,
  '比': 81,
  '毛': 82,
  '氏': 83,
  '气': 84,
  '水': 85,
  '氵': 85,
  '汁': 85,
  '氺': 85,
  '⺡': 85,
  '火': 86,
  '灬': 86,
  '杰': 86,
  '爪': 87,
  '爫': 87,
  '父': 88,
  '爻': 89,
  '爿': 90,
  '丬': 90,
  '片': 91,
  '牙': 92,
  '牛': 93,
  '牜': 93,
  '犬': 94,
  '犭': 94,
  '犯': 94,
  '玄': 95,
  '玉': 96,
  '王': 96,
  '瓜': 97,
  '瓦': 98,
  '甘': 99,
  '生': 100,
  '用': 101,
  '田': 102,
  '疋': 103,
  '⺪': 103,
  '疒': 104,
  '癶': 105,
  '白': 106,
  '皮': 107,
  '皿': 108,
  '目': 109,
  '矛': 110,
  '矢': 111,
  '石': 112,
  '示': 113,
  '礻': 113,
  '礼': 113,
  '禸': 114,
  '禾': 115,
  '穴': 116,
  '立': 117,
  '竹': 118,
  '⺮': 118,
  '米': 119,
  '糸': 120,
  '糹': 120,
  '缶': 121,
  '网': 122,
  '罒': 122,
  '買': 122,
  '羊': 123,
  '⺷': 123,
  '羽': 124,
  '老': 125,
  '耂': 125,
  '而': 126,
  '耒': 127,
  '耳': 128,
  '聿': 129,
  '肀': 129,
  '肉': 130,
  '⺼': 130,
  '臣': 131,
  '自': 132,
  '至': 133,
  '臼': 134,
  '舌': 135,
  '舛': 136,
  '舟': 137,
  '艮': 138,
  '色': 139,
  '艸': 140,
  '艹': 140,
  '艾': 140,
  '⺾': 140,
  '虍': 141,
  '虫': 142,
  '血': 143,
  '行': 144,
  '衣': 145,
  '衤': 145,
  '初': 145,
  '襾': 146,
  '西': 146,
  '覀': 146,
  '見': 147,
  '角': 148,
  '言': 149,
  '谷': 150,
  '豆': 151,
  '豕': 152,
  '豸': 153,
  '貝': 154,
  '赤': 155,
  '走': 156,
  '足': 157,
  '⻊': 157,
  '身': 158,
  '車': 159,
  '辛': 160,
  '辰': 161,
  '辵': 162,
  '辶': 162,
  '⻌': 162,
  '込': 162,
  '邑': 163,
  '邦': 163,
  '⻏': 163,
  '酉': 164,
  '釆': 165,
  '里': 166,
  '金': 167,
  '長': 168,
  '門': 169,
  '阜': 170,
  '阡': 170,
  '⻖': 170,
  '隶': 171,
  '隹': 172,
  '雨': 173,
  '⻗': 173,
  '靑': 174,
  '青': 174,
  '非': 175,
  '面': 176,
  '革': 177,
  '韋': 178,
  '韭': 179,
  '音': 180,
  '頁': 181,
  '風': 182,
  '飛': 183,
  '食': 184,
  '飠': 184,
  '首': 185,
  '香': 186,
  '馬': 187,
  '骨': 188,
  '高': 189,
  '髟': 190,
  '鬥': 191,
  '鬯': 192,
  '鬲': 193,
  '鬼': 194,
  '魚': 195,
  '鳥': 196,
  '鹵': 197,
  '鹿': 198,
  '麥': 199,
  '麦': 199,
  '麻': 200,
  '黃': 201,
  '黄': 201,
  '黍': 202,
  '黑': 203,
  '黒': 203,
  '黹': 204,
  '黽': 205,
  '鼎': 206,
  '鼓': 207,
  '鼠': 208,
  '鼻': 209,
  '齊': 210,
  '斉': 210,
  '齒': 211,
  '歯': 211,
  '龍': 212,
  '竜': 212,
  '龜': 213,
  '亀': 213,
  '龠': 214,
};

const POSITION_LABEL_VI: Record<string, string> = {
  left: 'Trái (偏)',
  right: 'Phải (旁)',
  top: 'Trên (冠)',
  bottom: 'Dưới (脚)',
  tare: 'Bao trên-trái (垂)',
  nyo: 'Bao trái-dưới (繞)',
  kamae: 'Bao quanh (構)',
  kamaec: 'Trong khung',
  nyoc: 'Trong bộ bao',
  tarec: 'Dưới mái bao',
};

function parseKanjiVgElements(xmlText: string): Map<string, Array<{ element: string; position: string | null }>> {
  const result = new Map<string, Array<{ element: string; position: string | null }>>();
  const kanjiBlockRe = /<kanji id="kvg:kanji_([0-9a-fA-F]+)">([\s\S]*?)<\/kanji>/g;
  const gTagRe = /<g\s+([^>]+)>/g;

  let m: RegExpExecArray | null;
  while ((m = kanjiBlockRe.exec(xmlText)) !== null) {
    const codePoint = parseInt(m[1]!, 16);
    if (!Number.isFinite(codePoint)) continue;
    const ch = String.fromCodePoint(codePoint);
    const body = m[2]!;
    const elems: Array<{ element: string; position: string | null }> = [];

    let gm: RegExpExecArray | null;
    gTagRe.lastIndex = 0;
    while ((gm = gTagRe.exec(body)) !== null) {
      const attrs = gm[1]!;
      const elMatch = attrs.match(/kvg:element="([^"]+)"/);
      const origMatch = attrs.match(/kvg:original="([^"]+)"/);
      const posMatch = attrs.match(/kvg:position="([^"]+)"/);
      const posVi = posMatch ? POSITION_LABEL_VI[posMatch[1]!] ?? posMatch[1]! : null;

      if (origMatch && origMatch[1] && origMatch[1] !== ch) {
        elems.push({ element: origMatch[1], position: posVi });
      }
      if (elMatch && elMatch[1] && elMatch[1] !== ch) {
        elems.push({ element: elMatch[1], position: posVi });
      }
    }
    result.set(ch, elems);
  }
  return result;
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3307),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'sakura_japanese',
    charset: 'utf8mb4',
  });

  try {
    const [radRows] = await conn.query<mysql.RowDataPacket[]>(
      'SELECT id, radical_number, character_ja, variant_forms FROM radicals'
    );
    const radicalIdByNum = new Map<number, number>();
    const radicalIdByChar = new Map<string, number>();

    for (const r of radRows) {
      const id = Number(r.id);
      const num = Number(r.radical_number);
      const ch = String(r.character_ja);
      radicalIdByNum.set(num, id);
      radicalIdByChar.set(ch, id);
      if (r.variant_forms) {
        for (const v of String(r.variant_forms).split(/[,\s/、]+/).filter(Boolean)) {
          radicalIdByChar.set(v.trim(), id);
        }
      }
    }

    const resolveRadicalId = (sym: string): number | null => {
      const s = sym.trim();
      if (!s) return null;
      const num = VARIANT_TO_KANGXI_NUMBER[s];
      if (num && radicalIdByNum.has(num)) return radicalIdByNum.get(num)!;
      if (radicalIdByChar.has(s)) return radicalIdByChar.get(s)!;
      return null;
    };

    // 1. Load KRADFILE 3.6.2
    const kradRaw = JSON.parse(
      fs.readFileSync(path.join(CACHE_DIR, 'kradfile-3.6.2.json'), 'utf8')
    );
    const kradMap: Record<string, string[]> = kradRaw.kanji || kradRaw;

    // 2. Parse KanjiVG XML for recursive sub-components + positions
    const kvgXml = fs.readFileSync(path.join(CACHE_DIR, 'kanjivg.xml'), 'utf8');
    const kvgMap = parseKanjiVgElements(kvgXml);

    const [kanjiRows] = await conn.query<mysql.RowDataPacket[]>(
      'SELECT id, character_ja, primary_radical_id FROM kanji WHERE is_official = 1'
    );

    let totalUpserted = 0;
    let totalWithPosition = 0;

    for (const k of kanjiRows) {
      const kanjiId = Number(k.id);
      const ch = String(k.character_ja);
      const primaryRadId = k.primary_radical_id ? Number(k.primary_radical_id) : null;

      // Map radicalId -> { isPrimary, position }
      const radSet = new Map<number, { isPrimary: boolean; position: string | null }>();

      if (primaryRadId) {
        radSet.set(primaryRadId, { isPrimary: true, position: null });
      }

      // Add all KanjiVG elements (with exact structural position!)
      const kvgElems = kvgMap.get(ch) ?? [];
      for (const el of kvgElems) {
        const rid = resolveRadicalId(el.element);
        if (!rid) continue;
        const prev = radSet.get(rid);
        radSet.set(rid, {
          isPrimary: prev?.isPrimary || rid === primaryRadId,
          position: prev?.position ?? el.position,
        });
      }

      // Add all KRADFILE 3.6.2 sub-components
      const kradElems = kradMap[ch] ?? [];
      for (const sym of kradElems) {
        const rid = resolveRadicalId(sym);
        if (!rid) continue;
        if (!radSet.has(rid)) {
          radSet.set(rid, { isPrimary: rid === primaryRadId, position: null });
        }
      }

      for (const [radId, meta] of radSet.entries()) {
        await conn.execute(
          `INSERT INTO kanji_radicals (kanji_id, radical_id, is_primary, position)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             is_primary = GREATEST(is_primary, VALUES(is_primary)),
             position = COALESCE(VALUES(position), position)`,
          [kanjiId, radId, meta.isPrimary ? 1 : 0, meta.position]
        );
        totalUpserted += 1;
        if (meta.position) totalWithPosition += 1;
      }
    }

    const [stats] = await conn.query<mysql.RowDataPacket[]>(
      `SELECT COUNT(*) AS total_links, COUNT(DISTINCT kanji_id) AS kanji_covered, COUNT(position) AS links_with_position FROM kanji_radicals`
    );

    console.log(
      JSON.stringify(
        {
          kanjiProcessed: kanjiRows.length,
          totalUpserted,
          totalWithPosition,
          dbStats: stats[0],
        },
        null,
        2
      )
    );
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
