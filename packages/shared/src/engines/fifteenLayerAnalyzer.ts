import type {
  FifteenLayerAnalysisResult,
  FiveStateVerdict,
  GrammarCompatibilityRule,
  GrammarItem,
  GrammarStructuredRuleProfile,
  LayerCheckItem,
  VocabularyItem,
} from '../types/index.js';
import {
  buildGrammarPosPrefixLabel,
  classifyNounSemanticDomains,
  classifyVerbSemanticClasses,
  inferRequiredNounDomainsFromLesson,
  inferSocialRegister,
  isRealCombinableNoun,
  isSemanticallyCompatiblePair,
} from './grammarComposition.js';
import { katakanaToHiragana } from './kanaRomaji.js';

export const FIFTEEN_LAYER_RULE_VERSION = 'v1.0.0';

const INANIMATE_SUBJECT_COGNITION_RE =
  /(机|つくえ|椅子|いす|本|ほん|車|くるま|鞄|かばん|傘|かさ|窓|まど|ドア|壁|かべ|鉛筆|えんぴつ|パソコン|石|いし)(は|が)[^。]{0,12}(分かります|わかります|分かる|わかる|知っています|しっています|思います|おもいます|考えます|かんがえます|食べたい|飲みたい|好きです|上手です|下手です|勉強します|話します)/;

const PERSONIFICATION_CONDITIONAL_RE =
  /(風|かぜ|花|はな|海|うみ|空|そら|星|ほし|月|つき|山|やま|森|もり|木|き|川|かわ|雨|あめ|雪|ゆき)(が|は)[^。]{0,8}(歌|うた|笑|わら|泣|な|怒|おこ|囁|ささや|踊|おど|話|はな|眠|ねむ)/;

const OBJECT_VERB_MISMATCH_RE =
  /(水|みず|お茶|おちゃ|こーひー|じゅーす|お酒|おさけ|びーる|牛乳|ぎゅうにゅう|紅茶|こうちゃ|本|ほん|机|つくえ|車|くるま|靴|くつ|服|ふく|石|いし|電話|でんわ|ぱそこん|傘|かさ|時計|とけい|鉛筆|えんぴつ|家|いえ|学校|がっこう|駅|えき|仕事|しごと|勉強|べんきょう)を(食|た)べ|(本|ほん|机|つくえ|車|くるま|猫|ねこ|犬|いぬ|靴|くつ|服|ふく|石|いし|電話|でんわ|ぱそこん|傘|かさ|時計|とけい|鉛筆|えんぴつ|家|いえ|学校|がっこう|駅|えき)を(飲|の)(む|み|ん|ま|め|も)|(水|みず|お茶|おちゃ|こーひー|ご飯|ごはん|机|つくえ|車|くるま|靴|くつ|りんご)を(読|よ)(む|み|ん|ま|め|も)/;

const BAD_POS_IN_NOUN_SLOT_RE =
  /^(いいえ|あの|はい|ええ|ありがとう|こんにちは|おはよう|さようなら|いただきます|ごめんなさい|どうぞ|もしもし|ああ)(を|は|が|に|で|へ|と|も)/;

const BAD_MORPHOLOGY_RE =
  /(ないければ|いすぎる|いくない|いくて|いかったら|いだけど|飲むだけど|食べるだけど|ないません|くないくない|させるていただけませんか|行いた|行いて|あらない|しずに|しざるを得ない|ますたい|ますながら|ますすぎ|食べった|飲んだた)/;

const BAD_PARTICLE_RE =
  /(がが|をを|にに|でで|へへ|のの|とと|にを|はに)|(仕事|授業|食事|会議|試験|旅行)(あとで|後で|前に|まえに|せいで|おかげで|ために)|(静か|元気|有名|便利|親切|きれい|綺麗|好き|嫌い|上手|下手)(ので|のに|くせに)|だ(ので|のに|くせに|わりに|ばかりに|ために|はず|かもしれ|べき)/;

