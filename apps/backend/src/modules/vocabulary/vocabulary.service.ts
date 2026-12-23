import { AppError } from '../../shared/errors/AppError.js';
import { vocabularyRepository } from './vocabulary.repository.js';
import type { VocabularyExampleDto, VocabularyListQuery, VocabularySampleWordDto } from './vocabulary.types.js';

const PARENT_CATEGORY_META: Record<
  string,
  { nameVi: string; nameJa: string; colorHex: string; descriptionVi: string }
> = {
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

const TRANSITIVITY_META = [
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

export const vocabularyService = {
  async listVocabulary(query: VocabularyListQuery, userId: number) {
    const conditions: string[] = ['v.is_official = 1'];
    const params: unknown[] = [];

    if (query.jlpt && query.jlpt !== 'ALL' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(query.jlpt.toUpperCase())) {
      conditions.push('jl.code = ?');
      params.push(query.jlpt.toUpperCase());
    }
    if (query.lessonId && /^\d+$/.test(query.lessonId)) {
      conditions.push('v.lesson_id = ?');
      params.push(Number(query.lessonId));
    }
    if (query.lessonFrom && /^\d+$/.test(query.lessonFrom)) {
      conditions.push('ls.lesson_number >= ?');
      params.push(Number(query.lessonFrom));
    }
    if (query.lessonTo && /^\d+$/.test(query.lessonTo)) {
      conditions.push('ls.lesson_number <= ?');
      params.push(Number(query.lessonTo));
    }
    if (query.wordType && query.wordType !== 'ALL') {
      conditions.push('wt.code = ?');
      params.push(query.wordType);
    }
    if (query.parentCategory && ['noun', 'verb', 'adjective', 'other'].includes(query.parentCategory)) {
      conditions.push('wt.parent_category = ?');
      params.push(query.parentCategory);
    }
    if (query.verbGroup && query.verbGroup !== 'ALL') {
      if (['1', '2', '3'].includes(query.verbGroup)) {
        conditions.push('vg.group_number = ?');
        params.push(Number(query.verbGroup));
      } else {
        conditions.push('vg.code = ?');
        params.push(query.verbGroup);
      }
    }
    if (query.transitivity && ['transitive', 'intransitive', 'both'].includes(query.transitivity)) {
      conditions.push('(v.transitivity = ? OR v.transitivity = "both")');
      params.push(query.transitivity);
    }
    if (query.topic && query.topic !== 'ALL') {
      conditions.push('tp.slug = ?');
      params.push(query.topic);
    }
    if (query.kanji && query.kanji.trim().length > 0) {
      conditions.push('v.kanji LIKE ?');
      params.push(`%${query.kanji.trim()}%`);
    }
    if (query.radicalId && /^\d+$/.test(query.radicalId)) {
      conditions.push(
        `EXISTS (
          SELECT 1 FROM kanji_vocabulary kv
          JOIN kanji_radicals kr ON kr.kanji_id = kv.kanji_id
          WHERE kv.vocabulary_id = v.id AND kr.radical_id = ?
        )`
      );
      params.push(Number(query.radicalId));
    }
    if (query.search && query.search.trim().length > 0) {
      const like = `%${query.search.trim()}%`;
      conditions.push(
        '(v.kanji LIKE ? OR v.hiragana LIKE ? OR v.katakana LIKE ? OR v.romaji LIKE ? OR v.han_viet LIKE ? OR v.primary_meaning_vi LIKE ? OR v.primary_meaning_en LIKE ?)'
      );
      params.push(like, like, like, like, like, like, like);
    }
    if (query.studyStatus && ['new', 'learning', 'reviewing', 'mastered'].includes(query.studyStatus) && userId > 0) {
      if (query.studyStatus === 'new') {
        conditions.push('(vp.status IS NULL OR vp.status = "new")');
      } else {
        conditions.push('vp.status = ?');
        params.push(query.studyStatus);
      }
    }

    const pageNum = Math.max(1, parseInt(String(query.page ?? '1'), 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(String(query.limit ?? '50'), 10) || 50));
    const offset = (pageNum - 1) * limitNum;

    let orderBy = 'jl.sort_order ASC, ls.lesson_number ASC, v.id ASC';
    if (query.sortBy === 'alpha') orderBy = 'v.hiragana ASC';
    if (query.sortBy === 'verb_group') orderBy = 'vg.group_number ASC, v.hiragana ASC';
    if (query.sortBy === 'jlpt_desc') orderBy = 'jl.sort_order DESC, v.id ASC';

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [countRow, rows] = await Promise.all([
      vocabularyRepository.countFiltered(whereSql, userId, params),
      vocabularyRepository.findFiltered(whereSql, orderBy, userId, params, limitNum, offset),
    ]);

    const ids = rows.map((r) => Number(r.id));
    const tagRows = await vocabularyRepository.findTagsByVocabularyIds(ids);
    const tagMap = new Map<number, string[]>();
    for (const tr of tagRows) {
      const vid = Number(tr.vocabulary_id);
      const list = tagMap.get(vid);
      if (list) list.push(String(tr.tag));
      else tagMap.set(vid, [String(tr.tag)]);
    }

    return {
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
    };
  },

  async getTaxonomy(rawJlpt: string, userId: number) {
    const upper = rawJlpt.toUpperCase();
    const jlptFilter = ['N5', 'N4', 'N3', 'N2', 'N1'].includes(upper) ? upper : null;
    let jlptId: number | null = null;
    if (jlptFilter) {
      const lv = await vocabularyRepository.findJlptLevelIdByCode(jlptFilter);
      jlptId = lv ? Number(lv.id) : null;
    }

    const { summaryRow, topicRows, wordTypeRows, verbGroupRows, transitivityRows, jlptRows, samplePool } =
      await vocabularyRepository.findTaxonomyAggregates(userId, jlptId);

    const topicSamples = new Map<string, VocabularySampleWordDto[]>();
    const wtSamples = new Map<string, VocabularySampleWordDto[]>();
    const vgSamples = new Map<string, VocabularySampleWordDto[]>();
    const transSamples = new Map<string, VocabularySampleWordDto[]>();

    const pushSample = (map: Map<string, VocabularySampleWordDto[]>, key: string | null | undefined, item: VocabularySampleWordDto) => {
      if (!key) return;
      const arr = map.get(key) ?? [];
      if (arr.length < 3) {
        arr.push(item);
        map.set(key, arr);
      }
    };

    for (const r of samplePool) {
      const sw: VocabularySampleWordDto = {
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
      const meta = PARENT_CATEGORY_META[cat]!;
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

    return {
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
      transitivityGroups: TRANSITIVITY_META.map((tm) => {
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
    };
  },

  async getVocabularyDetail(id: number, userId: number | null) {
    if (!Number.isInteger(id) || id <= 0) {
      throw AppError.badRequest('INVALID_ID', 'ID từ vựng không hợp lệ.');
    }

    const row = await vocabularyRepository.findById(id);
    if (!row) {
      throw AppError.notFound('Không tìm thấy từ vựng.');
    }

    const [relations, compatibleGrammars] = await Promise.all([
      vocabularyRepository.findDetailRelations(id, userId),
      vocabularyRepository.findCompatibleGrammars(row, id),
    ]);

    const seenExampleJa = new Set<string>();
    const examples: VocabularyExampleDto[] = [];
    const pushExample = (ex: VocabularyExampleDto) => {
      const key = String(ex.text_ja || '').trim();
      if (!key || seenExampleJa.has(key) || examples.length >= 10) return;
      seenExampleJa.add(key);
      examples.push(ex);
    };

    for (const r of relations.geExamples) {
      pushExample({
        id: Number(r.id),
        text_ja: String(r.text_ja),
        reading_kana: String(r.reading_kana ?? ''),
        romaji: r.romaji ? String(r.romaji) : null,
        meaning_vi: String(r.meaning_vi ?? ''),
        meaning_en: r.meaning_en ? String(r.meaning_en) : null,
        grammar_title_ja: r.grammar_title_ja ? String(r.grammar_title_ja) : null,
      });
    }
    for (const r of relations.swExamples) {
      pushExample({
        id: Number(r.id),
        text_ja: String(r.text_ja),
        reading_kana: String(r.reading_kana ?? ''),
        romaji: r.romaji ? String(r.romaji) : null,
        meaning_vi: String(r.meaning_vi ?? ''),
        meaning_en: r.meaning_en ? String(r.meaning_en) : null,
        grammar_title_ja: r.grammar_title_ja ? String(r.grammar_title_ja) : null,
      });
    }
    for (const r of relations.comboExamples) {
      pushExample({
        id: `combo-${Number(r.id)}`,
        text_ja: String(r.text_ja),
        reading_kana: String(r.reading_kana ?? ''),
        meaning_vi: String(r.meaning_vi ?? ''),
        grammar_title_ja: r.grammar_title_ja ? String(r.grammar_title_ja) : null,
        usage_context: r.usage_context ? String(r.usage_context) : null,
        explanation_vi: r.grammar_explanation ? String(r.grammar_explanation) : null,
      });
    }

    const progress = relations.progress;
    return {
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
        tags: relations.tags.map((t) => String(t.tag)),
        senses: relations.senses.map((s) => ({
          id: Number(s.id),
          senseOrder: Number(s.sense_order),
          meaningVi: s.meaning_vi,
          meaningEn: s.meaning_en,
          nuanceVi: s.nuance_vi,
          exampleJa: s.example_ja,
          exampleVi: s.example_vi,
        })),
        conjugations: relations.conjugations.map((c) => ({
          formCode: c.form_code,
          formNameVi: c.form_name_vi,
          formNameJa: c.form_name_ja,
          conjugatedKanji: c.conjugated_kanji,
          conjugatedKana: c.conjugated_kana,
          conjugatedRomaji: c.conjugated_romaji,
          ruleExplanationVi: c.rule_explanation_vi,
          isIrregular: Boolean(c.is_irregular),
        })),
        linkedKanji: relations.linkedKanji,
        examples,
        compatibleGrammars,
        provenance: relations.provenance,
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
    };
  },
};
