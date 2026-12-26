import {
  conjugateWord,
  resolveGrammarComposition,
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
} from "@sakura/shared";
import { env } from "../config/env.js";
import { executeSql, queryOne, queryRows } from "../db/pool.js";
import { ensureGrammarVocabQcSchema } from "../modules/ai/grammarVocabQc.service.js";

const GEMINI_VALIDATION_VERSION = "combo-qc-gemini-v1.1.0";
const CHECKPOINT_KEY = "default";

interface GeminiBatchItem {
  vocabulary_id: number;
  japanese_example: string;
  hiragana: string;
  vietnamese_translation: string;
  grammar_explanation: string;
  vocabulary_explanation: string;
  usage_context: string;
}

interface BatchVocabParam {
  vocabularyId: number;
  surface: string;
  hiragana: string;
  meaningVi: string;
  wordType: string;
  requiredConjugation: string;
  expectedSegmentJa: string;
  expectedSegmentKana: string;
  expectedSegmentMeaningVi: string;
  transformationRuleVi: string;
  followingClauseHintVi: string;
}

interface RegenCheckpoint {
  lastGrammarId: number;
  lastVocabularyId: number;
  lastGrammarTitleJa: string | null;
  lastVocabSurface: string | null;
  lastModelUsed: string | null;
  status: string;
  totalUpdated: number;
  totalRejected: number;
  totalDuplicatesSkipped: number;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Chuẩn hóa câu tiếng Nhật / bản dịch tiếng Việt để phát hiện trùng lặp chính xác.
 */
function normalizeSentenceKey(text: string): string {
  return (text || "")
    .trim()
    .toLowerCase()
    .replace(/[\s\u3000。、！？!?.,・「」『』（）()～〜~]/g, "");
}

/**
 * Trích xuất vế sau (sau dấu phẩy `、`) để chặn tình trạng lặp cùng một vế sau cho nhiều từ vựng trong cùng ngữ pháp.
 */
function extractTailClauseKey(textJa: string): string | null {
  const clean = (textJa || "").trim();
  const idx = clean.indexOf("、");
  if (idx < 0) return null;
  const tail = clean.slice(idx + 1).replace(/[。！？!?\s\u3000]/g, "");
  return tail.length >= 6 ? tail : null;
}

/**
 * Bảng checkpoint bền vững để AI luôn nhớ chính xác đang chạy đến mẫu ngữ pháp nào + từ vựng nào.
 */
async function ensureCheckpointTable(): Promise<void> {
  await executeSql(`
    CREATE TABLE IF NOT EXISTS gemini_combo_regen_checkpoint (
      checkpoint_key VARCHAR(64) PRIMARY KEY,
      last_grammar_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
      last_vocabulary_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
      last_grammar_title_ja VARCHAR(255) NULL,
      last_vocab_surface VARCHAR(120) NULL,
      last_model_used VARCHAR(120) NULL,
      status ENUM('RUNNING','PAUSED_QUOTA','COMPLETED','ERROR') NOT NULL DEFAULT 'RUNNING',
      total_updated INT NOT NULL DEFAULT 0,
      total_rejected INT NOT NULL DEFAULT 0,
      total_duplicates_skipped INT NOT NULL DEFAULT 0,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function loadCheckpoint(): Promise<RegenCheckpoint> {
  const row = await queryOne(
    "SELECT * FROM gemini_combo_regen_checkpoint WHERE checkpoint_key = ?",
    [CHECKPOINT_KEY],
  );
  if (!row) {
    return {
      lastGrammarId: 0,
      lastVocabularyId: 0,
      lastGrammarTitleJa: null,
      lastVocabSurface: null,
      lastModelUsed: null,
      status: "RUNNING",
      totalUpdated: 0,
      totalRejected: 0,
      totalDuplicatesSkipped: 0,
    };
  }
  return {
    lastGrammarId: Number(row.last_grammar_id ?? 0),
    lastVocabularyId: Number(row.last_vocabulary_id ?? 0),
    lastGrammarTitleJa: row.last_grammar_title_ja
      ? String(row.last_grammar_title_ja)
      : null,
    lastVocabSurface: row.last_vocab_surface
      ? String(row.last_vocab_surface)
      : null,
    lastModelUsed: row.last_model_used ? String(row.last_model_used) : null,
    status: String(row.status ?? "RUNNING"),
    totalUpdated: Number(row.total_updated ?? 0),
    totalRejected: Number(row.total_rejected ?? 0),
    totalDuplicatesSkipped: Number(row.total_duplicates_skipped ?? 0),
  };
}

async function saveCheckpoint(cp: RegenCheckpoint): Promise<void> {
  await executeSql(
    `INSERT INTO gemini_combo_regen_checkpoint
      (checkpoint_key, last_grammar_id, last_vocabulary_id, last_grammar_title_ja, last_vocab_surface,
       last_model_used, status, total_updated, total_rejected, total_duplicates_skipped)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       last_grammar_id = VALUES(last_grammar_id),
       last_vocabulary_id = VALUES(last_vocabulary_id),
       last_grammar_title_ja = VALUES(last_grammar_title_ja),
       last_vocab_surface = VALUES(last_vocab_surface),
       last_model_used = VALUES(last_model_used),
       status = VALUES(status),
       total_updated = VALUES(total_updated),
       total_rejected = VALUES(total_rejected),
       total_duplicates_skipped = VALUES(total_duplicates_skipped),
       updated_at = NOW()`,
    [
      CHECKPOINT_KEY,
      cp.lastGrammarId,
      cp.lastVocabularyId,
      cp.lastGrammarTitleJa,
      cp.lastVocabSurface,
      cp.lastModelUsed,
      cp.status,
      cp.totalUpdated,
      cp.totalRejected,
      cp.totalDuplicatesSkipped,
    ],
  );
}

/**
 * Xây dựng systemPrompt ĐỘNG có truyền đầy đủ tham số:
 * - Ngữ pháp đang xử lý (tên, công thức, ý nghĩa, sắc thái, quy tắc vế sau, ngoại lệ)
 * - Danh sách chi tiết từng từ vựng + cụm ghép chuẩn dự kiến (từ vựng nào nối với ngữ pháp nào)
 * - Danh sách câu ví dụ / vế sau ĐÃ DÙNG để Gemini tuyệt đối không trả về kết quả trùng lặp.
 */
function buildSystemPrompt(params: {
  grammar: GrammarItem;
  ruleFormula: string;
  items: BatchVocabParam[];
  forbiddenExamples: string[];
  forbiddenTails: string[];
  rejectedDuplicates?: string[];
}): string {
  const pairGuide = params.items
    .map(
      (it, idx) =>
        `  ${idx + 1}. [vocabulary_id=${it.vocabularyId}] Từ vựng: 「${it.surface}」 (${it.hiragana} — ${it.wordType}, nghĩa: "${it.meaningVi}")` +
        ` => Ghép với ngữ pháp 「${params.grammar.titleJa}」 thành cụm: 「${it.expectedSegmentJa}」 (${it.expectedSegmentKana})` +
        ` | Nghĩa cụm: "${it.expectedSegmentMeaningVi}"` +
        ` | Quy tắc chia: ${it.requiredConjugation} (${it.transformationRuleVi})` +
        (it.followingClauseHintVi
          ? ` | Gợi ý vế sau: ${it.followingClauseHintVi}`
          : ""),
    )
    .join("\n");

  const lines: string[] = [
    "Bạn là chuyên gia ngôn ngữ Nhật Bản (JLPT N5–N1) và giáo viên biên soạn giáo trình tiếng Nhật chuẩn bản ngữ.",
    "",
    "=== THÔNG TIN MẪU NGỮ PHÁP ĐANG BIÊN SOẠN ===",
    `- Grammar ID: ${params.grammar.id} (${params.grammar.jlptCode})`,
    `- Mẫu ngữ pháp: ${params.grammar.titleJa}`,
    `- Công thức kết hợp: ${params.ruleFormula}`,
    `- Ý nghĩa tiếng Việt: ${params.grammar.meaningVi}`,
    `- Tóm tắt cách dùng: ${params.grammar.summaryVi}`,
    `- Quy tắc mệnh đề/vế đi kèm: ${params.grammar.followingClauseRuleVi}`,
  ];

  if (params.grammar.nuanceVi) {
    lines.push(`- Sắc thái biểu đạt: ${params.grammar.nuanceVi}`);
  }
  if (params.grammar.exceptionsVi) {
    lines.push(`- Lưu ý / Ngoại lệ cần tránh: ${params.grammar.exceptionsVi}`);
  }

  lines.push(
    "",
    "=== DANH SÁCH TỪ VỰNG PHẢI GHÉP VỚI NGỮ PHÁP TRÊN ===",
    pairGuide,
    "",
    "=== QUY TẮC BẮT BUỘC ===",
    "1. Mỗi từ vựng trong danh sách PHẢI sử dụng đúng cụm ghép đã chỉ định (đúng chia thể, đúng trợ từ, không lặp する như 運動するしていません) và đặt trong một câu hoàn chỉnh tự nhiên 100% như người Nhật nói hằng ngày.",
    "2. TUYỆT ĐỐI KHÔNG ĐƯỢC TRÙNG LẶP: Mỗi từ vựng phải có một câu ví dụ, chủ ngữ, đối tượng, vế sau và hoàn cảnh HOÀN TOÀN KHÁC NHAU — không trùng với các từ khác trong danh sách và không trùng với bất kỳ câu/vế nào đã dùng trước đó.",
    '3. Trường "hiragana" phải là 100% Hiragana/Katakana + dấu câu (TUYỆT ĐỐI KHÔNG còn sót chữ Hán Kanji).',
    '4. Trường "vietnamese_translation" phải dịch tự nhiên, đúng nghĩa toàn câu và sắc thái của mẫu ngữ pháp, không dịch máy từng từ.',
    '5. Trường "grammar_explanation" giải thích ngắn gọn rõ ràng cách dùng mẫu ngữ pháp và quan hệ logic giữa các vế trong chính câu này.',
    '6. Trường "vocabulary_explanation" giải thích nghĩa từ vựng và cách chia thể/kết hợp cụ thể trong chính câu này.',
    '7. Trường "usage_context" nêu rõ hoàn cảnh thực tế cụ thể (gia đình, công ty, trường học, nhà hàng, du lịch, bệnh viện, mua sắm, giao thông, bạn bè...).',
    '8. Trả về đúng JSON hợp lệ dạng: {"items": [{"vocabulary_id": number, "japanese_example": string, "hiragana": string, "vietnamese_translation": string, "grammar_explanation": string, "vocabulary_explanation": string, "usage_context": string}]}',
  );

  if (params.forbiddenExamples.length > 0) {
    lines.push(
      "",
      "=== CÁC CÂU VÍ DỤ ĐÃ TỒN TẠI CỦA NGỮ PHÁP NÀY (TUYỆT ĐỐI KHÔNG ĐƯỢC LẶP LẠI) ===",
      ...params.forbiddenExamples.slice(-30).map((ex) => `- ${ex}`),
    );
  }

  if (params.forbiddenTails.length > 0) {
    lines.push(
      "",
      "=== CÁC VẾ SAU ĐÃ DÙNG (KHÔNG TÁI SỬ DỤNG CÙNG VẾ SAU) ===",
      params.forbiddenTails.slice(-25).join(" | "),
    );
  }

  if (params.rejectedDuplicates && params.rejectedDuplicates.length > 0) {
    lines.push(
      "",
      "=== CẢNH BÁO RETRY: CÁC CÂU SAU VỪA BỊ TỪ CHỐI VÌ TRÙNG LẶP — HÃY TẠO CÂU & TÌNH HUỐNG MỚI HOÀN TOÀN ===",
      ...params.rejectedDuplicates.map((ex) => `- TRÙNG: ${ex}`),
    );
  }

  return lines.join("\n");
}

async function callGeminiBatch(params: {
  model: string;
  grammar: GrammarItem;
  ruleFormula: string;
  items: BatchVocabParam[];
  forbiddenExamples: string[];
  forbiddenTails: string[];
  rejectedDuplicates?: string[];
}): Promise<{ modelUsed: string; items: GeminiBatchItem[] }> {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY chưa được cấu hình trong apps/backend/.env",
    );
  }

  const systemPrompt = buildSystemPrompt({
    grammar: params.grammar,
    ruleFormula: params.ruleFormula,
    items: params.items,
    forbiddenExamples: params.forbiddenExamples,
    forbiddenTails: params.forbiddenTails,
    rejectedDuplicates: params.rejectedDuplicates,
  });

  const userPrompt = JSON.stringify(
    {
      task: `Tạo ${params.items.length} câu ví dụ tiếng Nhật hoàn toàn khác nhau, không trùng lặp cho ngữ pháp "${params.grammar.titleJa}" (${params.ruleFormula}) ghép lần lượt với từng từ vựng bên dưới.`,
      grammar_id: params.grammar.id,
      grammar_title_ja: params.grammar.titleJa,
      grammar_formula_ja: params.ruleFormula,
      grammar_meaning_vi: params.grammar.meaningVi,
      jlpt: params.grammar.jlptCode,
      vocabularies: params.items.map((it) => ({
        vocabulary_id: it.vocabularyId,
        word: it.surface,
        hiragana: it.hiragana,
        meaning_vi: it.meaningVi,
        word_type: it.wordType,
        expected_combination_ja: it.expectedSegmentJa,
        expected_combination_kana: it.expectedSegmentKana,
        expected_combination_meaning_vi: it.expectedSegmentMeaningVi,
      })),
    },
    null,
    2,
  );

  const candidateModels = Array.from(
    new Set(
      [
        "gemini-flash-lite-latest",
        "gemini-flash-latest",
        params.model,
        "gemini-3-flash-preview",
      ].filter(Boolean),
    ),
  );
  let lastError = "Unknown Gemini error";

  for (const model of candidateModels) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      let resp: Response;
      try {
        resp = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(90000),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: params.rejectedDuplicates?.length ? 0.9 : 0.78,
              responseMimeType: "application/json",
            },
          }),
        });
      } catch (fetchErr) {
        lastError = `Fetch/Timeout error (${model}): ${(fetchErr as Error).message}`;
        await sleep(2000 * attempt);
        continue;
      }

      if (resp.status === 404) {
        lastError = `Model ${model} returned 404`;
        break;
      }
      if (resp.status === 429 || resp.status >= 500) {
        const bodyTxt = await resp.text().catch(() => "");
        lastError = `HTTP ${resp.status} (${model}): ${bodyTxt.slice(0, 200)}`;
        await sleep(4000 * attempt);
        continue;
      }
      if (!resp.ok) {
        const bodyTxt = await resp.text().catch(() => "");
        throw new Error(
          `Gemini API HTTP ${resp.status} (${model}): ${bodyTxt.slice(0, 300)}`,
        );
      }

      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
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
  await ensureCheckpointTable();

  const limitArg = process.argv.find((a) => a.startsWith("--limit-grammars="));
  const maxGrammars = limitArg
    ? Math.max(1, parseInt(limitArg.split("=")[1] ?? "5", 10))
    : 99999;
  const resetCheckpoint = process.argv.includes("--reset-checkpoint");
  const fromGrammarArg = process.argv.find((a) =>
    a.startsWith("--from-grammar="),
  );
  const fromGrammarOverride = fromGrammarArg
    ? parseInt(fromGrammarArg.split("=")[1] ?? "0", 10)
    : null;
  const batchSize = 8;

  let checkpoint = resetCheckpoint
    ? {
        lastGrammarId: 0,
        lastVocabularyId: 0,
        lastGrammarTitleJa: null,
        lastVocabSurface: null,
        lastModelUsed: env.GEMINI_MODEL,
        status: "RUNNING",
        totalUpdated: 0,
        totalRejected: 0,
        totalDuplicatesSkipped: 0,
      }
    : await loadCheckpoint();

  if (fromGrammarOverride && fromGrammarOverride > 0) {
    checkpoint = {
      ...checkpoint,
      lastGrammarId: fromGrammarOverride - 1,
      lastVocabularyId: 0,
      status: "RUNNING",
    };
  }

  if (checkpoint.lastGrammarId > 0) {
    console.log(
      `[Resume Checkpoint] Tiếp tục sau grammar_id=${checkpoint.lastGrammarId} (${checkpoint.lastGrammarTitleJa ?? "?"}), vocabulary_id=${checkpoint.lastVocabularyId} (${checkpoint.lastVocabSurface ?? "?"}) | Đã cập nhật trước đó: ${checkpoint.totalUpdated}`,
    );
  } else {
    console.log("[Start] Bắt đầu chạy từ đầu (checkpoint = 0).");
  }

  const [
    pendingRows,
    existingExampleRows,
    grammarRows,
    patternRows,
    ruleRows,
    vocabRows,
    tagRows,
  ] = await Promise.all([
    queryRows(
      `SELECT grammar_id, vocabulary_id
         FROM grammar_vocab_combinations
         WHERE validation_status = 'APPROVED'
           AND ai_model NOT LIKE 'gemini%'
           AND (grammar_id > ? OR (grammar_id = ? AND vocabulary_id > ?))
         ORDER BY grammar_id ASC, vocabulary_id ASC`,
      [
        checkpoint.lastGrammarId,
        checkpoint.lastGrammarId,
        checkpoint.lastVocabularyId,
      ],
    ),
    queryRows(
      `SELECT grammar_id, japanese_example, vietnamese_translation
         FROM grammar_vocab_combinations
         WHERE validation_status = 'APPROVED' AND japanese_example IS NOT NULL AND japanese_example != ''`,
    ),
    queryRows(
      `SELECT g.*, jl.code AS jlpt_code, ls.lesson_number
         FROM grammar g
         JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
         LEFT JOIN lessons ls ON ls.id = g.lesson_id
         WHERE g.is_official = 1`,
    ),
    queryRows(
      "SELECT * FROM grammar_patterns ORDER BY grammar_id ASC, pattern_order ASC",
    ),
    queryRows(
      `SELECT gc.*, wt.code AS word_type_code, vg.code AS verb_group_code
         FROM grammar_compatibility gc
         JOIN word_types wt ON wt.id = gc.word_type_id
         LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id
         ORDER BY gc.grammar_id ASC, gc.id ASC`,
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
         WHERE v.is_official = 1`,
    ),
    queryRows("SELECT vocabulary_id, tag FROM vocabulary_tags"),
  ]);

  // Bộ nhớ chống trùng lặp toàn hệ thống & theo từng ngữ pháp
  const usedGlobalSentences = new Set<string>();
  const usedRawExamplesByGrammar = new Map<number, string[]>();
  const usedTailsByGrammar = new Map<number, Set<string>>();
  const usedTranslationsByGrammar = new Map<number, Set<string>>();

  const registerExample = (gid: number, ja: string, vi: string) => {
    const jaKey = normalizeSentenceKey(ja);
    if (jaKey) usedGlobalSentences.add(jaKey);

    const rawList = usedRawExamplesByGrammar.get(gid) ?? [];
    rawList.push(ja.trim());
    usedRawExamplesByGrammar.set(gid, rawList);

    const tail = extractTailClauseKey(ja);
    if (tail) {
      const tailSet = usedTailsByGrammar.get(gid) ?? new Set<string>();
      tailSet.add(tail);
      usedTailsByGrammar.set(gid, tailSet);
    }

    const viKey = normalizeSentenceKey(vi);
    if (viKey) {
      const viSet = usedTranslationsByGrammar.get(gid) ?? new Set<string>();
      viSet.add(viKey);
      usedTranslationsByGrammar.set(gid, viSet);
    }
  };

  for (const ex of existingExampleRows) {
    registerExample(
      Number(ex.grammar_id),
      String(ex.japanese_example ?? ""),
      String(ex.vietnamese_translation ?? ""),
    );
  }

  const isDuplicateExample = (
    gid: number,
    ja: string,
    vi: string,
  ): string | null => {
    const jaKey = normalizeSentenceKey(ja);
    if (!jaKey || usedGlobalSentences.has(jaKey)) {
      return `Câu tiếng Nhật trùng với câu đã tồn tại: "${ja}"`;
    }
    const tail = extractTailClauseKey(ja);
    if (tail && usedTailsByGrammar.get(gid)?.has(tail)) {
      return `Trùng vế sau "${tail}" đã dùng trong cùng ngữ pháp`;
    }
    const viKey = normalizeSentenceKey(vi);
    if (viKey && usedTranslationsByGrammar.get(gid)?.has(viKey)) {
      return `Bản dịch tiếng Việt trùng với câu đã có trong cùng ngữ pháp`;
    }
    return null;
  };

  const patternsByGrammar = new Map<number, GrammarItem["patterns"]>();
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
      prefixJa: String(r.prefix_ja ?? ""),
      suffixJa: String(r.suffix_ja ?? ""),
      suffixKana: String(r.suffix_kana ?? ""),
      requiredTag: r.required_tag ? String(r.required_tag) : null,
      excludedTag: r.excluded_tag ? String(r.excluded_tag) : null,
      transitivityFilter:
        (r.transitivity_filter as "any" | "transitive" | "intransitive") ??
        "any",
      followingClauseType: String(r.following_clause_type),
      followingClauseHintVi: String(r.following_clause_hint_vi),
      transformationRuleVi: String(r.transformation_rule_vi),
      exceptionNotesVi: r.exception_notes_vi
        ? String(r.exception_notes_vi)
        : null,
      exampleBaseJa: r.example_base_ja ? String(r.example_base_ja) : null,
      exampleTransformedJa: r.example_transformed_ja
        ? String(r.example_transformed_ja)
        : null,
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

  const byGrammar = new Map<number, number[]>();
  for (const r of pendingRows) {
    const gid = Number(r.grammar_id);
    const list = byGrammar.get(gid) ?? [];
    list.push(Number(r.vocabulary_id));
    byGrammar.set(gid, list);
  }

  const targetGrammarIds = Array.from(byGrammar.keys()).slice(0, maxGrammars);
  let grammarsDone = 0;
  let totalUpdatedByGemini = checkpoint.totalUpdated;
  let totalRejectedByValidator = checkpoint.totalRejected;
  let totalDuplicatesSkipped = checkpoint.totalDuplicatesSkipped;
  let totalBatchErrors = 0;
  let lastModelUsed = checkpoint.lastModelUsed || env.GEMINI_MODEL;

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
        payload: BatchVocabParam;
      }> = [];

      for (const vid of slice) {
        const v = vocabMap.get(vid);
        if (!v) continue;
        const rule = g.compatibilityRules.find(
          (r) =>
            r.wordTypeCode === v.wordTypeCode &&
            (!r.verbGroupCode || r.verbGroupCode === v.verbGroupCode),
        );
        if (!rule) continue;

        const conjugation = conjugateWord(
          {
            kanji: v.kanji,
            hiragana: v.hiragana,
            wordTypeCode: v.wordTypeCode,
            verbGroupCode: v.verbGroupCode,
          },
          rule.requiredConjugation,
        );
        const composition = resolveGrammarComposition({
          grammar: g,
          rule,
          vocabulary: v,
          conjugation,
        });

        batchInputs.push({
          v,
          rule,
          payload: {
            vocabularyId: v.id,
            surface: v.kanji || v.hiragana,
            hiragana: v.hiragana,
            meaningVi: v.primaryMeaningVi,
            wordType: v.wordTypeNameVi,
            requiredConjugation: rule.requiredConjugation,
            expectedSegmentJa: composition.expectedSegmentKanji,
            expectedSegmentKana: composition.expectedSegmentKana,
            expectedSegmentMeaningVi: composition.expectedSegmentMeaningVi,
            transformationRuleVi: rule.transformationRuleVi,
            followingClauseHintVi: rule.followingClauseHintVi,
          },
        });
      }

      if (batchInputs.length === 0) continue;

      try {
        let pendingForBatch = batchInputs;
        let rejectedDuplicates: string[] = [];

        // Tối đa 3 lượt (1 lượt chính + 2 lượt retry riêng cho các câu bị trùng lặp)
        for (
          let round = 1;
          round <= 3 && pendingForBatch.length > 0;
          round += 1
        ) {
          const { modelUsed, items } = await callGeminiBatch({
            model: lastModelUsed,
            grammar: g,
            ruleFormula: formulaJa,
            items: pendingForBatch.map((b) => b.payload),
            forbiddenExamples: usedRawExamplesByGrammar.get(gid) ?? [],
            forbiddenTails: Array.from(usedTailsByGrammar.get(gid) ?? []),
            rejectedDuplicates:
              rejectedDuplicates.length > 0 ? rejectedDuplicates : undefined,
          });
          lastModelUsed = modelUsed;

          const respMap = new Map<number, GeminiBatchItem>();
          for (const it of items) respMap.set(Number(it.vocabulary_id), it);

          const nextRetry: typeof batchInputs = [];
          const roundDupes: string[] = [];

          for (const b of pendingForBatch) {
            const gen = respMap.get(b.v.id);
            if (!gen || !gen.japanese_example || !gen.vietnamese_translation) {
              if (round < 3) nextRetry.push(b);
              continue;
            }

            const jaTrim = gen.japanese_example.trim();
            const viTrim = gen.vietnamese_translation.trim();

            // Chặn trùng lặp NGHIÊM NGẶT trước khi kiểm định & lưu
            const dupReason = isDuplicateExample(gid, jaTrim, viTrim);
            if (dupReason) {
              roundDupes.push(`${jaTrim} (${dupReason})`);
              if (round < 3) {
                nextRetry.push(b);
              } else {
                totalDuplicatesSkipped += 1;
              }
              continue;
            }

            const cleanedHira = resolveSegmentKana(gen.hiragana || "");
            const verdict = validateGrammarVocabCombination({
              grammar: g,
              rule: b.rule,
              vocabulary: b.v,
              draft: {
                grammar_id: String(g.id),
                vocabulary_id: String(b.v.id),
                combination_pattern: formulaJa,
                japanese_example: jaTrim,
                hiragana: cleanedHira,
                vietnamese_translation: viTrim,
                grammar_explanation: (gen.grammar_explanation || "").trim(),
                vocabulary_explanation: (
                  gen.vocabulary_explanation || ""
                ).trim(),
                usage_context: (gen.usage_context || "").trim(),
                conjugated_segment_ja: b.payload.expectedSegmentJa,
              },
            });

            if (verdict.status === "APPROVED") {
              await executeSql(
                `UPDATE grammar_vocab_combinations
                 SET japanese_example = ?, hiragana = ?, vietnamese_translation = ?,
                     grammar_explanation = ?, vocabulary_explanation = ?, usage_context = ?,
                     grammar_score = ?, vocabulary_score = ?, semantic_score = ?,
                     naturalness_score = ?, translation_score = ?, reading_score = ?,
                     validation_reason = 'Đã tạo mới bằng Gemini AI (kèm tham số ghép chi tiết, chống trùng lặp) và vượt qua kiểm định độc lập 2 bước.',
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
                ],
              );
              await executeSql(
                `INSERT INTO grammar_vocab_combination_history
                  (grammar_id, vocabulary_id, action_type, previous_status, new_status, japanese_example,
                   scores_json, errors_json, reason, ai_model, validation_version)
                 VALUES (?, ?, 'AI_VALIDATE', 'APPROVED', 'APPROVED', ?, ?, '[]', 'Tạo lại bằng Gemini AI + chống trùng lặp + Validator độc lập.', ?, ?)`,
                [
                  g.id,
                  b.v.id,
                  verdict.japanese_example,
                  JSON.stringify(verdict.scores),
                  modelUsed,
                  GEMINI_VALIDATION_VERSION,
                ],
              );
              registerExample(
                gid,
                verdict.japanese_example,
                verdict.vietnamese_translation,
              );
              totalUpdatedByGemini += 1;
            } else {
              totalRejectedByValidator += 1;
            }
          }

          pendingForBatch = nextRetry;
          rejectedDuplicates = roundDupes;
          if (pendingForBatch.length > 0) {
            console.log(
              `[Dedup Retry ${round}/2] grammar=${gid} (${g.titleJa}) retrying ${pendingForBatch.length} duplicate/missing items...`,
            );
            await sleep(1000);
          }
        }

        // Lưu checkpoint ngay sau mỗi batch để lần sau chạy tiếp đúng vị trí!
        const lastItem = batchInputs[batchInputs.length - 1]!;
        checkpoint = {
          lastGrammarId: gid,
          lastVocabularyId: lastItem.v.id,
          lastGrammarTitleJa: g.titleJa,
          lastVocabSurface: lastItem.payload.surface,
          lastModelUsed,
          status: "RUNNING",
          totalUpdated: totalUpdatedByGemini,
          totalRejected: totalRejectedByValidator,
          totalDuplicatesSkipped,
        };
        await saveCheckpoint(checkpoint);

        console.log(
          `[Gemini Batch OK] grammar=${gid} (${g.titleJa}) lastVocab=${lastItem.v.id} (${lastItem.payload.surface}) totalUpdated=${totalUpdatedByGemini} rejected=${totalRejectedByValidator} dupesSkipped=${totalDuplicatesSkipped} model=${lastModelUsed}`,
        );
        await sleep(1000);
      } catch (err) {
        totalBatchErrors += 1;
        const msg = (err as Error).message;
        console.error(`[Batch error grammar=${gid}]: ${msg}`);
        if (/HTTP 429/.test(msg) && totalBatchErrors >= 5) {
          await saveCheckpoint({
            lastGrammarId: checkpoint.lastGrammarId,
            lastVocabularyId: checkpoint.lastVocabularyId,
            lastGrammarTitleJa: checkpoint.lastGrammarTitleJa,
            lastVocabSurface: checkpoint.lastVocabSurface,
            lastModelUsed,
            status: "PAUSED_QUOTA",
            totalUpdated: totalUpdatedByGemini,
            totalRejected: totalRejectedByValidator,
            totalDuplicatesSkipped,
          });
          console.log(
            "[Quota Guard] Đã lưu checkpoint PAUSED_QUOTA — chạy lại script lần sau sẽ tiếp tục đúng vị trí đang dừng.",
          );
          process.exit(0);
        }
        if (
          totalBatchErrors >= 8 &&
          totalUpdatedByGemini === checkpoint.totalUpdated
        ) {
          throw err;
        }
      }
    }

    grammarsDone += 1;
    if (grammarsDone % 10 === 0 || grammarsDone === targetGrammarIds.length) {
      console.log(
        `[Progress] grammars=${grammarsDone}/${targetGrammarIds.length} updated=${totalUpdatedByGemini} rejectedByValidator=${totalRejectedByValidator} dupesSkipped=${totalDuplicatesSkipped} batchErrors=${totalBatchErrors} model=${lastModelUsed}`,
      );
    }
  }

  // Cập nhật trạng thái COMPLETED nếu đã hết toàn bộ pending
  if (targetGrammarIds.length < maxGrammars) {
    const finalCp = await loadCheckpoint();
    await saveCheckpoint({
      ...finalCp,
      lastModelUsed,
      status: "COMPLETED",
      totalUpdated: totalUpdatedByGemini,
      totalRejected: totalRejectedByValidator,
      totalDuplicatesSkipped,
    });
  }

  console.log(
    JSON.stringify(
      {
        modelUsed: lastModelUsed,
        grammarsProcessed: grammarsDone,
        totalUpdatedByGemini,
        totalRejectedByValidator,
        totalDuplicatesSkipped,
        totalBatchErrors,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
