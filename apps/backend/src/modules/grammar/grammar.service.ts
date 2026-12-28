import {
  buildGrammarPosPrefixLabel,
  conjugateWord,
  filterCompatibleVocabulary,
  inferRequiredNounDomainsFromLesson,
  kanaToRomaji,
  resolveGrammarComposition,
  resolveSegmentKana,
  validateGrammarVocabCombination,
  validateGrammarVocabExercise,
  type VocabularyItem,
} from '@sakura/shared';
import { env } from '../../config/env.js';
import { getApprovedCombinationsForGrammar } from '../ai/grammarVocabQc.service.js';
import { recordSkillAttempt } from '../learning/progress.service.js';
import { MemoryTtlCache } from '../../shared/cache/memoryCache.js';
import { AppError } from '../../shared/errors/AppError.js';
import { grammarRepository } from './grammar.repository.js';
import type {
  AiGeneratedGrammarSentenceResult,
  CheckGrammarExerciseInput,
  CompatibleVocabQuery,
  GenerateGrammarSentenceInput,
  GrammarListQuery,
} from './grammar.types.js';

const compatResponseCache = new MemoryTtlCache<unknown>(5 * 60 * 1000, 300);
const grammarListCache = new MemoryTtlCache<unknown>(5 * 60 * 1000, 300);

export function invalidateGrammarCaches(): void {
  compatResponseCache.clear();
  grammarListCache.clear();
}

const SEMANTIC_HEAVY_SLUGS = new Set([
  'ni-location',
  'ni-time',
  'ni-time-point',
  'ni-frequency',
  'ni-indirect-object',
  'de-place',
  'de-means',
  'e',
  'jgc-n5-216',
  'to-together',
  'ageru-kureru-morau',
  'jgc-n4-254',
]);

