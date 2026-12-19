import type { ConjugationFormCode, JlptCode, VerbGroupCode, WordTypeCode } from '@sakura/shared';
import { EXTRA_GRAMMAR_DATASET } from './grammarExtra.js';

export interface GrammarCompatibilitySeed {
  wordTypeCode: WordTypeCode;
  verbGroupCode?: VerbGroupCode | null;
  requiredConjugation: ConjugationFormCode;
  prefixJa?: string;
  suffixJa: string;
  suffixKana: string;
  requiredTag?: string | null;
  excludedTag?: string | null;
  transitivityFilter?: 'any' | 'transitive' | 'intransitive';
  followingClauseType: string;
  followingClauseHintVi: string;
  transformationRuleVi: string;
  exceptionNotesVi?: string;
  exampleBaseJa?: string;
  exampleTransformedJa?: string;
}

export interface GrammarExampleSeed {
  textJa: string;
  readingKana: string;
  meaningVi: string;
  meaningEn: string;
  targetVocabKanjiOrKana: string;
  conjugatedSegmentJa: string;
  explanationVi: string;
  tokens: Array<{
    surfaceJa: string;
    readingKana: string;
    wordTypeCode: WordTypeCode;
    grammaticalRoleVi: string;
    isGrammarTarget?: boolean;
  }>;
}

export interface GrammarSeed {
  slug: string;
  titleJa: string;
  titleRomaji: string;
  meaningVi: string;
  meaningEn: string;
  jlptCode: JlptCode;
  lessonCode: string;
  summaryVi: string;
  detailedExplanationVi: string;
  nuanceVi?: string;
  followingClauseRuleVi: string;
  exceptionsVi?: string;
  patterns: Array<{
    formulaJa: string;
    formulaVi: string;
    connectorJa: string;
    connectorKana: string;
    notesVi?: string;
  }>;
  compatibilityRules: GrammarCompatibilitySeed[];
  examples: GrammarExampleSeed[];
}

function allVerbRules(opts: {
  requiredConjugation: ConjugationFormCode;
  suffixJa: string;
  suffixKana: string;
  followingClauseType: string;
  followingClauseHintVi: string;
  transformationRuleVi: string;
  requiredTag?: string | null;
  excludedTag?: string | null;
  exceptionNotesVi?: string;
  exampleBaseJa?: string;
  exampleTransformedJa?: string;
}): GrammarCompatibilitySeed[] {
  return (['verb_group1', 'verb_group2', 'verb_group3'] as const).map((wt, idx) => ({
    wordTypeCode: wt,
    verbGroupCode: (`group${idx + 1}` as VerbGroupCode),
    requiredConjugation: opts.requiredConjugation,
    suffixJa: opts.suffixJa,
    suffixKana: opts.suffixKana,
    requiredTag: opts.requiredTag ?? null,
    excludedTag: opts.excludedTag ?? null,
    followingClauseType: opts.followingClauseType,
    followingClauseHintVi: opts.followingClauseHintVi,
    transformationRuleVi: opts.transformationRuleVi,
    exceptionNotesVi: opts.exceptionNotesVi,
    exampleBaseJa: opts.exampleBaseJa,
    exampleTransformedJa: opts.exampleTransformedJa,
  }));
}

