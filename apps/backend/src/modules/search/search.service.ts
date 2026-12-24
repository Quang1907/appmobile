import { parseSvgPathToPoints, resamplePolyline, type Point2D } from '@sakura/shared';
import * as searchRepo from './search.repository.js';
import type {
  HandwritingQueryInput,
  NormalizedKanjiTemplate,
  SearchQueryInput,
} from './search.types.js';

let cachedKanjiTemplates: NormalizedKanjiTemplate[] | null = null;
let templateLoadPromise: Promise<NormalizedKanjiTemplate[]> | null = null;

function normalizeStrokeSet(rawStrokes: Point2D[][], sampleCount = 8): Point2D[][] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const st of rawStrokes) {
    for (const p of st) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }
  if (!Number.isFinite(minX)) return [];

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  // Minimum span prevents thin 1-stroke lines (e.g. 一 or 丨) from distorting aspect ratio
  const scale = Math.max(spanX, spanY, 32);
  const offsetX = (scale - spanX) / 2;
  const offsetY = (scale - spanY) / 2;

  return rawStrokes
    .filter((st) => st.length > 0)
    .map((st) => {
      const resampled = resamplePolyline(st, sampleCount);
      return resampled.map((p) => ({
        x: ((p.x - minX + offsetX) / scale) * 100,
        y: ((p.y - minY + offsetY) / scale) * 100,
      }));
    });
}

function strokeDistance(a: Point2D[], b: Point2D[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 100;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const dx = a[i]!.x - b[i]!.x;
    const dy = a[i]!.y - b[i]!.y;
    sum += Math.hypot(dx, dy);
  }
  const meanDist = sum / n;

  // Add directional cosine penalty comparing start -> end vectors
  const avx = a[n - 1]!.x - a[0]!.x;
  const avy = a[n - 1]!.y - a[0]!.y;
  const bvx = b[n - 1]!.x - b[0]!.x;
  const bvy = b[n - 1]!.y - b[0]!.y;
  const alen = Math.hypot(avx, avy);
  const blen = Math.hypot(bvx, bvy);
  let dirPenalty = 0;
  if (alen > 4 && blen > 4) {
    const cos = (avx * bvx + avy * bvy) / (alen * blen);
    dirPenalty = (1 - Math.max(-1, Math.min(1, cos))) * 14;
  }

  return meanDist + dirPenalty;
}

function scoreKanjiMatch(userStrokes: Point2D[][], tmplStrokes: Point2D[][]): number {
  const m = userStrokes.length;
  const n = tmplStrokes.length;
  if (m === 0 || n === 0) return 999;

  // 1. Ordered stroke-by-stroke distance
  const pairLen = Math.min(m, n);
  let orderedSum = 0;
  for (let i = 0; i < pairLen; i++) {
    orderedSum += strokeDistance(userStrokes[i]!, tmplStrokes[i]!);
  }
  const orderedAvg = orderedSum / pairLen;

  // 2. Order-tolerant greedy matching (helps when user swaps 2 stroke orders)
  let bestAvg = orderedAvg;
  if (m >= 2 && m <= 16 && Math.abs(m - n) <= 1) {
    const used = new Array<boolean>(n).fill(false);
    let greedySum = 0;
    let outOfOrderCount = 0;
    for (let i = 0; i < m; i++) {
      let bestJ = -1;
      let bestD = Infinity;
      for (let j = 0; j < n; j++) {
        if (used[j]) continue;
        const d = strokeDistance(userStrokes[i]!, tmplStrokes[j]!);
        if (d < bestD) {
          bestD = d;
          bestJ = j;
        }
      }
      if (bestJ >= 0) {
        used[bestJ] = true;
        greedySum += bestD;
        if (bestJ !== i) outOfOrderCount++;
      }
    }
    const greedyAvg = greedySum / m + outOfOrderCount * 2.5;
    if (greedyAvg < bestAvg) bestAvg = greedyAvg;
  }

  // Penalty for stroke count difference (slight penalty for +/-1 stroke)
  const countPenalty = Math.abs(m - n) * 11;
  return bestAvg + countPenalty;
}

async function getKanjiTemplates(): Promise<NormalizedKanjiTemplate[]> {
  if (cachedKanjiTemplates) return cachedKanjiTemplates;
  if (templateLoadPromise) return templateLoadPromise;

  templateLoadPromise = (async () => {
    const [kRows, sRows] = await Promise.all([
      searchRepo.findOfficialKanjiForTemplates(),
      searchRepo.findAllKanjiStrokesOrdered(),
    ]);

    const strokesByKanji = new Map<number, Point2D[][]>();
    for (const s of sRows) {
      const kid = Number(s.kanji_id);
      const pts = parseSvgPathToPoints(String(s.svg_path || ''), 8);
      if (pts.length === 0) continue;
      const arr = strokesByKanji.get(kid) ?? [];
      arr.push(pts);
      strokesByKanji.set(kid, arr);
    }

    const templates: NormalizedKanjiTemplate[] = [];
    for (const k of kRows) {
      const kid = Number(k.id);
      const raw = strokesByKanji.get(kid);
      if (!raw || raw.length === 0) continue;
      const normalized = normalizeStrokeSet(raw, 8);
      if (normalized.length === 0) continue;
      templates.push({
        id: kid,
        characterJa: String(k.character_ja),
        hanViet: String(k.han_viet),
        meaningVi: String(k.meaning_vi),
        strokeCount: normalized.length,
        jlptCode: String(k.jlpt_code),
        strokes: normalized,
      });
    }
    cachedKanjiTemplates = templates;
    return templates;
  })();

  return templateLoadPromise;
}

