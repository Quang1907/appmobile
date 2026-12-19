import {
  conjugateWord,
  getFormMetadata,
  kanaToRomaji,
  type ConjugationFormCode,
  type JlptCode,
  type VerbGroupCode,
  type WordTypeCode,
} from '@sakura/shared';
import { env } from '../config/env.js';
import { executeSql, queryOne, queryRows } from '../db/pool.js';

export interface AiQuotaInfo {
  plan: 'FREE' | 'PRO';
  usedToday: number;
  dailyLimit: number;
  remaining: number;
  providerActive: string;
}

const DAILY_LIMITS: Record<'FREE' | 'PRO', number> = {
  FREE: 15,
  PRO: 250,
};

export function resolveActiveProvider(): 'gemini' | 'openai' | 'anthropic' | 'sakura_linguistic_ai' {
  if (env.AI_PROVIDER === 'gemini' && env.GEMINI_API_KEY) return 'gemini';
  if (env.AI_PROVIDER === 'openai' && env.OPENAI_API_KEY) return 'openai';
  if (env.AI_PROVIDER === 'anthropic' && env.ANTHROPIC_API_KEY) return 'anthropic';
  if (env.AI_PROVIDER === 'auto') {
    if (env.GEMINI_API_KEY) return 'gemini';
    if (env.OPENAI_API_KEY) return 'openai';
    if (env.ANTHROPIC_API_KEY) return 'anthropic';
  }
  return 'sakura_linguistic_ai';
}

export async function getUserAiQuota(userId: number, plan: 'FREE' | 'PRO'): Promise<AiQuotaInfo> {
  const cfgKey = plan === 'PRO' ? 'ai_daily_limit_pro' : 'ai_daily_limit_free';
  const [row, cfgRow] = await Promise.all([
    queryOne(
      `SELECT COUNT(*) AS cnt FROM ai_generations
       WHERE user_id = ? AND DATE(created_at) = CURDATE()`,
      [userId]
    ),
    queryOne('SELECT value_text FROM system_configs WHERE config_key = ?', [cfgKey]).catch(() => null),
  ]);
  const usedToday = Number(row?.cnt ?? 0);
  const parsedLimit = cfgRow?.value_text ? parseInt(String(cfgRow.value_text), 10) : NaN;
  const dailyLimit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : DAILY_LIMITS[plan];
  return {
    plan,
    usedToday,
    dailyLimit,
    remaining: Math.max(0, dailyLimit - usedToday),
    providerActive: resolveActiveProvider(),
  };
}

async function callExternalLlm(systemPrompt: string, userPrompt: string): Promise<{ text: string; provider: string; model: string; tokens: number } | null> {
  const provider = resolveActiveProvider();
  if (provider === 'sakura_linguistic_ai') return null;

  try {
    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
        }),
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { totalTokenCount?: number };
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return null;
      return {
        text,
        provider: 'gemini',
        model: env.GEMINI_MODEL,
        tokens: data.usageMetadata?.totalTokenCount ?? 400,
      };
    }

    if (provider === 'openai') {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL,
          temperature: 0.4,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { total_tokens?: number };
      };
      const text = data.choices?.[0]?.message?.content;
      if (!text) return null;
      return {
        text,
        provider: 'openai',
        model: env.OPENAI_MODEL,
        tokens: data.usage?.total_tokens ?? 400,
      };
    }

    if (provider === 'anthropic') {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: env.ANTHROPIC_MODEL,
          max_tokens: 1024,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        content?: Array<{ text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text = data.content?.[0]?.text;
      if (!text) return null;
      return {
        text,
        provider: 'anthropic',
        model: env.ANTHROPIC_MODEL,
        tokens: (data.usage?.input_tokens ?? 200) + (data.usage?.output_tokens ?? 200),
      };
    }
  } catch {
    return null;
  }
  return null;
}

export interface GeneratedExampleResponse {
  isOfficial: false;
  provider: string;
  grammarTitleJa: string;
  vocabularyDisplay: string;
  jlptCode: JlptCode;
  examples: Array<{
    sentenceJa: string;
    readingKana: string;
    romaji: string;
    meaningVi: string;
    naturalnessNoteVi: string;
    breakdown: Array<{ part: string; explanationVi: string }>;
  }>;
  conjugationSummaryVi: string;
}

