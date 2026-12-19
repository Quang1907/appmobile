import type { ConjugationFormCode, VerbGroupCode } from '@sakura/shared';
import type { GrammarCompatibilitySeed, GrammarSeed } from './grammar.js';

function verbs(opts: {
  form: ConjugationFormCode;
  suffixJa: string;
  suffixKana: string;
  followType: string;
  followHintVi: string;
  ruleVi: string;
  requiredTag?: string | null;
  excludedTag?: string | null;
  exampleBaseJa?: string;
  exampleTransformedJa?: string;
}): GrammarCompatibilitySeed[] {
  return (['verb_group1', 'verb_group2', 'verb_group3'] as const).map((wt, idx) => ({
    wordTypeCode: wt,
    verbGroupCode: `group${idx + 1}` as VerbGroupCode,
    requiredConjugation: opts.form,
    suffixJa: opts.suffixJa,
    suffixKana: opts.suffixKana,
    requiredTag: opts.requiredTag ?? null,
    excludedTag: opts.excludedTag ?? null,
    followingClauseType: opts.followType,
    followingClauseHintVi: opts.followHintVi,
    transformationRuleVi: opts.ruleVi,
    exampleBaseJa: opts.exampleBaseJa,
    exampleTransformedJa: opts.exampleTransformedJa,
  }));
}