const BAD_CONTEXT_SHOPPING_RE =
  /(仕事|しごと|運動|うんどう|勉強|べんきょう|会議|かいぎ|授業|じゅぎょう)をください|(机|つくえ|椅子|いす|傘|かさ|駅|えき|池|いけ)が(上手|下手|じょうず|へた)|(運動|うんどう|仕事|しごと|勉強|べんきょう)にある/;

const BAD_KEIGO_SELF_SONKEI_RE =
  /(私|わたし|僕|ぼく)(は|が)[^。]{0,12}(お[^。]{1,6}にな(る|り)|いらっしゃ|おっしゃ|なさ(る|い)|召し上が|めしあが|ご覧にな|ごらんにな)/;

const BAD_KEIGO_SUPERIOR_KENJOU_RE =
  /(先生|せんせい|社長|しゃちょう|部長|ぶちょう|お客様|おきゃくさま)(は|が)[^。]{0,12}(お[^。]{1,6}しま|いたしま|参りま|まいりま|拝見|はいけん|申し上げ|もうしあげ|伺いま|うかがいま)/;

const BAD_TEMPORAL_RE =
  /(昨日|きのう|先週|せんしゅう|去年|きょねん)[^。]{0,12}(行きます|食べます|飲みます|買います|見ます|します|来ます|帰ります)(。|$)|(明日|あした|来週|らいしゅう|来年|らいねん)[^。]{0,12}(行きました|食べました|飲みました|買いました|見ました|しました|来ました|帰りました)(。|$)|(食べた|飲んだ|行った|寝た|勉強した)(前に|まえに)|(食べる|飲む|行く|寝る|勉強する)(あとで|後で)|(死に|着き|結婚し|壊れ)ながら/;

const BAD_CAUSALITY_POLARITY_RE =
  /(事故|病気|風邪|台風|遅刻|失敗|地震|渋滞)のおかげで|(合格|成功|優勝|親切|協力|努力|応援)のせいで/;

const BAD_LOGIC_RE =
  /(行きに行く|来に来る|始め始める|終わり終わる|忘れ忘れる|続け続ける)|(食べたあとで|飲んだあとで|行ったあとで|勉強したあとで|聞きながら|食べながら|飲みながら)(。|$)/;

const UNNATURAL_MODIFIER_RE =
  /とても[^。]{1,6}(くない|じゃない|ありません|ないです|くなかった)|コーヒーをもしも|ご飯をもしも|あまり[^。]{1,8}(ます|です|た)(。|$)/;

/**
 * Checks whether a supplied Vietnamese translation aligns with the Japanese sentence's
 * core polarity & grammatical function (e.g. rejects translating 書いてもいいです as "không được viết").
 */
function checkTranslationAlignment(
  sentenceJa: string,
  translationVi?: string | null
): { aligned: boolean; feedbackVi: string | null } {
  const vi = (translationVi || '').trim().toLowerCase();
  if (!vi) return { aligned: true, feedbackVi: null };

  const ja = katakanaToHiragana(sentenceJa).replace(/\s+/g, '');

  // Permission (てもいい) translated as prohibition (không được / cấm)
  if (/(てもいい|でもいい)/.test(ja) && /(không được|cấm|không phép)/.test(vi)) {
    return {
      aligned: false,
      feedbackVi: 'Bản dịch tiếng Việt sai nghĩa ngữ pháp: 「～てもいい」 mang nghĩa CHO PHÉP ("làm cũng được / được phép"), không phải cấm đoán ("không được").',
    };
  }
  // Prohibition (てはいけない) translated as permission (cũng được / được phép)
  if (/(てはいけ|ではいけ)/.test(ja) && /(cũng được|được phép|hãy )/.test(vi) && !/không được/.test(vi)) {
    return {
      aligned: false,
      feedbackVi: 'Bản dịch tiếng Việt sai nghĩa ngữ pháp: 「～てはいけない」 mang nghĩa CẤM ĐOÁN ("không được làm"), không phải cho phép.',
    };
  }
  // Desire (たい) translated as negation or past prohibition
  if (/たい(です)?(。|$)/.test(ja) && !/たくない/.test(ja) && /(không muốn|không được|đừng )/.test(vi)) {
    return {
      aligned: false,
      feedbackVi: 'Bản dịch tiếng Việt trái cực với 「～たい」 ("muốn làm gì").',
    };
  }
  // Negative sentence (ない / ません) missing Vietnamese negation
  if (/(ません|くない|じゃない|ではない)(。|$)/.test(ja) && !/(không|chưa|đừng|chẳng|hết|mất)/.test(vi)) {
    return {
      aligned: false,
      feedbackVi: 'Câu tiếng Nhật ở dạng PHỦ ĐỊNH nhưng bản dịch tiếng Việt chưa thể hiện ý phủ định ("không / chưa").',
    };
  }
  return { aligned: true, feedbackVi: null };
}

