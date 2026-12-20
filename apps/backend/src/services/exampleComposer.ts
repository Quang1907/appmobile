/**
 * Sakura Sensei – Grounded Example Composer.
 *
 * Builds natural Japanese example sentences (with exact kana reading and a matching
 * Vietnamese translation) for a chosen grammar pattern + vocabulary word WITHOUT any
 * external LLM. Every sentence is assembled from:
 *   1. The exact conjugated segment produced by the shared conjugation engine.
 *   2. A curated, semantically appropriate argument frame for the word (e.g. ご飯を + 食べる).
 *   3. A grammar-category template whose following clause and Vietnamese translation are
 *      hand-authored and always grammatical (sau khi / trước khi / vì / để / nếu ...).
 * When no safe template exists for a pattern, the composer returns ONLY authentic example
 * sentences stored in MySQL – it never invents an unnatural sentence.
 */

export interface VerbFrame {
  argJa: string;
  argKana: string;
  /** Full Vietnamese verb phrase including the argument, e.g. "ăn cơm" */
  vi: string;
}

/** Curated argument frames for the most frequent JLPT verbs (keyed by kanji or kana). */
export const VERB_FRAMES: Record<string, VerbFrame> = {
  食べる: { argJa: 'ご飯を', argKana: 'ごはんを', vi: 'ăn cơm' },
  飲む: { argJa: 'お茶を', argKana: 'おちゃを', vi: 'uống trà' },
  行く: { argJa: '学校へ', argKana: 'がっこうへ', vi: 'đi đến trường' },
  来る: { argJa: '日本へ', argKana: 'にほんへ', vi: 'đến Nhật Bản' },
  帰る: { argJa: '家へ', argKana: 'うちへ', vi: 'về nhà' },
  見る: { argJa: '映画を', argKana: 'えいがを', vi: 'xem phim' },
  読む: { argJa: '本を', argKana: 'ほんを', vi: 'đọc sách' },
  書く: { argJa: '手紙を', argKana: 'てがみを', vi: 'viết thư' },
  聞く: { argJa: '音楽を', argKana: 'おんがくを', vi: 'nghe nhạc' },
  話す: { argJa: '友達と', argKana: 'ともだちと', vi: 'nói chuyện với bạn' },
  買う: { argJa: 'パンを', argKana: 'パンを', vi: 'mua bánh mì' },
  作る: { argJa: '料理を', argKana: 'りょうりを', vi: 'nấu ăn' },
  会う: { argJa: '友達に', argKana: 'ともだちに', vi: 'gặp bạn bè' },
  待つ: { argJa: 'バスを', argKana: 'バスを', vi: 'chờ xe buýt' },
  遊ぶ: { argJa: '公園で', argKana: 'こうえんで', vi: 'chơi ở công viên' },
  泳ぐ: { argJa: '海で', argKana: 'うみで', vi: 'bơi ở biển' },
  寝る: { argJa: '早く', argKana: 'はやく', vi: 'ngủ sớm' },
  起きる: { argJa: '朝早く', argKana: 'あさはやく', vi: 'dậy sớm' },
  働く: { argJa: '会社で', argKana: 'かいしゃで', vi: 'làm việc ở công ty' },
  休む: { argJa: '家で', argKana: 'いえで', vi: 'nghỉ ngơi ở nhà' },
  使う: { argJa: 'パソコンを', argKana: 'パソコンを', vi: 'dùng máy tính' },
  乗る: { argJa: '電車に', argKana: 'でんしゃに', vi: 'lên tàu điện' },
  降りる: { argJa: '電車を', argKana: 'でんしゃを', vi: 'xuống tàu điện' },
  入る: { argJa: '部屋に', argKana: 'へやに', vi: 'vào phòng' },
  出る: { argJa: '家を', argKana: 'いえを', vi: 'ra khỏi nhà' },
  出かける: { argJa: '買い物に', argKana: 'かいものに', vi: 'ra ngoài mua sắm' },
  開ける: { argJa: '窓を', argKana: 'まどを', vi: 'mở cửa sổ' },
  閉める: { argJa: 'ドアを', argKana: 'ドアを', vi: 'đóng cửa' },
  洗う: { argJa: '手を', argKana: 'てを', vi: 'rửa tay' },
  浴びる: { argJa: 'シャワーを', argKana: 'シャワーを', vi: 'tắm vòi sen' },
  掃除する: { argJa: '部屋を', argKana: 'へやを', vi: 'dọn phòng' },
  洗濯する: { argJa: '服を', argKana: 'ふくを', vi: 'giặt quần áo' },
  勉強する: { argJa: '日本語を', argKana: 'にほんごを', vi: 'học tiếng Nhật' },
  練習する: { argJa: 'ピアノを', argKana: 'ピアノを', vi: 'luyện tập piano' },
  運動する: { argJa: '毎朝', argKana: 'まいあさ', vi: 'tập thể dục mỗi sáng' },
  散歩する: { argJa: '公園を', argKana: 'こうえんを', vi: 'đi dạo trong công viên' },
  旅行する: { argJa: '京都を', argKana: 'きょうとを', vi: 'du lịch Kyoto' },
  料理する: { argJa: '家で', argKana: 'いえで', vi: 'nấu ăn ở nhà' },
  電話する: { argJa: '母に', argKana: 'ははに', vi: 'gọi điện cho mẹ' },
  連絡する: { argJa: '先生に', argKana: 'せんせいに', vi: 'liên lạc với giáo viên' },
  準備する: { argJa: '会議の資料を', argKana: 'かいぎのしりょうを', vi: 'chuẩn bị tài liệu cuộc họp' },
  確認する: { argJa: 'メールを', argKana: 'メールを', vi: 'kiểm tra email' },
  説明する: { argJa: '計画を', argKana: 'けいかくを', vi: 'giải thích kế hoạch' },
  相談する: { argJa: '先輩に', argKana: 'せんぱいに', vi: 'hỏi ý kiến đàn anh' },
  参加する: { argJa: 'パーティーに', argKana: 'パーティーに', vi: 'tham gia bữa tiệc' },
  結婚する: { argJa: '彼と', argKana: 'かれと', vi: 'kết hôn với anh ấy' },
  卒業する: { argJa: '大学を', argKana: 'だいがくを', vi: 'tốt nghiệp đại học' },
  出発する: { argJa: '空港を', argKana: 'くうこうを', vi: 'khởi hành từ sân bay' },
  運転する: { argJa: '車を', argKana: 'くるまを', vi: 'lái ô tô' },
  する: { argJa: '宿題を', argKana: 'しゅくだいを', vi: 'làm bài tập' },
  教える: { argJa: '日本語を', argKana: 'にほんごを', vi: 'dạy tiếng Nhật' },
  習う: { argJa: '空手を', argKana: 'からてを', vi: 'học karate' },
  覚える: { argJa: '漢字を', argKana: 'かんじを', vi: 'ghi nhớ chữ Hán' },
  忘れる: { argJa: '傘を', argKana: 'かさを', vi: 'quên ô' },
  借りる: { argJa: '本を', argKana: 'ほんを', vi: 'mượn sách' },
  貸す: { argJa: 'ペンを', argKana: 'ペンを', vi: 'cho mượn bút' },
  返す: { argJa: '本を', argKana: 'ほんを', vi: 'trả sách' },
  送る: { argJa: 'メールを', argKana: 'メールを', vi: 'gửi email' },
  撮る: { argJa: '写真を', argKana: 'しゃしんを', vi: 'chụp ảnh' },
  歩く: { argJa: '駅まで', argKana: 'えきまで', vi: 'đi bộ đến ga' },
  走る: { argJa: '公園を', argKana: 'こうえんを', vi: 'chạy trong công viên' },
  住む: { argJa: '東京に', argKana: 'とうきょうに', vi: 'sống ở Tokyo' },
  着る: { argJa: 'コートを', argKana: 'コートを', vi: 'mặc áo khoác' },
  脱ぐ: { argJa: '靴を', argKana: 'くつを', vi: 'cởi giày' },
  履く: { argJa: '靴を', argKana: 'くつを', vi: 'đi giày' },
  始める: { argJa: '仕事を', argKana: 'しごとを', vi: 'bắt đầu công việc' },
  終わる: { argJa: '授業が', argKana: 'じゅぎょうが', vi: 'giờ học kết thúc' },
  始まる: { argJa: '映画が', argKana: 'えいがが', vi: 'bộ phim bắt đầu' },
  持つ: { argJa: '荷物を', argKana: 'にもつを', vi: 'cầm hành lý' },
  探す: { argJa: '鍵を', argKana: 'かぎを', vi: 'tìm chìa khóa' },
  払う: { argJa: 'お金を', argKana: 'おかねを', vi: 'trả tiền' },
  調べる: { argJa: '言葉の意味を', argKana: 'ことばのいみを', vi: 'tra nghĩa của từ' },
  考える: { argJa: '将来のことを', argKana: 'しょうらいのことを', vi: 'suy nghĩ về tương lai' },
  手伝う: { argJa: '母を', argKana: 'ははを', vi: 'giúp mẹ' },
  歌う: { argJa: '歌を', argKana: 'うたを', vi: 'hát' },
  弾く: { argJa: 'ギターを', argKana: 'ギターを', vi: 'chơi đàn guitar' },
  登る: { argJa: '山に', argKana: 'やまに', vi: 'leo núi' },
  頑張る: { argJa: '試験まで', argKana: 'しけんまで', vi: 'cố gắng cho đến kỳ thi' },
  着く: { argJa: '駅に', argKana: 'えきに', vi: 'đến ga' },
  分かる: { argJa: '意味が', argKana: 'いみが', vi: 'hiểu ý nghĩa' },
  わかる: { argJa: '意味が', argKana: 'いみが', vi: 'hiểu ý nghĩa' },
  降る: { argJa: '雨が', argKana: 'あめが', vi: 'trời mưa' },
  吸う: { argJa: 'たばこを', argKana: 'たばこを', vi: 'hút thuốc' },
  消す: { argJa: '電気を', argKana: 'でんきを', vi: 'tắt đèn' },
  つける: { argJa: '電気を', argKana: 'でんきを', vi: 'bật đèn' },
  切る: { argJa: '野菜を', argKana: 'やさいを', vi: 'cắt rau' },
  置く: { argJa: '荷物を', argKana: 'にもつを', vi: 'đặt hành lý' },
  答える: { argJa: '質問に', argKana: 'しつもんに', vi: 'trả lời câu hỏi' },
  質問する: { argJa: '先生に', argKana: 'せんせいに', vi: 'đặt câu hỏi cho giáo viên' },
  留学する: { argJa: '日本に', argKana: 'にほんに', vi: 'du học Nhật Bản' },
  入学する: { argJa: '大学に', argKana: 'だいがくに', vi: 'nhập học đại học' },
  予約する: { argJa: 'レストランを', argKana: 'レストランを', vi: 'đặt bàn nhà hàng' },
  利用する: { argJa: '図書館を', argKana: 'としょかんを', vi: 'sử dụng thư viện' },
  紹介する: { argJa: '友達を', argKana: 'ともだちを', vi: 'giới thiệu bạn bè' },
  案内する: { argJa: 'お客さんを', argKana: 'おきゃくさんを', vi: 'hướng dẫn khách' },
  見せる: { argJa: '写真を', argKana: 'しゃしんを', vi: 'cho xem ảnh' },
  呼ぶ: { argJa: 'タクシーを', argKana: 'タクシーを', vi: 'gọi taxi' },
  渡る: { argJa: '橋を', argKana: 'はしを', vi: 'đi qua cầu' },
  曲がる: { argJa: '角を', argKana: 'かどを', vi: 'rẽ ở góc đường' },
  止める: { argJa: '車を', argKana: 'くるまを', vi: 'dừng xe' },
  急ぐ: { argJa: '駅へ', argKana: 'えきへ', vi: 'vội ra ga' },
  会議する: { argJa: 'チームで', argKana: 'チームで', vi: 'họp cùng nhóm' },
};

