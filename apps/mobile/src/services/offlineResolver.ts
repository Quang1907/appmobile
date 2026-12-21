import {
  checkConjugationAnswer,
  conjugateAllForms,
  evaluateSentenceTileOrder,
  filterCompatibleVocabulary,
  isLearnableExerciseWord,
  validateGrammarVocabExercise,
  validateKanjiDrawing,
  type ConjugationFormCode,
  type GrammarCompatibilityRule,
  type GrammarItem,
  type JlptCode,
  type Point2D,
  type VerbGroupCode,
  type VocabularyItem,
  type WordTypeCode,
} from '@sakura/shared';
import { offlineDb } from '../storage/offlineDb';
import type { OfflineBundleData } from '../storage/offlineTypes';

function parseQuery(path: string): { pathname: string; params: URLSearchParams } {
  const [rawPath, qs = ''] = path.split('?');
  return { pathname: rawPath || '/', params: new URLSearchParams(qs) };
}

function parseJsonArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw);
      return Array.isArray(p) ? p.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseJsonObject<T = Record<string, unknown>>(raw: unknown): T | null {
  if (!raw) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw as T;
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw);
      return p && typeof p === 'object' && !Array.isArray(p) ? (p as T) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function toVocabularyItem(v: Record<string, unknown>, fallbackJlpt = 'N5'): VocabularyItem {
  const vg = v.verb_group_code ? (String(v.verb_group_code) as VerbGroupCode) : null;
  return {
    id: Number(v.id),
    canonicalKey: String(v.canonical_key ?? v.hiragana ?? ''),
    kanji: v.kanji ? String(v.kanji) : null,
    hiragana: String(v.hiragana ?? ''),
    katakana: v.katakana ? String(v.katakana) : null,
    romaji: String(v.romaji ?? ''),
    hanViet: v.han_viet ? String(v.han_viet) : null,
    primaryMeaningVi: String(v.primary_meaning_vi ?? ''),
    primaryMeaningEn: String(v.primary_meaning_en ?? ''),
    wordTypeCode: String(v.word_type_code ?? 'noun_common') as WordTypeCode,
    wordTypeNameVi: String(v.word_type_name_vi ?? ''),
    wordParentCategory: (v.word_parent_category as VocabularyItem['wordParentCategory']) ?? 'noun',
    verbGroupCode: vg,
    verbGroupNumber: vg === 'group1' ? 1 : vg === 'group2' ? 2 : vg === 'group3' ? 3 : null,
    transitivity: (v.transitivity as VocabularyItem['transitivity']) ?? 'none',
    jlptCode: String(v.jlptCode ?? fallbackJlpt) as JlptCode,
    lessonId: v.lesson_id ? Number(v.lesson_id) : null,
    tags: Array.isArray(v.tags) ? v.tags.map(String) : [],
  };
}

function toCompatRules(g: Record<string, unknown>): GrammarCompatibilityRule[] {
  const raw = Array.isArray(g.compatibilityRules) ? g.compatibilityRules : [];
  return raw.map((r: Record<string, unknown>) => ({
    id: Number(r.id),
    grammarId: Number(g.id),
    wordTypeCode: String(r.word_type_code ?? 'noun_common') as WordTypeCode,
    verbGroupCode: r.verb_group_code ? (String(r.verb_group_code) as VerbGroupCode) : null,
    requiredConjugation: String(r.required_conjugation ?? 'dictionary') as ConjugationFormCode,
    prefixJa: String(r.prefix_ja ?? ''),
    suffixJa: String(r.suffix_ja ?? ''),
    suffixKana: String(r.suffix_kana ?? r.suffix_ja ?? ''),
    requiredTag: r.required_tag ? String(r.required_tag) : null,
    excludedTag: r.excluded_tag ? String(r.excluded_tag) : null,
    transitivityFilter: (r.transitivity_filter as GrammarCompatibilityRule['transitivityFilter']) ?? 'any',
    followingClauseType: (r.following_clause_type as GrammarCompatibilityRule['followingClauseType']) ?? 'sentence_end',
    followingClauseHintVi: String(r.following_clause_hint_vi ?? ''),
    transformationRuleVi: String(r.transformation_rule_vi ?? ''),
  }));
}

function toGrammarItem(g: Record<string, unknown>, fallbackJlpt = 'N5'): GrammarItem {
  return {
    id: Number(g.id),
    slug: String(g.slug ?? ''),
    titleJa: String(g.title_ja ?? ''),
    titleRomaji: String(g.title_romaji ?? ''),
    meaningVi: String(g.meaning_vi ?? ''),
    meaningEn: String(g.meaning_en ?? ''),
    jlptCode: String(g.jlptCode ?? fallbackJlpt) as JlptCode,
    lessonId: g.lesson_id ? Number(g.lesson_id) : null,
    summaryVi: String(g.summary_vi ?? ''),
    detailedExplanationVi: String(g.detailed_explanation_vi ?? ''),
    followingClauseRuleVi: String(g.following_clause_rule_vi ?? ''),
    patterns: [],
    compatibilityRules: toCompatRules(g),
  };
}

function getAllVocab(bundles: OfflineBundleData[]): VocabularyItem[] {
  return bundles.flatMap((b) => (b.vocabulary || []).map((v) => toVocabularyItem(v, b.jlptCode)));
}

/**
 * Resolves GET endpoints from locally downloaded JLPT Offline Bundles (IndexedDB / SQLite)
 * when the device is offline and the exact URL isn't already in `api_cache`.
 */
