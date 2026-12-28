import type {
  ConjugationOutput,
  GrammarCompatibilityRule,
  GrammarCompositionPlan,
  GrammarItem,
  GrammarOrderPattern,
  GrammarPositionType,
  SocialHierarchyContext,
  VerbSemanticClass,
  VocabularyItem,
} from '../types/index.js';
import { katakanaToHiragana } from './kanaRomaji.js';
import { cleanVietnameseGloss as cleanGlossVi } from './grammar/core.js';
import { pickContextAwareFollow } from './grammar/examples.js';

/**
 * Curated prefix kanji -> kana reading map for adverbs, conjunctions, and determiners
 * so kana-only matching and furigana output stay 100% accurate.
 */
const LEADING_KANA_MAP: Record<string, string> = {
  何も: 'なにも',
  誰も: 'だれも',
  何か: 'なにか',
  誰か: 'だれか',
  一番: 'いちばん',
  約: 'やく',
  別に: 'べつに',
  一度に: 'いちどに',
  一体: 'いったい',
  決して: 'けっして',
  結局: 'けっきょく',
  確かに: 'たしかに',
  例えば: 'たとえば',
  再び: 'ふたたび',
  逆に: 'ぎゃくに',
  果たして: 'はたして',
  一応: 'いちおう',
  一気に: 'いっきに',
  全く: 'まったく',
  少しも: 'すこしも',
  必ず: 'かならず',
  必ずしも: 'かならずしも',
  絶対に: 'ぜったいに',
  特に: 'とくに',
  実に: 'じつに',
  本当に: 'ほんとうに',
  非常に: 'ひじょうに',
  大変: 'たいへん',
  最も: 'もっとも',
  既に: 'すでに',
  直ちに: 'ただちに',
  恐らく: 'おそらく',
  案の定: 'あんのじょう',
  案外: 'あんがい',
  相変わらず: 'あいかわらず',
  万一: 'まんいち',
  仮に: 'かりに',
  例え: 'たとえ',
  その上: 'そのうえ',
  そう言えば: 'そういえば',
  要するに: 'ようするに',
  この上ない: 'このうえない',
  この上なく: 'このうえなく',
  // Common grammar suffix Kanji -> pure Hiragana so generated Hiragana readings never leak Kanji
  ざるを得ない: 'ざるをえない',
  禁じ得ない: 'きんじえない',
  恐れがある: 'おそれがある',
  可能性がある: 'かのうせいがある',
  余儀なく: 'よぎなく',
  違いない: 'ちがいない',
  限らない: 'かぎらない',
  限らず: 'かぎらず',
  関わらず: 'かかわらず',
  構わず: 'かまわず',
  問わず: 'とわず',
  相まって: 'あいまって',
  相応しい: 'ふさわしい',
  先立って: 'さきだって',
  基づいて: 'もとづいて',
  従って: 'したがって',
  伴って: 'ともなって',
  対して: 'たいして',
  関して: 'かんして',
  関する: 'かんする',
  応じて: 'おうじて',
  比べて: 'くらべて',
  加えて: 'くわえて',
  反して: 'はんして',
  際して: 'さいして',
  当たって: 'あたって',
  巡って: 'めぐって',
  通じて: 'つうじて',
  通して: 'とおして',
  中心に: 'ちゅうしんに',
  皮切りに: 'かわきりに',
  契機に: 'けいきに',
  の中で: 'のなかで',
  と同じ: 'とおなじ',
  と思う: 'とおもう',
  に来る: 'にくる',
  に行く: 'にいく',
  に帰る: 'にかえる',
  に値する: 'にあたいする',
  気がする: 'きがする',
  感じがする: 'かんじがする',
  兼ねない: 'かねない',
  兼ねる: 'かねる',
  堪えない: 'たえない',
  極まる: 'きわまる',
  極み: 'きわみ',
  至る: 'いたる',
  以来: 'いらい',
  最後: 'さいご',
  一方: 'いっぽう',
  最中: 'さいちゅう',
  途中: 'とちゅう',
  次第: 'しだい',
  結果: 'けっか',
  場合: 'ばあい',
  瞬間: 'しゅんかん',
  途端: 'とたん',
  反面: 'はんめん',
  半面: 'はんめん',
  以外: 'いがい',
  以上: 'いじょう',
  以下: 'いか',
  以内: 'いない',
  通り: 'とおり',
  代わり: 'かわり',
  予定: 'よてい',
  積もり: 'つもり',
  割に: 'わりに',
  癖に: 'くせに',
  上に: 'うえに',
  上で: 'うえで',
  元に: 'もとに',
  基に: 'もとに',
  始め: 'はじめ',
  経て: 'へて',
  限る: 'かぎる',
  得ない: 'えない',
  難い: 'がたい',
  易い: 'やすい',
  辛い: 'づらい',
  尽くす: 'つくす',
  始める: 'はじめる',
  終わる: 'おわる',
  続ける: 'つづける',
  過ぎる: 'すぎる',
  直す: 'なおす',
  抜く: 'ぬく',
  切る: 'きる',
  合う: 'あう',
  出す: 'だす',
  込む: 'こむ',
  掛ける: 'かける',
  上げる: 'あげる',
  上がる: 'あがる',
  下げる: 'さげる',
  下がる: 'さがる',
  決まる: 'きまる',
  決める: 'きめる',
  思う: 'おもう',
  言う: 'いう',
  見る: 'みる',
  行く: 'いく',
  来る: 'くる',
  帰る: 'かえる',
  的な: 'てきな',
  的に: 'てきに',
  的: 'てき',
  様: 'さま',
  位: 'くらい',
  目: 'め',
  中: 'ちゅう',
  前: 'まえ',
  後: 'あと',
  間: 'あいだ',
  時: 'とき',
  所: 'ところ',
  方: 'ほう',
  事: 'こと',
  物: 'もの',
  人: 'ひと',
  訳: 'わけ',
  筈: 'はず',
};

export function resolveSegmentKana(textJa: string): string {
  const clean = (textJa || '').trim();
  if (!clean) return '';
  if (LEADING_KANA_MAP[clean]) return LEADING_KANA_MAP[clean]!;
  let out = clean;
  for (const [k, v] of Object.entries(LEADING_KANA_MAP)) {
    if (out.includes(k)) {
      out = out.split(k).join(v);
    }
  }
  return katakanaToHiragana(out);
}

// ============================================================================
// SEMANTIC NOUN CLASSIFIER (Prevents unnatural combos like 運動にある / 仕事にある)
// ============================================================================

export type SemanticNounDomain =
  | 'place'
  | 'time'
  | 'person'
  | 'thing_tool'
  | 'material'
  | 'skill_activity'
  | 'action_event'
  | 'general';

const LANGUAGE_SUFFIX_RE = /(語|ご)$/;
const FOOD_RE = /(御飯|ご飯|ごはん|料理|弁当|パン|肉|魚|野菜|果物|菓子|茶|酒|水)/;

const SKILL_ACTIVITY_KANJI_RE =
  /(料理|運転|歌|音楽|ピアノ|ギター|テニス|サッカー|野球|水泳|スポーツ|ダンス|絵|写真|書道|勉強|仕事|会話|作文|計算|パソコン|ゲーム|スキー|ゴルフ|マラソン|柔道|空手|囲碁|将棋|数学|歴史|科学|経済|デザイン|説明|発表|交渉|掃除|洗濯|運動|練習|研究|翻訳|通訳|スケート|ハイキング|ジョギング|釣り|園芸|手芸|裁縫|演説|スピーチ|プレゼン|プログラミング|英語|日本語|中国語|韓国語|フランス語|ドイツ語|スペイン語|ベトナム語|漢字|発音|読書|暗記|記憶|整理|企画|経営|管理|営業|接客|販売|指導|教育|看護|治療|手術|設計|開発|制作|製作|編集|撮影|演奏|歌唱|演技|表現|判断|分析|予測|調査|準備|計画|連絡|相談|報告)$/;

const SKILL_ACTIVITY_EN_RE =
  /\b(cooking|cuisine|driving|singing|song|music|piano|guitar|violin|tennis|soccer|football|baseball|basketball|swimming|sport|sports|dance|dancing|drawing|painting|picture|photography|calligraphy|study|studying|work|conversation|writing|composition|calculation|math|mathematics|science|history|language|english|japanese|chinese|korean|game|skiing|skating|golf|judo|karate|speech|presentation|translation|interpreting|exercise|practice|training|research|cleaning|laundry|design|programming|pronunciation|reading|management|sales|teaching|explanation|negotiation|planning|analysis|editing|acting)\b/i;

const MATERIAL_KANJI_RE =
  /(木|木材|紙|ガラス|鉄|プラスチック|石|布|皮|革|金|銀|銅|金属|米|牛乳|大豆|ぶどう|麦|綿|毛|竹|土|水|砂|氷|雪|塩|砂糖|油|石油|ゴム|コンクリート|レンガ|絹|羊毛|アルミ|ステンレス)$/;

const MATERIAL_EN_RE =
  /\b(wood|lumber|timber|paper|glass|iron|steel|plastic|stone|rock|cloth|fabric|leather|skin|gold|silver|copper|metal|rice|milk|soybean|grape|wheat|cotton|wool|bamboo|soil|clay|earth|water|sand|ice|snow|salt|sugar|oil|rubber|concrete|brick|silk|aluminum|material|ingredient)\b/i;

const ACTION_EVENT_KANJI_RE =
  /(仕事|授業|食事|会議|試験|テスト|旅行|運動|勉強|掃除|洗濯|料理|卒業|入学|結婚|出発|到着|練習|準備|調査|研究|工事|放送|営業|運転|散歩|買い物|祭り|パーティー|試合|コンサート|地震|台風|事故|病気|見学|参加|出席|欠席|遅刻|失敗|成功|努力|協力|計画|予定|相談|説明|連絡|報告|確認|予約|利用|使用|経験|生活|出張|引っ越し|アルバイト|面接|発表|演奏|講演|研修|訓練|活動|行動|行事|イベント|式|大会|競争|戦争|事件)$/;

const ACTION_EVENT_EN_RE =
  /\b(work|job|class|lesson|meal|meeting|conference|exam|test|travel|trip|exercise|study|cleaning|laundry|cooking|graduation|entrance|marriage|wedding|departure|arrival|practice|preparation|survey|research|construction|broadcast|business|driving|walk|stroll|shopping|festival|party|match|game|concert|earthquake|typhoon|accident|illness|sickness|participation|attendance|plan|schedule|consultation|explanation|contact|report|reservation|experience|interview|presentation|ceremony|event|activity)\b/i;

const PLACE_KANJI_RE =
  /(駅|学校|大学|高校|中学|小学|病院|公園|部屋|教室|食堂|図書館|銀行|郵便局|会社|工場|事務所|売店|喫茶店|空港|ホテル|デパート|スーパー|コンビニ|レストラン|トイレ|台所|玄関|廊下|庭|自宅|都会|田舎|故郷|職場|現場|会場|劇場|映画館|美術館|博物館|動物園|体育館|プール|アパート|マンション|ビル|交差点|広場|東京|京都|大阪|中国|韓国|アメリカ)$|^(家|うち|いえ|店|みせ|海|うみ|山|やま|川|かわ|森|もり|池|いけ|道|みち|橋|はし|町|まち|街|がい|国|くに|日本|にほん|にっぽん|寮|りょう|あぱーと|ほてる|駅|えき|部屋|へや|庭|にわ)$/;

const PLACE_EN_RE =
  /\b(station|school|university|hospital|park|room|classroom|library|bank|post office|company|factory|office|shop|store|airport|hotel|supermarket|restaurant|toilet|restroom|kitchen|garden|house|home|city|town|village|country|japan|tokyo|kyoto|sea|ocean|mountain|river|forest|pond|road|street|bridge|building|apartment|dormitory|museum|theater|cinema|zoo|gym|pool|place|location)\b/i;

const TIME_KANJI_RE =
  /(曜日|午前|午後|今日|明日|昨日|毎日|毎週|毎月|毎年|今週|来週|先週|今月|来月|先月|今年|来年|去年|週末|休日|誕生日|正月|元旦|大晦日|世紀|時代|期間|時間|夕方|早朝|深夜|昼間|夜間|先週|来週)$|^(朝|あさ|昼|ひる|夜|よる|晩|ばん|今|いま|春|はる|夏|なつ|秋|あき|冬|ふゆ|昔|むかし|将来|しょうらい|未来|みらい|過去|かこ|現在|げんざい|休み|やすみ)$|^[一二三四五六七八九十百0-9]+(時|分|秒|日|月|年|週間|か月|ヶ月)$/;