export type GrammarCategory =
  | 'after'
  | 'te_kara'
  | 'before'
  | 'while'
  | 'during'
  | 'every_time'
  | 'when'
  | 'reason'
  | 'reason_positive'
  | 'reason_negative'
  | 'purpose'
  | 'contrast'
  | 'even_if'
  | 'condition'
  | 'want'
  | 'request'
  | 'neg_request'
  | 'permission'
  | 'prohibition'
  | 'obligation'
  | 'not_necessary'
  | 'ability'
  | 'experience'
  | 'progressive'
  | 'intention'
  | 'try'
  | 'completion'
  | 'preparation'
  | 'guess'
  | 'hearsay'
  | 'looks_like'
  | 'advice'
  | 'invite'
  | 'offer'
  | 'too_much'
  | 'easy'
  | 'hard'
  | 'think'
  | 'unknown';

const CATEGORY_RULES: Array<{ cat: GrammarCategory; re: RegExp }> = [
  { cat: 'te_kara', re: /てから|te-kara/ },
  { cat: 'after', re: /あとで|後で|ato-de/ },
  { cat: 'before', re: /前に|まえに|mae-ni/ },
  { cat: 'while', re: /ながら|nagara/ },
  { cat: 'during', re: /うちに|あいだに|間に|最中に|uchi-ni|saichuu/ },
  { cat: 'every_time', re: /たびに|tabi-ni/ },
  { cat: 'not_necessary', re: /なくてもいい|nakutemo-ii/ },
  { cat: 'neg_request', re: /ないでください|naide-kudasai/ },
  { cat: 'request', re: /てください|te-kudasai/ },
  { cat: 'permission', re: /てもいい|te-mo-ii|てもかまわない|te-mo-kamawanai/ },
  { cat: 'prohibition', re: /てはいけ|te-wa-ikemasen/ },
  { cat: 'obligation', re: /なければ|nakereba/ },
  { cat: 'ability', re: /ことができ|koto-ga-dekimasu/ },
  { cat: 'experience', re: /たことがあ|ta-koto-ga-aru/ },
  { cat: 'progressive', re: /ています|te-imasu/ },
  { cat: 'intention', re: /つもり|tsumori|ようと思|volitional-to-omou/ },
  { cat: 'try', re: /てみる|てみます|te-miru/ },
  { cat: 'completion', re: /てしま|te-shima/ },
  { cat: 'preparation', re: /ておく|ておきます|te-okimasu/ },
  { cat: 'hearsay', re: /sou-desu-hearsay|と言っていました/ },
  { cat: 'looks_like', re: /sou-desu-looks/ },
  { cat: 'guess', re: /でしょう|かもしれ|kamoshiremasen|deshou|hazu|はず|you-da-mitai|rashii/ },
  { cat: 'advice', re: /ほうがいい|hou-ga-ii/ },
  { cat: 'offer', re: /ましょうか|mashou-ka/ },
  { cat: 'invite', re: /ましょう|mashou-invite/ },
  { cat: 'too_much', re: /すぎ|sugiru/ },
  { cat: 'easy', re: /やすい|yasui/ },
  { cat: 'think', re: /と思います|to-omoimasu/ },
  { cat: 'want', re: /たい|^tai$/ },
  { cat: 'reason_positive', re: /おかげで|okage/ },
  { cat: 'reason_negative', re: /せいで|sei-de/ },
  { cat: 'purpose', re: /ために|tame-ni|no-ni-purpose/ },
  { cat: 'even_if', re: /ても|temo-even-if|たとえ/ },
  { cat: 'contrast', re: /のに|noni/ },
  { cat: 'reason', re: /ので|node|kara-reason/ },
  { cat: 'condition', re: /たら|tara-conditional|ba-conditional|nara-conditional|to-conditional/ },
  { cat: 'when', re: /とき|toki-when/ },
];

