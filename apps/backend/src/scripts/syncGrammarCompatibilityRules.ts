/**
 * Idempotent Grammar Compatibility Rule Sync & DB Index Optimization Script.
 *
 * Strictly preserves ALL existing `vocabulary` and `grammar` content rows.
 * Only repairs malformed `grammar_compatibility` rule metadata (prefix_ja, suffix_ja,
 * suffix_kana, verb-voice rules for passive/causative/causative-passive) and ensures
 * fast composite DB indexing on `vocabulary` for zero-lag queries.
 */
import mysql from "mysql2/promise";
import { env } from "../config/env.js";

const CONJUNCTION_SUFFIXES = new Set([
  "だから",
  "しかし",
  "そこで",
  "それとも",
  "すなわち",
  "ところが",
  "その上",
  "それなのに",
  "それなら",
  "それにしても",
  "そう言えば",
  "そうすると",
  "さもないと",
  "そして",
  "でも",
]);

const DOUBLED_SUFFIX_MAP: Record<string, { suf: string; kana: string }> = {
  かか: { suf: "か", kana: "か" },
  というかというか: { suf: "というか", kana: "というか" },
  はは: { suf: "は", kana: "は" },
  がが: { suf: "が", kana: "が" },
  わわ: { suf: "わ", kana: "わ" },
  でもありでもある: { suf: "でもあり", kana: "でもあり" },
  のやらのやら: { suf: "のやら", kana: "のやら" },
  といわずといわず: { suf: "といわず", kana: "といわず" },
  ともとも: { suf: "とも", kana: "とも" },
};

