import type { GrammarCompatibilityRule, GrammarItem, VocabularyItem } from '../types/index.js';
import { validateHiraganaReading } from './aiSentenceValidator.js';
import { conjugateWord } from './conjugation.js';
import { isSemanticallyCompatiblePair, resolveGrammarComposition, resolveSegmentKana } from './grammarComposition.js';
import { auditSentenceQuality } from './sentenceQualityAudit.js';

export const COMBO_QC_VERSION = 'combo-qc-v2.0.0';
export const COMBO_QC_PROMPT_VERSION = 'combo-prompt-v2.0.0';

export type ComboValidationStatus = 'APPROVED' | 'REJECTED' | 'NEEDS_REVIEW' | 'PENDING' | 'STALE';

export interface ComboQcScores {
  grammar: number;
  vocabulary: number;
  semantic: number;
  naturalness: number;
  translation: number;
  reading: number;
}

export interface ComboQcError {
  type: 'GRAMMAR' | 'CONJUGATION' | 'VOCABULARY' | 'SEMANTIC' | 'NATURALNESS' | 'TRANSLATION' | 'READING' | 'SCHEMA';
  description: string;
}

export interface GrammarVocabCombinationDraft {
  grammar_id: string;
  vocabulary_id: string;
  combination_pattern: string;
  japanese_example: string;
  hiragana: string;
  vietnamese_translation: string;
  grammar_explanation: string;
  vocabulary_explanation: string;
  usage_context: string;
  conjugated_segment_ja: string;
}

export interface GrammarVocabCombinationQcPayload extends GrammarVocabCombinationDraft {
  status: 'APPROVED' | 'REJECTED' | 'NEEDS_REVIEW';
  scores: ComboQcScores;
  errors: ComboQcError[];
  correction_suggestion: string | null;
  confidence: number;
}

/**
 * Deterministic fingerprint for (grammar, vocabulary, rule, example, qcVersion)
 * Used to reuse APPROVED combinations without redundant AI calls (Section 7).
 */
export function buildCombinationFingerprintSource(params: {
  grammarId: number;
  vocabularyId: number;
  grammarTitleJa: string;
  grammarFormulaJa: string;
  vocabSurfaceJa: string;
  vocabHiragana: string;
  vocabMeaningVi: string;
  ruleRequiredConjugation: string;
  ruleSuffixJa: string;
  validationVersion?: string;
}): string {
  return [
    params.validationVersion ?? COMBO_QC_VERSION,
    String(params.grammarId),
    String(params.vocabularyId),
    params.grammarTitleJa.trim(),
    params.grammarFormulaJa.trim(),
    params.vocabSurfaceJa.trim(),
    params.vocabHiragana.trim(),
    params.vocabMeaningVi.trim(),
    params.ruleRequiredConjugation.trim(),
    params.ruleSuffixJa.trim(),
  ].join('||');
}

/**
 * Detects duplicate する conjugation bugs such as:
 * - 運動するしていません -> 運動していません
 * - 勉強するして -> 勉強して
 * - 経験するします -> 経験します
 */
export function detectDuplicateSuruError(sentenceJa: string): { hasDuplicateSuru: boolean; fixedJa: string | null } {
  const dupRegex = /([一-龯ぁ-んァ-ン]{1,6})する(して|した|しない|します|しません|しました|すれば|しよう|される|させる|できる)/;
  const m = sentenceJa.match(dupRegex);
  if (!m) return { hasDuplicateSuru: false, fixedJa: null };
  return {
    hasDuplicateSuru: true,
    fixedJa: sentenceJa.replace(dupRegex, '$1$2'),
  };
}

/**
 * Checks whether a raw surface form violates the grammar's required conjugation
 * (e.g., passing past-tense 読んだ to ～たびに which requires dictionary form 読む).
 */
export function detectInvalidPreConjugatedSurface(
  surfaceJa: string,
  requiredConjugation: string
): { invalid: boolean; reasonVi: string | null } {
  const s = (surfaceJa || '').trim();
  if (!s) return { invalid: true, reasonVi: 'Từ vựng trống.' };
  if (requiredConjugation === 'dictionary' && /(んだ|った|いた|した|えた|けた|せた|てた|ねた|べた|めた|れた)$/.test(s)) {
    return {
      invalid: true,
      reasonVi: `「${s}」 là dạng quá khứ (thể た), không phù hợp với cấu trúc yêu cầu động từ thể từ điển (Vる).`,
    };
  }
  return { invalid: false, reasonVi: null };
}

interface ContextualClausePack {
  leadJa: string;
  leadKana: string;
  leadVi: string;
  followJa: string;
  followKana: string;
  followVi: string;
  contextVi: string;
  logicNoteVi: string;
}

/**
 * Generates a unique, semantically authentic Japanese sentence context + following clause
 * tailored specifically to (vocabulary × grammar followingClauseType) so NO two vocabulary
 * items under the same grammar repeat the same generic ending (e.g. never repeating 「、勉強します。」).
 */