export async function resolveFromOfflineBundles(path: string): Promise<unknown | null> {
  const { pathname, params } = parseQuery(path.startsWith('/') ? path : `/${path}`);
  const bundles = await offlineDb.getAllOfflineBundles();
  const downloaded = await offlineDb.listDownloadedPackages();

  // Safe lightweight fallbacks that should never show an error screen offline
  if (pathname === '/comments') {
    return { total: 0, items: [], comments: [], offline: true };
  }
  if (pathname === '/feedback/summary') {
    return { total: 0, openCount: 0, resolvedCount: 0 };
  }
  if (pathname === '/progress/summary') {
    return {
      overview: {
        xp: 0,
        streakDays: 0,
        targetJlpt: 'N5',
        plan: 'FREE',
        overallAccuracy: 0,
        dueReviewCount: 0,
      },
      skills: [],
      chibiWardrobe: { outfits: [], accessories: [] },
      weakItems: { vocabulary: [], grammar: [] },
      offline: true,
    };
  }
  if (pathname === '/jlpt/metadata') {
    return {
      dataSources: [
        { code: 'jmdict', name: 'JMdict / EDICT2', licenseName: 'CC BY-SA 4.0' },
        { code: 'kanjidic2', name: 'KANJIDIC2', licenseName: 'CC BY-SA 4.0' },
        { code: 'kanjivg', name: 'KanjiVG', licenseName: 'CC BY-SA 3.0' },
      ],
    };
  }

  // 1. Offline packages list works even if 0 packages downloaded
  if (pathname === '/offline/packages') {
    const levels = ['N5', 'N4', 'N3', 'N2', 'N1'];
    const map = new Map(downloaded.map((d) => [d.jlptCode, d]));
    return {
      userPlan: 'FREE',
      packages: levels.map((lvl, idx) => {
        const d = map.get(lvl);
        return {
          id: idx + 1,
          packageCode: d?.packageCode ?? `jlpt-${lvl.toLowerCase()}`,
          jlptCode: lvl,
          titleVi: d?.titleVi ?? `Gói Offline JLPT ${lvl}`,
          version: d?.version ?? '1.0.0',
          vocabCount: d?.vocabCount ?? 0,
          kanjiCount: d?.kanjiCount ?? 0,
          grammarCount: d?.grammarCount ?? 0,
          sentenceCount: 0,
          sizeBytes: d?.sizeBytes ?? 0,
          checksumSha256: d?.checksumSha256 ?? '',
          isProOnly: lvl !== 'N5',
          canDownload: lvl === 'N5',
        };
      }),
    };
  }

  if (bundles.length === 0) return null;

  const jlptFilter = (params.get('jlpt') || 'ALL').toUpperCase();
  const lessonIdFilter = params.get('lessonId') ? Number(params.get('lessonId')) : null;
  const searchQ = (params.get('search') || params.get('q') || '').trim().toLowerCase();
  const limitNum = Math.min(200, Math.max(10, parseInt(params.get('limit') || '50', 10) || 50));
  const filteredBundles =
    jlptFilter !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(jlptFilter)
      ? bundles.filter((b) => b.jlptCode === jlptFilter)
      : bundles;

  // 2. JLPT Levels summary
  if (pathname === '/jlpt/levels') {
    const LEVEL_JA: Record<string, string> = {
      N5: '初級前半（基礎）',
      N4: '初級後半（基本）',
      N3: '中級前半（日常）',
      N2: '中級後半（実践）',
      N1: '上級（総合）',
    };
    const levels = ['N5', 'N4', 'N3', 'N2', 'N1'].map((code, idx) => {
      const b = bundles.find((x) => x.jlptCode === code);
      return {
        id: idx + 1,
        code,
        nameVi: `JLPT ${code}`,
        nameJa: LEVEL_JA[code] ?? code,
        descriptionVi: b
          ? `Đã lưu Offline (${b.vocabulary.length} từ vựng · ${b.grammar.length} ngữ pháp)`
          : `Chưa tải gói Offline ${code}`,
        vocabCount: b?.vocabulary.length ?? 0,
        kanjiCount: b?.kanji.length ?? 0,
        grammarCount: b?.grammar.length ?? 0,
        lessonCount: b?.lessons.length ?? 0,
        userProgress: {
          vocabLearned: 0,
          kanjiLearned: 0,
          grammarLearned: 0,
          percent: 0,
        },
      };
    });
    return { levels };
  }

  // 3. Lessons list
  if (pathname === '/jlpt/lessons') {
    const lessons = filteredBundles.flatMap((b) =>
      (b.lessons || []).map((ls) => {
        const lid = Number(ls.id);
        const lessonGram = (b.grammar || []).filter((g) => Number(g.lesson_id) === lid);
        return {
          id: lid,
          jlptCode: b.jlptCode,
          textbookTitle: String(ls.textbook_title ?? `Giáo trình Sakura ${b.jlptCode}`),
          lessonNumber: Number(ls.lesson_number ?? 1),
          code: String(ls.code ?? `${b.jlptCode}-L${ls.lesson_number ?? 1}`),
          titleVi: String(ls.title_vi ?? ''),
          titleJa: String(ls.title_ja ?? ''),
          summaryVi: String(ls.summary_vi ?? ls.description_vi ?? ''),
          studyNotesVi: ls.study_notes_vi ? String(ls.study_notes_vi) : null,
          estimatedMinutes: Number(ls.estimated_minutes ?? 25),
          isFree: true,
          vocabCount: (b.vocabulary || []).filter((v) => Number(v.lesson_id) === lid).length,
          grammarCount: lessonGram.length,
          kanjiCount: (b.kanji || []).filter((k) => Number(k.lesson_id) === lid).length,
          sentenceCount: (b.sentences || []).filter((s) => Number(s.lesson_id) === lid).length,
          grammarList: lessonGram.slice(0, 6).map((g) => ({
            id: Number(g.id),
            slug: String(g.slug ?? ''),
            titleJa: String(g.title_ja ?? ''),
            meaningVi: String(g.meaning_vi ?? ''),
          })),
        };
      })
    );
    return { lessons };
  }

  // 4. Lesson detail
  const lessonMatch = pathname.match(/^\/jlpt\/lessons\/(\d+)$/);
  if (lessonMatch) {
    const targetId = Number(lessonMatch[1]);
    for (const b of bundles) {
      const sortedLessons = [...(b.lessons || [])].sort(
        (a, c) => Number(a.lesson_number ?? 0) - Number(c.lesson_number ?? 0)
      );
      const lsIdx = sortedLessons.findIndex((x) => Number(x.id) === targetId);
      if (lsIdx === -1) continue;
      const ls = sortedLessons[lsIdx]!;
      const vocab = (b.vocabulary || []).filter((v) => Number(v.lesson_id) === targetId);
      const gram = (b.grammar || []).filter((g) => Number(g.lesson_id) === targetId);
      const kan = (b.kanji || []).filter((k) => Number(k.lesson_id) === targetId);
      const sents = (b.sentences || []).filter((s) => Number(s.lesson_id) === targetId);
      const reads = (b.readingPassages || []).filter((r) => Number(r.lesson_id) === targetId);
      return {
        lesson: {
          id: Number(ls.id),
          jlptCode: b.jlptCode,
          textbookTitle: String(ls.textbook_title ?? `Giáo trình Sakura ${b.jlptCode}`),
          lessonNumber: Number(ls.lesson_number ?? 1),
          code: String(ls.code ?? ''),
          titleVi: String(ls.title_vi ?? ''),
          titleJa: String(ls.title_ja ?? ''),
          summaryVi: String(ls.summary_vi ?? ls.description_vi ?? ''),
          studyNotesVi: ls.study_notes_vi ? String(ls.study_notes_vi) : null,
          keyCaveats: parseJsonObject(ls.key_caveats_json),
          estimatedMinutes: Number(ls.estimated_minutes ?? 25),
          prevLessonId: lsIdx > 0 ? Number(sortedLessons[lsIdx - 1]!.id) : null,
          nextLessonId: lsIdx < sortedLessons.length - 1 ? Number(sortedLessons[lsIdx + 1]!.id) : null,
          vocabCount: vocab.length,
          grammarCount: gram.length,
          kanjiCount: kan.length,
          sentenceCount: sents.length,
          readingCount: reads.length,
        },
        vocabulary: vocab.map((v) => ({
          id: Number(v.id),
          kanji: v.kanji ? String(v.kanji) : null,
          hiragana: String(v.hiragana ?? ''),
          katakana: v.katakana ? String(v.katakana) : null,
          romaji: String(v.romaji ?? ''),
          han_viet: v.han_viet ? String(v.han_viet) : null,
          primary_meaning_vi: String(v.primary_meaning_vi ?? ''),
          word_type_code: String(v.word_type_code ?? 'noun_common'),
          word_type_name_vi: String(v.word_type_name_vi ?? ''),
          word_parent_category: String(v.word_parent_category ?? 'noun'),
          verb_group_number:
            v.verb_group_code === 'group1'
              ? 1
              : v.verb_group_code === 'group2'
                ? 2
                : v.verb_group_code === 'group3'
                  ? 3
                  : null,
        })),
        grammar: gram.map((g) => ({
          id: Number(g.id),
          slug: String(g.slug ?? ''),
          title_ja: String(g.title_ja ?? ''),
          title_romaji: String(g.title_romaji ?? ''),
          meaning_vi: String(g.meaning_vi ?? ''),
          summary_vi: String(g.summary_vi ?? ''),
          detailed_explanation_vi: g.detailed_explanation_vi ? String(g.detailed_explanation_vi) : null,
          nuance_vi: g.nuance_vi ? String(g.nuance_vi) : null,
          following_clause_rule_vi: String(g.following_clause_rule_vi ?? ''),
          exceptions_vi: g.exceptions_vi ? String(g.exceptions_vi) : null,
          ruleCount: Array.isArray(g.compatibilityRules) ? g.compatibilityRules.length : 0,
          patterns: (Array.isArray(g.patterns) ? g.patterns : []).map((p: Record<string, unknown>) => ({
            formulaJa: String(p.formula_ja ?? ''),
            formulaVi: String(p.formula_vi ?? ''),
            notesVi: p.notes_vi ? String(p.notes_vi) : null,
          })),
          compatibilityRules: (Array.isArray(g.compatibilityRules) ? g.compatibilityRules : []).map(
            (r: Record<string, unknown>) => ({
              wordTypeCode: String(r.word_type_code ?? 'noun_common'),
              requiredConjugation: String(r.required_conjugation ?? 'dictionary'),
              transformationRuleVi: String(r.transformation_rule_vi ?? ''),
              exampleBaseJa: r.example_base_ja ? String(r.example_base_ja) : null,
              exampleTransformedJa: r.example_transformed_ja ? String(r.example_transformed_ja) : null,
            })
          ),
          examples: [],
        })),
        kanji: kan.map((k) => ({
          id: Number(k.id),
          character_ja: String(k.character_ja ?? ''),
          han_viet: String(k.han_viet ?? ''),
          meaning_vi: String(k.meaning_vi ?? ''),
          stroke_count: Number(k.stroke_count ?? 1),
        })),
        sentences: sents.map((s) => ({
          id: Number(s.id),
          text_ja: String(s.text_ja ?? ''),
          reading_kana: String(s.reading_kana ?? ''),
          romaji: String(s.romaji ?? ''),
          meaning_vi: String(s.meaning_vi ?? ''),
        })),
        readings: reads.map((p) => ({
          id: Number(p.id),
          jlptCode: b.jlptCode,
          lessonId: p.lesson_id ? Number(p.lesson_id) : null,
          titleJa: String(p.title_ja ?? ''),
          titleVi: String(p.title_vi ?? ''),
          textJa: String(p.text_ja ?? ''),
          readingKana: String(p.reading_kana ?? ''),
          translationVi: String(p.translation_vi ?? ''),
          questions: (Array.isArray(p.questions) ? p.questions : []).map((q: Record<string, unknown>) => ({
            id: Number(q.id),
            questionJa: q.question_ja ? String(q.question_ja) : null,
            questionKana: q.question_kana ? String(q.question_kana) : null,
            questionVi: String(q.question_vi ?? ''),
            optionsJa: parseJsonArray(q.options_ja_json),
            optionsKana: parseJsonArray(q.options_kana_json),
            optionsVi: parseJsonArray(q.options_json),
            correctIndex: Number(q.correct_index ?? 0),
            explanationVi: String(q.explanation_vi ?? ''),
          })),
        })),
      };
    }
    return null;
  }

  // 5. Vocabulary list & taxonomy & detail
  if (pathname === '/vocabulary/taxonomy') {
    const vocab = getAllVocab(filteredBundles);
    const byWt = new Map<string, { code: string; nameVi: string; parentCategory: string; wordCount: number }>();
    const byVg = new Map<string, { code: string; groupNumber: number; nameVi: string; wordCount: number }>();
    for (const v of vocab) {
      const cur = byWt.get(v.wordTypeCode) ?? {
        code: v.wordTypeCode,
        nameVi: v.wordTypeNameVi || v.wordTypeCode,
        parentCategory: v.wordParentCategory,
        wordCount: 0,
      };
      cur.wordCount++;
      byWt.set(v.wordTypeCode, cur);
      if (v.verbGroupCode && v.verbGroupNumber) {
        const g = byVg.get(v.verbGroupCode) ?? {
          code: v.verbGroupCode,
          groupNumber: v.verbGroupNumber,
          nameVi: `Động từ nhóm ${v.verbGroupNumber}`,
          wordCount: 0,
        };
        g.wordCount++;
        byVg.set(v.verbGroupCode, g);
      }
    }
    const wordTypes = [...byWt.values()].map((w, i) => ({
      id: i + 1,
      ...w,
      nameJa: '',
      colorHex: '#E85D88',
      descriptionVi: '',
      learnedCount: 0,
      masteredCount: 0,
      samples: vocab
        .filter((v) => v.wordTypeCode === w.code)
        .slice(0, 4)
        .map((v) => ({ id: v.id, display: v.kanji || v.hiragana, hiragana: v.hiragana, meaningVi: v.primaryMeaningVi })),
    }));
    const verbGroups = [...byVg.values()].map((g, i) => ({
      id: i + 1,
      ...g,
      nameJa: '',
      descriptionVi: '',
      learnedCount: 0,
      masteredCount: 0,
      samples: vocab
        .filter((v) => v.verbGroupCode === g.code)
        .slice(0, 4)
        .map((v) => ({ id: v.id, display: v.kanji || v.hiragana, hiragana: v.hiragana, meaningVi: v.primaryMeaningVi })),
    }));
    return {
      summary: { totalWords: vocab.length, learnedWords: 0, masteredWords: 0 },
      topics: [],
      wordTypes,
      wordTypeGroups: [
        { code: 'verb', nameVi: 'Động từ', nameJa: '動詞', colorHex: '#E85D88', descriptionVi: 'Động từ nhóm 1, 2, 3' },
        { code: 'noun', nameVi: 'Danh từ', nameJa: '名詞', colorHex: '#2563EB', descriptionVi: 'Danh từ thông dụng & danh động từ' },
        { code: 'adjective', nameVi: 'Tính từ', nameJa: '形容詞', colorHex: '#10B981', descriptionVi: 'Tính từ đuôi い và な' },
        { code: 'other', nameVi: 'Loại từ khác', nameJa: 'その他', colorHex: '#8B5CF6', descriptionVi: 'Phó từ, trợ từ, liên từ' },
      ].map((grp) => {
        const grpItems = wordTypes.filter((w) => w.parentCategory === grp.code);
        return {
          ...grp,
          wordCount: grpItems.reduce((acc, it) => acc + it.wordCount, 0),
          learnedCount: 0,
          masteredCount: 0,
          items: grpItems,
        };
      }),
      verbGroups,
      transitivity: [],
      jlptLevels: [],
    };
  }

  if (pathname === '/vocabulary') {
    const wtFilter = params.get('wordType') || '';
    const parentCat = params.get('parentCategory') || '';
    const vgFilter = params.get('verbGroup') || '';
    let items = getAllVocab(filteredBundles).filter((v) => {
      if (lessonIdFilter && v.lessonId !== lessonIdFilter) return false;
      if (wtFilter && v.wordTypeCode !== wtFilter) return false;
      if (parentCat && v.wordParentCategory !== parentCat) return false;
      if (vgFilter && v.verbGroupCode !== vgFilter) return false;
      if (searchQ) {
        const hay = `${v.kanji ?? ''} ${v.hiragana} ${v.romaji} ${v.primaryMeaningVi}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });
    const total = items.length;
    items = items.slice(0, limitNum);
    return {
      total,
      page: 1,
      limit: limitNum,
      items: items.map((v) => ({
        ...v,
        studyStatus: 'new',
        correctCount: 0,
        wrongCount: 0,
      })),
    };
  }

  const vocabDetailMatch = pathname.match(/^\/vocabulary\/(\d+)$/);
  if (vocabDetailMatch) {
    const targetId = Number(vocabDetailMatch[1]);
    for (const b of bundles) {
      const raw = (b.vocabulary || []).find((v) => Number(v.id) === targetId);
      if (!raw) continue;
      const v = toVocabularyItem(raw, b.jlptCode);
      const conjugations = conjugateAllForms({
        id: v.id,
        kanji: v.kanji,
        hiragana: v.hiragana,
        wordTypeCode: v.wordTypeCode,
        verbGroupCode: v.verbGroupCode,
        transitivity: v.transitivity,
      });
      const compatGrammars = (b.grammar || [])
        .map((g) => {
          const gItem = toGrammarItem(g, b.jlptCode);
          const m = filterCompatibleVocabulary(gItem, [v])[0];
          if (!m) return null;
          return {
            id: gItem.id,
            slug: gItem.slug,
            title_ja: gItem.titleJa,
            meaning_vi: gItem.meaningVi,
            jlpt_code: gItem.jlptCode,
            required_conjugation: m.rule.requiredConjugation,
            prefix_ja: m.rule.prefixJa,
            suffix_ja: m.rule.suffixJa,
          };
        })
        .filter(Boolean)
        .slice(0, 20);
      return {
        vocabulary: {
          ...v,
          posColor: '#E85D88',
          senses: [],
          conjugations,
          linkedKanji: [],
          examples: [],
          compatibleGrammars: compatGrammars,
          provenance: [],
          progress: null,
        },
      };
    }
    return null;
  }

  // 6. Kanji list & detail
  if (pathname === '/kanji') {
    let items = filteredBundles.flatMap((b) =>
      (b.kanji || []).map((k) => {
        const readings = Array.isArray(k.readings) ? k.readings : [];
        return {
          id: Number(k.id),
          characterJa: String(k.character_ja ?? ''),
          hanViet: String(k.han_viet ?? ''),
          meaningVi: String(k.meaning_vi ?? ''),
          meaningEn: String(k.meaning_en ?? ''),
          strokeCount: Number(k.stroke_count ?? 1),
          jlptCode: b.jlptCode,
          onReadings: readings
            .filter((r: Record<string, unknown>) => String(r.reading_type) === 'on')
            .map((r: Record<string, unknown>) => String(r.reading_kana ?? '')),
          kunReadings: readings
            .filter((r: Record<string, unknown>) => String(r.reading_type) === 'kun')
            .map((r: Record<string, unknown>) => String(r.reading_kana ?? '')),
          bestWritingScore: 0,
          primaryRadical: null,
          studyStatus: 'new',
        };
      })
    );
    if (searchQ) {
      items = items.filter(
        (k) =>
          k.characterJa.includes(searchQ) ||
          k.hanViet.toLowerCase().includes(searchQ) ||
          k.meaningVi.toLowerCase().includes(searchQ)
      );
    }
    return { total: items.length, page: 1, limit: limitNum, items: items.slice(0, limitNum) };
  }

  const kanjiDetailMatch = pathname.match(/^\/kanji\/(\d+)$/);
  if (kanjiDetailMatch) {
    const targetId = Number(kanjiDetailMatch[1]);
    for (const b of bundles) {
      const k = (b.kanji || []).find((x) => Number(x.id) === targetId);
      if (!k) continue;
      const readings = Array.isArray(k.readings) ? k.readings : [];
      const strokes = Array.isArray(k.strokes) ? k.strokes : [];
      return {
        kanji: {
          id: Number(k.id),
          characterJa: String(k.character_ja ?? ''),
          hanViet: String(k.han_viet ?? ''),
          meaningVi: String(k.meaning_vi ?? ''),
          meaningEn: String(k.meaning_en ?? ''),
          strokeCount: Number(k.stroke_count ?? strokes.length ?? 1),
          jlptCode: b.jlptCode,
          mnemonicVi: k.mnemonic_vi ? String(k.mnemonic_vi) : null,
          readings: readings.map((r: Record<string, unknown>) => ({
            readingType: String(r.reading_type ?? 'kun'),
            readingKana: String(r.reading_kana ?? ''),
            readingRomaji: String(r.reading_romaji ?? ''),
          })),
          strokes: strokes.map((s: Record<string, unknown>) => ({
            strokeNumber: Number(s.stroke_number),
            svgPath: String(s.svg_path ?? ''),
            strokeType: s.stroke_type ? String(s.stroke_type) : null,
            startX: s.start_x != null ? Number(s.start_x) : null,
            startY: s.start_y != null ? Number(s.start_y) : null,
            labelX: s.label_x != null ? Number(s.label_x) : null,
            labelY: s.label_y != null ? Number(s.label_y) : null,
          })),
          vocabulary: [],
          radicals: [],
        },
      };
    }
    return null;
  }

  // 7. Grammar list, detail & compatible-vocabulary
  if (pathname === '/grammar') {
    let items = filteredBundles.flatMap((b) =>
      (b.grammar || []).map((g) => ({
        id: Number(g.id),
        slug: String(g.slug ?? ''),
        titleJa: String(g.title_ja ?? ''),
        titleRomaji: String(g.title_romaji ?? ''),
        meaningVi: String(g.meaning_vi ?? ''),
        meaningEn: String(g.meaning_en ?? ''),
        summaryVi: String(g.summary_vi ?? ''),
        nuanceVi: g.nuance_vi ? String(g.nuance_vi) : null,
        exceptionsVi: g.exceptions_vi ? String(g.exceptions_vi) : null,
        jlptCode: b.jlptCode,
        lessonId: g.lesson_id ? Number(g.lesson_id) : null,
        ruleCount: Array.isArray(g.compatibilityRules) ? g.compatibilityRules.length : 0,
        studyStatus: 'new',
        sentencesBuilt: 0,
      }))
    );
    if (lessonIdFilter) items = items.filter((g) => g.lessonId === lessonIdFilter);
    if (searchQ) {
      items = items.filter(
        (g) =>
          g.titleJa.toLowerCase().includes(searchQ) ||
          g.titleRomaji.toLowerCase().includes(searchQ) ||
          g.meaningVi.toLowerCase().includes(searchQ)
      );
    }
    return { total: items.length, items };
  }

  const grammarCompatMatch = pathname.match(/^\/grammar\/(\d+)\/compatible-vocabulary$/);
  if (grammarCompatMatch) {
    const gid = Number(grammarCompatMatch[1]);
    for (const b of bundles) {
      const gRaw = (b.grammar || []).find((x) => Number(x.id) === gid);
      if (!gRaw) continue;
      const gItem = toGrammarItem(gRaw, b.jlptCode);
      const pool = getAllVocab(filteredBundles).filter((v) => isLearnableExerciseWord(v));
      const matched = filterCompatibleVocabulary(gItem, pool);
      return {
        grammarId: gItem.id,
        grammarTitleJa: gItem.titleJa,
        grammarMeaningVi: gItem.meaningVi,
        totalCompatible: matched.length,
        items: matched.slice(0, 120).map((m) => ({
          vocabulary: m.vocabulary,
          rule: m.rule,
          expectedConjugatedKanji: m.expectedConjugatedKanji,
          expectedConjugatedKana: m.expectedConjugatedKana,
          expectedSegmentKanji: m.expectedSegmentKanji,
          expectedSegmentKana: m.expectedSegmentKana,
        })),
      };
    }
    return null;
  }

  const grammarDetailMatch = pathname.match(/^\/grammar\/(\d+)$/);
  if (grammarDetailMatch) {
    const gid = Number(grammarDetailMatch[1]);
    for (const b of bundles) {
      const gRaw = (b.grammar || []).find((x) => Number(x.id) === gid);
      if (!gRaw) continue;
      const gItem = toGrammarItem(gRaw, b.jlptCode);
      return {
        grammar: {
          ...gItem,
          nuanceVi: gRaw.nuance_vi ? String(gRaw.nuance_vi) : null,
          exceptionsVi: gRaw.exceptions_vi ? String(gRaw.exceptions_vi) : null,
          examples: [],
          provenance: [],
          progress: null,
        },
      };
    }
    return null;
  }

  // 8. Reading passages
  if (pathname === '/sentences/reading-passages') {
    const passages = filteredBundles
      .flatMap((b) =>
        (b.readingPassages || []).map((p) => ({
          id: Number(p.id),
          jlptCode: b.jlptCode,
          lessonId: p.lesson_id ? Number(p.lesson_id) : null,
          titleJa: String(p.title_ja ?? ''),
          titleVi: String(p.title_vi ?? ''),
          textJa: String(p.text_ja ?? ''),
          readingKana: String(p.reading_kana ?? ''),
          translationVi: String(p.translation_vi ?? ''),
          questions: (Array.isArray(p.questions) ? p.questions : []).map((q: Record<string, unknown>) => ({
            id: Number(q.id),
            questionJa: q.question_ja ? String(q.question_ja) : null,
            questionKana: q.question_kana ? String(q.question_kana) : null,
            questionVi: String(q.question_vi ?? ''),
            optionsJa: parseJsonArray(q.options_ja_json),
            optionsKana: parseJsonArray(q.options_kana_json),
            optionsVi: parseJsonArray(q.options_json),
            correctIndex: Number(q.correct_index ?? 0),
            explanationVi: String(q.explanation_vi ?? ''),
          })),
        }))
      )
      .filter((p) => !lessonIdFilter || p.lessonId === lessonIdFilter);
    return { passages };
  }

  // 9. Sentences & Writing Prompts & Listening Drills
  if (pathname === '/sentences' || pathname === '/sentences/writing-prompts') {
    const sentences = filteredBundles
      .flatMap((b) =>
        (b.sentences || []).map((s) => ({
          id: Number(s.id),
          jlptCode: b.jlptCode,
          textJa: String(s.text_ja ?? ''),
          readingKana: String(s.reading_kana ?? ''),
          romaji: String(s.romaji ?? ''),
          meaningVi: String(s.meaning_vi ?? ''),
        }))
      )
      .slice(0, 40);
    return pathname === '/sentences/writing-prompts' ? { prompts: sentences } : { sentences };
  }

  if (pathname === '/audio/listening-drills') {
    const drills = filteredBundles
      .flatMap((b) =>
        (b.sentences || []).slice(0, 20).map((s) => {
          const textJa = String(s.text_ja ?? '');
          const readingKana = String(s.reading_kana ?? textJa);
          const blankAnswer = textJa.slice(0, Math.min(3, textJa.length));
          return {
            id: Number(s.id),
            textJa,
            readingKana,
            romaji: String(s.romaji ?? ''),
            meaningVi: String(s.meaning_vi ?? ''),
            jlptCode: b.jlptCode,
            blankAnswer,
            blankAnswerKana: blankAnswer,
            maskedTextJa: `＿＿＿${textJa.slice(blankAnswer.length)}`,
          };
        })
      )
      .slice(0, 20);
    return { drills };
  }

  // 10. Conjugation drill
  if (pathname === '/conjugation/drill') {
    const wtFilter = params.get('wordType') || '';
    const vgFilter = params.get('verbGroup') || '';
    const pool = getAllVocab(filteredBundles)
      .filter((v) => {
        if (!isLearnableExerciseWord(v)) return false;
        const isConj = v.wordTypeCode.startsWith('verb_') || v.wordTypeCode === 'adj_i' || v.wordTypeCode === 'adj_na';
        if (!isConj) return false;
        if (wtFilter && v.wordTypeCode !== wtFilter) return false;
        if (vgFilter && v.verbGroupCode !== vgFilter) return false;
        return true;
      })
      .slice(0, 30);
    return {
      items: pool.map((v) => ({
        vocabularyId: v.id,
        kanji: v.kanji,
        hiragana: v.hiragana,
        romaji: v.romaji,
        meaningVi: v.primaryMeaningVi,
        jlptCode: v.jlptCode,
        wordTypeCode: v.wordTypeCode,
        wordTypeNameVi: v.wordTypeNameVi,
        hintVi: null,
      })),
    };
  }

  // 11. Flashcards, Minigame, SRS queue
  if (pathname === '/reviews/flashcards') {
    const type = params.get('type') === 'kanji' ? 'kanji' : 'vocabulary';
    if (type === 'kanji') {
      const cards = filteredBundles
        .flatMap((b) =>
          (b.kanji || []).slice(0, 40).map((k) => ({
            id: Number(k.id),
            frontJa: String(k.character_ja ?? ''),
            reading: String(k.han_viet ?? ''),
            hanViet: String(k.han_viet ?? ''),
            backVi: String(k.meaning_vi ?? ''),
            badge: b.jlptCode,
          }))
        )
        .slice(0, 40);
      return { cards };
    }
    const cards = getAllVocab(filteredBundles)
      .slice(0, 40)
      .map((v) => ({
        id: v.id,
        frontJa: v.kanji || v.hiragana,
        reading: v.hiragana,
        romaji: v.romaji,
        hanViet: v.hanViet,
        backVi: v.primaryMeaningVi,
        backEn: v.primaryMeaningEn,
        badge: v.jlptCode,
      }));
    return { cards };
  }

  if (pathname === '/reviews/minigame') {
    const pool = getAllVocab(filteredBundles).slice(0, 40);
    const questions = pool.slice(0, 10).map((v, idx) => {
      const distractors = pool
        .filter((x) => x.id !== v.id)
        .slice(idx % Math.max(1, pool.length - 4), (idx % Math.max(1, pool.length - 4)) + 3)
        .map((d) => d.primaryMeaningVi);
      const options = [v.primaryMeaningVi, ...distractors];
      return {
        id: v.id,
        promptJa: v.kanji || v.hiragana,
        reading: v.hiragana,
        correctAnswer: v.primaryMeaningVi,
        options,
        jlptCode: v.jlptCode,
      };
    });
    return { questions };
  }

  if (pathname === '/reviews/queue') {
    return { dueCount: 0, items: [], offline: true };
  }

  // 12. Radicals list & detail
  if (pathname === '/radicals') {
    const seen = new Set<number>();
    const radicals = bundles
      .flatMap((b) => b.radicals || [])
      .filter((r) => {
        const rid = Number(r.id);
        if (seen.has(rid)) return false;
        seen.add(rid);
        return true;
      })
      .map((r) => ({
        id: Number(r.id),
        radicalNumber: Number(r.radical_number ?? 1),
        characterJa: String(r.character_ja ?? ''),
        nameVi: String(r.name_vi ?? ''),
        meaningVi: String(r.meaning_vi ?? ''),
        strokeCount: Number(r.stroke_count ?? 1),
      }));
    return { radicals };
  }

  const radicalDetailMatch = pathname.match(/^\/radicals\/(\d+)$/);
  if (radicalDetailMatch) {
    const rid = Number(radicalDetailMatch[1]);
    for (const b of bundles) {
      const r = (b.radicals || []).find((x) => Number(x.id) === rid);
      if (r) {
        return {
          radical: {
            id: Number(r.id),
            radicalNumber: Number(r.radical_number ?? 1),
            characterJa: String(r.character_ja ?? ''),
            nameVi: String(r.name_vi ?? ''),
            meaningVi: String(r.meaning_vi ?? ''),
            strokeCount: Number(r.stroke_count ?? 1),
            kanjiList: [],
          },
        };
      }
    }
    return null;
  }

  // 13. Global Search offline
  if (pathname === '/search' && searchQ) {
    const vocab = getAllVocab(bundles)
      .filter(
        (v) =>
          (v.kanji ?? '').toLowerCase().includes(searchQ) ||
          v.hiragana.toLowerCase().includes(searchQ) ||
          v.romaji.toLowerCase().includes(searchQ) ||
          v.primaryMeaningVi.toLowerCase().includes(searchQ)
      )
      .slice(0, 15);

    const kanji = bundles
      .flatMap((b) => b.kanji || [])
      .filter(
        (k) =>
          String(k.character_ja ?? '').includes(searchQ) ||
          String(k.han_viet ?? '').toLowerCase().includes(searchQ) ||
          String(k.meaning_vi ?? '').toLowerCase().includes(searchQ)
      )
      .slice(0, 12)
      .map((k) => ({
        id: Number(k.id),
        characterJa: String(k.character_ja ?? ''),
        hanViet: String(k.han_viet ?? ''),
        meaningVi: String(k.meaning_vi ?? ''),
        jlptCode: String(k.jlptCode ?? 'N5'),
        strokeCount: Number(k.stroke_count ?? 1),
      }));

    const grammar = bundles
      .flatMap((b) => b.grammar || [])
      .filter(
        (g) =>
          String(g.title_ja ?? '').toLowerCase().includes(searchQ) ||
          String(g.title_romaji ?? '').toLowerCase().includes(searchQ) ||
          String(g.meaning_vi ?? '').toLowerCase().includes(searchQ)
      )
      .slice(0, 12)
      .map((g) => ({
        id: Number(g.id),
        titleJa: String(g.title_ja ?? ''),
        meaningVi: String(g.meaning_vi ?? ''),
        jlptCode: String(g.jlptCode ?? 'N5'),
      }));

    return {
      query: searchQ,
      total: vocab.length + kanji.length + grammar.length,
      counts: {
        vocabulary: vocab.length,
        kanji: kanji.length,
        grammar: grammar.length,
        lessons: 0,
        radicals: 0,
      },
      vocabulary: vocab,
      kanji,
      grammar,
      lessons: [],
      radicals: [],
    };
  }

  return null;
}

/**
 * Evaluates practice/exercise POST endpoints locally with @sakura/shared engines when offline!
 */
export async function resolveOfflinePost(path: string, body: unknown): Promise<unknown | null> {
  const { pathname } = parseQuery(path.startsWith('/') ? path : `/${path}`);
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;

  // 1. Conjugation check offline
  if (pathname === '/conjugation/check') {
    const vocabId = Number(payload.vocabularyId);
    const form = String(payload.targetForm ?? 'te') as ConjugationFormCode;
    const userAnswer = String(payload.userAnswer ?? '');
    const bundles = await offlineDb.getAllOfflineBundles();
    const vocab = getAllVocab(bundles).find((v) => v.id === vocabId);
    if (!vocab) return null;
    const result = checkConjugationAnswer(
      {
        id: vocab.id,
        kanji: vocab.kanji,
        hiragana: vocab.hiragana,
        wordTypeCode: vocab.wordTypeCode,
        verbGroupCode: vocab.verbGroupCode,
        transitivity: vocab.transitivity,
      },
      form,
      userAnswer
    );
    return { result, xpEarned: result.isCorrect ? 10 : 2, offline: true };
  }

  // 2. Grammar + Vocab check offline
  const gramCheckMatch = pathname.match(/^\/grammar\/(\d+)\/check-exercise$/);
  if (gramCheckMatch) {
    const gid = Number(gramCheckMatch[1]);
    const vocabId = Number(payload.vocabularyId);
    const bundles = await offlineDb.getAllOfflineBundles();
    const vocab = getAllVocab(bundles).find((v) => v.id === vocabId);
    let gItem: GrammarItem | null = null;
    for (const b of bundles) {
      const gRaw = (b.grammar || []).find((x) => Number(x.id) === gid);
      if (gRaw) {
        gItem = toGrammarItem(gRaw, b.jlptCode);
        break;
      }
    }
    if (!gItem || !vocab) return null;
    const matched = filterCompatibleVocabulary(gItem, [vocab])[0];
    if (!matched) return null;
    const result = validateGrammarVocabExercise({
      grammar: gItem,
      rule: matched.rule,
      vocabulary: vocab,
      userConjugatedInput: String(payload.userConjugatedInput ?? ''),
      userFullSentence: payload.userFullSentence ? String(payload.userFullSentence) : undefined,
    });
    return { result, xpEarned: result.overallPassed ? 15 : 3, offline: true };
  }

  // 3. Sentence order check offline
  if (pathname === '/sentences/check-order') {
    const selected = Array.isArray(payload.selectedTokens) ? payload.selectedTokens.map(String) : [];
    const expected = Array.isArray(payload.expectedTokens) ? payload.expectedTokens.map(String) : [];
    return { result: evaluateSentenceTileOrder(selected, expected), offline: true };
  }

  // 4. Kanji stroke writing check offline
  const kanjiWriteMatch = pathname.match(/^\/kanji\/(\d+)\/check-writing$/);
  if (kanjiWriteMatch) {
    const kid = Number(kanjiWriteMatch[1]);
    const drawnStrokes = (Array.isArray(payload.drawnStrokes) ? payload.drawnStrokes : []) as Point2D[][];
    const bundles = await offlineDb.getAllOfflineBundles();
    for (const b of bundles) {
      const k = (b.kanji || []).find((x) => Number(x.id) === kid);
      if (!k || !Array.isArray(k.strokes)) continue;
      const expectedStrokes = k.strokes.map((s: Record<string, unknown>) => ({
        strokeNumber: Number(s.stroke_number),
        svgPath: String(s.svg_path ?? ''),
        strokeType: s.stroke_type ? String(s.stroke_type) : null,
        startX: s.start_x != null ? Number(s.start_x) : null,
        startY: s.start_y != null ? Number(s.start_y) : null,
      }));
      const canvasSize = typeof payload.canvasSize === 'number' ? payload.canvasSize : 280;
      const result = validateKanjiDrawing(expectedStrokes, drawnStrokes, canvasSize);
      return { result, xpEarned: result.passed ? 15 : 3, offline: true };
    }
  }

  // 5. Queue progress record offline
  if (pathname === '/progress/record') {
    await offlineDb.enqueueSyncMutation({
      clientMutationId: `prog_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      entityType: 'progress',
      entityId: String(payload.itemId ?? payload.lessonId ?? 0),
      operation: 'upsert',
      payload,
      clientTimestamp: new Date().toISOString(),
    });
    return { recorded: true, xpEarned: 5, queuedOffline: true };
  }

  return null;
}