/**
 * 15-LAYER JAPANESE GRAMMAR & VOCABULARY COMPATIBILITY ANALYZER
 *
 * Evaluates a Japanese sentence (and optional grammar/vocabulary/translation context)
 * across all 15 mandatory linguistic layers and returns a 5-state verdict:
 * VALID | CONDITIONAL | UNNATURAL | INVALID | UNKNOWN.
 */
export function analyzeFifteenLayers(params: {
  sentenceJa: string;
  translationVi?: string | null;
  grammar?: Partial<Pick<GrammarItem, 'id' | 'slug' | 'titleJa' | 'meaningVi' | 'summaryVi' | 'detailedExplanationVi' | 'nuanceVi'>>;
  rule?: GrammarCompatibilityRule;
  vocabulary?: VocabularyItem;
}): FifteenLayerAnalysisResult {
  const raw = (params.sentenceJa || '').trim();
  const hira = katakanaToHiragana(raw).replace(/\s+/g, '');

  if (!raw || !/[\u3040-\u309f\u30a0-\u30ff\u4e00-\u9faf]/.test(raw)) {
    return {
      sentenceJa: raw,
      translationVi: params.translationVi ?? null,
      verdict: 'UNKNOWN',
      overallScore: 0,
      naturalnessCategory: 'grammatical_error',
      conditionalNoteVi: null,
      translationAligned: true,
      translationFeedbackVi: null,
      layers: [],
      failedLayers: [],
      summaryVi: 'Chưa đủ dữ liệu tiếng Nhật để phân tích 15 lớp (UNKNOWN).',
    };
  }

  const layers: LayerCheckItem[] = [];
  const pushLayer = (
    layerId: number,
    layerKey: LayerCheckItem['layerKey'],
    layerNameVi: string,
    status: FiveStateVerdict,
    detailVi: string
  ) => {
    layers.push({
      layerId,
      layerKey,
      layerNameVi,
      passed: status === 'VALID' || status === 'CONDITIONAL',
      status,
      detailVi,
    });
  };

  // Layer 1: POS
  const badPos =
    BAD_POS_IN_NOUN_SLOT_RE.test(hira) ||
    (params.vocabulary?.wordTypeCode.startsWith('noun_') && !isRealCombinableNoun(params.vocabulary));
  pushLayer(
    1,
    'pos',
    'Từ loại (POS)',
    badPos ? 'INVALID' : 'VALID',
    badPos
      ? 'Sai từ loại: thán từ/lời chào/định ngữ không thể đặt vào vị trí danh từ trước trợ từ.'
      : 'Từ loại phù hợp với vị trí ngữ pháp.'
  );

  // Layer 2: Morphology
  const badMorph = BAD_MORPHOLOGY_RE.test(hira);
  pushLayer(
    2,
    'morphology',
    'Hình thái & chia thể',
    badMorph ? 'INVALID' : 'VALID',
    badMorph
      ? 'Sai hình thái chia thể động từ/tính từ (VD: ないければ, いすぎる, 飲むだけど, ないません, 行いた...).'
      : 'Hình thái chia động từ, tính từ và danh từ hợp lệ.'
  );

  // Layer 3: Semantic Type
  const pairSemanticBad =
    params.grammar && params.rule && params.vocabulary
      ? !isSemanticallyCompatiblePair(params.grammar, params.rule, params.vocabulary)
      : false;
  pushLayer(
    3,
    'semanticType',
    'Bản chất ngữ nghĩa',
    pairSemanticBad ? 'INVALID' : 'VALID',
    pairSemanticBad
      ? 'Không tương thích về bản chất ngữ nghĩa giữa từ vựng và mẫu ngữ pháp.'
      : 'Bản chất ngữ nghĩa của các thành phần tương thích.'
  );

  // Layer 4: Collocation
  const badColloc = /(薬|くすり)を食べ|(写真|しゃしん)を食べ|(電話|でんわ)を飲/.test(hira);
  pushLayer(
    4,
    'collocation',
    'Khả năng kết hợp từ (Collocation)',
    badColloc ? 'INVALID' : 'VALID',
    badColloc
      ? 'Sai kết hợp từ tự nhiên (collocation): VD thuốc dùng 「薬を飲む」, ảnh dùng 「写真を撮る」.'
      : 'Kết hợp từ tự nhiên theo cách dùng tiếng Nhật.'
  );

  // Layer 5: Particle Compatibility
  const badParticle = BAD_PARTICLE_RE.test(hira);
  pushLayer(
    5,
    'particle',
    'Tương thích trợ từ',
    badParticle ? 'INVALID' : 'VALID',
    badParticle
      ? 'Sai trợ từ hoặc thiếu trợ từ nối bắt buộc (の sau danh từ, な sau tính từ な, hoặc lặp trợ từ).'
      : 'Trợ từ sử dụng chính xác theo vai trò câu.'
  );

  // Layer 6: Semantic Roles
  const badRole = /(仕事|運動|勉強)にある/.test(hira);
  pushLayer(
    6,
    'semanticRoles',
    'Vai trò ngữ nghĩa trong câu',
    badRole ? 'INVALID' : 'VALID',
    badRole
      ? 'Sai vai trò địa điểm: 「にある」 đòi hỏi danh từ chỉ địa điểm, không dùng sau danh từ hành động.'
      : 'Vai trò chủ thể, đối tượng, địa điểm và công cụ rõ ràng.'
  );

  // Layer 7: Subject Compatibility
  const badSubject = INANIMATE_SUBJECT_COGNITION_RE.test(hira);
  const personifConditional = !badSubject && PERSONIFICATION_CONDITIONAL_RE.test(hira);
  pushLayer(
    7,
    'subjectCompatibility',
    'Tương thích chủ thể',
    badSubject ? 'INVALID' : personifConditional ? 'CONDITIONAL' : 'VALID',
    badSubject
      ? 'Sai chủ thể: đồ vật vô tri (như 机, 椅子, 本) không thể thực hiện hành động nhận thức/ý chí của con người.'
      : personifConditional
        ? 'Chỉ đúng trong ngữ cảnh đặc biệt (CONDITIONAL): cách diễn đạt nhân hóa / văn chương / thơ ca.'
        : 'Chủ thể phù hợp với hành động và trạng thái.'
  );

  // Layer 8: Object Compatibility
  const badObject = OBJECT_VERB_MISMATCH_RE.test(hira);
  pushLayer(
    8,
    'objectCompatibility',
    'Tương thích đối tượng',
    badObject ? 'INVALID' : 'VALID',
    badObject
      ? 'Sai đối tượng của động từ (VD: không thể ăn chất lỏng 水/お茶 hay ăn/uống đồ vật rắn 机/本).'
      : 'Đối tượng chịu tác động tương thích với động từ.'
  );

  // Layer 9: Context Compatibility
  const badContext = BAD_CONTEXT_SHOPPING_RE.test(hira);
  pushLayer(
    9,
    'context',
    'Hoàn cảnh giao tiếp',
    badContext ? 'INVALID' : 'VALID',
    badContext
      ? 'Sai hoàn cảnh sử dụng (VD: không dùng 「～をください」 mua sắm cho hành động 仕事/運動, không dùng 「が下手」 cho đồ vật 机).'
      : 'Phù hợp với hoàn cảnh giao tiếp thực tế.'
  );

  // Layer 10: Honorific Compatibility
  const badKeigo = BAD_KEIGO_SELF_SONKEI_RE.test(hira) || BAD_KEIGO_SUPERIOR_KENJOU_RE.test(hira);
  pushLayer(
    10,
    'honorific',
    'Vị thế & Kính ngữ',
    badKeigo ? 'INVALID' : 'VALID',
    BAD_KEIGO_SELF_SONKEI_RE.test(hira)
      ? 'Sai vị thế Tôn kính ngữ (尊敬語): không dùng cho bản thân (私), chỉ dùng cho người trên (先生 / 社長 / お客様).'
      : BAD_KEIGO_SUPERIOR_KENJOU_RE.test(hira)
        ? 'Sai vị thế Khiêm nhường ngữ (謙譲語): không dùng cho người trên (先生 / 社長), chỉ dùng hạ hành động của bản thân (私).'
        : 'Cấp độ lịch sự và vị thế người nói – người nghe phù hợp.'
  );

  // Layer 11: Temporal & Aspect Compatibility
  const badTemporal = BAD_TEMPORAL_RE.test(hira);
  pushLayer(
    11,
    'temporal',
    'Thời gian & trình tự thể',
    badTemporal ? 'INVALID' : 'VALID',
    badTemporal
      ? 'Sai quan hệ thời gian / thể (VD: mâu thuẫn 昨日 + hiện tại, 食べた前に, 食べるあとで, hoặc động từ tức thời + ながら).'
      : 'Trình tự thời gian và thể động từ thống nhất.'
  );

  // Layer 12: Purpose & Causality
  const badCausality = BAD_CAUSALITY_POLARITY_RE.test(hira);
  pushLayer(
    12,
    'purposeCausality',
    'Mục đích & nguyên nhân',
    badCausality ? 'INVALID' : 'VALID',
    badCausality
      ? 'Sai sắc thái nguyên nhân: 「おかげで」 dùng cho kết quả tích cực, 「せいで」 dùng cho kết quả tiêu cực.'
      : 'Quan hệ mục đích, nguyên nhân và kết quả chính xác.'
  );

  // Layer 13: Pragmatic Compatibility
  const badPragmatic = /(降ってください|あるてください|あるたいです|降るたいです)/.test(hira);
  pushLayer(
    13,
    'pragmatic',
    'Sắc thái biểu đạt',
    badPragmatic ? 'INVALID' : 'VALID',
    badPragmatic
      ? 'Sai sắc thái giao tiếp: không thể dùng yêu cầu/mong muốn ý chí cho hiện tượng tự nhiên/tồn tại vô ý chí.'
      : 'Sắc thái giao tiếp truyền tải đúng mục đích ngữ pháp.'
  );

  // Layer 14: Sentence Logic
  const badLogic = BAD_LOGIC_RE.test(hira);
  pushLayer(
    14,
    'sentenceLogic',
    'Logic toàn câu',
    badLogic ? 'INVALID' : 'VALID',
    badLogic
      ? 'Lỗi logic câu: trùng lặp hành động (VD: 行きに行く, 始め始める) hoặc thiếu vế sau bắt buộc (VD: 食べたあとで。).'
      : 'Chủ ngữ, vị ngữ và quan hệ mệnh đề logic, trọn vẹn.'
  );

  // Layer 15: Natural Japanese Validation + Translation Alignment
  const unnaturalMod = UNNATURAL_MODIFIER_RE.test(hira);
  const transCheck = checkTranslationAlignment(raw, params.translationVi);
  const layer15Status: FiveStateVerdict = !transCheck.aligned
    ? 'INVALID'
    : unnaturalMod
      ? 'UNNATURAL'
      : personifConditional
        ? 'CONDITIONAL'
        : 'VALID';
  pushLayer(
    15,
    'naturalness',
    'Tính tự nhiên & độ khớp bản dịch',
    layer15Status,
    !transCheck.aligned
      ? transCheck.feedbackVi!
      : unnaturalMod
        ? 'Diễn đạt chưa tự nhiên theo thói quen người Nhật (VD: とても đi với phủ định, hoặc sai vị trí phó từ もしも).'
        : personifConditional
          ? 'Tự nhiên trong văn phong nhân hóa / văn chương (CONDITIONAL).'
          : 'Câu tự nhiên theo cách người Nhật thực tế giao tiếp.'
  );

  const failedLayers = layers.filter((l) => !l.passed);
  const hasInvalid = layers.some((l) => l.status === 'INVALID');
  const hasUnnatural = layers.some((l) => l.status === 'UNNATURAL');
  const hasConditional = layers.some((l) => l.status === 'CONDITIONAL');

  const verdict: FiveStateVerdict = hasInvalid
    ? 'INVALID'
    : hasUnnatural
      ? 'UNNATURAL'
      : hasConditional
        ? 'CONDITIONAL'
        : 'VALID';

  const naturalnessCategory: FifteenLayerAnalysisResult['naturalnessCategory'] =
    badMorph || badParticle || badPos || badTemporal
      ? 'grammatical_error'
      : badObject || badSubject || badColloc || badRole || badContext || badKeigo || badCausality || badLogic || pairSemanticBad
        ? 'semantic_error'
        : hasUnnatural
          ? 'unnatural'
          : hasConditional
            ? 'context_special'
            : 'natural';

  const passedCount = layers.filter((l) => l.status === 'VALID').length;
  const condCount = layers.filter((l) => l.status === 'CONDITIONAL').length;
  const overallScore = Math.round(((passedCount * 100 + condCount * 80) / 15));

  const conditionalNoteVi = personifConditional
    ? 'Câu sử dụng biện pháp nhân hóa (văn chương/thơ ca); không dùng theo nghĩa đen trong giao tiếp thông thường.'
    : null;

  const summaryVi =
    verdict === 'VALID'
      ? `✅ Đạt 15/15 lớp phân tích (${overallScore}/100) — đúng cấu trúc, đúng ngữ nghĩa, đúng hoàn cảnh và tự nhiên.`
      : verdict === 'CONDITIONAL'
        ? `⚠️ CONDITIONAL (${overallScore}/100): ${conditionalNoteVi}`
        : verdict === 'UNNATURAL'
          ? `⚠️ UNNATURAL (${overallScore}/100): ${failedLayers.map((f) => f.detailVi).join(' ')}`
          : `❌ INVALID (${overallScore}/100): Phát hiện ${failedLayers.length} lỗi — ${failedLayers.map((f) => `[${f.layerNameVi}] ${f.detailVi}`).join(' ')}`;

  return {
    sentenceJa: raw,
    translationVi: params.translationVi ?? null,
    verdict,
    overallScore,
    naturalnessCategory,
    conditionalNoteVi,
    translationAligned: transCheck.aligned,
    translationFeedbackVi: transCheck.feedbackVi,
    layers,
    failedLayers,
    summaryVi,
  };
}

