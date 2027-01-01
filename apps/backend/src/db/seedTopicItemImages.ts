import type { RowDataPacket } from 'mysql2';
import { executeSql, queryRows } from './pool.js';

type ContentRow = RowDataPacket & {
  id: number;
  japanese_text: string;
  vietnamese_meaning: string;
  metadata: unknown;
};

const OPENMOJI_BASE = 'https://cdn.jsdelivr.net/gh/hfg-gmuend/openmoji@latest/color/618x618';

// Verified OpenMoji 618x618 HD illustration codepoints (CC BY-SA 4.0)
const ITEM_IMAGE_RULES: Array<[RegExp, string]> = [
  // Weather & Seasons
  [/晴れ/, '2600'], // Sun
  [/雨/, '1F327'], // Cloud with rain
  [/雪/, '2744'], // Snowflake
  [/風/, '1F4A8'], // Wind
  [/曇り/, '2601'], // Cloud
  [/春|桜/, '1F338'], // Cherry blossom
  [/夏|暑い/, '1F33B'], // Sunflower
  [/秋|涼しい/, '1F341'], // Maple leaf
  [/冬|寒い/, '26C4'], // Snowman
  [/暖かい/, '1F324'], // Sun behind small cloud
  // Animals & Plants
  [/犬/, '1F415'], // Dog
  [/猫/, '1F408'], // Cat
  [/鳥|羽/, '1F426'], // Bird
  [/魚/, '1F41F'], // Fish
  [/虫/, '1F41B'], // Bug
  [/木/, '1F333'], // Deciduous tree
  [/森/, '1F332'], // Evergreen tree
  [/花/, '1F33A'], // Hibiscus flower
  [/葉/, '1F343'], // Leaf fluttering
  [/草/, '1F33F'], // Herb
  [/野菜/, '1F966'], // Broccoli
  [/果物/, '1F347'], // Grapes
  [/りんご/, '1F34E'], // Red apple
  [/みかん/, '1F34A'], // Tangerine
  [/いちご/, '1F353'], // Strawberry
  [/にんじん/, '1F955'], // Carrot
  [/じゃがいも/, '1F954'], // Potato
  [/玉ねぎ/, '1F9C5'], // Onion
  // Body
  [/頭/, '1F5E3'], // Speaking head
  [/顔/, '1F60A'], // Smiling face
  [/目/, '1F441'], // Eye
  [/鼻/, '1F443'], // Nose
  [/口/, '1F444'], // Mouth
  [/耳/, '1F442'], // Ear
  [/手/, '270B'], // Raised hand
  [/足/, '1F9B6'], // Foot
  [/指/, '261D'], // Index finger
  [/肩/, '1F4AA'], // Flexed biceps
  [/お腹|背中/, '1F9CD'], // Person standing
  [/心臓/, '2764'], // Heart
  // Family & Age
  [/赤ちゃん/, '1F476'], // Baby
  [/子供/, '1F9D2'], // Child
  [/若者/, '1F9D1'], // Person
  [/中年/, '1F468'], // Man
  [/高齢者|祖父/, '1F474'], // Older man
  [/祖母/, '1F475'], // Older woman
  [/父|叔父/, '1F468'], // Man
  [/母|叔母/, '1F469'], // Woman
  [/兄|弟/, '1F466'], // Boy
  [/姉|妹/, '1F467'], // Girl
  [/いとこ/, '1F46B'], // People holding hands
  [/20歳|二十歳/, '1F382'], // Birthday cake
  [/歳|何歳/, '1F388'], // Balloon
  // Money
  [/円|現金|お釣り|お会計/, '1F4B4'], // Yen banknote
  [/小銭|硬貨/, '1FA99'], // Coin
  [/お札|紙幣|両替/, '1F4B5'], // Banknote
  [/カード/, '1F4B3'], // Credit card
  [/割引|半額|税込/, '1F3F7'], // Price tag
  // Counters & Units
  [/人/, '1F464'], // Bust in silhouette
  [/本/, '270F'], // Pencil
  [/枚/, '1F4C4'], // Page facing up
  [/匹/, '1F43E'], // Paw prints
  [/頭/, '1F418'], // Elephant
  [/冊/, '1F4DA'], // Books
  [/台/, '1F697'], // Automobile
  [/個|一つ|二つ|三つ|四つ|五つ|六つ|七つ|八つ|九つ/, '1F34E'], // Apple
  [/センチ|メートル|キロ|グラム|リットル|平方/, '1F4CF'], // Ruler
  [/畳/, '1F3E0'], // House
  [/度/, '1F321'], // Thermometer
  [/時速/, '1F685'], // Shinkansen bullet train
  // Calendar & Holidays
  [/お正月/, '1F38D'], // Kadomatsu Japanese New Year
  [/ゴールデンウィーク|連休|休日|週末/, '1F3D6'], // Beach
  [/お盆/, '1F3EE'], // Red paper lantern
  [/祝日/, '1F38C'], // Crossed flags
  [/平日/, '1F4BC'], // Briefcase
  [/月曜日|火曜日|水曜日|木曜日|金曜日|土曜日|日曜日/, '1F4C5'], // Calendar
  [/日|月|年|週|昨日|今日|明日|明後日|一昨日|西暦|和暦|旧暦/, '1F5D3'], // Spiral calendar
  // Time of day
  [/午前|朝/, '1F305'], // Sunrise
  [/昼/, '2600'], // Sun
  [/午後|夕方/, '1F307'], // Sunset
  [/夜/, '1F319'], // Crescent moon
  [/秒|分|時間/, '23F1'], // Stopwatch
  [/昔|さっき|今|これから|将来/, '23F3'], // Hourglass
  // Positions
  [/上/, '2B06'], // Up arrow
  [/下/, '2B07'], // Down arrow
  [/左/, '2B05'], // Left arrow
  [/右/, '27A1'], // Right arrow
  [/中/, '1F4E6'], // Package
  [/外/, '1F3DE'], // Park
  [/前|後ろ|間|隣|横|近く|向かい/, '1F4CD'], // Round pushpin
];

async function main() {
  const rows = await queryRows<ContentRow>(
    `SELECT id, japanese_text, vietnamese_meaning, metadata FROM learning_contents`
  );

  let updated = 0;
  for (const r of rows) {
    const text = (r.japanese_text || '').trim();
    // Skip hours (1時..12時), colors, geometric shapes, and directions so they use live custom SVGs
    if (/^\d{1,2}時$/.test(text)) continue;
    if (/^(赤|青|白|黒|黄色|緑|茶色|紫|ピンク|明るい|暗い|濃い|薄い)/.test(text)) continue;
    if (/^(丸|四角|三角|長方形)/.test(text)) continue;
    if (/^(東|西|南|北|北東|南東|北西|南西)$/.test(text)) continue;

    let codepoint: string | null = null;
    for (const [re, cp] of ITEM_IMAGE_RULES) {
      if (re.test(text)) {
        codepoint = cp;
        break;
      }
    }
    if (!codepoint) continue;

    const imageUrl = `${OPENMOJI_BASE}/${codepoint}.png`;
    const metaObj =
      r.metadata && typeof r.metadata === 'object'
        ? { ...(r.metadata as Record<string, unknown>), imageUrl }
        : { imageUrl };

    await executeSql(`UPDATE learning_contents SET metadata = ? WHERE id = ?`, [
      JSON.stringify(metaObj),
      r.id,
    ]);
    updated++;
  }

  console.log(`✅ Populated HD OpenMoji illustration URLs for ${updated} vocabulary/content items in learning_contents.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ seedTopicItemImages failed:', err);
  process.exit(1);
});