export const GRAMMAR_DATASET: GrammarSeed[] = [
  // 1. ～たあとで / Nのあとで (Flagship Master Prompt example!)
  {
    slug: 'ta-ato-de',
    titleJa: '～たあとで / Nのあとで',
    titleRomaji: '~ta ato de / N no ato de',
    meaningVi: 'Sau khi làm gì / Sau sự kiện gì',
    meaningEn: 'After doing / After N',
    jlptCode: 'N4',
    lessonCode: 'N4-L01',
    summaryVi: 'Diễn tả một hành động xảy ra sau khi một hành động hoặc sự kiện khác đã hoàn tất.',
    detailedExplanationVi:
      'Với Động từ: chia động từ sang thể た (quá khứ ngắn) rồi ghép với あとで (Vた + あとで). Với Danh từ: chỉ dùng danh từ chỉ sự kiện/hành động (như 仕事, 授業, 食事, 会議) + の + あとで (Nのあとで). Không bao giờ chia danh từ sang thể た.',
    nuanceVi: 'Khác với ～てから (nhấn mạnh trình tự chặt chẽ liên tiếp), ～たあとで nhấn mạnh mốc thời gian sau khi việc 1 hoàn tất.',
    followingClauseRuleVi: 'Vế sau là hành động xảy ra tiếp theo (có thể ở hiện tại, tương lai, quá khứ hoặc rủ rê).',
    exceptionsVi: 'Chú ý động từ ngoại lệ khi chia thể た: 行く → 行った, 来る → 来た (きた), 勉強する → 勉強した. Không dùng danh từ chỉ đồ vật tĩnh như 机 với Nのあとで.',
    patterns: [
      { formulaJa: 'Vた ＋ あとで、～', formulaVi: 'Động từ thể た + あとで + Vế sau', connectorJa: 'あとで', connectorKana: 'あとで', notesVi: 'Áp dụng cho Động từ nhóm 1, 2, 3.' },
      { formulaJa: 'N（sự kiện）＋ の ＋ あとで、～', formulaVi: 'Danh từ sự kiện + のあとで + Vế sau', connectorJa: 'のあとで', connectorKana: 'のあとで', notesVi: 'Chỉ dùng danh từ mang tính sự kiện/hoạt động (仕事, 授業, 食事, 会議...).' },
    ],
    compatibilityRules: [
      ...allVerbRules({
        requiredConjugation: 'ta',
        suffixJa: 'あとで',
        suffixKana: 'あとで',
        excludedTag: 'state_verb',
        followingClauseType: 'after_action',
        followingClauseHintVi: 'Hành động xảy ra sau đó (vd: 勉強します, 出かけます)',
        transformationRuleVi: 'Chia động từ sang thể た rồi ghép あとで.',
        exceptionNotesVi: '行く → 行った, 飲む → 飲んだ, 食べる → 食べた, 来る → 来た.',
        exampleBaseJa: '食べる',
        exampleTransformedJa: '食べたあとで',
      }),
      {
        wordTypeCode: 'noun_common',
        requiredConjugation: 'noun_no',
        suffixJa: 'あとで',
        suffixKana: 'あとで',
        requiredTag: 'event_action',
        followingClauseType: 'after_action',
        followingClauseHintVi: 'Hành động sau sự kiện (vd: 映画を見ます)',
        transformationRuleVi: 'Danh từ sự kiện + の + あとで (tuyệt đối không chia thể た).',
        exampleBaseJa: '仕事',
        exampleTransformedJa: '仕事のあとで',
      },
      {
        wordTypeCode: 'noun_suru',
        requiredConjugation: 'noun_no',
        suffixJa: 'あとで',
        suffixKana: 'あとで',
        requiredTag: 'event_action',
        followingClauseType: 'after_action',
        followingClauseHintVi: 'Hành động diễn ra sau hoạt động (vd: コーヒーを飲みます)',
        transformationRuleVi: 'Danh từ hoạt động (する) + の + あとで.',
        exampleBaseJa: '食事',
        exampleTransformedJa: '食事のあとで',
      },
    ],
    examples: [
      {
        textJa: 'ご飯を食べたあとで、勉強します。',
        readingKana: 'ごはんをたべたあとで、べんきょうします。',
        meaningVi: 'Sau khi ăn cơm, tôi sẽ học bài.',
        meaningEn: 'After eating a meal, I will study.',
        targetVocabKanjiOrKana: '食べる',
        conjugatedSegmentJa: '食べたあとで',
        explanationVi: '食べる là động từ nhóm 2 → bỏ る thêm た thành 食べた, nối với あとで để chỉ hành động sau đó (勉強します).',
        tokens: [
          { surfaceJa: 'ご飯を', readingKana: 'ごはんを', wordTypeCode: 'noun_thing', grammaticalRoleVi: 'Tân ngữ trực tiếp (cơm)' },
          { surfaceJa: '食べた', readingKana: 'たべた', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Động từ nhóm 2 chia thể た', isGrammarTarget: true },
          { surfaceJa: 'あとで、', readingKana: 'あとで、', wordTypeCode: 'particle', grammaticalRoleVi: 'Cụm ngữ pháp "sau khi"', isGrammarTarget: true },
          { surfaceJa: '勉強します。', readingKana: 'べんきょうします。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Hành động xảy ra sau đó' },
        ],
      },
      {
        textJa: '仕事のあとで、友達と映画を見ます。',
        readingKana: 'しごとのあとで、ともだちとえいがをみます。',
        meaningVi: 'Sau giờ làm việc, tôi đi xem phim với bạn.',
        meaningEn: 'After work, I will watch a movie with a friend.',
        targetVocabKanjiOrKana: '仕事',
        conjugatedSegmentJa: '仕事のあとで',
        explanationVi: '仕事 là danh từ sự kiện nên nối bằng の + あとで (仕事のあとで).',
        tokens: [
          { surfaceJa: '仕事の', readingKana: 'しごとの', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Danh từ sự kiện + の', isGrammarTarget: true },
          { surfaceJa: 'あとで、', readingKana: 'あとで、', wordTypeCode: 'particle', grammaticalRoleVi: 'Cụm ngữ pháp "sau khi"', isGrammarTarget: true },
          { surfaceJa: '友達と', readingKana: 'ともだちと', wordTypeCode: 'noun_person', grammaticalRoleVi: 'Cùng với bạn' },
          { surfaceJa: '映画を見ます。', readingKana: 'えいがをみます。', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Hành động sau đó (xem phim)' },
        ],
      },
    ],
  },

  // 2. ～たい
  {
    slug: 'tai',
    titleJa: '～たいです',
    titleRomaji: '~tai desu',
    meaningVi: 'Muốn làm gì',
    meaningEn: 'Want to do',
    jlptCode: 'N5',
    lessonCode: 'N5-L03',
    summaryVi: 'Diễn tả mong muốn của bản thân (ngôi thứ nhất) hoặc hỏi mong muốn của người nghe.',
    detailedExplanationVi: 'Động từ bỏ ます (gốc ます / 連用形) + たいです. Sau khi ghép たい, cả cụm chia như một Tính từ đuôi い (たくない, たかった).',
    followingClauseRuleVi: 'Kết thúc câu bằng です (lịch sự) hoặc giữ nguyên たい (thông thường).',
    patterns: [
      { formulaJa: 'Vます(bỏ ます) ＋ たいです', formulaVi: 'Gốc động từ ます + たいです', connectorJa: 'たいです', connectorKana: 'たいです' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'masu_stem',
      suffixJa: 'たいです',
      suffixKana: 'たいです',
      requiredTag: 'volitional_action',
      followingClauseType: 'sentence_end',
      followingClauseHintVi: 'Kết thúc câu trực tiếp bằng たいです',
      transformationRuleVi: 'Lấy gốc thể ます (bỏ ます) rồi ghép たいです.',
      exampleBaseJa: '行く',
      exampleTransformedJa: '行きたいです',
    }),
    examples: [
      {
        textJa: '日本へ行きたいです。',
        readingKana: 'にほんへいきたいです。',
        meaningVi: 'Tôi muốn đi Nhật Bản.',
        meaningEn: 'I want to go to Japan.',
        targetVocabKanjiOrKana: '行く',
        conjugatedSegmentJa: '行きたいです',
        explanationVi: '行く (Nhóm 1) đổi く → き (gốc ます: 行き) rồi thêm たいです.',
        tokens: [
          { surfaceJa: '日本へ', readingKana: 'にほんへ', wordTypeCode: 'noun_place', grammaticalRoleVi: 'Địa điểm đích (đến Nhật Bản)' },
          { surfaceJa: '行きたいです。', readingKana: 'いきたいです。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Gốc ます + たいです (muốn đi)', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 3. ～ながら
  {
    slug: 'nagara',
    titleJa: '～ながら、～',
    titleRomaji: '~nagara, ~',
    meaningVi: 'Vừa làm A vừa làm B (hành động song song)',
    meaningEn: 'While doing A, do B',
    jlptCode: 'N4',
    lessonCode: 'N4-L02',
    summaryVi: 'Một chủ thể thực hiện đồng thời hai hành động; hành động chính nằm ở vế sau.',
    detailedExplanationVi: 'Động từ gốc ます (連用形) + ながら + Hành động chính (vế sau). Hai vế phải cùng chủ ngữ và hành động 1 mang tính kéo dài được.',
    followingClauseRuleVi: 'Vế sau là hành động chính diễn ra đồng thời cùng một chủ ngữ.',
    patterns: [
      { formulaJa: 'Vます(bỏ ます) ＋ ながら、V2', formulaVi: 'Gốc động từ ます + ながら + Hành động chính', connectorJa: 'ながら', connectorKana: 'ながら' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'masu_stem',
      suffixJa: 'ながら',
      suffixKana: 'ながら',
      requiredTag: 'volitional_action',
      followingClauseType: 'simultaneous_action',
      followingClauseHintVi: 'Hành động chính xảy ra đồng thời (vd: 勉強します, 歩きます)',
      transformationRuleVi: 'Lấy gốc thể ます của động từ phụ rồi ghép ながら.',
      exampleBaseJa: '聞く',
      exampleTransformedJa: '聞きながら',
    }),
    examples: [
      {
        textJa: '音楽を聞きながら、勉強します。',
        readingKana: 'おんがくをききながら、べんきょうします。',
        meaningVi: 'Tôi vừa nghe nhạc vừa học bài.',
        meaningEn: 'I study while listening to music.',
        targetVocabKanjiOrKana: '聞く',
        conjugatedSegmentJa: '聞きながら',
        explanationVi: '聞く (Nhóm 1) → gốc ます là 聞き + ながら; hành động chính ở vế sau là 勉強します.',
        tokens: [
          { surfaceJa: '音楽を', readingKana: 'おんがくを', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Tân ngữ (âm nhạc)' },
          { surfaceJa: '聞きながら、', readingKana: 'ききながら、', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Gốc ます + ながら (vừa nghe)', isGrammarTarget: true },
          { surfaceJa: '勉強します。', readingKana: 'べんきょうします。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Hành động chính (học bài)' },
        ],
      },
    ],
  },

  // 4. ～てから
  {
    slug: 'te-kara',
    titleJa: '～てから、～',
    titleRomaji: '~te kara, ~',
    meaningVi: 'Sau khi làm A rồi mới làm B',
    meaningEn: 'After doing A (and then B)',
    jlptCode: 'N5',
    lessonCode: 'N5-L03',
    summaryVi: 'Nhấn mạnh thứ tự thực hiện chặt chẽ: làm xong việc A rồi mới tiến hành việc B.',
    detailedExplanationVi: 'Động từ chia thể て + から. Khác với ～たあとで, mẫu này chỉ dùng cho Động từ (không dùng với Danh từ).',
    followingClauseRuleVi: 'Vế sau là hành động kế tiếp ngay sau hành động 1.',
    patterns: [
      { formulaJa: 'Vて ＋ から、V2', formulaVi: 'Động từ thể て + から + Vế sau', connectorJa: 'から', connectorKana: 'から' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'te',
      suffixJa: 'から',
      suffixKana: 'から',
      requiredTag: 'volitional_action',
      followingClauseType: 'sequential_action',
      followingClauseHintVi: 'Hành động kế tiếp ngay sau đó (vd: 出かけます)',
      transformationRuleVi: 'Chia động từ sang thể て rồi ghép から.',
      exampleBaseJa: '食べる',
      exampleTransformedJa: '食べてから',
    }),
    examples: [
      {
        textJa: 'ご飯を食べてから、出かけます。',
        readingKana: 'ごはんをたべてから、でかけます。',
        meaningVi: 'Sau khi ăn cơm xong tôi sẽ ra ngoài.',
        meaningEn: 'After eating, I will go out.',
        targetVocabKanjiOrKana: '食べる',
        conjugatedSegmentJa: '食べてから',
        explanationVi: '食べる (Nhóm 2) chia thể て thành 食べて + から.',
        tokens: [
          { surfaceJa: 'ご飯を', readingKana: 'ごはんを', wordTypeCode: 'noun_thing', grammaticalRoleVi: 'Tân ngữ (cơm)' },
          { surfaceJa: '食べてから、', readingKana: 'たべてから、', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Thể て + から (sau khi ăn xong)', isGrammarTarget: true },
          { surfaceJa: '出かけます。', readingKana: 'でかけます。', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Hành động tiếp theo' },
        ],
      },
    ],
  },

  // 5. ～ないで
  {
    slug: 'naide',
    titleJa: '～ないで、～',
    titleRomaji: '~naide, ~',
    meaningVi: 'Không làm A mà làm B (hoặc Xin đừng...)',
    meaningEn: 'Without doing A, do B',
    jlptCode: 'N5',
    lessonCode: 'N5-L06',
    summaryVi: 'Diễn tả trạng thái làm hành động B mà không làm hành động A đi kèm.',
    detailedExplanationVi: 'Động từ chia thể ない + で (Vないで). Cũng kết hợp với ください để khuyên/nhờ "xin đừng làm gì".',
    followingClauseRuleVi: 'Vế sau là hành động được thực hiện trong trạng thái không có hành động 1.',
    patterns: [
      { formulaJa: 'Vない ＋ で、V2', formulaVi: 'Động từ thể ない + で + Vế sau', connectorJa: 'で', connectorKana: 'で' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'nai',
      suffixJa: 'で',
      suffixKana: 'で',
      requiredTag: 'volitional_action',
      followingClauseType: 'without_action',
      followingClauseHintVi: 'Hành động chính xảy ra khi không làm V1 (vd: 学校へ行きました)',
      transformationRuleVi: 'Chia động từ sang thể ない rồi thêm で.',
      exampleBaseJa: '食べる',
      exampleTransformedJa: '食べないで',
    }),
    examples: [
      {
        textJa: '朝ご飯を食べないで、学校へ行きました。',
        readingKana: 'あさごはんをたべないで、がっこうへいきました。',
        meaningVi: 'Tôi đã không ăn sáng mà đi đến trường.',
        meaningEn: 'I went to school without eating breakfast.',
        targetVocabKanjiOrKana: '食べる',
        conjugatedSegmentJa: '食べないで',
        explanationVi: '食べる (Nhóm 2) → thể ない là 食べない + で.',
        tokens: [
          { surfaceJa: '朝ご飯を', readingKana: 'あさごはんを', wordTypeCode: 'noun_thing', grammaticalRoleVi: 'Tân ngữ (bữa sáng)' },
          { surfaceJa: '食べないで、', readingKana: 'たべないで、', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Thể ない + で (không ăn)', isGrammarTarget: true },
          { surfaceJa: '学校へ行きました。', readingKana: 'がっこうへいきました。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Hành động chính (đi đến trường)' },
        ],
      },
    ],
  },

  // 6. ～と思います
  {
    slug: 'to-omoimasu',
    titleJa: '～と思います',
    titleRomaji: '~to omoimasu',
    meaningVi: 'Tôi nghĩ rằng...',
    meaningEn: 'I think that...',
    jlptCode: 'N5',
    lessonCode: 'N5-L08',
    summaryVi: 'Bày tỏ suy nghĩ, phỏng đoán hoặc ý kiến cá nhân về một sự việc.',
    detailedExplanationVi: 'Trước と思います BẮT BUỘC phải dùng Thể thông thường (普通形): Động từ thể thường, Tính từ い giữ nguyên, Tính từ な / Danh từ + だ + と思います.',
    followingClauseRuleVi: 'Kết thúc câu bằng と思います (hoặc と思っています cho quan điểm lâu dài).',
    patterns: [
      { formulaJa: 'V(thể thường) / Aい / Aなだ / Nだ ＋ と思います', formulaVi: 'Thể thông thường + と思います', connectorJa: 'と思います', connectorKana: 'とおもいます' },
    ],
    compatibilityRules: [
      ...allVerbRules({
        requiredConjugation: 'dictionary',
        suffixJa: 'と思います',
        suffixKana: 'とおもいます',
        followingClauseType: 'sentence_end',
        followingClauseHintVi: 'Kết thúc bằng と思います',
        transformationRuleVi: 'Chia động từ sang thể thông thường (từ điển/ない/た) rồi thêm と思います.',
        exampleBaseJa: '行く',
        exampleTransformedJa: '行くと思います',
      }),
      {
        wordTypeCode: 'adj_i',
        requiredConjugation: 'plain_present',
        suffixJa: 'と思います',
        suffixKana: 'とおもいます',
        followingClauseType: 'sentence_end',
        followingClauseHintVi: 'Kết thúc bằng と思います',
        transformationRuleVi: 'Tính từ đuôi い giữ nguyên (bỏ です) rồi thêm と思います.',
        exampleBaseJa: '美味しい',
        exampleTransformedJa: '美味しいと思います',
      },
      {
        wordTypeCode: 'adj_na',
        requiredConjugation: 'noun_da',
        suffixJa: 'と思います',
        suffixKana: 'とおもいます',
        followingClauseType: 'sentence_end',
        followingClauseHintVi: 'Kết thúc bằng と思います',
        transformationRuleVi: 'Tính từ đuôi な thêm だ trước と思います (vd: 便利だと思います).',
        exampleBaseJa: '便利',
        exampleTransformedJa: '便利だと思います',
      },
    ],
    examples: [
      {
        textJa: '日本語の勉強は大切だと思います。',
        readingKana: 'にほんごのべんきょうはたいせつだとおもいます。',
        meaningVi: 'Tôi nghĩ rằng việc học tiếng Nhật rất quan trọng.',
        meaningEn: 'I think studying Japanese is important.',
        targetVocabKanjiOrKana: '大切',
        conjugatedSegmentJa: '大切だと思います',
        explanationVi: '大切 là tính từ đuôi な → thêm だ trước と思います.',
        tokens: [
          { surfaceJa: '日本語の勉強は', readingKana: 'にほんごのべんきょうは', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Chủ đề câu' },
          { surfaceJa: '大切だと', readingKana: 'たいせつだと', wordTypeCode: 'adj_na', grammaticalRoleVi: 'Tính từ な + だ + と', isGrammarTarget: true },
          { surfaceJa: '思います。', readingKana: 'おもいます。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Động từ bày tỏ suy nghĩ', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 7. ～ことができます
  {
    slug: 'koto-ga-dekimasu',
    titleJa: '～ことができます',
    titleRomaji: '~koto ga dekimasu',
    meaningVi: 'Có thể làm gì (năng lực / điều kiện cho phép)',
    meaningEn: 'Can do / Be able to do',
    jlptCode: 'N5',
    lessonCode: 'N5-L07',
    summaryVi: 'Diễn tả khả năng làm được một việc hoặc khả năng thực hiện trong một hoàn cảnh.',
    detailedExplanationVi: 'Động từ chia về Thể từ điển (辞書形) + ことができます. Lưu ý không dùng thể ます trước ことができます.',
    followingClauseRuleVi: 'Kết thúc câu bằng ことができます / ことができません.',
    patterns: [
      { formulaJa: 'V辞書形 ＋ ことができます', formulaVi: 'Động từ thể từ điển + ことができます', connectorJa: 'ことができます', connectorKana: 'ことができます' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'dictionary',
      suffixJa: 'ことができます',
      suffixKana: 'ことができます',
      requiredTag: 'skill_activity',
      followingClauseType: 'sentence_end',
      followingClauseHintVi: 'Kết thúc bằng ことができます',
      transformationRuleVi: 'Đưa động từ về thể từ điển (辞書形) rồi ghép ことができます.',
      exampleBaseJa: '弾く',
      exampleTransformedJa: '弾くことができます',
    }),
    examples: [
      {
        textJa: '私はピアノを弾くことができます。',
        readingKana: 'わたしはピアノをひくことができます。',
        meaningVi: 'Tôi có thể chơi đàn piano.',
        meaningEn: 'I can play the piano.',
        targetVocabKanjiOrKana: '弾く',
        conjugatedSegmentJa: '弾くことができます',
        explanationVi: '弾く giữ ở thể từ điển + ことができます.',
        tokens: [
          { surfaceJa: '私は', readingKana: 'わたしは', wordTypeCode: 'pronoun', grammaticalRoleVi: 'Chủ ngữ (tôi)' },
          { surfaceJa: 'ピアノを', readingKana: 'ピアノを', wordTypeCode: 'noun_thing', grammaticalRoleVi: 'Tân ngữ (đàn piano)' },
          { surfaceJa: '弾くことができます。', readingKana: 'ひくことができます。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'V từ điển + ことができます', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 8. ～なければなりません
  {
    slug: 'nakereba-narimasen',
    titleJa: '～なければなりません',
    titleRomaji: '~nakereba narimasen',
    meaningVi: 'Phải làm gì (nghĩa vụ / bắt buộc)',
    meaningEn: 'Must do / Have to do',
    jlptCode: 'N5',
    lessonCode: 'N5-L06',
    summaryVi: 'Diễn tả nghĩa vụ, quy định hoặc việc nhất định phải làm.',
    detailedExplanationVi: 'Chia động từ sang thể ない, bỏ い cuối rồi thêm ければなりません (Vない bỏ い + ければなりません).',
    followingClauseRuleVi: 'Kết thúc câu bằng なければなりません (văn nói: なきゃいけない).',
    patterns: [
      { formulaJa: 'Vない(bỏ い) ＋ ければなりません', formulaVi: 'Gốc động từ ない + なければなりません', connectorJa: 'なければなりません', connectorKana: 'なければなりません' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'nai_stem',
      suffixJa: 'なければなりません',
      suffixKana: 'なければなりません',
      requiredTag: 'volitional_action',
      followingClauseType: 'sentence_end',
      followingClauseHintVi: 'Kết thúc bằng なければなりません',
      transformationRuleVi: 'Lấy gốc thể ない (bỏ ない) rồi ghép なければなりません (Nhóm 3: 来る → こなければなりません).',
      exampleBaseJa: '勉強する',
      exampleTransformedJa: '勉強しなければなりません',
    }),
    examples: [
      {
        textJa: '毎日日本語を勉強しなければなりません。',
        readingKana: 'まいにちにほんごをべんきょうしなければなりません。',
        meaningVi: 'Mỗi ngày tôi phải học tiếng Nhật.',
        meaningEn: 'I must study Japanese every day.',
        targetVocabKanjiOrKana: '勉強する',
        conjugatedSegmentJa: '勉強しなければなりません',
        explanationVi: '勉強する (Nhóm 3) → 勉強しない → bỏ い thêm ければなりません thành 勉強しなければなりません.',
        tokens: [
          { surfaceJa: '毎日', readingKana: 'まいにち', wordTypeCode: 'noun_time', grammaticalRoleVi: 'Thời gian (mỗi ngày)' },
          { surfaceJa: '日本語を', readingKana: 'にほんごを', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Tân ngữ (tiếng Nhật)' },
          { surfaceJa: '勉強しなければなりません。', readingKana: 'べんきょうしなければなりません。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Gốc ない + なければなりません', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 9. ～てもいいです
  {
    slug: 'te-mo-ii-desu',
    titleJa: '～てもいいです',
    titleRomaji: '~te mo ii desu',
    meaningVi: 'Được phép làm gì / Làm gì cũng được',
    meaningEn: 'May do / It is okay to do',
    jlptCode: 'N5',
    lessonCode: 'N5-L05',
    summaryVi: 'Xin phép (thêm か ở cuối) hoặc cho phép người khác thực hiện một hành động.',
    detailedExplanationVi: 'Động từ chia sang thể て + もいいです (Chú ý động từ biến âm đục như 飲む → 飲んでもいいです).',
    followingClauseRuleVi: 'Kết thúc câu bằng もいいです hoặc câu hỏi もいいですか.',
    patterns: [
      { formulaJa: 'Vて ＋ もいいです(か)', formulaVi: 'Động từ thể て + もいいです', connectorJa: 'もいいです', connectorKana: 'もいいです' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'te',
      suffixJa: 'もいいです',
      suffixKana: 'もいいです',
      requiredTag: 'volitional_action',
      followingClauseType: 'sentence_end',
      followingClauseHintVi: 'Kết thúc bằng もいいです(か)',
      transformationRuleVi: 'Chia động từ sang thể て rồi thêm もいいです.',
      exampleBaseJa: '撮る',
      exampleTransformedJa: '撮ってもいいです',
    }),
    examples: [
      {
        textJa: 'ここで写真を撮ってもいいですか。',
        readingKana: 'ここでしゃしんをとってもいいですか。',
        meaningVi: 'Tôi chụp ảnh ở đây có được không?',
        meaningEn: 'May I take a photo here?',
        targetVocabKanjiOrKana: '撮る',
        conjugatedSegmentJa: '撮ってもいいです',
        explanationVi: '撮る (Nhóm 1 đuôi る) → thể て là 撮って + もいいですか.',
        tokens: [
          { surfaceJa: 'ここで', readingKana: 'ここで', wordTypeCode: 'pronoun', grammaticalRoleVi: 'Địa điểm (ở đây)' },
          { surfaceJa: '写真を', readingKana: 'しゃしんを', wordTypeCode: 'noun_thing', grammaticalRoleVi: 'Tân ngữ (ảnh)' },
          { surfaceJa: '撮ってもいいですか。', readingKana: 'とってもいいですか。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Thể て + もいいですか (xin phép)', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 10. ～てはいけません
  {
    slug: 'te-wa-ikemasen',
    titleJa: '～てはいけません',
    titleRomaji: '~te wa ikemasen',
    meaningVi: 'Không được phép làm gì (cấm đoán)',
    meaningEn: 'Must not do / Prohibited',
    jlptCode: 'N5',
    lessonCode: 'N5-L05',
    summaryVi: 'Biểu thị sự cấm đoán theo nội quy, pháp luật hoặc lời nhắc nghiêm khắc.',
    detailedExplanationVi: 'Động từ chia thể て + はいけません (phát âm は là wa).',
    followingClauseRuleVi: 'Kết thúc câu bằng はいけません.',
    patterns: [
      { formulaJa: 'Vて ＋ はいけません', formulaVi: 'Động từ thể て + はいけません', connectorJa: 'はいけません', connectorKana: 'はいけません' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'te',
      suffixJa: 'はいけません',
      suffixKana: 'はいけません',
      requiredTag: 'volitional_action',
      followingClauseType: 'sentence_end',
      followingClauseHintVi: 'Kết thúc bằng はいけません',
      transformationRuleVi: 'Chia động từ sang thể て rồi ghép はいけません.',
      exampleBaseJa: '話す',
      exampleTransformedJa: '話してはいけません',
    }),
    examples: [
      {
        textJa: '図書館で話してはいけません。',
        readingKana: 'としょかんではなしてはいけません。',
        meaningVi: 'Không được nói chuyện trong thư viện.',
        meaningEn: 'You must not talk in the library.',
        targetVocabKanjiOrKana: '話す',
        conjugatedSegmentJa: '話してはいけません',
        explanationVi: '話す (Nhóm 1 đuôi す) → 話して + はいけません.',
        tokens: [
          { surfaceJa: '図書館で', readingKana: 'としょかんで', wordTypeCode: 'noun_place', grammaticalRoleVi: 'Nơi diễn ra hành động (ở thư viện)' },
          { surfaceJa: '話してはいけません。', readingKana: 'はなしてはいけません。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Thể て + はいけません (cấm đoán)', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 11. ～たり～たりします
  {
    slug: 'tari-tari-shimasu',
    titleJa: '～たり～たりします',
    titleRomaji: '~tari ~tari shimasu',
    meaningVi: 'Lúc thì làm A, lúc thì làm B (liệt kê tiêu biểu)',
    meaningEn: 'Do things like A and B',
    jlptCode: 'N5',
    lessonCode: 'N5-L07',
    summaryVi: 'Liệt kê một số hành động tiêu biểu (không theo thứ tự bắt buộc) và chốt câu bằng します.',
    detailedExplanationVi: 'Động từ chia thể た + り (V1たり、V2たりします). Chú ý thời quá khứ đặt ở します → しました.',
    followingClauseRuleVi: 'Nối tiếp hành động thứ 2 chia ～たり và chốt bằng します/しました.',
    patterns: [
      { formulaJa: 'V1た ＋ り、V2た ＋ りします', formulaVi: 'Động từ thể た + り ... します', connectorJa: 'り', connectorKana: 'り' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'ta',
      suffixJa: 'り',
      suffixKana: 'り',
      requiredTag: 'volitional_action',
      followingClauseType: 'tari_pair',
      followingClauseHintVi: 'Liệt kê thêm 1 hành động ～たり rồi kết thúc bằng します',
      transformationRuleVi: 'Chia động từ sang thể た rồi thêm り (vd: 読む → 読んだり).',
      exampleBaseJa: '見る',
      exampleTransformedJa: '見たり',
    }),
    examples: [
      {
        textJa: '日曜日は映画を見たり、本を読んだりします。',
        readingKana: 'にちようびはえいがをみたり、ほんをよんだりします。',
        meaningVi: 'Chủ nhật tôi thường xem phim, đọc sách, v.v.',
        meaningEn: 'On Sundays I do things like watch movies and read books.',
        targetVocabKanjiOrKana: '見る',
        conjugatedSegmentJa: '見たり',
        explanationVi: '見る → 見た + り, 読む → 読んだ + り + します.',
        tokens: [
          { surfaceJa: '日曜日は', readingKana: 'にちようびは', wordTypeCode: 'noun_time', grammaticalRoleVi: 'Thời gian (Chủ nhật)' },
          { surfaceJa: '映画を見たり、', readingKana: 'えいがをみたり、', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Hành động liệt kê 1 (Vた + り)', isGrammarTarget: true },
          { surfaceJa: '本を読んだりします。', readingKana: 'ほんをよんだりします。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Hành động liệt kê 2 + します', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 12. ～ようになります
  {
    slug: 'you-ni-narimasu',
    titleJa: '～ようになります',
    titleRomaji: '~you ni narimasu',
    meaningVi: 'Trở nên có thể / Bắt đầu có trạng thái mới',
    meaningEn: 'Come to be able to / Become',
    jlptCode: 'N4',
    lessonCode: 'N4-L03',
    summaryVi: 'Diễn tả sự chuyển biến năng lực hoặc thói quen từ trạng thái "chưa thể" sang "có thể".',
    detailedExplanationVi: 'Thường kết hợp với Động từ thể khả năng (可能形) + ようになります (vd 話せるようになります: trở nên nói được) hoặc thể ない + ようになります.',
    followingClauseRuleVi: 'Kết thúc bằng ようになります / ようになりました.',
    patterns: [
      { formulaJa: 'V可能形 ＋ ようになります', formulaVi: 'Động từ thể khả năng + ようになります', connectorJa: 'ようになります', connectorKana: 'ようになります' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'potential',
      suffixJa: 'ようになります',
      suffixKana: 'ようになります',
      requiredTag: 'skill_activity',
      followingClauseType: 'sentence_end',
      followingClauseHintVi: 'Kết thúc câu bằng ようになります / ようになりました',
      transformationRuleVi: 'Chia động từ sang thể khả năng (可能形) rồi ghép ようになります.',
      exampleBaseJa: '話す',
      exampleTransformedJa: '話せるようになります',
    }),
    examples: [
      {
        textJa: '毎日練習して、日本語が話せるようになりました。',
        readingKana: 'まいにちれんしゅうして、にほんごがはなせるようになりました。',
        meaningVi: 'Nhờ luyện tập mỗi ngày, tôi đã trở nên nói được tiếng Nhật.',
        meaningEn: 'By practicing every day, I became able to speak Japanese.',
        targetVocabKanjiOrKana: '話す',
        conjugatedSegmentJa: '話せるようになります',
        explanationVi: '話す (Nhóm 1) → thể khả năng 話せる + ようになりました.',
        tokens: [
          { surfaceJa: '毎日練習して、', readingKana: 'まいにちれんしゅうして、', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Nguyên nhân/Quá trình luyện tập' },
          { surfaceJa: '日本語が', readingKana: 'にほんごが', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Đối tượng năng lực (dùng trợ từ が)' },
          { surfaceJa: '話せるようになりました。', readingKana: 'はなせるようになりました。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Thể khả năng + ようになりました', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 13. ～ために
  {
    slug: 'tame-ni',
    titleJa: '～ために、～',
    titleRomaji: '~tame ni, ~',
    meaningVi: 'Để (mục đích) / Vì (lợi ích của ai/cái gì)',
    meaningEn: 'In order to / For the sake of',
    jlptCode: 'N4',
    lessonCode: 'N4-L02',
    summaryVi: 'Diễn tả mục đích rõ ràng có chủ ý của người thực hiện hành động ở vế sau.',
    detailedExplanationVi: 'Động từ có ý chí ở Thể từ điển (辞書形) + ために; hoặc Danh từ + の + ために. Hai vế phải cùng chủ ngữ khi diễn đạt mục đích.',
    followingClauseRuleVi: 'Vế sau là hành động có ý chí nhằm đạt được mục đích ở vế trước.',
    patterns: [
      { formulaJa: 'V辞書形 ＋ ために、V2', formulaVi: 'Động từ thể từ điển + ために + Hành động', connectorJa: 'ために', connectorKana: 'ために' },
      { formulaJa: 'N ＋ の ＋ ために、V2', formulaVi: 'Danh từ + のために + Hành động', connectorJa: 'のために', connectorKana: 'のために' },
    ],
    compatibilityRules: [
      ...allVerbRules({
        requiredConjugation: 'dictionary',
        suffixJa: 'ために',
        suffixKana: 'ために',
        requiredTag: 'volitional_action',
        followingClauseType: 'purpose_action',
        followingClauseHintVi: 'Hành động nỗ lực để đạt mục tiêu (vd: 毎日貯金しています)',
        transformationRuleVi: 'Động từ có ý chí ở thể từ điển + ために.',
        exampleBaseJa: '行く',
        exampleTransformedJa: '行くために',
      }),
      {
        wordTypeCode: 'noun_common',
        requiredConjugation: 'noun_no',
        suffixJa: 'ために',
        suffixKana: 'ために',
        requiredTag: 'purpose_noun',
        followingClauseType: 'purpose_action',
        followingClauseHintVi: 'Hành động vì mục tiêu/lợi ích đó (vd: 毎日運動します)',
        transformationRuleVi: 'Danh từ + の + ために.',
        exampleBaseJa: '健康',
        exampleTransformedJa: '健康のために',
      },
      {
        wordTypeCode: 'noun_person',
        requiredConjugation: 'noun_no',
        suffixJa: 'ために',
        suffixKana: 'ために',
        requiredTag: 'purpose_noun',
        followingClauseType: 'purpose_action',
        followingClauseHintVi: 'Hành động vì ai đó (vd: 一生懸命働きます)',
        transformationRuleVi: 'Danh từ chỉ người + の + ために.',
        exampleBaseJa: '家族',
        exampleTransformedJa: '家族のために',
      },
    ],
    examples: [
      {
        textJa: '日本へ行くために、毎日貯金しています。',
        readingKana: 'にほんへいくために、まいにちちょきんしています。',
        meaningVi: 'Để đi Nhật Bản, mỗi ngày tôi đều tiết kiệm tiền.',
        meaningEn: 'In order to go to Japan, I save money every day.',
        targetVocabKanjiOrKana: '行く',
        conjugatedSegmentJa: '行くために',
        explanationVi: '行く giữ thể từ điển + ために để chỉ mục đích rõ ràng.',
        tokens: [
          { surfaceJa: '日本へ', readingKana: 'にほんへ', wordTypeCode: 'noun_place', grammaticalRoleVi: 'Đích đến (Nhật Bản)' },
          { surfaceJa: '行くために、', readingKana: 'いくために、', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'V từ điển + ために (mục đích)', isGrammarTarget: true },
          { surfaceJa: '毎日貯金しています。', readingKana: 'まいにちちょきんしています。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Hành động thực hiện mục đích' },
        ],
      },
    ],
  },

  // 14. ～ので
  {
    slug: 'node',
    titleJa: '～ので、～',
    titleRomaji: '~node, ~',
    meaningVi: 'Vì... nên... (nguyên nhân khách quan, lịch sự)',
    meaningEn: 'Because / Since (soft & objective)',
    jlptCode: 'N4',
    lessonCode: 'N4-L04',
    summaryVi: 'Trình bày lý do một cách nhẹ nhàng, khách quan và lịch sự hơn ～から.',
    detailedExplanationVi: 'Động từ thể thường + ので; Tính từ い + ので; Tính từ な / Danh từ + な + ので (KHÔNG dùng だ trước ので!).',
    followingClauseRuleVi: 'Vế sau nêu kết quả tự nhiên hoặc lời xin phép lịch sự.',
    exceptionsVi: 'Đặc biệt chú ý: Tính từ な và Danh từ phải nối bằng な trước ので (vd 静かなので, 雨なので), không dùng 静かだので.',
    patterns: [
      { formulaJa: 'V普通形 / Aい ＋ ので、～', formulaVi: 'Động từ thể thường / Tính từ い + ので', connectorJa: 'ので', connectorKana: 'ので' },
      { formulaJa: 'Aな / N ＋ な ＋ ので、～', formulaVi: 'Tính từ な / Danh từ + なので', connectorJa: 'なので', connectorKana: 'なので' },
    ],
    compatibilityRules: [
      ...allVerbRules({
        requiredConjugation: 'dictionary',
        suffixJa: 'ので',
        suffixKana: 'ので',
        followingClauseType: 'reason_result',
        followingClauseHintVi: 'Kết quả tất yếu hoặc lời xin phép lịch sự',
        transformationRuleVi: 'Động từ thể thông thường + ので.',
        exampleBaseJa: '急ぐ',
        exampleTransformedJa: '急ぐので',
      }),
      {
        wordTypeCode: 'adj_i',
        requiredConjugation: 'dictionary',
        suffixJa: 'ので',
        suffixKana: 'ので',
        requiredTag: 'reason_friendly',
        followingClauseType: 'reason_result',
        followingClauseHintVi: 'Kết quả do tính chất gây ra (vd: 買いません)',
        transformationRuleVi: 'Tính từ い giữ nguyên + ので.',
        exampleBaseJa: '忙しい',
        exampleTransformedJa: '忙しいので',
      },
      {
        wordTypeCode: 'adj_na',
        requiredConjugation: 'adj_na_modifier',
        suffixJa: 'ので',
        suffixKana: 'ので',
        requiredTag: 'reason_friendly',
        followingClauseType: 'reason_result',
        followingClauseHintVi: 'Kết quả tích cực/khách quan (vd: よく勉強できます)',
        transformationRuleVi: 'Tính từ な thêm な rồi ghép ので (KHÔNG dùng だ).',
        exampleBaseJa: '静か',
        exampleTransformedJa: '静かなので',
      },
    ],
    examples: [
      {
        textJa: '図書館は静かなので、よく勉強できます。',
        readingKana: 'としょかんはしずかなので、よくべんきょうできます。',
        meaningVi: 'Vì thư viện yên tĩnh nên tôi có thể học rất tập trung.',
        meaningEn: 'Because the library is quiet, I can study well.',
        targetVocabKanjiOrKana: '静か',
        conjugatedSegmentJa: '静かなので',
        explanationVi: '静か là tính từ な → bắt buộc thêm な trước ので (静かなので).',
        tokens: [
          { surfaceJa: '図書館は', readingKana: 'としょかんは', wordTypeCode: 'noun_place', grammaticalRoleVi: 'Chủ đề (thư viện)' },
          { surfaceJa: '静かなので、', readingKana: 'しずかなので、', wordTypeCode: 'adj_na', grammaticalRoleVi: 'Tính từ な + な + ので (nguyên nhân)', isGrammarTarget: true },
          { surfaceJa: 'よく勉強できます。', readingKana: 'よくべんきょうできます。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Kết quả (học tốt)' },
        ],
      },
    ],
  },

  // 15. ～のに
  {
    slug: 'noni',
    titleJa: '～のに、～',
    titleRomaji: '~noni, ~',
    meaningVi: 'Mặc dù... thế mà... (bất ngờ, tiếc nuối)',
    meaningEn: 'Even though / Despite (unexpected)',
    jlptCode: 'N3',
    lessonCode: 'N3-L01',
    summaryVi: 'Diễn đạt sự việc xảy ra trái ngược với kỳ vọng, mang sắc thái bất ngờ hoặc thất vọng.',
    detailedExplanationVi: 'Cách chia giống ～ので: Động từ thể thường + のに; Tính từ い + のに; Tính từ な / Danh từ + な + のに.',
    followingClauseRuleVi: 'Vế sau là kết quả thực tế trái ngược với vế trước (không dùng mệnh lệnh/rủ rê ở vế sau).',
    patterns: [
      { formulaJa: 'V普通形 / Aい ＋ のに、～', formulaVi: 'Động từ thể thường / Tính từ い + のに', connectorJa: 'のに', connectorKana: 'のに' },
      { formulaJa: 'Aな / N ＋ な ＋ のに、～', formulaVi: 'Tính từ な / Danh từ + なのに', connectorJa: 'なのに', connectorKana: 'なのに' },
    ],
    compatibilityRules: [
      ...allVerbRules({
        requiredConjugation: 'ta',
        suffixJa: 'のに',
        suffixKana: 'のに',
        requiredTag: 'volitional_action',
        followingClauseType: 'contrast_result',
        followingClauseHintVi: 'Kết quả thực tế trái ngược kỳ vọng (vd: 合格できませんでした)',
        transformationRuleVi: 'Động từ thể thông thường (thường dùng thể た) + のに.',
        exampleBaseJa: '勉強する',
        exampleTransformedJa: '勉強したのに',
      }),
      {
        wordTypeCode: 'adj_i',
        requiredConjugation: 'dictionary',
        suffixJa: 'のに',
        suffixKana: 'のに',
        requiredTag: 'concession_friendly',
        followingClauseType: 'contrast_result',
        followingClauseHintVi: 'Kết quả bất ngờ trái với tính chất vế trước',
        transformationRuleVi: 'Tính từ い + のに.',
        exampleBaseJa: '忙しい',
        exampleTransformedJa: '忙しいのに',
      },
      {
        wordTypeCode: 'adj_na',
        requiredConjugation: 'adj_na_modifier',
        suffixJa: 'のに',
        suffixKana: 'のに',
        requiredTag: 'concession_friendly',
        followingClauseType: 'contrast_result',
        followingClauseHintVi: 'Kết quả trái kỳ vọng',
        transformationRuleVi: 'Tính từ な + な + のに.',
        exampleBaseJa: '複雑',
        exampleTransformedJa: '複雑なのに',
      },
    ],
    examples: [
      {
        textJa: 'たくさん勉強したのに、試験が難しかったです。',
        readingKana: 'たくさんべんきょうしたのに、しけんがむずかしかったです。',
        meaningVi: 'Mặc dù đã học rất nhiều, thế mà kỳ thi vẫn khó.',
        meaningEn: 'Even though I studied a lot, the exam was difficult.',
        targetVocabKanjiOrKana: '勉強する',
        conjugatedSegmentJa: '勉強したのに',
        explanationVi: '勉強する chia thể た (勉強した) + のに để bộc lộ sự tiếc nuối trước kết quả ở vế sau.',
        tokens: [
          { surfaceJa: 'たくさん', readingKana: 'たくさん', wordTypeCode: 'adverb', grammaticalRoleVi: 'Phó từ chỉ mức độ (rất nhiều)' },
          { surfaceJa: '勉強したのに、', readingKana: 'べんきょうしたのに、', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Vた + のに (mặc dù đã học)', isGrammarTarget: true },
          { surfaceJa: '試験が難しかったです。', readingKana: 'しけんがむずかしかったです。', wordTypeCode: 'adj_i', grammaticalRoleVi: 'Kết quả trái mong đợi' },
        ],
      },
    ],
  },

  // 16. ～たことがある (N5)
  {
    slug: 'ta-koto-ga-aru',
    titleJa: '～たことがあります',
    titleRomaji: '~ta koto ga arimasu',
    meaningVi: 'Đã từng làm gì (kinh nghiệm trong đời)',
    meaningEn: 'Have experienced doing',
    jlptCode: 'N5',
    lessonCode: 'N5-L08',
    summaryVi: 'Kể lại trải nghiệm đã từng có ít nhất một lần trong quá khứ.',
    detailedExplanationVi: 'Động từ chia thể た + ことがあります. Không dùng cho hành động vừa mới làm hôm qua mà cho trải nghiệm đáng nhớ.',
    followingClauseRuleVi: 'Kết thúc bằng ことがあります / ことがありません.',
    patterns: [
      { formulaJa: 'Vた ＋ ことがあります', formulaVi: 'Động từ thể た + ことがあります', connectorJa: 'ことがあります', connectorKana: 'ことがあります' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'ta',
      suffixJa: 'ことがあります',
      suffixKana: 'ことがあります',
      requiredTag: 'volitional_action',
      followingClauseType: 'sentence_end',
      followingClauseHintVi: 'Kết thúc bằng ことがあります',
      transformationRuleVi: 'Chia động từ sang thể た rồi thêm ことがあります.',
      exampleBaseJa: '行く',
      exampleTransformedJa: '行ったことがあります',
    }),
    examples: [
      {
        textJa: '日本へ行ったことがあります。',
        readingKana: 'にほんへいったことがあります。',
        meaningVi: 'Tôi đã từng đi Nhật Bản.',
        meaningEn: 'I have been to Japan.',
        targetVocabKanjiOrKana: '行く',
        conjugatedSegmentJa: '行ったことがあります',
        explanationVi: '行く chia thể た ngoại lệ thành 行った + ことがあります.',
        tokens: [
          { surfaceJa: '日本へ', readingKana: 'にほんへ', wordTypeCode: 'noun_place', grammaticalRoleVi: 'Đích đến (Nhật Bản)' },
          { surfaceJa: '行ったことがあります。', readingKana: 'いったことがあります。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Vた + ことがあります (kinh nghiệm)', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 17. ～てみる (N4)
  {
    slug: 'te-miru',
    titleJa: '～てみます',
    titleRomaji: '~te mimasu',
    meaningVi: 'Thử làm gì xem sao',
    meaningEn: 'Try doing',
    jlptCode: 'N4',
    lessonCode: 'N4-L04',
    summaryVi: 'Diễn tả việc thử thực hiện một hành động để xem kết quả thế nào.',
    detailedExplanationVi: 'Động từ chia thể て + みます (hoặc てみる ở thể ngắn).',
    followingClauseRuleVi: 'Kết thúc bằng みます / みました / みたいです.',
    patterns: [
      { formulaJa: 'Vて ＋ みます', formulaVi: 'Động từ thể て + みます', connectorJa: 'みます', connectorKana: 'みます' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'te',
      suffixJa: 'みます',
      suffixKana: 'みます',
      requiredTag: 'volitional_action',
      followingClauseType: 'sentence_end',
      followingClauseHintVi: 'Kết thúc bằng みます / みたいです',
      transformationRuleVi: 'Chia động từ sang thể て rồi ghép みます.',
      exampleBaseJa: '食べる',
      exampleTransformedJa: '食べてみます',
    }),
    examples: [
      {
        textJa: '日本料理を作ってみます。',
        readingKana: 'にほんりょうりをつくってみます。',
        meaningVi: 'Tôi sẽ thử nấu món ăn Nhật xem sao.',
        meaningEn: 'I will try making Japanese food.',
        targetVocabKanjiOrKana: '作る',
        conjugatedSegmentJa: '作ってみます',
        explanationVi: '作る (Nhóm 1 đuôi る) → 作って + みます.',
        tokens: [
          { surfaceJa: '日本料理を', readingKana: 'にほんりょうりを', wordTypeCode: 'noun_suru', grammaticalRoleVi: 'Tân ngữ (món ăn Nhật)' },
          { surfaceJa: '作ってみます。', readingKana: 'つくってみます。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Vて + みます (thử làm)', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 18. ～ほうがいいです (N4)
  {
    slug: 'hou-ga-ii',
    titleJa: '～たほうがいいです',
    titleRomaji: '~ta hou ga ii desu',
    meaningVi: 'Nên làm gì (lời khuyên)',
    meaningEn: 'Had better / Should do',
    jlptCode: 'N4',
    lessonCode: 'N4-L05',
    summaryVi: 'Đưa ra lời khuyên chân thành hoặc đề xuất phương án tốt hơn.',
    detailedExplanationVi: 'Khuyên nên làm: Động từ thể た + ほうがいいです. Khuyên không nên làm: Động từ thể ない + ほうがいいです.',
    followingClauseRuleVi: 'Kết thúc câu bằng ほうがいいです.',
    patterns: [
      { formulaJa: 'Vた ＋ ほうがいいです', formulaVi: 'Động từ thể た + ほうがいいです (nên làm)', connectorJa: 'ほうがいいです', connectorKana: 'ほうがいいです' },
    ],
    compatibilityRules: allVerbRules({
      requiredConjugation: 'ta',
      suffixJa: 'ほうがいいです',
      suffixKana: 'ほうがいいです',
      requiredTag: 'volitional_action',
      followingClauseType: 'sentence_end',
      followingClauseHintVi: 'Kết thúc bằng ほうがいいです',
      transformationRuleVi: 'Chia động từ sang thể た rồi thêm ほうがいいです.',
      exampleBaseJa: '休む',
      exampleTransformedJa: '休んだほうがいいです',
    }),
    examples: [
      {
        textJa: '疲れたら、少し休んだほうがいいです。',
        readingKana: 'つかれたら、すこしやすんだほうがいいです。',
        meaningVi: 'Nếu mệt thì bạn nên nghỉ ngơi một chút.',
        meaningEn: 'If you are tired, you should rest a little.',
        targetVocabKanjiOrKana: '休む',
        conjugatedSegmentJa: '休んだほうがいいです',
        explanationVi: '休む (Nhóm 1 đuôi む) → 休んだ + ほうがいいです.',
        tokens: [
          { surfaceJa: '疲れたら、', readingKana: 'つかれたら、', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Điều kiện (nếu mệt)' },
          { surfaceJa: '少し', readingKana: 'すこし', wordTypeCode: 'adverb', grammaticalRoleVi: 'Phó từ (một chút)' },
          { surfaceJa: '休んだほうがいいです。', readingKana: 'やすんだほうがいいです。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Vた + ほうがいいです (lời khuyên)', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 19. ～おかげで (N3)
  {
    slug: 'okage-de',
    titleJa: '～おかげで / Nのおかげで',
    titleRomaji: '~okage de / N no okage de',
    meaningVi: 'Nhờ có... mà... (nguyên nhân tích cực)',
    meaningEn: 'Thanks to...',
    jlptCode: 'N3',
    lessonCode: 'N3-L02',
    summaryVi: 'Nêu nguyên nhân đem lại kết quả tốt đẹp kèm lòng biết ơn.',
    detailedExplanationVi: 'Động từ thể thường + おかげで; Danh từ + の + おかげで. Chỉ dùng khi kết quả ở vế sau là tích cực.',
    followingClauseRuleVi: 'Vế sau luôn là kết quả tích cực, đáng mừng.',
    patterns: [
      { formulaJa: 'V普通形 ＋ おかげで、～', formulaVi: 'Động từ thể thường + おかげで', connectorJa: 'おかげで', connectorKana: 'おかげで' },
      { formulaJa: 'N ＋ の ＋ おかげで、～', formulaVi: 'Danh từ + のおかげで', connectorJa: 'のおかげで', connectorKana: 'のおかげで' },
    ],
    compatibilityRules: [
      ...allVerbRules({
        requiredConjugation: 'ta',
        suffixJa: 'おかげで',
        suffixKana: 'おかげで',
        requiredTag: 'study',
        followingClauseType: 'reason_result',
        followingClauseHintVi: 'Kết quả tích cực (vd: 試験に合格しました)',
        transformationRuleVi: 'Động từ thể た + おかげで.',
        exampleBaseJa: '練習する',
        exampleTransformedJa: '練習したおかげで',
      }),
      {
        wordTypeCode: 'noun_person',
        requiredConjugation: 'noun_no',
        suffixJa: 'おかげで',
        suffixKana: 'おかげで',
        requiredTag: 'gratitude_target',
        followingClauseType: 'reason_result',
        followingClauseHintVi: 'Kết quả tốt đẹp nhờ người đó giúp đỡ',
        transformationRuleVi: 'Danh từ chỉ người + の + おかげで.',
        exampleBaseJa: '先生',
        exampleTransformedJa: '先生のおかげで',
      },
    ],
    examples: [
      {
        textJa: '先生のおかげで、日本語が上手になりました。',
        readingKana: 'せんせいのおかげで、にほんごがじょうずになりました。',
        meaningVi: 'Nhờ có thầy giáo mà tiếng Nhật của tôi đã giỏi lên.',
        meaningEn: 'Thanks to my teacher, my Japanese improved.',
        targetVocabKanjiOrKana: '先生',
        conjugatedSegmentJa: '先生のおかげで',
        explanationVi: '先生 (danh từ chỉ người) + の + おかげで.',
        tokens: [
          { surfaceJa: '先生の', readingKana: 'せんせいの', wordTypeCode: 'noun_person', grammaticalRoleVi: 'Danh từ + の', isGrammarTarget: true },
          { surfaceJa: 'おかげで、', readingKana: 'おかげで、', wordTypeCode: 'particle', grammaticalRoleVi: 'Nhờ có...', isGrammarTarget: true },
          { surfaceJa: '日本語が上手になりました。', readingKana: 'にほんごがじょうずになりました。', wordTypeCode: 'adj_na', grammaticalRoleVi: 'Kết quả tích cực' },
        ],
      },
    ],
  },

  // 20. ～うちに (N3)
  {
    slug: 'uchi-ni',
    titleJa: '～うちに、～',
    titleRomaji: '~uchi ni, ~',
    meaningVi: 'Tranh thủ khi còn... (trước khi thay đổi)',
    meaningEn: 'While still... (before it changes)',
    jlptCode: 'N3',
    lessonCode: 'N3-L03',
    summaryVi: 'Khuyên hoặc thực hiện việc gì đó trước khi trạng thái hiện tại chấm dứt.',
    detailedExplanationVi: 'Tính từ い + うちに; Tính từ な + なうちに; Động từ thể ない / ている + うちに.',
    followingClauseRuleVi: 'Vế sau là hành động tranh thủ làm trước khi trạng thái ở vế trước thay đổi.',
    patterns: [
      { formulaJa: 'Aい / Aなな / Vない ＋ うちに、～', formulaVi: 'Tính từ / Vない + うちに', connectorJa: 'うちに', connectorKana: 'うちに' },
    ],
    compatibilityRules: [
      {
        wordTypeCode: 'adj_i',
        requiredConjugation: 'dictionary',
        suffixJa: 'うちに',
        suffixKana: 'うちに',
        requiredTag: 'uchini_friendly',
        followingClauseType: 'after_action',
        followingClauseHintVi: 'Hành động tranh thủ làm ngay (vd: 食べましょう, 旅行したい)',
        transformationRuleVi: 'Tính từ い giữ nguyên + うちに.',
        exampleBaseJa: '温かい',
        exampleTransformedJa: '温かいうちに',
      },
      {
        wordTypeCode: 'adj_na',
        requiredConjugation: 'adj_na_modifier',
        suffixJa: 'うちに',
        suffixKana: 'うちに',
        requiredTag: 'uchini_friendly',
        followingClauseType: 'after_action',
        followingClauseHintVi: 'Hành động tranh thủ khi còn trạng thái đó',
        transformationRuleVi: 'Tính từ な + な + うちに.',
        exampleBaseJa: '元気',
        exampleTransformedJa: '元気なうちに',
      },
      ...allVerbRules({
        requiredConjugation: 'nai',
        suffixJa: 'うちに',
        suffixKana: 'うちに',
        requiredTag: 'mental_action',
        followingClauseType: 'after_action',
        followingClauseHintVi: 'Hành động tranh thủ trước khi quên (vd: メモします)',
        transformationRuleVi: 'Động từ thể ない + うちに (vd: 忘れないうちに).',
        exampleBaseJa: '忘れる',
        exampleTransformedJa: '忘れないうちに',
      }),
    ],
    examples: [
      {
        textJa: '忘れないうちに、ノートに書きます。',
        readingKana: 'わすれないうちに、ノートにかきます。',
        meaningVi: 'Tranh thủ lúc chưa quên, tôi ghi vào vở.',
        meaningEn: 'Before I forget, I will write it in my notebook.',
        targetVocabKanjiOrKana: '忘れる',
        conjugatedSegmentJa: '忘れないうちに',
        explanationVi: '忘れる (Nhóm 2) chia thể ない thành 忘れない + うちに.',
        tokens: [
          { surfaceJa: '忘れないうちに、', readingKana: 'わすれないうちに、', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Vない + うちに (khi chưa quên)', isGrammarTarget: true },
          { surfaceJa: 'ノートに書きます。', readingKana: 'ノートにかきます。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Hành động tranh thủ' },
        ],
      },
    ],
  },

  // 21. ～にもかかわらず (N2)
  {
    slug: 'ni-mo-kakawarazu',
    titleJa: '～にもかかわらず、～',
    titleRomaji: '~ni mo kakawarazu, ~',
    meaningVi: 'Mặc dù... bất chấp... (trang trọng)',
    meaningEn: 'In spite of / Despite (formal)',
    jlptCode: 'N2',
    lessonCode: 'N2-L01',
    summaryVi: 'Dạng văn viết/trang trọng của ～のに, diễn đạt sự tương phản mạnh mẽ.',
    detailedExplanationVi: 'Danh từ / Tính từ な (bỏ だ/な) + にもかかわらず; Tính từ い / Động từ thể thường + にもかかわらず.',
    followingClauseRuleVi: 'Vế sau là sự việc thực tế diễn ra bất chấp điều kiện bất lợi ở vế trước.',
    patterns: [
      { formulaJa: 'N / Aな / Aい / V普通形 ＋ にもかかわらず', formulaVi: 'Danh từ / Tính từ / Động từ thể thường + にもかかわらず', connectorJa: 'にもかかわらず', connectorKana: 'にもかかわらず' },
    ],
    compatibilityRules: [
      {
        wordTypeCode: 'noun_common',
        requiredConjugation: 'dictionary',
        suffixJa: 'にもかかわらず',
        suffixKana: 'にもかかわらず',
        requiredTag: 'concession_noun',
        followingClauseType: 'contrast_result',
        followingClauseHintVi: 'Kết quả diễn ra bất chấp điều kiện trên',
        transformationRuleVi: 'Danh từ nối trực tiếp (không cần の/だ) + にもかかわらず.',
        exampleBaseJa: '状況',
        exampleTransformedJa: '状況にもかかわらず',
      },
      {
        wordTypeCode: 'adj_i',
        requiredConjugation: 'dictionary',
        suffixJa: 'にもかかわらず',
        suffixKana: 'にもかかわらず',
        requiredTag: 'concession_friendly',
        followingClauseType: 'contrast_result',
        followingClauseHintVi: 'Hành động hoặc kết quả bất chấp điều kiện khó khăn',
        transformationRuleVi: 'Tính từ い + にもかかわらず.',
        exampleBaseJa: '厳しい',
        exampleTransformedJa: '厳しいにもかかわらず',
      },
    ],
    examples: [
      {
        textJa: '厳しい状況にもかかわらず、問題を解決しました。',
        readingKana: 'きびしいじょうきょうにもかかわらず、もんだいをかいけつしました。',
        meaningVi: 'Bất chấp tình hình khắc nghiệt, chúng tôi đã giải quyết được vấn đề.',
        meaningEn: 'Despite the severe situation, we solved the problem.',
        targetVocabKanjiOrKana: '状況',
        conjugatedSegmentJa: '状況にもかかわらず',
        explanationVi: 'Danh từ 状況 nối trực tiếp với にもかかわらず trong văn phong công sở N2.',
        tokens: [
          { surfaceJa: '厳しい', readingKana: 'きびしい', wordTypeCode: 'adj_i', grammaticalRoleVi: 'Tính từ bổ nghĩa (khắc nghiệt)' },
          { surfaceJa: '状況にもかかわらず、', readingKana: 'じょうきょうにもかかわらず、', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Danh từ + にもかかわらず', isGrammarTarget: true },
          { surfaceJa: '問題を解決しました。', readingKana: 'もんだいをかいけつしました。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Kết quả đạt được' },
        ],
      },
    ],
  },

  // 22. ～ざるを得ない (N2)
  {
    slug: 'zaru-o-enai',
    titleJa: '～ざるを得ない',
    titleRomaji: '~zaru o enai',
    meaningVi: 'Không thể không làm / Đành phải làm (bất đắc dĩ)',
    meaningEn: 'Cannot help but / Have no choice but to',
    jlptCode: 'N2',
    lessonCode: 'N2-L02',
    summaryVi: 'Dù không muốn nhưng vì hoàn cảnh bắt buộc nên không còn lựa chọn nào khác.',
    detailedExplanationVi: 'Động từ gốc ない (bỏ ない) + ざるを得ない. Chú ý ngoại lệ đặc biệt: する đổi thành せざるを得ない.',
    followingClauseRuleVi: 'Kết thúc câu bằng ざるを得ない / ざるを得ません.',
    exceptionsVi: 'Động từ Nhóm 3 する → せざるを得ない (không phải しざるを得ない).',
    patterns: [
      { formulaJa: 'Vない(bỏ ない) ＋ ざるを得ない', formulaVi: 'Gốc động từ ない + ざるを得ない', connectorJa: 'ざるを得ない', connectorKana: 'ざるをえない' },
    ],
    compatibilityRules: [
      {
        wordTypeCode: 'verb_group2',
        verbGroupCode: 'group2',
        requiredConjugation: 'nai_stem',
        suffixJa: 'ざるを得ない',
        suffixKana: 'ざるをえない',
        requiredTag: 'formal_verb',
        followingClauseType: 'sentence_end',
        followingClauseHintVi: 'Kết thúc bằng ざるを得ない',
        transformationRuleVi: 'Động từ nhóm 2 bỏ る rồi ghép ざるを得ない.',
        exampleBaseJa: '諦める',
        exampleTransformedJa: '諦めざるを得ない',
      },
    ],
    examples: [
      {
        textJa: '証拠があるので、事実を認めざるを得ない。',
        readingKana: 'しょうこがあるので、じじつをみとめざるをえない。',
        meaningVi: 'Vì có bằng chứng nên đành phải thừa nhận sự thật.',
        meaningEn: 'Since there is evidence, we have no choice but to admit the fact.',
        targetVocabKanjiOrKana: '認める',
        conjugatedSegmentJa: '認めざるを得ない',
        explanationVi: '認める (Nhóm 2) bỏ る thành 認め + ざるを得ない.',
        tokens: [
          { surfaceJa: '証拠があるので、', readingKana: 'しょうこがあるので、', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Lý do (vì có bằng chứng)' },
          { surfaceJa: '事実を', readingKana: 'じじつを', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Tân ngữ (sự thật)' },
          { surfaceJa: '認めざるを得ない。', readingKana: 'みとめざるをえない。', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Gốc ない + ざるを得ない', isGrammarTarget: true },
        ],
      },
    ],
  },

  // 23. ～に至って (N1)
  {
    slug: 'ni-itatte',
    titleJa: '～に至って（は）',
    titleRomaji: '~ni itatte (wa)',
    meaningVi: 'Đến mức / Khi sự việc đã tiến đến giai đoạn cực điểm',
    meaningEn: 'Upon reaching the stage of / Coming to such a point',
    jlptCode: 'N1',
    lessonCode: 'N1-L01',
    summaryVi: 'Cấu trúc cao cấp N1 nhấn mạnh sự việc đã phát triển tới mức nghiêm trọng hoặc bước ngoặt cuối cùng.',
    detailedExplanationVi: 'Danh từ (chỉ giai đoạn/tình thế) hoặc Động từ thể từ điển + に至って(は).',
    followingClauseRuleVi: 'Vế sau nêu nhận thức muộn màng hoặc biện pháp quyết liệt ở bước ngoặt đó.',
    patterns: [
      { formulaJa: 'N / V辞書形 ＋ に至っては', formulaVi: 'Danh từ / Động từ thể từ điển + に至っては', connectorJa: 'に至っては', connectorKana: 'にいたっては' },
    ],
    compatibilityRules: [
      {
        wordTypeCode: 'noun_common',
        requiredConjugation: 'dictionary',
        suffixJa: 'に至っては',
        suffixKana: 'にいたっては',
        requiredTag: 'extreme_noun',
        followingClauseType: 'after_action',
        followingClauseHintVi: 'Kết luận hoặc hành động ở thời điểm bước ngoặt N1',
        transformationRuleVi: 'Danh từ chỉ tình thế cực điểm + に至っては.',
        exampleBaseJa: '事態',
        exampleTransformedJa: '事態に至っては',
      },
      {
        wordTypeCode: 'verb_group3',
        verbGroupCode: 'group3',
        requiredConjugation: 'dictionary',
        suffixJa: 'に至った',
        suffixKana: 'にいたった',
        requiredTag: 'formal_verb',
        followingClauseType: 'sentence_end',
        followingClauseHintVi: 'Kết thúc bằng に至った (đã đi đến kết quả...)',
        transformationRuleVi: 'Động từ thể từ điển + に至った.',
        exampleBaseJa: '解決する',
        exampleTransformedJa: '解決するに至った',
      },
    ],
    examples: [
      {
        textJa: 'この事態に至っては、慎重に検討するほかない。',
        readingKana: 'このじたいにいたっては、しんちょうにけんとうするほかない。',
        meaningVi: 'Khi đã đi đến tình thế này rồi thì không còn cách nào khác ngoài việc xem xét thật thận trọng.',
        meaningEn: 'Now that it has come to this state of affairs, we have no choice but to examine it carefully.',
        targetVocabKanjiOrKana: '事態',
        conjugatedSegmentJa: '事態に至っては',
        explanationVi: 'Danh từ tình thế 事態 + に至っては diễn đạt bước ngoặt nghiêm trọng ở cấp độ N1.',
        tokens: [
          { surfaceJa: 'この', readingKana: 'この', wordTypeCode: 'pronoun', grammaticalRoleVi: 'Chỉ thị từ (này)' },
          { surfaceJa: '事態に至っては、', readingKana: 'じたいにいたっては、', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Danh từ + に至っては (N1)', isGrammarTarget: true },
          { surfaceJa: '慎重に検討するほかない。', readingKana: 'しんちょうにけんとうするほかない。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Hành động tất yếu ở bước ngoặt' },
        ],
      },
    ],
  },
  ...EXTRA_GRAMMAR_DATASET,
];