export async function unifiedSearch(parsed: SearchQueryInput) {
  const q = parsed.q.trim();
  if (!q) {
    return {
      query: '',
      scope: parsed.scope,
      jlpt: parsed.jlpt,
      counts: { vocabulary: 0, kanji: 0, grammar: 0, lessons: 0, radicals: 0, total: 0 },
      vocabulary: [],
      kanji: [],
      grammar: [],
      lessons: [],
      radicals: [],
    };
  }

  const like = `%${q}%`;
  const prefix = `${q}%`;
  const jlptFilter = parsed.jlpt !== 'ALL' ? parsed.jlpt : null;
  const perLimit = parsed.scope === 'all' ? Math.min(parsed.limit, 15) : parsed.limit;

  const shouldFetch = (s: 'vocabulary' | 'kanji' | 'grammar' | 'lessons' | 'radicals') =>
    parsed.scope === 'all' || parsed.scope === s;

  const [vocabRes, kanjiRes, grammarRes, lessonsRes, radicalsRes] = await Promise.all([
    searchRepo.searchVocabularyRows({
      q,
      like,
      prefix,
      jlptFilter,
      fetchItems: shouldFetch('vocabulary'),
      perLimit,
    }),
    searchRepo.searchKanjiRows({
      q,
      like,
      prefix,
      jlptFilter,
      fetchItems: shouldFetch('kanji'),
      perLimit,
    }),
    searchRepo.searchGrammarRows({
      q,
      like,
      prefix,
      jlptFilter,
      fetchItems: shouldFetch('grammar'),
      perLimit,
    }),
    searchRepo.searchLessonRows({
      like,
      jlptFilter,
      fetchItems: shouldFetch('lessons'),
      perLimit,
    }),
    searchRepo.searchRadicalRows({
      q,
      like,
      fetchItems: shouldFetch('radicals'),
      perLimit,
    }),
  ]);

  return {
    query: q,
    scope: parsed.scope,
    jlpt: parsed.jlpt,
    counts: {
      vocabulary: vocabRes.count,
      kanji: kanjiRes.count,
      grammar: grammarRes.count,
      lessons: lessonsRes.count,
      radicals: radicalsRes.count,
      total:
        vocabRes.count + kanjiRes.count + grammarRes.count + lessonsRes.count + radicalsRes.count,
    },
    vocabulary: vocabRes.itemRows.map((r) => ({
      id: Number(r.id),
      kanji: r.kanji ? String(r.kanji) : null,
      hiragana: String(r.hiragana),
      katakana: r.katakana ? String(r.katakana) : null,
      romaji: String(r.romaji),
      hanViet: r.han_viet ? String(r.han_viet) : null,
      meaningVi: String(r.primary_meaning_vi),
      jlptCode: String(r.jlpt_code),
      wordTypeCode: String(r.word_type_code),
      wordTypeNameVi: String(r.word_type_name_vi),
      verbGroupNumber: r.verb_group_number ? Number(r.verb_group_number) : null,
      lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
    })),
    kanji: kanjiRes.itemRows.map((r) => ({
      id: Number(r.id),
      characterJa: String(r.character_ja),
      hanViet: String(r.han_viet),
      meaningVi: String(r.meaning_vi),
      strokeCount: Number(r.stroke_count),
      jlptCode: String(r.jlpt_code),
    })),
    grammar: grammarRes.itemRows.map((r) => ({
      id: Number(r.id),
      slug: String(r.slug),
      titleJa: String(r.title_ja),
      titleRomaji: String(r.title_romaji),
      meaningVi: String(r.meaning_vi),
      summaryVi: String(r.summary_vi),
      jlptCode: String(r.jlpt_code),
      lessonId: r.lesson_id ? Number(r.lesson_id) : null,
      lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
    })),
    lessons: lessonsRes.itemRows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      lessonNumber: Number(r.lesson_number),
      titleVi: String(r.title_vi),
      titleJa: String(r.title_ja),
      summaryVi: r.summary_vi ? String(r.summary_vi) : '',
      jlptCode: String(r.jlpt_code),
      grammarCount: Number(r.grammar_count ?? 0),
      vocabCount: Number(r.vocab_count ?? 0),
    })),
    radicals: radicalsRes.itemRows.map((r) => ({
      id: Number(r.id),
      radicalNumber: Number(r.radical_number),
      characterJa: String(r.character_ja),
      nameVi: String(r.name_vi),
      nameJa: String(r.name_ja),
      meaningVi: String(r.meaning_vi),
      strokeCount: Number(r.stroke_count),
    })),
  };
}

export async function recognizeHandwriting(body: HandwritingQueryInput) {
  const userNorm = normalizeStrokeSet(body.strokes, 8);
  if (userNorm.length === 0) {
    return { strokeCount: 0, candidates: [] };
  }

  const templates = await getKanjiTemplates();
  const m = userNorm.length;

  const scored: Array<{ tmpl: NormalizedKanjiTemplate; dist: number }> = [];
  for (const tmpl of templates) {
    const diff = Math.abs(tmpl.strokeCount - m);
    if (diff > 1) continue;
    const dist = scoreKanjiMatch(userNorm, tmpl.strokes);
    scored.push({ tmpl, dist });
  }

  scored.sort((a, b) => a.dist - b.dist);

  const candidates = scored.slice(0, body.limit).map(({ tmpl, dist }) => ({
    id: tmpl.id,
    characterJa: tmpl.characterJa,
    hanViet: tmpl.hanViet,
    meaningVi: tmpl.meaningVi,
    strokeCount: tmpl.strokeCount,
    jlptCode: tmpl.jlptCode,
    score: Math.max(10, Math.min(99, Math.round(100 - dist * 1.4))),
  }));

  return { strokeCount: m, candidates };
}
