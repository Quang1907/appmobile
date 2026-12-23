import {
  buildGrammarPosPrefixLabel,
  filterCompatibleVocabulary,
  inferRequiredNounDomainsFromLesson,
  validateGrammarVocabExercise,
  type VocabularyItem,
} from '@sakura/shared';
import { getApprovedCombinationsForGrammar } from '../ai/grammarVocabQc.service.js';
import { recordSkillAttempt } from '../learning/progress.service.js';
import { MemoryTtlCache } from '../../shared/cache/memoryCache.js';
import { AppError } from '../../shared/errors/AppError.js';
import { grammarRepository } from './grammar.repository.js';
import type { CheckGrammarExerciseInput, CompatibleVocabQuery, GrammarListQuery } from './grammar.types.js';

const compatResponseCache = new MemoryTtlCache<unknown>(5 * 60 * 1000, 300);
const grammarListCache = new MemoryTtlCache<unknown>(5 * 60 * 1000, 300);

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

    const compatCacheKey = `compat:${id}:${query.jlpt ?? ''}:${query.lessonId ?? ''}:${query.lessonFrom ?? ''}:${query.lessonTo ?? ''}:${query.limit}`;
    const cached = compatResponseCache.get(compatCacheKey);
    if (cached) return cached;

    const needsWideSemanticScan =
      SEMANTIC_HEAVY_SLUGS.has(grammar.slug) ||
      grammar.compatibilityRules.some((r) => inferRequiredNounDomainsFromLesson(grammar, r) !== null);
    const poolLimit = needsWideSemanticScan ? 2500 : Math.min(2500, Math.max(450, query.limit * 3));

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
    const compatibleAll = filterCompatibleVocabulary(grammar, approvedOnlyPool);
    const compatible = compatibleAll.slice(0, query.limit);

    const responsePayload = {
      grammarId: grammar.id,
      grammarTitleJa: grammar.titleJa,
      grammarMeaningVi: grammar.meaningVi,
      formulaJa: grammar.patterns[0]?.formulaJa ?? '',
      posPrefixLabelVi: buildGrammarPosPrefixLabel(grammar.compatibilityRules.map((r) => r.wordTypeCode)),
      totalCompatible: compatibleAll.length,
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
};
