import {
  resolveSegmentKana,
  validateGrammarVocabCombination,
  type ConjugationFormCode,
  type GrammarCompatibilityRule,
  type GrammarItem,
  type JlptCode,
  type Transitivity,
  type VerbGroupCode,
  type VocabularyItem,
  type WordParentCategory,
  type WordTypeCode,
} from '@sakura/shared';
import { env } from '../config/env.js';
import { executeSql, queryRows } from '../db/pool.js';
import { ensureGrammarVocabQcSchema } from '../modules/ai/grammarVocabQc.service.js';

const GEMINI_VALIDATION_VERSION = 'combo-qc-gemini-v1.0.0';

interface GeminiBatchItem {
  vocabulary_id: number;
  japanese_example: string;
  hiragana: string;
  vietnamese_translation: string;
  grammar_explanation: string;
  vocabulary_explanation: string;
  usage_context: string;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function callGeminiBatch(params: {
  model: string;
  grammar: GrammarItem;
  ruleFormula: string;
  items: Array<{ vocabularyId: number; surface: string; hiragana: string; meaningVi: string; wordType: string; conjugationHint: string }>;
}): Promise<{ modelUsed: string; items: GeminiBatchItem[] }> {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY chưa được cấu hình trong apps/backend/.env');
  }

  const systemPrompt = [
    'Bạn là chuyên gia ngôn ngữ Nhật Bản (JLPT N5–N1) và giáo viên biên soạn giáo trình tiếng Nhật chuẩn bản ngữ.',
    'Nhiệm vụ: Với 1 mẫu ngữ pháp và danh sách các từ vựng tương thích, hãy tạo MỖI TỪ VỰNG một câu ví dụ tiếng Nhật HOÀN TOÀN KHÁC NHAU về tình huống, ý nghĩa, chủ ngữ và vế sau.',
    'QUY TẮC BẮT BUỘC:',
    '1. TUYỆT ĐỐI KHÔNG lặp lại cùng một vế sau hay cùng một bối cảnh giữa các từ vựng trong cùng danh sách.',
    '2. Câu tiếng Nhật phải 100% tự nhiên như người Nhật nói hằng ngày, đúng ngữ pháp, đúng chia thể (không lặp する như 運動するしていません), đúng trợ từ và logic hai vế.',
    '3. Trường "hiragana" phải là 100% Hiragana/Katakana + dấu câu (KHÔNG được sót bất kỳ chữ Hán Kanji nào).',
    '4. Trường "vietnamese_translation" phải dịch tự nhiên, đúng nghĩa toàn câu, không dịch máy từng từ.',
    '5. Trường "grammar_explanation" giải thích ngắn gọn rõ ràng cách dùng mẫu ngữ pháp và quan hệ logic trong câu này.',
    '6. Trường "vocabulary_explanation" giải thích nghĩa từ vựng và cách chia thể/kết hợp cụ thể trong câu này.',
    '7. Trường "usage_context" nêu rõ hoàn cảnh thực tế (gia đình, công ty, trường học, nhà hàng, du lịch, bệnh viện, mua sắm, giao thông, bạn bè...).',
    '8. Trả về đúng JSON dạng {"items": [{"vocabulary_id": number, "japanese_example": string, "hiragana": string, "vietnamese_translation": string, "grammar_explanation": string, "vocabulary_explanation": string, "usage_context": string}]}',
  ].join('\n');

  const userPrompt = JSON.stringify(
    {
      grammar: {
        id: params.grammar.id,
        title_ja: params.grammar.titleJa,
        formula_ja: params.ruleFormula,
        meaning_vi: params.grammar.meaningVi,
        jlpt: params.grammar.jlptCode,
      },
      vocabularies: params.items,
    },
    null,
    2
  );

  const candidateModels = Array.from(
    new Set(['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3-flash-preview'])
  );
  let lastError = 'Unknown Gemini error';

  for (const model of candidateModels) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(60000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.75,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (resp.status === 404) {
        lastError = `Model ${model} returned 404`;
        break; // Try next candidate model
      }
      if (resp.status === 429 || resp.status >= 500) {
        const bodyTxt = await resp.text().catch(() => '');
        lastError = `HTTP ${resp.status} (${model}): ${bodyTxt.slice(0, 200)}`;
        await sleep(4000 * attempt);
        continue;
      }
      if (!resp.ok) {
        const bodyTxt = await resp.text().catch(() => '');
        throw new Error(`Gemini API HTTP ${resp.status} (${model}): ${bodyTxt.slice(0, 300)}`);
      }

      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      const parsed = JSON.parse(rawText) as { items?: GeminiBatchItem[] };
      if (!Array.isArray(parsed.items)) {
        throw new Error(`Gemini JSON missing items array (${model})`);
      }
      return { modelUsed: model, items: parsed.items };
    }
  }

  throw new Error(lastError);
}