export function classifyGrammar(slug: string, titleJa: string, suffixJa: string): GrammarCategory {
  const haystack = `${slug} ${titleJa} ${suffixJa}`;
  // Slug-first matching avoids false positives (e.g. 'yasui-nikui' covers both easy & hard)
  if (/yasui-nikui/.test(slug)) return /にくい/.test(suffixJa) ? 'hard' : 'easy';
  for (const rule of CATEGORY_RULES) {
    if (rule.re.test(haystack)) return rule.cat;
  }
  return 'unknown';
}

interface CategoryTemplate {
  /** following clause appended after the conjugated segment for connector patterns */
  followJa?: string;
  followKana?: string;
  vi: (x: string, kind: WordKind) => string;
  /** word kinds this template sounds natural with */
  kinds: WordKind[];
}

export type WordKind = 'verb' | 'noun' | 'adj';

const TEMPLATES: Partial<Record<GrammarCategory, CategoryTemplate>> = {
  after: {
    followJa: '、少し休みます。',
    followKana: '、すこしやすみます。',
    vi: (x, k) => (k === 'noun' ? `Sau ${x}, tôi nghỉ ngơi một chút.` : `Sau khi ${x}, tôi nghỉ ngơi một chút.`),
    kinds: ['verb', 'noun'],
  },
  te_kara: {
    followJa: '、少し休みます。',
    followKana: '、すこしやすみます。',
    vi: (x) => `Sau khi ${x} xong, tôi mới nghỉ ngơi một chút.`,
    kinds: ['verb'],
  },
  before: {
    followJa: '、準備をします。',
    followKana: '、じゅんびをします。',
    vi: (x, k) => (k === 'noun' ? `Trước ${x}, tôi chuẩn bị.` : `Trước khi ${x}, tôi chuẩn bị.`),
    kinds: ['verb', 'noun'],
  },
  while: {
    followJa: '、歩きます。',
    followKana: '、あるきます。',
    vi: (x) => `Tôi vừa ${x} vừa đi bộ.`,
    kinds: ['verb'],
  },
  during: {
    followJa: '、電話が来ました。',
    followKana: '、でんわがきました。',
    vi: (x, k) => (k === 'noun' ? `Trong lúc ${x} thì có điện thoại đến.` : `Trong lúc ${x} thì có điện thoại đến.`),
    kinds: ['verb', 'noun'],
  },
  every_time: {
    followJa: '、写真を撮ります。',
    followKana: '、しゃしんをとります。',
    vi: (x) => `Mỗi lần ${x}, tôi đều chụp ảnh.`,
    kinds: ['verb', 'noun'],
  },
  when: {
    followJa: '、気をつけてください。',
    followKana: '、きをつけてください。',
    vi: (x) => `Khi ${x}, hãy cẩn thận nhé.`,
    kinds: ['verb', 'noun', 'adj'],
  },
  reason: {
    followJa: '、今日は早く寝ます。',
    followKana: '、きょうははやくねます。',
    vi: (x) => `Vì ${x} nên hôm nay tôi sẽ ngủ sớm.`,
    kinds: ['verb'],
  },
  reason_positive: {
    followJa: '、うまくいきました。',
    followKana: '、うまくいきました。',
    vi: (x) => `Nhờ ${x} mà mọi việc đã suôn sẻ.`,
    kinds: ['verb', 'noun'],
  },
  reason_negative: {
    followJa: '、遅れてしまいました。',
    followKana: '、おくれてしまいました。',
    vi: (x) => `Tại ${x} mà tôi đã bị trễ.`,
    kinds: ['verb', 'noun'],
  },
  purpose: {
    followJa: '、毎日頑張っています。',
    followKana: '、まいにちがんばっています。',
    vi: (x) => `Để ${x}, tôi đang cố gắng mỗi ngày.`,
    kinds: ['verb', 'noun'],
  },
  contrast: {
    followJa: '、うまくいきませんでした。',
    followKana: '、うまくいきませんでした。',
    vi: (x) => `Dù ${x} vậy mà mọi việc vẫn không suôn sẻ.`,
    kinds: ['verb'],
  },
  even_if: {
    followJa: '、大丈夫です。',
    followKana: '、だいじょうぶです。',
    vi: (x) => `Dù ${x} thì cũng không sao.`,
    kinds: ['verb', 'adj', 'noun'],
  },
  condition: {
    followJa: '、教えてください。',
    followKana: '、おしえてください。',
    vi: (x) => `Nếu ${x} thì hãy cho tôi biết nhé.`,
    kinds: ['verb', 'adj', 'noun'],
  },
  want: { vi: (x) => `Tôi muốn ${x}.`, kinds: ['verb'] },
  request: { vi: (x) => `Hãy ${x} nhé.`, kinds: ['verb'] },
  neg_request: { vi: (x) => `Xin đừng ${x}.`, kinds: ['verb'] },
  permission: { vi: (x) => `Bạn ${x} cũng được.`, kinds: ['verb'] },
  prohibition: { vi: (x) => `Không được ${x}.`, kinds: ['verb'] },
  obligation: { vi: (x) => `Tôi phải ${x}.`, kinds: ['verb'] },
  not_necessary: { vi: (x) => `Không cần ${x} cũng được.`, kinds: ['verb'] },
  ability: { vi: (x) => `Tôi có thể ${x}.`, kinds: ['verb'] },
  experience: { vi: (x) => `Tôi đã từng ${x}.`, kinds: ['verb'] },
  progressive: { vi: (x) => `Bây giờ tôi đang ${x}.`, kinds: ['verb'] },
  intention: { vi: (x) => `Tôi định ${x}.`, kinds: ['verb'] },
  try: { vi: (x) => `Tôi sẽ thử ${x}.`, kinds: ['verb'] },
  completion: { vi: (x) => `Tôi đã lỡ ${x} mất rồi.`, kinds: ['verb'] },
  preparation: { vi: (x) => `Tôi sẽ ${x} sẵn từ trước.`, kinds: ['verb'] },
  guess: { vi: (x, k) => (k === 'verb' ? `Có lẽ (người đó) sẽ ${x}.` : `Có lẽ là ${x}.`), kinds: ['verb', 'adj', 'noun'] },
  hearsay: { vi: (x) => `Nghe nói (người đó) ${x}.`, kinds: ['verb', 'adj', 'noun'] },
  looks_like: { vi: (x) => `Trông có vẻ ${x}.`, kinds: ['adj', 'verb'] },
  advice: { vi: (x) => `Bạn nên ${x} thì hơn.`, kinds: ['verb'] },
  invite: { vi: (x) => `Chúng ta cùng ${x} nhé.`, kinds: ['verb'] },
  offer: { vi: (x) => `Để tôi ${x} giúp bạn nhé?`, kinds: ['verb'] },
  too_much: { vi: (x, k) => (k === 'verb' ? `Tôi đã ${x} quá nhiều.` : `${capitalize(x)} quá.`), kinds: ['verb', 'adj'] },
  easy: { vi: (x) => `Việc ${x} rất dễ.`, kinds: ['verb'] },
  hard: { vi: (x) => `Việc ${x} rất khó.`, kinds: ['verb'] },
  think: { vi: (x, k) => (k === 'verb' ? `Tôi nghĩ là (anh ấy) sẽ ${x}.` : `Tôi nghĩ là ${x}.`), kinds: ['verb', 'adj', 'noun'] },
};