async function run() {
  const conn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    charset: "utf8mb4",
  });

  let updatedCount = 0;

  // 1. Move sentence-initial conjunctions from suffix_ja -> prefix_ja
  for (const conj of CONJUNCTION_SUFFIXES) {
    const [res] = await conn.execute(
      `UPDATE grammar_compatibility
       SET prefix_ja = ?, suffix_ja = '', suffix_kana = ''
       WHERE prefix_ja = '' AND suffix_ja = ?`,
      [`${conj}、`, conj],
    );
    updatedCount += (res as mysql.ResultSetHeader).affectedRows;
  }

  // 2. Fix Keigo circumfixes (id=388 おVになります, id=389 おVします) & adverb prefixes
  const prefixFixes: Array<{
    slug: string;
    pre: string;
    suf?: string;
    sufKana?: string;
  }> = [
    {
      slug: "keigo-sonkeigo",
      pre: "お",
      suf: "になります",
      sufKana: "になります",
    },
    { slug: "keigo-kenjougo", pre: "お", suf: "します", sufKana: "します" },
    { slug: "mada-te-imasen", pre: "まだ" },
    { slug: "mou-mashita", pre: "もう" },
    { slug: "amari-nai", pre: "あまり" },
    { slug: "zenzen-nai", pre: "ぜんぜん" },
    { slug: "kono-sono-ano-dono", pre: "この", suf: "", sufKana: "" },
  ];
  for (const fx of prefixFixes) {
    if (fx.suf !== undefined) {
      const [res] = await conn.execute(
        `UPDATE grammar_compatibility gc
         JOIN grammar g ON g.id = gc.grammar_id
         SET gc.prefix_ja = ?, gc.suffix_ja = ?, gc.suffix_kana = ?
         WHERE g.slug = ?`,
        [fx.pre, fx.suf, fx.sufKana ?? fx.suf, fx.slug],
      );
      updatedCount += (res as mysql.ResultSetHeader).affectedRows;
    } else {
      const [res] = await conn.execute(
        `UPDATE grammar_compatibility gc
         JOIN grammar g ON g.id = gc.grammar_id
         SET gc.prefix_ja = ?
         WHERE g.slug = ? AND gc.prefix_ja = ''`,
        [fx.pre, fx.slug],
      );
      updatedCount += (res as mysql.ResultSetHeader).affectedRows;
    }
  }

  // 3. Fix doubled parallel suffixes (かか -> か, というかというか -> というか, etc.)
  for (const [bad, fix] of Object.entries(DOUBLED_SUFFIX_MAP)) {
    const [res] = await conn.execute(
      `UPDATE grammar_compatibility SET suffix_ja = ?, suffix_kana = ? WHERE suffix_ja = ?`,
      [fix.suf, fix.kana, bad],
    );
    updatedCount += (res as mysql.ResultSetHeader).affectedRows;
  }

  // 4. Fix meta-label suffixes, broken adjacent-particle suffixes, and conjugation-join DB bugs
  const simpleSuffixFixes: Array<[string, string, string]> = [
    ["辞書形", "", ""],
    ["い形容詞", "", ""],
    ["にをあげる", "をあげる", "をあげる"],
    ["にがいる", "にいる", "にいる"],
    ["にを重ねて", "を重ねて", "をかさねて"],
    ["ととどちらが", "と", "と"],
    ["がなら、もだ", "なら", "なら"],
  ];
  for (const [bad, good, goodKana] of simpleSuffixFixes) {
    const [res] = await conn.execute(
      `UPDATE grammar_compatibility SET suffix_ja = ?, suffix_kana = ? WHERE suffix_ja = ?`,
      [good, goodKana, bad],
    );
    updatedCount += (res as mysql.ResultSetHeader).affectedRows;
  }

  // 4b. Fix ～なければいけない (id=1492): nai_stem + なければいけない!
  const [nakerebaRes] = await conn.execute(
    `UPDATE grammar_compatibility
     SET required_conjugation = 'nai_stem', suffix_ja = 'なければいけない', suffix_kana = 'なければいけない'
     WHERE grammar_id = 1492 AND suffix_ja LIKE '%ければいけない'`,
  );
  updatedCount += (nakerebaRes as mysql.ResultSetHeader).affectedRows;

  // 4c. Fix あまり～ない & ぜんぜん～ない on adj_i & verbs:
  //     - adj_i nai already produces くない -> suffix 'です'
  //     - verb nai already produces ない -> suffix '' (never 飲まないません!)
  const [amariRes] = await conn.execute(
    `UPDATE grammar_compatibility gc
     JOIN word_types wt ON wt.id = gc.word_type_id
     SET gc.suffix_ja = 'です', gc.suffix_kana = 'です'
     WHERE wt.code = 'adj_i' AND gc.required_conjugation = 'nai' AND gc.suffix_ja = 'くないです'`,
  );
  updatedCount += (amariRes as mysql.ResultSetHeader).affectedRows;
  const [amariVerbRes] = await conn.execute(
    `UPDATE grammar_compatibility
     SET suffix_ja = '', suffix_kana = ''
     WHERE required_conjugation = 'nai' AND suffix_ja = 'ません'`,
  );
  updatedCount += (amariVerbRes as mysql.ResultSetHeader).affectedRows;

  // 4d. Fix ～だけど on adj_i & verbs: i-adj and verbs never take だ -> suffix_ja = 'けど'
  const [dakedoRes] = await conn.execute(
    `UPDATE grammar_compatibility gc
     JOIN word_types wt ON wt.id = gc.word_type_id
     SET gc.suffix_ja = 'けど', gc.suffix_kana = 'けど'
     WHERE wt.code IN ('adj_i', 'verb_group1', 'verb_group2', 'verb_group3') AND gc.suffix_ja = 'だけど'`,
  );
  updatedCount += (dakedoRes as mysql.ResultSetHeader).affectedRows;

  // 5. Fix verb-voice grammars (jgc-n4-247 受身形, jgc-n4-248 使役形, jgc-n4-249 使役受身形):
  //    Remove broken noun `はに` rules and ensure proper verb_group1/2/3 conjugation rules exist!
  const [wtRows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT id, code FROM word_types WHERE code IN ('verb_group1', 'verb_group2', 'verb_group3')`,
  );
  const [vgRows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT id, code FROM verb_groups WHERE code IN ('group1', 'group2', 'group3')`,
  );
  const wtByCode = new Map(wtRows.map((r) => [String(r.code), Number(r.id)]));
  const vgByCode = new Map(vgRows.map((r) => [String(r.code), Number(r.id)]));

  const voiceSpecs: Array<{ slug: string; form: string; ruleVi: string }> = [
    {
      slug: "jgc-n4-247",
      form: "passive",
      ruleVi: "Chia động từ sang thể bị động (受身形)",
    },
    {
      slug: "jgc-n4-248",
      form: "causative",
      ruleVi: "Chia động từ sang thể sai khiến (使役形)",
    },
    {
      slug: "jgc-n4-249",
      form: "causative_passive",
      ruleVi: "Chia động từ sang thể sai khiến bị động (使役受身形)",
    },
  ];

  for (const vs of voiceSpecs) {
    const [gRows] = await conn.query<mysql.RowDataPacket[]>(
      "SELECT id FROM grammar WHERE slug = ?",
      [vs.slug],
    );
    if (gRows.length === 0) continue;
    const gid = Number(gRows[0]!.id);
    const [pRows] = await conn.query<mysql.RowDataPacket[]>(
      "SELECT id FROM grammar_patterns WHERE grammar_id = ? ORDER BY pattern_order ASC LIMIT 1",
      [gid],
    );
    const pid = pRows[0] ? Number(pRows[0].id) : null;

    // Delete broken `はに` noun rules for this voice grammar
    const [delRes] = await conn.execute(
      `DELETE FROM grammar_compatibility WHERE grammar_id = ? AND suffix_ja = 'はに'`,
      [gid],
    );
    updatedCount += (delRes as mysql.ResultSetHeader).affectedRows;

    // Insert clean verb_group1/2/3 rules if not present
    for (const [wtCode, vgCode] of [
      ["verb_group1", "group1"],
      ["verb_group2", "group2"],
      ["verb_group3", "group3"],
    ] as const) {
      const wtId = wtByCode.get(wtCode);
      const vgId = vgByCode.get(vgCode);
      if (!wtId || !vgId) continue;
      const [exists] = await conn.query<mysql.RowDataPacket[]>(
        "SELECT id FROM grammar_compatibility WHERE grammar_id = ? AND word_type_id = ?",
        [gid, wtId],
      );
      if (exists.length === 0) {
        await conn.execute(
          `INSERT INTO grammar_compatibility
           (grammar_id, pattern_id, word_type_id, verb_group_id, required_conjugation, prefix_ja, suffix_ja, suffix_kana, transitivity_filter, following_clause_type, following_clause_hint_vi, transformation_rule_vi)
           VALUES (?, ?, ?, ?, ?, '', '', '', 'any', 'sentence_end', 'Kết thúc câu hoàn chỉnh', ?)`,
          [gid, pid, wtId, vgId, vs.form, vs.ruleVi],
        );
        updatedCount += 1;
      }
    }
  }

  // 6. Enrich semantic tags for id=19 (～おかげで) & id=20 (～うちに) without touching any vocabulary/grammar text
  const tagEnrichments: Array<{ tag: string; words: string[] }> = [
    {
      tag: "study",
      words: [
        "頑張る",
        "練習する",
        "勉強する",
        "準備する",
        "努力する",
        "協力する",
        "復習する",
        "予習する",
        "調べる",
        "覚える",
        "教える",
        "手伝う",
        "助ける",
        "説明する",
        "相談する",
        "確認する",
        "続ける",
        "読む",
        "書く",
        "聞く",
        "話す",
      ],
    },
    {
      tag: "gratitude_target",
      words: [
        "先生",
        "母",
        "父",
        "友達",
        "先輩",
        "家族",
        "両親",
        "医者",
        "兄",
        "姉",
        "上司",
        "同僚",
      ],
    },
    {
      tag: "uchini_friendly",
      words: [
        "若い",
        "元気",
        "明るい",
        "暖かい",
        "温かい",
        "涼しい",
        "暇",
        "静か",
        "新しい",
        "安い",
        "早い",
        "強い",
        "丈夫",
        "安全",
        "新鮮",
        "自由",
        "健康",
        "熱い",
        "冷たい",
      ],
    },
    {
      tag: "mental_action",
      words: [
        "忘れる",
        "冷める",
        "慣れる",
        "迷う",
        "変わる",
        "終わる",
        "帰る",
        "出る",
        "起きる",
        "寝る",
        "来る",
        "行く",
        "始める",
        "降る",
      ],
    },
  ];
  for (const te of tagEnrichments) {
    const placeholders = te.words.map(() => "?").join(",");
    const [tRes] = await conn.execute(
      `INSERT IGNORE INTO vocabulary_tags (vocabulary_id, tag)
       SELECT id, ? FROM vocabulary WHERE is_official = 1 AND (kanji IN (${placeholders}) OR hiragana IN (${placeholders}))`,
      [te.tag, ...te.words, ...te.words],
    );
    updatedCount += (tRes as mysql.ResultSetHeader).affectedRows;
  }

  // 7. Add fast composite index on vocabulary(is_official, word_type_id, jlpt_level_id) if missing
  const [idxRows] = await conn.query<mysql.RowDataPacket[]>(
    `SHOW INDEX FROM vocabulary WHERE Key_name = 'idx_vocab_official_wt_jlpt'`,
  );
  if (idxRows.length === 0) {
    await conn.execute(
      `CREATE INDEX idx_vocab_official_wt_jlpt ON vocabulary (is_official, word_type_id, jlpt_level_id)`,
    );
    console.log(
      "✅ Created composite index idx_vocab_official_wt_jlpt on vocabulary",
    );
  }

  console.log(
    `✅ Synced grammar_compatibility rules cleanly (${updatedCount} updates). Zero vocabulary/grammar content modified.`,
  );
  await conn.end();
}

run().catch((err) => {
  console.error("❌ Sync failed:", err);
  process.exit(1);
});