async function main() {
  await ensureGrammarVocabQcSchema();

  const limitArg = process.argv.find((a) => a.startsWith('--limit-grammars='));
  const maxGrammars = limitArg ? Math.max(1, parseInt(limitArg.split('=')[1] ?? '5', 10)) : 99999;
  const batchSize = 10;

  const [pendingRows, grammarRows, patternRows, ruleRows, vocabRows, tagRows] = await Promise.all([
    queryRows(
      `SELECT grammar_id, vocabulary_id
       FROM grammar_vocab_combinations
       WHERE validation_status = 'APPROVED' AND ai_model NOT LIKE 'gemini%'
       ORDER BY grammar_id ASC, vocabulary_id ASC`
    ),
    queryRows(
      `SELECT g.*, jl.code AS jlpt_code, ls.lesson_number
       FROM grammar g
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = g.lesson_id
       WHERE g.is_official = 1`
    ),
    queryRows('SELECT * FROM grammar_patterns ORDER BY grammar_id ASC, pattern_order ASC'),
    queryRows(
      `SELECT gc.*, wt.code AS word_type_code, vg.code AS verb_group_code
       FROM grammar_compatibility gc
       JOIN word_types wt ON wt.id = gc.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id
       ORDER BY gc.grammar_id ASC, gc.id ASC`
    ),
    queryRows(
      `SELECT v.id, v.canonical_key, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet,
              v.primary_meaning_vi, v.primary_meaning_en, v.transitivity, v.lesson_id, v.usage_note_vi,
              wt.code AS word_type_code, wt.name_vi AS word_type_name_vi, wt.parent_category AS word_parent_category,
              vg.code AS verb_group_code, vg.group_number AS verb_group_number,
              jl.code AS jlpt_code, ls.lesson_number
       FROM vocabulary v
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = v.lesson_id
       WHERE v.is_official = 1`
    ),
    queryRows('SELECT vocabulary_id, tag FROM vocabulary_tags'),
  ]);

  const patternsByGrammar = new Map<number, GrammarItem['patterns']>();
  for (const p of patternRows) {
    const gid = Number(p.grammar_id);
    const list = patternsByGrammar.get(gid) ?? [];
    list.push({
      id: Number(p.id),
      patternOrder: Number(p.pattern_order),
      formulaJa: String(p.formula_ja),
      formulaVi: String(p.formula_vi),
      connectorJa: String(p.connector_ja),
      connectorKana: String(p.connector_kana),
      notesVi: p.notes_vi ? String(p.notes_vi) : null,
    });
    patternsByGrammar.set(gid, list);
  }

  const rulesByGrammar = new Map<number, GrammarCompatibilityRule[]>();
  for (const r of ruleRows) {
    const gid = Number(r.grammar_id);
    const list = rulesByGrammar.get(gid) ?? [];
    list.push({
      id: Number(r.id),
      grammarId: gid,
      patternId: r.pattern_id ? Number(r.pattern_id) : null,
      wordTypeCode: r.word_type_code as WordTypeCode,
      verbGroupCode: (r.verb_group_code as VerbGroupCode) ?? null,
      requiredConjugation: r.required_conjugation as ConjugationFormCode,
      prefixJa: String(r.prefix_ja ?? ''),
      suffixJa: String(r.suffix_ja ?? ''),
      suffixKana: String(r.suffix_kana ?? ''),
      requiredTag: r.required_tag ? String(r.required_tag) : null,
      excludedTag: r.excluded_tag ? String(r.excluded_tag) : null,
      transitivityFilter: (r.transitivity_filter as 'any' | 'transitive' | 'intransitive') ?? 'any',
      followingClauseType: String(r.following_clause_type),
      followingClauseHintVi: String(r.following_clause_hint_vi),
      transformationRuleVi: String(r.transformation_rule_vi),
      exceptionNotesVi: r.exception_notes_vi ? String(r.exception_notes_vi) : null,
      exampleBaseJa: r.example_base_ja ? String(r.example_base_ja) : null,
      exampleTransformedJa: r.example_transformed_ja ? String(r.example_transformed_ja) : null,
    });
    rulesByGrammar.set(gid, list);
  }

  const tagMap = new Map<number, string[]>();
  for (const t of tagRows) {
    const vid = Number(t.vocabulary_id);
    const list = tagMap.get(vid) ?? [];
    list.push(String(t.tag));
    tagMap.set(vid, list);
  }

  const grammarMap = new Map<number, GrammarItem>();
  for (const row of grammarRows) {
    const id = Number(row.id);
    grammarMap.set(id, {
      id,
      slug: String(row.slug),
      titleJa: String(row.title_ja),
      titleRomaji: String(row.title_romaji),
      meaningVi: String(row.meaning_vi),
      meaningEn: String(row.meaning_en),
      jlptCode: row.jlpt_code as JlptCode,
      lessonId: row.lesson_id ? Number(row.lesson_id) : null,
      lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
      summaryVi: String(row.summary_vi),
      detailedExplanationVi: String(row.detailed_explanation_vi),
      nuanceVi: row.nuance_vi ? String(row.nuance_vi) : null,
      followingClauseRuleVi: String(row.following_clause_rule_vi),
      exceptionsVi: row.exceptions_vi ? String(row.exceptions_vi) : null,
      patterns: patternsByGrammar.get(id) ?? [],
      compatibilityRules: rulesByGrammar.get(id) ?? [],
    });
  }

  const vocabMap = new Map<number, VocabularyItem>();
  for (const r of vocabRows) {
    const id = Number(r.id);
    vocabMap.set(id, {
      id,
      canonicalKey: String(r.canonical_key),
      kanji: r.kanji ? String(r.kanji) : null,
      hiragana: String(r.hiragana),
      katakana: r.katakana ? String(r.katakana) : null,
      romaji: String(r.romaji),
      hanViet: r.han_viet ? String(r.han_viet) : null,
      primaryMeaningVi: String(r.primary_meaning_vi),
      primaryMeaningEn: String(r.primary_meaning_en),
      wordTypeCode: r.word_type_code as WordTypeCode,
      wordTypeNameVi: String(r.word_type_name_vi),
      wordParentCategory: r.word_parent_category as WordParentCategory,
      verbGroupCode: (r.verb_group_code as VerbGroupCode) ?? null,
      verbGroupNumber: r.verb_group_number ? Number(r.verb_group_number) : null,
      transitivity: r.transitivity as Transitivity,
      jlptCode: r.jlpt_code as JlptCode,
      lessonId: r.lesson_id ? Number(r.lesson_id) : null,
      lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
      usageNoteVi: r.usage_note_vi ? String(r.usage_note_vi) : null,
      tags: tagMap.get(id) ?? [],
    });
  }

  // Group pending rows by grammar_id
  const byGrammar = new Map<number, number[]>();
  for (const r of pendingRows) {
    const gid = Number(r.grammar_id);
    const list = byGrammar.get(gid) ?? [];
    list.push(Number(r.vocabulary_id));
    byGrammar.set(gid, list);
  }

  const targetGrammarIds = Array.from(byGrammar.keys()).slice(0, maxGrammars);
  let grammarsDone = 0;
  let totalUpdatedByGemini = 0;
  let totalRejectedByValidator = 0;
  let totalBatchErrors = 0;
  let lastModelUsed = env.GEMINI_MODEL;

  for (const gid of targetGrammarIds) {
    const g = grammarMap.get(gid);
    if (!g) continue;
    const vocabIds = byGrammar.get(gid) ?? [];
    const formulaJa = g.patterns[0]?.formulaJa || g.titleJa;

    for (let i = 0; i < vocabIds.length; i += batchSize) {
      const slice = vocabIds.slice(i, i + batchSize);
      const batchInputs: Array<{
        v: VocabularyItem;
        rule: GrammarCompatibilityRule;
        payload: { vocabularyId: number; surface: string; hiragana: string; meaningVi: string; wordType: string; conjugationHint: string };
      }> = [];

      for (const vid of slice) {
        const v = vocabMap.get(vid);
        if (!v) continue;
        const rule = g.compatibilityRules.find(
          (r) => r.wordTypeCode === v.wordTypeCode && (!r.verbGroupCode || r.verbGroupCode === v.verbGroupCode)
        );
        if (!rule) continue;
        batchInputs.push({
          v,
          rule,
          payload: {
            vocabularyId: v.id,
            surface: v.kanji || v.hiragana,
            hiragana: v.hiragana,
            meaningVi: v.primaryMeaningVi,
            wordType: v.wordTypeNameVi,
            conjugationHint: `${rule.requiredConjugation} + ${rule.suffixJa}`,
          },
        });
      }

      if (batchInputs.length === 0) continue;

      try {
        const { modelUsed, items } = await callGeminiBatch({
          model: lastModelUsed,
          grammar: g,
          ruleFormula: formulaJa,
          items: batchInputs.map((b) => b.payload),
        });
        lastModelUsed = modelUsed;

        const respMap = new Map<number, GeminiBatchItem>();
        for (const it of items) respMap.set(Number(it.vocabulary_id), it);

        for (const b of batchInputs) {
          const gen = respMap.get(b.v.id);
          if (!gen || !gen.japanese_example || !gen.vietnamese_translation) continue;

          const cleanedHira = resolveSegmentKana(gen.hiragana || '');
          // Independent Step-2 Validator check before persisting!
          const verdict = validateGrammarVocabCombination({
            grammar: g,
            rule: b.rule,
            vocabulary: b.v,
            draft: {
              grammar_id: String(g.id),
              vocabulary_id: String(b.v.id),
              combination_pattern: formulaJa,
              japanese_example: gen.japanese_example.trim(),
              hiragana: cleanedHira,
              vietnamese_translation: gen.vietnamese_translation.trim(),
              grammar_explanation: (gen.grammar_explanation || '').trim(),
              vocabulary_explanation: (gen.vocabulary_explanation || '').trim(),
              usage_context: (gen.usage_context || '').trim(),
              conjugated_segment_ja: '',
            },
          });

          if (verdict.status === 'APPROVED') {
            await executeSql(
              `UPDATE grammar_vocab_combinations
               SET japanese_example = ?, hiragana = ?, vietnamese_translation = ?,
                   grammar_explanation = ?, vocabulary_explanation = ?, usage_context = ?,
                   grammar_score = ?, vocabulary_score = ?, semantic_score = ?,
                   naturalness_score = ?, translation_score = ?, reading_score = ?,
                   validation_reason = 'Đã tạo mới bằng Gemini AI và vượt qua kiểm định độc lập 2 bước.',
                   ai_model = ?, validation_version = ?, confidence = ?, validated_at = NOW()
               WHERE grammar_id = ? AND vocabulary_id = ?`,
              [
                verdict.japanese_example,
                verdict.hiragana,
                verdict.vietnamese_translation,
                verdict.grammar_explanation,
                verdict.vocabulary_explanation,
                verdict.usage_context,
                verdict.scores.grammar,
                verdict.scores.vocabulary,
                verdict.scores.semantic,
                verdict.scores.naturalness,
                verdict.scores.translation,
                verdict.scores.reading,
                modelUsed,
                GEMINI_VALIDATION_VERSION,
                verdict.confidence,
                g.id,
                b.v.id,
              ]
            );
            await executeSql(
              `INSERT INTO grammar_vocab_combination_history
                (grammar_id, vocabulary_id, action_type, previous_status, new_status, japanese_example,
                 scores_json, errors_json, reason, ai_model, validation_version)
               VALUES (?, ?, 'AI_VALIDATE', 'APPROVED', 'APPROVED', ?, ?, '[]', 'Tạo lại bằng Gemini AI + Validator độc lập.', ?, ?)`,
              [
                g.id,
                b.v.id,
                verdict.japanese_example,
                JSON.stringify(verdict.scores),
                modelUsed,
                GEMINI_VALIDATION_VERSION,
              ]
            );
            totalUpdatedByGemini += 1;
          } else {
            totalRejectedByValidator += 1;
          }
        }

        // Gentle pacing for Gemini RPM limits + immediate progress log
        console.log(
          `[Gemini Batch OK] grammar=${gid} (${g.titleJa}) batch=${slice.length} totalUpdated=${totalUpdatedByGemini} rejected=${totalRejectedByValidator} model=${lastModelUsed}`
        );
        await sleep(1000);
      } catch (err) {
        totalBatchErrors += 1;
        const msg = (err as Error).message;
        console.error(`[Batch error grammar=${gid}]: ${msg}`);
        if (/HTTP 429/.test(msg) && totalBatchErrors >= 5) {
          console.log('[Quota Guard] All Gemini models hit 429 rate/daily quota — stopping cleanly so you can resume later.');
          process.exit(0);
        }
        if (totalBatchErrors >= 8 && totalUpdatedByGemini === 0) {
          throw err;
        }
      }
    }

    grammarsDone += 1;
    if (grammarsDone % 10 === 0 || grammarsDone === targetGrammarIds.length) {
      console.log(
        `[Progress] grammars=${grammarsDone}/${targetGrammarIds.length} updated=${totalUpdatedByGemini} rejectedByValidator=${totalRejectedByValidator} batchErrors=${totalBatchErrors} model=${lastModelUsed}`
      );
    }
  }

  console.log(
    JSON.stringify(
      {
        modelUsed: lastModelUsed,
        grammarsProcessed: grammarsDone,
        totalUpdatedByGemini,
        totalRejectedByValidator,
        totalBatchErrors,
      },
      null,
      2
    )
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
