import { parseSvgPathToPoints, resamplePolyline, type Point2D } from '@sakura/shared';
import { Router } from 'express';
import { z } from 'zod';
import { queryRows } from '../../db/pool.js';

export const searchRouter = Router();

interface NormalizedKanjiTemplate {
  id: number;
  characterJa: string;
  hanViet: string;
  meaningVi: string;
  strokeCount: number;
  jlptCode: string;
  strokes: Point2D[][];
}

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
      queryRows(
        `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count, jl.code AS jlpt_code
         FROM kanji k
         JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
         WHERE k.is_official = 1`
      ),
      queryRows(
        `SELECT kanji_id, stroke_number, svg_path
         FROM kanji_strokes
         ORDER BY kanji_id ASC, stroke_number ASC`
      ),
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

const ScopeEnum = z.enum(['all', 'vocabulary', 'kanji', 'grammar', 'lessons', 'radicals']);

/**
 * GET /api/search?q=...&scope=all|vocabulary|kanji|grammar|lessons|radicals&jlpt=ALL|N5..N1&limit=20
 * Unified ranked search across Vocabulary, Kanji, Grammar, Lessons, and Radicals.
 */
searchRouter.get('/', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        q: z.string().trim().max(120).default(''),
        scope: ScopeEnum.default('all'),
        jlpt: z.enum(['ALL', 'N5', 'N4', 'N3', 'N2', 'N1']).default('ALL'),
        limit: z.coerce.number().int().min(1).max(60).default(20),
      })
      .parse(req.query);

    const q = parsed.q.trim();
    if (!q) {
      res.json({
        query: '',
        scope: parsed.scope,
        jlpt: parsed.jlpt,
        counts: { vocabulary: 0, kanji: 0, grammar: 0, lessons: 0, radicals: 0, total: 0 },
        vocabulary: [],
        kanji: [],
        grammar: [],
        lessons: [],
        radicals: [],
      });
      return;
    }

    const like = `%${q}%`;
    const prefix = `${q}%`;
    const jlptFilter = parsed.jlpt !== 'ALL' ? parsed.jlpt : null;
    const perLimit = parsed.scope === 'all' ? Math.min(parsed.limit, 15) : parsed.limit;

    const shouldFetch = (s: 'vocabulary' | 'kanji' | 'grammar' | 'lessons' | 'radicals') =>
      parsed.scope === 'all' || parsed.scope === s;

    // 1. Vocabulary search
    const vocabPromise = (async () => {
      const conds = [
        'v.is_official = 1',
        '(v.kanji LIKE ? OR v.hiragana LIKE ? OR v.katakana LIKE ? OR v.romaji LIKE ? OR v.han_viet LIKE ? OR v.primary_meaning_vi LIKE ? OR v.primary_meaning_en LIKE ?)',
      ];
      const baseParams: unknown[] = [like, like, like, like, like, like, like];
      if (jlptFilter) {
        conds.push('jl.code = ?');
        baseParams.push(jlptFilter);
      }

      const [cntRows, itemRows] = await Promise.all([
        queryRows(
          `SELECT COUNT(*) AS cnt FROM vocabulary v JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id WHERE ${conds.join(' AND ')}`,
          baseParams
        ),
        shouldFetch('vocabulary')
          ? queryRows(
              `SELECT v.id, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet,
                      v.primary_meaning_vi, v.primary_meaning_en,
                      jl.code AS jlpt_code, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi,
                      vg.group_number AS verb_group_number, ls.lesson_number
               FROM vocabulary v
               JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
               JOIN word_types wt ON wt.id = v.word_type_id
               LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
               LEFT JOIN lessons ls ON ls.id = v.lesson_id
               WHERE ${conds.join(' AND ')}
               ORDER BY
                 (v.kanji = ? OR v.hiragana = ? OR v.romaji = ?) DESC,
                 (v.kanji LIKE ? OR v.hiragana LIKE ? OR v.primary_meaning_vi LIKE ?) DESC,
                 jl.sort_order ASC, v.id ASC
               LIMIT ?`,
              [...baseParams, q, q, q, prefix, prefix, prefix, perLimit]
            )
          : Promise.resolve([]),
      ]);

      return {
        count: Number(cntRows[0]?.cnt ?? 0),
        items: itemRows.map((r) => ({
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
      };
    })();

    // 2. Kanji search (character, Hán Việt, meaning, mnemonic, AND On/Kun readings!)
    const kanjiPromise = (async () => {
      const conds = [
        'k.is_official = 1',
        `(k.character_ja LIKE ? OR k.han_viet LIKE ? OR k.meaning_vi LIKE ? OR k.meaning_en LIKE ?
          OR EXISTS (SELECT 1 FROM kanji_readings kr WHERE kr.kanji_id = k.id AND (kr.reading_kana LIKE ? OR kr.reading_romaji LIKE ?)))`,
      ];
      const baseParams: unknown[] = [like, like, like, like, like, like];
      if (jlptFilter) {
        conds.push('jl.code = ?');
        baseParams.push(jlptFilter);
      }

      const [cntRows, itemRows] = await Promise.all([
        queryRows(
          `SELECT COUNT(*) AS cnt FROM kanji k JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id WHERE ${conds.join(' AND ')}`,
          baseParams
        ),
        shouldFetch('kanji')
          ? queryRows(
              `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.meaning_en, k.stroke_count,
                      jl.code AS jlpt_code
               FROM kanji k
               JOIN jlpt_levels jl ON jl.id = k.jlpt_level_id
               WHERE ${conds.join(' AND ')}
               ORDER BY
                 (k.character_ja = ? OR k.han_viet = ?) DESC,
                 (k.han_viet LIKE ? OR k.meaning_vi LIKE ?) DESC,
                 jl.sort_order ASC, k.stroke_count ASC
               LIMIT ?`,
              [...baseParams, q, q.toUpperCase(), prefix, prefix, perLimit]
            )
          : Promise.resolve([]),
      ]);

      return {
        count: Number(cntRows[0]?.cnt ?? 0),
        items: itemRows.map((r) => ({
          id: Number(r.id),
          characterJa: String(r.character_ja),
          hanViet: String(r.han_viet),
          meaningVi: String(r.meaning_vi),
          strokeCount: Number(r.stroke_count),
          jlptCode: String(r.jlpt_code),
        })),
      };
    })();

    // 3. Grammar search (title_ja, romaji, meaning_vi, meaning_en, summary_vi, formula_ja)
    const grammarPromise = (async () => {
      const conds = [
        'g.is_official = 1',
        `(g.title_ja LIKE ? OR g.title_romaji LIKE ? OR g.meaning_vi LIKE ? OR g.meaning_en LIKE ? OR g.summary_vi LIKE ?
          OR EXISTS (SELECT 1 FROM grammar_patterns gp WHERE gp.grammar_id = g.id AND gp.formula_ja LIKE ?))`,
      ];
      const baseParams: unknown[] = [like, like, like, like, like, like];
      if (jlptFilter) {
        conds.push('jl.code = ?');
        baseParams.push(jlptFilter);
      }

      const [cntRows, itemRows] = await Promise.all([
        queryRows(
          `SELECT COUNT(*) AS cnt FROM grammar g JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id WHERE ${conds.join(' AND ')}`,
          baseParams
        ),
        shouldFetch('grammar')
          ? queryRows(
              `SELECT g.id, g.slug, g.title_ja, g.title_romaji, g.meaning_vi, g.summary_vi,
                      jl.code AS jlpt_code, ls.id AS lesson_id, ls.lesson_number
               FROM grammar g
               JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
               LEFT JOIN lessons ls ON ls.id = g.lesson_id
               WHERE ${conds.join(' AND ')}
               ORDER BY
                 (g.title_ja = ? OR g.title_romaji = ?) DESC,
                 (g.title_ja LIKE ? OR g.meaning_vi LIKE ?) DESC,
                 jl.sort_order ASC, g.sort_order ASC
               LIMIT ?`,
              [...baseParams, q, q, prefix, prefix, perLimit]
            )
          : Promise.resolve([]),
      ]);

      return {
        count: Number(cntRows[0]?.cnt ?? 0),
        items: itemRows.map((r) => ({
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
      };
    })();

    // 4. Lessons search
    const lessonsPromise = (async () => {
      const conds = ['(l.code LIKE ? OR l.title_vi LIKE ? OR l.title_ja LIKE ? OR l.summary_vi LIKE ?)'];
      const baseParams: unknown[] = [like, like, like, like];
      if (jlptFilter) {
        conds.push('jl.code = ?');
        baseParams.push(jlptFilter);
      }

      const [cntRows, itemRows] = await Promise.all([
        queryRows(
          `SELECT COUNT(*) AS cnt FROM lessons l JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id WHERE ${conds.join(' AND ')}`,
          baseParams
        ),
        shouldFetch('lessons')
          ? queryRows(
              `SELECT l.id, l.code, l.lesson_number, l.title_vi, l.title_ja, l.summary_vi, jl.code AS jlpt_code,
                      (SELECT COUNT(*) FROM grammar g WHERE g.lesson_id = l.id) AS grammar_count,
                      (SELECT COUNT(*) FROM vocabulary v WHERE v.lesson_id = l.id) AS vocab_count
               FROM lessons l
               JOIN jlpt_levels jl ON jl.id = l.jlpt_level_id
               WHERE ${conds.join(' AND ')}
               ORDER BY jl.sort_order ASC, l.lesson_number ASC
               LIMIT ?`,
              [...baseParams, perLimit]
            )
          : Promise.resolve([]),
      ]);

      return {
        count: Number(cntRows[0]?.cnt ?? 0),
        items: itemRows.map((r) => ({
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
      };
    })();

    // 5. Radicals search
    const radicalsPromise = (async () => {
      const conds = ['(r.character_ja LIKE ? OR r.variant_forms LIKE ? OR r.name_vi LIKE ? OR r.name_ja LIKE ? OR r.meaning_vi LIKE ?)'];
      const baseParams: unknown[] = [like, like, like, like, like];

      const [cntRows, itemRows] = await Promise.all([
        queryRows(`SELECT COUNT(*) AS cnt FROM radicals r WHERE ${conds.join(' AND ')}`, baseParams),
        shouldFetch('radicals')
          ? queryRows(
              `SELECT r.id, r.radical_number, r.character_ja, r.name_vi, r.name_ja, r.meaning_vi, r.stroke_count
               FROM radicals r
               WHERE ${conds.join(' AND ')}
               ORDER BY (r.character_ja = ?) DESC, r.stroke_count ASC, r.radical_number ASC
               LIMIT ?`,
              [...baseParams, q, perLimit]
            )
          : Promise.resolve([]),
      ]);

      return {
        count: Number(cntRows[0]?.cnt ?? 0),
        items: itemRows.map((r) => ({
          id: Number(r.id),
          radicalNumber: Number(r.radical_number),
          characterJa: String(r.character_ja),
          nameVi: String(r.name_vi),
          nameJa: String(r.name_ja),
          meaningVi: String(r.meaning_vi),
          strokeCount: Number(r.stroke_count),
        })),
      };
    })();

    const [vocab, kanji, grammar, lessons, radicals] = await Promise.all([
      vocabPromise,
      kanjiPromise,
      grammarPromise,
      lessonsPromise,
      radicalsPromise,
    ]);

    res.json({
      query: q,
      scope: parsed.scope,
      jlpt: parsed.jlpt,
      counts: {
        vocabulary: vocab.count,
        kanji: kanji.count,
        grammar: grammar.count,
        lessons: lessons.count,
        radicals: radicals.count,
        total: vocab.count + kanji.count + grammar.count + lessons.count + radicals.count,
      },
      vocabulary: vocab.items,
      kanji: kanji.items,
      grammar: grammar.items,
      lessons: lessons.items,
      radicals: radicals.items,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/search/handwriting
 * Recognizes hand-drawn Kanji strokes against all 2,389 authentic KanjiVG templates in MySQL.
 */
searchRouter.post('/handwriting', async (req, res, next) => {
  try {
    const body = z
      .object({
        strokes: z
          .array(
            z
              .array(
                z.object({
                  x: z.number().finite(),
                  y: z.number().finite(),
                })
              )
              .min(1)
          )
          .min(1)
          .max(32),
        limit: z.coerce.number().int().min(1).max(24).default(14),
      })
      .parse(req.body);

    const userNorm = normalizeStrokeSet(body.strokes, 8);
    if (userNorm.length === 0) {
      res.json({ strokeCount: 0, candidates: [] });
      return;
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

    res.json({ strokeCount: m, candidates });
  } catch (err) {
    next(err);
  }
});