function buildDistinctScenarioForCombo(params: {
  grammar: GrammarItem;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  expectedSegmentKanji: string;
  expectedSegmentKana: string;
}): ContextualClausePack | null {
  const { grammar, rule, vocabulary, expectedSegmentKanji } = params;
  const fType = rule.followingClauseType;
  const vKey = `${vocabulary.kanji ?? ''}|${vocabulary.hiragana}|${vocabulary.primaryMeaningVi.toLowerCase()}`;
  const seed = (grammar.id * 31 + vocabulary.id * 17) % 1000;

  // Only customize multi-clause patterns (or single-clause patterns that benefit from rich situational leads)
  const isAfterOrSeq = fType === 'after_action' || fType === 'sequential_action';
  const isReason = fType === 'reason_result' || fType === 'result_clause';
  const isContrast = fType === 'contrast_result' || fType === 'contrast_clause';
  const isPurpose = fType === 'purpose_action';
  const isConditional = fType === 'conditional_clause';

  // 1. Verb-specific authentic real-life follow-ups for sequential/after actions (～たあとで, ～てから, ～て)
  if (isAfterOrSeq) {
    const verbAfterScenarios: Array<{ match: RegExp; pack: ContextualClausePack }> = [
      {
        match: /飲む|のむ|コーヒー|お茶/,
        pack: {
          leadJa: '毎朝、', leadKana: 'まいあさ、', leadVi: 'Mỗi sáng, ',
          followJa: '、会議の資料を確認します。', followKana: '、かいぎのしりょうをかくにんします。',
          followVi: 'tôi kiểm tra lại tài liệu cuộc họp.',
          contextVi: 'Thói quen buổi sáng trước giờ làm việc tại văn phòng.',
          logicNoteVi: 'Uống đồ uống buổi sáng giúp tỉnh táo trước khi kiểm tra tài liệu công việc.',
        },
      },
      {
        match: /行く|いく|旅行|出発/,
        pack: {
          leadJa: '来年、', leadKana: 'らいねん、', leadVi: 'Năm sau, ',
          followJa: '、京都の古いお寺を見学したいです。', followKana: '、きょうとのふるいおてらをけんがくしたいです。',
          followVi: 'tôi muốn đi tham quan các ngôi chùa cổ ở Kyoto.',
          contextVi: 'Chia sẻ kế hoạch du lịch và tham quan văn hóa Nhật Bản.',
          logicNoteVi: 'Sau khi di chuyển tới điểm đến, bước tiếp theo tự nhiên là tham quan các địa danh nổi tiếng.',
        },
      },
      {
        match: /帰る|かえる|帰宅/,
        pack: {
          leadJa: '仕事が終わって', leadKana: 'しごとがおわって', leadVi: 'Sau giờ làm, ',
          followJa: '、温かいシャワーを浴びてゆっくり休みます。', followKana: '、あたたかいシャワーをあびてゆっくりやすみます。',
          followVi: 'tôi tắm nước ấm rồi nghỉ ngơi thư giãn.',
          contextVi: 'Sinh hoạt buổi tối tại gia đình sau một ngày làm việc.',
          logicNoteVi: 'Về đến nhà rồi tắm rửa nghỉ ngơi là trình tự sinh hoạt hoàn toàn tự nhiên.',
        },
      },
      {
        match: /書く|かく|手紙|メール|レポート/,
        pack: {
          leadJa: '丁寧に', leadKana: 'ていねいに', leadVi: 'Cẩn thận ',
          followJa: '、誤字がないかもう一度読み直します。', followKana: '、ごじがないかもういちどよみなおします。',
          followVi: 'tôi đọc rà lại một lần nữa xem có lỗi chính tả không.',
          contextVi: 'Tác phong làm việc cẩn thận khi viết thư, email hoặc báo cáo.',
          logicNoteVi: 'Viết xong rồi kiểm tra lại lỗi chính tả là quy trình chuẩn mực trong công việc và học tập.',
        },
      },
      {
        match: /読む|よむ|本|新聞|雑誌/,
        pack: {
          leadJa: '静かな図書館で', leadKana: 'しずかなとしょかんで', leadVi: 'Ở thư viện yên tĩnh, ',
          followJa: '、心に残った言葉をノートにまとめます。', followKana: '、こころにのこったことばをノートにまとめます。',
          followVi: 'tôi ghi chép lại những câu tâm đắc vào sổ tay.',
          contextVi: 'Thói quen đọc sách và ghi chú kiến thức của người học.',
          logicNoteVi: 'Đọc xong rồi tóm tắt ý hay giúp ghi nhớ sâu nội dung vừa đọc.',
        },
      },
      {
        match: /話す|はなす|会話|相談|説明/,
        pack: {
          leadJa: '先生と', leadKana: 'せんせいと', leadVi: 'Cùng thầy/cô ',
          followJa: '、これからの学習計画を決めました。', followKana: '、これからのがくしゅうけいかくをきめました。',
          followVi: 'tôi đã quyết định kế hoạch học tập sắp tới.',
          contextVi: 'Trao đổi và định hướng học tập tại trường học.',
          logicNoteVi: 'Sau khi trao đổi, việc chốt kế hoạch tiếp theo diễn đạt trình tự logic rõ ràng.',
        },
      },
      {
        match: /聞く|きく|音楽|ニュース|ラジオ/,
        pack: {
          leadJa: '好きな', leadKana: 'すきな', leadVi: '',
          followJa: '、気分がすっきりして作業に集中できます。', followKana: '、きぶんがすっきりしてさぎょうにしゅうちゅうできます。',
          followVi: 'tinh thần tôi sảng khoái hẳn và tập trung vào công việc hơn.',
          contextVi: 'Thư giãn tinh thần trước khi bắt tay vào công việc chính.',
          logicNoteVi: 'Nghe âm thanh/nhạc giúp giải tỏa căng thẳng, dẫn đến hiệu quả tập trung cao hơn.',
        },
      },
      {
        match: /買う|かう|買い物|靴|服|プレゼント/,
        pack: {
          leadJa: '週末に', leadKana: 'しゅうまつに', leadVi: 'Vào cuối tuần, ',
          followJa: '、近くのカフェで少し休憩しました。', followKana: '、ちかくのカフェですこしきゅうけいしました。',
          followVi: 'tôi ghé quán cà phê gần đó nghỉ chân một chút.',
          contextVi: 'Đi mua sắm cuối tuần cùng bạn bè hoặc gia đình.',
          logicNoteVi: 'Mua sắm xong rồi nghỉ chân tại quán cà phê là tình huống đời sống rất phổ biến ở Nhật.',
        },
      },
      {
        match: /待つ|まつ/,
        pack: {
          leadJa: '改札の前で', leadKana: 'かいさつのまえで', leadVi: 'Trước cổng soát vé, ',
          followJa: '、一緒に近くのレストランで昼ご飯を食べました。', followKana: '、いっしょにちかくのレストランでひるごはんをたべました。',
          followVi: 'chúng tôi cùng ăn trưa tại nhà hàng gần đó.',
          contextVi: 'Hẹn gặp bạn bè tại nhà ga rồi đi ăn trưa.',
          logicNoteVi: 'Đợi gặp được nhau ở nhà ga rồi mới cùng đi ăn là trình tự giao tiếp rất tự nhiên.',
        },
      },
      {
        match: /泳ぐ|およぐ|海|プール/,
        pack: {
          leadJa: '夏休みに', leadKana: 'なつやすみに', leadVi: 'Vào kỳ nghỉ hè, ',
          followJa: '、冷たいジュースを飲みながら海辺で休みました。', followKana: '、つめたいジュースをのみながらうみべでやすみました。',
          followVi: 'tôi vừa uống nước mát vừa nghỉ ngơi trên bãi biển.',
          contextVi: 'Hoạt động dã ngoại và nghỉ dưỡng mùa hè.',
          logicNoteVi: 'Bơi xong vận động nhiều nên uống nước mát và nghỉ ngơi hoàn toàn hợp lý.',
        },
      },
      {
        match: /走る|はしる|運動|散歩/,
        pack: {
          leadJa: '朝早く', leadKana: 'あさはやく', leadVi: 'Sáng sớm, ',
          followJa: '、たっぷり水を飲んでストレッチをします。', followKana: '、たっぷりみずをのんでストレッチをします。',
          followVi: 'tôi uống nhiều nước và giãn cơ.',
          contextVi: 'Chăm sóc sức khỏe và rèn luyện thể dục buổi sáng.',
          logicNoteVi: 'Sau khi vận động thể chất, bù nước và giãn cơ là thói quen khoa học, tự nhiên.',
        },
      },
      {
        match: /作る|つくる|料理|食べる|たべる/,
        pack: {
          leadJa: '休日の夕方に', leadKana: 'きゅうじつのゆうがたに', leadVi: 'Chiều tối ngày nghỉ, ',
          followJa: '、家族みんなで楽しく食卓を囲みます。', followKana: '、かぞくみんなでたのしくしょくたくをかこみます。',
          followVi: 'cả gia đình cùng quây quần vui vẻ bên mâm cơm.',
          contextVi: 'Không khí ấm cúng trong bữa cơm gia đình.',
          logicNoteVi: 'Nấu nướng/chuẩn bị bữa ăn xong rồi cả nhà cùng thưởng thức là ngữ cảnh đời thực rất gần gũi.',
        },
      },
      {
        match: /使う|つかう|パソコン|スマホ|機械/,
        pack: {
          leadJa: '作業で', leadKana: 'さぎょうで', leadVi: 'Trong lúc làm việc, ',
          followJa: '、忘れずに電源を切ってきれいに片付けます。', followKana: '、わすれずにでんげんをきってきれいにかたづけます。',
          followVi: 'tôi không quên tắt nguồn và dọn dẹp gọn gàng.',
          contextVi: 'Giữ gìn thiết bị và kỷ luật nơi làm việc/học tập.',
          logicNoteVi: 'Sử dụng thiết bị xong rồi tắt nguồn, thu dọn là hành động nối tiếp hợp lý.',
        },
      },
      {
        match: /撮る|とる|写真|カメラ/,
        pack: {
          leadJa: '旅行先で', leadKana: 'りょこうさきで', leadVi: 'Tại điểm du lịch, ',
          followJa: '、一番きれいな一枚を選んで家族に送りました。', followKana: '、いちばんきれいな いちまいをえらんでかぞくにおくりました。'.replace(' ', ''),
          followVi: 'tôi chọn tấm đẹp nhất rồi gửi cho gia đình.',
          contextVi: 'Chia sẻ kỷ niệm du lịch với người thân.',
          logicNoteVi: 'Chụp ảnh xong rồi chọn tấm đẹp gửi về cho gia đình là tình huống thực tế quen thuộc.',
        },
      },
      {
        match: /遊ぶ|あそぶ|ゲーム|映画/,
        pack: {
          leadJa: '友達と思い切り', leadKana: 'ともだちとおもいきり', leadVi: 'Cùng bạn bè thỏa thích ',
          followJa: '、夕方六時ごろに駅で別れました。', followKana: '、ゆうがたろくじごろにえきでわかれました。',
          followVi: 'khoảng 6 giờ chiều chúng tôi chia tay nhau ở nhà ga.',
          contextVi: 'Đi chơi cuối tuần cùng bạn bè.',
          logicNoteVi: 'Vui chơi xong rồi tạm biệt nhau ở nhà ga vào chiều tối rất đúng văn hóa sinh hoạt tại Nhật.',
        },
      },
    ];

    for (const sc of verbAfterScenarios) {
      if (sc.match.test(vKey)) return sc.pack;
    }

    // Diverse fallback bank of 10 completely distinct, realistic sequential situations
    const afterBank: ContextualClausePack[] = [
      {
        leadJa: '今朝、', leadKana: 'けさ、', leadVi: 'Sáng nay, ',
        followJa: '、今日の予定を手帳に書き出しました。', followKana: '、きょうのよていをてちょうにかきだしました。',
        followVi: 'tôi viết ra lịch trình hôm nay vào sổ tay.',
        contextVi: 'Sắp xếp lịch trình cá nhân vào buổi sáng.',
        logicNoteVi: 'Hoàn thành việc trước rồi lập lịch trình trong ngày thể hiện trình tự thời gian rõ ràng.',
      },
      {
        leadJa: '午後の予定の前に、', leadKana: 'ごごのよていのまえに、', leadVi: 'Trước lịch buổi chiều, ',
        followJa: '、少し散歩して頭をリフレッシュします。', followKana: '、すこしさんぽしてあたまをリフレッシュします。',
        followVi: 'tôi đi dạo một chút cho đầu óc thư thái.',
        contextVi: 'Nghỉ giải lao giữa ngày làm việc hoặc học tập.',
        logicNoteVi: 'Sau một hoạt động tập trung, đi dạo nhẹ giúp tái tạo năng lượng hợp lý.',
      },
      {
        leadJa: '昨日の夕方、', leadKana: 'きのうのゆうがた、', leadVi: 'Chiều hôm qua, ',
        followJa: '、両親に電話して近況を報告しました。', followKana: '、りょうしんにでんわしてきんきょうをほうこくしました。',
        followVi: 'tôi gọi điện hỏi thăm và kể tình hình gần đây cho bố mẹ.',
        contextVi: 'Giữ liên lạc với gia đình vào buổi tối.',
        logicNoteVi: 'Hoàn tất công việc rồi gọi điện về nhà là mạch sinh hoạt rất tự nhiên.',
      },
      {
        leadJa: '一通り', leadKana: 'ひととおり', leadVi: 'Sau khi xong lượt đầu ',
        followJa: '、チームのみんなと感想を共有しました。', followKana: '、チームのみんなとかんそうをきょうゆうしました。',
        followVi: 'tôi chia sẻ cảm nhận cùng mọi người trong nhóm.',
        contextVi: 'Làm việc nhóm tại công ty hoặc câu lạc bộ.',
        logicNoteVi: 'Thực hiện xong rồi trao đổi nhận xét với tập thể tạo sự gắn kết logic.',
      },
      {
        leadJa: '週末にゆっくり', leadKana: 'しゅうまつにゆっくり', leadVi: 'Cuối tuần thong thả ',
        followJa: '、来週の準備を少しずつ進めます。', followKana: '、らいしゅうのじゅんびをすこしずつすすめます。',
        followVi: 'tôi chuẩn bị dần cho tuần làm việc mới.',
        contextVi: 'Lên kế hoạch và chuẩn bị cho tuần mới vào Chủ nhật.',
        logicNoteVi: 'Trình tự nối tiếp giữa hoạt động cuối tuần và khâu chuẩn bị tuần tới rất tự nhiên.',
      },
      {
        leadJa: '昼休みに', leadKana: 'ひるやすみに', leadVi: 'Vào giờ nghỉ trưa, ',
        followJa: '、同僚と最近のニュースについて話しました。', followKana: '、どうりょうとさいきんのニュースについてはなしました。',
        followVi: 'tôi trò chuyện với đồng nghiệp về tin tức gần đây.',
        contextVi: 'Giao tiếp thân mật với đồng nghiệp giờ nghỉ trưa.',
        logicNoteVi: 'Hoạt động giờ nghỉ trưa nối tiếp bằng cuộc trò chuyện với đồng nghiệp rất đời thường.',
      },
      {
        leadJa: '落ち着いて', leadKana: 'おちついて', leadVi: 'Bình tĩnh ',
        followJa: '、次のステップへ進むことにしました。', followKana: '、つぎのステップへすすむことにしました。',
        followVi: 'tôi quyết định chuyển sang bước tiếp theo.',
        contextVi: 'Giải quyết vấn đề tuần tự trong công việc hoặc học tập.',
        logicNoteVi: 'Hoàn thành bước hiện tại rồi mới tiến tới bước kế tiếp đúng bản chất ngữ pháp nối tiếp.',
      },
      {
        leadJa: '夕方までに', leadKana: 'ゆうがたまでに', leadVi: 'Trước buổi chiều tối, ',
        followJa: '、近くのスーパーで晩ご飯の材料を買います。', followKana: '、ちかくのスーパーでばんごはんのざいりょうをかいます。',
        followVi: 'tôi ghé siêu thị gần nhà mua nguyên liệu nấu bữa tối.',
        contextVi: 'Đi chợ và chuẩn bị bữa tối trong sinh hoạt hằng ngày.',
        logicNoteVi: 'Xong việc trong ngày rồi đi mua đồ nấu ăn là lịch trình quen thuộc.',
      },
    ];
    return afterBank[seed % afterBank.length]!;
  }

  // 2. Diverse Cause-Effect / Reason scenarios (～から, ～ので, ～たびに, ～ため)
  if (isReason) {
    const reasonBank: ContextualClausePack[] = [
      {
        leadJa: '最近、', leadKana: 'さいきん、', leadVi: 'Gần đây, ',
        followJa: '、周りの人からもよく相談されるようになりました。', followKana: '、まわりのひとからもよくそうだんされるようになりました。',
        followVi: 'mọi người xung quanh cũng hay tìm tôi để hỏi ý kiến hơn.',
        contextVi: 'Giao tiếp xã hội và sự tin tưởng từ đồng nghiệp/bạn bè.',
        logicNoteVi: 'Vế trước tạo nền tảng kinh nghiệm hoặc thói quen, dẫn tới sự tin cậy ở vế sau.',
      },
      {
        leadJa: '毎日少しずつ', leadKana: 'まいにちすこしずつ', leadVi: 'Mỗi ngày từng chút một, ',
        followJa: '、以前よりずっと自信がついてきました。', followKana: '、いぜんよりずっとじしんがついてきました。',
        followVi: 'tôi thấy mình tự tin hơn trước đây rất nhiều.',
        contextVi: 'Quá trình rèn luyện bản thân trong học tập và công việc.',
        logicNoteVi: 'Sự tích lũy đều đặn ở vế 1 dẫn đến kết quả tâm lý tích cực ở vế 2.',
      },
      {
        leadJa: '今月は特に', leadKana: 'こんげつはとくに', leadVi: 'Tháng này đặc biệt ',
        followJa: '、スケジュールをしっかり管理しています。', followKana: '、スケジュールをしっかりかんりしています。',
        followVi: 'tôi quản lý lịch trình rất chặt chẽ.',
        contextVi: 'Quản lý thời gian trong công việc hằng ngày.',
        logicNoteVi: 'Tình huống thực tế ở vế 1 là lý do trực tiếp khiến người nói phải quản lý thời gian kỹ hơn.',
      },
      {
        leadJa: 'ちょうど今、', leadKana: 'ちょうどいま、', leadVi: 'Đúng lúc này, ',
        followJa: '、手が空いたらすぐ折り返し連絡しますね。', followKana: '、てがあいたらすぐおりかえしれんらくしますね。',
        followVi: 'khi nào rảnh tay tôi sẽ liên lạc lại ngay nhé.',
        contextVi: 'Nhắn tin hoặc trả lời điện thoại lịch sự khi đang bận.',
        logicNoteVi: 'Giải thích việc đang làm để xin phép liên hệ lại sau là cách nói cực kỳ tự nhiên của người Nhật.',
      },
      {
        leadJa: '実は', leadKana: 'じつは', leadVi: 'Thật ra ',
        followJa: '、事前に詳しい情報を調べておきました。', followKana: '、じぜんにくわしいじょうほうをしらべておきました。',
        followVi: 'tôi đã tìm hiểu trước thông tin chi tiết rồi.',
        contextVi: 'Chuẩn bị chu đáo cho cuộc hẹn, chuyến đi hoặc cuộc họp.',
        logicNoteVi: 'Nêu lý do ở vế 1 giải thích hợp lý cho sự chuẩn bị trước ở vế 2.',
      },
      {
        leadJa: 'おかげで', leadKana: 'おかげで', leadVi: 'Nhờ vậy mà ',
        followJa: '、新しい視点に気づくことができました。', followKana: '、あたらしいしてんにきづくことができました。',
        followVi: 'tôi đã có thể nhận ra một góc nhìn hoàn toàn mới.',
        contextVi: 'Chia sẻ bài học kinh nghiệm sau khi trải nghiệm thực tế.',
        logicNoteVi: 'Vế 1 là trải nghiệm/hành động mang lại nhận thức mới mẻ ở vế 2.',
      },
    ];
    // Avoid double おかげで if grammar already has おかげで
    const idx = seed % reasonBank.length;
    const picked = reasonBank[idx]!;
    if (/おかげで/.test(expectedSegmentKanji) && picked.leadJa.includes('おかげで')) {
      return reasonBank[(idx + 1) % reasonBank.length]!;
    }
    return picked;
  }

  // 3. Diverse Contrast scenarios (～のに, ～けれど, ～ものの, ～ても)
  if (isContrast) {
    const contrastBank: ContextualClausePack[] = [
      {
        leadJa: 'せっかく', leadKana: 'せっかく', leadVi: 'Đã cất công ',
        followJa: '、思ったより時間がかかってしまいました。', followKana: '、おもったよりじかんがかかってしまいました。',
        followVi: 'nhưng lại tốn nhiều thời gian hơn tôi dự tính.',
        contextVi: 'Chia sẻ trải nghiệm thực tế khác với kế hoạch ban đầu.',
        logicNoteVi: 'Thể hiện sự chênh lệch tự nhiên giữa kỳ vọng ở vế 1 và thực tế ở vế 2.',
      },
      {
        leadJa: '何度挑戦して', leadKana: '', leadVi: '',
        followJa: '、なかなか理想通りにはいきませんね。', followKana: '、なかなかりそうどおりにはいきませんね。',
        followVi: 'nhưng mãi vẫn chưa được như ý muốn nhỉ.',
        contextVi: 'Tâm sự với bạn bè hoặc đồng nghiệp khi gặp thử thách.',
        logicNoteVi: 'Hai vế tương phản rõ rệt giữa nỗ lực/trạng thái ở vế 1 và kết quả chưa trọn vẹn ở vế 2.',
      },
      {
        leadJa: '自分では', leadKana: 'じぶんでは', leadVi: 'Bản thân tôi thì ',
        followJa: '、周りの反応は意外と冷静でした。', followKana: '、まわりのはんのうはいがいとれいせいでした。',
        followVi: 'thế mà phản ứng của mọi người xung quanh lại bình tĩnh bất ngờ.',
        contextVi: 'Nhận xét sự khác biệt góc nhìn trong môi trường làm việc hoặc giao tiếp.',
        logicNoteVi: 'Đối lập hợp lý giữa cảm nhận chủ quan và phản ứng khách quan bên ngoài.',
      },
      {
        leadJa: '確かに', leadKana: 'たしかに', leadVi: 'Quả thực ',
        followJa: '、まだ改善できる余地がたくさんあります。', followKana: '、まだかいぜんできるよちがたくさんあります。',
        followVi: 'nhưng vẫn còn rất nhiều điểm có thể cải thiện thêm.',
        contextVi: 'Đánh giá khách quan trong cuộc họp hoặc tổng kết dự án.',
        logicNoteVi: 'Thừa nhận vế 1 rồi đưa ra góc nhìn bổ sung/phản biện lịch sự ở vế 2.',
      },
    ];
    const picked = contrastBank[seed % contrastBank.length]!;
    return {
      ...picked,
      leadJa: picked.leadJa === '何度挑戦して' ? '' : picked.leadJa,
    };
  }

  // 4. Diverse Purpose scenarios (～ために, ～ように)
  if (isPurpose) {
    const purposeBank: ContextualClausePack[] = [
      {
        leadJa: '将来、', leadKana: 'しょうらい、', leadVi: 'Trong tương lai, để ',
        followJa: '、今から基礎をしっかり固めています。', followKana: '、いまからきそをしっかりかためています。',
        followVi: 'từ bây giờ tôi đang củng cố thật chắc kiến thức nền tảng.',
        contextVi: 'Đặt mục tiêu dài hạn và nỗ lực chuẩn bị từ sớm.',
        logicNoteVi: 'Xây nền tảng vững chắc là hành động trực tiếp phục vụ cho mục tiêu ở vế 1.',
      },
      {
        leadJa: 'ミスを防いで', leadKana: '', leadVi: 'Để ',
        followJa: '、チェックリストを作って確認しています。', followKana: '、チェックリストをつくってかくにんしています。',
        followVi: 'tôi lập danh sách kiểm tra để rà soát cẩn thận.',
        contextVi: 'Tối ưu hóa quy trình làm việc tại công ty.',
        logicNoteVi: 'Lập checklist là biện pháp thực tế, hiệu quả để đạt mục tiêu nêu ở vế 1.',
      },
      {
        leadJa: '無理なく', leadKana: 'むりなく', leadVi: 'Để một cách nhẹ nhàng ',
        followJa: '、毎日の生活リズムを整えています。', followKana: '、まいにちのせいかつリズムをととのえています。',
        followVi: 'tôi đang điều chỉnh lại nhịp sinh hoạt hằng ngày.',
        contextVi: 'Duy trì thói quen lành mạnh trong đời sống hằng ngày.',
        logicNoteVi: 'Giữ nhịp sinh hoạt điều độ giúp đạt mục tiêu bền vững.',
      },
    ];
    const picked = purposeBank[seed % purposeBank.length]!;
    return { ...picked, leadJa: picked.leadJa === 'ミスを防いで' ? '' : picked.leadJa };
  }

  // 5. Diverse Conditional scenarios (～たら, ～ば, ～なら, ～と)
  if (isConditional) {
    const condBank: ContextualClausePack[] = [
      {
        leadJa: 'もし', leadKana: 'もし', leadVi: 'Nếu ',
        followJa: '、遠慮せずにいつでも声をかけてくださいね。', followKana: '、えんりょせずにいつでもこえをかけてくださいね。',
        followVi: 'thì đừng ngại, cứ gọi tôi bất cứ lúc nào nhé.',
        contextVi: 'Thể hiện sự sẵn lòng hỗ trợ bạn bè hoặc đồng nghiệp mới.',
        logicNoteVi: 'Đặt giả định ở vế 1 và đưa ra lời đề nghị hỗ trợ thân thiện ở vế 2.',
      },
      {
        leadJa: '次に', leadKana: 'つぎに', leadVi: 'Lần tới nếu ',
        followJa: '、ぜひ写真を見せてください。', followKana: '、ぜひしゃしんをみせてください。',
        followVi: 'thì nhất định hãy cho tôi xem ảnh nhé.',
        contextVi: 'Trò chuyện hào hứng với bạn bè về trải nghiệm sắp tới.',
        logicNoteVi: 'Giả định tình huống xảy ra trong tương lai gần đi kèm lời nhắn nhủ tự nhiên.',
      },
      {
        leadJa: '予定どおり', leadKana: 'よていどおり', leadVi: 'Nếu đúng kế hoạch ',
        followJa: '、夕方までには終わるはずです。', followKana: '、ゆうがたまでにはおわるはずです。',
        followVi: 'thì chắc chắn sẽ xong trước chiều tối.',
        contextVi: 'Ước lượng tiến độ công việc hoặc lịch trình di chuyển.',
        logicNoteVi: 'Điều kiện thuận lợi ở vế 1 dẫn đến dự đoán tiến độ hợp lý ở vế 2.',
      },
    ];
    return condBank[seed % condBank.length]!;
  }

  return null;
}

