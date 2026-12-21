import mysql from 'mysql2/promise';
import {
  conjugateWord,
  type ConjugationFormCode,
  type VerbGroupCode,
  type WordTypeCode,
} from '@sakura/shared';
import { sanitizeCompatibilityAffixes } from './compatSanitizer.js';

const SAMPLE_WORDS: Record<
  string,
  { kanji: string; hiragana: string; wordTypeCode: WordTypeCode; verbGroupCode: VerbGroupCode | null }
> = {
  verb_group1: { kanji: '行く', hiragana: 'いく', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' },
  verb_group2: { kanji: '食べる', hiragana: 'たべる', wordTypeCode: 'verb_group2', verbGroupCode: 'group2' },
  verb_group3: { kanji: '勉強する', hiragana: 'べんきょうする', wordTypeCode: 'verb_group3', verbGroupCode: 'group3' },
  adj_i: { kanji: '高い', hiragana: 'たかい', wordTypeCode: 'adj_i', verbGroupCode: null },
  adj_na: { kanji: '静か', hiragana: 'しずか', wordTypeCode: 'adj_na', verbGroupCode: null },
  noun_common: { kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common', verbGroupCode: null },
  noun_suru: { kanji: '勉強', hiragana: 'べんきょう', wordTypeCode: 'noun_suru', verbGroupCode: null },
};

const FORM_LABEL_VI: Record<string, string> = {
  dictionary: 'thể từ điển (dạng nguyên thể)',
  plain_present: 'thể thông thường',
  masu: 'thể lịch sự ます',
  masu_stem: 'gốc thể ます (bỏ ます)',
  te: 'thể て',
  ta: 'thể た (quá khứ ngắn)',
  nai: 'thể ない (phủ định ngắn)',
  nai_stem: 'gốc thể ない (bỏ ない)',
  volitional: 'thể ý chí (～よう／～おう)',
  conditional_ba: 'thể điều kiện ば',
  potential: 'thể khả năng',
  passive: 'thể bị động',
  causative: 'thể sai khiến',
  adj_adverb: 'dạng trạng từ (～く／～に)',
  adj_na_modifier: 'dạng bổ nghĩa danh từ (～な)',
  noun_no: 'Danh từ + の',
  noun_da: 'Danh từ + だ',
};

const WT_LABEL_VI: Record<string, string> = {
  verb_group1: 'Động từ nhóm 1 (五段)',
  verb_group2: 'Động từ nhóm 2 (一段)',
  verb_group3: 'Động từ nhóm 3 (する/来る)',
  adj_i: 'Tính từ đuôi い',
  adj_na: 'Tính từ đuôi な',
  noun_common: 'Danh từ',
  noun_suru: 'Danh động từ (する)',
};

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3307),
    user: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'sakura_japanese',
    charset: 'utf8mb4',
  });

  const [rows] = await conn.query<mysql.RowDataPacket[]>(`
    SELECT gc.id, g.slug, g.title_ja, wt.code AS wt_code,
           gc.required_conjugation AS form,
           gc.prefix_ja, gc.suffix_ja, gc.suffix_kana,
           gc.example_base_ja, gc.example_transformed_ja, gc.transformation_rule_vi
    FROM grammar_compatibility gc
    JOIN grammar g ON g.id = gc.grammar_id
    JOIN word_types wt ON wt.id = gc.word_type_id
  `);

  let updatedCount = 0;

  for (const r of rows) {
    const form = String(r.form || 'dictionary') as ConjugationFormCode;
    const oldPrefix = String(r.prefix_ja ?? '');
    const oldSuffix = String(r.suffix_ja ?? '');
    const oldKana = String(r.suffix_kana ?? '');

    const { prefixJa, suffixJa, suffixKana } = sanitizeCompatibilityAffixes(
      form,
      oldPrefix,
      oldSuffix,
      oldKana
    );

    const wtCode = String(r.wt_code || 'noun_common');
    const sample = SAMPLE_WORDS[wtCode] ?? SAMPLE_WORDS.noun_common!;

    let newExBase = r.example_base_ja ? String(r.example_base_ja) : sample.kanji;
    let newExTransformed = r.example_transformed_ja ? String(r.example_transformed_ja) : null;
    try {
      const conj = conjugateWord(
        {
          id: 1,
          kanji: sample.kanji,
          hiragana: sample.hiragana,
          wordTypeCode: sample.wordTypeCode,
          verbGroupCode: sample.verbGroupCode,
        },
        form
      );
      newExBase = sample.kanji;
      newExTransformed = `${prefixJa}${conj.conjugatedKanji}${suffixJa}`;
    } catch {
      // keep existing if conjugation form is exotic
    }

    const changed =
      prefixJa !== oldPrefix ||
      suffixJa !== oldSuffix ||
      suffixKana !== oldKana ||
      (newExTransformed && newExTransformed !== r.example_transformed_ja);

    if (changed) {
      const wtLabel = WT_LABEL_VI[wtCode] ?? wtCode;
      const formDesc = FORM_LABEL_VI[form] ?? form;
      const prefixText = prefixJa ? `Đặt 「${prefixJa}」 phía trước, chia ` : 'Chia ';
      const suffixText = suffixJa ? ` rồi ghép với 「${suffixJa}」` : '';
      const newRuleVi = `${prefixText}${wtLabel} sang ${formDesc}${suffixText}.`;

      await conn.query(
        `UPDATE grammar_compatibility
         SET prefix_ja = ?, suffix_ja = ?, suffix_kana = ?,
             example_base_ja = ?, example_transformed_ja = ?,
             transformation_rule_vi = ?
         WHERE id = ?`,
        [prefixJa, suffixJa, suffixKana, newExBase, newExTransformed, newRuleVi, r.id]
      );
      updatedCount++;
    }
  }

  console.log(`✅ Sanitized grammar_compatibility: updated ${updatedCount} / ${rows.length} rows.`);
  await conn.end();
}

main().catch((err) => {
  console.error('❌ cleanGrammarCompatibility failed:', err);
  process.exit(1);
});