function capitalize(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** Cleans a dictionary gloss like "đi; đến (nơi nào)" into a short phrase "đi". */
export function cleanMeaningVi(raw: string): string {
  const first = String(raw || '')
    .split(/[;；,，、/／]|\s\(|（/)[0]!
    .replace(/^(to |sự |việc )/i, '')
    .trim();
  return first.length > 0 ? first.toLowerCase() : String(raw || '').trim().toLowerCase();
}

export function getWordKind(wordTypeCode: string): WordKind {
  if (wordTypeCode.startsWith('verb_')) return 'verb';
  if (wordTypeCode === 'adj_i' || wordTypeCode === 'adj_na') return 'adj';
  return 'noun';
}

export interface ComposedExample {
  sentenceJa: string;
  readingKana: string;
  meaningVi: string;
  naturalnessNoteVi: string;
  breakdown: Array<{ part: string; explanationVi: string }>;
}

export function composeGroundedExample(params: {
  category: GrammarCategory;
  wordKind: WordKind;
  isSentenceEnd: boolean;
  segmentJa: string;
  segmentKana: string;
  frame: VerbFrame | null;
  wordViPhrase: string;
  wordDisplay: string;
  wordTypeNameVi: string;
  conjugatedDisplay: string;
  formNameVi: string;
  grammarTitleJa: string;
  grammarMeaningVi: string;
}): ComposedExample | null {
  const tpl = TEMPLATES[params.category];
  if (!tpl || !tpl.kinds.includes(params.wordKind)) return null;

  const hasFollow = Boolean(tpl.followJa);
  // Connector templates need a following clause; sentence-end templates must end the sentence.
  if (hasFollow && params.isSentenceEnd) return null;
  if (!hasFollow && !params.isSentenceEnd) return null;

  const frame = params.wordKind === 'verb' ? params.frame : null;
  const argJa = frame?.argJa ?? '';
  const argKana = frame?.argKana ?? '';
  const x = frame?.vi ?? params.wordViPhrase;

  const sentenceJa = `${argJa}${params.segmentJa}${hasFollow ? tpl.followJa : '。'}`;
  const readingKana = `${argKana}${params.segmentKana}${hasFollow ? tpl.followKana : '。'}`;

  const breakdown: ComposedExample['breakdown'] = [];
  if (frame) {
    breakdown.push({ part: frame.argJa, explanationVi: `Thành phần bổ nghĩa cho động từ (tân ngữ / nơi chốn / đối tượng) → "${frame.vi}"` });
  }
  breakdown.push({ part: params.wordDisplay, explanationVi: `${params.wordTypeNameVi} — nghĩa gốc: "${params.wordViPhrase}"` });
  breakdown.push({ part: params.conjugatedDisplay, explanationVi: `Chia sang ${params.formNameVi} theo quy tắc của mẫu ${params.grammarTitleJa}` });
  breakdown.push({ part: params.segmentJa, explanationVi: `Cụm ngữ pháp hoàn chỉnh: ${params.grammarMeaningVi}` });
  if (hasFollow && tpl.followJa) {
    breakdown.push({ part: tpl.followJa.replace(/^、/, ''), explanationVi: 'Vế sau tự nhiên, phù hợp ý nghĩa của mẫu ngữ pháp' });
  }

  return {
    sentenceJa,
    readingKana,
    meaningVi: tpl.vi(x, params.wordKind),
    naturalnessNoteVi: 'Câu do Sakura Sensei lắp ghép theo quy tắc chia thể chuẩn và khung câu tự nhiên đã kiểm duyệt.',
    breakdown,
  };
}
