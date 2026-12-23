import {
  conjugateWord,
  getFormMetadata,
  isLearnableExerciseWord,
  kanaToRomaji,
  resolveGrammarComposition,
  type ConjugationFormCode,
  type GrammarCompatibilityRule,
  type GrammarCompositionPlan,
  type JlptCode,
  type Transitivity,
  type VerbGroupCode,
  type VocabularyItem,
  type WordParentCategory,
  type WordTypeCode,
} from '@sakura/shared';
import { env } from '../../config/env.js';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';
import {
  classifyGrammar,
  cleanMeaningVi,
  composeGroundedExamples,
  getWordKind,
  VERB_FRAMES,
  verifyExampleMatchesTarget,
} from './exampleComposer.service.js';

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

export interface GeneratedExampleItem {
  sentenceJa: string;
  readingKana: string;
  romaji: string;
  meaningVi: string;
  naturalnessNoteVi: string;
  containsTargetWord: boolean;
  matchedTargetSegment: string;
  breakdown: Array<{ part: string; explanationVi: string }>;
}

export interface GeneratedExampleResponse {
  isOfficial: false;
  provider: string;
  grammarTitleJa: string;
  vocabularyDisplay: string;
  targetSegmentJa: string;
  targetSegmentKana: string;
  jlptCode: JlptCode;
  examples: GeneratedExampleItem[];
  referenceExamples: GeneratedExampleItem[];
  verificationSummary: {
    totalExamples: number;
    allMatchTargetWord: boolean;
    referenceCount: number;
    needsVerification?: boolean;
    verificationReasonVi?: string | null;
    positionLabelVi?: string;
  };
  conjugationSummaryVi: string;
  composition?: GrammarCompositionPlan;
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

