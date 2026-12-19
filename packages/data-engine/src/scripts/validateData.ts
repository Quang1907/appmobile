import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  conjugateAllForms,
  filterCompatibleVocabulary,
  kanaToRomaji,
  POS_COLORS,
  type GrammarItem,
  type VocabularyItem,
} from '@sakura/shared';
import { GRAMMAR_DATASET } from '../datasets/grammar.js';
import { KANJI_DATASET } from '../datasets/kanji.js';
import { LESSONS, TOPICS } from '../datasets/metadata.js';
import { RADICALS } from '../datasets/radicals.js';
import { VOCABULARY_DATASET } from '../datasets/vocabulary.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KANJIVG_JSON = path.resolve(__dirname, '../../data/kanjivg-strokes.json');

export interface DataValidationReport {
  valid: boolean;
  errors: string[];
  stats: {
    lessons: number;
    radicals: number;
    kanji: number;
    kanjiWithRealStrokes: number;
    vocabulary: number;
    grammar: number;
    totalCompatibilityRules: number;
  };
}

export async function validateAllDatasets(): Promise<DataValidationReport> {
  const errors: string[] = [];

  const lessonCodes = new Set(LESSONS.map((l) => l.code));
  const topicSlugs = new Set(TOPICS.map((t) => t.slug));
  const radicalNumbers = new Set(RADICALS.map((r) => r.radicalNumber));

  // 1. Validate Kanji + authentic KanjiVG strokes
  let kanjiVgMap: Record<string, { strokeCount: number; strokes: unknown[] }> = {};
  try {
    const raw = await fs.readFile(KANJIVG_JSON, 'utf-8');
    kanjiVgMap = JSON.parse(raw).entries ?? {};
  } catch {
    errors.push('Missing packages/data-engine/data/kanjivg-strokes.json. Run fetch:kanjivg first.');
  }

  const seenKanji = new Set<string>();
  let kanjiWithRealStrokes = 0;
  for (const k of KANJI_DATASET) {
    if (seenKanji.has(k.characterJa)) {
      errors.push(`Duplicate kanji: ${k.characterJa}`);
    }
    seenKanji.add(k.characterJa);

    if (!radicalNumbers.has(k.primaryRadicalNumber)) {
      errors.push(`Kanji ${k.characterJa} references unknown primary radical #${k.primaryRadicalNumber}`);
    }
    for (const comp of k.componentRadicalNumbers) {
      if (!radicalNumbers.has(comp)) {
        errors.push(`Kanji ${k.characterJa} references unknown component radical #${comp}`);
      }
    }

    const vg = kanjiVgMap[k.characterJa];
    if (!vg || vg.strokes.length === 0) {
      errors.push(`Kanji ${k.characterJa} is missing authentic KanjiVG strokes`);
    } else {
      kanjiWithRealStrokes += 1;
    }
  }

  // 2. Validate Vocabulary deduplication, classification, and conjugation engine
  const seenVocab = new Set<string>();
  const vocabItems: VocabularyItem[] = [];

  VOCABULARY_DATASET.forEach((v, idx) => {
    const canonicalKey = `${v.kanji ?? v.hiragana}:${v.hiragana}`;
    if (seenVocab.has(canonicalKey)) {
      errors.push(`Duplicate vocabulary canonical_key: ${canonicalKey}`);
    }
    seenVocab.add(canonicalKey);

    if (!lessonCodes.has(v.lessonCode)) {
      errors.push(`Vocabulary ${canonicalKey} references unknown lesson ${v.lessonCode}`);
    }
    if (!topicSlugs.has(v.topicSlug)) {
      errors.push(`Vocabulary ${canonicalKey} references unknown topic ${v.topicSlug}`);
    }

    if (v.wordTypeCode.startsWith('verb_') && !v.verbGroupCode) {
      errors.push(`Verb ${canonicalKey} missing verbGroupCode`);
    }

    // Verify real conjugation works with zero exceptions
    try {
      const forms = conjugateAllForms({
        id: idx + 1,
        kanji: v.kanji,
        hiragana: v.hiragana,
        wordTypeCode: v.wordTypeCode,
        verbGroupCode: v.verbGroupCode ?? null,
        transitivity: v.transitivity ?? 'none',
      });
      if (v.wordTypeCode.startsWith('verb_') && forms.length < 15) {
        errors.push(`Verb ${canonicalKey} generated too few conjugation forms (${forms.length})`);
      }
    } catch (e) {
      errors.push(`Conjugation failed for ${canonicalKey}: ${(e as Error).message}`);
    }

    const pos = POS_COLORS[v.wordTypeCode];
    vocabItems.push({
      id: idx + 1,
      canonicalKey,
      kanji: v.kanji,
      hiragana: v.hiragana,
      katakana: v.katakana ?? null,
      romaji: kanaToRomaji(v.hiragana),
      hanViet: v.hanViet ?? null,
      primaryMeaningVi: v.primaryMeaningVi,
      primaryMeaningEn: v.primaryMeaningEn,
      wordTypeCode: v.wordTypeCode,
      wordTypeNameVi: pos.labelVi,
      wordParentCategory: pos.parentCategory,
      verbGroupCode: v.verbGroupCode ?? null,
      transitivity: v.transitivity ?? 'none',
      jlptCode: v.jlptCode,
      lessonId: 1,
      tags: v.tags,
    });
  });

  // 3. Validate Grammar Compatibility Rules match REAL compatible vocabulary!
  const seenGrammar = new Set<string>();
  let totalCompatibilityRules = 0;

  GRAMMAR_DATASET.forEach((g, idx) => {
    if (seenGrammar.has(g.slug)) {
      errors.push(`Duplicate grammar slug: ${g.slug}`);
    }
    seenGrammar.add(g.slug);

    if (!lessonCodes.has(g.lessonCode)) {
      errors.push(`Grammar ${g.slug} references unknown lesson ${g.lessonCode}`);
    }
    if (g.compatibilityRules.length === 0) {
      errors.push(`Grammar ${g.slug} has 0 compatibility rules`);
    }
    totalCompatibilityRules += g.compatibilityRules.length;

    const grammarObj: Pick<GrammarItem, 'id' | 'compatibilityRules'> = {
      id: idx + 1,
      compatibilityRules: g.compatibilityRules.map((r, rIdx) => ({
        id: rIdx + 1,
        grammarId: idx + 1,
        wordTypeCode: r.wordTypeCode,
        verbGroupCode: r.verbGroupCode ?? null,
        requiredConjugation: r.requiredConjugation,
        prefixJa: r.prefixJa ?? '',
        suffixJa: r.suffixJa,
        suffixKana: r.suffixKana,
        requiredTag: r.requiredTag ?? null,
        excludedTag: r.excludedTag ?? null,
        transitivityFilter: r.transitivityFilter ?? 'any',
        followingClauseType: r.followingClauseType,
        followingClauseHintVi: r.followingClauseHintVi,
        transformationRuleVi: r.transformationRuleVi,
        exceptionNotesVi: r.exceptionNotesVi,
        exampleBaseJa: r.exampleBaseJa,
        exampleTransformedJa: r.exampleTransformedJa,
      })),
    };

    const matches = filterCompatibleVocabulary(grammarObj, vocabItems);
    if (matches.length === 0) {
      errors.push(`Grammar ${g.slug} matched 0 compatible vocabulary entries!`);
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    stats: {
      lessons: LESSONS.length,
      radicals: RADICALS.length,
      kanji: KANJI_DATASET.length,
      kanjiWithRealStrokes,
      vocabulary: VOCABULARY_DATASET.length,
      grammar: GRAMMAR_DATASET.length,
      totalCompatibilityRules,
    },
  };
}

if (process.argv[1] && process.argv[1].endsWith('validateData.ts')) {
  validateAllDatasets().then((report) => {
    console.log('Data Engine Validation Report:', JSON.stringify(report.stats, null, 2));
    if (!report.valid) {
      console.error('Validation FAILED with errors:', report.errors);
      process.exit(1);
    }
    console.log('✅ All datasets normalized, deduplicated, and linguistically validated!');
  });
}