/**
 * Builds the mandatory 17-field structured rule profile for any grammar item
 * so it can be persisted in `grammar_analysis_profiles` and reused without recomputation.
 */
export function buildGrammarRuleProfile(params: {
  grammar: Pick<
    GrammarItem,
    'id' | 'slug' | 'titleJa' | 'meaningVi' | 'summaryVi' | 'detailedExplanationVi' | 'nuanceVi' | 'patterns' | 'compatibilityRules'
  >;
  sampleValidExamples?: Array<{ ja: string; vi: string }>;
}): GrammarStructuredRuleProfile {
  const { grammar, sampleValidExamples = [] } = params;
  const rules = grammar.compatibilityRules ?? [];
  const formulaJa = grammar.patterns?.[0]?.formulaJa ?? grammar.titleJa;
  const wordTypes = Array.from(new Set(rules.map((r) => r.wordTypeCode)));
  const conjugations = Array.from(new Set(rules.map((r) => r.requiredConjugation)));
  const particles = Array.from(
    new Set(
      rules
        .map((r) => (r.suffixJa || '').match(/^(を|が|は|に|で|へ|と|の|から|まで|より)/)?.[1] ?? '')
        .filter(Boolean)
    )
  );

  const domainsSet = new Set<string>();
  for (const r of rules) {
    const req = inferRequiredNounDomainsFromLesson(grammar, r);
    if (req?.allowed) {
      for (const d of req.allowed) domainsSet.add(d);
    }
  }
  if (wordTypes.some((w) => w.startsWith('verb_'))) domainsSet.add('volitional_or_compatible_verb');
  if (wordTypes.some((w) => w.startsWith('adj_'))) domainsSet.add('adjective_property');
  if (domainsSet.size === 0) domainsSet.add('general_compatible_word');

  const social = inferSocialRegister({
    grammar,
    leadingJa: rules[0]?.prefixJa ?? '',
    trailingJa: rules[0]?.suffixJa ?? '',
  });

  const sensesVi = grammar.meaningVi
    .split(/[;；\/／]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const suitableSubjectsVi =
    social.register === 'sonkeigo'
      ? ['Người trên (先生, 社長, お客様)']
      : social.register === 'kenjougo'
        ? ['Bản thân / phía mình (私, 弊社) hướng tới người trên']
        : ['Người nói (私) hoặc chủ thể có ý chí phù hợp ngữ cảnh'];

  const prohibitedCasesVi: string[] = [];
  if (social.usageCautionVi) prohibitedCasesVi.push(social.usageCautionVi);
  if (domainsSet.has('skill_activity')) prohibitedCasesVi.push('Không dùng với đồ vật vô tri (như 机, 椅子, 傘).');
  if (domainsSet.has('place')) prohibitedCasesVi.push('Không dùng với danh từ hành động (như 運動, 仕事).');
  if (domainsSet.has('material')) prohibitedCasesVi.push('Không dùng với khái niệm trừu tượng không phải chất liệu.');
  if (prohibitedCasesVi.length === 0) {
    prohibitedCasesVi.push('Không đảo ngược trật tự từ, không ghép với thán từ/lời chào (いいえ, あの) hay động từ trái ngữ nghĩa.');
  }

  return {
    ruleVersion: FIFTEEN_LAYER_RULE_VERSION,
    grammarId: grammar.id,
    slug: grammar.slug,
    titleJa: grammar.titleJa,
    meaningVi: grammar.meaningVi,
    sensesVi: sensesVi.length > 0 ? sensesVi : [grammar.meaningVi],
    formulaJa,
    allowedPosVi: buildGrammarPosPrefixLabel(wordTypes)
      .split(' / ')
      .filter(Boolean),
    requiredConjugations: conjugations,
    relatedParticles: particles,
    compatibleSemanticDomains: Array.from(domainsSet),
    suitableSubjectsVi,
    suitableObjectsVi: domainsSet.has('thing_tool')
      ? ['Đồ vật / phương tiện / công cụ cụ thể']
      : domainsSet.has('person')
        ? ['Người / đối tượng tiếp nhận']
        : ['Đối tượng tương thích ngữ nghĩa với vị ngữ'],
    contextsVi: [social.speakerRoleVi],
    pragmaticNuanceVi: grammar.nuanceVi || grammar.summaryVi || grammar.meaningVi,
    prohibitedCasesVi,
    conditionalCasesVi: [
      'Ngữ cảnh văn chương/nhân hóa hoặc ẩn dụ phải có giải thích tình huống đi kèm (CONDITIONAL).',
    ],
    validExamples: sampleValidExamples.slice(0, 3),
    invalidExamples: [
      {
        ja: domainsSet.has('skill_activity')
          ? '机が下手です。'
          : domainsSet.has('place')
            ? '運動にある。'
            : '水を食べたいです。',
        reasonVi: 'Sai tương thích ngữ nghĩa giữa danh từ/đối tượng và chức năng ngữ pháp.',
      },
    ],
    confusableGrammarsVi: [],
  };
}

export { classifyNounSemanticDomains, classifyVerbSemanticClasses };