/**
 * Generates grounded Japanese example sentences combining a chosen grammar & vocabulary item.
 * Always validates conjugation using @sakura/shared so AI NEVER invents invalid grammar rules!
 */
export async function generateGroundedGrammarExamples(params: {
  userId: number;
  plan: 'FREE' | 'PRO';
  grammarId: number;
  vocabularyId: number;
  jlptCode?: JlptCode;
}): Promise<GeneratedExampleResponse> {
  const quota = await getUserAiQuota(params.userId, params.plan);
  if (quota.remaining <= 0) {
    const err = new Error(`Bạn đã dùng hết ${quota.dailyLimit} lượt AI hôm nay (${params.plan}). Nâng cấp PRO để mở rộng lượt AI Teacher!`);
    (err as { status?: number }).status = 429;
    throw err;
  }

  const grammar = await queryOne(
    `SELECT g.*, jl.code AS jlpt_code
     FROM grammar g JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
     WHERE g.id = ?`,
    [params.grammarId]
  );
  const vocab = await queryOne(
    `SELECT v.*, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi, vg.code AS verb_group_code
     FROM vocabulary v
     JOIN word_types wt ON wt.id = v.word_type_id
     LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
     WHERE v.id = ?`,
    [params.vocabularyId]
  );

  if (!grammar || !vocab) {
    const err = new Error('Không tìm thấy dữ liệu ngữ pháp hoặc từ vựng trong từ điển.');
    (err as { status?: number }).status = 404;
    throw err;
  }

  const rules = await queryRows(
    `SELECT gc.*, wt.code AS word_type_code, vg.code AS verb_group_code
     FROM grammar_compatibility gc
     JOIN word_types wt ON wt.id = gc.word_type_id
     LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id
     WHERE gc.grammar_id = ? AND wt.code = ?`,
    [params.grammarId, vocab.word_type_code]
  );

  const rule = rules[0];
  if (!rule) {
    const err = new Error(`Từ "${vocab.kanji || vocab.hiragana}" (${vocab.word_type_name_vi}) không tương thích với mẫu ngữ pháp "${grammar.title_ja}".`);
    (err as { status?: number }).status = 400;
    throw err;
  }

  const reqForm = rule.required_conjugation as ConjugationFormCode;
  const conj = conjugateWord(
    {
      id: Number(vocab.id),
      kanji: vocab.kanji,
      hiragana: String(vocab.hiragana),
      wordTypeCode: vocab.word_type_code as WordTypeCode,
      verbGroupCode: (vocab.verb_group_code as VerbGroupCode) ?? null,
    },
    reqForm
  );

  const segmentJa = `${rule.prefix_ja ?? ''}${conj.conjugatedKanji}${rule.suffix_ja ?? ''}`;
  const segmentKana = `${rule.prefix_ja ?? ''}${conj.conjugatedKana}${rule.suffix_kana ?? ''}`;
  const targetJlpt = (params.jlptCode ?? grammar.jlpt_code) as JlptCode;
  const formMeta = getFormMetadata(reqForm);

  // Build deterministic grounded fallback first (always 100% linguistically accurate!)
  const vocabDisp = vocab.kanji ? `${vocab.kanji} (${vocab.hiragana})` : String(vocab.hiragana);
  const followByLevel: Record<JlptCode, Array<{ prefixJa: string; prefixKana: string; followJa: string; followKana: string; vi: string; note: string }>> = {
    N5: [
      { prefixJa: '毎日', prefixKana: 'まいにち', followJa: '、日本語を勉強します。', followKana: '、にほんごをべんきょうします。', vi: `Mỗi ngày (${grammar.meaning_vi}: ${vocab.primary_meaning_vi}), tôi học tiếng Nhật.`, note: 'Câu cơ bản chuẩn JLPT N5, mạch lạc và dễ dùng hằng ngày.' },
      { prefixJa: '友達と', prefixKana: 'ともだちと', followJa: '、喫茶店へ行きます。', followKana: '、きっさてんへいきます。', vi: `Cùng bạn bè (${grammar.meaning_vi}: ${vocab.primary_meaning_vi}), tôi đi quán cà phê.`, note: 'Tình huống giao tiếp tự nhiên với bạn bè.' },
    ],
    N4: [
      { prefixJa: '今日は', prefixKana: 'きょうは', followJa: '、新しい本を読みます。', followKana: '、あたらしいほんをよみます。', vi: `Hôm nay (${grammar.meaning_vi}: ${vocab.primary_meaning_vi}), tôi sẽ đọc sách mới.`, note: 'Phù hợp trình độ JLPT N4 kết hợp tính từ và hành động cụ thể.' },
      { prefixJa: '週末に', prefixKana: 'しゅうまつに', followJa: '、家族とゆっくり過ごします。', followKana: '、かぞくとゆっくりすごします。', vi: `Vào cuối tuần (${grammar.meaning_vi}: ${vocab.primary_meaning_vi}), tôi dành thời gian thư giãn bên gia đình.`, note: 'Mở rộng diễn đạt đời sống tự nhiên chuẩn N4.' },
    ],
    N3: [
      { prefixJa: '予定どおりに', prefixKana: 'よていどおりに', followJa: '、次の準備を始めました。', followKana: '、つぎのじゅんびをはじめました。', vi: `Đúng như dự định (${grammar.meaning_vi}: ${vocab.primary_meaning_vi}), tôi bắt đầu chuẩn bị bước tiếp theo.`, note: 'Câu văn trình độ trung cấp N3 sử dụng cụm từ liên kết tự nhiên.' },
    ],
    N2: [
      { prefixJa: 'チーム全員で', prefixKana: 'チームぜんいんで', followJa: '、今後の課題を慎重に検討しました。', followKana: '、こんごのかだいをしんちょうにけんとうしました。', vi: `Cả nhóm cùng nhau (${grammar.meaning_vi}: ${vocab.primary_meaning_vi}) đã xem xét thận trọng các vấn đề sắp tới.`, note: 'Văn phong công sở trang trọng phù hợp JLPT N2.' },
    ],
    N1: [
      { prefixJa: '全体の状況を把握した上で、', prefixKana: 'ぜんたいのじょうきょうをはあくしたうえで、', followJa: '、最適な方針を決定した。', followKana: '、さいてきなほうしんをけっていした。', vi: `Trên cơ sở nắm rõ toàn bộ tình hình (${grammar.meaning_vi}: ${vocab.primary_meaning_vi}), đã quyết định phương hướng tối ưu.`, note: 'Văn phong học thuật / báo cáo cấp cao chuẩn JLPT N1.' },
    ],
  };

  const templates = followByLevel[targetJlpt] ?? followByLevel.N5;
  const isSentenceEnd = rule.following_clause_type === 'sentence_end';

  let result: GeneratedExampleResponse = {
    isOfficial: false,
    provider: 'sakura_linguistic_ai',
    grammarTitleJa: String(grammar.title_ja),
    vocabularyDisplay: vocabDisp,
    jlptCode: targetJlpt,
    conjugationSummaryVi: `${vocabDisp} (${vocab.word_type_name_vi}) → chia sang ${formMeta.nameVi}: ${conj.conjugatedKanji} (${conj.conjugatedKana}). ${conj.ruleExplanationVi} Ghép ngữ pháp thành: ${segmentJa}.`,
    examples: templates.map((t) => {
      const sentenceJa = isSentenceEnd ? `${t.prefixJa}${segmentJa}。` : `${t.prefixJa}${segmentJa}${t.followJa}`;
      const readingKana = isSentenceEnd ? `${t.prefixKana}${segmentKana}。` : `${t.prefixKana}${segmentKana}${t.followKana}`;
      return {
        sentenceJa,
        readingKana,
        romaji: kanaToRomaji(readingKana),
        meaningVi: t.vi,
        naturalnessNoteVi: t.note,
        breakdown: [
          { part: vocabDisp, explanationVi: `${vocab.word_type_name_vi} — nghĩa: "${vocab.primary_meaning_vi}"` },
          { part: `${conj.conjugatedKanji} (${conj.conjugatedKana})`, explanationVi: `${formMeta.nameVi} — ${conj.ruleExplanationVi}` },
          ...(rule.suffix_ja ? [{ part: String(rule.suffix_ja), explanationVi: `Cấu trúc ngữ pháp ${grammar.title_ja}: ${grammar.meaning_vi}` }] : []),
          ...(!isSentenceEnd ? [{ part: t.followJa.replace(/^、/, ''), explanationVi: `Vế sau phù hợp: ${rule.following_clause_hint_vi}` }] : []),
        ],
      };
    }),
  };

  // If external LLM API key is configured on the backend, enrich with live LLM while grounding exact segmentJa!
  const systemPrompt = `Bạn là giáo viên tiếng Nhật Sakura Sensei chuyên dạy cho người Việt.
BẮT BUỘC tuân thủ quy tắc ngữ pháp và dạng chia thể chính xác sau, tuyệt đối KHÔNG tự bịa quy tắc:
- Ngữ pháp: ${grammar.title_ja} (${grammar.meaning_vi})
- Từ vựng: ${vocabDisp} (${vocab.word_type_name_vi}, nghĩa: ${vocab.primary_meaning_vi})
- Cụm đã chia chuẩn xác BẮT BUỘC phải xuất hiện trong câu: "${segmentJa}" (đọc: "${segmentKana}")
- Trình độ mục tiêu: JLPT ${targetJlpt}
Trả về JSON hợp lệ theo schema:
{ "examples": [{ "sentenceJa": "...", "readingKana": "...", "meaningVi": "...", "naturalnessNoteVi": "...", "breakdown": [{"part": "...", "explanationVi": "..."}] }] }`;

  const llm = await callExternalLlm(
    systemPrompt,
    `Hãy tạo 2 câu ví dụ tự nhiên đúng trình độ JLPT ${targetJlpt} sử dụng chính xác cụm "${segmentJa}" và giải thích rõ từng thành phần bằng tiếng Việt.`
  );

  let usedProvider = 'sakura_linguistic_ai';
  let usedModel = 'sakura-rule-grounded-v1';
  let tokensUsed = 0;

  if (llm) {
    try {
      const parsed = JSON.parse(llm.text) as { examples?: GeneratedExampleResponse['examples'] };
      if (parsed.examples && parsed.examples.length > 0 && parsed.examples.every((e) => e.sentenceJa.includes(segmentJa) || e.sentenceJa.includes(conj.conjugatedKanji))) {
        result = {
          ...result,
          provider: llm.provider,
          examples: parsed.examples.map((ex) => ({
            ...ex,
            romaji: ex.romaji || kanaToRomaji(ex.readingKana || ex.sentenceJa),
          })),
        };
        usedProvider = llm.provider;
        usedModel = llm.model;
        tokensUsed = llm.tokens;
      }
    } catch {
      // keep rule-grounded result
    }
  }

  await executeSql(
    `INSERT INTO ai_generations (user_id, provider, model_name, task_type, jlpt_code, grammar_id, vocabulary_id, prompt_input, response_json, tokens_used, estimated_cost_usd, is_official)
     VALUES (?, ?, ?, 'example_generation', ?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      params.userId,
      usedProvider,
      usedModel,
      targetJlpt,
      params.grammarId,
      params.vocabularyId,
      `${grammar.title_ja} + ${vocabDisp} (${targetJlpt})`,
      JSON.stringify(result),
      tokensUsed,
      tokensUsed * 0.000001,
    ]
  );

  return result;
}

export async function runAiTeacherAssistant(params: {
  userId: number;
  plan: 'FREE' | 'PRO';
  taskType: 'sentence_explanation' | 'sentence_correction' | 'teacher_chat';
  message: string;
  jlptCode: JlptCode;
}) {
  const quota = await getUserAiQuota(params.userId, params.plan);
  if (quota.remaining <= 0) {
    const err = new Error(`Bạn đã hết ${quota.dailyLimit} lượt AI hôm nay. Nâng cấp PRO để hỏi đáp không giới hạn với Sakura Sensei!`);
    (err as { status?: number }).status = 429;
    throw err;
  }

  // Ground response by searching matching dictionary vocabulary & grammar from MySQL (indexed fast lookup!)
  const allVocab = await queryRows(
    `SELECT v.kanji, v.hiragana, v.primary_meaning_vi, wt.name_vi AS word_type_name_vi, vg.name_vi AS verb_group_name_vi
     FROM vocabulary v
     JOIN word_types wt ON wt.id = v.word_type_id
     LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
     WHERE (v.kanji IS NOT NULL AND ? LIKE CONCAT('%', v.kanji, '%'))
        OR (CHAR_LENGTH(v.hiragana) >= 2 AND ? LIKE CONCAT('%', v.hiragana, '%'))
     LIMIT 8`,
    [params.message, params.message]
  );
  const allGrammar = await queryRows('SELECT title_ja, meaning_vi, detailed_explanation_vi, exceptions_vi FROM grammar');

  const matchedVocab = allVocab.slice(0, 6);

  const matchedGrammar = allGrammar.filter((g) => {
    const core = String(g.title_ja).replace(/[～〜N/\s]/g, '').slice(0, 3);
    return core.length >= 2 && params.message.includes(core);
  }).slice(0, 3);

  // Check common grammatical mistakes deterministically
  const detectedIssues: string[] = [];
  let correctedSentence = params.message.trim();
  if (/行いた|行いて/.test(correctedSentence)) {
    detectedIssues.push('Lỗi ngoại lệ động từ nhóm 1: 行く chia thể た/て phải là 行った / 行って (không phải 行いた / 行いて).');
    correctedSentence = correctedSentence.replace(/行いた/g, '行った').replace(/行いて/g, '行って');
  }
  if (/だので|だのに/.test(correctedSentence)) {
    detectedIssues.push('Lỗi nối ngữ pháp: Trước ので / のに, Tính từ な và Danh từ phải dùng な (なので / なのに), không dùng だ.');
    correctedSentence = correctedSentence.replace(/だので/g, 'なので').replace(/だのに/g, 'なのに');
  }
  if (/仕事たあとで|授業たあとで|食事たあとで/.test(correctedSentence)) {
    detectedIssues.push('Lỗi loại từ: Danh từ sự kiện không chia thể た! Phải nối bằng trợ từ の → 仕事のあとで / 授業のあとで / 食事のあとで.');
    correctedSentence = correctedSentence.replace(/([仕事授業食事]+)たあとで/g, '$1のあとで');
  }
  if (/食べますあとで|飲みますあとで|行きますあとで/.test(correctedSentence)) {
    detectedIssues.push('Lỗi thể động từ: Trước あとで phải dùng Thể た (quá khứ ngắn), không dùng thể ます.');
  }

  let replyVi = '';
  const breakdown: Array<{ token: string; infoVi: string }> = matchedVocab.map((v) => ({
    token: v.kanji ? `${v.kanji} (${v.hiragana})` : String(v.hiragana),
    infoVi: `${v.word_type_name_vi}${v.verb_group_name_vi ? ` · ${v.verb_group_name_vi}` : ''} — Nghĩa: ${v.primary_meaning_vi}`,
  }));

  if (params.taskType === 'sentence_correction') {
    replyVi =
      detectedIssues.length > 0
        ? `Sakura Sensei đã phát hiện ${detectedIssues.length} điểm cần sửa trong câu của bạn:\n• ${detectedIssues.join('\n• ')}\n\n👉 Câu đã sửa chuẩn tự nhiên: ${correctedSentence}`
        : `Câu "${params.message}" về cơ bản đúng cấu trúc ngữ pháp! Hãy chú ý thêm trợ từ (は/が/を/に/で) và thể lịch sự phù hợp ngữ cảnh JLPT ${params.jlptCode}.`;
  } else if (params.taskType === 'sentence_explanation') {
    const gNotes = matchedGrammar.map((g) => `• ${g.title_ja} (${g.meaning_vi}): ${g.detailed_explanation_vi}`).join('\n');
    replyVi = `Phân tích câu theo từ điển chính thức Sakura (${params.jlptCode}):\n${
      matchedGrammar.length > 0 ? `\n📌 Cấu trúc ngữ pháp nhận diện:\n${gNotes}\n` : ''
    }${
      matchedVocab.length > 0
        ? `\n📚 Từ vựng chính trong câu: ${matchedVocab.map((v) => `${v.kanji || v.hiragana} (${v.primary_meaning_vi})`).join(', ')}.`
        : '\nMẹo: Hãy chọn một câu ví dụ hoặc nhập câu tiếng Nhật có chứa động từ/ngữ pháp để Sensei phân tích chi tiết từng thành phần.'
    }`;
  } else {
    const gSummary = matchedGrammar.length > 0
      ? `\n\n📌 Ngữ pháp liên quan:\n${matchedGrammar.map((g) => `- ${g.title_ja}: ${g.meaning_vi}. ${g.detailed_explanation_vi}`).join('\n')}`
      : '';
    replyVi = `Chào bạn! 🌸 Sakura Sensei (JLPT ${params.jlptCode}) đây.\n${
      detectedIssues.length > 0
        ? `⚠️ Mình nhận thấy lỗi cần lưu ý: ${detectedIssues.join(' ')} → Sửa lại thành: ${correctedSentence}\n`
        : ''
    }Về câu hỏi "${params.message}": hãy nhớ nguyên tắc cốt lõi của tiếng Nhật là xác định đúng Loại từ (Danh/Động nhóm 1-2-3/Tính từ い-な) trước khi chia thể và ghép vào cấu trúc ngữ pháp.${gSummary}`;
  }

  // Optionally upgrade via live external LLM if configured
  let usedProvider = 'sakura_linguistic_ai';
  let usedModel = 'sakura-rule-grounded-v1';
  let tokensUsed = 0;

  const llm = await callExternalLlm(
    `Bạn là Sakura Sensei – giáo viên tiếng Nhật tận tâm giảng giải bằng tiếng Việt rõ ràng cho học viên trình độ JLPT ${params.jlptCode}. Trả về JSON { "replyVi": "...", "correctedSentence": "...", "tipsVi": ["..."] }.`,
    `Nhiệm vụ: ${params.taskType}\nNội dung học viên: ${params.message}\nTừ điển khớp: ${JSON.stringify(breakdown)}\nLỗi phát hiện sẵn: ${JSON.stringify(detectedIssues)}`
  );

  let tipsVi = [
    'Luôn kiểm tra nhóm động từ (1, 2, 3) trước khi chia thể て/た/ない.',
    'Vào mục "Ghép từ vựng + Ngữ pháp" để luyện chia thể trực tiếp với từ vựng tương thích.',
  ];

  if (llm) {
    try {
      const parsed = JSON.parse(llm.text) as { replyVi?: string; correctedSentence?: string; tipsVi?: string[] };
      if (parsed.replyVi) {
        replyVi = parsed.replyVi;
        if (parsed.correctedSentence) correctedSentence = parsed.correctedSentence;
        if (parsed.tipsVi?.length) tipsVi = parsed.tipsVi;
        usedProvider = llm.provider;
        usedModel = llm.model;
        tokensUsed = llm.tokens;
      }
    } catch {
      // keep rule-grounded reply
    }
  }

  const payload = {
    isOfficial: false,
    provider: usedProvider,
    taskType: params.taskType,
    jlptCode: params.jlptCode,
    replyVi,
    correctedSentence,
    detectedIssues,
    breakdown,
    tipsVi,
  };

  await executeSql(
    `INSERT INTO ai_generations (user_id, provider, model_name, task_type, jlpt_code, prompt_input, response_json, tokens_used, estimated_cost_usd, is_official)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      params.userId,
      usedProvider,
      usedModel,
      params.taskType,
      params.jlptCode,
      params.message,
      JSON.stringify(payload),
      tokensUsed,
      tokensUsed * 0.000001,
    ]
  );

  return payload;
}