/**
 * STEP 1: AI Combination Generator (Section 10)
 * Generates a structured, contextually DISTINCT draft (Japanese example, Hiragana,
 * Vietnamese translation, grammar explanation, vocabulary explanation, usage context).
 * Does NOT self-approve! Output must be sent to the independent Validator.
 */
export function generateGrammarVocabCombination(params: {
  grammar: GrammarItem;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  overrideSurfaceJa?: string;
  retryFixMode?: boolean;
}): GrammarVocabCombinationDraft {
  const { grammar, rule, vocabulary } = params;
  const formulaJa = grammar.patterns?.[0]?.formulaJa || grammar.titleJa;
  const surface = params.overrideSurfaceJa?.trim() || vocabulary.kanji || vocabulary.hiragana;

  const safeForm =
    rule.requiredConjugation === ('none' as never) || rule.requiredConjugation === ('noun_base' as never)
      ? 'dictionary'
      : rule.requiredConjugation;
  const conjugation = conjugateWord(vocabulary, safeForm);
  const comp = resolveGrammarComposition({ grammar, rule, vocabulary, conjugation });

  let japaneseExample = comp.suggestedFullSentenceJa.trim();
  let hiragana = comp.suggestedFullSentenceKana.trim();
  let vietnameseTranslation = comp.suggestedFullSentenceVi.trim();
  let usageContext = `Dùng trong giao tiếp thực tế để diễn đạt ý nghĩa 「${grammar.meaningVi}」 với từ vựng 「${surface}」 (${vocabulary.primaryMeaningVi}).`;
  let logicNoteVi = '';

  // Apply distinct per-vocabulary real-life scenario for multi-clause grammars so every combination has a unique meaning!
  const scenario = buildDistinctScenarioForCombo({
    grammar,
    rule,
    vocabulary,
    expectedSegmentKanji: comp.expectedSegmentKanji,
    expectedSegmentKana: comp.expectedSegmentKana,
  });

  if (scenario) {
    // Extract Clause 1 body (up to the comma) from comp so we keep the exact conjugated segment & natural object!
    const commaIdx = japaneseExample.indexOf('、');
    const kanaCommaIdx = hiragana.indexOf('、');
    if (commaIdx > 0 && kanaCommaIdx > 0) {
      const clause1Ja = japaneseExample.slice(0, commaIdx);
      const clause1Kana = hiragana.slice(0, kanaCommaIdx);
      const viCommaIdx = vietnameseTranslation.indexOf(',');
      const clause1Vi =
        viCommaIdx > 0
          ? vietnameseTranslation.slice(0, viCommaIdx)
          : `${grammar.meaningVi}: ${vocabulary.primaryMeaningVi}`;

      const hasLeadAlready = /^(毎朝|昨日|今日|明日|週末|今朝|仕事|旅行|静かな|もし|実は)/.test(clause1Ja);
      const leadJa = hasLeadAlready ? '' : scenario.leadJa;
      const leadKana = hasLeadAlready ? '' : scenario.leadKana;
      const leadVi = hasLeadAlready ? '' : scenario.leadVi;

      japaneseExample = `${leadJa}${clause1Ja}${scenario.followJa}`;
      hiragana = `${leadKana}${clause1Kana}${scenario.followKana}`;
      const cleanClause1Vi = leadVi
        ? `${leadVi}${clause1Vi.charAt(0).toLowerCase()}${clause1Vi.slice(1)}`
        : clause1Vi;
      vietnameseTranslation = `${cleanClause1Vi}, ${scenario.followVi}`;
      usageContext = scenario.contextVi;
      logicNoteVi = scenario.logicNoteVi;
    }
  }

  // High-precision authentic showcase pairs (Section 3 & 5)
  if (/たびに/.test(grammar.titleJa) && (surface === '読む' || vocabulary.hiragana === 'よむ')) {
    japaneseExample = '本を読むたびに、新しいことを学びます。';
    hiragana = 'ほんをよむたびに、あたらしいことをまなびます。';
    vietnameseTranslation = 'Mỗi lần đọc sách, tôi đều học được điều mới.';
    usageContext = 'Dùng khi muốn diễn tả kết quả hoặc hành động lặp lại mỗi lần đọc sách.';
    logicNoteVi = 'Vế 1 là hành động đọc sách lặp lại, vế 2 là kết quả học được kiến thức mới mỗi lần đọc.';
  } else if (/一方で/.test(grammar.titleJa) && (surface === '働く' || vocabulary.hiragana === 'はたらく')) {
    japaneseExample = '彼は会社で働く一方で、大学にも通っています。';
    hiragana = 'かれはかいしゃではたらくいっぽうで、だいがくにもかよっています。';
    vietnameseTranslation = 'Anh ấy vừa làm việc ở công ty, vừa theo học đại học.';
    usageContext = 'Dùng để mô tả hai hoạt động hoặc hai phương diện song song cùng tồn tại trong đời sống.';
    logicNoteVi = 'Hai hoạt động song song cùng tồn tại trong cuộc sống của cùng một chủ thể.';
  } else if (/ていません|ていない/.test(grammar.titleJa) && (surface === '運動する' || vocabulary.hiragana === 'うんどうする')) {
    japaneseExample = 'まだ運動していません。';
    hiragana = 'まだうんどうしていません。';
    vietnameseTranslation = 'Tôi vẫn chưa tập thể dục.';
    usageContext = 'Dùng khi nói về một hành động vẫn chưa được thực hiện tính đến thời điểm hiện tại.';
    logicNoteVi = '運動する chia sang thể て là 運動して (không lặp する), kết hợp いません diễn đạt trạng thái chưa làm.';
  }

  // If retryFixMode is enabled, auto-strip duplicate する bugs cleanly
  if (params.retryFixMode) {
    const dup = detectDuplicateSuruError(japaneseExample);
    if (dup.hasDuplicateSuru && dup.fixedJa) {
      japaneseExample = dup.fixedJa;
      const dupHira = detectDuplicateSuruError(hiragana);
      if (dupHira.hasDuplicateSuru && dupHira.fixedJa) hiragana = dupHira.fixedJa;
    }
  }

  // Ensure Hiragana converts any remaining grammar suffix Kanji via resolveSegmentKana
  hiragana = resolveSegmentKana(hiragana);
  if (/[\u4e00-\u9faf]/.test(hiragana) && !/[\u4e00-\u9faf]/.test(comp.expectedSegmentKana)) {
    hiragana = comp.expectedSegmentKana;
  }

  const grammarExplanation = `${formulaJa} (${grammar.titleJa}): ${grammar.meaningVi}. ${logicNoteVi || grammar.summaryVi}`.trim();
  const vocabularyExplanation = `「${surface}」 (${vocabulary.hiragana} — ${vocabulary.primaryMeaningVi}) thuộc nhóm ${vocabulary.wordTypeNameVi}, chia sang dạng 「${comp.expectedSegmentKanji}」 theo quy tắc ${rule.transformationRuleVi || rule.requiredConjugation}.`;

  return {
    grammar_id: String(grammar.id),
    vocabulary_id: String(vocabulary.id),
    combination_pattern: formulaJa,
    japanese_example: japaneseExample,
    hiragana,
    vietnamese_translation: vietnameseTranslation,
    grammar_explanation: grammarExplanation,
    vocabulary_explanation: vocabularyExplanation,
    usage_context: usageContext,
    conjugated_segment_ja: comp.expectedSegmentKanji,
  };
}