const TIME_EN_RE =
  /\b(o'clock|morning|noon|afternoon|evening|night|midnight|today|tomorrow|yesterday|everyday|every day|every week|every month|every year|this week|next week|last week|spring|summer|autumn|fall|winter|weekend|holiday|birthday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;

const PERSON_KANJI_RE =
  /(友達|友人|先生|教師|学生|生徒|医者|看護師|社員|店員|お客|お父さん|お母さん|お兄さん|お姉さん|子供|子ども|息子|娘|家族|両親|祖父|祖母|叔父|叔母|主人|奥さん|上司|部下|先輩|後輩|同僚|社長|部長|課長|会長|店長|警官|警察|選手|歌手|作家|画家|運転手|赤ちゃん|大人|動物|みんな|皆さん)$|^(人|ひと|私|わたし|僕|ぼく|彼|かれ|彼女|かのじょ|父|ちち|母|はは|兄|あに|姉|あね|弟|おとうと|妹|いもうと|夫|おっと|妻|つま|客|きゃく|犬|いぬ|猫|ねこ|鳥|とり|魚|さかな|馬|うま|牛|うし|豚|ぶた|男|おとこ|女|おんな|子|こ)$/;

const PERSON_EN_RE =
  /\b(person|people|friend|teacher|professor|student|pupil|doctor|nurse|employee|clerk|customer|guest|father|dad|mother|mom|older brother|younger brother|older sister|younger sister|brother|sister|child|children|son|daughter|family|parents|grandfather|grandmother|husband|wife|boss|colleague|president|manager|police|singer|writer|driver|baby|adult|man|woman|dog|cat|bird|animal)\b/i;

const TOOL_VEHICLE_KANJI_RE =
  /(車|電車|バス|自転車|飛行機|船|タクシー|地下鉄|新幹線|バイク|ペン|鉛筆|ボールペン|箸|スプーン|ナイフ|フォーク|コップ|パソコン|コンピューター|スマホ|携帯|電話|メール|手紙|辞書|新聞|雑誌|英語|日本語|中国語|韓国語|ベトナム語|カメラ|時計|眼鏡|財布|お金|カード|現金|切符|地図|道具|機械|エアコン|テレビ|ラジオ|インターネット|アプリ|プレゼント|お土産)$|^(本|ほん|紙|かみ|手|て|鍵|かぎ|傘|かさ|鞄|かばん|靴|くつ|服|ふく|薬|くすり|花|はな|皿|さら)$/;

const TOOL_VEHICLE_EN_RE =
  /\b(car|train|bus|bicycle|bike|airplane|plane|ship|boat|taxi|subway|pen|pencil|chopsticks|spoon|knife|fork|computer|laptop|smartphone|phone|email|letter|dictionary|book|newspaper|magazine|paper|english|japanese|chinese|korean|language|camera|key|umbrella|watch|clock|glasses|bag|wallet|money|card|cash|ticket|map|tool|machine|medicine|gift|present|flower|shoes|clothes)\b/i;

/**
 * Multi-domain semantic noun classifier: a single Japanese noun can legally belong to
 * multiple domains (e.g. 日本語 -> skill_activity + thing_tool; 料理 -> skill_activity + action_event + thing_tool;
 * 木 -> material + thing_tool), enabling accurate lesson-aware compatibility matching!
 */
export function classifyNounSemanticDomains(vocab: VocabularyItem): Set<SemanticNounDomain> {
  const domains = new Set<SemanticNounDomain>();
  const wt = vocab.wordTypeCode;
  if (wt === 'noun_place') domains.add('place');
  if (wt === 'noun_time') domains.add('time');
  if (wt === 'noun_person') domains.add('person');
  if (wt === 'noun_thing') domains.add('thing_tool');
  if (wt === 'noun_suru') domains.add('action_event');

  const kanji = (vocab.kanji ?? '').trim();
  const kana = (vocab.hiragana ?? '').trim();
  const en = (vocab.primaryMeaningEn ?? '').trim();
  const tags = vocab.tags ?? [];

  const isLanguage = LANGUAGE_SUFFIX_RE.test(kanji) || /\blanguage\b/i.test(en);
  const isFood = FOOD_RE.test(kanji) || FOOD_RE.test(kana);

  if (isLanguage) {
    domains.add('thing_tool');
    domains.add('skill_activity');
  }
  if (isFood) {
    domains.add('thing_tool');
  }

  if (
    tags.includes('skill') ||
    SKILL_ACTIVITY_KANJI_RE.test(kanji) ||
    SKILL_ACTIVITY_KANJI_RE.test(kana) ||
    SKILL_ACTIVITY_EN_RE.test(en)
  ) {
    domains.add('skill_activity');
  }

  if (
    tags.includes('material') ||
    MATERIAL_KANJI_RE.test(kanji) ||
    MATERIAL_KANJI_RE.test(kana) ||
    MATERIAL_EN_RE.test(en)
  ) {
    domains.add('material');
  }

  if (
    tags.includes('event_action') ||
    ACTION_EVENT_KANJI_RE.test(kanji) ||
    ACTION_EVENT_KANJI_RE.test(kana) ||
    ACTION_EVENT_EN_RE.test(en)
  ) {
    domains.add('action_event');
  }

  if (
    !isLanguage &&
    (tags.includes('place') || tags.includes('location') || PLACE_KANJI_RE.test(kanji) || PLACE_KANJI_RE.test(kana) || PLACE_EN_RE.test(en))
  ) {
    domains.add('place');
  }

  if (
    !isFood &&
    (tags.includes('time') || TIME_KANJI_RE.test(kanji) || TIME_KANJI_RE.test(kana) || TIME_EN_RE.test(en))
  ) {
    domains.add('time');
  }

  if (
    tags.includes('person') ||
    tags.includes('animate') ||
    PERSON_KANJI_RE.test(kanji) ||
    PERSON_KANJI_RE.test(kana) ||
    PERSON_EN_RE.test(en)
  ) {
    domains.add('person');
  }

  if (
    tags.includes('tool') ||
    tags.includes('vehicle') ||
    tags.includes('object') ||
    TOOL_VEHICLE_KANJI_RE.test(kanji) ||
    TOOL_VEHICLE_KANJI_RE.test(kana) ||
    TOOL_VEHICLE_EN_RE.test(en)
  ) {
    domains.add('thing_tool');
  }

  if (domains.size === 0) {
    domains.add('general');
  }
  return domains;
}

export function classifyNounSemanticDomain(vocab: VocabularyItem): SemanticNounDomain {
  const domains = classifyNounSemanticDomains(vocab);
  if (domains.has('place')) return 'place';
  if (domains.has('time')) return 'time';
  if (domains.has('person')) return 'person';
  if (domains.has('material')) return 'material';
  if (domains.has('skill_activity')) return 'skill_activity';
  if (domains.has('action_event')) return 'action_event';
  if (domains.has('thing_tool')) return 'thing_tool';
  return 'general';
}

/**
 * LESSON-AWARE SEMANTIC REQUIREMENT ANALYZER
 *
 * Reads the full lesson explanation of a grammar (`titleJa`, `meaningVi`, `summaryVi`,
 * `detailedExplanationVi`, `nuanceVi`, `rule.transformationRuleVi`, `rule.suffixJa`)
 * to determine WHICH semantic noun domains are logically meaningful for this grammar.
 * Returns `null` if any real noun is acceptable.
 */
export function inferRequiredNounDomainsFromLesson(
  grammar: Partial<
    Pick<GrammarItem, 'id' | 'slug' | 'titleJa' | 'meaningVi' | 'summaryVi' | 'detailedExplanationVi' | 'nuanceVi'>
  > | undefined,
  rule: GrammarCompatibilityRule
): { allowed?: SemanticNounDomain[]; excluded?: SemanticNounDomain[] } | null {
  const slug = grammar?.slug ?? '';
  const titleJa = (grammar?.titleJa ?? '').trim();
  const suffixJa = (rule.suffixJa || '').trim();
  const lessonText = `${grammar?.meaningVi ?? ''} ${grammar?.summaryVi ?? ''} ${grammar?.detailedExplanationVi ?? ''} ${grammar?.nuanceVi ?? ''} ${rule.transformationRuleVi ?? ''}`.toLowerCase();

  // 1. Skill / Ability / Activity grammars (Nが上手です / 下手です / 得意 / 苦手) -> NEVER 机が下手です!
  if (
    slug === 'ga-jouzu-heta' ||
    slug === 'ga-jouzu-ga-heta' ||
    /(上手|下手|得意|苦手)/.test(titleJa) ||
    /(が上手|が下手|が得意|が苦手)/.test(suffixJa) ||
    /(kỹ năng|năng lực|giỏi về|kém về|bộ môn)/.test(lessonText)
  ) {
    return { allowed: ['skill_activity'] };
  }

  // 2. Material / Ingredient grammars (～でできている / ～からできている) -> ONLY materials (木, 紙, ガラス, 鉄...)
  if (
    slug === 'jgc-n4-305' ||
    suffixJa === 'でできている' ||
    suffixJa === 'からできている' ||
    /(chất liệu|nguyên liệu)/.test(lessonText)
  ) {
    return { allowed: ['material'] };
  }

  // 3. Location / Destination grammars (～に Nơi tồn tại, ～に Điểm đến, ～で Nơi diễn ra, ～へ, にいらっしゃる)
  if (
    slug === 'ni-location' ||
    slug === 'ni-destination' ||
    slug === 'de-place' ||
    slug === 'e' ||
    slug === 'jgc-n5-216' ||
    suffixJa === 'にある' ||
    suffixJa === 'にいらっしゃる' ||
    /(đứng sau danh từ chỉ địa điểm|sau danh từ chỉ địa điểm|gắn sau danh từ chỉ địa điểm|đứng sau địa điểm|chỉ nơi tồn tại|chỉ điểm đến|chỉ phương hướng di chuyển|nơi diễn ra hành động)/.test(
      lessonText
    )
  ) {
    return { allowed: ['place'] };
  }

  // 4. ～に行く / ～に来る with nouns: place OR action_event (公園に行く, 仕事に行く — NEVER 本に行く!)
  if (slug === 'ni-iku' || slug === 'jgc-n5-214' || suffixJa === 'に行く' || suffixJa === 'に来る') {
    return { allowed: ['place', 'action_event'] };
  }

  // 5. Existence of living things (がいます / がいる -> person ONLY; にいる -> place ONLY; があります / がある -> exclude person!)
  if (suffixJa === 'がいます' || suffixJa === 'がいる') {
    return { allowed: ['person'] };
  }
  if (suffixJa === 'にいる' || suffixJa === 'にがいる' || slug === 'jgc-n4-254') {
    return { allowed: ['place', 'person'] };
  }
  if (suffixJa === 'があります' || suffixJa === 'がある') {
    return { excluded: ['person'] };
  }

  // 6. Time-point / Frequency / Deadline grammars
  if (
    slug === 'ni-time' ||
    slug === 'ni-time-point' ||
    slug === 'ni-frequency' ||
    slug === 'o-kagiri-ni' ||
    /(danh từ chỉ thời gian|thời điểm cụ thể|khoảng thời gian|mốc thời gian)/.test(lessonText)
  ) {
    return { allowed: ['time'] };
  }

  // 7. Person / Recipient / Companion grammars
  if (
    slug === 'ni-indirect-object' ||
    slug === 'to-together' ||
    /(người tiếp nhận|đối tượng tiếp nhận|人＋と)/.test(lessonText)
  ) {
    return { allowed: ['person'] };
  }

  // 8. Action / Event temporal & trigger grammars (Nのあとで, Nの前に, Nの最中に, Nのたびに, Nをきっかけに, Nを契機に, Nに際して, Nにあたって, なさる)
  if (
    slug === 'ta-ato-de' ||
    slug === 'mae-ni' ||
    slug === 'saichuu-ni' ||
    slug === 'tabi-ni' ||
    slug === 'ni-saishite' ||
    slug === 'ni-atatte' ||
    slug === 'o-keiki-ni' ||
    slug === 'jgc-n4-147' ||
    suffixJa === 'をなさる' ||
    /(sau sự kiện|trước sự kiện|danh từ chỉ sự kiện|danh từ sự kiện|danh từ hành động)/.test(lessonText)
  ) {
    return { allowed: ['action_event'] };
  }

  // 9. Means / Instrument / Tangible Shopping / Desire grammars (Nで 手段, ～をください, Nがほしい, さしあげる, をくださる)
  if (
    slug === 'de-means' ||
    slug === 'o-kudasai' ||
    slug === 'ga-hoshii' ||
    suffixJa === 'をください' ||
    suffixJa === 'がほしいです' ||
    suffixJa === 'がほしい' ||
    suffixJa === 'をさしあげる' ||
    suffixJa === 'をくださる' ||
    /(muốn có đồ vật|đưa cho mình một vật|phương tiện|công cụ)/.test(lessonText)
  ) {
    return { allowed: ['thing_tool'] };
  }

  // 10. Give/Receive (あげる / くれる / もらう): tangible gifts or people
  if (slug === 'ageru-kureru-morau' || suffixJa === 'にをあげる') {
    return { allowed: ['thing_tool', 'person'] };
  }

  return null;
}

const NON_NOUN_EXPRESSION_ENDING_RE = /(ます|です|なさい|ください|ございます|ましょう|ません|らっしゃい)$/;

/**
 * Interjections, greetings, determiners (連体詞), conjunctions, adverbs, and mimetic words
 * that are sometimes tagged as `noun_common` / `noun_suru` in JMdict/JLPT imports.
 * They MUST NEVER be combined into noun grammar slots (e.g. `いいえを確認します` / `あのを確認します`).
 * Note: Words with distinct Kanji nouns sharing the reading (e.g. 運=うん, 灰=はい, 銅=どう)
 * are preserved because we check `!vocab.kanji` for homophonous kana entries.
 */
const NON_NOUN_KANA_BLOCKLIST = new Set<string>([
  'ああ', 'あの', 'あのお', 'いいえ', 'ええ', 'ええと', 'うん', 'ううん', 'はい',
  'さあ', 'ほら', 'まあ', 'おい', 'ねえ', 'もしもし', 'ありがとう', 'おはよう',
  'こんにちは', 'こんばんは', 'さようなら', 'ごちそうさま', 'おめでとう', 'ただいま',
  'よろしく', 'はじめまして', 'どういたしまして', 'どうぞ', 'どうも', 'すみません',
  'この', 'その', 'どの', 'こんな', 'そんな', 'あんな', 'どんな', 'あらゆる', 'いわゆる',
  'こんなに', 'そんなに', 'あんなに', 'どんなに', 'それから', 'これから', 'そして',
  'しかし', 'でも', 'だから', 'それで', 'ところが', 'また', 'または', 'あるいは',
  'もうすぐ', 'しっかり', 'はっきり', 'うっかり', 'いらいら', 'どきどき', 'ゆっくり',
  'びっくり', 'どんどん', 'だんだん', 'ますます', 'そろそろ', 'わざわざ', 'たまたま',
  'せっかく', 'とても', 'あまり', 'ぜんぜん', 'たぶん', 'きっと', 'もちろん',
  'やっぱり', 'やはり', 'ちょうど', 'ちょっと', 'すぐ', 'なぜ', 'どうして', 'どう',
]);

const NON_NOUN_MEANING_EN_RE =
  /^(ah!|oh!|yes\b|no$|hello\b|goodbye\b|farewell\b|thank you|congratulations|please\b|come \(on\)|let me see|well;|uh\b|um\b|I'm sorry|I'm off)/i;

/**
 * Verifies that a `noun_*` vocabulary entry is an ACTUAL Japanese noun suitable for
 * grammar combination (blocking greetings, interjections, determiners, adverbs, and
 * fixed polite expressions that would produce nonsense like `いいえを確認します` or `あのを確認します`).
 */
export function isRealCombinableNoun(vocab: VocabularyItem): boolean {
  if (!vocab.wordTypeCode.startsWith('noun_')) return true;
  const hira = (vocab.hiragana ?? '').trim();
  const kanji = (vocab.kanji ?? '').trim();
  if (!hira) return false;

  // Block fixed polite/imperative sentence expressions even if they have Kanji (e.g. 下さい, お願いします, 行ってらっしゃい)
  if (NON_NOUN_EXPRESSION_ENDING_RE.test(hira)) return false;

  // Block kana-only interjections, greetings, determiners, conjunctions, adverbs, onomatopoeia
  if (!kanji && NON_NOUN_KANA_BLOCKLIST.has(hira)) return false;

  // Block entries whose English gloss is clearly a greeting/interjection/expression
  if (!kanji && NON_NOUN_MEANING_EN_RE.test((vocab.primaryMeaningEn ?? '').trim())) return false;

  // Block uncleaned dictionary directives like "@ご免なさい"
  if ((vocab.primaryMeaningVi ?? '').trim().startsWith('@')) return false;

  return true;
}

// ============================================================================
// JAPANESE VERB ASPECTUAL & PRAGMATIC TAXONOMY (Kindaichi 4 Classes + Keigo)
// ============================================================================

const EXISTENCE_VERBS = new Set<string>([
  'ある', 'いる', 'いらっしゃる', 'おる', '存在する', 'そんざいする',
]);

const STATIVE_VERBS = new Set<string>([
  'ある', 'いる', 'できる', '出来る', '分かる', 'わかる', '見える', 'みえる',
  '聞こえる', 'きこえる', '足りる', 'たりる', '要る', '似合う', 'にあう',
  '異なる', 'ことなる', '優れる', 'すぐれる', '含む', 'ふくむ', '属する', 'ぞくする',
  '値する', 'あたいする', '相当する', 'そうとうする',
]);

const CHANGE_OF_STATE_VERBS = new Set<string>([
  '死ぬ', 'しぬ', '結婚する', 'けっこんする', '開く', 'あく', '閉まる', 'しまる',
  '着く', 'つく', '届く', 'とどく', '落ちる', 'おちる', '壊れる', 'こわれる',
  '消える', 'きえる', '始まる', 'はじまる', '終わる', 'おわる', '生まれる', 'うまれる',
  '咲く', 'さく', '晴れる', 'はれる', '曇る', 'くもる', '冷める', 'さめる',
  '乾く', 'かわく', '濡れる', 'ぬれる', '割れる', 'われる', '折れる', 'おれる',
  '切れる', 'きれる', '破れる', 'やぶれる', '倒れる', 'たおれる', '変わる', 'かわる',
  '増える', 'ふえる', '減る', 'へる', '治る', 'なおる', '直る', '痩せる', 'やせる',
  '太る', 'ふとる', '疲れる', 'つかれる', '慣れる', 'なれる', '老いる', 'おいる',
  '凍る', 'こおる', '溶ける', 'とける', '燃える', 'もえる', '沈む', 'しずむ',
  '浮かぶ', 'うかぶ', '遅れる', 'おくれる', '間違える', 'まちがえる', '残る', 'のこる',
  '続く', 'つづく', '掛かる', 'かかる', '降る', 'ふる', '吹く', 'ふく', '止む', 'やむ',
]);

const PSYCHOLOGICAL_VERBS = new Set<string>([
  '思う', 'おもう', '考える', 'かんがえる', '信じる', 'しんじる', '知る', 'しる',
  '忘れる', 'わすれる', '覚える', 'おぼえる', '驚く', 'おどろく', '困る', 'こまる',
  '喜ぶ', 'よろこぶ', '悲しむ', 'かなしむ', '怒る', 'おこる', '心配する', 'しんぱいする',
  '安心する', 'あんしんする', '後悔する', 'こうかいする', '期待する', 'きたいする',
  '感動する', 'かんどうする', '感謝する', 'かんしゃする', '愛する', 'あいする',
  '嫌う', 'きらう', '憎む', 'にくむ', '羨む', 'うらやむ', '迷う', 'まよう',
  '悩む', 'なやむ', '望む', 'のぞむ', '願う', 'ねがう', '恐れる', 'おそれる',
  '憧れる', 'あこがれる', '懐かしむ', 'なつかしむ',
]);

const UNCONTROLLED_PSYCH_VERBS = new Set<string>([
  '驚く', 'おどろく', '困る', 'こまる', '迷う', 'まよう', '悩む', 'なやむ',
  '悲しむ', 'かなしむ', '後悔する', 'こうかいする', '恐れる', 'おそれる',
  '忘れる', 'わすれる', '感動する', 'かんどうする',
]);

/**
 * Verbs that have dedicated suppletive Keigo forms (特別敬語) OR 1-mora stems,
 * so they MUST NEVER be placed into `お + Vますstem + になる / する`
 * (e.g. NEVER お行きになる, お見になる, お食べになる, お言いになる, おしになる!).
 */
const KEIGO_SUPPLETIVE_OR_BLOCKED_VERBS = new Set<string>([
  '行く', 'いく', '来る', 'くる', 'いる', 'ある', '見る', 'みる', '言う', 'いう',
  '食べる', 'たべる', 'する', '知る', 'しる', '寝る', 'ねる', '着る', 'きる',
  'くれる', 'もらう', 'あげる', '死ぬ', 'しぬ', '出る', 'でる', '似る', 'にる',
  '居る', '得る', 'える', '経る', 'へる',
]);

const NON_VOLITIONAL_VERBS = new Set<string>([
  ...EXISTENCE_VERBS,
  ...STATIVE_VERBS,
  ...UNCONTROLLED_PSYCH_VERBS,
  '降る', 'ふる', '始まる', 'はじまる', '終わる', 'おわる', '落ちる', 'おちる',
  '壊れる', 'こわれる', '消える', 'きえる', '死ぬ', 'しぬ', '生まれる', 'うまれる',
  '咲く', 'さく', '晴れる', 'はれる', '曇る', 'くもる', '吹く', 'ふく', '冷める', 'さめる',
  '乾く', 'かわく', '濡れる', 'ぬれる', '割れる', 'われる', '折れる', 'おれる',
  '切れる', 'きれる', '破れる', 'やぶれる', '倒れる', 'たおれる', '治る', 'なおる',
  '直る', '増える', 'ふえる', '減る', 'へる', '変わる', 'かわる', '残る', 'のこる',
  '続く', 'つづく', '掛かる', 'かかる', '疲れる', 'つかれる', '遅れる', 'おくれる',
  '間違える', 'まちがえる', '凍る', 'こおる', '溶ける', 'とける', '止む', 'やむ',
]);

const MOTION_VERBS = new Set<string>([
  '行く', 'いく', '来る', 'くる', '帰る', 'かえる', '戻る', 'もどる', '向かう', 'むかう',
]);

/**
 * Classifies any Japanese verb into its true aspectual & pragmatic verb classes
 * (existence, stative, change_of_state, psychological, motion, keigo_suppletive, durative_volitional).
 */
export function classifyVerbSemanticClasses(vocab: VocabularyItem): Set<VerbSemanticClass> {
  const classes = new Set<VerbSemanticClass>();
  const key = (vocab.kanji || vocab.hiragana || '').trim();
  const hira = (vocab.hiragana || '').trim();

  if (EXISTENCE_VERBS.has(key) || EXISTENCE_VERBS.has(hira)) classes.add('existence');
  if (STATIVE_VERBS.has(key) || STATIVE_VERBS.has(hira)) classes.add('stative');
  if (CHANGE_OF_STATE_VERBS.has(key) || CHANGE_OF_STATE_VERBS.has(hira)) classes.add('change_of_state');
  if (PSYCHOLOGICAL_VERBS.has(key) || PSYCHOLOGICAL_VERBS.has(hira)) classes.add('psychological');
  if (MOTION_VERBS.has(key) || MOTION_VERBS.has(hira)) classes.add('motion');
  if (KEIGO_SUPPLETIVE_OR_BLOCKED_VERBS.has(key) || KEIGO_SUPPLETIVE_OR_BLOCKED_VERBS.has(hira)) {
    classes.add('keigo_suppletive');
  }
  if (classes.size === 0 || (!classes.has('existence') && !classes.has('stative') && !NON_VOLITIONAL_VERBS.has(key) && !NON_VOLITIONAL_VERBS.has(hira))) {
    classes.add('durative_volitional');
  }
  return classes;
}

/**
 * Determines the Social Hierarchy & Register context of a grammar pattern
 * (Sonkeigo vs Kenjougo vs Formal Written vs Teineigo vs Casual Peer).
 */
export function inferSocialRegister(params: {
  grammar?: Partial<Pick<GrammarItem, 'slug' | 'titleJa' | 'meaningVi' | 'summaryVi'>>;
  leadingJa: string;
  trailingJa: string;
}): SocialHierarchyContext {
  const slug = params.grammar?.slug ?? '';
  const titleJa = params.grammar?.titleJa ?? '';
  const text = `${titleJa} ${params.grammar?.meaningVi ?? ''} ${params.grammar?.summaryVi ?? ''}`.toLowerCase();
  const { leadingJa, trailingJa } = params;

  // 1. Sonkeigo (Tôn kính ngữ — nâng hành động của người trên: 先生, 社長, お客様)
  if (
    slug === 'keigo-sonkeigo' ||
    slug === 'sonkeigo' ||
    slug === 'o-ni-naru' ||
    slug === 'jgc-n5-53' ||
    slug === 'jgc-n4-147' ||
    slug === 'jgc-n4-148' ||
    slug === 'jgc-n4-149' ||
    slug === 'jgc-n3-413' ||
    (leadingJa === 'お' && (trailingJa === 'になります' || trailingJa === 'になる')) ||
    (leadingJa === 'ご' && (trailingJa === 'になります' || trailingJa === 'になる')) ||
    /(いらっしゃる|おっしゃる|なさる|くださる|召し上がる|ご覧になる|尊敬語|tôn kính ngữ)/.test(text)
  ) {
    return {
      register: 'sonkeigo',
      registerLabelVi: 'Tôn kính ngữ (尊敬語)',
      speakerRoleVi: 'Người dưới nói về hành động của người trên (Thầy cô / Sếp / Khách hàng)',
      subjectGuidanceVi: 'Chủ ngữ BẮT BUỘC là người trên (先生は / 社長は / お客様は) — tuyệt đối KHÔNG dùng cho bản thân (私は ❌).',
      usageCautionVi: 'Không dùng Tôn kính ngữ cho hành động của chính mình hay người trong công ty mình khi nói với khách.',
    };
  }

  // 2. Kenjougo (Khiêm nhường ngữ — hạ hành động của bản thân hướng tới người trên)
  if (
    slug === 'keigo-kenjougo' ||
    slug === 'kenjougo' ||
    slug === 'o-suru' ||
    slug === 'jgc-n5-55' ||
    slug === 'jgc-n4-146' ||
    slug === 'te-kudasaru-te-itadaku' ||
    (leadingJa === 'お' && (trailingJa === 'します' || trailingJa === 'する')) ||
    (leadingJa === 'ご' && (trailingJa === 'します' || trailingJa === 'する')) ||
    /(さしあげる|いたす|申す|参る|伺う|拝見|いただく|謙譲語|khiêm nhường ngữ)/.test(text)
  ) {
    return {
      register: 'kenjougo',
      registerLabelVi: 'Khiêm nhường ngữ (謙譲語)',
      speakerRoleVi: 'Bản thân (người dưới) hạ hành động của mình khi hướng tới người trên',
      subjectGuidanceVi: 'Chủ ngữ là bản thân / phía mình (私が / 私は) — tuyệt đối KHÔNG dùng cho hành động của sếp/thầy cô (先生が ❌).',
      usageCautionVi: 'Dùng để thể hiện sự khiêm tốn khi mình làm việc gì đó liên quan/hướng tới cấp trên hoặc khách hàng.',
    };
  }

  // 3. Formal / Written Japanese (Trang trọng / Văn viết N2–N1)
  if (
    /(にあたって|に際して|ざるを得ない|をもって|のみならず|にもかかわらず|にかかわらず|において|に関して|に対して|こととて|ごとき|に堪えない|に足る|trang trọng|văn viết)/.test(
      text
    )
  ) {
    return {
      register: 'formal_written',
      registerLabelVi: 'Trang trọng / Văn viết',
      speakerRoleVi: 'Văn bản hành chính, báo chí, phát biểu hội nghị',
      subjectGuidanceVi: 'Phù hợp trong bài viết, báo cáo, diễn thuyết; hạn chế dùng trong hội thoại thân mật hằng ngày.',
      usageCautionVi: null,
    };
  }

  // 4. Casual / Peer (Thân mật / Suồng sã)
  if (
    /(ちゃう|じゃう|なきゃ|なくちゃ|てる|ってば|っけ|命令形|禁止形|thân mật|suồng sã|khẩu ngữ)/.test(text) ||
    /^(だ|じゃない|だった|ちゃう)$/.test(trailingJa)
  ) {
    return {
      register: 'casual_peer',
      registerLabelVi: 'Thân mật / Bạn bè',
      speakerRoleVi: 'Giữa bạn bè thân thiết, người trong gia đình hoặc cấp trên nói với cấp dưới',
      subjectGuidanceVi: 'KHÔNG dùng dạng suồng sã này với thầy cô, cấp trên hoặc khách hàng; hãy chuyển sang thể lịch sự (です/ます).',
      usageCautionVi: 'Tránh dùng trong môi trường công sở hoặc giao tiếp với người lớn tuổi.',
    };
  }

  // 5. Standard Polite (Lịch sự tiêu chuẩn — 丁寧語)
  return {
    register: 'teineigo',
    registerLabelVi: 'Lịch sự tiêu chuẩn (丁寧語)',
    speakerRoleVi: 'Giao tiếp xã giao thông thường (đồng nghiệp, người quen, thầy cô, người lạ)',
    subjectGuidanceVi: 'An toàn và tự nhiên trong hầu hết hoàn cảnh giao tiếp hằng ngày ở Nhật.',
    usageCautionVi: null,
  };
}

const VOLITIONAL_GRAMMAR_RE =
  /(たい|ください|ましょう|つもり|ようと思|ておく|ておきます|てある|に行きます|に行く|に来る|に来ます)/;

/**
 * Formats a concise POS prefix label (e.g. "V", "N", "Aい · Aな", "N · Aい · Aな")
 * to display BEFORE a grammar title so learners immediately know which word types attach to it.
 */
export function buildGrammarPosPrefixLabel(wordTypeCodes: string[]): string {
  const hasV = wordTypeCodes.some((c) => c.startsWith('verb_'));
  const hasN = wordTypeCodes.some((c) => c.startsWith('noun_'));
  const hasAi = wordTypeCodes.includes('adj_i');
  const hasAna = wordTypeCodes.includes('adj_na');
  const parts: string[] = [];
  if (hasV) parts.push('Động từ (V)');
  if (hasN) parts.push('Danh từ (N)');
  if (hasAi) parts.push('Tính từ い');
  if (hasAna) parts.push('Tính từ な');
  return parts.join(' / ');
}

/**
 * Synthesizes a natural, accurate Vietnamese meaning for ANY combined (vocabulary + grammar) phrase
 * — e.g. `書いてもいい` -> `"viết cũng được / được phép viết"`, `食べたいです` -> `"muốn ăn"`,
 * `飲まなければいけない` -> `"phải uống"`, `高すぎる` -> `"quá đắt"`.
 */
export function composeVietnameseCombinedMeaning(params: {
  grammar?: Partial<Pick<GrammarItem, 'slug' | 'titleJa' | 'meaningVi'>>;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  trailingJa: string;
  leadingJa: string;
  expectedSegmentKanji: string;
}): string {
  const { grammar, rule, vocabulary, trailingJa, leadingJa, expectedSegmentKanji } = params;
  const slug = grammar?.slug ?? '';
  const titleJa = grammar?.titleJa ?? '';
  const gMeaning = (grammar?.meaningVi ?? '').trim();
  const wordVi = cleanGlossVi(vocabulary.primaryMeaningVi);
  const wt = vocabulary.wordTypeCode;
  const isVerb = wt.startsWith('verb_');
  const isNoun = wt.startsWith('noun_');
  const isAdj = wt === 'adj_i' || wt === 'adj_na';

  // 1. Demonstrative pronouns & determiners
  if (slug === 'kore-sore-are-dore' || /^(これ|それ|あれ|どれ)\s*\//.test(titleJa)) {
    return isNoun ? `đây là ${wordVi}` : `${wordVi} cái này`;
  }
  if (slug === 'kono-sono-ano-dono' || /^(この|その|あの|どの)\s*\//.test(titleJa)) {
    return `${wordVi} này`;
  }
  if (slug === 'koko-soko-asoko-doko' || /^(ここ|そこ|あそこ|どこ)\s*\//.test(titleJa)) {
    if (isNoun) return `ở đây là ${wordVi}`;
    return leadingJa.includes('に') || leadingJa.includes('へ') ? `${wordVi} đến đây` : `${wordVi} tại đây`;
  }
  if (slug === 'nani-ka-dare-ka-doko-ka') {
    return `${wordVi} thứ gì đó`;
  }
  if (slug === 'nani-mo-nai-dare-mo-nai' || leadingJa === '何も') {
    return `không ${wordVi} gì cả`;
  }

  // 2. Sentence-initial conjunctions
  if (leadingJa.endsWith('、')) {
    const conjVi = gMeaning ? cleanGlossVi(gMeaning) : leadingJa.replace(/、$/, '');
    return `${conjVi}, ${wordVi}`;
  }

  // 3. Core JLPT N5–N1 grammar patterns (exact natural Vietnamese phrasing)
  if (/てもいい|でもいい/.test(trailingJa) || slug === 'te-mo-ii-desu') return `${wordVi} cũng được / được phép ${wordVi}`;
  if (/てはいけ|ではいけ/.test(trailingJa) || slug === 'te-wa-ikemasen') return `không được ${wordVi}`;
  if (/なくてもいい/.test(trailingJa) || slug === 'nakutemo-ii') return `không cần ${wordVi} cũng được`;
  if (/なければなら|なければいけ|なくてはいけ/.test(trailingJa) || slug.includes('nakereba')) return `phải ${wordVi}`;
  if (/ないでください/.test(trailingJa) || slug === 'naide-kudasai') return `xin đừng ${wordVi}`;
  if (/てください|ください$/.test(trailingJa) && isVerb) return `hãy ${wordVi}`;
  if (/をください/.test(trailingJa)) return `xin cho tôi ${wordVi}`;
  if (/たいです$|たい$|たいと思/.test(trailingJa) || slug === 'tai') return `muốn ${wordVi}`;
  if (/すぎる|すぎます/.test(trailingJa) || slug === 'sugiru') return isAdj ? `quá ${wordVi}` : `${wordVi} quá nhiều / quá mức`;
  if (/やすい/.test(trailingJa)) return `dễ ${wordVi}`;
  if (/にくい/.test(trailingJa)) return `khó ${wordVi}`;
  if (/がたい/.test(trailingJa)) return `rất khó để ${wordVi}`;
  if (/かねる|かねます/.test(trailingJa)) return `khó lòng ${wordVi} được`;
  if (/ことができる|ことができます/.test(trailingJa) || slug.includes('koto-ga-deki')) return `có thể ${wordVi}`;
  if (/ことがある|ことがあります/.test(trailingJa) && rule.requiredConjugation === 'ta') return `đã từng ${wordVi}`;
  if (/ことがある|ことがあります/.test(trailingJa)) return `thỉnh thoảng ${wordVi}`;
  if (/ている|ています|いる$|います$/.test(trailingJa) && rule.requiredConjugation === 'te') {
    const vClasses = isVerb ? classifyVerbSemanticClasses(vocabulary) : new Set<VerbSemanticClass>();
    const wKey = vocabulary.kanji || vocabulary.hiragana;
    if (wKey === '知る' || vocabulary.hiragana === 'しる') {
      return leadingJa === 'まだ' ? 'vẫn còn biết' : 'biết (trạng thái nhận thức)';
    }
    if (vClasses.has('change_of_state')) {
      return leadingJa === 'まだ' ? `vẫn đang trong trạng thái ${wordVi}` : `đã ${wordVi} / đang trong trạng thái ${wordVi}`;
    }
    return leadingJa === 'まだ' ? `vẫn đang ${wordVi}` : `đang ${wordVi}`;
  }
  if (/ていない|ていません|いない$|いません$/.test(trailingJa) && rule.requiredConjugation === 'te') {
    return leadingJa === 'まだ' ? `vẫn chưa ${wordVi}` : `không đang / chưa ${wordVi}`;
  }
  if (/てみる|てみます|みる$|みます$/.test(trailingJa) && rule.requiredConjugation === 'te') return `thử ${wordVi}`;
  if (/てしまう|てしまいます|しまう$|しまいます$/.test(trailingJa) && rule.requiredConjugation === 'te') return `lỡ ${wordVi} mất / ${wordVi} xong hết`;
  if (/ておく|ておきます|おく$|おきます$/.test(trailingJa) && rule.requiredConjugation === 'te') return `${wordVi} sẵn trước`;
  if (/てある|てあります|ある$|あります$/.test(trailingJa) && rule.requiredConjugation === 'te') return `đã được ${wordVi} sẵn`;
  if (/てくる|てきます/.test(trailingJa)) return `bắt đầu / dần dần ${wordVi}`;
  if (/ていく|ていきます/.test(trailingJa)) return `tiếp tục ${wordVi} về sau`;
  if (/てから|から$/.test(trailingJa) && rule.requiredConjugation === 'te') return `sau khi ${wordVi} xong`;
  if (/あとで|後で/.test(trailingJa)) return isNoun ? `sau ${wordVi}` : `sau khi ${wordVi}`;
  if (/前に|まえに/.test(trailingJa)) return isNoun ? `trước ${wordVi}` : `trước khi ${wordVi}`;
  if (/ながら/.test(trailingJa)) return isVerb ? `vừa ${wordVi} vừa...` : `tuy ${wordVi} nhưng...`;
  if (/つもり/.test(trailingJa)) return /ない|なかった/.test(trailingJa) ? `không có ý định ${wordVi}` : `dự định ${wordVi}`;
  if (/ほうがいい|ほうがよい/.test(trailingJa)) return `nên ${wordVi} thì hơn`;
  if (/に行く|に行きます/.test(trailingJa)) return `đi để ${wordVi}`;
  if (/に来る|に来ます/.test(trailingJa)) return `đến để ${wordVi}`;
  if (/始める/.test(trailingJa)) return `bắt đầu ${wordVi}`;
  if (/終わる/.test(trailingJa)) return `${wordVi} xong`;
  if (/続ける/.test(trailingJa)) return `tiếp tục ${wordVi}`;
  if (/出す/.test(trailingJa)) return `bỗng nhiên ${wordVi}`;
  if (/かもしれない|かもしれません/.test(trailingJa)) return `có lẽ ${wordVi}`;
  if (/はずだ|はずです/.test(trailingJa)) return `chắc hẳn là ${wordVi}`;
  if (/べきだ|べきです/.test(trailingJa)) return `nên / đáng lẽ phải ${wordVi}`;
  if (/わけがない/.test(trailingJa)) return `không đời nào ${wordVi}`;
  if (/わけではない/.test(trailingJa)) return `không hẳn là ${wordVi}`;
  if (/に違いない/.test(trailingJa)) return `chắc chắn là ${wordVi}`;
  if (/と思う|と思います/.test(trailingJa)) return `nghĩ là ${wordVi}`;
  if (/そうだ|そうです/.test(trailingJa)) return `nghe nói / trông có vẻ ${wordVi}`;
  if (/ようだ|ようです|みたい/.test(trailingJa)) return `hình như / giống như ${wordVi}`;
  if (/らしい/.test(trailingJa)) return `nghe nói / ra dáng ${wordVi}`;
  if (/せいで/.test(trailingJa)) return `tại vì ${wordVi}`;
  if (/おかげで/.test(trailingJa)) return `nhờ có ${wordVi}`;
  if (/ために|ため$/.test(trailingJa)) return `để / vì ${wordVi}`;
  if (/代わりに|かわりに/.test(trailingJa)) return `thay vì ${wordVi}`;
  if (/たびに/.test(trailingJa)) return `mỗi lần ${wordVi}`;
  if (/とおりに/.test(trailingJa)) return `đúng như ${wordVi}`;
  if (/ものの/.test(trailingJa)) return `tuy ${wordVi} nhưng...`;
  if (/のに$/.test(trailingJa)) return `dù ${wordVi} vậy mà...`;
  if (/ので$/.test(trailingJa) || (trailingJa === 'から' && !isNoun)) return `vì ${wordVi} nên...`;
  if (/けど$|けれど/.test(trailingJa)) return `${wordVi} nhưng...`;
  if (/ても$|でも$/.test(trailingJa)) return `dù ${wordVi} cũng...`;
  if (/たら$|かったら$/.test(trailingJa)) return `nếu / sau khi ${wordVi}`;
  if (/なら$/.test(trailingJa)) return `nếu là ${wordVi}`;
  if (/ずに$/.test(trailingJa)) return `mà không ${wordVi}`;
  if (/について|に関して/.test(trailingJa)) return `về ${wordVi}`;
  if (/に対して/.test(trailingJa)) return `đối với ${wordVi}`;
  if (/にとって/.test(trailingJa)) return `đối với ${wordVi}`;
  if (/として/.test(trailingJa)) return `với tư cách là ${wordVi}`;
  if (/によって/.test(trailingJa)) return `bằng / tùy theo / do ${wordVi}`;
  if (/があります|がある/.test(trailingJa)) return `có ${wordVi}`;
  if (/がいます|がいる/.test(trailingJa)) return `có ${wordVi}`;
  if (/にある/.test(trailingJa)) return `có ở ${wordVi}`;
  if (/にいる/.test(trailingJa)) return `đang ở ${wordVi}`;
  if (/が好き/.test(trailingJa)) return `thích ${wordVi}`;
  if (/が嫌い/.test(trailingJa)) return `ghét ${wordVi}`;
  if (/が上手/.test(trailingJa)) return `giỏi ${wordVi}`;
  if (/が下手/.test(trailingJa)) return `kém ${wordVi}`;
  if (/をあげる|にあげる/.test(trailingJa)) return trailingJa.startsWith('に') ? `tặng cho ${wordVi}` : `tặng ${wordVi}`;
  if (/をなさる/.test(trailingJa)) return `làm ${wordVi} (tôn kính ngữ)`;
  if (/にいらっしゃる/.test(trailingJa)) return `ở / đến ${wordVi} (tôn kính ngữ)`;
  if (leadingJa === 'お' && trailingJa === 'になります') return `${wordVi} (tôn kính ngữ)`;
  if (leadingJa === 'お' && trailingJa === 'します') return `${wordVi} (khiêm nhường ngữ)`;
  if (leadingJa === 'あまり') return `không ${wordVi} lắm`;
  if (leadingJa === 'ぜんぜん') return `hoàn toàn không ${wordVi}`;
  if (leadingJa === 'もう') return `đã ${wordVi} rồi`;
  if (leadingJa === 'まだ') return `vẫn ${wordVi}`;
  if (leadingJa === 'なかなか') return `mãi mà không ${wordVi}`;
  if (/しか$/.test(trailingJa)) return `chỉ ${wordVi} (mà thôi)`;
  if (/だけ$/.test(trailingJa)) return `chỉ ${wordVi}`;
  if (/より$/.test(trailingJa)) return `hơn ${wordVi}`;
  if (/も$/.test(trailingJa) && isNoun) return `${wordVi} cũng...`;
  if (/の$/.test(trailingJa) && isNoun) return `của ${wordVi}`;
  if (/を$/.test(trailingJa) && isNoun) return `${wordVi} (tân ngữ)`;
  if (/に$/.test(trailingJa) && isNoun) return `vào / ở / cho ${wordVi}`;
  if (/で$/.test(trailingJa) && isNoun) return slug === 'de-means' ? `bằng ${wordVi}` : `tại ${wordVi}`;
  if (/へ$/.test(trailingJa) && isNoun) return `hướng tới ${wordVi}`;
  if (/と$/.test(trailingJa) && isNoun) return `cùng với ${wordVi}`;
  if (/です$/.test(trailingJa) && isNoun) return `là ${wordVi}`;
  if (/ではない|ではありません|じゃない/.test(trailingJa)) return `không phải là ${wordVi}`;
  if (/くない|くないです/.test(expectedSegmentKanji) && isAdj) return `không ${wordVi}`;
  if (/かった/.test(expectedSegmentKanji) && isAdj) return `đã ${wordVi}`;

  // Pure verb voice/tense conjugations (when trailingJa is empty)
  if (!trailingJa && !leadingJa) {
    if (rule.requiredConjugation === 'potential') return `có thể ${wordVi}`;
    if (rule.requiredConjugation === 'passive') return `bị / được ${wordVi}`;
    if (rule.requiredConjugation === 'causative') return `bắt / cho ${wordVi}`;
    if (rule.requiredConjugation === 'causative_passive') return `bị bắt ${wordVi}`;
    if (rule.requiredConjugation === 'volitional' || rule.requiredConjugation === 'polite_volitional') return `cùng ${wordVi} nhé`;
    if (rule.requiredConjugation === 'nai' || rule.requiredConjugation === 'masu_negative') return `không ${wordVi}`;
    if (rule.requiredConjugation === 'ta' || rule.requiredConjugation === 'masu_past') return `đã ${wordVi}`;
    if (rule.requiredConjugation === 'conditional_ba') return `nếu ${wordVi} thì...`;
    if (rule.requiredConjugation === 'conditional_tara') return `nếu / sau khi ${wordVi}`;
    if (rule.requiredConjugation === 'imperative') return `hãy ${wordVi} đi!`;
    if (rule.requiredConjugation === 'prohibitive') return `cấm ${wordVi}!`;
  }

  // 4. Smart general fallback: weave `wordVi` naturally into `grammar.meaningVi`
  if (gMeaning) {
    const cleanG = cleanGlossVi(gMeaning);
    if (/(làm gì|làm v|v1|v2|\bn\b|\.\.\.|…)/i.test(cleanG)) {
      return cleanG
        .replace(/làm gì đó|làm gì|làm v1|làm v|v1|v2/gi, wordVi)
        .replace(/\bN\b/g, wordVi)
        .replace(/\.\.\.|…/g, ` ${wordVi} `)
        .replace(/\s+/g, ' ')
        .trim();
    }
    return `${cleanG} (${wordVi})`;
  }
  return wordVi;
}
/**
 * Semantic compatibility gate called by `filterCompatibleVocabulary` so meaningless
 * pairings like `運動にある` / `仕事にある` / `いいえを確認します` / `あのを確認します`
 * or redundant action+action combos (`行きに行く`, `降ってください`, `仕事をください`)
 * NEVER appear in the compatible vocabulary pool!
 */
export function isSemanticallyCompatiblePair(
  grammar:
    | Partial<
        Pick<
          GrammarItem,
          'id' | 'slug' | 'titleJa' | 'meaningVi' | 'summaryVi' | 'detailedExplanationVi' | 'nuanceVi'
        >
      >
    | undefined,
  rule: GrammarCompatibilityRule,
  vocab: VocabularyItem
): boolean {
  const slug = grammar?.slug ?? '';
  const titleJa = (grammar?.titleJa ?? '').trim();
  const suffixJa = (rule.suffixJa || '').trim();
  const wt = vocab.wordTypeCode;
  const isNoun = wt.startsWith('noun_');
  const isVerb = wt.startsWith('verb_');
  const wordKey = (vocab.kanji || vocab.hiragana || '').trim();
  const wordHira = (vocab.hiragana || '').trim();

  // 0. Block misclassified interjections, greetings, determiners, adverbs, and fixed expressions from ALL noun grammar slots!
  if (isNoun && !isRealCombinableNoun(vocab)) {
    return false;
  }

  // 1. Verb-voice grammars (passive / causative / causative-passive) MUST NOT pair with nouns!
  if (
    isNoun &&
    (suffixJa === 'はに' ||
      slug === 'jgc-n4-247' ||
      slug === 'jgc-n4-248' ||
      slug === 'jgc-n4-249' ||
      /^(～)?(受身形|使役形|使役受身形)$/.test(titleJa))
  ) {
    return false;
  }

  // 2. Lesson-content-aware semantic domain enforcement for ALL noun grammars!
  if (isNoun) {
    const req = inferRequiredNounDomainsFromLesson(grammar, rule);
    if (req) {
      const domains = classifyNounSemanticDomains(vocab);
      // Languages cannot be physically gifted/bought via をください / をあげる / をさしあげる / がほしい
      if (
        LANGUAGE_SUFFIX_RE.test((vocab.kanji ?? '').trim()) &&
        (slug === 'o-kudasai' ||
          slug === 'ga-hoshii' ||
          slug === 'ageru-kureru-morau' ||
          suffixJa === 'をください' ||
          suffixJa === 'をさしあげる' ||
          suffixJa === 'をくださる' ||
          suffixJa === 'にをあげる')
      ) {
        return false;
      }
      if (req.excluded && req.excluded.some((d) => domains.has(d))) {
        return false;
      }
      if (req.allowed && !req.allowed.some((d) => domains.has(d))) {
        return false;
      }
    }
  }

  // 3. Verb aspectual, pragmatic & keigo guards:
  //    Distinguishes existence, stative, change_of_state, psychological, motion, and keigo_suppletive verbs!
  if (isVerb) {
    const vClasses = classifyVerbSemanticClasses(vocab);

    // 3a. Demonstrative object pronouns (これ/それ/あれ/どれ): only transitive verbs or ある
    if (slug === 'kore-sore-are-dore' || /^(これ|それ|あれ|どれ)\s*\/\s*/.test(titleJa)) {
      return isLikelyTransitiveVerb(vocab) || wordKey === 'ある' || wordHira === 'ある';
    }

    // 3b. Keigo お～になる (Sonkeigo) & お～する (Kenjougo):
    //     Block suppletive keigo verbs (行く/来る/いる/見る/言う/食べる/する/知る/寝る/着る), Group 3 ～する verbs, and non-volitional verbs!
    if (
      slug === 'keigo-sonkeigo' ||
      slug === 'keigo-kenjougo' ||
      slug === 'o-ni-naru' ||
      slug === 'o-suru' ||
      (rule.prefixJa === 'お' && /(になる|になります|する|します)/.test(suffixJa)) ||
      (titleJa.includes('おVになります') || titleJa.includes('おVします'))
    ) {
      if (wt === 'verb_group3') return false; // Group 3 uses ごNになる / ごNする, NOT お勉強しになる!
      if (vClasses.has('keigo_suppletive') || vClasses.has('existence') || vClasses.has('stative')) return false;
      if (NON_VOLITIONAL_VERBS.has(wordKey) || NON_VOLITIONAL_VERBS.has(wordHira)) return false;
    }

    // 3c. Progressive / Resultative ～ている: NEVER pair with existence verbs (ある/いる) or pure stative verbs (要る)
    if (
      slug === 'te-iru' ||
      slug === 'te-imasu' ||
      slug === 'jgc-n4-257' ||
      (rule.requiredConjugation === 'te' && (suffixJa === 'いる' || suffixJa === 'います'))
    ) {
      if (vClasses.has('existence') || wordKey === 'できる' || wordKey === '要る') return false;
    }

    // 3d. Simultaneous durative ～ながら: ONLY durative volitional verbs (NEVER existence, stative, or instantaneous change_of_state like 死ぬ/着く/結婚する!)
    if (slug === 'nagara' || (rule.followingClauseType === 'simultaneous_action' && suffixJa === 'ながら')) {
      if (vClasses.has('existence') || vClasses.has('stative') || vClasses.has('change_of_state')) return false;
    }

    // 3e. Purpose-of-movement (～に行く / ～に来る): NEVER pair with motion verbs (行きに行く!) or non-volitional/existence/stative verbs
    if (
      slug === 'ni-ikimasu-purpose' ||
      slug === 'ni-iku' ||
      slug === 'jgc-n5-214' ||
      slug === 'jgc-n5-22' ||
      suffixJa === 'に行きます' ||
      suffixJa === 'に行く' ||
      suffixJa === 'に来る'
    ) {
      if (vClasses.has('motion') || vClasses.has('existence') || vClasses.has('stative') || vClasses.has('change_of_state')) return false;
      if (NON_VOLITIONAL_VERBS.has(wordKey) || NON_VOLITIONAL_VERBS.has(wordHira)) return false;
    }

    // 3f. Volitional / command / intention / preparation grammars MUST NOT pair with existence, stative, or non-volitional verbs
    if (
      VOLITIONAL_GRAMMAR_RE.test(titleJa) ||
      VOLITIONAL_GRAMMAR_RE.test(suffixJa) ||
      ['tai', 'te-kudasai', 'naide-kudasai', 'mashou-invite', 'mashou', 'tsumori-desu', 'tsumori', 'te-okimasu', 'te-oku', 'te-aru', 'te-miru'].includes(slug)
    ) {
      if (vClasses.has('existence') || vClasses.has('stative')) return false;
      if (NON_VOLITIONAL_VERBS.has(wordKey) || NON_VOLITIONAL_VERBS.has(wordHira)) return false;
    }

    // 3g. Self-redundant & instantaneous-incompatible auxiliary verbs (始める / 終わる / 続ける / 忘れる / すぎる)
    if (suffixJa === '始める' && (vClasses.has('existence') || vClasses.has('stative') || vClasses.has('change_of_state') || ['始める', 'はじめる', '始まる', 'はじまる'].includes(wordKey))) return false;
    if (suffixJa === '終わる' && (vClasses.has('existence') || vClasses.has('stative') || vClasses.has('change_of_state') || ['終わる', 'おわる', '終える', 'おえる'].includes(wordKey))) return false;
    if (suffixJa === '続ける' && (vClasses.has('existence') || vClasses.has('stative') || vClasses.has('change_of_state') || ['続ける', 'つづける', '続く', 'つづく'].includes(wordKey))) return false;
    if (suffixJa === '忘れる' && (vClasses.has('existence') || vClasses.has('stative') || ['忘れる', 'わすれる'].includes(wordKey))) return false;
    if (suffixJa === 'すぎる' && (vClasses.has('existence') || vClasses.has('stative') || ['始まる', '終わる'].includes(wordKey))) return false;
  }

  return true;
}

/**
 * Sentence-initial conjunctions that MUST appear BEFORE the clause/predicate
 * (e.g. そして、勉強する — NEVER 勉強するそして).
 */
const SENTENCE_INITIAL_CONJUNCTIONS = new Set<string>([
  'そして',
  'しかし',
  'でも',
  'だから',
  'それで',
  'それから',
  'そこで',
  'それとも',
  'すなわち',
  'ところが',
  'その上',
  'それなのに',
  'それなら',
  'それにしても',
  'そう言えば',
  'そうすると',
  'さもないと',
  'あるいは',
  'もしくは',
  'また',
  'または',
  'しかも',
  'つまり',
  '要するに',
  'ただし',
  'なお',
  'ちなみに',
  'だが',
  'けれど',
  'けれども',
  'もっとも',
  'したがって',
  'ゆえに',
  'よって',
]);

const DEMONSTRATIVE_OBJECT_GROUP = ['これ', 'それ', 'あれ', 'どれ'] as const;
const DEMONSTRATIVE_PLACE_GROUP = ['ここ', 'そこ', 'あそこ', 'どこ'] as const;
const DEMONSTRATIVE_DETERMINER_GROUP = ['この', 'その', 'あの', 'どの'] as const;

const DEMONSTRATIVE_OBJECT_PRONOUNS = new Set<string>([
  'これ',
  'それ',
  'あれ',
  'どれ',
  '何か',
  'なにか',
]);

const DEMONSTRATIVE_PLACE_PRONOUNS = new Set<string>([
  'ここ',
  'そこ',
  'あそこ',
  'どこ',
  'どこか',
]);

const DEMONSTRATIVE_PERSON_PRONOUNS = new Set<string>([
  '誰か',
  'だれか',
]);

const PRE_NOUN_DETERMINERS = new Set<string>([
  'この',
  'その',
  'あの',
  'どの',
  'どんな',
  '約',
  'この上ない',
]);

const META_LABEL_SUFFIXES = new Set<string>([
  '辞書形',
  'い形容詞',
  'な形容詞',
  '尊敬語',
  '謙譲語',
  '丁寧語',
  '可能形',
  '受身形',
  '使役形',
]);

const DIRECTION_VERBS = new Set<string>([
  '行く', 'いく', '来る', 'くる', '帰る', 'かえる', '入る', 'はいる',
  '着く', 'つく', '乗る', 'のる', '登る', 'のぼる', '住む', 'すむ',
  'いる', 'ある', '座る', 'すわる', '立つ', 'たつ', '並ぶ', 'ならぶ',
  '向かう', 'むかう', '届く', 'とどく', '戻る', 'もどる', '通う', 'かよう',
  '留学する', 'りゅうがくする', '参加する', 'さんかする', '出席する', 'しゅっせきする',
]);

const COMMON_TRANSITIVE_OBJECT_VERBS = new Set<string>([
  '飲む', 'のむ', '食べる', 'たべる', '読む', 'よむ', '書く', 'かく',
  '見る', 'みる', '聞く', 'きく', '買う', 'かう', '売る', 'うる',
  '作る', 'つくる', '使う', 'つかう', '持つ', 'もつ', '取る', 'とる',
  '撮る', '開ける', 'あける', '閉める', 'しめる', '洗う', 'あらう',
  '選ぶ', 'えらぶ', '運ぶ', 'はこぶ', '送る', 'おくる', '渡す', 'わたす',
  '借りる', 'かりる', '貸す', 'かす', '返す', 'かえす', '忘れる', 'わすれる',
  '覚える', 'おぼえる', '調べる', 'しらべる', '考える', 'かんがえる', '知る', 'しる',
  '探す', 'さがす', '見つける', 'みつける', '置く', 'おく', '切る', 'きる',
  '消す', 'けす', 'つける', '捨てる', 'すてる', '直す', 'なおす', '説明する', 'せつめいする',
  '確認する', 'かくにんする', '準備する', 'じゅんびする', '利用する', 'りようする',
  '勉強する', 'べんきょうする', '練習する', 'れんしゅうする', '試す', 'ためす',
  'する', 'やる', 'もらう', 'あげる', 'くれる', '見せる', 'みせる',
]);

const ACTION_AT_PLACE_VERBS = new Set<string>([
  '食べる', 'たべる', '飲む', 'のむ', '勉強する', 'べんきょうする', '働く', 'はたらく',
  '遊ぶ', 'あそぶ', '待つ', 'まつ', '買う', 'かう', '読む', 'よむ', '書く', 'かく',
  '話す', 'はなす', '寝る', 'ねる', '休む', 'やすむ', '撮る', 'とる', '見る', 'みる',
  '聞く', 'きく', '作る', 'つくる', '練習する', 'れんしゅうする', '運動する', 'うんどうする',
  '泳ぐ', 'およぐ', '走る', 'はしる', '歩く', 'あるく', '使う', 'つかう',
]);

const VERB_OBJECT_CONTEXT: Record<string, { ja: string; kana: string; vi: string }> = {
  食べる: { ja: 'ご飯を', kana: 'ごはんを', vi: 'ăn cơm' },
  飲む: { ja: 'コーヒーを', kana: 'コーヒーを', vi: 'uống cà phê' },
  読む: { ja: '本を', kana: 'ほんを', vi: 'đọc sách' },
  書く: { ja: '手紙を', kana: 'てがみを', vi: 'viết thư' },
  見る: { ja: '映画を', kana: 'えいがを', vi: 'xem phim' },
  聞く: { ja: '音楽を', kana: 'おんがくを', vi: 'nghe nhạc' },
  買う: { ja: '新しい靴を', kana: 'あたらしいくつを', vi: 'mua đôi giày mới' },
  行く: { ja: '日本へ', kana: 'にほんへ', vi: 'đi đến Nhật Bản' },
  来る: { ja: '友達が家へ', kana: 'ともだちがいえへ', vi: 'bạn đến nhà' },
  帰る: { ja: '家へ', kana: 'いえへ', vi: 'về nhà' },
  勉強する: { ja: '日本語を', kana: 'にほんごを', vi: 'học tiếng Nhật' },
  話す: { ja: '日本語で', kana: 'にほんごで', vi: 'nói bằng tiếng Nhật' },
  泳ぐ: { ja: '海で', kana: 'うみで', vi: 'bơi ở biển' },
  走る: { ja: '公園を', kana: 'こうえんを', vi: 'chạy trong công viên' },
  寝る: { ja: '夜十一時に', kana: 'よるじゅういちじに', vi: 'ngủ lúc 11 giờ tối' },
  起きる: { ja: '毎朝六時に', kana: 'まいあさろくじに', vi: 'dậy lúc 6 giờ sáng' },
  作る: { ja: '料理を', kana: 'りょうりを', vi: 'nấu ăn' },
  使う: { ja: 'パソコンを', kana: 'パソコンを', vi: 'dùng máy tính' },
  待つ: { ja: '駅で友達を', kana: 'えきでともだちを', vi: 'chờ bạn ở nhà ga' },
  撮る: { ja: '写真を', kana: 'しゃしんを', vi: 'chụp ảnh' },
  弾く: { ja: 'ピアノを', kana: 'ピアノを', vi: 'chơi đàn piano' },
  運転する: { ja: '車を', kana: 'くるまを', vi: 'lái ô tô' },
  練習する: { ja: '毎日会話を', kana: 'まいにちかいわを', vi: 'luyện hội thoại mỗi ngày' },
  準備する: { ja: '旅行を', kana: 'りょこうを', vi: 'chuẩn bị chuyến du lịch' },
};

function normalizeParallelSuffix(
  suffixJa: string,
  suffixKana: string,
  titleJa: string
): { suffixJa: string; suffixKana: string; isParallelPair: boolean } {
  const s = suffixJa.trim();
  const sk = (suffixKana || s).trim();
  const hasDoubleTilde = (titleJa.match(/[～〜~]/g) ?? []).length >= 2;
  if (!hasDoubleTilde || s.length < 2) {
    return { suffixJa: s, suffixKana: sk, isParallelPair: false };
  }
  if (s.length % 2 === 0) {
    const half = s.slice(0, s.length / 2);
    if (half === s.slice(s.length / 2) && !['つつ', 'まま', 'ぎり', 'きり'].includes(s)) {
      const halfKana =
        sk.length % 2 === 0 && sk.slice(0, sk.length / 2) === sk.slice(sk.length / 2)
          ? sk.slice(0, sk.length / 2)
          : resolveSegmentKana(half);
      return { suffixJa: half, suffixKana: halfKana, isParallelPair: true };
    }
  }
  if (s === 'でもありでもある') {
    return { suffixJa: 'でもあり', suffixKana: 'でもあり', isParallelPair: true };
  }
  return { suffixJa: s, suffixKana: sk, isParallelPair: false };
}

/**
 * Extracts interchangeable suffix variants from slash-separated grammar titles
 * e.g. `～に / ～へ` -> ['に', 'へ'], `～くらい / ～ぐらい` -> ['くらい', 'ぐらい'],
 * `～ではありません / ～じゃない` -> ['ではありません', 'じゃない'], `～が好き / ～が嫌い` -> ['が好き', 'が嫌い'].
 */
function extractSlashSuffixVariants(titleJa: string, primarySuffixJa: string): string[] {
  if (!titleJa.includes('/') && !titleJa.includes('／')) return [];
  const baseTitle = titleJa.replace(/[（(][^）)]*[）)]/g, '').trim();
  const parts = baseTitle
    .split(/[\/／]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return [];

  const variants: string[] = [];
  for (const part of parts) {
    // Strip leading placeholder markers: ～, ~, 〜, N, V, Vる, Vた, Vて, Aい, Aな
    const cleaned = part
      .replace(/^[～〜~]+/, '')
      .replace(/^(N1|N2|N|V普通形|Vる|Vた|Vて|Vます|Vない|V|Aい|Aな|A)/, '')
      .replace(/[～〜~]+$/, '')
      .trim();
    if (!cleaned || cleaned.length > 14) continue;
    // Skip if it looks like a pure Japanese grammar note or contains spaces/ASCII
    if (/[A-Za-z\s]/.test(cleaned)) continue;
    variants.push(cleaned);
  }
  // Only return if the primarySuffixJa matches or overlaps with at least one extracted variant
  if (
    primarySuffixJa &&
    variants.some((v) => v === primarySuffixJa || primarySuffixJa.endsWith(v) || v.endsWith(primarySuffixJa))
  ) {
    return uniqueStrings(variants);
  }
  return [];
}

function getPositionLabelVi(position: GrammarPositionType): string {
  switch (position) {
    case 'sentence_initial':
      return 'Đầu câu / Đầu mệnh đề (Liên từ)';
    case 'pre_word_argument':
      return 'Đứng trước động từ / danh từ (+ trợ từ)';
    case 'pre_noun_modifier':
      return 'Định ngữ đứng trước danh từ';
    case 'pre_predicate_adverb':
      return 'Phó từ đứng trước vị ngữ';
    case 'post_word_suffix':
      return 'Đứng sau từ đã chia thể (Trợ từ / Đuôi mẫu)';
    case 'mid_clause_connector':
      return 'Giữa câu (Nối 2 vế / mệnh đề)';
    case 'circumfix':
      return 'Khung bao hai đầu (Tiền tố + Từ + Hậu tố)';
    case 'conjugation_only':
      return 'Chia thể trực tiếp trên từ';
    case 'flexible':
      return 'Vị trí linh hoạt theo ngữ cảnh';
  }
}

function isLikelyTransitiveVerb(vocab: VocabularyItem): boolean {
  if (vocab.transitivity === 'transitive' || vocab.transitivity === 'both') return true;
  if (vocab.transitivity === 'intransitive') return false;
  const key = vocab.kanji || vocab.hiragana;
  return COMMON_TRANSITIVE_OBJECT_VERBS.has(key) || COMMON_TRANSITIVE_OBJECT_VERBS.has(vocab.hiragana);
}

function isDirectionVerb(vocab: VocabularyItem): boolean {
  const key = vocab.kanji || vocab.hiragana;
  return DIRECTION_VERBS.has(key) || DIRECTION_VERBS.has(vocab.hiragana);
}

function isActionAtPlaceVerb(vocab: VocabularyItem): boolean {
  const key = vocab.kanji || vocab.hiragana;
  return ACTION_AT_PLACE_VERBS.has(key) || ACTION_AT_PLACE_VERBS.has(vocab.hiragana);
}

function uniqueStrings(arr: string[]): string[] {
  return Array.from(new Set(arr.filter((s) => s.trim().length > 0)));
}

/**
 * CORE STRUCTURAL JAPANESE COMPOSITION ENGINE
 *
 * Analyzes grammar function, sentence position, combination constraints, word transitivity/POS,
 * semantic domain, multi-variant `/` alternatives, and required particles directly from existing
 * DB metadata WITHOUT mutating stored vocabulary or grammar.
 */
export function resolveGrammarComposition(params: {
  grammar?: Partial<Pick<GrammarItem, 'id' | 'slug' | 'titleJa' | 'meaningVi' | 'summaryVi' | 'detailedExplanationVi' | 'nuanceVi' | 'patterns'>>;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  conjugation: ConjugationOutput;
}): GrammarCompositionPlan {
  const core = resolveGrammarCompositionCore(params);
  const expectedSegmentMeaningVi = composeVietnameseCombinedMeaning({
    grammar: params.grammar,
    rule: params.rule,
    vocabulary: params.vocabulary,
    trailingJa: core.trailingJa,
    leadingJa: core.leadingJa,
    expectedSegmentKanji: core.expectedSegmentKanji,
  });

  // 4-factor quality gate: Structure, Semantics, Context, Naturalness
  const isSemanticOk = isSemanticallyCompatiblePair(params.grammar, params.rule, params.vocabulary);
  const hasFullContext =
    core.suggestedFullSentenceJa.length >= 6 &&
    core.suggestedFullSentenceJa.endsWith('。') &&
    !/[~～〜\[\]]/.test(core.suggestedFullSentenceJa);
  const structure = 100;
  const semantics = !isSemanticOk ? 0 : core.needsVerification ? 70 : 100;
  const context = hasFullContext ? (core.needsVerification ? 75 : 95) : 65;
  const naturalness = !isSemanticOk ? 0 : core.needsVerification ? 72 : 96;
  const overall = Math.round((structure + semantics + context + naturalness) / 4);
  const tier = !isSemanticOk ? 'incompatible' : core.needsVerification ? 'conditional' : 'compatible';

  const socialContext = inferSocialRegister({
    grammar: params.grammar,
    leadingJa: core.leadingJa,
    trailingJa: core.trailingJa,
  });

  // Enforce proper social-hierarchy subject in example sentences for Sonkeigo & Kenjougo!
  let suggestedFullSentenceJa = core.suggestedFullSentenceJa;
  let suggestedFullSentenceKana = core.suggestedFullSentenceKana;
  let suggestedFullSentenceVi = core.suggestedFullSentenceVi;

  if (socialContext.register === 'sonkeigo' && !/^(先生|社長|お客様|部長)/.test(suggestedFullSentenceJa)) {
    suggestedFullSentenceJa = `先生は${suggestedFullSentenceJa}`;
    suggestedFullSentenceKana = `せんせいは${suggestedFullSentenceKana}`;
    suggestedFullSentenceVi = `Thầy/cô ${suggestedFullSentenceVi.charAt(0).toLowerCase() + suggestedFullSentenceVi.slice(1)}`;
  } else if (socialContext.register === 'kenjougo' && !/^(私|わたし)/.test(suggestedFullSentenceJa)) {
    suggestedFullSentenceJa = `私が${suggestedFullSentenceJa}`;
    suggestedFullSentenceKana = `わたしが${suggestedFullSentenceKana}`;
    suggestedFullSentenceVi = `Em/tôi ${suggestedFullSentenceVi.charAt(0).toLowerCase() + suggestedFullSentenceVi.slice(1)}`;
  }

  return {
    ...core,
    suggestedFullSentenceJa,
    suggestedFullSentenceKana,
    suggestedFullSentenceVi,
    expectedSegmentMeaningVi,
    quality: {
      tier,
      scores: { structure, semantics, context, naturalness, overall },
      conditionalNoteVi: core.needsVerification ? core.verificationReasonVi : null,
      missingDataFlag: !hasFullContext,
    },
    socialContext,
  };
}

function resolveGrammarCompositionCore(params: {
  grammar?: Partial<Pick<GrammarItem, 'id' | 'slug' | 'titleJa' | 'meaningVi' | 'patterns'>>;
  rule: GrammarCompatibilityRule;
  vocabulary: VocabularyItem;
  conjugation: ConjugationOutput;
}): Omit<GrammarCompositionPlan, 'expectedSegmentMeaningVi'> {
  const { grammar, rule, vocabulary, conjugation } = params;
  const slug = grammar?.slug ?? '';
  const titleJa = (grammar?.titleJa ?? '').trim();
  const formulaJa = grammar?.patterns?.[0]?.formulaJa ?? '';
  const wt = vocabulary.wordTypeCode;
  const isVerb = wt.startsWith('verb_');
  const isNoun = wt.startsWith('noun_');
  const isAdj = wt === 'adj_i' || wt === 'adj_na';
  const meaningShort = cleanGlossVi(vocabulary.primaryMeaningVi);
  const wordKey = vocabulary.kanji || vocabulary.hiragana;

  let rawPrefixJa = (rule.prefixJa || '').trim();
  let rawSuffixJa = (rule.suffixJa || '').trim();
  let rawSuffixKana = (rule.suffixKana || rawSuffixJa).trim();

  const analysisStepsVi: string[] = [];

  // =========================================================================
  // CASE 1: Sentence-initial Conjunctions (そして, しかし, だから, そこで, ところが, その上...)
  // =========================================================================
  const isSentenceConnectorFormula = /Sentence\s*\+\s*[^\+]+\s*\+\s*Sentence/i.test(formulaJa);
  const candidateConj = rawPrefixJa || rawSuffixJa || titleJa.replace(/[～〜~\s]/g, '');
  if (
    SENTENCE_INITIAL_CONJUNCTIONS.has(candidateConj) ||
    (isSentenceConnectorFormula && !rawPrefixJa && rawSuffixJa && !rawSuffixJa.includes('か'))
  ) {
    const conjJa = SENTENCE_INITIAL_CONJUNCTIONS.has(candidateConj) ? candidateConj : rawSuffixJa;
    const conjKana = resolveSegmentKana(conjJa);
    const leadingJa = `${conjJa}、`;
    const leadingKana = `${conjKana}、`;
    const expectedSegmentKanji = `${leadingJa}${conjugation.conjugatedKanji}`;
    const expectedSegmentKana = `${leadingKana}${conjugation.conjugatedKana}`;
    const noCommaKanji = `${conjJa}${conjugation.conjugatedKanji}`;
    const noCommaKana = `${conjKana}${conjugation.conjugatedKana}`;

    const obj = isVerb ? (VERB_OBJECT_CONTEXT[wordKey] ?? { ja: '', kana: '', vi: '' }) : { ja: '', kana: '', vi: '' };
    const predJa = isNoun ? `${conjugation.conjugatedKanji}です` : `${obj.ja}${conjugation.conjugatedKanji}`;
    const predKana = isNoun ? `${conjugation.conjugatedKana}です` : `${obj.kana}${conjugation.conjugatedKana}`;

    const leadContextJa =
      conjJa === 'しかし' || conjJa === 'でも' || conjJa === 'ところが' || conjJa === 'それなのに'
        ? '今日は少し疲れています。'
        : conjJa === 'だから' || conjJa === 'そこで' || conjJa === 'それで' || conjJa === 'それなら'
          ? '明日テストがあります。'
          : 'ご飯を食べました。';
    const leadContextKana =
      conjJa === 'しかし' || conjJa === 'でも' || conjJa === 'ところが' || conjJa === 'それなのに'
        ? 'きょうはすこしつかれています。'
        : conjJa === 'だから' || conjJa === 'そこで' || conjJa === 'それで' || conjJa === 'それなら'
          ? 'あしたテストがあります。'
          : 'ごはんをたべました。';
    const leadContextVi =
      conjJa === 'しかし' || conjJa === 'でも' || conjJa === 'ところが' || conjJa === 'それなのに'
        ? 'Hôm nay tôi hơi mệt.'
        : conjJa === 'だから' || conjJa === 'そこで' || conjJa === 'それで' || conjJa === 'それなら'
          ? 'Ngày mai có bài kiểm tra.'
          : 'Tôi đã ăn cơm xong.';

    const conjGloss = grammar?.meaningVi ? cleanGlossVi(grammar.meaningVi) : conjJa;
    const actionVi = obj.vi || meaningShort;

    analysisStepsVi.push(
      `Vị trí ngữ pháp: 「${conjJa}」 là liên từ đứng ĐẦU câu/mệnh đề nối tiếp, KHÔNG đặt sau động từ/danh từ.`,
      `Thứ tự chuẩn: Liên từ (${conjJa}、) + Từ/Mệnh đề (${conjugation.conjugatedKanji}).`
    );

    return {
      position: 'sentence_initial',
      positionLabelVi: getPositionLabelVi('sentence_initial'),
      orderPattern: 'grammar_before_word',
      leadingJa,
      leadingKana,
      particleJa: '',
      particleKana: '',
      trailingJa: '',
      trailingKana: '',
      expectedSegmentKanji,
      expectedSegmentKana,
      acceptedEquivalentKanji: uniqueStrings([expectedSegmentKanji, noCommaKanji]),
      acceptedEquivalentKana: uniqueStrings([expectedSegmentKana, noCommaKana]),
      suggestedFullSentenceJa: `${leadContextJa}${leadingJa}${predJa}。`,
      suggestedFullSentenceKana: `${leadContextKana}${leadingKana}${predKana}。`,
      suggestedFullSentenceVi: `${leadContextVi} ${conjGloss.charAt(0).toUpperCase() + conjGloss.slice(1)}, ${actionVi}.`,
      needsVerification: false,
      verificationReasonVi: null,
      analysisStepsVi,
    };
  }

  // =========================================================================
  // CASE 2A: Pre-noun determiner group (この / その / あの / どの + N)
  // =========================================================================
  if (slug === 'kono-sono-ano-dono' || /^(この|その|あの|どの)\s*\/\s*(その|あの|どの)/.test(titleJa)) {
    const primaryDet = 'この';
    const expectedSegmentKanji = `${primaryDet}${conjugation.conjugatedKanji}`;
    const expectedSegmentKana = `${primaryDet}${conjugation.conjugatedKana}`;
    const allKanji = DEMONSTRATIVE_DETERMINER_GROUP.map((d) => `${d}${conjugation.conjugatedKanji}`);
    const allKana = DEMONSTRATIVE_DETERMINER_GROUP.map((d) => `${d}${conjugation.conjugatedKana}`);

    analysisStepsVi.push(
      `Vị trí ngữ pháp: 「この / その / あの / どの」 là định ngữ chỉ thị bắt buộc đứng TRƯỚC danh từ (không có trợ từ ở giữa).`,
      `Chấp nhận cả 4 biến thể: ${allKanji.join(' / ')}.`
    );

    return {
      position: 'pre_noun_modifier',
      positionLabelVi: getPositionLabelVi('pre_noun_modifier'),
      orderPattern: 'grammar_before_word',
      leadingJa: primaryDet,
      leadingKana: primaryDet,
      particleJa: '',
      particleKana: '',
      trailingJa: '',
      trailingKana: '',
      expectedSegmentKanji,
      expectedSegmentKana,
      acceptedEquivalentKanji: uniqueStrings(allKanji),
      acceptedEquivalentKana: uniqueStrings(allKana),
      suggestedFullSentenceJa: `${expectedSegmentKanji}はとてもいいです。`,
      suggestedFullSentenceKana: `${expectedSegmentKana}はとてもいいです。`,
      suggestedFullSentenceVi: `${meaningShort.charAt(0).toUpperCase() + meaningShort.slice(1)} này rất tốt.`,
      needsVerification: false,
      verificationReasonVi: null,
      analysisStepsVi,
    };
  }

  // =========================================================================
  // CASE 2B: Demonstrative & Indefinite Pronouns
  // (これ/それ/あれ/どれ, ここ/そこ/あそこ/どこ, 何か/誰か/どこか)
  // =========================================================================
  const pronounToken = rawPrefixJa || rawSuffixJa;
  const isKoreGroup = slug === 'kore-sore-are-dore' || /^(これ|それ|あれ|どれ)\s*\/\s*/.test(titleJa);
  const isKokoGroup = slug === 'koko-soko-asoko-doko' || /^(ここ|そこ|あそこ|どこ)\s*\/\s*/.test(titleJa);
  const isNanikaGroup = slug === 'nani-ka-dare-ka-doko-ka' || /^(何か|誰か|どこか)\s*\/\s*/.test(titleJa);

  if (
    isKoreGroup ||
    isKokoGroup ||
    isNanikaGroup ||
    DEMONSTRATIVE_OBJECT_PRONOUNS.has(pronounToken) ||
    DEMONSTRATIVE_PLACE_PRONOUNS.has(pronounToken) ||
    DEMONSTRATIVE_PERSON_PRONOUNS.has(pronounToken)
  ) {
    const pronList: string[] = isKoreGroup
      ? [...DEMONSTRATIVE_OBJECT_GROUP]
      : isKokoGroup
        ? [...DEMONSTRATIVE_PLACE_GROUP]
        : isNanikaGroup
          ? isVerb && isDirectionVerb(vocabulary)
            ? ['どこか', '何か', '誰か']
            : ['何か', '誰か', 'どこか']
          : [pronounToken];
    const pronJa = pronList[0]!;
    const pronKana = resolveSegmentKana(pronJa);

    // Subcase 2b-1: Demonstrative + Noun -> これは本です (accepts それ / あれ / どれ, ここ / そこ / あそこ / どこ!)
    if (isNoun) {
      const particleJa = 'は';
      const trailingJa = 'です';
      const expectedSegmentKanji = `${pronJa}${particleJa}${conjugation.conjugatedKanji}${trailingJa}`;
      const expectedSegmentKana = `${pronKana}${particleJa}${conjugation.conjugatedKana}${trailingJa}`;
      const eqKanji: string[] = [];
      const eqKana: string[] = [];
      for (const p of pronList) {
        const pk = resolveSegmentKana(p);
        const isInterrogative = p === 'どれ' || p === 'どこ';
        if (isInterrogative) {
          eqKanji.push(`${p}が${conjugation.conjugatedKanji}ですか`, `${p}が${conjugation.conjugatedKanji}です`, `${p}は${conjugation.conjugatedKanji}ですか`, `${p}は${conjugation.conjugatedKanji}です`, `${p}が${conjugation.conjugatedKanji}だ`);
          eqKana.push(`${pk}が${conjugation.conjugatedKana}ですか`, `${pk}が${conjugation.conjugatedKana}です`, `${pk}は${conjugation.conjugatedKana}ですか`, `${pk}は${conjugation.conjugatedKana}です`, `${pk}が${conjugation.conjugatedKana}だ`);
        } else {
          eqKanji.push(`${p}は${conjugation.conjugatedKanji}です`, `${p}は${conjugation.conjugatedKanji}だ`);
          eqKana.push(`${pk}は${conjugation.conjugatedKana}です`, `${pk}は${conjugation.conjugatedKana}だ`);
        }
      }
      const pronVi = isKokoGroup ? 'Ở đây' : isNanikaGroup ? 'Thứ gì đó' : 'Cái này';

      analysisStepsVi.push(
        `Vị trí ngữ pháp: 「${pronList.join(' / ')}」 là đại từ chỉ thị đóng vai trò chủ ngữ đứng ĐẦU câu.`,
        `Trợ từ & kết cấu: ${pronJa} + は + ${conjugation.conjugatedKanji} + です (chấp nhận cả ${pronList.join(' / ')}).`
      );

      return {
        position: 'pre_word_argument',
        positionLabelVi: getPositionLabelVi('pre_word_argument'),
        orderPattern: 'circumfix',
        leadingJa: `${pronJa}${particleJa}`,
        leadingKana: `${pronKana}${particleJa}`,
        particleJa,
        particleKana: particleJa,
        trailingJa,
        trailingKana: trailingJa,
        expectedSegmentKanji,
        expectedSegmentKana,
        acceptedEquivalentKanji: uniqueStrings([expectedSegmentKanji, ...eqKanji]),
        acceptedEquivalentKana: uniqueStrings([expectedSegmentKana, ...eqKana]),
        suggestedFullSentenceJa: `${expectedSegmentKanji}。`,
        suggestedFullSentenceKana: `${expectedSegmentKana}。`,
        suggestedFullSentenceVi: `${pronVi} là ${meaningShort}.`,
        needsVerification: false,
        verificationReasonVi: null,
        analysisStepsVi,
      };
    }

    // Subcase 2b-2: Place demonstrative (ここ/そこ/あそこ/どこ or どこか) + Verb
    if (isVerb && (isKokoGroup || DEMONSTRATIVE_PLACE_PRONOUNS.has(pronJa))) {
      const dirVerb = isDirectionVerb(vocabulary);
      const actPlaceVerb = isActionAtPlaceVerb(vocabulary);
      const particleJa = dirVerb ? 'に' : 'で';
      const altParticles = dirVerb ? ['に', 'へ'] : ['で', 'に'];
      const expectedSegmentKanji = `${pronJa}${particleJa}${conjugation.conjugatedKanji}`;
      const expectedSegmentKana = `${pronKana}${particleJa}${conjugation.conjugatedKana}`;
      const eqKanji: string[] = [];
      const eqKana: string[] = [];
      for (const p of pronList) {
        const pk = resolveSegmentKana(p);
        for (const pt of altParticles) {
          eqKanji.push(`${p}${pt}${conjugation.conjugatedKanji}`);
          eqKana.push(`${pk}${pt}${conjugation.conjugatedKana}`);
        }
      }
      const needsVerification = !dirVerb && !actPlaceVerb && vocabulary.transitivity === 'none';

      analysisStepsVi.push(
        `Vị trí ngữ pháp: 「${pronList.join(' / ')}」 là đại từ chỉ nơi chốn đứng TRƯỚC động từ.`,
        dirVerb
          ? `Động từ di chuyển/tồn tại 「${wordKey}」 đi với trợ từ 「に / へ」 → ${expectedSegmentKanji} (chấp nhận cả ${pronList.join(' / ')}).`
          : `Động từ hành động tại địa điểm 「${wordKey}」 đi với trợ từ 「で」 → ${expectedSegmentKanji} (chấp nhận cả ${pronList.join(' / ')}).`
      );

      return {
        position: 'pre_word_argument',
        positionLabelVi: getPositionLabelVi('pre_word_argument'),
        orderPattern: 'grammar_before_word',
        leadingJa: `${pronJa}${particleJa}`,
        leadingKana: `${pronKana}${particleJa}`,
        particleJa,
        particleKana: particleJa,
        trailingJa: '',
        trailingKana: '',
        expectedSegmentKanji,
        expectedSegmentKana,
        acceptedEquivalentKanji: uniqueStrings([expectedSegmentKanji, ...eqKanji]),
        acceptedEquivalentKana: uniqueStrings([expectedSegmentKana, ...eqKana]),
        suggestedFullSentenceJa: `${expectedSegmentKanji}。`,
        suggestedFullSentenceKana: `${expectedSegmentKana}。`,
        suggestedFullSentenceVi: dirVerb ? `${meaningShort} ở/đến đây.` : `${meaningShort} tại đây.`,
        needsVerification,
        verificationReasonVi: needsVerification
          ? `Chưa đủ thông tin ngữ nghĩa để khẳng định trợ từ địa điểm tối ưu cho 「${wordKey}」; hệ thống đề xuất 「${particleJa}」 và đánh dấu cần xác minh.`
          : null,
        analysisStepsVi,
      };
    }

    // Subcase 2b-3: Object/indefinite pronoun (これ/それ/あれ/どれ/何か) + Verb
    if (isVerb) {
      const isTrans = isLikelyTransitiveVerb(vocabulary);
      const isExist = wordKey === 'ある' || vocabulary.hiragana === 'ある';
      const isDir = isDirectionVerb(vocabulary) && !isExist;

      if (isExist) {
        const particleJa = 'が';
        const expectedSegmentKanji = `${pronJa}${particleJa}${conjugation.conjugatedKanji}`;
        const expectedSegmentKana = `${pronKana}${particleJa}${conjugation.conjugatedKana}`;
        const eqKanji: string[] = [];
        const eqKana: string[] = [];
        for (const p of pronList) {
          const pk = resolveSegmentKana(p);
          eqKanji.push(`${p}が${conjugation.conjugatedKanji}`, `${p}は${conjugation.conjugatedKanji}`);
          eqKana.push(`${pk}が${conjugation.conjugatedKana}`, `${pk}は${conjugation.conjugatedKana}`);
        }
        analysisStepsVi.push(
          `Vị trí ngữ pháp: 「${pronList.join(' / ')}」 làm chủ ngữ tồn tại đứng TRƯỚC 「ある」 với trợ từ 「が」 → ${expectedSegmentKanji}.`
        );
        return {
          position: 'pre_word_argument',
          positionLabelVi: getPositionLabelVi('pre_word_argument'),
          orderPattern: 'grammar_before_word',
          leadingJa: `${pronJa}${particleJa}`,
          leadingKana: `${pronKana}${particleJa}`,
          particleJa,
          particleKana: particleJa,
          trailingJa: '',
          trailingKana: '',
          expectedSegmentKanji,
          expectedSegmentKana,
          acceptedEquivalentKanji: uniqueStrings([expectedSegmentKanji, ...eqKanji]),
          acceptedEquivalentKana: uniqueStrings([expectedSegmentKana, ...eqKana]),
          suggestedFullSentenceJa: `ここに${expectedSegmentKanji}。`,
          suggestedFullSentenceKana: `ここに${expectedSegmentKana}。`,
          suggestedFullSentenceVi: `Ở đây có ${pronJa === '何か' ? 'thứ gì đó' : 'cái này'}.`,
          needsVerification: false,
          verificationReasonVi: null,
          analysisStepsVi,
        };
      }

      if (isTrans) {
        const particleJa = 'を';
        const expectedSegmentKanji = `${pronJa}${particleJa}${conjugation.conjugatedKanji}`;
        const expectedSegmentKana = `${pronKana}${particleJa}${conjugation.conjugatedKana}`;
        const eqKanji: string[] = [];
        const eqKana: string[] = [];
        for (const p of pronList) {
          const pk = resolveSegmentKana(p);
          if (p === 'どこか') {
            eqKanji.push(`${p}で${conjugation.conjugatedKanji}`);
            eqKana.push(`${pk}で${conjugation.conjugatedKana}`);
          } else if (p === '誰か') {
            eqKanji.push(`${p}が${conjugation.conjugatedKanji}`, `${p}を${conjugation.conjugatedKanji}`);
            eqKana.push(`${pk}が${conjugation.conjugatedKana}`, `${pk}を${conjugation.conjugatedKana}`);
          } else {
            eqKanji.push(`${p}を${conjugation.conjugatedKanji}`);
            eqKana.push(`${pk}を${conjugation.conjugatedKana}`);
            if (p === '何か') {
              eqKanji.push(`${p}${conjugation.conjugatedKanji}`);
              eqKana.push(`${pk}${conjugation.conjugatedKana}`);
            }
          }
        }

        analysisStepsVi.push(
          `Vị trí ngữ pháp: 「${pronList.join(' / ')}」 là đại từ đóng vai trò TÂN NGỮ, bắt buộc đứng TRƯỚC ngoại động từ 「${wordKey}」.`,
          `Trợ từ bắt buộc: Chèn trợ từ 「を」 sau tân ngữ → ${expectedSegmentKanji} (chấp nhận cả ${pronList.map((p) => `${p}を${conjugation.conjugatedKanji}`).join(' / ')}; KHÔNG viết ngược thành ${conjugation.conjugatedKanji}${pronJa}).`
        );

        return {
          position: 'pre_word_argument',
          positionLabelVi: getPositionLabelVi('pre_word_argument'),
          orderPattern: 'grammar_before_word',
          leadingJa: `${pronJa}${particleJa}`,
          leadingKana: `${pronKana}${particleJa}`,
          particleJa,
          particleKana: particleJa,
          trailingJa: '',
          trailingKana: '',
          expectedSegmentKanji,
          expectedSegmentKana,
          acceptedEquivalentKanji: uniqueStrings([expectedSegmentKanji, ...eqKanji]),
          acceptedEquivalentKana: uniqueStrings([expectedSegmentKana, ...eqKana]),
          suggestedFullSentenceJa: `${expectedSegmentKanji}。`,
          suggestedFullSentenceKana: `${expectedSegmentKana}。`,
          suggestedFullSentenceVi: `${meaningShort.charAt(0).toUpperCase() + meaningShort.slice(1)} ${pronJa === '何か' ? 'thứ gì đó' : 'cái này'}.`,
          needsVerification: false,
          verificationReasonVi: null,
          analysisStepsVi,
        };
      }

      // Intransitive or direction verb with これ -> mark needsVerification!
      const particleJa = isDir ? 'で' : 'が';
      const expectedSegmentKanji = `${pronJa}${particleJa}${conjugation.conjugatedKanji}`;
      const expectedSegmentKana = `${pronKana}${particleJa}${conjugation.conjugatedKana}`;
      const eqKanji = pronList.map((p) => `${p}${particleJa}${conjugation.conjugatedKanji}`);
      const eqKana = pronList.map((p) => `${resolveSegmentKana(p)}${particleJa}${conjugation.conjugatedKana}`);
      analysisStepsVi.push(
        `Động từ 「${wordKey}」 là nội động từ/chưa xác nhận tính ngoại động từ nên không dùng tân ngữ 「${pronJa}を」.`,
        `Đánh dấu cần xác minh ngữ nghĩa trước khi ghép tự do; cấu trúc tham khảo theo trợ từ 「${particleJa}」: ${expectedSegmentKanji}.`
      );
      return {
        position: 'pre_word_argument',
        positionLabelVi: getPositionLabelVi('pre_word_argument'),
        orderPattern: 'grammar_before_word',
        leadingJa: `${pronJa}${particleJa}`,
        leadingKana: `${pronKana}${particleJa}`,
        particleJa,
        particleKana: particleJa,
        trailingJa: '',
        trailingKana: '',
        expectedSegmentKanji,
        expectedSegmentKana,
        acceptedEquivalentKanji: uniqueStrings([expectedSegmentKanji, ...eqKanji]),
        acceptedEquivalentKana: uniqueStrings([expectedSegmentKana, ...eqKana]),
        suggestedFullSentenceJa: `${expectedSegmentKanji}。`,
        suggestedFullSentenceKana: `${expectedSegmentKana}。`,
        suggestedFullSentenceVi: `${meaningShort} (với ${pronJa} — cần kiểm chứng ngữ cảnh).`,
        needsVerification: true,
        verificationReasonVi: `Động từ 「${wordKey}」 không phải ngoại động từ trực tiếp cho 「${pronJa}」; cần chọn ngoại động từ (như 飲む, 食べる, 買う, 使う) hoặc kiểm chứng trợ từ ngữ cảnh.`,
        analysisStepsVi,
      };
    }
  }

  // =========================================================================
  // CASE 3: Repair Broken DB Suffixes & Missing Circumfix Prefixes
  // =========================================================================
  if (slug === 'keigo-sonkeigo' || (titleJa.includes('おVになります') && rawSuffixJa === 'お')) {
    rawPrefixJa = 'お';
    rawSuffixJa = 'になります';
    rawSuffixKana = 'になります';
  } else if (slug === 'keigo-kenjougo' || (titleJa.includes('おVします') && rawSuffixJa === 'お')) {
    rawPrefixJa = 'お';
    rawSuffixJa = 'します';
    rawSuffixKana = 'します';
  } else if (slug === 'mada-te-imasen' && !rawPrefixJa) {
    rawPrefixJa = 'まだ';
  } else if (slug === 'mou-mashita' && !rawPrefixJa) {
    rawPrefixJa = 'もう';
  } else if (slug === 'amari-nai' && !rawPrefixJa) {
    rawPrefixJa = 'あまり';
  } else if (slug === 'zenzen-nai' && !rawPrefixJa) {
    rawPrefixJa = 'ぜんぜん';
  } else if (rawSuffixJa === 'にをあげる' || slug === 'ageru-kureru-morau') {
    // Fix broken adjacent particles `にをあげる` based on noun domain!
    const domain = isNoun ? classifyNounSemanticDomain(vocabulary) : 'general';
    rawSuffixJa = domain === 'person' ? 'にあげる' : 'をあげる';
    rawSuffixKana = rawSuffixJa;
  } else if (rawSuffixJa === 'にがいる' || slug === 'jgc-n4-254') {
    const domain = isNoun ? classifyNounSemanticDomain(vocabulary) : 'general';
    rawSuffixJa = domain === 'person' ? 'がいる' : 'にいる';
    rawSuffixKana = rawSuffixJa;
  } else if (rawSuffixJa === 'にを重ねて') {
    rawSuffixJa = 'を重ねて';
    rawSuffixKana = 'をかさねて';
  }

  // =========================================================================
  // CASE 4: Meta-label suffixes (辞書形, い形容詞, 尊敬語, 謙譲語)
  // =========================================================================
  if (META_LABEL_SUFFIXES.has(rawSuffixJa)) {
    if (rawSuffixJa === '尊敬語' && isVerb) {
      rawPrefixJa = 'お';
      rawSuffixJa = 'になります';
      rawSuffixKana = 'になります';
    } else if (rawSuffixJa === '謙譲語' && isVerb) {
      rawPrefixJa = 'お';
      rawSuffixJa = 'します';
      rawSuffixKana = 'します';
    } else {
      const expectedSegmentKanji = conjugation.conjugatedKanji;
      const expectedSegmentKana = conjugation.conjugatedKana;
      const obj = isVerb ? (VERB_OBJECT_CONTEXT[wordKey] ?? { ja: '', kana: '', vi: '' }) : { ja: '', kana: '', vi: '' };
      analysisStepsVi.push(
        `Mẫu 「${titleJa || rawSuffixJa}」 yêu cầu chia trực tiếp dạng từ (${conjugation.formNameVi}), không ghép tên nhãn vào sau từ.`
      );
      return {
        position: 'conjugation_only',
        positionLabelVi: getPositionLabelVi('conjugation_only'),
        orderPattern: 'word_only',
        leadingJa: '',
        leadingKana: '',
        particleJa: '',
        particleKana: '',
        trailingJa: '',
        trailingKana: '',
        expectedSegmentKanji,
        expectedSegmentKana,
        acceptedEquivalentKanji: [expectedSegmentKanji],
        acceptedEquivalentKana: [expectedSegmentKana],
        suggestedFullSentenceJa: isAdj ? `これはとても${expectedSegmentKanji}です。` : `${obj.ja}${expectedSegmentKanji}。`,
        suggestedFullSentenceKana: isAdj ? `これはとても${expectedSegmentKana}です。` : `${obj.kana}${expectedSegmentKana}。`,
        suggestedFullSentenceVi: isAdj ? `Cái này rất ${meaningShort}.` : `${obj.vi || meaningShort}.`,
        needsVerification: false,
        verificationReasonVi: null,
        analysisStepsVi,
      };
    }
  }

  // =========================================================================
  // CASE 5: Deduplicate repeated parallel connectors (～か～か, ～というか～というか, ～ては～ては...)
  // =========================================================================
  const parallelNorm = normalizeParallelSuffix(rawSuffixJa, rawSuffixKana, titleJa);
  rawSuffixJa = parallelNorm.suffixJa;
  rawSuffixKana = parallelNorm.suffixKana;

  // =========================================================================
  // CASE 5B: Structural Conjugation-Join Safety Guards (eliminates 高いすぎる, 高いくない,
  // 高いくて, 高いかったら, 高いだけど, 飲まないければ, させるていただけませんか, あまり高くないくないです!)
  // =========================================================================
  let baseConjKanji = conjugation.conjugatedKanji;
  let baseConjKana = conjugation.conjugatedKana;

  if (wt === 'adj_i') {
    // Strip final い before すぎる / くない / かった / くて / かったら / くなかった
    if (
      baseConjKanji.endsWith('い') &&
      /^(すぎる|すぎます|くない|かった|くて|くなかった|かったら)/.test(rawSuffixJa)
    ) {
      baseConjKanji = baseConjKanji.slice(0, -1);
      baseConjKana = baseConjKana.slice(0, -1);
    }
    // Never attach だ directly to an い-adjective (e.g. 高いだけど -> 高いけど)
    if (rawSuffixJa.startsWith('だけど')) {
      rawSuffixJa = rawSuffixJa.slice(1);
      rawSuffixKana = rawSuffixKana.startsWith('だけど') ? rawSuffixKana.slice(1) : rawSuffixJa;
    }
    // Prevent doubled くない when conjugation is already nai (高くない + くないです -> 高くないです)
    if (baseConjKanji.endsWith('くない') && rawSuffixJa.startsWith('くない')) {
      rawSuffixJa = rawSuffixJa.slice(3);
      rawSuffixKana = rawSuffixKana.startsWith('くない') ? rawSuffixKana.slice(3) : rawSuffixJa;
    }
  }

  if (isVerb) {
    // Never attach だ directly to a verb before けど (e.g. 飲むだけど -> 飲むけど)
    if (rawSuffixJa.startsWith('だけど')) {
      rawSuffixJa = rawSuffixJa.slice(1);
      rawSuffixKana = rawSuffixKana.startsWith('だけど') ? rawSuffixKana.slice(1) : rawSuffixJa;
    }
    // Prevent 飲まない + ません -> 飲まない (never double negative 飲まないません!)
    if (baseConjKanji.endsWith('ない') && rawSuffixJa === 'ません') {
      rawSuffixJa = '';
      rawSuffixKana = '';
    }
    // Prevent 飲まない + ければいけない -> 飲まなければいけない (strip い from ない)
    if (baseConjKanji.endsWith('ない') && rawSuffixJa.startsWith('ければ')) {
      baseConjKanji = baseConjKanji.slice(0, -1);
      baseConjKana = baseConjKana.slice(0, -1);
    }
    // Prevent causative させる + ていただけませんか -> させていただけませんか (strip る from させる)
    if (baseConjKanji.endsWith('させる') && rawSuffixJa.startsWith('ていただけませんか')) {
      baseConjKanji = baseConjKanji.slice(0, -1);
      baseConjKana = baseConjKana.slice(0, -1);
    }
  }

  // Repair specific broken multi-slot DB suffixes
  if (rawSuffixJa === 'ととどちらが') {
    rawSuffixJa = 'と';
    rawSuffixKana = 'と';
  } else if (rawSuffixJa === 'がなら、もだ') {
    rawSuffixJa = 'なら';
    rawSuffixKana = 'なら';
  }

  // =========================================================================
  // CASE 6: Standard Structural Classification + Multi-Variant `/` Equivalents
  // =========================================================================
  const leadingJa = rawPrefixJa;
  const leadingKana = resolveSegmentKana(leadingJa);
  const trailingJa = rawSuffixJa;
  const trailingKana = rawSuffixKana || resolveSegmentKana(trailingJa);

  const particleMatch = trailingJa.match(/^(を|が|は|に|で|へ|と|の|から|まで|より)/);
  const particleJa = particleMatch ? particleMatch[1]! : '';
  const particleKana = particleJa;

  const expectedSegmentKanji = `${leadingJa}${baseConjKanji}${trailingJa}`;
  const expectedSegmentKana = `${leadingKana}${baseConjKana}${trailingKana}`;

  let position: GrammarPositionType;
  let orderPattern: GrammarOrderPattern;

  if (leadingJa && trailingJa) {
    position = 'circumfix';
    orderPattern = 'circumfix';
  } else if (leadingJa && !trailingJa) {
    position = PRE_NOUN_DETERMINERS.has(leadingJa) || isNoun ? 'pre_noun_modifier' : 'pre_predicate_adverb';
    orderPattern = 'grammar_before_word';
  } else if (!leadingJa && !trailingJa) {
    position = rule.followingClauseType === 'sentence_end' ? 'conjugation_only' : 'mid_clause_connector';
    orderPattern = 'word_only';
  } else if (
    parallelNorm.isParallelPair ||
    (rule.followingClauseType &&
      rule.followingClauseType !== 'sentence_end' &&
      ['simultaneous_action', 'after_action', 'sequential_action', 'without_action', 'purpose_action', 'reason_result', 'contrast_result', 'tari_pair', 'contrast_clause', 'result_clause', 'conditional_clause'].includes(
        rule.followingClauseType
      ))
  ) {
    position = 'mid_clause_connector';
    orderPattern = 'clause_bridge';
  } else {
    position = 'post_word_suffix';
    orderPattern = 'word_before_grammar';
  }

  // Build natural contextual sentence template (domain-aware for particles!)
  const tpl = buildContextualSentence({
    vocabulary,
    rule,
    grammar,
    expectedSegmentKanji,
    expectedSegmentKana,
    trailingJa,
    isParallelPair: parallelNorm.isParallelPair,
  });

  // Build equivalent accepted answers (including multi-variant `/` patterns!)
  const acceptedEquivalentKanji: string[] = [expectedSegmentKanji];
  const acceptedEquivalentKana: string[] = [expectedSegmentKana];

  // Multi-variant prefix (e.g. 何も〜ない / 誰も〜ない)
  if (slug === 'nani-mo-nai-dare-mo-nai' || (titleJa.includes('何も') && titleJa.includes('誰も'))) {
    acceptedEquivalentKanji.push(`何も${conjugation.conjugatedKanji}${trailingJa}`, `誰も${conjugation.conjugatedKanji}${trailingJa}`);
    acceptedEquivalentKana.push(`なにも${conjugation.conjugatedKana}${trailingKana}`, `だれも${conjugation.conjugatedKana}${trailingKana}`);
  }

  // Multi-variant give/receive (あげる / くれる / もらう)
  if (slug === 'ageru-kureru-morau') {
    const pt = trailingJa.startsWith('に') ? 'に' : 'を';
    for (const vEnd of ['あげる', 'あげます', 'くれる', 'くれます', 'もらう', 'もらいます']) {
      acceptedEquivalentKanji.push(`${conjugation.conjugatedKanji}${pt}${vEnd}`);
      acceptedEquivalentKana.push(`${conjugation.conjugatedKana}${pt}${vEnd}`);
    }
  }

  // Multi-variant slash suffixes extracted directly from titleJa (e.g. ～に / ～へ, ～くらい / ～ぐらい, ～ではありません / ～じゃない)
  const slashSuffixes = extractSlashSuffixVariants(titleJa, trailingJa);
  for (const sv of slashSuffixes) {
    acceptedEquivalentKanji.push(`${leadingJa}${conjugation.conjugatedKanji}${sv}`);
    acceptedEquivalentKana.push(`${leadingKana}${conjugation.conjugatedKana}${resolveSegmentKana(sv)}`);
  }

  // Polite/plain natural equivalence for たいです
  if (trailingJa === 'たいです') {
    acceptedEquivalentKanji.push(`${leadingJa}${conjugation.conjugatedKanji}たい`);
    acceptedEquivalentKana.push(`${leadingKana}${conjugation.conjugatedKana}たい`);
  }

  analysisStepsVi.push(`Vị trí ngữ pháp: ${getPositionLabelVi(position)}.`);
  if (leadingJa) {
    analysisStepsVi.push(`Thành phần đứng trước từ: 「${leadingJa}」.`);
  }
  analysisStepsVi.push(`Dạng chia từ: ${wordKey} → ${conjugation.conjugatedKanji} (${conjugation.formNameVi}).`);
  if (trailingJa) {
    analysisStepsVi.push(
      particleJa
        ? `Trợ từ & đuôi ngữ pháp đứng sau: 「${trailingJa}」 (trợ từ 「${particleJa}」).`
        : `Thành phần ngữ pháp đứng sau: 「${trailingJa}」.`
    );
  }
  if (slashSuffixes.length > 1) {
    analysisStepsVi.push(`Chấp nhận các biến thể tương đương của mẫu: ${slashSuffixes.join(' / ')}.`);
  }

  return {
    position,
    positionLabelVi: getPositionLabelVi(position),
    orderPattern,
    leadingJa,
    leadingKana,
    particleJa,
    particleKana,
    trailingJa,
    trailingKana,
    expectedSegmentKanji,
    expectedSegmentKana,
    acceptedEquivalentKanji: uniqueStrings(acceptedEquivalentKanji),
    acceptedEquivalentKana: uniqueStrings(acceptedEquivalentKana),
    suggestedFullSentenceJa: tpl.fullJa,
    suggestedFullSentenceKana: tpl.fullKana,
    suggestedFullSentenceVi: tpl.fullVi,
    needsVerification: false,
    verificationReasonVi: null,
    analysisStepsVi,
  };
}

function buildContextualSentence(params: {
  vocabulary: VocabularyItem;
  rule: GrammarCompatibilityRule;
  grammar?: Partial<Pick<GrammarItem, 'slug' | 'titleJa' | 'meaningVi'>>;
  expectedSegmentKanji: string;
  expectedSegmentKana: string;
  trailingJa: string;
  isParallelPair: boolean;
}): { fullJa: string; fullKana: string; fullVi: string } {
  const { vocabulary, rule, grammar, expectedSegmentKanji, expectedSegmentKana, trailingJa, isParallelPair } = params;
  const key = vocabulary.kanji || vocabulary.hiragana;
  const slug = grammar?.slug ?? '';
  const meaningShort = cleanGlossVi(vocabulary.primaryMeaningVi);
  const wt = vocabulary.wordTypeCode;

  // 1. Noun copula N1はN2です
  if (slug === 'wa-desu' || (wt.startsWith('noun_') && trailingJa === 'です' && rule.followingClauseType === 'sentence_end')) {
    const domain = classifyNounSemanticDomain(vocabulary);
    if (domain === 'person') {
      return {
        fullJa: `田中さんは${expectedSegmentKanji}。`,
        fullKana: `たなかさんは${expectedSegmentKana}。`,
        fullVi: `Anh Tanaka là ${meaningShort}.`,
      };
    }
    if (domain === 'place') {
      return {
        fullJa: `あそこは${expectedSegmentKanji}。`,
        fullKana: `あそこは${expectedSegmentKana}。`,
        fullVi: `Đằng kia là ${meaningShort}.`,
      };
    }
    if (domain === 'time') {
      return {
        fullJa: `試験は${expectedSegmentKanji}。`,
        fullKana: `しけんは${expectedSegmentKana}。`,
        fullVi: `Kỳ thi là ${meaningShort}.`,
      };
    }
    return {
      fullJa: `これは${expectedSegmentKanji}。`,
      fullKana: `これは${expectedSegmentKana}。`,
      fullVi: `Đây là ${meaningShort}.`,
    };
  }

  // 2. Semantic-domain-aware particle sentences (prevents meaningless particle fragments!)
  if (wt.startsWith('noun_')) {
    if (slug === 'ni-location' || trailingJa === 'にある') {
      return {
        fullJa: `本は${expectedSegmentKanji}。`,
        fullKana: `ほんは${expectedSegmentKana}。`,
        fullVi: `Quyển sách có ở ${meaningShort}.`,
      };
    }
    if (slug === 'de-place' || (trailingJa === 'で' && slug !== 'de-means')) {
      return {
        fullJa: `${expectedSegmentKanji}日本語を勉強します。`,
        fullKana: `${expectedSegmentKana}にほんごをべんきょうします。`,
        fullVi: `Tôi học tiếng Nhật ở ${meaningShort}.`,
      };
    }
    if (slug === 'de-means') {
      return {
        fullJa: `${expectedSegmentKanji}会社へ行きます。`,
        fullKana: `${expectedSegmentKana}かいしゃへいきます。`,
        fullVi: `Tôi đi đến công ty bằng ${meaningShort}.`,
      };
    }
    if (slug === 'e' || slug === 'jgc-n5-216' || trailingJa === 'へ') {
      return {
        fullJa: `明日${expectedSegmentKanji}行きます。`,
        fullKana: `あした${expectedSegmentKana}いきます。`,
        fullVi: `Ngày mai tôi sẽ đi đến ${meaningShort}.`,
      };
    }
    if (slug === 'ni-time' || slug === 'ni-time-point') {
      return {
        fullJa: `${expectedSegmentKanji}友達と会います。`,
        fullKana: `${expectedSegmentKana}ともだちとあいます。`,
        fullVi: `Tôi gặp bạn vào ${meaningShort}.`,
      };
    }
    if (slug === 'ni-indirect-object') {
      return {
        fullJa: `${expectedSegmentKanji}プレゼントをあげます。`,
        fullKana: `${expectedSegmentKana}プレゼントをあげます。`,
        fullVi: `Tôi tặng quà cho ${meaningShort}.`,
      };
    }
    if (trailingJa === 'があります' || trailingJa === 'がある') {
      return {
        fullJa: `ここに${expectedSegmentKanji}。`,
        fullKana: `ここに${expectedSegmentKana}。`,
        fullVi: `Ở đây có ${meaningShort}.`,
      };
    }
    if (trailingJa === 'がいます' || trailingJa === 'がいる') {
      return {
        fullJa: `あそこに${expectedSegmentKanji}。`,
        fullKana: `あそこに${expectedSegmentKana}。`,
        fullVi: `Ở đằng kia có ${meaningShort}.`,
      };
    }
    if (trailingJa === 'にいる') {
      return {
        fullJa: `友達は${expectedSegmentKanji}。`,
        fullKana: `ともだちは${expectedSegmentKana}。`,
        fullVi: `Bạn tôi đang ở ${meaningShort}.`,
      };
    }
    if (slug === 'ageru-kureru-morau') {
      return trailingJa.startsWith('に')
        ? {
            fullJa: `私は${expectedSegmentKanji}。`,
            fullKana: `わたしは${expectedSegmentKana}。`,
            fullVi: `Tôi tặng (quà) cho ${meaningShort}.`,
          }
        : {
            fullJa: `友達に${expectedSegmentKanji}。`,
            fullKana: `ともだちに${expectedSegmentKana}。`,
            fullVi: `Tôi tặng ${meaningShort} cho bạn.`,
          };
    }
  }

  const obj = wt.startsWith('verb_') ? (VERB_OBJECT_CONTEXT[key] ?? { ja: '', kana: '', vi: '' }) : { ja: '', kana: '', vi: '' };
  const actionVi = obj.vi || meaningShort;

  // 3. Parallel pair connectors (～か～か, ～というか～というか...)
  if (isParallelPair) {
    return {
      fullJa: `${obj.ja}${expectedSegmentKanji}、まだ決めていません。`,
      fullKana: `${obj.kana}${expectedSegmentKana}、まだきめていません。`,
      fullVi: `Vẫn chưa quyết định là ${actionVi} hay không.`,
    };
  }

  // 4. Simultaneous action (～ながら): ONLY for verbs! For adj/noun, ～ながら（も） is concessive ("mặc dù")
  if (
    wt.startsWith('verb_') &&
    (rule.followingClauseType === 'simultaneous_action' || slug === 'nagara' || trailingJa === 'ながら')
  ) {
    return {
      fullJa: `${obj.ja}${expectedSegmentKanji}勉強します。`,
      fullKana: `${obj.kana}${expectedSegmentKana}べんきょうします。`,
      fullVi: `Tôi vừa ${actionVi} vừa học bài.`,
    };
  }
  if (!wt.startsWith('verb_') && (trailingJa === 'ながら' || trailingJa === 'ながらも')) {
    return {
      fullJa: `${expectedSegmentKanji}、とても人気があります。`,
      fullKana: `${expectedSegmentKana}、とてもにんきがあります。`,
      fullVi: `Tuy ${meaningShort} nhưng rất được ưa chuộng.`,
    };
  }

  // Semantically-aware Clause 2 selector so Clause 1 + Clause 2 NEVER contradict each other
  // (e.g. blocks 「家へ帰りますから、すぐに出かけます。」, 「寝るために、毎日貯金しています。」, 「元気なので、今日は休みます。」)
  const vKey = `${vocabulary.kanji ?? ''}|${vocabulary.hiragana}|${vocabulary.primaryMeaningVi.toLowerCase()}`;
  const isReturningHome = /帰る|かえる|帰宅/.test(vKey);
  const isGoingOut = /出かけ|でかけ|行く|いく|旅行|出発/.test(vKey);
  const isSleeping = /寝る|ねる|眠る|ねむる|睡眠/.test(vKey);
  const isEatingOrDrinking = /食べる|たべる|飲む|のむ|料理|食事/.test(vKey);
  const isStudyingOrWorking = /勉強|べんきょう|働く|はたらく|仕事|練習|読む|書く/.test(vKey);
  const isPositiveHealthOrMood = /元気|げんき|健康|楽しい|たのしい|うれしい|嬉しい|面白い|きれい|便利|安い/.test(vKey);
  const isRainOrBadWeather = /雨|あめ|雪|ゆき|台風|風邪|かぜ|熱|ねつ|疲れ|つかれ|痛い|いたい|忙しい|いそがしい|寒い|さむい/.test(vKey);

  const followMap: Record<string, { ja: string; kana: string; vi: string }> = {
    after_action: isReturningHome
      ? { ja: '、晩ご飯を食べます。', kana: '、ばんごはんをたべます。', vi: `Sau khi ${actionVi}, tôi sẽ ăn cơm tối.` }
      : isSleeping
        ? { ja: '、体が楽になりました。', kana: '、からだがらくになりました。', vi: `Sau khi ${actionVi}, cơ thể tôi thấy khỏe hơn.` }
        : {
            ja: '、勉強します。',
            kana: '、べんきょうします。',
            vi: wt.startsWith('verb_') ? `Sau khi ${actionVi}, tôi sẽ học bài.` : `Sau ${meaningShort}, tôi sẽ học bài.`,
          },
    sequential_action: isReturningHome
      ? { ja: '、シャワーを浴びます。', kana: '、シャワーをあびます。', vi: `Sau khi ${actionVi} xong, tôi đi tắm.` }
      : isSleeping
        ? { ja: '、翌朝早く起きました。', kana: '、よくあさはやくおきました。', vi: `Sau khi ${actionVi} xong, sáng hôm sau tôi dậy sớm.` }
        : isGoingOut
          ? { ja: '、友達に会います。', kana: '、ともだちにあいます。', vi: `Sau khi ${actionVi}, tôi sẽ gặp bạn bè.` }
          : {
              ja: '、出かけます。',
              kana: '、でかけます。',
              vi: `Sau khi ${actionVi} xong, tôi sẽ ra ngoài.`,
            },
    without_action: isSleeping
      ? { ja: '、一晩中レポートを書きました。', kana: '、ひとばんじゅうレポートをかきました。', vi: `Tôi đã thức trắng viết báo cáo mà không ${actionVi}.` }
      : isReturningHome
        ? { ja: '、そのまま会社に残りました。', kana: '、そのままかいしゃにのこりました。', vi: `Tôi đã ở lại công ty luôn mà không ${actionVi}.` }
        : {
            ja: '、学校へ行きました。',
            kana: '、がっこうへいきました。',
            vi: `Tôi đã đến trường mà không ${actionVi}.`,
          },
    purpose_action: isSleeping
      ? { ja: '、夜はコーヒーを飲みません。', kana: '、よるはコーヒーをのみません。', vi: `Để ${actionVi} ngon giấc, buổi tối tôi không uống cà phê.` }
      : isStudyingOrWorking
        ? { ja: '、毎日計画を立てています。', kana: '、まいにちけいかくをたてています。', vi: `Để ${actionVi} hiệu quả, mỗi ngày tôi đều lập kế hoạch.` }
        : isReturningHome
          ? { ja: '、急いで仕事を終わらせました。', kana: '、いそいでしごとをおわらせました。', vi: `Để ${actionVi} sớm, tôi đã gấp rút làm xong việc.` }
          : {
              ja: '、毎日少しずつ準備しています。',
              kana: '、まいにちすこしずつじゅんびしています。',
              vi: `Để ${actionVi}, mỗi ngày tôi đều chuẩn bị từng chút một.`,
            },
    reason_result: isReturningHome
      ? { ja: '、あとで連絡します。', kana: '、あとでれんらくします。', vi: `Vì tôi sắp ${actionVi} nên lát nữa tôi sẽ liên lạc nhé.` }
      : isPositiveHealthOrMood
        ? { ja: '、みんなに人気があります。', kana: '、みんなににんきがあります。', vi: `Vì ${meaningShort} nên được mọi người rất yêu thích.` }
        : isRainOrBadWeather
          ? { ja: '、今日は家でゆっくり休みます。', kana: '、きょうはいえでゆっくりやすみます。', vi: `Vì ${actionVi} nên hôm nay tôi nghỉ ngơi ở nhà.` }
          : isEatingOrDrinking
            ? { ja: '、少し待ってください。', kana: '、すこしまってください。', vi: `Vì tôi đang ${actionVi} nên xin chờ một chút nhé.` }
            : {
                ja: '、事前に準備しておきます。',
                kana: '、じぜんにじゅんびしておきます。',
                vi: `Vì ${actionVi} nên tôi sẽ chuẩn bị trước.`,
              },
    result_clause: isReturningHome
      ? { ja: '、あとでメッセージを送ります。', kana: '、あとでメッセージをおくります。', vi: `Vì tôi sắp ${actionVi} nên lát nữa tôi sẽ nhắn tin nhé.` }
      : isRainOrBadWeather
        ? { ja: '、傘を持って行きます。', kana: '、かさをもっていきます。', vi: `Vì ${actionVi} nên tôi mang theo ô đi.` }
        : isPositiveHealthOrMood
          ? { ja: '、とても助かります。', kana: '、とてもたすかります。', vi: `Vì ${meaningShort} nên rất hữu ích cho tôi.` }
          : isSleeping
            ? { ja: '、電気を消してください。', kana: '、でんきをけしてください。', vi: `Vì tôi sắp ${actionVi} nên hãy tắt đèn giúp tôi nhé.` }
            : {
                ja: '、少し時間をください。',
                kana: '、すこしじかんをください。',
                vi: `Vì ${actionVi} nên xin cho tôi thêm chút thời gian.`,
              },
    contrast_result: isStudyingOrWorking
      ? { ja: '、まだ上手になりません。', kana: '、まだじょうずになりません。', vi: `Dù ${actionVi} thế mà vẫn chưa giỏi lên.` }
      : isReturningHome
        ? { ja: '、まだ仕事が残っています。', kana: '、まだしごとがのこっています。', vi: `Dù đã ${actionVi} nhưng việc vẫn còn dang dở.` }
        : {
            ja: '、思ったより大変でした。',
            kana: '、おもったよりたいへんでした。',
            vi: `Dù ${actionVi} thế mà vẫn vất vả hơn tôi nghĩ.`,
          },
    contrast_clause: {
      ja: '、思ったより時間がかかりました。',
      kana: '、おもったよりじかんがかかりました。',
      vi: `Dù ${actionVi} nhưng lại mất nhiều thời gian hơn dự kiến.`,
    },
    conditional_clause: {
      ja: '、教えてください。',
      kana: '、おしえてください。',
      vi: `Nếu ${actionVi} thì hãy cho tôi biết nhé.`,
    },
    tari_pair: isSleeping
      ? { ja: '、本を読んだりします。', kana: '、ほんをよんだりします。', vi: `Tôi lúc thì ${actionVi}, lúc thì đọc sách.` }
      : {
          ja: '、休んだりします。',
          kana: '、やすんだりします。',
          vi: `Tôi ${actionVi} và nghỉ ngơi.`,
        },
    adjective_clause: {
      ja: '、ずっと便利です。',
      kana: '、ずっとべんりです。',
      vi: `So với ${meaningShort} thì tiện lợi hơn nhiều.`,
    },
    sentence_end: {
      ja: '。',
      kana: '。',
      vi: '',
    },
  };

  let follow = followMap[rule.followingClauseType] ?? { ja: '。', kana: '。', vi: '' };

  // Prevent ANY bare hanging particle/clause fragment (e.g. 仕事の。, 仕事も。, コーヒーを飲むと。, 仕事しか。)
  if (follow.ja === '。') {
    if (slug === 'n1-no-n2' || trailingJa === 'の') {
      follow = { ja: '時間です。', kana: 'じかんです。', vi: `Đây là thời gian của ${meaningShort}.` };
    } else if (trailingJa === 'ものの' || trailingJa === 'とはいうものの') {
      follow = { ja: '、うまくいきませんでした。', kana: '、うまくいきませんでした。', vi: `Tuy ${actionVi} nhưng mọi việc vẫn không suôn sẻ.` };
    } else if (slug === 'shika-nai' || trailingJa === 'しか') {
      follow = { ja: 'ありません。', kana: 'ありません。', vi: `Chỉ có ${meaningShort} mà thôi.` };
    } else if (slug === 'yori-comparison' || trailingJa === 'より') {
      follow = { ja: 'こちらのほうが便利です。', kana: 'こちらのほうがべんりです。', vi: `Cái này tiện hơn ${meaningShort}.` };
    } else if (slug === 'hou-ga-yori' || trailingJa.endsWith('ほうが')) {
      follow = { ja: 'いいです。', kana: 'いいです。', vi: `${meaningShort} thì tốt hơn.` };
    } else if (slug === 'ya-nado' || trailingJa === 'や') {
      follow = { ja: '本などがあります。', kana: 'ほんなどがあります。', vi: `Có ${meaningShort} và sách v.v.` };
    } else if (slug === 'ka-or' || trailingJa === 'か') {
      follow = { ja: 'どちらかにします。', kana: 'どちらかにします。', vi: `Tôi sẽ chọn ${meaningShort} hoặc cái kia.` };
    } else if (slug === 'mo-also' || trailingJa === 'も') {
      follow = { ja: '大切です。', kana: 'たいせつです。', vi: `${meaningShort} cũng rất quan trọng.` };
    } else if (slug === 'to-to-dochira-ga' || (grammar?.titleJa ?? '').includes('どちらが')) {
      follow = { ja: 'あれとどちらがいいですか。', kana: 'あれとどちらがいいですか。', vi: `Giữa ${meaningShort} và cái kia, cái nào tốt hơn?` };
    } else if (slug === 'to-together' || (wt.startsWith('noun_') && trailingJa === 'と')) {
      follow = { ja: '映画を見ます。', kana: 'えいがをみます。', vi: `Tôi xem phim cùng với ${meaningShort}.` };
    } else if (slug === 'wa' || trailingJa === 'は') {
      follow = { ja: 'とても大切です。', kana: 'とてもたいせつです。', vi: `${meaningShort} thì rất quan trọng.` };
    } else if (slug === 'o' || trailingJa === 'を') {
      const domain = classifyNounSemanticDomain(vocabulary);
      if (domain === 'action_event') {
        follow = { ja: '始めます。', kana: 'はじめます。', vi: `Tôi bắt đầu ${meaningShort}.` };
      } else if (domain === 'person') {
        follow = { ja: '手伝います。', kana: 'てつだいます。', vi: `Tôi giúp đỡ ${meaningShort}.` };
      } else if (domain === 'place') {
        follow = { ja: '訪ねます。', kana: 'たずねます。', vi: `Tôi ghé thăm ${meaningShort}.` };
      } else if (domain === 'thing_tool') {
        follow = { ja: '使います。', kana: 'つかいます。', vi: `Tôi sử dụng ${meaningShort}.` };
      } else {
        follow = { ja: '確認します。', kana: 'かくにんします。', vi: `Tôi xác nhận ${meaningShort}.` };
      }
    } else if (slug === 'ka-dou-ka' || trailingJa === 'かどうか') {
      follow = { ja: '分かりません。', kana: 'わかりません。', vi: `Tôi không biết có ${actionVi} hay không.` };
    } else if (slug === 'koto-nominalizer' || trailingJa === 'こと') {
      follow = { ja: 'は大切です。', kana: 'はたいせつです。', vi: `Việc ${actionVi} rất quan trọng.` };
    } else if (
      /(から|ので|のに|ても|でも|と|ば|たら|なら|せいで|おかげで|代わりに|かわりに|たびに|ついでに|とおりに|ばかりか|どころか|最中に|一方で|ずに|そばから|をもとに|を中心に|を皮切りに|の中で|あっての|ならでは|まで|までに|にかけて|に|で|へ|より|は|が|を|も|や|の)$/.test(
        expectedSegmentKanji
      ) &&
      !/(ですか|ますか|でしょうか|だろうか|たいです|ます|ません|ました|でした|です|ない|た|だ|ある|いる|なる|する|できる|れる|られる)$/.test(
        expectedSegmentKanji
      )
    ) {
      follow = pickContextAwareFollow({
        expectedSegmentKanji,
        actionVi,
        meaningShort,
        isAdj: wt === 'adj_i' || wt === 'adj_na',
        vocabKana: vocabulary.hiragana,
      });
    }
  }

  // Guard: 2-clause connectors (代わりに, 反面, 一方で, のに, ものの, にもかかわらず, おかげで, せいで, うちに...)
  // MUST NEVER end a 1-clause sentence with "。"; always pick a context-aware randomized 2nd clause!
  const isTwoClauseConnector =
    /(代わりに|かわりに|反面|はんめん|一方で|いっぽうで|のに|ものの|にもかかわらず|わりに|けれど|けれども|つつも|ながらも|おかげで|せいで|うちに|あいだに)$/.test(
      expectedSegmentKanji
    );
  if (isTwoClauseConnector && (!follow.ja || follow.ja === '。')) {
    follow = pickContextAwareFollow({
      expectedSegmentKanji,
      actionVi,
      meaningShort,
      isAdj: wt === 'adj_i' || wt === 'adj_na',
      vocabKana: vocabulary.hiragana,
    });
  }

  if (wt === 'adj_i' || wt === 'adj_na') {
    const isNegPast = /(くなかった|じゃなかった|ではなかった|ありませんでした)/.test(expectedSegmentKanji);
    const isNeg =
      isNegPast ||
      /(くない|じゃない|ではない|ないです|ありません)/.test(expectedSegmentKanji);
    const isPast = !isNeg && /(かった|でした|だった)/.test(expectedSegmentKanji);
    const hasLeadingModifier =
      Boolean((rule.prefixJa || '').trim()) ||
      /^(あまり|ぜんぜん|一番|とても|もしも|幸いなことに|決して|全く|少しも)/.test(expectedSegmentKanji) ||
      isNeg ||
      isTwoClauseConnector;
    const adjLeadJa = hasLeadingModifier ? 'これは' : 'これはとても';
    const adjLeadKana = hasLeadingModifier ? 'これは' : 'これはとても';
    const defaultAdjVi = isNegPast
      ? `Cái này đã không ${meaningShort}.`
      : isNeg
        ? `Cái này không ${meaningShort}.`
        : isPast
          ? `Cái này đã rất ${meaningShort}.`
          : hasLeadingModifier
            ? `Cái này ${meaningShort}.`
            : `Cái này rất ${meaningShort}.`;
    return {
      fullJa: `${adjLeadJa}${expectedSegmentKanji}${follow.ja}`,
      fullKana: `${adjLeadKana}${expectedSegmentKana}${follow.kana}`,
      fullVi: follow.vi || defaultAdjVi,
    };
  }

  let sentenceVi = follow.vi;
  if (!sentenceVi) {
    if (slug === 'tai' || trailingJa === 'たいです') sentenceVi = `Tôi muốn ${actionVi}.`;
    else if (slug === 'koto-ga-dekimasu') sentenceVi = `Tôi có thể ${actionVi}.`;
    else if (slug === 'nakereba-narimasen') sentenceVi = `Tôi phải ${actionVi}.`;
    else if (slug === 'te-mo-ii-desu') sentenceVi = `Bạn ${actionVi} cũng được.`;
    else if (slug === 'te-wa-ikemasen') sentenceVi = `Không được ${actionVi}.`;
    else if (slug === 'te-kudasai') sentenceVi = `Hãy ${actionVi} nhé.`;
    else if (slug === 'naide-kudasai') sentenceVi = `Xin đừng ${actionVi}.`;
    else if (slug === 'ta-koto-ga-aru') sentenceVi = `Tôi đã từng ${actionVi}.`;
    else if (slug === 'te-imasu') sentenceVi = `Bây giờ tôi đang ${actionVi}.`;
    else if (slug === 'to-omoimasu') sentenceVi = `Tôi nghĩ là sẽ ${actionVi}.`;
    else {
      const combinedVi = composeVietnameseCombinedMeaning({
        grammar,
        rule,
        vocabulary,
        trailingJa,
        leadingJa: (rule.prefixJa || '').trim(),
        expectedSegmentKanji,
      });
      const cap = combinedVi.charAt(0).toUpperCase() + combinedVi.slice(1);
      sentenceVi = `${cap}${obj.vi && !combinedVi.includes(obj.vi) ? ` (${obj.vi})` : ''}.`;
    }
  }

  // Keep leading adverbs (もしも, あまり, ぜんぜん, たとえ, 決して) BEFORE the verb object,
  // while keeping bound verbal prefixes (お, ご) attached directly to the verb (本をお読みになります)!
  const leadingAdv = (rule.prefixJa || '').trim();
  const isBoundVerbalPrefix = leadingAdv === 'お' || leadingAdv === 'ご';
  const fullJaBody =
    leadingAdv && !isBoundVerbalPrefix && obj.ja && expectedSegmentKanji.startsWith(leadingAdv)
      ? `${leadingAdv}${obj.ja}${expectedSegmentKanji.slice(leadingAdv.length)}`
      : `${obj.ja}${expectedSegmentKanji}`;
  const leadingAdvKana = resolveSegmentKana(leadingAdv);
  const fullKanaBody =
    leadingAdvKana && !isBoundVerbalPrefix && obj.kana && expectedSegmentKana.startsWith(leadingAdvKana)
      ? `${leadingAdvKana}${obj.kana}${expectedSegmentKana.slice(leadingAdvKana.length)}`
      : `${obj.kana}${expectedSegmentKana}`;

  return {
    fullJa: `${fullJaBody}${follow.ja}`,
    fullKana: `${fullKanaBody}${follow.kana}`,
    fullVi: sentenceVi,
  };
}