export const grammarService = {
  async listGrammar(query: GrammarListQuery, userId: number) {
    const conds: string[] = ['g.is_official = 1'];
    const params: unknown[] = [];

    if (query.jlpt && query.jlpt !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(query.jlpt.toUpperCase())) {
      conds.push('jl.code = ?');
      params.push(query.jlpt.toUpperCase());
    }
    if (query.lessonId && /^\d+$/.test(query.lessonId)) {
      conds.push('g.lesson_id = ?');
      params.push(Number(query.lessonId));
    }
    if (query.search && query.search.trim().length > 0) {
      const like = `%${query.search.trim()}%`;
      conds.push('(g.title_ja LIKE ? OR g.title_romaji LIKE ? OR g.meaning_vi LIKE ? OR g.meaning_en LIKE ? OR g.summary_vi LIKE ?)');
      params.push(like, like, like, like, like);
    }

    const listCacheKey = userId === 0 ? `list:${query.jlpt ?? ''}:${query.lessonId ?? ''}:${query.search ?? ''}` : null;
    if (listCacheKey) {
      const cached = grammarListCache.get(listCacheKey);
      if (cached) return cached;
    }

    const rows = await grammarRepository.findList(conds.join(' AND '), userId, params);
    const payload = {
      total: rows.length,
      items: rows.map((r) => ({
        id: Number(r.id),
        slug: r.slug,
        titleJa: r.title_ja,
        titleRomaji: r.title_romaji,
        meaningVi: r.meaning_vi,
        meaningEn: r.meaning_en,
        summaryVi: r.summary_vi,
        nuanceVi: r.nuance_vi ? String(r.nuance_vi) : null,
        exceptionsVi: r.exceptions_vi ? String(r.exceptions_vi) : null,
        jlptCode: r.jlpt_code,
        lessonId: r.lesson_id ? Number(r.lesson_id) : null,
        lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
        lessonTitleVi: r.lesson_title_vi,
        ruleCount: Number(r.rule_count),
        posPrefixLabelVi: buildGrammarPosPrefixLabel(
          String(r.accepted_word_types ?? '')
            .split(',')
            .filter(Boolean)
        ),
        studyStatus: r.study_status,
        sentencesBuilt: Number(r.sentences_built),
      })),
    };

    if (listCacheKey) grammarListCache.set(listCacheKey, payload);
    return payload;
  },

  async getGrammarDetail(id: number, userId: number | null) {
    const grammar = await grammarRepository.findFullById(id);
    if (!grammar) throw AppError.notFound('Không tìm thấy mẫu ngữ pháp.');

    const { examples, tokenRows, provenance, progress, richExamples, commonMistakes } =
      await grammarRepository.findDetailRelations(id, userId);

    // O(N) Map grouping for sentence tokens
    const tokensBySentence = new Map<number, Record<string, unknown>[]>();
    for (const t of tokenRows) {
      const sid = Number(t.sentence_id);
      const list = tokensBySentence.get(sid);
      if (list) list.push(t);
      else tokensBySentence.set(sid, [t]);
    }

    return {
      grammar,
      examples: examples.map((ex) => ({
        id: Number(ex.id),
        sentenceId: Number(ex.sentence_id),
        textJa: ex.text_ja,
        readingKana: ex.reading_kana,
        romaji: ex.romaji,
        meaningVi: ex.meaning_vi,
        meaningEn: ex.meaning_en,
        conjugatedSegmentJa: ex.conjugated_segment_ja,
        explanationVi: ex.explanation_vi,
        targetVocabularyId: ex.target_vocabulary_id ? Number(ex.target_vocabulary_id) : null,
        tokens: tokensBySentence.get(Number(ex.sentence_id)) ?? [],
      })),
      richExamples: richExamples.map((r) => ({
        order: Number(r.example_order),
        sourceSentenceId: r.source_sentence_id ? Number(r.source_sentence_id) : null,
        sentenceJa: String(r.sentence_ja),
        sentenceHira: String(r.sentence_hira),
        meaningVi: String(r.meaning_vi),
        grammarSenseUsed: String(r.grammar_sense_used),
        vocabExplanation: String(r.vocab_explanation),
        particleExplanation: String(r.particle_explanation),
        realContext: String(r.real_context),
        realContextLabelVi: String(r.real_context_label_vi),
        naturalnessReason: String(r.naturalness_reason),
        auditStatus: String(r.audit_status),
        qualityScore: Number(r.quality_score),
      })),
      commonMistakes: commonMistakes.map((m) => ({
        order: Number(m.mistake_order),
        wrongSentenceJa: String(m.wrong_sentence_ja),
        errorCategory: String(m.error_category),
        errorCategoryLabelVi: String(m.error_category_label_vi),
        reasonVi: String(m.reason_vi),
        correctedSentenceJa: String(m.corrected_sentence_ja),
        whyBetterVi: String(m.why_better_vi),
      })),
      provenance,
      progress: progress
        ? {
            status: progress.status,
            correctCount: Number(progress.correct_count),
            wrongCount: Number(progress.wrong_count),
            sentencesBuilt: Number(progress.sentences_built),
            streak: Number(progress.streak),
          }
        : null,
    };
  },

  async getCompatibleVocabulary(id: number, query: CompatibleVocabQuery) {
    const grammar = await grammarRepository.findFullById(id);
    if (!grammar) throw AppError.notFound('Không tìm thấy mẫu ngữ pháp.');

    const compatCacheKey = `compat:${id}:${query.jlpt ?? ''}:${query.lessonId ?? ''}:${query.lessonFrom ?? ''}:${query.lessonTo ?? ''}:${query.search ?? ''}:${query.sort ?? 'default'}:${query.page}:${query.limit}`;
    const cached = compatResponseCache.get(compatCacheKey);
    if (cached) return cached;

    const needsWideSemanticScan =
      SEMANTIC_HEAVY_SLUGS.has(grammar.slug) ||
      grammar.compatibilityRules.some((r) => inferRequiredNounDomainsFromLesson(grammar, r) !== null);
    const poolLimit = needsWideSemanticScan ? 2500 : Math.min(2500, Math.max(450, query.limit * 4));

    const [approvedMap, pool] = await Promise.all([
      getApprovedCombinationsForGrammar(grammar.id),
      grammarRepository.findVocabPool({
        jlpt: query.jlpt,
        lessonId: query.lessonId,
        lessonFrom: query.lessonFrom,
        lessonTo: query.lessonTo,
        compatibilityRules: grammar.compatibilityRules.map((r) => ({
          wordTypeCode: r.wordTypeCode,
          requiredTag: r.requiredTag,
        })),
        excludeAffixes: true,
        limit: poolLimit,
      }),
    ]);

    const approvedOnlyPool = pool.filter((v) => approvedMap.has(v.id));
    let compatibleAll = filterCompatibleVocabulary(grammar, approvedOnlyPool);

    // Ensure every allowed wordTypeCode branch in grammar.compatibilityRules (e.g. Nのあとで alongside Vたあとで)
    // is represented when approvedMap only covered a subset of branches (such as only verb_group1).
    const countByWordType = new Map<string, number>();
    for (const item of compatibleAll) {
      const wt = item.vocabulary.wordTypeCode;
      countByWordType.set(wt, (countByWordType.get(wt) ?? 0) + 1);
    }
    const underrepresentedTypes = new Set(
      grammar.compatibilityRules
        .map((r) => r.wordTypeCode)
        .filter((wt) => (countByWordType.get(wt) ?? 0) < 8)
    );

    if (underrepresentedTypes.size > 0) {
      const existingIds = new Set(compatibleAll.map((c) => c.vocabulary.id));
      const candidatePool = pool.filter(
        (v) => !existingIds.has(v.id) && underrepresentedTypes.has(v.wordTypeCode)
      );
      const extraMatches = filterCompatibleVocabulary(grammar, candidatePool);
      const addedPerType = new Map<string, number>();
      for (const m of extraMatches) {
        const wt = m.vocabulary.wordTypeCode;
        const added = addedPerType.get(wt) ?? 0;
        if (added >= 15) continue;
        compatibleAll.push(m);
        addedPerType.set(wt, added + 1);
      }
    }

    if (query.search && query.search.trim().length > 0) {
      const q = query.search.trim().toLowerCase();
      compatibleAll = compatibleAll.filter((c) => {
        const v = c.vocabulary;
        return (
          (v.kanji && v.kanji.toLowerCase().includes(q)) ||
          v.hiragana.toLowerCase().includes(q) ||
          v.romaji.toLowerCase().includes(q) ||
          v.primaryMeaningVi.toLowerCase().includes(q)
        );
      });
    }

    if (query.sort === 'kanji') {
      compatibleAll = [...compatibleAll].sort((a, b) =>
        (a.vocabulary.kanji || a.vocabulary.hiragana).localeCompare(
          b.vocabulary.kanji || b.vocabulary.hiragana,
          'ja'
        )
      );
    } else if (query.sort === 'lesson') {
      compatibleAll = [...compatibleAll].sort(
        (a, b) => (a.vocabulary.lessonNumber ?? 999) - (b.vocabulary.lessonNumber ?? 999)
      );
    } else if (query.sort === 'jlpt') {
      const order: Record<string, number> = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };
      compatibleAll = [...compatibleAll].sort(
        (a, b) => (order[a.vocabulary.jlptCode] ?? 9) - (order[b.vocabulary.jlptCode] ?? 9)
      );
    }

    const totalCompatible = compatibleAll.length;
    const totalPages = Math.max(1, Math.ceil(totalCompatible / query.limit));
    const safePage = Math.min(query.page, totalPages);
    const offset = (safePage - 1) * query.limit;
    const compatible = compatibleAll.slice(offset, offset + query.limit);

    const responsePayload = {
      grammarId: grammar.id,
      grammarTitleJa: grammar.titleJa,
      grammarMeaningVi: grammar.meaningVi,
      formulaJa: grammar.patterns[0]?.formulaJa ?? '',
      posPrefixLabelVi: buildGrammarPosPrefixLabel(grammar.compatibilityRules.map((r) => r.wordTypeCode)),
      totalCompatible,
      page: safePage,
      limit: query.limit,
      totalPages,
      hasMore: safePage < totalPages,
      approvedOnlyEnforced: true,
      rulesSummary: grammar.compatibilityRules.map((r) => ({
        id: r.id,
        wordTypeCode: r.wordTypeCode,
        verbGroupCode: r.verbGroupCode,
        requiredConjugation: r.requiredConjugation,
        suffixJa: r.suffixJa,
        requiredTag: r.requiredTag,
        transformationRuleVi: r.transformationRuleVi,
        followingClauseHintVi: r.followingClauseHintVi,
      })),
      items: compatible.map((c) => {
        const qc = approvedMap.get(c.vocabulary.id);
        return {
          vocabulary: c.vocabulary,
          rule: c.rule,
          expectedConjugatedKanji: c.expectedConjugatedKanji,
          expectedConjugatedKana: c.expectedConjugatedKana,
          expectedSegmentKanji: c.expectedSegmentKanji,
          expectedSegmentKana: c.expectedSegmentKana,
          expectedSegmentMeaningVi: c.expectedSegmentMeaningVi,
          composition: qc
            ? {
                ...c.composition!,
                suggestedFullSentenceJa: qc.japaneseExample,
                suggestedFullSentenceKana: qc.hiragana,
                suggestedFullSentenceVi: qc.vietnameseTranslation,
              }
            : c.composition,
          qcValidation: qc
            ? {
                combinationId: qc.combinationId,
                validationStatus: 'APPROVED' as const,
                combinationPattern: qc.combinationPattern,
                japaneseExample: qc.japaneseExample,
                hiragana: qc.hiragana,
                vietnameseTranslation: qc.vietnameseTranslation,
                grammarExplanation: qc.grammarExplanation,
                vocabularyExplanation: qc.vocabularyExplanation,
                usageContext: qc.usageContext,
                confidence: qc.confidence,
              }
            : null,
        };
      }),
    };

    compatResponseCache.set(compatCacheKey, responsePayload);
    return responsePayload;
  },

  async checkExercise(id: number, body: CheckGrammarExerciseInput, userId: number | null) {
    const grammar = await grammarRepository.findFullById(id);
    if (!grammar) throw AppError.notFound('Không tìm thấy mẫu ngữ pháp.');

    const vocabList = await grammarRepository.findVocabPool({ vocabularyId: body.vocabularyId, limit: 1 });
    const vocab = vocabList[0];
    if (!vocab) throw AppError.notFound('Không tìm thấy từ vựng.');

    const matched = filterCompatibleVocabulary(grammar, [vocab])[0];
    if (!matched) {
      throw AppError.badRequest(
        'INCOMPATIBLE_VOCABULARY',
        `Từ "${vocab.kanji || vocab.hiragana}" (${vocab.wordTypeNameVi}) không tương thích với quy tắc của mẫu ngữ pháp "${grammar.titleJa}".`
      );
    }

    let result = validateGrammarVocabExercise({
      grammar,
      rule: matched.rule,
      vocabulary: vocab,
      userConjugatedInput: body.userConjugatedInput,
      userFullSentence: body.userFullSentence,
    });

    if (
      !result.overallPassed &&
      !result.wordOrderError &&
      !result.missingParticleHintVi &&
      result.userInputAnalysis?.isSemanticallyPlausible !== false
    ) {
      const altPoolKey = `altpool:${grammar.id}`;
      let altPool = compatResponseCache.get(altPoolKey) as VocabularyItem[] | null;
      if (!altPool) {
        altPool = await grammarRepository.findVocabPool({
          compatibilityRules: grammar.compatibilityRules.map((r) => ({
            wordTypeCode: r.wordTypeCode,
            requiredTag: r.requiredTag,
          })),
          excludeAffixes: true,
          limit: 600,
        });
        compatResponseCache.set(altPoolKey, altPool);
      }
      if (altPool.length > 0) {
        const altResult = validateGrammarVocabExercise({
          grammar,
          rule: matched.rule,
          vocabulary: vocab,
          userConjugatedInput: body.userConjugatedInput,
          userFullSentence: body.userFullSentence,
          alternateVocabularyPool: altPool,
        });
        if (altResult.overallPassed || altResult.userInputAnalysis?.isCustomWordAccepted) {
          result = altResult;
        }
      }
    }

    let xpEarned = 0;
    if (userId) {
      const gRow = await grammarRepository.findJlptLevelId(id);
      await grammarRepository.insertQuizResult({
        userId,
        grammarId: id,
        userAnswer: body.userFullSentence ? `${body.userConjugatedInput} | ${body.userFullSentence}` : body.userConjugatedInput,
        expectedAnswer: result.expectedSegmentKanji,
        isCorrect: result.overallPassed,
        score: result.overallPassed ? 100 : result.isConjugationCorrect ? 60 : 0,
        responseTimeMs: body.responseTimeMs,
        feedbackVi: result.feedbackVi.join(' '),
      });

      const gOutcome = await recordSkillAttempt({
        userId,
        skillDomain: 'grammar',
        itemId: id,
        jlptLevelId: gRow ? Number(gRow.jlpt_level_id) : null,
        isCorrect: result.overallPassed,
        quality: result.overallPassed ? 5 : result.isConjugationCorrect ? 3 : 1,
        activityType: 'grammar_vocab_combine',
        metadata: { vocabularyId: vocab.id, grammarSlug: grammar.slug },
      });

      await recordSkillAttempt({
        userId,
        skillDomain: 'conjugation',
        itemId: vocab.id,
        jlptLevelId: gRow ? Number(gRow.jlpt_level_id) : null,
        isCorrect: result.isConjugationCorrect,
        quality: result.isConjugationCorrect ? 4 : 1,
        activityType: 'grammar_conjugation',
        metadata: { requiredForm: matched.rule.requiredConjugation },
      });

      xpEarned = gOutcome.xpEarned;
    }

    return { result, xpEarned };
  },

  async getVerifiedExamples(grammarId: number, vocabularyId?: number) {
    const grammar = await grammarRepository.findFullById(grammarId);
    if (!grammar) throw AppError.notFound('Không tìm thấy mẫu ngữ pháp.');

    const [approvedMap, relations] = await Promise.all([
      getApprovedCombinationsForGrammar(grammar.id),
      grammarRepository.findDetailRelations(grammar.id, null),
    ]);

    const items: Array<{
      id: string;
      source: 'OFFICIAL' | 'CORPUS' | 'AI_GENERATED';
      japanese: string;
      hiragana: string;
      romaji: string;
      vietnamese: string;
      grammarExplanation: string;
      vocabularyExplanation: string;
      usageContext: string;
      vocabularyId: number | null;
      confidence: number;
    }> = [];

    if (vocabularyId && approvedMap.has(vocabularyId)) {
      const qc = approvedMap.get(vocabularyId)!;
      items.push({
        id: `qc-${qc.combinationId}`,
        source: 'OFFICIAL',
        japanese: qc.japaneseExample,
        hiragana: qc.hiragana,
        romaji: kanaToRomaji(qc.hiragana),
        vietnamese: qc.vietnameseTranslation,
        grammarExplanation: qc.grammarExplanation,
        vocabularyExplanation: qc.vocabularyExplanation,
        usageContext: qc.usageContext,
        vocabularyId,
        confidence: qc.confidence,
      });
    }

    for (const ex of relations.examples) {
      const targetVid = ex.target_vocabulary_id ? Number(ex.target_vocabulary_id) : null;
      if (vocabularyId && targetVid && targetVid !== vocabularyId) continue;
      const hira = String(ex.reading_kana ?? '');
      items.push({
        id: `ex-${ex.id}`,
        source: 'OFFICIAL',
        japanese: String(ex.text_ja),
        hiragana: hira,
        romaji: String(ex.romaji ?? kanaToRomaji(hira)),
        vietnamese: String(ex.meaning_vi),
        grammarExplanation: String(ex.explanation_vi ?? grammar.summaryVi),
        vocabularyExplanation: ex.conjugated_segment_ja
          ? `Dạng kết hợp trong câu: 「${ex.conjugated_segment_ja}」`
          : '',
        usageContext: grammar.followingClauseRuleVi,
        vocabularyId: targetVid,
        confidence: 100,
      });
    }

    return {
      grammarId: grammar.id,
      grammarTitleJa: grammar.titleJa,
      vocabularyId: vocabularyId ?? null,
      total: items.length,
      items,
    };
  },

  async generateAiSentence(
    grammarId: number,
    body: GenerateGrammarSentenceInput
  ): Promise<AiGeneratedGrammarSentenceResult> {
    const grammar = await grammarRepository.findFullById(grammarId);
    if (!grammar) throw AppError.notFound('Không tìm thấy mẫu ngữ pháp.');

    const vocabList = await grammarRepository.findVocabPool({
      vocabularyId: body.vocabularyId,
      limit: 1,
    });
    const vocab = vocabList[0];
    if (!vocab) throw AppError.notFound('Không tìm thấy từ vựng.');

    const matched = filterCompatibleVocabulary(grammar, [vocab])[0];
    if (!matched) {
      throw AppError.badRequest(
        'INCOMPATIBLE_VOCABULARY',
        `Từ "${vocab.kanji || vocab.hiragana}" không tương thích với mẫu ngữ pháp "${grammar.titleJa}".`
      );
    }

    const conjugation = conjugateWord(
      {
        kanji: vocab.kanji,
        hiragana: vocab.hiragana,
        wordTypeCode: vocab.wordTypeCode,
        verbGroupCode: vocab.verbGroupCode,
      },
      matched.rule.requiredConjugation
    );
    const composition = resolveGrammarComposition({
      grammar,
      rule: matched.rule,
      vocabulary: vocab,
      conjugation,
    });

    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new AppError(
        503,
        'AI_UNAVAILABLE',
        'Chức năng AI tạo câu chưa được cấu hình GEMINI_API_KEY trên máy chủ.'
      );
    }

    const formulaJa = grammar.patterns[0]?.formulaJa || grammar.titleJa;
    const level = body.learningLevel ?? grammar.jlptCode;
    const prevBlock =
      body.previousSentences.length > 0
        ? `\nTUYỆT ĐỐI KHÔNG lặp lại các câu đã tạo trước đó:\n${body.previousSentences.map((s) => `- ${s}`).join('\n')}`
        : '';

    const systemPrompt = [
      'Bạn là giáo viên tiếng Nhật bản ngữ (JLPT N5–N1).',
      'Hãy tạo MỘT câu tiếng Nhật hoàn chỉnh, tự nhiên 100% sử dụng CHÍNH XÁC mẫu ngữ pháp và từ vựng được chỉ định.',
      'QUY TẮC NGHIÊM NGẶT:',
      `1. BẮT BUỘC sử dụng đúng từ vựng 「${vocab.kanji || vocab.hiragana}」 (${vocab.hiragana} — ${vocab.primaryMeaningVi}) ở dạng kết hợp 「${composition.expectedSegmentKanji}」 (hoặc kana 「${composition.expectedSegmentKana}」). KHÔNG ĐƯỢC tự ý thay bằng từ vựng khác.`,
      `2. BẮT BUỘC sử dụng đúng mẫu ngữ pháp 「${grammar.titleJa}」 (${formulaJa} — ${grammar.meaningVi}).`,
      '3. Nếu không thể tạo câu tự nhiên, hãy trả về "status": "NEEDS_REVIEW" và giải thích lý do trong "sentenceExplanation".',
      '4. "hiragana" phải là 100% Hiragana/Katakana + dấu câu (không sót Kanji).',
      '5. Trả về đúng JSON hợp lệ với các khóa: status ("APPROVED"|"NEEDS_REVIEW"), japanese, hiragana, vietnamese, grammarExplanation, vocabularyExplanation, sentenceExplanation, usageContext, naturalness, additionalExamples (mảng 0-2 câu phụ {japanese, hiragana, vietnamese}).',
      prevBlock,
    ].join('\n');

    const userPayload = {
      grammarId: grammar.id,
      grammarTitle: grammar.titleJa,
      grammarPattern: formulaJa,
      grammarMeaning: grammar.meaningVi,
      vocabularyId: vocab.id,
      vocabulary: vocab.kanji || vocab.hiragana,
      vocabularyReading: vocab.hiragana,
      vocabularyMeaning: vocab.primaryMeaningVi,
      vocabularyType: vocab.wordTypeNameVi,
      verbGroup: vocab.verbGroupCode,
      requiredConjugation: matched.rule.requiredConjugation,
      confirmedConjugatedForm: composition.expectedSegmentKanji,
      userConjugatedAnswer: body.userConjugatedAnswer || composition.expectedSegmentKanji,
      learningLevel: level,
    };

    const candidateModels = Array.from(
      new Set(['gemini-flash-lite-latest', 'gemini-flash-latest', env.GEMINI_MODEL].filter(Boolean))
    );

    let rawParsed: Record<string, unknown> | null = null;
    let modelUsed = candidateModels[0] ?? 'gemini-flash-lite-latest';
    let lastErr = 'Không thể kết nối dịch vụ AI.';

    for (const model of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: JSON.stringify(userPayload, null, 2) }] }],
            generationConfig: {
              temperature: 0.8,
              responseMimeType: 'application/json',
            },
          }),
        });
        if (!resp.ok) {
          lastErr = `AI HTTP ${resp.status} (${model})`;
          continue;
        }
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        rawParsed = JSON.parse(text) as Record<string, unknown>;
        modelUsed = model;
        break;
      } catch (e) {
        lastErr = (e as Error).message;
      }
    }

    if (!rawParsed) {
      throw new AppError(503, 'AI_GENERATION_FAILED', `Không thể gọi AI tạo câu: ${lastErr}`);
    }

    const japanese = String(rawParsed.japanese ?? '').trim();
    const hiragana = resolveSegmentKana(String(rawParsed.hiragana ?? '').trim());
    const vietnamese = String(rawParsed.vietnamese ?? '').trim();
    const grammarExplanation = String(rawParsed.grammarExplanation ?? '').trim();
    const vocabularyExplanation = String(rawParsed.vocabularyExplanation ?? '').trim();
    const sentenceExplanation = String(rawParsed.sentenceExplanation ?? '').trim();
    const usageContext = String(rawParsed.usageContext ?? '').trim();
    const naturalness = String(rawParsed.naturalness ?? '').trim();
    const rawExtra = Array.isArray(rawParsed.additionalExamples)
      ? (rawParsed.additionalExamples as Array<Record<string, unknown>>)
      : [];
    const additionalExamples = rawExtra
      .filter((e) => e && typeof e.japanese === 'string' && typeof e.vietnamese === 'string')
      .slice(0, 2)
      .map((e) => ({
        japanese: String(e.japanese).trim(),
        hiragana: resolveSegmentKana(String(e.hiragana ?? '').trim()),
        vietnamese: String(e.vietnamese).trim(),
      }));

    // Independent deterministic Validator (AI is NEVER allowed to self-approve!)
    const validatorErrors: string[] = [];
    if (!japanese) validatorErrors.push('AI không trả về câu tiếng Nhật.');
    if (!vietnamese) validatorErrors.push('AI không trả về bản dịch tiếng Việt.');

    const containsExpectedForm =
      (composition.expectedSegmentKanji && japanese.includes(composition.expectedSegmentKanji)) ||
      (composition.expectedSegmentKana && japanese.includes(composition.expectedSegmentKana)) ||
      (conjugation.conjugatedKanji && japanese.includes(conjugation.conjugatedKanji)) ||
      (conjugation.conjugatedKana && japanese.includes(conjugation.conjugatedKana));

    if (japanese && !containsExpectedForm) {
      validatorErrors.push(
        `Câu AI tạo ra không chứa đúng từ vựng/dạng chia 「${composition.expectedSegmentKanji}」.`
      );
    }

    const verdict = validateGrammarVocabCombination({
      grammar,
      rule: matched.rule,
      vocabulary: vocab,
      draft: {
        grammar_id: String(grammar.id),
        vocabulary_id: String(vocab.id),
        combination_pattern: formulaJa,
        japanese_example: japanese,
        hiragana,
        vietnamese_translation: vietnamese,
        grammar_explanation: grammarExplanation,
        vocabulary_explanation: vocabularyExplanation,
        usage_context: usageContext,
        conjugated_segment_ja: composition.expectedSegmentKanji,
      },
    });

    if (verdict.status !== 'APPROVED') {
      validatorErrors.push(
        ...verdict.errors.map((e) => e.description || e.type || 'Không đạt chuẩn kiểm định độc lập.')
      );
    }

    const aiRequestedReview = String(rawParsed.status ?? '').toUpperCase() === 'NEEDS_REVIEW';
    const validatorPassed = validatorErrors.length === 0 && !aiRequestedReview;
    const finalStatus: 'APPROVED' | 'NEEDS_REVIEW' | 'REJECTED' = validatorPassed
      ? 'APPROVED'
      : aiRequestedReview
        ? 'NEEDS_REVIEW'
        : 'REJECTED';

    return {
      status: finalStatus,
      source: 'AI_GENERATED',
      japanese,
      hiragana,
      romaji: kanaToRomaji(hiragana),
      vietnamese,
      grammarUsed: grammar.titleJa,
      vocabularyUsed: vocab.kanji || vocab.hiragana,
      conjugatedForm: composition.expectedSegmentKanji,
      grammarExplanation,
      vocabularyExplanation,
      sentenceExplanation,
      usageContext,
      naturalness,
      additionalExamples,
      validatorPassed,
      validatorErrors,
      modelUsed,
    };
  },
};