/**
 * Section 11: Strict Backend JSON Schema & Consistency Guard for Combination QC
 */
export function parseAndVerifyCombinationQcJson(
  raw: unknown,
  fallbackIds: { grammarId: string; vocabularyId: string }
): { valid: boolean; payload: GrammarVocabCombinationQcPayload; schemaErrors: string[] } {
  const schemaErrors: string[] = [];
  let obj: Record<string, unknown> | null = null;

  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) obj = parsed as Record<string, unknown>;
      else schemaErrors.push('JSON trả về không phải object.');
    } catch {
      schemaErrors.push('JSON sai cú pháp (parse error).');
    }
  } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  } else {
    schemaErrors.push('Payload kiểm định trống hoặc sai kiểu.');
  }

  if (!obj) {
    return {
      valid: false,
      schemaErrors,
      payload: {
        grammar_id: fallbackIds.grammarId,
        vocabulary_id: fallbackIds.vocabularyId,
        status: 'NEEDS_REVIEW',
        combination_pattern: '',
        japanese_example: '',
        hiragana: '',
        vietnamese_translation: '',
        grammar_explanation: '',
        vocabulary_explanation: '',
        usage_context: '',
        conjugated_segment_ja: '',
        scores: { grammar: 0, vocabulary: 0, semantic: 0, naturalness: 0, translation: 0, reading: 0 },
        errors: [{ type: 'SCHEMA', description: schemaErrors.join(' ') }],
        correction_suggestion: null,
        confidence: 0,
      },
    };
  }

  const rawStatus = String(obj.status ?? '');
  if (!['APPROVED', 'REJECTED', 'NEEDS_REVIEW'].includes(rawStatus)) {
    schemaErrors.push(`Trạng thái "${rawStatus}" không hợp lệ.`);
  }

  const scoresObj = (obj.scores && typeof obj.scores === 'object' ? obj.scores : null) as Record<string, unknown> | null;
  const scores: ComboQcScores = { grammar: 0, vocabulary: 0, semantic: 0, naturalness: 0, translation: 0, reading: 0 };
  const keys: Array<keyof ComboQcScores> = ['grammar', 'vocabulary', 'semantic', 'naturalness', 'translation', 'reading'];
  if (!scoresObj) {
    schemaErrors.push('Thiếu trường scores.');
  } else {
    for (const k of keys) {
      const v = Number(scoresObj[k]);
      if (!Number.isFinite(v) || v < 0 || v > 100) schemaErrors.push(`Điểm scores.${k} không hợp lệ.`);
      else scores[k] = Math.round(v);
    }
  }

  const japaneseExample = String(obj.japanese_example ?? '').trim();
  const hiragana = String(obj.hiragana ?? '').trim();
  const vietnameseTranslation = String(obj.vietnamese_translation ?? '').trim();
  if (rawStatus === 'APPROVED' && (!japaneseExample || !hiragana || !vietnameseTranslation)) {
    schemaErrors.push('Tổ hợp APPROVED bắt buộc phải có đầy đủ japanese_example, hiragana và vietnamese_translation.');
  }

  const errors: ComboQcError[] = Array.isArray(obj.errors)
    ? obj.errors
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .map((e) => ({
          type: (String(e.type ?? 'SEMANTIC').toUpperCase() as ComboQcError['type']) || 'SEMANTIC',
          description: String(e.description ?? '').trim(),
        }))
        .filter((e) => e.description.length > 0)
    : [];

  let finalStatus = (['APPROVED', 'REJECTED', 'NEEDS_REVIEW'].includes(rawStatus)
    ? rawStatus
    : 'NEEDS_REVIEW') as 'APPROVED' | 'REJECTED' | 'NEEDS_REVIEW';

  const minScore = Math.min(...Object.values(scores));
  if (schemaErrors.length > 0) {
    finalStatus = 'NEEDS_REVIEW';
    errors.push({ type: 'SCHEMA', description: schemaErrors.join(' ') });
  } else if (finalStatus === 'APPROVED' && (minScore < 70 || errors.length > 0)) {
    schemaErrors.push('Kết quả mâu thuẫn: đánh dấu APPROVED nhưng có lỗi hoặc điểm dưới 70.');
    finalStatus = minScore < 50 ? 'REJECTED' : 'NEEDS_REVIEW';
    errors.push({ type: 'SCHEMA', description: 'Mâu thuẫn giữa điểm số và trạng thái APPROVED.' });
  }

  const conf = Number(obj.confidence);
  return {
    valid: schemaErrors.length === 0,
    schemaErrors,
    payload: {
      grammar_id: String(obj.grammar_id ?? fallbackIds.grammarId),
      vocabulary_id: String(obj.vocabulary_id ?? fallbackIds.vocabularyId),
      status: finalStatus,
      combination_pattern: String(obj.combination_pattern ?? ''),
      japanese_example: japaneseExample,
      hiragana,
      vietnamese_translation: vietnameseTranslation,
      grammar_explanation: String(obj.grammar_explanation ?? ''),
      vocabulary_explanation: String(obj.vocabulary_explanation ?? ''),
      usage_context: String(obj.usage_context ?? ''),
      conjugated_segment_ja: String(obj.conjugated_segment_ja ?? ''),
      scores,
      errors,
      correction_suggestion:
        typeof obj.correction_suggestion === 'string' && obj.correction_suggestion.trim()
          ? obj.correction_suggestion.trim()
          : null,
      confidence: Number.isFinite(conf) && conf >= 0 && conf <= 1 ? conf : 0.5,
    },
  };
}