  const rawHiragana = String(vocab.hiragana).trim();
  const rawKanji = vocab.kanji ? String(vocab.kanji).trim() : null;
  const AFFIX_RE = /^[~～〜\-・…(（]|[~～〜…\-]$|(\.\.\.|…)/;
  if (!rawHiragana || AFFIX_RE.test(rawHiragana) || (rawKanji && AFFIX_RE.test(rawKanji))) {
    const err = new Error(
      `Mục từ "${rawKanji || rawHiragana}" là tiền tố/hậu tố hoặc ký hiệu giữ chỗ trong từ điển nên không phù hợp để tạo ví dụ chia thể. Hãy chọn một từ đơn độc lập!`
    );
    (err as { status?: number }).status = 400;
    throw err;
  }

  // If a dictionary entry stores alternate readings separated by ";" (e.g. "いく; ゆく"),
  // normalize to its primary reading so direct dictionary navigation still generates clean examples.
  const primaryHiragana = rawHiragana.split(/[;；]/)[0]!.trim();
  if (!primaryHiragana || !isLearnableExerciseWord({ kanji: rawKanji, hiragana: primaryHiragana })) {
    const err = new Error(
      `Mục từ "${rawKanji || rawHiragana}" không có cách đọc đơn hợp lệ để chia thể.`
    );
    (err as { status?: number }).status = 400;
    throw err;
  }

  const [rules, tagRows, patternRows] = await Promise.all([
    queryRows(
      `SELECT gc.*, wt.code AS word_type_code, vg.code AS verb_group_code
       FROM grammar_compatibility gc
       JOIN word_types wt ON wt.id = gc.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id
       WHERE gc.grammar_id = ? AND wt.code = ?`,
      [params.grammarId, vocab.word_type_code]
    ),
    queryRows('SELECT tag FROM vocabulary_tags WHERE vocabulary_id = ?', [params.vocabularyId]),
    queryRows('SELECT id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana FROM grammar_patterns WHERE grammar_id = ? ORDER BY pattern_order ASC', [params.grammarId]),
  ]);

  const vocabTags = new Set(tagRows.map((t) => String(t.tag)));
  const rule = rules.find((r) => {
    if (r.verb_group_code && r.verb_group_code !== vocab.verb_group_code) return false;
    if (r.required_tag && !vocabTags.has(String(r.required_tag))) return false;
    if (r.excluded_tag && vocabTags.has(String(r.excluded_tag))) return false;
    return true;
  });

  if (!rule) {
    const err = new Error(`Từ "${vocab.kanji || vocab.hiragana}" (${vocab.word_type_name_vi}) không tương thích với mẫu ngữ pháp "${grammar.title_ja}".`);
    (err as { status?: number }).status = 400;
    throw err;
  }

  const reqForm = rule.required_conjugation as ConjugationFormCode;
  const conj = conjugateWord(
    {
      id: Number(vocab.id),
      kanji: rawKanji,
      hiragana: primaryHiragana,
      wordTypeCode: vocab.word_type_code as WordTypeCode,
      verbGroupCode: (vocab.verb_group_code as VerbGroupCode) ?? null,
    },
    reqForm
  );

  // 7-step grounded structural analysis: determine grammar position, particle, word order & verification status
  const compatRuleObj: GrammarCompatibilityRule = {
    id: Number(rule.id),
    grammarId: Number(rule.grammar_id),
    wordTypeCode: rule.word_type_code as WordTypeCode,
    verbGroupCode: (rule.verb_group_code as VerbGroupCode) ?? null,
    requiredConjugation: reqForm,
    prefixJa: String(rule.prefix_ja ?? ''),
    suffixJa: String(rule.suffix_ja ?? ''),
    suffixKana: String(rule.suffix_kana ?? ''),
    requiredTag: rule.required_tag ? String(rule.required_tag) : null,
    excludedTag: rule.excluded_tag ? String(rule.excluded_tag) : null,
    transitivityFilter: (rule.transitivity_filter as 'any' | 'transitive' | 'intransitive') ?? 'any',
    followingClauseType: String(rule.following_clause_type ?? 'sentence_end'),
    followingClauseHintVi: String(rule.following_clause_hint_vi ?? ''),
    transformationRuleVi: String(rule.transformation_rule_vi ?? ''),
  };
  const vocabItemObj: VocabularyItem = {
    id: Number(vocab.id),
    canonicalKey: String(vocab.canonical_key ?? primaryHiragana),
    kanji: rawKanji,
    hiragana: primaryHiragana,
    katakana: vocab.katakana ? String(vocab.katakana) : null,
    romaji: String(vocab.romaji ?? kanaToRomaji(primaryHiragana)),
    hanViet: vocab.han_viet ? String(vocab.han_viet) : null,
    primaryMeaningVi: String(vocab.primary_meaning_vi ?? ''),
    primaryMeaningEn: String(vocab.primary_meaning_en ?? ''),
    wordTypeCode: vocab.word_type_code as WordTypeCode,
    wordTypeNameVi: String(vocab.word_type_name_vi ?? ''),
    wordParentCategory: (vocab.word_type_code.startsWith('verb_')
      ? 'verb'
      : vocab.word_type_code.startsWith('adj_')
        ? 'adjective'
        : 'noun') as WordParentCategory,
    verbGroupCode: (vocab.verb_group_code as VerbGroupCode) ?? null,
    transitivity: (vocab.transitivity as Transitivity) ?? 'none',
    jlptCode: (params.jlptCode ?? grammar.jlpt_code) as JlptCode,
    lessonId: vocab.lesson_id ? Number(vocab.lesson_id) : null,
    tags: Array.from(vocabTags),
  };

  const composition = resolveGrammarComposition({
    grammar: {
      id: Number(grammar.id),
      slug: String(grammar.slug ?? ''),
      titleJa: String(grammar.title_ja ?? ''),
      meaningVi: String(grammar.meaning_vi ?? ''),
      patterns: patternRows.map((p) => ({
        id: Number(p.id),
        patternOrder: Number(p.pattern_order),
        formulaJa: String(p.formula_ja ?? ''),
        formulaVi: String(p.formula_vi ?? ''),
        connectorJa: String(p.connector_ja ?? ''),
        connectorKana: String(p.connector_kana ?? ''),
      })),
    },
    rule: compatRuleObj,
    vocabulary: vocabItemObj,
    conjugation: conj,
  });

  const segmentJa = composition.expectedSegmentKanji;
  const segmentKana = composition.expectedSegmentKana;
  const targetJlpt = (params.jlptCode ?? grammar.jlpt_code) as JlptCode;
  const formMeta = getFormMetadata(reqForm);
  const vocabDisp = rawKanji ? `${rawKanji} (${primaryHiragana})` : primaryHiragana;
  const isSentenceEnd =
    composition.position === 'sentence_initial' ||
    composition.position === 'pre_word_argument' ||
    rule.following_clause_type === 'sentence_end';

  const targetVerifySpec = {
    segmentJa,
    segmentKana,
    conjugatedKanji: conj.conjugatedKanji,
    conjugatedKana: conj.conjugatedKana,
    baseKanji: rawKanji,
    baseKana: primaryHiragana,
  };

  // 1. Search authentic MySQL corpus for sentences containing THIS exact word/segment + grammar references
  const [exactCorpusRows, grammarCorpusRows, writingPromptRows] = await Promise.all([
    queryRows(
      `SELECT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi
       FROM sentences s
       WHERE s.is_official = 1
         AND (s.text_ja LIKE ? OR (s.grammar_id = ? AND s.text_ja LIKE ?))
       ORDER BY (s.text_ja LIKE ?) DESC, (s.grammar_id = ?) DESC, CHAR_LENGTH(s.text_ja) ASC
       LIMIT 3`,
      [`%${segmentJa}%`, params.grammarId, `%${conj.conjugatedKanji}%`, `%${segmentJa}%`, params.grammarId]
    ),
    queryRows(
      `SELECT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi
       FROM sentences s
       WHERE s.is_official = 1 AND s.grammar_id = ?
       ORDER BY s.id ASC
       LIMIT 3`,
      [params.grammarId]
    ),
    queryRows(
      `SELECT model_answer_ja, model_answer_kana, model_answer_vi, topic_vi
       FROM writing_prompts
       WHERE is_official = 1 AND grammar_id = ?
       ORDER BY difficulty ASC, id ASC
       LIMIT 2`,
      [params.grammarId]
    ),
  ]);

  const builtExamples: GeneratedExampleItem[] = [];
  const referenceExamples: GeneratedExampleItem[] = [];
  const seenSentences = new Set<string>();

  const pushTargetExample = (ex: Omit<GeneratedExampleItem, 'containsTargetWord' | 'matchedTargetSegment'>) => {
    if (!ex.sentenceJa || seenSentences.has(ex.sentenceJa)) return;
    if (!verifyExampleMatchesTarget(ex, targetVerifySpec)) return;
    seenSentences.add(ex.sentenceJa);
    builtExamples.push({
      ...ex,
      containsTargetWord: true,
      matchedTargetSegment: segmentJa,
    });
  };

  const pushReferenceExample = (ex: Omit<GeneratedExampleItem, 'containsTargetWord' | 'matchedTargetSegment'>) => {
    if (!ex.sentenceJa || seenSentences.has(ex.sentenceJa)) return;
    seenSentences.add(ex.sentenceJa);
    referenceExamples.push({
      ...ex,
      containsTargetWord: false,
      matchedTargetSegment: String(grammar.title_ja),
    });
  };

  // 2. First, add the structurally verified primary composition sentence for position-sensitive patterns
  if (
    composition.position === 'sentence_initial' ||
    composition.position === 'pre_word_argument' ||
    composition.position === 'conjugation_only'
  ) {
    pushTargetExample({
      sentenceJa: composition.suggestedFullSentenceJa,
      readingKana: composition.suggestedFullSentenceKana,
      romaji: kanaToRomaji(composition.suggestedFullSentenceKana),
      meaningVi: composition.suggestedFullSentenceVi,
      naturalnessNoteVi: composition.needsVerification && composition.verificationReasonVi
        ? `⚠️ Cần xác minh ngữ cảnh: ${composition.verificationReasonVi}`
        : `Cấu trúc chuẩn theo vị trí ngữ pháp (${composition.positionLabelVi}): ${composition.analysisStepsVi.join(' ')}`,
      breakdown: [
        ...(composition.leadingJa
          ? [{ part: composition.leadingJa, explanationVi: `${composition.positionLabelVi} (${grammar.meaning_vi})` }]
          : []),
        { part: `${conj.conjugatedKanji} (${conj.conjugatedKana})`, explanationVi: `${vocab.word_type_name_vi} — ${formMeta.nameVi} ("${vocab.primary_meaning_vi}")` },
        ...(composition.trailingJa
          ? [{ part: composition.trailingJa, explanationVi: `Thành phần ngữ pháp sau từ (${grammar.title_ja})` }]
          : []),
      ],
    });
  }

  // 2b. Compose up to 2 verified contextual sentences strictly using the chosen vocabulary + grammar
  const category = classifyGrammar(
    String(grammar.slug ?? ''),
    String(grammar.title_ja ?? ''),
    composition.trailingJa
  );
  const wordKind = getWordKind(String(vocab.word_type_code));
  const frameKey = String(vocab.kanji || vocab.hiragana);
  const frame = VERB_FRAMES[frameKey] ?? VERB_FRAMES[String(vocab.hiragana)] ?? null;
  const cleanVi = cleanMeaningVi(String(vocab.primary_meaning_vi));

  if (
    composition.position !== 'sentence_initial' &&
    composition.position !== 'pre_word_argument'
  ) {
    const composedList = composeGroundedExamples({
      category,
      wordKind,
      wordTypeCode: String(vocab.word_type_code),
      isSentenceEnd,
      segmentJa,
      segmentKana,
      suffixJa: composition.trailingJa,
      frame,
      wordViPhrase: cleanVi,
      wordDisplay: vocabDisp,
      wordTypeNameVi: String(vocab.word_type_name_vi),
      conjugatedDisplay: `${conj.conjugatedKanji} (${conj.conjugatedKana})`,
      formNameVi: formMeta.nameVi,
      grammarTitleJa: String(grammar.title_ja),
      grammarMeaningVi: String(grammar.meaning_vi),
    });

    for (const c of composedList) {
      pushTargetExample({
        sentenceJa: c.sentenceJa,
        readingKana: c.readingKana,
        romaji: kanaToRomaji(c.readingKana),
        meaningVi: c.meaningVi,
        naturalnessNoteVi: c.naturalnessNoteVi,
        breakdown: c.breakdown,
      });
    }
  }

  // 3. Add authentic corpus sentences ONLY if they strictly match the chosen word + segment
  for (const row of exactCorpusRows) {
    if (builtExamples.length >= 3) break;
    const sId = Number(row.id);
    const tokRows = await queryRows(
      'SELECT surface_ja, grammatical_role_vi FROM sentence_words WHERE sentence_id = ? ORDER BY token_order ASC',
      [sId]
    );
    pushTargetExample({
      sentenceJa: String(row.text_ja),
      readingKana: String(row.reading_kana || row.text_ja),
      romaji: String(row.romaji || kanaToRomaji(String(row.reading_kana || row.text_ja))),
      meaningVi: String(row.meaning_vi),
      naturalnessNoteVi: `Câu ví dụ thực tế khớp trực tiếp cụm "${segmentJa}" từ kho ngữ liệu chuẩn JLPT ${targetJlpt}.`,
      breakdown:
        tokRows.length > 0
          ? tokRows.map((t) => ({ part: String(t.surface_ja), explanationVi: String(t.grammatical_role_vi) }))
          : [
              { part: segmentJa, explanationVi: `Cụm ngữ pháp ${grammar.title_ja}: ${grammar.meaning_vi}` },
              { part: vocabDisp, explanationVi: `${vocab.word_type_name_vi} — nghĩa: "${vocab.primary_meaning_vi}"` },
            ],
    });
  }

  // 4. Separate corpus examples of the SAME grammar (with different words) into `referenceExamples`
  //    so they are NEVER misrepresented as examples of the user's selected word!
  for (const row of grammarCorpusRows) {
    if (referenceExamples.length >= 2) break;
    const textJa = String(row.text_ja);
    if (seenSentences.has(textJa)) continue;
    const sId = Number(row.id);
    const tokRows = await queryRows(
      'SELECT surface_ja, grammatical_role_vi FROM sentence_words WHERE sentence_id = ? ORDER BY token_order ASC',
      [sId]
    );
    const itemPayload = {
      sentenceJa: textJa,
      readingKana: String(row.reading_kana || textJa),
      romaji: String(row.romaji || kanaToRomaji(String(row.reading_kana || textJa))),
      meaningVi: String(row.meaning_vi),
      naturalnessNoteVi: `Câu tham khảo cùng mẫu ngữ pháp ${grammar.title_ja} (dùng từ vựng khác để đối chiếu cấu trúc).`,
      breakdown:
        tokRows.length > 0
          ? tokRows.map((t) => ({ part: String(t.surface_ja), explanationVi: String(t.grammatical_role_vi) }))
          : [{ part: String(grammar.title_ja), explanationVi: String(grammar.meaning_vi) }],
    };
    if (verifyExampleMatchesTarget(itemPayload, targetVerifySpec)) {
      pushTargetExample(itemPayload);
    } else {
      pushReferenceExample(itemPayload);
    }
  }

  for (const wp of writingPromptRows) {
    if (referenceExamples.length >= 2) break;
    const textJa = String(wp.model_answer_ja);
    if (seenSentences.has(textJa)) continue;
    const kana = String(wp.model_answer_kana || textJa);
    const itemPayload = {
      sentenceJa: textJa,
      readingKana: kana,
      romaji: kanaToRomaji(kana),
      meaningVi: String(wp.model_answer_vi),
      naturalnessNoteVi: `Câu mẫu luyện viết chuẩn cho mẫu ${grammar.title_ja} (${targetJlpt}) để đối chiếu cấu trúc.`,
      breakdown: [{ part: String(grammar.title_ja), explanationVi: String(grammar.meaning_vi) }],
    };
    if (verifyExampleMatchesTarget(itemPayload, targetVerifySpec)) {
      pushTargetExample(itemPayload);
    } else {
      pushReferenceExample(itemPayload);
    }
  }

  let result: GeneratedExampleResponse = {
    isOfficial: false,
    provider: 'sakura_linguistic_ai',
    grammarTitleJa: String(grammar.title_ja),
    vocabularyDisplay: vocabDisp,
    targetSegmentJa: segmentJa,
    targetSegmentKana: segmentKana,
    jlptCode: targetJlpt,
    conjugationSummaryVi: `${vocabDisp} (${vocab.word_type_name_vi}) → chia sang ${formMeta.nameVi}: ${conj.conjugatedKanji} (${conj.conjugatedKana}). Vị trí ngữ pháp: ${composition.positionLabelVi}. Cụm chuẩn: ${segmentJa}.${composition.needsVerification && composition.verificationReasonVi ? ` [Cần xác minh: ${composition.verificationReasonVi}]` : ''}`,
    examples: builtExamples,
    referenceExamples,
    verificationSummary: {
      totalExamples: builtExamples.length,
      allMatchTargetWord: builtExamples.every((e) => e.containsTargetWord),
      referenceCount: referenceExamples.length,
      needsVerification: composition.needsVerification,
      verificationReasonVi: composition.verificationReasonVi,
      positionLabelVi: composition.positionLabelVi,
    },
    composition,
  };

  // If external LLM API key is configured on the backend, enrich with live LLM while strictly verifying target word!
  const systemPrompt = `Bạn là giáo viên tiếng Nhật Sakura Sensei chuyên dạy cho người Việt.
BẮT BUỘC tuân thủ phân tích cấu trúc & vị trí ngữ pháp sau, tuyệt đối KHÔNG đảo ngược trật tự từ hay tự bịa quy tắc:
- Ngữ pháp: ${grammar.title_ja} (${grammar.meaning_vi})
- Vị trí ngữ pháp trong câu: ${composition.positionLabelVi} (${composition.orderPattern})
- Phân tích cấu trúc: ${composition.analysisStepsVi.join(' ')}
- Từ vựng: ${vocabDisp} (${vocab.word_type_name_vi}, nghĩa: ${vocab.primary_meaning_vi})
- Cụm đã ghép chuẩn xác BẮT BUỘC phải xuất hiện NGUYÊN VẸN trong MỌI câu ví dụ: "${segmentJa}" (đọc: "${segmentKana}")
- Trình độ mục tiêu: JLPT ${targetJlpt}
Trả về JSON hợp lệ theo schema:
{ "examples": [{ "sentenceJa": "...", "readingKana": "...", "meaningVi": "...", "naturalnessNoteVi": "...", "breakdown": [{"part": "...", "explanationVi": "..."}] }] }`;

  const llm = await callExternalLlm(
    systemPrompt,
    `Hãy tạo 2 câu ví dụ tự nhiên đúng trình độ JLPT ${targetJlpt} sử dụng chính xác cụm "${segmentJa}" và giải thích rõ từng thành phần bằng tiếng Việt.`
  );

  let usedProvider = 'sakura_linguistic_ai';
  let usedModel = 'sakura-rule-grounded-v2';
  let tokensUsed = 0;

  if (llm) {
    try {
      const parsed = JSON.parse(llm.text) as { examples?: Array<Omit<GeneratedExampleItem, 'containsTargetWord' | 'matchedTargetSegment'>> };
      const verifiedLlm = (parsed.examples ?? [])
        .filter((e) => verifyExampleMatchesTarget(e, targetVerifySpec))
        .map((ex): GeneratedExampleItem => ({
          ...ex,
          romaji: ex.romaji || kanaToRomaji(ex.readingKana || ex.sentenceJa),
          containsTargetWord: true,
          matchedTargetSegment: segmentJa,
        }));
      if (verifiedLlm.length > 0) {
        result = {
          ...result,
          provider: llm.provider,
          examples: verifiedLlm,
          verificationSummary: {
            totalExamples: verifiedLlm.length,
            allMatchTargetWord: true,
            referenceCount: referenceExamples.length,
          },
        };
        usedProvider = llm.provider;
        usedModel = llm.model;
        tokensUsed = llm.tokens;
      }
    } catch {
      // keep strictly verified rule-grounded result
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

function extractGrammarSearchTokens(rawPattern: string, connectors: string[] = []): string[] {
  const candidates = new Set<string>();
  const addClean = (s: string) => {
    const cleaned = s
      .replace(/[～〜~\[\]()（）「」『』・／/+\sA-Za-z0-9]/g, '')
      .replace(/^[るたでない]+/, '')
      .trim();
    if (cleaned.length >= 2) candidates.add(cleaned);
    for (const part of s.split(/[\/／・、,\s()（）\[\]]+/)) {
      const p = part.replace(/[～〜~A-Za-z0-9+]/g, '').trim();
      if (p.length >= 2) candidates.add(p);
    }
  };
  addClean(rawPattern);
  for (const c of connectors) {
    if (c) addClean(c);
  }
  return Array.from(candidates);
}

function checkTargetGrammarUsed(sentence: string, rawPattern: string, connectors: string[] = []): boolean {
  const normalized = sentence.replace(/\s+/g, '');
  const tokens = extractGrammarSearchTokens(rawPattern, connectors);
  if (tokens.length === 0) return true;
  const variants: Array<[string, string]> = [
    ['あとで', '後で'], ['まえに', '前に'], ['ために', '為に'],
    ['ことができる', 'ことができます'], ['ことができる', 'ことができ'],
    ['なければなりません', 'なければならない'], ['なければなりません', 'なきゃ'],
    ['てもいいです', 'てもいい'], ['てもいいです', 'でもいい'],
    ['てはいけません', 'てはいけない'], ['てはいけません', 'ではいけません'],
    ['と思います', 'と思う'], ['と思います', 'と思っています'],
    ['ています', 'ている'], ['ています', 'てる'],
    ['たいです', 'たい'], ['たい', 'たく'],
    ['ほうがいい', '方がよい'], ['ほうがいい', '方がいい'],
    ['かもしれない', 'かもしれません'], ['つもりです', 'つもり'],
    ['はずです', 'はず'], ['ようです', 'よう'], ['らしいです', 'らしい'],
    ['わけです', 'わけ'], ['べきです', 'べき'],
    ['ざるを得ない', 'ざるをえない'], ['にもかかわらず', 'にも拘わらず'],
    ['おかげで', 'お陰で'], ['かわりに', '代わりに'], ['とおりに', '通りに'],
    ['たびに', '度に'], ['あいだに', '間に'], ['うちに', '内に'],
    ['うえに', '上に'], ['うえで', '上で'], ['だけでなく', 'だけではなく'],
    ['ようにする', 'ようにします'], ['ようにする', 'ようにして'],
    ['ようになる', 'ようになります'], ['ようになる', 'ようになりました'],
    ['てしまう', 'てしまいます'], ['てしまう', 'てしまった'], ['てしまう', 'てしまいました'], ['てしまう', 'でしまった'],
    ['てみる', 'てみます'], ['てみる', 'てみた'], ['てみる', 'てみたい'], ['てみる', 'でみる'],
    ['ておく', 'ておきます'], ['ておく', 'ておいた'], ['ておく', 'でおく'],
    ['てあげる', 'てあげます'], ['てくれる', 'てくれます'], ['てもらう', 'てもらいます'],
    ['やすい', 'やすく'], ['にくい', 'にくく'], ['すぎる', 'すぎます'], ['すぎる', 'すぎた'], ['すぎる', 'すぎました'],
  ];
  for (const tk of tokens) {
    if (normalized.includes(tk)) return true;
    for (const [a, b] of variants) {
      if (tk.includes(a) && normalized.includes(tk.replace(a, b))) return true;
      if (tk.includes(b) && normalized.includes(tk.replace(b, a))) return true;
    }
  }
  return false;
}

interface LinguisticAnalysisResult {
  detectedIssues: string[];
  correctedSentence: string;
  score: number;
  hasJapanese: boolean;
}

function analyzeJapaneseSentence(rawSentence: string): LinguisticAnalysisResult {
  const detectedIssues: string[] = [];
  let corrected = rawSentence.trim();
  const hasJapanese = /[\u3040-\u309f\u30a0-\u30ff\u4e00-\u9faf]/.test(corrected);

  if (!hasJapanese) {
    detectedIssues.push(
      'Câu bạn nhập chưa chứa chữ tiếng Nhật (Hiragana / Katakana / Kanji). Hãy nhập bằng tiếng Nhật để Sakura Sensei kiểm tra chia thể, trợ từ và cấu trúc ngữ pháp chính xác!'
    );
    return { detectedIssues, correctedSentence: corrected, score: 0, hasJapanese: false };
  }

  const addRule = (regex: RegExp, message: string, replacer?: string | ((...args: string[]) => string)) => {
    if (regex.test(corrected)) {
      detectedIssues.push(message);
      if (replacer !== undefined) {
        const gFlags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
        const gRegex = new RegExp(regex.source, gFlags);
        corrected =
          typeof replacer === 'string'
            ? corrected.replace(gRegex, replacer)
            : corrected.replace(gRegex, replacer);
      }
    }
  };

  addRule(/行いた|行いて/, 'Lỗi ngoại lệ động từ nhóm 1: 「行く」 chia thể た/て phải là 「行った / 行って」 (không phải 行いた / 行いて).', (m) => (m === '行いた' ? '行った' : '行って'));
  addRule(/あらない/, 'Lỗi ngoại lệ động từ 「ある」: Thể phủ định của ある là 「ない」, không dùng 「あらない」.', 'ない');
  addRule(
    /(?:^|[はがをにで、\s])(いかった|いくない|いくて|いければ)|良い(かった|くない|くて|ければ)/,
    'Lỗi ngoại lệ tính từ 「いい (良い)」: Khi chia thể phải đổi gốc thành 「よ」 → よかった / よくない / よくて / よければ.',
    (m) =>
      m
        .replace('いかった', 'よかった').replace('いくない', 'よくない').replace('いくて', 'よくて').replace('いければ', 'よければ')
        .replace('良いかった', '良かった').replace('良いくない', '良くない').replace('良いくて', '良くて').replace('良いければ', '良ければ')
  );
  addRule(/くます|くらない|きない(?=で|と|ので|のに|。|$)/, 'Lỗi động từ bất quy tắc nhóm 3 「来る (くる)」: Thể ます là 来ます (きます), thể ない là 来ない (こない), thể た là 来た (きた).', (m) => (m === 'くます' ? '来ます' : '来ない'));
  addRule(/しざるを得ない|しざるをえない/, 'Lỗi ngoại lệ 「する」 với mẫu N2 ～ざるを得ない: する biến đổi đặc biệt thành 「せざるを得ない」, không dùng 「しざるを得ない」.', 'せざるを得ない');
  addRule(
    /(勉強|仕事|運動|準備|連絡|確認|相談|説明|練習|掃除|洗濯|料理|買い物|結婚|出発|到着|参加|利用|使用|注意|心配|約束|計画|予約|卒業|入学|運転|旅行|散歩|復習|予習|質問|返事|紹介|失敗|成功|努力|協力|判断|決定|解決|実施|検討|報告|提出|出席|欠席|遅刻|無理|安心|我慢|遠慮|後悔|期待|経験|生活|を|は|が|も)しずに/,
    'Lỗi ngoại lệ 「する」 với mẫu N3 ～ずに: する phải chia thành 「せずに」 (VD: 勉強せずに), không dùng 「しずに」.',
    '$1せずに'
  );
  addRule(/だ(ので|のに|ばかりに|くせに|わりに)/, 'Lỗi nối ngữ pháp: Trước ので / のに / くせに / わりに / ばかりに, Danh từ và Tính từ な phải dùng 「な」 (なので / なのに), tuyệt đối không dùng 「だ」.', 'な$1');
  addRule(/だ(にもかかわらず|にあたって|に際して)/, 'Lỗi nối ngữ pháp N2/N1: Trước にもかかわらず / にあたって / に際して dùng trực tiếp Danh từ hoặc động từ thể thường, không chèn 「だ」.', '$1');
  addRule(/だために/, 'Lỗi nối ngữ pháp: Trước ために không dùng 「だ」; Danh từ dùng 「Nのために」, Tính từ な dùng 「Aなために」.', 'のために');
  addRule(
    /(高|安|新し|古|おいし|美味し|楽し|難し|易し|忙し|暑|寒|悪|面白|可愛|うれし|嬉し|悲し|寂し|怖|重|軽|早|遅|広|狭|強|弱|長|短|多|少な)いな(人|本|店|日|こと|もの|料理|映画|仕事|場所|部屋|町|ので|のに)/,
    'Lỗi loại từ (Tính từ い): Tính từ đuôi い bổ nghĩa trực tiếp cho danh từ hoặc đi với ので/のに mà KHÔNG thêm 「な」 (VD: 高い本, 忙しいので).',
    '$1い$2'
  );
  addRule(
    /(高い|安い|新しい|古い|おいしい|美味しい|楽しい|難しい|易しい|忙しい|暑い|寒い|良い|悪い|面白い|可愛い|うれしい|嬉しい|悲しい|寂しい|怖い|重い|軽い|早い|遅い|広い|狭い|強い|弱い|長い|短い|多い|少ない|眠い|痛い|甘い|辛い|冷たい|暖かい|涼しい|低い|近い|遠い|厳しい|優しい|素晴らしい|珍しい|恥ずかしい|たい)(だ(?![っら])|だった)/,
    'Lỗi tính từ đuôi い: Tính từ い và thể ～たい KHÔNG bao giờ đi trực tiếp với 「だ / だった」 (hiện tại dùng ～い / ～いです, quá khứ bỏ い thêm かった).',
    (_m, adj, cop) => (cop === 'だった' ? `${adj.slice(0, -1)}かった` : `${adj}です`)
  );
  addRule(
    /(高い|安い|新しい|古い|おいしい|美味しい|楽しい|難しい|易しい|忙しい|暑い|寒い|面白い|可愛い|嬉しい|悲しい|怖い|重い|軽い|早い|遅い|広い|狭い|強い|弱い|長い|短い|多い|少ない|眠い|痛い|甘い|辛い|たい)じゃない/,
    'Lỗi phủ định tính từ đuôi い: Bỏ 「い」 rồi thêm 「くない」 (VD: 高くない, 食べたくない), không thêm 「じゃない」.',
    (_m, adj) => `${adj.slice(0, -1)}くない`
  );
  addRule(
    /(静か|元気|有名|便利|不便|親切|きれい|綺麗|好き|嫌い|上手|下手|大切|大事|暇|簡単|複雑|安全|危険|必要|特別|自由|真面目|立派|丈夫|丁寧|素敵|残念|心配|大変|無理|得意|苦手|新鮮|豊か|確か|明らか|盛ん)(ので|のに|くせに|わりに)/,
    'Lỗi tính từ đuôi な: Trước ので / のに / くせに / わりに cần thêm 「な」 sau tính từ đuôi な (VD: 静かなので, 便利なのに).',
    '$1な$2'
  );
  addRule(
    /(静か|元気|有名|便利|不便|親切|きれい|綺麗|好き|嫌い|上手|下手|大切|大事|暇|簡単|複雑|安全|危険|必要|特別|自由|真面目|立派|丈夫|丁寧|素敵|残念|大変|無理|得意|苦手)(くて|くない|かった)/,
    'Lỗi chia thể tính từ đuôi な: Tính từ な (kể cả きれい・嫌い・有名) KHÔNG chia kiểu tính từ い; phải dùng で / じゃない / だった (VD: 静かだった, きれいじゃない).',
    (_m, adj, ending) => (ending === 'くて' ? `${adj}で` : ending === 'くない' ? `${adj}じゃない` : `${adj}だった`)
  );
  addRule(
    /ます(あとで|後で|前に|まえに|とき|時|ために|ため|ので|のに|と思います|と思う|ことができます|ことができる|ように|つもり|はず|べき|ところ|たびに|とおり|かわりに|代わりに|せいで|おかげで|ばかり|うちに|あいだに|間に|くせに|わりに|ものの|にもかかわらず|にあたって|に際して|ざるを得ない|ほうがいい|ほうがよい|たり)/,
    'Lỗi thể động từ trong mệnh đề phụ: Trước các cấu trúc ngữ pháp nối câu (あとで, 前に, ために, ので, のに, と思います, ことができる, つもり, はず...) phải dùng THỂ THƯỜNG (る/た/ない), không dùng thể lịch sự ます.'
  );
  addRule(/ますながら/, 'Lỗi cấu trúc ～ながら: Bỏ 「ます」 giữ lại gốc động từ (Vます-stem) + ながら (VD: 音楽を聞きながら), không giữ 「ます」.', 'ながら');
  addRule(/(食べて|飲んで|聞いて|見て|読んで|歩いて|走って|話して|働いて|勉強して|運転して)ながら/, 'Lỗi chia thể ～ながら ("vừa làm A vừa làm B"): Phải dùng gốc thể ます + ながら (VD: 聞きながら, 食べながら), không dùng thể て + ながら.');
  addRule(/ます(たい|すぎる|すぎます|すぎた|すぎました|やすい|にくい)/, 'Lỗi chia gốc Vます: Khi ghép với ～たい / ～すぎる / ～やすい / ～にくい phải bỏ 「ます」 trước khi ghép (VD: 食べたい, 食べすぎる, 分かりやすい).', '$1');
  addRule(/(高|安|暑|寒|忙し|難し|面白|大き|小さ|おいし|美味し|長|短|多|早|遅|重|軽|甘|辛|強|弱|広|狭|眠|痛|怖|厳し|優し)いすぎ/, 'Lỗi ghép ～すぎる với tính từ い: Phải bỏ 「い」 trước khi thêm すぎる (VD: 高すぎる, 忙しすぎる).', '$1すぎ');
  addRule(
    /(食べる|飲む|行く|来る|帰る|見る|読む|書く|話す|聞く|買う|作る|寝る|起きる|勉強する|仕事する|働く|遊ぶ|泳ぐ|待つ|持つ|使う|乗る|降りる|入る|出る|開ける|閉める|始める|終わる|わかる|分かる|知る|思う|言う|教える|習う|借りる|貸す|忘れる|覚える|走る|歩く|住む|休む|頑張る|参加する|出発する|到着する|準備する|連絡する)です/,
    'Lỗi dùng 「です」 sau động từ: Không gắn 「です」 trực tiếp vào sau động từ thể từ điển! Hãy chia động từ sang thể ます (hoặc dùng ～んです để giải thích).'
  );
  addRule(
    /(仕事|授業|食事|会議|運動|旅行|卒業|入学|結婚|試験|テスト|雨|風|雪|台風|病気|事故|遅刻|努力|協力|計画|予定|説明書|先生|母|父|友達|会社|日本|勉強|練習|アルバイト|買い物|掃除|洗濯|料理)た(あとで|後で|前に|まえに|せいで|おかげで|代わりに|かわりに|たびに|とおりに|ために)/,
    'Lỗi loại từ: Danh từ không thể chia thể た! Phải nối Danh từ bằng trợ từ 「の」 (VD: 仕事のあとで, 授業の前に, 雨のせいで).',
    '$1の$2'
  );
  addRule(
    /(仕事|授業|食事|会議|試験|テスト|旅行|卒業|入学|雨|風|雪|台風|病気|事故|先生|友達|健康|将来|家族|母|父)(あとで|後で|前に|まえに|せいで|おかげで|代わりに|かわりに|ために|とおりに)/,
    'Thiếu trợ từ 「の」: Khi đứng trước あとで / 前に / せいで / おかげで / 代わりに / ために / とおりに, Danh từ bắt buộc phải có 「の」 (VD: 仕事のあとで, 健康のために).',
    '$1の$2'
  );
  addRule(
    /(食べた|飲んだ|行った|帰った|見た|読んだ|書いた|話した|聞いた|買った|作った|寝た|起きた|来た|した|入った|出た|始まった|終わった|乗った|降りた|使った|払った|送った|洗った|着いた|会った|遊んだ|働いた|休んだ|勉強した|仕事した|運動した|出発した|到着した|結婚した|卒業した|入学した|確認した|準備した)(前に|まえに)/,
    'Lỗi chia thể trước 「前に」: Trước 前に (trước khi làm...) động từ LUÔN chia thể TỪ ĐIỂN (Vる), KHÔNG chia thể た (VD: 寝る前に, 食べる前に).'
  );
  addRule(
    /(食べる|飲む|行く|帰る|見る|読む|書く|話す|聞く|買う|作る|寝る|起きる|来る|する|入る|出る|始まる|終わる|乗る|降りる|使う|洗う|会う|遊ぶ|働く|休む|勉強する|仕事する|運動する|出発する|到着する|卒業する|確認する|準備する)(あとで|後で)/,
    'Lỗi chia thể trước 「あとで」: Trước あとで (sau khi làm...) động từ LUÔN chia thể た (quá khứ ngắn), KHÔNG dùng thể từ điển (VD: 食べたあとで, 勉強したあとで).'
  );
  addRule(/(食べる|飲む|行く|帰る|見る|読む|書く|話す|聞く|買う|作る|寝る|起きる|来る|する|入る|出る|洗う|勉強する|仕事する|確認する|準備する)てから/, 'Lỗi chia thể trước 「てから」: Phải chia động từ sang thể て trước khi thêm から (VD: 食べてから, 手を洗ってから).');
  addRule(/(食べる|飲む|行く|帰る|見る|読む|書く|話す|聞く|買う|作る|寝る|入る|出る|吸う|撮る|使う|開ける|閉める|座る|立つ|触る|忘れる|遊ぶ|走る)(もいい|はいけません|はいけない)/, 'Lỗi chia thể cho ～てもいい / ～てはいけません: Phải chia động từ sang thể て/で trước (VD: 撮ってもいいですか, 入ってはいけません).');
  addRule(/(ます|ました|て)こと(が|は)でき/, 'Lỗi chia thể cho ～ことができる: Trước ことができる phải dùng động từ THỂ TỪ ĐIỂN (Vる), VD: 日本語を話すことができます.');
  addRule(/ないければ|なけばなりません|なけれなりません|なければならないます/, 'Lỗi chính tả cấu trúc ～なければなりません: Bỏ 「い」 ở thể ない rồi thêm ければなりません (VD: 行かなければなりません).', 'なければなりません');
  addRule(/(食べる|飲む|行く|忘れる|落とす|壊す|寝る|買う|使う|なくす|遅れる|間違える)しま(う|います|った|いました)/, 'Lỗi chia thể ～てしまう: Phải chia động từ sang thể て/で trước khi ghép với しまう (VD: 忘れてしまいました, 食べてしまった).');
  addRule(/(食べる|飲む|行く|見る|読む|書く|話す|聞く|買う|作る|使う|着る|履く|試す|勉強する|挑戦する)み(る|ます|た|ました|たい)/, 'Lỗi chia thể ～てみる ("làm thử"): Phải chia động từ sang thể て/で trước khi ghép với みる (VD: 食べてみたいです, 挑戦してみます).');
  addRule(/(ます|ました|て)ように(な|し|す)/, 'Lỗi chia thể ～ようになる / ～ようにする: Trước ように dùng động từ thể từ điển (Vる) hoặc thể ない (Vない), không dùng ます/て.');
  addRule(/だかもしれ(ない|ません)/, 'Lỗi nối ngữ pháp ～かもしれない: Danh từ và Tính từ な đứng trực tiếp trước かもしれない mà KHÔNG thêm 「だ」 (VD: 雨かもしれない).', 'かもしれ$1');
  addRule(/だはず(だ|です|が|は)/, 'Lỗi nối ngữ pháp ～はずだ: Trước はず, Danh từ dùng 「の」, Tính từ な dùng 「な」, không dùng 「だ」 (VD: 休みのはずだ).', 'のはず$1');
  addRule(/だべき/, 'Lỗi nối ngữ pháp N2 ～べきだ: Không viết 「だべき」; với danh từ hãy dùng 「であるべきだ」.', 'であるべき');
  addRule(/(事故|病気|風邪|台風|遅刻|失敗|地震|渋滞|火事)のおかげで/, 'Lỗi sắc thái nghĩa 「おかげで」 vs 「せいで」: 「おかげで」 chỉ dùng cho kết quả TÍCH CỰC (nhờ có...); với nguyên nhân tiêu cực phải dùng 「せいで」!', '$1のせいで');
  addRule(/(合格|成功|優勝|親切|協力|努力|応援|アドバイス)のせいで/, 'Lỗi sắc thái nghĩa 「せいで」 vs 「おかげで」: 「せいで」 mang sắc thái đổ lỗi tiêu cực; với sự giúp đỡ/nỗ lực tích cực hãy dùng 「おかげで」!', '$1のおかげで');
  addRule(/(がが|をを|にに|でで|へへ|のの|とと)/, 'Lỗi lặp trợ từ liên tiếp (VD: がが, をを, にに, のの). Hãy giữ lại một trợ từ duy nhất.', (m) => m[0] ?? m);

  if (
    /たり/.test(corrected) &&
    !/(ひとり|ふたり|あたり|ぴったり|ゆったり|しっかり|すっかり|びっくり|はっきり|やっぱり|ばったり|さっぱり|がっかり|うっかり|そっくり|じっくり|ゆっくり|わたり)/.test(corrected) &&
    !/(する|します|した|しました|して|できる|でき|だ|です|だった|でした|なる|なり|しません|しない)[。！？?!]*$/.test(corrected)
  ) {
    detectedIssues.push('Lưu ý cấu trúc ～たり～たりします: Sau cụm ～たり thường cần kết thúc bằng động từ 「する / します / しました」.');
  }

  let score = Math.max(20, 100 - detectedIssues.length * 22);
  if (corrected.length < 5 && detectedIssues.length === 0) score = 78;

  return { detectedIssues, correctedSentence: corrected, score, hasJapanese: true };
}

export async function runAiTeacherAssistant(params: {
  userId: number;
  plan: 'FREE' | 'PRO';
  taskType: 'sentence_explanation' | 'sentence_correction' | 'teacher_chat';
  message: string;
  jlptCode: JlptCode;
  writingPromptId?: number;
  grammarId?: number;
}) {
  const quota = await getUserAiQuota(params.userId, params.plan);
  if (quota.remaining <= 0) {
    const err = new Error(`Bạn đã hết ${quota.dailyLimit} lượt AI hôm nay. Nâng cấp PRO để hỏi đáp không giới hạn với Sakura Sensei!`);
    (err as { status?: number }).status = 429;
    throw err;
  }

  let promptRow: Record<string, any> | null = null;
  if (params.writingPromptId) {
    promptRow = await queryOne(
      `SELECT wp.*, jl.code AS jlpt_code, g.title_ja AS grammar_title_ja, g.meaning_vi AS grammar_meaning_vi
       FROM writing_prompts wp
       JOIN jlpt_levels jl ON jl.id = wp.jlpt_level_id
       LEFT JOIN grammar g ON g.id = wp.grammar_id
       WHERE wp.id = ?`,
      [params.writingPromptId]
    );
  }

  const targetGrammarId = params.grammarId ?? (promptRow?.grammar_id ? Number(promptRow.grammar_id) : null);
  let targetGrammarConnectors: string[] = [];
  let targetPatternJa = promptRow?.target_pattern_ja ? String(promptRow.target_pattern_ja) : '';
  let targetFormulaJa = promptRow?.formula_ja ? String(promptRow.formula_ja) : '';

  if (targetGrammarId) {
    const [gRow, gpRows] = await Promise.all([
      queryOne('SELECT id, title_ja, meaning_vi FROM grammar WHERE id = ?', [targetGrammarId]),
      queryRows('SELECT formula_ja, connector_ja, connector_kana FROM grammar_patterns WHERE grammar_id = ?', [targetGrammarId]),
    ]);
    if (gRow && !targetPatternJa) targetPatternJa = String(gRow.title_ja);
    if (gpRows.length > 0) {
      if (!targetFormulaJa && gpRows[0]?.formula_ja) targetFormulaJa = String(gpRows[0].formula_ja);
      targetGrammarConnectors = gpRows.flatMap((gp) =>
        [gp.connector_ja ? String(gp.connector_ja) : '', gp.connector_kana ? String(gp.connector_kana) : ''].filter(Boolean)
      );
    }
  }

  const [allVocab, allGrammar, allPatternConnectors] = await Promise.all([
    queryRows(
      `SELECT v.kanji, v.hiragana, v.primary_meaning_vi, wt.name_vi AS word_type_name_vi, vg.name_vi AS verb_group_name_vi
       FROM vocabulary v
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       WHERE (v.kanji IS NOT NULL AND ? LIKE CONCAT('%', v.kanji, '%'))
          OR (CHAR_LENGTH(v.hiragana) >= 2 AND ? LIKE CONCAT('%', v.hiragana, '%'))
       ORDER BY CHAR_LENGTH(COALESCE(v.kanji, v.hiragana)) DESC
       LIMIT 10`,
      [params.message, params.message]
    ),
    queryRows(
      `SELECT g.id, g.title_ja, g.meaning_vi, g.detailed_explanation_vi, g.exceptions_vi, jl.code AS jlpt_code
       FROM grammar g
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id`
    ),
    queryRows('SELECT grammar_id, connector_ja, connector_kana FROM grammar_patterns'),
  ]);

  const connectorsByGrammar = new Map<number, string[]>();
  for (const row of allPatternConnectors) {
    const gid = Number(row.grammar_id);
    const list = connectorsByGrammar.get(gid) ?? [];
    if (row.connector_ja) list.push(String(row.connector_ja));
    if (row.connector_kana) list.push(String(row.connector_kana));
    connectorsByGrammar.set(gid, list);
  }

  const matchedVocab = allVocab.slice(0, 8);
  const matchedGrammar = allGrammar
    .filter((g) => {
      const gid = Number(g.id);
      const conns = connectorsByGrammar.get(gid) ?? [];
      const tokens = extractGrammarSearchTokens(String(g.title_ja), conns);
      return tokens.some((tk) => tk.length >= 2 && params.message.includes(tk));
    })
    .slice(0, 5);

  const analysis = analyzeJapaneseSentence(params.message);
  const detectedIssues = [...analysis.detectedIssues];
  let correctedSentence = analysis.correctedSentence;
  let score = analysis.score;
  let targetGrammarMatched: boolean | null = null;

  if (promptRow && analysis.hasJapanese) {
    const commonMistake = promptRow.common_mistake_ja ? String(promptRow.common_mistake_ja).trim() : '';
    const mistakeExpl = promptRow.mistake_explanation_vi ? String(promptRow.mistake_explanation_vi).trim() : '';
    const cleanInput = params.message.replace(/[、。！？\s]/g, '');
    const cleanMistake = commonMistake.replace(/[、。！？\s]/g, '');

    if (cleanMistake.length >= 4 && (cleanInput.includes(cleanMistake) || cleanMistake.includes(cleanInput))) {
      const msg = mistakeExpl
        ? `Phát hiện lỗi sai điển hình của đề này (${commonMistake}): ${mistakeExpl}`
        : `Phát hiện lỗi sai phổ biến (${commonMistake}). Hãy đối chiếu với câu mẫu chuẩn: ${promptRow.model_answer_ja}`;
      if (!detectedIssues.some((d) => d.includes(mistakeExpl.slice(0, 20)))) {
        detectedIssues.unshift(msg);
      }
      correctedSentence = String(promptRow.model_answer_ja);
      score = Math.min(score, 58);
    }
  }

  if (targetPatternJa && analysis.hasJapanese) {
    targetGrammarMatched = checkTargetGrammarUsed(params.message, targetPatternJa, targetGrammarConnectors);
    if (!targetGrammarMatched) {
      detectedIssues.push(
        `Chưa thấy mẫu ngữ pháp mục tiêu 「${targetPatternJa}」 (${targetFormulaJa || targetPatternJa}) trong câu của bạn. Hãy thử áp dụng đúng cấu trúc này!`
      );
      score = Math.max(25, score - 20);
    }
  }

  const promptContext = promptRow
    ? {
        id: Number(promptRow.id),
        targetPatternJa: String(promptRow.target_pattern_ja),
        formulaJa: String(promptRow.formula_ja),
        modelAnswerJa: String(promptRow.model_answer_ja),
        modelAnswerKana: String(promptRow.model_answer_kana),
        modelAnswerVi: String(promptRow.model_answer_vi),
        commonMistakeJa: promptRow.common_mistake_ja ? String(promptRow.common_mistake_ja) : null,
        mistakeExplanationVi: promptRow.mistake_explanation_vi ? String(promptRow.mistake_explanation_vi) : null,
      }
    : null;

  const detectedGrammars = matchedGrammar.map((g) => ({
    id: Number(g.id),
    titleJa: String(g.title_ja),
    meaningVi: String(g.meaning_vi),
    jlptCode: String(g.jlpt_code),
  }));

  const breakdown: Array<{ token: string; infoVi: string }> = matchedVocab.map((v) => ({
    token: v.kanji ? `${v.kanji} (${v.hiragana})` : String(v.hiragana),
    infoVi: `${v.word_type_name_vi}${v.verb_group_name_vi ? ` · ${v.verb_group_name_vi}` : ''} — Nghĩa: ${v.primary_meaning_vi}`,
  }));

  let replyVi = '';
  if (params.taskType === 'sentence_correction') {
    if (detectedIssues.length > 0) {
      replyVi = `Sakura Sensei chấm ${score}/100 điểm và phát hiện ${detectedIssues.length} điểm cần chỉnh sửa:\n• ${detectedIssues.join('\n• ')}\n\n👉 Câu gợi ý sửa chuẩn tự nhiên: ${correctedSentence}${
        promptContext ? `\n🌸 Câu mẫu chuẩn của đề: ${promptContext.modelAnswerJa} (${promptContext.modelAnswerVi})` : ''
      }`;
    } else {
      const grammarBadge =
        targetGrammarMatched === true && targetPatternJa
          ? `Bạn đã áp dụng chính xác cấu trúc 「${targetPatternJa}」! `
          : '';
      replyVi = `Tuyệt vời! (${score}/100 điểm) 🌸 ${grammarBadge}Câu 「${params.message.trim()}」 không có lỗi chia thể hay nối ngữ pháp, diễn đạt tự nhiên phù hợp trình độ JLPT ${params.jlptCode}.${
        promptContext ? `\n\n💡 Bạn có thể so sánh thêm với câu mẫu tham khảo: ${promptContext.modelAnswerJa} (${promptContext.modelAnswerVi})` : ''
      }`;
    }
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
    const gSummary =
      matchedGrammar.length > 0
        ? `\n\n📌 Ngữ pháp liên quan:\n${matchedGrammar.map((g) => `- ${g.title_ja}: ${g.meaning_vi}. ${g.detailed_explanation_vi}`).join('\n')}`
        : '';
    replyVi = `Chào bạn! 🌸 Sakura Sensei (JLPT ${params.jlptCode}) đây.\n${
      detectedIssues.length > 0
        ? `⚠️ Mình nhận thấy lỗi cần lưu ý: ${detectedIssues.join(' ')} → Sửa lại thành: ${correctedSentence}\n`
        : ''
    }Về câu hỏi "${params.message}": hãy nhớ nguyên tắc cốt lõi của tiếng Nhật là xác định đúng Loại từ (Danh/Động nhóm 1-2-3/Tính từ い-な) trước khi chia thể và ghép vào cấu trúc ngữ pháp.${gSummary}`;
  }

  let usedProvider = 'sakura_linguistic_ai';
  let usedModel = 'sakura-rule-grounded-v2';
  let tokensUsed = 0;

  const llm = await callExternalLlm(
    `Bạn là Sakura Sensei – giáo viên tiếng Nhật tận tâm giảng giải bằng tiếng Việt rõ ràng cho học viên trình độ JLPT ${params.jlptCode}. Trả về JSON { "replyVi": "...", "correctedSentence": "...", "score": 85, "tipsVi": ["..."] }.`,
    `Nhiệm vụ: ${params.taskType}\nNội dung học viên: ${params.message}\nĐề bài mục tiêu: ${JSON.stringify(promptContext)}\nTừ điển khớp: ${JSON.stringify(breakdown)}\nNgữ pháp khớp: ${JSON.stringify(detectedGrammars)}\nLỗi phát hiện sẵn: ${JSON.stringify(detectedIssues)}`
  );

  let tipsVi = [
    promptContext
      ? `Công thức chuẩn cần nhớ: ${promptContext.formulaJa}`
      : 'Luôn kiểm tra nhóm động từ (1, 2, 3) trước khi chia thể て/た/ない.',
    'Vào mục "Ghép từ vựng + Ngữ pháp" để luyện chia thể trực tiếp với từ vựng tương thích.',
  ];

  if (llm) {
    try {
      const parsed = JSON.parse(llm.text) as { replyVi?: string; correctedSentence?: string; score?: number; tipsVi?: string[] };
      if (parsed.replyVi) {
        replyVi = parsed.replyVi;
        if (parsed.correctedSentence) correctedSentence = parsed.correctedSentence;
        if (typeof parsed.score === 'number' && parsed.score >= 0 && parsed.score <= 100) score = Math.round(parsed.score);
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
    score,
    isNatural: score >= 85 && detectedIssues.length === 0,
    targetGrammarMatched,
    replyVi,
    correctedSentence,
    detectedIssues,
    detectedGrammars,
    breakdown,
    tipsVi,
    promptContext,
  };

  await executeSql(
    `INSERT INTO ai_generations (user_id, provider, model_name, task_type, jlpt_code, grammar_id, prompt_input, response_json, tokens_used, estimated_cost_usd, is_official)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      params.userId,
      usedProvider,
      usedModel,
      params.taskType,
      params.jlptCode,
      targetGrammarId,
      params.message,
      JSON.stringify(payload),
      tokensUsed,
      tokensUsed * 0.000001,
    ]
  );

  return payload;
}