export const EXTRA_GRAMMAR_DATASET: GrammarSeed[] = [
  // N5 Additions
  {
    slug: 'te-imasu',
    titleJa: '～ています',
    titleRomaji: '~te imasu',
    meaningVi: 'Đang làm gì / Trạng thái duy trì / Thói quen',
    meaningEn: 'Be doing / Ongoing state',
    jlptCode: 'N5',
    lessonCode: 'N5-L14',
    summaryVi: 'Diễn tả hành động đang diễn ra tại thời điểm nói, thói quen lặp lại hoặc trạng thái kết quả kéo dài.',
    detailedExplanationVi: 'Chia động từ sang thể て rồi ghép います (Vて + います).',
    followingClauseRuleVi: 'Kết thúc câu trực tiếp bằng います / いました.',
    patterns: [{ formulaJa: 'Vて ＋ います', formulaVi: 'Động từ thể て + います', connectorJa: 'います', connectorKana: 'います' }],
    compatibilityRules: verbs({
      form: 'te', suffixJa: 'います', suffixKana: 'います', followType: 'sentence_end',
      followHintVi: 'Kết thúc câu bằng います', ruleVi: 'Chia động từ sang thể て rồi ghép います.',
      exampleBaseJa: '食べる', exampleTransformedJa: '食べています',
    }),
    examples: [
      {
        textJa: '今、日本語を勉強しています。', readingKana: 'いま、にほんごをべんきょうしています。',
        meaningVi: 'Bây giờ tôi đang học tiếng Nhật.', meaningEn: 'I am studying Japanese now.',
        targetVocabKanjiOrKana: '勉強する', conjugatedSegmentJa: '勉強しています',
        explanationVi: '勉強する (Nhóm 3) chia thể て là 勉強して + います.',
        tokens: [
          { surfaceJa: '今、', readingKana: 'いま、', wordTypeCode: 'noun_time', grammaticalRoleVi: 'Thời điểm hiện tại' },
          { surfaceJa: '日本語を', readingKana: 'にほんごを', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Tân ngữ (tiếng Nhật)' },
          { surfaceJa: '勉強しています。', readingKana: 'べんきょうしています。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Vて + います (đang học)', isGrammarTarget: true },
        ],
      },
    ],
  },
  {
    slug: 'te-kudasai',
    titleJa: '～てください',
    titleRomaji: '~te kudasai',
    meaningVi: 'Hãy làm gì (yêu cầu, hướng dẫn lịch sự)',
    meaningEn: 'Please do',
    jlptCode: 'N5',
    lessonCode: 'N5-L14',
    summaryVi: 'Yêu cầu, nhờ vả hoặc hướng dẫn ai đó thực hiện hành động một cách lịch sự.',
    detailedExplanationVi: 'Động từ có ý chí chia thể て + ください.',
    followingClauseRuleVi: 'Kết thúc câu bằng ください.',
    patterns: [{ formulaJa: 'Vて ＋ ください', formulaVi: 'Động từ thể て + ください', connectorJa: 'ください', connectorKana: 'ください' }],
    compatibilityRules: verbs({
      form: 'te', suffixJa: 'ください', suffixKana: 'ください', requiredTag: 'volitional_action', followType: 'sentence_end',
      followHintVi: 'Kết thúc bằng ください', ruleVi: 'Chia động từ sang thể て rồi ghép ください.',
      exampleBaseJa: '待つ', exampleTransformedJa: '待ってください',
    }),
    examples: [
      {
        textJa: 'ちょっと待ってください。', readingKana: 'ちょっとまってください。',
        meaningVi: 'Xin hãy đợi một chút.', meaningEn: 'Please wait a moment.',
        targetVocabKanjiOrKana: '待つ', conjugatedSegmentJa: '待ってください',
        explanationVi: '待つ (Nhóm 1 đuôi つ) → 待って + ください.',
        tokens: [
          { surfaceJa: 'ちょっと', readingKana: 'ちょっと', wordTypeCode: 'adverb', grammaticalRoleVi: 'Một chút' },
          { surfaceJa: '待ってください。', readingKana: 'まってください。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Vて + ください (xin hãy đợi)', isGrammarTarget: true },
        ],
      },
    ],
  },
  {
    slug: 'naide-kudasai',
    titleJa: '～ないでください',
    titleRomaji: '~naide kudasai',
    meaningVi: 'Xin đừng làm gì',
    meaningEn: 'Please do not do',
    jlptCode: 'N5',
    lessonCode: 'N5-L17',
    summaryVi: 'Nhắc nhở hoặc yêu cầu lịch sự người nghe không làm một việc gì đó.',
    detailedExplanationVi: 'Động từ chia sang thể ない + でください.',
    followingClauseRuleVi: 'Kết thúc câu bằng でください.',
    patterns: [{ formulaJa: 'Vない ＋ でください', formulaVi: 'Động từ thể ない + でください', connectorJa: 'でください', connectorKana: 'でください' }],
    compatibilityRules: verbs({
      form: 'nai', suffixJa: 'でください', suffixKana: 'でください', followType: 'sentence_end',
      followHintVi: 'Kết thúc bằng でください', ruleVi: 'Chia động từ sang thể ない rồi thêm でください.',
      exampleBaseJa: '忘れる', exampleTransformedJa: '忘れないでください',
    }),
    examples: [
      {
        textJa: '明日の約束を忘れないでください。', readingKana: 'あしたのやくそくをわすれないでください。',
        meaningVi: 'Xin đừng quên cuộc hẹn ngày mai nhé.', meaningEn: 'Please do not forget tomorrow’s appointment.',
        targetVocabKanjiOrKana: '忘れる', conjugatedSegmentJa: '忘れないでください',
        explanationVi: '忘れる (Nhóm 2) → 忘れない + でください.',
        tokens: [
          { surfaceJa: '明日の約束を', readingKana: 'あしたのやくそくを', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Tân ngữ (cuộc hẹn ngày mai)' },
          { surfaceJa: '忘れないでください。', readingKana: 'わすれないでください。', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Vない + でください', isGrammarTarget: true },
        ],
      },
    ],
  },
  {
    slug: 'mae-ni',
    titleJa: '～前に / Nの前に',
    titleRomaji: '~mae ni / N no mae ni',
    meaningVi: 'Trước khi làm gì / Trước sự kiện gì',
    meaningEn: 'Before doing / Before N',
    jlptCode: 'N5',
    lessonCode: 'N5-L18',
    summaryVi: 'Diễn tả hành động thực hiện trước thời điểm diễn ra hành động hoặc sự kiện khác.',
    detailedExplanationVi: 'Động từ LUÔN ở Thể từ điển (辞書形) + 前に (dù câu ở quá khứ!). Danh từ sự kiện + の前に.',
    followingClauseRuleVi: 'Vế sau là hành động diễn ra trước đó.',
    patterns: [
      { formulaJa: 'V辞書形 ＋ 前に、～', formulaVi: 'Động từ thể từ điển + 前に', connectorJa: '前に', connectorKana: 'まえに' },
      { formulaJa: 'N（sự kiện）＋ の前に、～', formulaVi: 'Danh từ + の前に', connectorJa: 'の前に', connectorKana: 'のまえに' },
    ],
    compatibilityRules: [
      ...verbs({
        form: 'dictionary', suffixJa: '前に', suffixKana: 'まえに', followType: 'after_action',
        followHintVi: 'Hành động thực hiện trước (vd: 手を洗います)', ruleVi: 'Động từ giữ nguyên thể từ điển + 前に.',
        exampleBaseJa: '寝る', exampleTransformedJa: '寝る前に',
      }),
      {
        wordTypeCode: 'noun_common', requiredConjugation: 'noun_no', suffixJa: '前に', suffixKana: 'まえに',
        requiredTag: 'event_action', followingClauseType: 'after_action', followingClauseHintVi: 'Hành động làm trước sự kiện',
        transformationRuleVi: 'Danh từ sự kiện + の + 前に.', exampleBaseJa: '授業', exampleTransformedJa: '授業の前に',
      },
    ],
    examples: [
      {
        textJa: '寝る前に、本を読みます。', readingKana: 'ねるまえに、ほんをよみます。',
        meaningVi: 'Trước khi đi ngủ, tôi đọc sách.', meaningEn: 'Before going to sleep, I read a book.',
        targetVocabKanjiOrKana: '寝る', conjugatedSegmentJa: '寝る前に',
        explanationVi: '寝る giữ thể từ điển + 前に (không chia thể た trước 前に).',
        tokens: [
          { surfaceJa: '寝る前に、', readingKana: 'ねるまえに、', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'V từ điển + 前に (trước khi ngủ)', isGrammarTarget: true },
          { surfaceJa: '本を読みます。', readingKana: 'ほんをよみます。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Hành động làm trước' },
        ],
      },
    ],
  },
  {
    slug: 'nakutemo-ii',
    titleJa: '～なくてもいいです',
    titleRomaji: '~nakutemo ii desu',
    meaningVi: 'Không cần phải làm gì cũng được',
    meaningEn: 'Do not have to do',
    jlptCode: 'N5',
    lessonCode: 'N5-L17',
    summaryVi: 'Diễn tả việc không bắt buộc phải thực hiện hành động nào đó.',
    detailedExplanationVi: 'Động từ thể ない bỏ い + くてもいいです (Vなくて + もいいです).',
    followingClauseRuleVi: 'Kết thúc câu bằng なくてもいいです.',
    patterns: [{ formulaJa: 'Vない(bỏ い) ＋ くてもいいです', formulaVi: 'Động từ thể なくて + もいいです', connectorJa: 'もいいです', connectorKana: 'もいいです' }],
    compatibilityRules: verbs({
      form: 'nakute', suffixJa: 'もいいです', suffixKana: 'もいいです', requiredTag: 'volitional_action', followType: 'sentence_end',
      followHintVi: 'Kết thúc câu bằng なくてもいいです', ruleVi: 'Chia động từ sang なくて rồi thêm もいいです.',
      exampleBaseJa: '急ぐ', exampleTransformedJa: '急がなくてもいいです',
    }),
    examples: [
      {
        textJa: 'まだ時間があるので、急がなくてもいいです。', readingKana: 'まだじかんがあるので、いそがなくてもいいです。',
        meaningVi: 'Vì vẫn còn thời gian nên không cần phải vội đâu.', meaningEn: 'Since there is still time, you do not have to hurry.',
        targetVocabKanjiOrKana: '急ぐ', conjugatedSegmentJa: '急がなくてもいいです',
        explanationVi: '急ぐ (Nhóm 1) → 急がない → 急がなくて + もいいです.',
        tokens: [
          { surfaceJa: 'まだ時間があるので、', readingKana: 'まだじかんがあるので、', wordTypeCode: 'noun_time', grammaticalRoleVi: 'Lý do (vẫn còn thời gian)' },
          { surfaceJa: '急がなくてもいいです。', readingKana: 'いそがなくてもいいです。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Vなくてもいいです', isGrammarTarget: true },
        ],
      },
    ],
  },

  // N4 Additions
  {
    slug: 'tsumori-desu',
    titleJa: '～つもりです',
    titleRomaji: '~tsumori desu',
    meaningVi: 'Dự định làm gì / Dự định không làm gì',
    meaningEn: 'Plan to do / Intend to',
    jlptCode: 'N4',
    lessonCode: 'N4-L02',
    summaryVi: 'Thể hiện ý định, kế hoạch đã suy tính chắc chắn của người nói.',
    detailedExplanationVi: 'Động từ thể từ điển (khẳng định) hoặc thể ない (phủ định) + つもりです.',
    followingClauseRuleVi: 'Kết thúc bằng つもりです.',
    patterns: [{ formulaJa: 'V辞書形 / Vない ＋ つもりです', formulaVi: 'Động từ thể từ điển / ない + つもりです', connectorJa: 'つもりです', connectorKana: 'つもりです' }],
    compatibilityRules: verbs({
      form: 'dictionary', suffixJa: 'つもりです', suffixKana: 'つもりです', requiredTag: 'volitional_action', followType: 'sentence_end',
      followHintVi: 'Kết thúc bằng つもりです', ruleVi: 'Động từ thể từ điển + つもりです.',
      exampleBaseJa: '勉強する', exampleTransformedJa: '勉強するつもりです',
    }),
    examples: [
      {
        textJa: '来年、日本へ行くつもりです。', readingKana: 'らいねん、にほんへいくつもりです。',
        meaningVi: 'Năm sau tôi dự định sẽ đi Nhật Bản.', meaningEn: 'Next year, I plan to go to Japan.',
        targetVocabKanjiOrKana: '行く', conjugatedSegmentJa: '行くつもりです',
        explanationVi: '行く giữ thể từ điển + つもりです.',
        tokens: [
          { surfaceJa: '来年、', readingKana: 'らいねん、', wordTypeCode: 'noun_time', grammaticalRoleVi: 'Thời gian (năm sau)' },
          { surfaceJa: '日本へ', readingKana: 'にほんへ', wordTypeCode: 'noun_place', grammaticalRoleVi: 'Địa điểm' },
          { surfaceJa: '行くつもりです。', readingKana: 'いくつもりです。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'V từ điển + つもりです', isGrammarTarget: true },
        ],
      },
    ],
  },
  {
    slug: 'tara-conditional',
    titleJa: '～たら、～',
    titleRomaji: '~tara, ~',
    meaningVi: 'Nếu... thì... / Khi nào... xong thì...',
    meaningEn: 'If / When (conditional)',
    jlptCode: 'N4',
    lessonCode: 'N4-L01',
    summaryVi: 'Mẫu điều kiện đa dụng nhất tiếng Nhật: diễn tả giả định hoặc mốc thời điểm chắc chắn xảy ra.',
    detailedExplanationVi: 'Chia động từ / tính từ / danh từ sang thể た rồi thêm ら (Vたら / Aかったら / Nだったら).',
    followingClauseRuleVi: 'Vế sau tự do (ý chí, mệnh lệnh, yêu cầu, rủ rê hoặc kết quả).',
    patterns: [{ formulaJa: 'Vた / Aいかった / Aな・Nだった ＋ ら、～', formulaVi: 'Thể điều kiện たら + Vế sau', connectorJa: 'ら', connectorKana: 'ら' }],
    compatibilityRules: [
      ...verbs({
        form: 'ta', suffixJa: 'ら', suffixKana: 'ら', followType: 'after_action',
        followHintVi: 'Hành động hoặc kết quả khi điều kiện xảy ra', ruleVi: 'Chia động từ sang thể た rồi thêm ら.',
        exampleBaseJa: '帰る', exampleTransformedJa: '帰ったら',
      }),
      {
        wordTypeCode: 'adj_i', requiredConjugation: 'ta', suffixJa: 'ら', suffixKana: 'ら',
        followingClauseType: 'after_action', followingClauseHintVi: 'Kết quả nếu tính chất đó đúng',
        transformationRuleVi: 'Tính từ い bỏ い thêm かったら (vd 安かったら).', exampleBaseJa: '安い', exampleTransformedJa: '安かったら',
      },
    ],
    examples: [
      {
        textJa: '家へ帰ったら、すぐ電話します。', readingKana: 'いえへかえったら、すぐでんわします。',
        meaningVi: 'Khi nào về đến nhà, tôi sẽ gọi điện ngay.', meaningEn: 'When I get home, I will call right away.',
        targetVocabKanjiOrKana: '帰る', conjugatedSegmentJa: '帰ったら',
        explanationVi: '帰る (Nhóm 1 đặc biệt) → 帰った + ら.',
        tokens: [
          { surfaceJa: '家へ', readingKana: 'いえへ', wordTypeCode: 'noun_place', grammaticalRoleVi: 'Đích đến (nhà)' },
          { surfaceJa: '帰ったら、', readingKana: 'かえったら、', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Vたら (khi về đến)', isGrammarTarget: true },
          { surfaceJa: 'すぐ電話します。', readingKana: 'すぐでんわします。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Hành động vế sau' },
        ],
      },
    ],
  },
  {
    slug: 'te-shimaimasu',
    titleJa: '～てしまいます',
    titleRomaji: '~te shimaimasu',
    meaningVi: 'Làm xong hoàn toàn / Lỡ mất rồi (tiếc nuối)',
    meaningEn: 'Finish completely / Regrettably end up doing',
    jlptCode: 'N4',
    lessonCode: 'N4-L04',
    summaryVi: 'Hai sắc thái quan trọng: hoàn thành triệt để hành động hoặc diễn tả sự tiếc nuối ngoài ý muốn.',
    detailedExplanationVi: 'Động từ chia thể て + しまいます (văn nói rút gọn: ちゃう / じゃう).',
    followingClauseRuleVi: 'Kết thúc câu bằng しまいます / しまいました.',
    patterns: [{ formulaJa: 'Vて ＋ しまいます', formulaVi: 'Động từ thể て + しまいます', connectorJa: 'しまいます', connectorKana: 'しまいます' }],
    compatibilityRules: verbs({
      form: 'te', suffixJa: 'しまいます', suffixKana: 'しまいます', followType: 'sentence_end',
      followHintVi: 'Kết thúc bằng しまいます / しまいました', ruleVi: 'Chia động từ sang thể て rồi ghép しまいます.',
      exampleBaseJa: '忘れる', exampleTransformedJa: '忘れてしまいます',
    }),
    examples: [
      {
        textJa: '大切な傘を電車に忘れてしまいました。', readingKana: 'たいせつなかさをでんしゃにわすれてしまいました。',
        meaningVi: 'Tôi lỡ để quên chiếc ô quý trên tàu điện mất rồi.', meaningEn: 'I accidentally left my precious umbrella on the train.',
        targetVocabKanjiOrKana: '忘れる', conjugatedSegmentJa: '忘れてしまいました',
        explanationVi: '忘れる → 忘れて + しまいました (diễn tả tiếc nuối).',
        tokens: [
          { surfaceJa: '大切な傘を', readingKana: 'たいせつなかさを', wordTypeCode: 'noun_thing', grammaticalRoleVi: 'Tân ngữ (chiếc ô quý)' },
          { surfaceJa: '電車に', readingKana: 'でんしゃに', wordTypeCode: 'noun_thing', grammaticalRoleVi: 'Nơi quên (trên tàu điện)' },
          { surfaceJa: '忘れてしまいました。', readingKana: 'わすれてしまいました。', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Vて + しまいました', isGrammarTarget: true },
        ],
      },
    ],
  },
  {
    slug: 'yasui-nikui',
    titleJa: '～やすいです / ～にくいです',
    titleRomaji: '~yasui desu / ~nikui desu',
    meaningVi: 'Dễ làm gì / Khó làm gì',
    meaningEn: 'Easy to do / Hard to do',
    jlptCode: 'N4',
    lessonCode: 'N4-L05',
    summaryVi: 'Đánh giá mức độ dễ hay khó thực hiện của một thao tác, hoặc xu hướng dễ xảy ra.',
    detailedExplanationVi: 'Động từ gốc ます (連用形) + やすいです (dễ) / にくいです (khó).',
    followingClauseRuleVi: 'Kết thúc câu như tính từ い (やすいです / やすかったです).',
    patterns: [{ formulaJa: 'Vます(bỏ ます) ＋ やすいです', formulaVi: 'Gốc động từ ます + やすいです', connectorJa: 'やすいです', connectorKana: 'やすいです' }],
    compatibilityRules: verbs({
      form: 'masu_stem', suffixJa: 'やすいです', suffixKana: 'やすいです', followType: 'sentence_end',
      followHintVi: 'Kết thúc bằng やすいです', ruleVi: 'Lấy gốc thể ます của động từ rồi thêm やすいです.',
      exampleBaseJa: '使う', exampleTransformedJa: '使いやすいです',
    }),
    examples: [
      {
        textJa: 'このアプリはとても使いやすいです。', readingKana: 'このアプリはとてもつかいやすいです。',
        meaningVi: 'Ứng dụng này rất dễ sử dụng.', meaningEn: 'This app is very easy to use.',
        targetVocabKanjiOrKana: '使う', conjugatedSegmentJa: '使いやすいです',
        explanationVi: '使う (Nhóm 1) → gốc ます là 使い + やすいです.',
        tokens: [
          { surfaceJa: 'このアプリは', readingKana: 'このアプリは', wordTypeCode: 'noun_thing', grammaticalRoleVi: 'Chủ đề (ứng dụng này)' },
          { surfaceJa: 'とても', readingKana: 'とても', wordTypeCode: 'adverb', grammaticalRoleVi: 'Rất' },
          { surfaceJa: '使いやすいです。', readingKana: 'つかいやすいです。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'Gốc ます + やすいです', isGrammarTarget: true },
        ],
      },
    ],
  },
  {
    slug: 'you-ni-shite-imasu',
    titleJa: '～ようにしています',
    titleRomaji: '~you ni shite imasu',
    meaningVi: 'Cố gắng duy trì thói quen làm gì',
    meaningEn: 'Try to make a habit of doing',
    jlptCode: 'N4',
    lessonCode: 'N4-L03',
    summaryVi: 'Thể hiện sự nỗ lực đều đặn hằng ngày để giữ một thói quen tốt.',
    detailedExplanationVi: 'Động từ thể từ điển (hoặc thể ない) + ようにしています.',
    followingClauseRuleVi: 'Kết thúc bằng ようにしています.',
    patterns: [{ formulaJa: 'V辞書形 / Vない ＋ ようにしています', formulaVi: 'Động từ thể từ điển / ない + ようにしています', connectorJa: 'ようにしています', connectorKana: 'ようにしています' }],
    compatibilityRules: verbs({
      form: 'dictionary', suffixJa: 'ようにしています', suffixKana: 'ようにしています', requiredTag: 'volitional_action', followType: 'sentence_end',
      followHintVi: 'Kết thúc bằng ようにしています', ruleVi: 'Động từ thể từ điển + ようにしています.',
      exampleBaseJa: '話す', exampleTransformedJa: '話すようにしています',
    }),
    examples: [
      {
        textJa: '毎日日本語を話すようにしています。', readingKana: 'まいにちにほんごをはなすようにしています。',
        meaningVi: 'Mỗi ngày tôi đều cố gắng luyện nói tiếng Nhật.', meaningEn: 'I try to speak Japanese every day.',
        targetVocabKanjiOrKana: '話す', conjugatedSegmentJa: '話すようにしています',
        explanationVi: '話す giữ thể từ điển + ようにしています.',
        tokens: [
          { surfaceJa: '毎日', readingKana: 'まいにち', wordTypeCode: 'noun_time', grammaticalRoleVi: 'Mỗi ngày' },
          { surfaceJa: '日本語を', readingKana: 'にほんごを', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Tiếng Nhật' },
          { surfaceJa: '話すようにしています。', readingKana: 'はなすようにしています。', wordTypeCode: 'verb_group1', grammaticalRoleVi: 'V từ điển + ようにしています', isGrammarTarget: true },
        ],
      },
    ],
  },

  // N3 Additions
  {
    slug: 'koto-ni-suru',
    titleJa: '～ことにします',
    titleRomaji: '~koto ni shimasu',
    meaningVi: 'Quyết định sẽ làm gì (quyết định cá nhân)',
    meaningEn: 'Decide to do',
    jlptCode: 'N3',
    lessonCode: 'N3-L04',
    summaryVi: 'Diễn tả quyết định xuất phát từ ý chí cá nhân (phân biệt với ～ことになる: được quyết định khách quan).',
    detailedExplanationVi: 'Động từ thể từ điển hoặc thể ない + ことにします / ことにしました.',
    followingClauseRuleVi: 'Kết thúc bằng ことにします / ことにしました.',
    patterns: [{ formulaJa: 'V辞書形 / Vない ＋ ことにします', formulaVi: 'Động từ thể từ điển / ない + ことにします', connectorJa: 'ことにします', connectorKana: 'ことにします' }],
    compatibilityRules: verbs({
      form: 'dictionary', suffixJa: 'ことにします', suffixKana: 'ことにします', requiredTag: 'volitional_action', followType: 'sentence_end',
      followHintVi: 'Kết thúc bằng ことにします', ruleVi: 'Động từ thể từ điển + ことにします.',
      exampleBaseJa: '参加する', exampleTransformedJa: '参加することにします',
    }),
    examples: [
      {
        textJa: '来月の試験に参加することにします。', readingKana: 'らいげつのしけんにさんかすることにします。',
        meaningVi: 'Tôi quyết định sẽ tham gia kỳ thi tháng sau.', meaningEn: 'I have decided to participate in next month’s exam.',
        targetVocabKanjiOrKana: '参加する', conjugatedSegmentJa: '参加することにします',
        explanationVi: '参加する (Nhóm 3) giữ thể từ điển + ことにします.',
        tokens: [
          { surfaceJa: '来月の試験に', readingKana: 'らいげつのしけんに', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Kỳ thi tháng sau' },
          { surfaceJa: '参加することにします。', readingKana: 'さんかすることにします。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'V từ điển + ことにします', isGrammarTarget: true },
        ],
      },
    ],
  },
  {
    slug: 'beki-da',
    titleJa: '～べきだ',
    titleRomaji: '~beki da',
    meaningVi: 'Nên làm gì (bổn phận, đạo lý, lời khuyên mạnh)',
    meaningEn: 'Should / Ought to',
    jlptCode: 'N3',
    lessonCode: 'N3-L01',
    summaryVi: 'Đưa ra lời khuyên hoặc nhận định mang tính trách nhiệm, lý lẽ rõ ràng.',
    detailedExplanationVi: 'Động từ thể từ điển + べきだ (chú ý ngoại lệ: する có thể dùng するべきだ hoặc すべきだ).',
    followingClauseRuleVi: 'Kết thúc bằng べきだ / べきです.',
    patterns: [{ formulaJa: 'V辞書形 ＋ べきだ', formulaVi: 'Động từ thể từ điển + べきだ', connectorJa: 'べきだ', connectorKana: 'べきだ' }],
    compatibilityRules: verbs({
      form: 'dictionary', suffixJa: 'べきだ', suffixKana: 'べきだ', requiredTag: 'volitional_action', followType: 'sentence_end',
      followHintVi: 'Kết thúc bằng べきだ / べきです', ruleVi: 'Động từ thể từ điển + べきだ.',
      exampleBaseJa: '調べる', exampleTransformedJa: '調べるべきだ',
    }),
    examples: [
      {
        textJa: '決める前に、よく調べるべきだ。', readingKana: 'きめるまえに、よくしらべるべきだ。',
        meaningVi: 'Trước khi quyết định, chúng ta nên tìm hiểu thật kỹ.', meaningEn: 'Before deciding, you should investigate thoroughly.',
        targetVocabKanjiOrKana: '調べる', conjugatedSegmentJa: '調べるべきだ',
        explanationVi: '調べる giữ thể từ điển + べきだ.',
        tokens: [
          { surfaceJa: '決める前に、', readingKana: 'きめるまえに、', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'Trước khi quyết định' },
          { surfaceJa: 'よく', readingKana: 'よく', wordTypeCode: 'adverb', grammaticalRoleVi: 'Kỹ lưỡng' },
          { surfaceJa: '調べるべきだ。', readingKana: 'しらべるべきだ。', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'V từ điển + べきだ', isGrammarTarget: true },
        ],
      },
    ],
  },
  {
    slug: 'wake-dewa-nai',
    titleJa: '～わけではない',
    titleRomaji: '~wake dewa nai',
    meaningVi: 'Không hẳn là... / Không có nghĩa là...',
    meaningEn: 'It does not mean that / Not necessarily',
    jlptCode: 'N3',
    lessonCode: 'N3-L03',
    summaryVi: 'Phủ định một phần để tránh hiểu nhầm tuyệt đối hóa.',
    detailedExplanationVi: 'Động từ thể thường / Tính từ い + わけではない; Tính từ な + なわけではない.',
    followingClauseRuleVi: 'Kết thúc bằng わけではない / わけではありません.',
    patterns: [{ formulaJa: 'V普通形 / Aい / Aなな ＋ わけではない', formulaVi: 'Thể thông thường + わけではない', connectorJa: 'わけではない', connectorKana: 'わけではない' }],
    compatibilityRules: [
      ...verbs({
        form: 'dictionary', suffixJa: 'わけではない', suffixKana: 'わけではない', followType: 'sentence_end',
        followHintVi: 'Kết thúc bằng わけではない', ruleVi: 'Động từ thể thông thường + わけではない.',
        exampleBaseJa: '諦める', exampleTransformedJa: '諦めるわけではない',
      }),
      {
        wordTypeCode: 'adj_i', requiredConjugation: 'dictionary', suffixJa: 'わけではない', suffixKana: 'わけではない',
        followingClauseType: 'sentence_end', followingClauseHintVi: 'Kết thúc bằng わけではない',
        transformationRuleVi: 'Tính từ い + わけではない.', exampleBaseJa: '難しい', exampleTransformedJa: '難しいわけではない',
      },
    ],
    examples: [
      {
        textJa: '日本語が嫌いなわけではない。', readingKana: 'にほんごがきらいなわけではない。',
        meaningVi: 'Không phải là tôi ghét tiếng Nhật đâu.', meaningEn: 'It is not that I dislike Japanese.',
        targetVocabKanjiOrKana: '難しい', conjugatedSegmentJa: '難しいわけではない',
        explanationVi: 'Dùng わけではない để làm mềm lời phủ định.',
        tokens: [
          { surfaceJa: '日本語が', readingKana: 'にほんごが', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Đối tượng' },
          { surfaceJa: '嫌いなわけではない。', readingKana: 'きらいなわけではない。', wordTypeCode: 'adj_na', grammaticalRoleVi: 'Không hẳn là ghét', isGrammarTarget: true },
        ],
      },
    ],
  },

  // N2 & N1 Additions
  {
    slug: 'ue-de',
    titleJa: '～た上で、～ / Nの上で',
    titleRomaji: '~ta ue de / N no ue de',
    meaningVi: 'Trên cơ sở đã làm A rồi mới làm B',
    meaningEn: 'Upon doing / After careful consideration',
    jlptCode: 'N2',
    lessonCode: 'N2-L03',
    summaryVi: 'Dạng trang trọng N2 của ～てから: nhấn mạnh việc 1 là bước chuẩn bị/tiền đề quan trọng cho việc 2.',
    detailedExplanationVi: 'Động từ thể た + 上で (Vた上で) hoặc Danh từ động từ + の上で (Nの上で).',
    followingClauseRuleVi: 'Vế sau là quyết định hoặc hành động chính dựa trên bước chuẩn bị ở vế trước.',
    patterns: [
      { formulaJa: 'Vた ＋ 上で、～', formulaVi: 'Động từ thể た + 上で', connectorJa: '上で', connectorKana: 'うえで' },
      { formulaJa: 'N ＋ の上で、～', formulaVi: 'Danh từ + の上で', connectorJa: 'の上で', connectorKana: 'のうえで' },
    ],
    compatibilityRules: [
      ...verbs({
        form: 'ta', suffixJa: '上で', suffixKana: 'うえで', followType: 'after_action',
        followHintVi: 'Hành động quyết định dựa trên tiền đề vế trước', ruleVi: 'Chia động từ sang thể た rồi ghép 上で (うえで).',
        exampleBaseJa: '検討する', exampleTransformedJa: '検討した上で',
      }),
      {
        wordTypeCode: 'noun_suru', requiredConjugation: 'noun_no', suffixJa: '上で', suffixKana: 'うえで',
        followingClauseType: 'after_action', followingClauseHintVi: 'Hành động tiếp theo sau quá trình đó',
        transformationRuleVi: 'Danh từ hành động + の上で.', exampleBaseJa: '会議', exampleTransformedJa: '会議の上で',
      },
    ],
    examples: [
      {
        textJa: 'よく検討した上で、ご返事いたします。', readingKana: 'よくけんとうしたうえで、ごへんじいたします。',
        meaningVi: 'Sau khi xem xét kỹ lưỡng, tôi xin phép phản hồi lại.', meaningEn: 'After careful consideration, I will reply to you.',
        targetVocabKanjiOrKana: '検討する', conjugatedSegmentJa: '検討した上で',
        explanationVi: '検討する (Nhóm 3) → 検討した + 上で (văn phong công sở N2).',
        tokens: [
          { surfaceJa: 'よく', readingKana: 'よく', wordTypeCode: 'adverb', grammaticalRoleVi: 'Kỹ lưỡng' },
          { surfaceJa: '検討した上で、', readingKana: 'けんとうしたうえで、', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Vた + 上で (sau khi xem xét)', isGrammarTarget: true },
          { surfaceJa: 'ご返事いたします。', readingKana: 'ごへんじいたします。', wordTypeCode: 'verb_group3', grammaticalRoleVi: 'Hành động tiếp theo (khiêm nhường)' },
        ],
      },
    ],
  },
  {
    slug: 'koto-wa-nai',
    titleJa: '～ことはない',
    titleRomaji: '~koto wa nai',
    meaningVi: 'Không cần thiết phải... đâu',
    meaningEn: 'There is no need to...',
    jlptCode: 'N2',
    lessonCode: 'N2-L04',
    summaryVi: 'Trấn an hoặc khuyên người nghe rằng không cần lo lắng hay phải làm việc gì đó.',
    detailedExplanationVi: 'Động từ thể từ điển + ことはない (hoặc ことはありません).',
    followingClauseRuleVi: 'Kết thúc bằng ことはない / ことはありません.',
    patterns: [{ formulaJa: 'V辞書形 ＋ ことはない', formulaVi: 'Động từ thể từ điển + ことはない', connectorJa: 'ことはない', connectorKana: 'ことはない' }],
    compatibilityRules: verbs({
      form: 'dictionary', suffixJa: 'ことはない', suffixKana: 'ことはない', followType: 'sentence_end',
      followHintVi: 'Kết thúc bằng ことはない', ruleVi: 'Động từ thể từ điển + ことはない.',
      exampleBaseJa: '諦める', exampleTransformedJa: '諦めることはない',
    }),
    examples: [
      {
        textJa: 'まだチャンスがあるから、諦めることはない。', readingKana: 'まだチャンスがあるから、あきらめることはない。',
        meaningVi: 'Vẫn còn cơ hội nên không việc gì phải bỏ cuộc cả.', meaningEn: 'There is still a chance, so there is no need to give up.',
        targetVocabKanjiOrKana: '諦める', conjugatedSegmentJa: '諦めることはない',
        explanationVi: '諦める giữ thể từ điển + ことはない.',
        tokens: [
          { surfaceJa: 'まだチャンスがあるから、', readingKana: 'まだチャンスがあるから、', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Lý do (vẫn còn cơ hội)' },
          { surfaceJa: '諦めることはない。', readingKana: 'あきらめることはない。', wordTypeCode: 'verb_group2', grammaticalRoleVi: 'V từ điển + ことはない', isGrammarTarget: true },
        ],
      },
    ],
  },
  {
    slug: 'ni-hoka-naranai',
    titleJa: '～にほかならない',
    titleRomaji: '~ni hoka naranai',
    meaningVi: 'Chính là... chứ không gì khác (khẳng định mạnh N1)',
    meaningEn: 'Nothing other than / Precisely because',
    jlptCode: 'N1',
    lessonCode: 'N1-L04',
    summaryVi: 'Văn phong nghị luận N1 khẳng định chắc chắn nguyên nhân hoặc bản chất duy nhất.',
    detailedExplanationVi: 'Danh từ + にほかならない (Nにほかならない) hoặc Động từ/Tính từ + からにほかならない.',
    followingClauseRuleVi: 'Kết thúc câu bằng にほかならない.',
    patterns: [{ formulaJa: 'N ＋ にほかならない', formulaVi: 'Danh từ + にほかならない', connectorJa: 'にほかならない', connectorKana: 'にほかならない' }],
    compatibilityRules: [
      {
        wordTypeCode: 'noun_common', requiredConjugation: 'dictionary', suffixJa: 'にほかならない', suffixKana: 'にほかならない',
        followingClauseType: 'sentence_end', followingClauseHintVi: 'Kết thúc câu khẳng định N1',
        transformationRuleVi: 'Danh từ nối trực tiếp với にほかならない.', exampleBaseJa: '努力', exampleTransformedJa: '努力にほかならない',
      },
      {
        wordTypeCode: 'noun_suru', requiredConjugation: 'dictionary', suffixJa: 'にほかならない', suffixKana: 'にほかならない',
        followingClauseType: 'sentence_end', followingClauseHintVi: 'Kết thúc câu khẳng định N1',
        transformationRuleVi: 'Danh từ nối trực tiếp với にほかならない.', exampleBaseJa: '努力', exampleTransformedJa: '努力にほかならない',
      },
    ],
    examples: [
      {
        textJa: '今回の成功は、皆さんの努力にほかならない。', readingKana: 'こんかいのせいこうは、みなさんのどりょくにほかならない。',
        meaningVi: 'Thành công lần này chính là nhờ sự nỗ lực của tất cả mọi người chứ không gì khác.', meaningEn: 'This success is nothing other than everyone’s effort.',
        targetVocabKanjiOrKana: '努力', conjugatedSegmentJa: '努力にほかならない',
        explanationVi: 'Danh từ 努力 nối trực tiếp với にほかならない trong văn phong trang trọng N1.',
        tokens: [
          { surfaceJa: '今回の成功は、', readingKana: 'こんかいのせいこうは、', wordTypeCode: 'noun_common', grammaticalRoleVi: 'Chủ đề (thành công lần này)' },
          { surfaceJa: '皆さんの', readingKana: 'みなさんの', wordTypeCode: 'noun_person', grammaticalRoleVi: 'Của mọi người' },
          { surfaceJa: '努力にほかならない。', readingKana: 'どりょくにほかならない。', wordTypeCode: 'noun_suru', grammaticalRoleVi: 'N + にほかならない (N1)', isGrammarTarget: true },
        ],
      },
    ],
  },
];