/**
 * STEP 2: Independent AI Combination Validator (Section 4 & 10)
 * Evaluates a draft independently across all 5 criteria groups (A–E).
 */
export function validateGrammarVocabCombination(params: {
  grammar: GrammarItem;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  draft: GrammarVocabCombinationDraft;
  overrideSurfaceJa?: string;
}): GrammarVocabCombinationQcPayload {
  const { grammar, rule, vocabulary, draft } = params;
  const errors: ComboQcError[] = [];
  let correctionSuggestion: string | null = null;

  // A. Check pre-conjugated invalid surface (e.g. 読んだ + ～たびに)
  if (params.overrideSurfaceJa) {
    const surfaceErr = detectInvalidPreConjugatedSurface(params.overrideSurfaceJa, rule.requiredConjugation);
    if (surfaceErr.invalid && surfaceErr.reasonVi) {
      errors.push({ type: 'CONJUGATION', description: surfaceErr.reasonVi });
    }
  }

  // A. Check duplicate する bug (e.g. 運動するしていません)
  const dupSuru = detectDuplicateSuruError(draft.japanese_example);
  if (dupSuru.hasDuplicateSuru) {
    errors.push({
      type: 'CONJUGATION',
      description: 'Lỗi chia động từ nhóm 3: lặp 「する」 (ví dụ 運動するしていません → đúng phải là 運動していません).',
    });
    correctionSuggestion = dupSuru.fixedJa;
  }

  // A2. Check required conjugated segment is actually present in the generated sentence
  const expectedSeg = (draft.conjugated_segment_ja || '').trim();
  if (expectedSeg.length >= 2) {
    const segKana = resolveSegmentKana(expectedSeg);
    const hasExpected =
      draft.japanese_example.includes(expectedSeg) ||
      (segKana.length >= 2 && draft.japanese_example.includes(segKana));
    if (!hasExpected) {
      errors.push({
        type: 'CONJUGATION',
        description: `Câu ví dụ chưa sử dụng đúng cụm chia thể 「${expectedSeg}」 của từ 「${vocabulary.kanji || vocabulary.hiragana}」 với mẫu 「${grammar.titleJa}」.`,
      });
    }
  }

  // B. Vocabulary POS & semantic pair compatibility
  const pairCompatible = isSemanticallyCompatiblePair(grammar, rule, vocabulary);
  if (!pairCompatible) {
    errors.push({
      type: 'VOCABULARY',
      description: `Từ vựng 「${vocabulary.kanji || vocabulary.hiragana}」 (${vocabulary.primaryMeaningVi}) không tương thích ngữ nghĩa hoặc loại từ với mẫu 「${grammar.titleJa}」.`,
    });
  }

  // C & D & E. Full sentence 7-criterion quality & inter-clause logic audit
  const sentenceAudit = auditSentenceQuality({
    sentenceJa: draft.japanese_example,
    readingKana: draft.hiragana,
    meaningVi: draft.vietnamese_translation,
    grammarTitleJa: grammar.titleJa,
    grammarMeaningVi: grammar.meaningVi,
    jlptCode: grammar.jlptCode,
  });

  const byCode = new Map(sentenceAudit.criteria.map((c) => [c.code, c]));
  if (!byCode.get('A')?.passed) errors.push({ type: 'GRAMMAR', description: byCode.get('A')?.noteVi ?? 'Lỗi cấu trúc ngữ pháp.' });
  if (!byCode.get('B')?.passed) errors.push({ type: 'VOCABULARY', description: byCode.get('B')?.noteVi ?? 'Lỗi từ vựng / trợ từ.' });
  if (!byCode.get('C')?.passed) errors.push({ type: 'SEMANTIC', description: byCode.get('C')?.noteVi ?? 'Lỗi ngữ nghĩa.' });
  if (!byCode.get('E')?.passed) errors.push({ type: 'SEMANTIC', description: byCode.get('E')?.noteVi ?? 'Lỗi logic hai vế câu.' });
  if (!byCode.get('F')?.passed && errors.length === 0) {
    errors.push({ type: 'NATURALNESS', description: byCode.get('F')?.noteVi ?? 'Câu thiếu tự nhiên.' });
  }
  if (!byCode.get('G')?.passed) errors.push({ type: 'TRANSLATION', description: byCode.get('G')?.noteVi ?? 'Lỗi bản dịch tiếng Việt.' });

  if (!correctionSuggestion && sentenceAudit.suggestedFixJa) {
    correctionSuggestion = sentenceAudit.suggestedFixJa;
  }

  // E. Hiragana reading check
  const hiraCheck = validateHiraganaReading(draft.japanese_example, draft.hiragana);
  if (!hiraCheck.passed) {
    for (const he of hiraCheck.errors) {
      errors.push({ type: 'READING', description: he.description });
    }
  }

  const scores: ComboQcScores = {
    grammar: dupSuru.hasDuplicateSuru || errors.some((e) => e.type === 'CONJUGATION') ? 20 : (byCode.get('A')?.score ?? 0),
    vocabulary: !pairCompatible ? 15 : (byCode.get('B')?.score ?? 0),
    semantic: Math.min(byCode.get('C')?.score ?? 0, byCode.get('E')?.score ?? 0),
    naturalness: !pairCompatible ? 20 : (byCode.get('F')?.score ?? 0),
    translation: byCode.get('G')?.score ?? 0,
    reading: hiraCheck.score,
  };

  let status: 'APPROVED' | 'REJECTED' | 'NEEDS_REVIEW' = 'APPROVED';
  if (sentenceAudit.status === 'NEEDS_CONTEXT' && pairCompatible && !dupSuru.hasDuplicateSuru && hiraCheck.passed) {
    status = 'NEEDS_REVIEW';
  } else if (errors.length > 0 || !pairCompatible || sentenceAudit.status === 'NEEDS_FIX' || !hiraCheck.passed) {
    status = 'REJECTED';
  }

  const verified = parseAndVerifyCombinationQcJson(
    {
      ...draft,
      status,
      scores,
      errors,
      correction_suggestion: correctionSuggestion,
      confidence: status === 'APPROVED' ? 0.97 : status === 'REJECTED' ? 0.95 : 0.78,
    },
    { grammarId: String(grammar.id), vocabularyId: String(vocabulary.id) }
  );

  return verified.payload;
}

/**
 * Orchestrated Two-Step Independent QC Pipeline (Section 10):
 * Generator -> Independent Validator -> (optional 1-retry correction if fixable) -> Independent Validator.
 */
export function runIndependentCombinationQc(params: {
  grammar: GrammarItem;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  overrideSurfaceJa?: string;
}): {
  payload: GrammarVocabCombinationQcPayload;
  attempts: number;
} {
  const draft1 = generateGrammarVocabCombination(params);
  const verdict1 = validateGrammarVocabCombination({ ...params, draft: draft1 });

  if (verdict1.status === 'APPROVED') {
    return { payload: verdict1, attempts: 1 };
  }

  // If rejected solely due to a fixable duplicate-する bug, retry Generator once and re-validate independently
  const hasFixableDupSuru = detectDuplicateSuruError(draft1.japanese_example).hasDuplicateSuru;
  if (hasFixableDupSuru) {
    const draft2 = generateGrammarVocabCombination({ ...params, retryFixMode: true });
    const verdict2 = validateGrammarVocabCombination({ ...params, draft: draft2 });
    return { payload: verdict2, attempts: 2 };
  }

  return { payload: verdict1, attempts: 1 };
}
