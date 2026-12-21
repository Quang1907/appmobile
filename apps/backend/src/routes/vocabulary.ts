import { Router } from 'express';
import { queryOne, queryRows } from '../db/pool.js';
import { optionalAuth } from '../middleware/auth.js';

export const vocabularyRouter = Router();

/**
 * Multi-condition Vocabulary Browser & Filter API:
 * Supports combining simultaneously:
 * - jlpt (N5..N1)
 * - lessonId or lessonFrom..lessonTo
 * - wordType (noun_common, verb_group1, adj_i, ...)
 * - parentCategory (noun, verb, adjective, other)
 * - verbGroup (group1, group2, group3 or 1, 2, 3)
 * - transitivity (transitive, intransitive, both)
 * - topic (slug)
 * - kanji (character) or radicalId
 * - search (Kanji, Hiragana, Katakana, Romaji, Hán Việt, Vietnamese, English)
 * - studyStatus (new, learning, reviewing, mastered)
 * - sortBy (lesson, jlpt, alpha, verb_group)
 */
vocabularyRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const {
      jlpt,
      lessonId,
      lessonFrom,
      lessonTo,
      wordType,
      parentCategory,
      verbGroup,
      transitivity,
      topic,
      kanji,
      radicalId,
      search,
      studyStatus,
      sortBy = 'default',
      page = '1',
      limit = '50',
    } = req.query;

    const conditions: string[] = ['v.is_official = 1'];
    const params: unknown[] = [];

    if (typeof jlpt === 'string' && jlpt !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(jlpt.toUpperCase())) {
      conditions.push('jl.code = ?');
      params.push(jlpt.toUpperCase());
    }
    if (typeof lessonId === 'string' && /^\d+$/.test(lessonId)) {
      conditions.push('v.lesson_id = ?');
      params.push(Number(lessonId));
    }
    if (typeof lessonFrom === 'string' && /^\d+$/.test(lessonFrom)) {
      conditions.push('ls.lesson_number >= ?');
      params.push(Number(lessonFrom));
    }
    if (typeof lessonTo === 'string' && /^\d+$/.test(lessonTo)) {
      conditions.push('ls.lesson_number <= ?');
      params.push(Number(lessonTo));
    }
    if (typeof wordType === 'string' && wordType !== 'ALL') {
      conditions.push('wt.code = ?');
      params.push(wordType);
    }
    if (typeof parentCategory === 'string' && ['noun', 'verb', 'adjective', 'other'].includes(parentCategory)) {
      conditions.push('wt.parent_category = ?');
      params.push(parentCategory);
    }
    if (typeof verbGroup === 'string' && verbGroup !== 'ALL') {
      if (['1', '2', '3'].includes(verbGroup)) {
        conditions.push('vg.group_number = ?');
        params.push(Number(verbGroup));
      } else {
        conditions.push('vg.code = ?');
        params.push(verbGroup);
      }
    }
    if (typeof transitivity === 'string' && ['transitive', 'intransitive', 'both'].includes(transitivity)) {
      conditions.push('(v.transitivity = ? OR v.transitivity = "both")');
      params.push(transitivity);
    }
    if (typeof topic === 'string' && topic !== 'ALL') {
      conditions.push('tp.slug = ?');
      params.push(topic);
    }
    if (typeof kanji === 'string' && kanji.trim().length > 0) {
      conditions.push('v.kanji LIKE ?');
      params.push(`%${kanji.trim()}%`);
    }
    if (typeof radicalId === 'string' && /^\d+$/.test(radicalId)) {
      conditions.push(
        `EXISTS (
          SELECT 1 FROM kanji_vocabulary kv
          JOIN kanji_radicals kr ON kr.kanji_id = kv.kanji_id
          WHERE kv.vocabulary_id = v.id AND kr.radical_id = ?
        )`
      );
      params.push(Number(radicalId));
    }
    if (typeof search === 'string' && search.trim().length > 0) {
      const like = `%${search.trim()}%`;
      conditions.push(
        '(v.kanji LIKE ? OR v.hiragana LIKE ? OR v.katakana LIKE ? OR v.romaji LIKE ? OR v.han_viet LIKE ? OR v.primary_meaning_vi LIKE ? OR v.primary_meaning_en LIKE ?)'
      );
      params.push(like, like, like, like, like, like, like);
    }

    const userId = req.user?.id ?? 0;
    if (typeof studyStatus === 'string' && ['new', 'learning', 'reviewing', 'mastered'].includes(studyStatus) && userId > 0) {
      if (studyStatus === 'new') {
        conditions.push('(vp.status IS NULL OR vp.status = "new")');
      } else {
        conditions.push('vp.status = ?');
        params.push(studyStatus);
      }
    }

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(String(limit), 10) || 50));
    const offset = (pageNum - 1) * limitNum;

    let orderBy = 'jl.sort_order ASC, ls.lesson_number ASC, v.id ASC';
    if (sortBy === 'alpha') orderBy = 'v.hiragana ASC';
    if (sortBy === 'verb_group') orderBy = 'vg.group_number ASC, v.hiragana ASC';
    if (sortBy === 'jlpt_desc') orderBy = 'jl.sort_order DESC, v.id ASC';

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const userJoin = `LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?`;

    const countRow = await queryOne(
      `SELECT COUNT(*) AS total
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       LEFT JOIN lessons ls ON ls.id = v.lesson_id
       LEFT JOIN topics tp ON tp.id = v.topic_id
       ${userJoin}
       ${whereSql}`,
      [userId, ...params]
    );

    const rows = await queryRows(
      `SELECT v.id, v.canonical_key, v.kanji, v.hiragana, v.katakana, v.romaji, v.han_viet,
              v.primary_meaning_vi, v.primary_meaning_en, v.transitivity, v.verb_ending, v.pitch_accent, v.usage_note_vi,
              jl.code AS jlpt_code,
              ls.id AS lesson_id, ls.lesson_number, ls.code AS lesson_code, ls.title_vi AS lesson_title_vi,
              tp.slug AS topic_slug, tp.name_vi AS topic_name_vi,
              wt.code AS word_type_code, wt.parent_category AS word_parent_category, wt.name_vi AS word_type_name_vi, wt.color_hex AS pos_color,
              vg.code AS verb_group_code, vg.group_number AS verb_group_number, vg.name_vi AS verb_group_name_vi,
              COALESCE(vp.status, 'new') AS study_status,
              COALESCE(vp.correct_count, 0) AS correct_count,
              COALESCE(vp.wrong_count, 0) AS wrong_count
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       LEFT JOIN lessons ls ON ls.id = v.lesson_id
       LEFT JOIN topics tp ON tp.id = v.topic_id
       ${userJoin}
       ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [userId, ...params, limitNum, offset]
    );

    // Fetch tags in batch
    const ids = rows.map((r) => Number(r.id));
    const tagMap = new Map<number, string[]>();
    if (ids.length > 0) {
      const tagRows = await queryRows(
        `SELECT vocabulary_id, tag FROM vocabulary_tags WHERE vocabulary_id IN (${ids.map(() => '?').join(',')})`,
        ids
      );
      for (const tr of tagRows) {
        const vid = Number(tr.vocabulary_id);
        const list = tagMap.get(vid) ?? [];
        list.push(String(tr.tag));
        tagMap.set(vid, list);
      }
    }

    res.json({
      total: Number(countRow?.total ?? 0),
      page: pageNum,
      limit: limitNum,
      items: rows.map((r) => ({
        id: Number(r.id),
        canonicalKey: r.canonical_key,
        kanji: r.kanji,
        hiragana: r.hiragana,
        katakana: r.katakana,
        romaji: r.romaji,
        hanViet: r.han_viet,
        primaryMeaningVi: r.primary_meaning_vi,
        primaryMeaningEn: r.primary_meaning_en,
        wordTypeCode: r.word_type_code,
        wordParentCategory: r.word_parent_category,
        wordTypeNameVi: r.word_type_name_vi,
        posColor: r.pos_color,
        verbGroupCode: r.verb_group_code,
        verbGroupNumber: r.verb_group_number ? Number(r.verb_group_number) : null,
        verbGroupNameVi: r.verb_group_name_vi,
        transitivity: r.transitivity,
        pitchAccent: r.pitch_accent,
        usageNoteVi: r.usage_note_vi,
        jlptCode: r.jlpt_code,
        lessonId: r.lesson_id ? Number(r.lesson_id) : null,
        lessonNumber: r.lesson_number ? Number(r.lesson_number) : null,
        lessonCode: r.lesson_code,
        lessonTitleVi: r.lesson_title_vi,
        topicSlug: r.topic_slug,
        topicNameVi: r.topic_name_vi,
        studyStatus: r.study_status,
        correctCount: Number(r.correct_count),
        wrongCount: Number(r.wrong_count),
        tags: tagMap.get(Number(r.id)) ?? [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Vocabulary Taxonomy Study Hub API:
 * Returns live counts, user mastery progress, rules/descriptions, and sample words
 * grouped by Topics, Word Types (4 parent categories + 17 detailed types),
 * Verb Groups (1/2/3), Transitivity (transitive/intransitive/both), and JLPT (N5-N1).
 */
vocabularyRouter.get('/taxonomy', optionalAuth, async (req, res, next) => {
  try {
    const rawJlpt = typeof req.query.jlpt === 'string' ? req.query.jlpt.toUpperCase() : 'ALL';
    const jlptFilter = ['N5', 'N4', 'N3', 'N2', 'N1'].includes(rawJlpt) ? rawJlpt : null;
    const userId = req.user?.id ?? 0;

    let jlptId: number | null = null;
    if (jlptFilter) {
      const lv = await queryOne('SELECT id FROM jlpt_levels WHERE code = ?', [jlptFilter]);
      jlptId = lv ? Number(lv.id) : null;
    }

    const vFilterSql = jlptId ? 'AND v.jlpt_level_id = ?' : '';
    const vFilterParams = jlptId ? [jlptId] : [];

    const [
      summaryRow,
      topicRows,
      wordTypeRows,
      verbGroupRows,
      transitivityRows,
      jlptRows,
      samplePool,
    ] = await Promise.all([
      queryOne(
        `SELECT COUNT(*) AS total_words,
                SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_words,
                SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_words
         FROM vocabulary v
         LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
         WHERE v.is_official = 1 ${vFilterSql}`,
        [userId, ...vFilterParams]
      ),
      queryRows(
        `SELECT t.id, t.slug, t.name_vi, t.name_ja, t.icon, t.color_hex, t.sort_order,
                COUNT(v.id) AS word_count,
                SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_count,
                SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count
         FROM topics t
         LEFT JOIN vocabulary v ON v.topic_id = t.id AND v.is_official = 1 ${vFilterSql}
         LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
         GROUP BY t.id
         ORDER BY t.sort_order ASC, t.id ASC`,
        [...vFilterParams, userId]
      ),
      queryRows(
        `SELECT wt.id, wt.code, wt.parent_category, wt.name_vi, wt.name_ja, wt.color_hex, wt.description_vi,
                COUNT(v.id) AS word_count,
                SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_count,
                SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count
         FROM word_types wt
         LEFT JOIN vocabulary v ON v.word_type_id = wt.id AND v.is_official = 1 ${vFilterSql}
         LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
         GROUP BY wt.id
         ORDER BY wt.id ASC`,
        [...vFilterParams, userId]
      ),
      queryRows(
        `SELECT vg.id, vg.code, vg.group_number, vg.name_vi, vg.name_ja, vg.description_vi,
                COUNT(v.id) AS word_count,
                SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_count,
                SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count
         FROM verb_groups vg
         LEFT JOIN vocabulary v ON v.verb_group_id = vg.id AND v.is_official = 1 ${vFilterSql}
         LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
         GROUP BY vg.id
         ORDER BY vg.group_number ASC`,
        [...vFilterParams, userId]
      ),
      queryRows(
        `SELECT v.transitivity,
                COUNT(v.id) AS word_count,
                SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_count,
                SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count
         FROM vocabulary v
         LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
         WHERE v.is_official = 1 AND v.transitivity != 'none' ${vFilterSql}
         GROUP BY v.transitivity`,
        [userId, ...vFilterParams]
      ),
      queryRows(
        `SELECT jl.id, jl.code, jl.name_vi, jl.name_ja, jl.sort_order,
                COUNT(v.id) AS word_count,
                SUM(CASE WHEN vp.status IN ('learning', 'reviewing', 'mastered') THEN 1 ELSE 0 END) AS learned_count,
                SUM(CASE WHEN vp.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count
         FROM jlpt_levels jl
         LEFT JOIN vocabulary v ON v.jlpt_level_id = jl.id AND v.is_official = 1
         LEFT JOIN vocabulary_progress vp ON vp.vocabulary_id = v.id AND vp.user_id = ?
         GROUP BY jl.id
         ORDER BY jl.sort_order ASC`,
        [userId]
      ),
      queryRows(
        `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, v.transitivity,
                tp.slug AS topic_slug, wt.code AS word_type_code, vg.code AS verb_group_code
         FROM vocabulary v
         JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
         JOIN word_types wt ON wt.id = v.word_type_id
         LEFT JOIN topics tp ON tp.id = v.topic_id
         LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
         WHERE v.is_official = 1 ${vFilterSql}
         ORDER BY jl.sort_order ASC, v.id ASC
         LIMIT 1200`,
        vFilterParams
      ),
    ]);

    type SampleWord = { id: number; display: string; hiragana: string; meaningVi: string };
    const topicSamples = new Map<string, SampleWord[]>();
    const wtSamples = new Map<string, SampleWord[]>();
    const vgSamples = new Map<string, SampleWord[]>();
    const transSamples = new Map<string, SampleWord[]>();

    const pushSample = (map: Map<string, SampleWord[]>, key: string | null | undefined, item: SampleWord) => {
      if (!key) return;
      const arr = map.get(key) ?? [];
      if (arr.length < 3) {
        arr.push(item);
        map.set(key, arr);
      }
    };

    for (const r of samplePool) {
      const sw: SampleWord = {
        id: Number(r.id),
        display: String(r.kanji || r.hiragana),
        hiragana: String(r.hiragana),
        meaningVi: String(r.primary_meaning_vi),
      };
      pushSample(topicSamples, r.topic_slug ? String(r.topic_slug) : null, sw);
      pushSample(wtSamples, String(r.word_type_code), sw);
      pushSample(vgSamples, r.verb_group_code ? String(r.verb_group_code) : null, sw);
      if (r.transitivity && r.transitivity !== 'none') {
        pushSample(transSamples, String(r.transitivity), sw);
      }
    }

    const parentMeta: Record<string, { nameVi: string; nameJa: string; colorHex: string; descriptionVi: string }> = {
      verb: {
        nameVi: 'Động từ',
        nameJa: '動詞',
        colorHex: '#E11D48',
        descriptionVi: 'Hành động & trạng thái — chia thành 3 nhóm (五段, 一段, 不規則) để chia thể và ghép ngữ pháp.',
      },
      noun: {
        nameVi: 'Danh từ',
        nameJa: '名詞',
        colorHex: '#2563EB',
        descriptionVi: 'Người, vật, địa điểm, thời gian và danh từ kết hợp する (サ変名詞).',
      },
      adjective: {
        nameVi: 'Tính từ',
        nameJa: '形容詞・形容動詞',
        colorHex: '#059669',
        descriptionVi: 'Tính từ đuôi い và tính từ đuôi な — có quy tắc biến đổi riêng khi nối danh từ & mệnh đề.',
      },
      other: {
        nameVi: 'Trạng từ, Trợ từ & Từ loại khác',
        nameJa: '副詞・助詞・その他',
        colorHex: '#D97706',
        descriptionVi: 'Trạng từ, trợ từ, liên từ, đại từ, trợ động từ và từ tượng thanh / tượng hình.',
      },
    };

    const wordTypesMapped = wordTypeRows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      parentCategory: String(r.parent_category),
      nameVi: String(r.name_vi),
      nameJa: String(r.name_ja),
      colorHex: String(r.color_hex),
      descriptionVi: r.description_vi ? String(r.description_vi) : null,
      wordCount: Number(r.word_count ?? 0),
      learnedCount: Number(r.learned_count ?? 0),
      masteredCount: Number(r.mastered_count ?? 0),
      samples: wtSamples.get(String(r.code)) ?? [],
    }));

    const wordTypeGroups = (['verb', 'noun', 'adjective', 'other'] as const).map((cat) => {
      const items = wordTypesMapped.filter((w) => w.parentCategory === cat);
      const meta = parentMeta[cat]!;
      return {
        code: cat,
        nameVi: meta.nameVi,
        nameJa: meta.nameJa,
        colorHex: meta.colorHex,
        descriptionVi: meta.descriptionVi,
        wordCount: items.reduce((s, i) => s + i.wordCount, 0),
        learnedCount: items.reduce((s, i) => s + i.learnedCount, 0),
        masteredCount: items.reduce((s, i) => s + i.masteredCount, 0),
        items,
      };
    });

    const transMap = new Map(transitivityRows.map((r) => [String(r.transitivity), r]));
    const transitivityMeta = [
      {
        code: 'transitive',
        nameVi: 'Tha động từ (他動詞)',
        nameJa: '他動詞（～を）',
        colorHex: '#0EA5E9',
        descriptionVi: 'Hành động có chủ thể tác động trực tiếp lên tân ngữ, thường đi với trợ từ を (vd: ドアを開ける – mở cửa).',
      },
      {
        code: 'intransitive',
        nameVi: 'Tự động từ (自動詞)',
        nameJa: '自動詞（～が）',
        colorHex: '#8B5CF6',
        descriptionVi: 'Trạng thái hoặc biến đổi tự diễn ra, thường đi với trợ từ が (vd: ドアが開く – cửa tự mở).',
      },
      {
        code: 'both',
        nameVi: 'Vừa Tự vừa Tha động từ',
        nameJa: '自他動詞',
        colorHex: '#14B8A6',
        descriptionVi: 'Có thể dùng cả dạng tự động từ và tha động từ tùy ngữ cảnh câu (vd: 始める / 終わる / 増す).',
      },
    ];

    res.json({
      jlpt: jlptFilter ?? 'ALL',
      summary: {
        totalWords: Number(summaryRow?.total_words ?? 0),
        learnedWords: Number(summaryRow?.learned_words ?? 0),
        masteredWords: Number(summaryRow?.mastered_words ?? 0),
      },
      topics: topicRows.map((r) => ({
        id: Number(r.id),
        slug: String(r.slug),
        nameVi: String(r.name_vi),
        nameJa: String(r.name_ja),
        icon: String(r.icon),
        colorHex: String(r.color_hex),
        wordCount: Number(r.word_count ?? 0),
        learnedCount: Number(r.learned_count ?? 0),
        masteredCount: Number(r.mastered_count ?? 0),
        samples: topicSamples.get(String(r.slug)) ?? [],
      })),
      wordTypeGroups,
      wordTypes: wordTypesMapped,
      verbGroups: verbGroupRows.map((r) => ({
        id: Number(r.id),
        code: String(r.code),
        groupNumber: Number(r.group_number),
        nameVi: String(r.name_vi),
        nameJa: String(r.name_ja),
        descriptionVi: String(r.description_vi),
        wordCount: Number(r.word_count ?? 0),
        learnedCount: Number(r.learned_count ?? 0),
        masteredCount: Number(r.mastered_count ?? 0),
        samples: vgSamples.get(String(r.code)) ?? [],
      })),
      transitivityGroups: transitivityMeta.map((tm) => {
        const hit = transMap.get(tm.code);
        return {
          ...tm,
          wordCount: Number(hit?.word_count ?? 0),
          learnedCount: Number(hit?.learned_count ?? 0),
          masteredCount: Number(hit?.mastered_count ?? 0),
          samples: transSamples.get(tm.code) ?? [],
        };
      }),
      jlptLevels: jlptRows.map((r) => ({
        id: Number(r.id),
        code: String(r.code),
        nameVi: String(r.name_vi),
        nameJa: String(r.name_ja),
        wordCount: Number(r.word_count ?? 0),
        learnedCount: Number(r.learned_count ?? 0),
        masteredCount: Number(r.mastered_count ?? 0),
      })),
    });
  } catch (err) {
    next(err);
  }
});

vocabularyRouter.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'INVALID_ID', message: 'ID từ vựng không hợp lệ.' });
      return;
    }

    const row = await queryOne(
      `SELECT v.*, jl.code AS jlpt_code,
              ls.lesson_number, ls.code AS lesson_code, ls.title_vi AS lesson_title_vi,
              tp.slug AS topic_slug, tp.name_vi AS topic_name_vi,
              wt.code AS word_type_code, wt.parent_category AS word_parent_category, wt.name_vi AS word_type_name_vi, wt.color_hex AS pos_color,
              vg.code AS verb_group_code, vg.group_number AS verb_group_number, vg.name_vi AS verb_group_name_vi, vg.description_vi AS verb_group_desc_vi
       FROM vocabulary v
       JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
       JOIN word_types wt ON wt.id = v.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = v.verb_group_id
       LEFT JOIN lessons ls ON ls.id = v.lesson_id
       LEFT JOIN topics tp ON tp.id = v.topic_id
       WHERE v.id = ?`,
      [id]
    );
    if (!row) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy từ vựng.' });
      return;
    }

    const [senses, tags, conjugations, linkedKanji, examples, provenance, progress] = await Promise.all([
      queryRows('SELECT * FROM vocabulary_senses WHERE vocabulary_id = ? ORDER BY sense_order ASC', [id]),
      queryRows('SELECT tag FROM vocabulary_tags WHERE vocabulary_id = ?', [id]),
      queryRows('SELECT * FROM verb_conjugations WHERE vocabulary_id = ? ORDER BY id ASC', [id]),
      queryRows(
        `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, k.stroke_count
         FROM kanji_vocabulary kv JOIN kanji k ON k.id = kv.kanji_id WHERE kv.vocabulary_id = ?`,
        [id]
      ),
      queryRows(
        `SELECT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi, s.meaning_en, g.title_ja AS grammar_title_ja
         FROM grammar_examples ge
         JOIN sentences s ON s.id = ge.sentence_id
         JOIN grammar g ON g.id = ge.grammar_id
         WHERE ge.target_vocabulary_id = ?`,
        [id]
      ),
      queryRows(
        `SELECT ds.code, ds.name, ds.license_name, dp.external_id
         FROM data_provenance dp JOIN data_sources ds ON ds.id = dp.source_id
         WHERE dp.entity_type = 'vocabulary' AND dp.entity_id = ?`,
        [id]
      ),
      req.user
        ? queryOne('SELECT * FROM vocabulary_progress WHERE user_id = ? AND vocabulary_id = ?', [req.user.id, id])
        : Promise.resolve(null),
    ]);

    // Find top 24 most relevant compatible grammar patterns (prioritizing same lesson & JLPT level)
    const compatibleGrammars = await queryRows(
      `SELECT DISTINCT g.id, g.slug, g.title_ja, g.meaning_vi, jl.code AS jlpt_code, jl.sort_order,
              gc.required_conjugation, gc.prefix_ja, gc.suffix_ja,
              CASE WHEN g.lesson_id = ? THEN 0 ELSE 1 END AS same_lesson_rank,
              CASE WHEN g.jlpt_level_id = ? THEN 0 ELSE 1 END AS same_jlpt_rank
       FROM grammar_compatibility gc
       JOIN grammar g ON g.id = gc.grammar_id
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       WHERE gc.word_type_id = ?
         AND (gc.verb_group_id IS NULL OR gc.verb_group_id = ?)
         AND (gc.required_tag IS NULL OR EXISTS (SELECT 1 FROM vocabulary_tags vt WHERE vt.vocabulary_id = ? AND vt.tag = gc.required_tag))
         AND (gc.excluded_tag IS NULL OR NOT EXISTS (SELECT 1 FROM vocabulary_tags vt WHERE vt.vocabulary_id = ? AND vt.tag = gc.excluded_tag))
       ORDER BY same_lesson_rank ASC, same_jlpt_rank ASC, jl.sort_order ASC, g.id ASC
       LIMIT 24`,
      [row.lesson_id ?? -1, row.jlpt_level_id ?? -1, row.word_type_id, row.verb_group_id ?? 0, id, id]
    );

    res.json({
      vocabulary: {
        id: Number(row.id),
        canonicalKey: row.canonical_key,
        kanji: row.kanji,
        hiragana: row.hiragana,
        katakana: row.katakana,
        romaji: row.romaji,
        hanViet: row.han_viet,
        primaryMeaningVi: row.primary_meaning_vi,
        primaryMeaningEn: row.primary_meaning_en,
        wordTypeCode: row.word_type_code,
        wordParentCategory: row.word_parent_category,
        wordTypeNameVi: row.word_type_name_vi,
        posColor: row.pos_color,
        verbGroupCode: row.verb_group_code,
        verbGroupNumber: row.verb_group_number ? Number(row.verb_group_number) : null,
        verbGroupNameVi: row.verb_group_name_vi,
        verbGroupDescVi: row.verb_group_desc_vi,
        transitivity: row.transitivity,
        pitchAccent: row.pitch_accent,
        usageNoteVi: row.usage_note_vi,
        jlptCode: row.jlpt_code,
        lessonId: row.lesson_id ? Number(row.lesson_id) : null,
        lessonNumber: row.lesson_number ? Number(row.lesson_number) : null,
        lessonCode: row.lesson_code,
        lessonTitleVi: row.lesson_title_vi,
        topicSlug: row.topic_slug,
        topicNameVi: row.topic_name_vi,
        tags: tags.map((t) => String(t.tag)),
        senses: senses.map((s) => ({
          id: Number(s.id),
          senseOrder: Number(s.sense_order),
          meaningVi: s.meaning_vi,
          meaningEn: s.meaning_en,
          nuanceVi: s.nuance_vi,
          exampleJa: s.example_ja,
          exampleVi: s.example_vi,
        })),
        conjugations: conjugations.map((c) => ({
          formCode: c.form_code,
          formNameVi: c.form_name_vi,
          formNameJa: c.form_name_ja,
          conjugatedKanji: c.conjugated_kanji,
          conjugatedKana: c.conjugated_kana,
          conjugatedRomaji: c.conjugated_romaji,
          ruleExplanationVi: c.rule_explanation_vi,
          isIrregular: Boolean(c.is_irregular),
        })),
        linkedKanji,
        examples,
        compatibleGrammars,
        provenance,
        progress: progress
          ? {
              status: progress.status,
              correctCount: Number(progress.correct_count),
              wrongCount: Number(progress.wrong_count),
              conjugationCorrect: Number(progress.conjugation_correct),
              conjugationWrong: Number(progress.conjugation_wrong),
              streak: Number(progress.streak),
              nextReviewAt: progress.next_review_at,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
});
