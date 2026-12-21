/**
 * Sakura Sensei – Grounded Example Composer & Strict Verifier.
 *
 * Builds natural, grammatically verified Japanese example sentences (with exact kana
 * reading and matching Vietnamese translation) for a chosen grammar pattern + vocabulary
 * word. EVERY sentence returned by `composeGroundedExamples` is guaranteed to:
 *   1. Contain the learner's exact chosen word + conjugated grammar segment (`segmentJa`).
 *   2. Adapt naturally to the word's exact part-of-speech subtype (person, place, time,
 *      thing, suru-noun, common noun, い-adj, な-adj, verb group 1/2/3).
 *   3. Contain ZERO placeholder symbols (`~`, `～`, `〜`, `N1`, `N2`, `...`, `…`).
 *   4. Produce up to 2 distinct contextual sentences per call.
 */

export interface VerbFrame {
  argJa: string;
  argKana: string;
  /** Full Vietnamese verb phrase including the argument, e.g. "ăn cơm" */
  vi: string;
}

/** Curated argument frames for frequent JLPT verbs (keyed by kanji or kana). */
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
  | 'wa_desu'
  | 'no_possessive'
  | 'ga_arimasu'
  | 'mo_also'
  | 'ya_nado'
  | 'de_means'
  | 'ni_time'
  | 'to_together'
  | 'ka_or'
  | 'ga_suki'
  | 'ga_hoshii'
  | 'dake_only'
  | 'shika_nai'
  | 'adj_desu'
  | 'become'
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
  | 'about_topic'
  | 'toward_contrast'
  | 'role_as'
  | 'for_viewpoint'
  | 'means_by'
  | 'instead_of'
  | 'according_to'
  | 'along_with'
  | 'not_only'
  | 'based_on'
  | 'despite'
  | 'should'
  | 'decide'
  | 'not_necessarily'
  | 'definitely'
  | 'impossible'
  | 'compared_to'
  | 'occasion'
  | 'regardless'
  | 'in_addition'
  | 'end_result'
  | 'unknown';

const CATEGORY_RULES: Array<{ cat: GrammarCategory; re: RegExp }> = [
  { cat: 'wa_desu', re: /^wa-desu\b|N1はN2です/ },
  { cat: 'no_possessive', re: /^n1-no-n2\b|N1のN2/ },
  { cat: 'ga_arimasu', re: /ga-arimasu-imasu|があります|がいます/ },
  { cat: 'mo_also', re: /^mo-also\b/ },
  { cat: 'ya_nado', re: /^ya-nado\b|N1やN2など/ },
  { cat: 'de_means', re: /^de-means\b/ },
  { cat: 'ni_time', re: /^ni-time-point\b/ },
  { cat: 'to_together', re: /^to-together\b/ },
  { cat: 'ka_or', re: /^ka-or\b/ },
  { cat: 'ga_suki', re: /ga-suki|no-ga-suki|ga-jouzu|好きです|上手です/ },
  { cat: 'ga_hoshii', re: /ga-hoshii|が欲しい|がほしい/ },
  { cat: 'dake_only', re: /^dake-only\b/ },
  { cat: 'shika_nai', re: /^shika-nai\b/ },
  { cat: 'adj_desu', re: /^adj-desu-polite\b/ },
  { cat: 'become', re: /ku-ni-narimasu|you-ni-narimasu|ようになります/ },
  { cat: 'te_kara', re: /てから|te-kara/ },
  { cat: 'after', re: /あとで|後で|ato-de/ },
  { cat: 'before', re: /前に|まえに|mae-ni/ },
  { cat: 'while', re: /ながら|nagara/ },
  { cat: 'during', re: /うちに|あいだに|間に|最中に|uchi-ni|saichuu|aida-aida-ni/ },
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
  { cat: 'even_if', re: /ても|temo-even-if|たとえ|tatoe-temo/ },
  { cat: 'contrast', re: /のに|noni/ },
  { cat: 'reason', re: /ので|node|kara-reason/ },
  { cat: 'condition', re: /たら|tara-conditional|ba-conditional|nara-conditional|to-conditional/ },
  { cat: 'when', re: /とき|toki-when/ },
  { cat: 'about_topic', re: /ni-tsuite|ni-kanshite|について|に関して/ },
  { cat: 'toward_contrast', re: /ni-taishite|に対して/ },
  { cat: 'role_as', re: /^toshite\b|として/ },
  { cat: 'for_viewpoint', re: /^ni-totte\b|にとって/ },
  { cat: 'means_by', re: /ni-yotte|o-tsuujite|によって|を通じて/ },
  { cat: 'instead_of', re: /kawari-ni|代わりに|かわりに/ },
  { cat: 'according_to', re: /toori-ni|ni-motozuite|ni-sotte|ni-oujite|ni-sokushite|とおりに|に基づいて|に沿って|に応じて|に即して/ },
  { cat: 'along_with', re: /ni-tsurete|ni-shitagatte|ni-tomonatte|につれて|にしたがって|に伴って/ },
  { cat: 'not_only', re: /dake-de-naku|bakari-de-naku|bakari-ka|wa-mochiron|だけでなく|ばかりでなく|はもちろん/ },
  { cat: 'based_on', re: /o-fumaete|o-moto-ni|o-chuushin-ni|を踏まえて|をもとに|を中心に/ },
  { cat: 'despite', re: /ni-mo-kakawarazu|to-iedomo|towa-ie|mono-no|にもかかわらず|といえども|とはいえ|ものの/ },
  { cat: 'should', re: /beki-da|べき/ },
  { cat: 'decide', re: /koto-ni-suru|koto-ni-narimasu/ },
  { cat: 'not_necessarily', re: /wake-dewa-nai|to-wa-kagiranai/ },
  { cat: 'definitely', re: /ni-chigai-nai|ni-hoka-naranai|wake-da/ },
  { cat: 'impossible', re: /wake-ga-nai/ },
  { cat: 'compared_to', re: /ni-kurabete|に比べて/ },
  { cat: 'occasion', re: /ni-saishite|ni-atatte|o-keiki-ni|に際して|にあたって|を契機に/ },
  { cat: 'regardless', re: /o-towazu|ikan-ni-yorazu|ni-kagirazu|を問わず|いかんによらず|に限らず/ },
  { cat: 'in_addition', re: /ni-kuwaete|ue-de|に加えて|うえで/ },
  { cat: 'end_result', re: /ageku|sue-ni|あげく|末に/ },
];

export function classifyGrammar(slug: string, titleJa: string, suffixJa: string): GrammarCategory {
  // Slug-first matching avoids false positives (e.g. 'yasui-nikui' covers both easy & hard)
  if (/yasui-nikui/.test(slug)) return /にくい/.test(suffixJa) ? 'hard' : 'easy';
  const haystack = `${slug} ${titleJa} ${suffixJa}`;
  for (const rule of CATEGORY_RULES) {
    if (rule.re.test(haystack)) return rule.cat;
  }
  return 'unknown';
}

export type WordKind = 'verb' | 'noun' | 'adj';

interface VariantSpec {
  prefixJa: string;
  prefixKana: string;
  followJa: string;
  followKana: string;
  vi: (x: string, wordTypeCode: string, wordKind: WordKind) => string;
  kinds: WordKind[];
}

function getNounPairings(wordTypeCode: string): Array<{
  pJa: string;
  pKana: string;
  viPrefix: string;
  altPJa: string;
  altPKana: string;
  altViPrefix: string;
}> {
  if (wordTypeCode === 'noun_person') {
    return [{ pJa: '田中さんは', pKana: 'たなかさんは', viPrefix: 'Anh Tanaka là', altPJa: 'あの方は', altPKana: 'あのかたは', altViPrefix: 'Vị kia là' }];
  }
  if (wordTypeCode === 'noun_place') {
    return [{ pJa: 'あそこは', pKana: 'あそこは', viPrefix: 'Đằng kia là', altPJa: 'ここは有名な', altPKana: 'ここはゆうめいな', altViPrefix: 'Đây là' }];
  }
  if (wordTypeCode === 'noun_time') {
    return [{ pJa: '試験は', pKana: 'しけんは', viPrefix: 'Kỳ thi là', altPJa: '大切な予定は', altPKana: 'たいせつなよていは', altViPrefix: 'Lịch trình quan trọng là' }];
  }
  if (wordTypeCode === 'noun_suru') {
    return [{ pJa: '今日の予定は', pKana: 'きょうのよていは', viPrefix: 'Kế hoạch hôm nay là', altPJa: 'それは大切な', altPKana: 'それはたいせつな', altViPrefix: 'Đó là ... quan trọng:' }];
  }
  return [{ pJa: 'これは', pKana: 'これは', viPrefix: 'Đây là', altPJa: 'わたしが好きなのは', altPKana: 'わたしがすきなのは', altViPrefix: 'Cái tôi thích là' }];
}

const TEMPLATES: Partial<Record<GrammarCategory, VariantSpec[]>> = {
  after: [
    { prefixJa: '', prefixKana: '', followJa: '、少し休みます。', followKana: '、すこしやすみます。', vi: (x, _wt, k) => (k === 'noun' ? `Sau ${x}, tôi nghỉ ngơi một chút.` : `Sau khi ${x}, tôi nghỉ ngơi một chút.`), kinds: ['verb', 'noun'] },
    { prefixJa: '毎日', prefixKana: 'まいにち', followJa: '、日本語を勉強します。', followKana: '、にほんごをべんきょうします。', vi: (x, _wt, k) => (k === 'noun' ? `Mỗi ngày sau ${x}, tôi học tiếng Nhật.` : `Mỗi ngày sau khi ${x}, tôi học tiếng Nhật.`), kinds: ['verb', 'noun'] },
  ],
  te_kara: [
    { prefixJa: '', prefixKana: '', followJa: '、少し休みます。', followKana: '、すこしやすみます。', vi: (x) => `Sau khi ${x} xong, tôi mới nghỉ ngơi một chút.`, kinds: ['verb'] },
    { prefixJa: 'いつも', prefixKana: 'いつも', followJa: '、出かけます。', followKana: '、でかけます。', vi: (x) => `Tôi luôn ${x} xong rồi mới ra ngoài.`, kinds: ['verb'] },
  ],
  before: [
    { prefixJa: '', prefixKana: '', followJa: '、準備をします。', followKana: '、じゅんびをします。', vi: (x, _wt, k) => (k === 'noun' ? `Trước ${x}, tôi chuẩn bị sẵn sàng.` : `Trước khi ${x}, tôi chuẩn bị sẵn sàng.`), kinds: ['verb', 'noun'] },
    { prefixJa: '毎日', prefixKana: 'まいにち', followJa: '、確認しています。', followKana: '、かくにんしています。', vi: (x, _wt, k) => (k === 'noun' ? `Mỗi ngày trước ${x}, tôi đều kiểm tra lại.` : `Mỗi ngày trước khi ${x}, tôi đều kiểm tra lại.`), kinds: ['verb', 'noun'] },
  ],
  while: [
    { prefixJa: '', prefixKana: '', followJa: '、歩きます。', followKana: '、あるきます。', vi: (x) => `Tôi vừa ${x} vừa đi bộ.`, kinds: ['verb'] },
    { prefixJa: 'いつも', prefixKana: 'いつも', followJa: '、メモを取ります。', followKana: '、メモをとります。', vi: (x) => `Tôi luôn vừa ${x} vừa ghi chú.`, kinds: ['verb'] },
  ],
  during: [
    { prefixJa: '', prefixKana: '', followJa: '、電話が来ました。', followKana: '、でんわがきました。', vi: (x) => `Trong lúc ${x} thì có điện thoại đến.`, kinds: ['verb', 'noun'] },
    { prefixJa: '昨日は', prefixKana: 'きのうは', followJa: '、雨が降りました。', followKana: '、あめがふりました。', vi: (x) => `Hôm qua trong lúc ${x} thì trời đã mưa.`, kinds: ['verb', 'noun'] },
  ],
  every_time: [
    { prefixJa: '', prefixKana: '', followJa: '、写真を撮ります。', followKana: '、しゃしんをとります。', vi: (x) => `Mỗi lần ${x}, tôi đều chụp ảnh.`, kinds: ['verb', 'noun'] },
    { prefixJa: '最近は', prefixKana: 'さいきんは', followJa: '、楽しくなります。', followKana: '、たのしくなります。', vi: (x) => `Gần đây mỗi lần ${x}, tôi đều thấy vui hơn.`, kinds: ['verb', 'noun'] },
  ],
  when: [
    { prefixJa: '', prefixKana: '', followJa: '、気をつけてください。', followKana: '、きをつけてください。', vi: (x) => `Khi ${x}, hãy cẩn thận nhé.`, kinds: ['verb', 'noun', 'adj'] },
    { prefixJa: 'いつも', prefixKana: 'いつも', followJa: '、友達に連絡します。', followKana: '、ともだちにれんらくします。', vi: (x) => `Mỗi khi ${x}, tôi đều liên lạc với bạn.`, kinds: ['verb', 'noun', 'adj'] },
  ],
  reason: [
    { prefixJa: '', prefixKana: '', followJa: '、今日は早く寝ます。', followKana: '、きょうははやくねます。', vi: (x) => `Vì ${x} nên hôm nay tôi sẽ ngủ sớm.`, kinds: ['verb', 'adj', 'noun'] },
    { prefixJa: 'これから', prefixKana: 'これから', followJa: '、少し待ってください。', followKana: '、すこしまってください。', vi: (x) => `Vì sắp ${x} nên xin vui lòng đợi một chút.`, kinds: ['verb'] },
  ],
  reason_positive: [
    { prefixJa: '', prefixKana: '', followJa: '、うまくいきました。', followKana: '、うまくいきました。', vi: (x) => `Nhờ ${x} mà mọi việc đã diễn ra suôn sẻ.`, kinds: ['verb', 'noun'] },
    { prefixJa: '本当に', prefixKana: 'ほんとうに', followJa: '、助かりました。', followKana: '、たすかりました。', vi: (x) => `Thực sự nhờ ${x} mà tôi đã được giúp rất nhiều.`, kinds: ['verb', 'noun'] },
  ],
  reason_negative: [
    { prefixJa: '', prefixKana: '', followJa: '、遅れてしまいました。', followKana: '、おくれてしまいました。', vi: (x) => `Tại ${x} mà tôi đã bị trễ.`, kinds: ['verb', 'noun'] },
    { prefixJa: '昨日は', prefixKana: 'きのうは', followJa: '、大変でした。', followKana: '、たいへんでした。', vi: (x) => `Hôm qua tại ${x} mà thật vất vả.`, kinds: ['verb', 'noun'] },
  ],
  purpose: [
    { prefixJa: '', prefixKana: '', followJa: '、毎日頑張っています。', followKana: '、まいにちがんばっています。', vi: (x) => `Để ${x}, tôi đang cố gắng mỗi ngày.`, kinds: ['verb', 'noun'] },
    { prefixJa: 'これから', prefixKana: 'これから', followJa: '、計画を立てます。', followKana: '、けいかくをたてます。', vi: (x) => `Để ${x}, tôi sẽ lập kế hoạch ngay bây giờ.`, kinds: ['verb', 'noun'] },
  ],
  contrast: [
    { prefixJa: '', prefixKana: '', followJa: '、うまくいきませんでした。', followKana: '、うまくいきませんでした。', vi: (x) => `Dù ${x} vậy mà mọi việc vẫn không suôn sẻ.`, kinds: ['verb', 'adj', 'noun'] },
    { prefixJa: '一生懸命', prefixKana: 'いっしょうけんめい', followJa: '、残念でした。', followKana: '、ざんねんでした。', vi: (x) => `Dù đã cố gắng hết sức để ${x} vậy mà thật đáng tiếc.`, kinds: ['verb'] },
  ],
  even_if: [
    { prefixJa: '', prefixKana: '', followJa: '、大丈夫です。', followKana: '、だいじょうぶです。', vi: (x) => `Dù ${x} thì cũng không sao.`, kinds: ['verb', 'adj', 'noun'] },
    { prefixJa: 'もし', prefixKana: 'もし', followJa: '、あきらめません。', followKana: '、あきらめません。', vi: (x) => `Cho dù ${x} đi nữa thì tôi vẫn không bỏ cuộc.`, kinds: ['verb', 'adj', 'noun'] },
  ],
  condition: [
    { prefixJa: '', prefixKana: '', followJa: '、教えてください。', followKana: '、おしえてください。', vi: (x) => `Nếu ${x} thì hãy cho tôi biết nhé.`, kinds: ['verb', 'adj', 'noun'] },
    { prefixJa: 'もし', prefixKana: 'もし', followJa: '、連絡します。', followKana: '、れんらくします。', vi: (x) => `Nếu ${x} thì tôi sẽ liên lạc.`, kinds: ['verb', 'adj', 'noun'] },
  ],
  want: [
    { prefixJa: '今日は', prefixKana: 'きょうは', followJa: '。', followKana: '。', vi: (x) => `Hôm nay tôi muốn ${x}.`, kinds: ['verb'] },
    { prefixJa: '週末に友達と', prefixKana: 'しゅうまつにともだちと', followJa: '。', followKana: '。', vi: (x) => `Cuối tuần tôi muốn ${x} cùng bạn bè.`, kinds: ['verb'] },
  ],
  request: [
    { prefixJa: 'どうぞ', prefixKana: 'どうぞ', followJa: '。', followKana: '。', vi: (x) => `Xin hãy ${x} nhé.`, kinds: ['verb'] },
    { prefixJa: 'ここで', prefixKana: 'ここで', followJa: '。', followKana: '。', vi: (x) => `Hãy ${x} ở đây nhé.`, kinds: ['verb'] },
  ],
  neg_request: [
    { prefixJa: 'ここでは', prefixKana: 'ここでは', followJa: '。', followKana: '。', vi: (x) => `Ở đây xin đừng ${x}.`, kinds: ['verb'] },
    { prefixJa: '無理に', prefixKana: 'むりに', followJa: '。', followKana: '。', vi: (x) => `Xin đừng cố ép ${x}.`, kinds: ['verb'] },
  ],
  permission: [
    { prefixJa: '今すぐ', prefixKana: 'いますぐ', followJa: '。', followKana: '。', vi: (x) => `Ngay bây giờ bạn ${x} cũng được.`, kinds: ['verb'] },
    { prefixJa: 'ここで', prefixKana: 'ここで', followJa: '。', followKana: '。', vi: (x) => `Bạn ${x} ở đây cũng được.`, kinds: ['verb'] },
  ],
  prohibition: [
    { prefixJa: 'ここでは', prefixKana: 'ここでは', followJa: '。', followKana: '。', vi: (x) => `Ở đây không được ${x}.`, kinds: ['verb'] },
    { prefixJa: '勝手に', prefixKana: 'かってに', followJa: '。', followKana: '。', vi: (x) => `Không được tự ý ${x}.`, kinds: ['verb'] },
  ],
  obligation: [
    { prefixJa: '今日中に', prefixKana: 'きょうじゅうに', followJa: '。', followKana: '。', vi: (x) => `Trong hôm nay tôi phải ${x}.`, kinds: ['verb'] },
    { prefixJa: '毎日', prefixKana: 'まいにち', followJa: '。', followKana: '。', vi: (x) => `Mỗi ngày tôi đều phải ${x}.`, kinds: ['verb'] },
  ],
  not_necessary: [
    { prefixJa: '今日は', prefixKana: 'きょうは', followJa: '。', followKana: '。', vi: (x) => `Hôm nay không cần ${x} cũng được.`, kinds: ['verb'] },
    { prefixJa: '急いで', prefixKana: 'いそいで', followJa: '。', followKana: '。', vi: (x) => `Không cần vội ${x} cũng được.`, kinds: ['verb'] },
  ],
  ability: [
    { prefixJa: '毎日練習したので、', prefixKana: 'まいにちれんしゅうしたので、', followJa: '。', followKana: '。', vi: (x) => `Vì luyện tập mỗi ngày nên tôi có thể ${x}.`, kinds: ['verb'] },
    { prefixJa: '一人でも', prefixKana: 'ひとりでも', followJa: '。', followKana: '。', vi: (x) => `Một mình tôi cũng có thể ${x}.`, kinds: ['verb'] },
  ],
  experience: [
    { prefixJa: '前に一度', prefixKana: 'まえにいちど', followJa: '。', followKana: '。', vi: (x) => `Trước đây tôi đã từng ${x} một lần.`, kinds: ['verb'] },
    { prefixJa: '友達と', prefixKana: 'ともだちと', followJa: '。', followKana: '。', vi: (x) => `Tôi đã từng ${x} cùng bạn bè.`, kinds: ['verb'] },
  ],
  progressive: [
    { prefixJa: '今ちょうど', prefixKana: 'いまちょうど', followJa: '。', followKana: '。', vi: (x) => `Ngay lúc này tôi đang ${x}.`, kinds: ['verb'] },
    { prefixJa: '最近毎日', prefixKana: 'さいきんまいにち', followJa: '。', followKana: '。', vi: (x) => `Gần đây mỗi ngày tôi đều ${x}.`, kinds: ['verb'] },
  ],
  intention: [
    { prefixJa: '今週', prefixKana: 'こんしゅう', followJa: '。', followKana: '。', vi: (x) => `Tuần này tôi định ${x}.`, kinds: ['verb'] },
    { prefixJa: '来月', prefixKana: 'らいげつ', followJa: '。', followKana: '。', vi: (x) => `Tháng sau tôi dự định ${x}.`, kinds: ['verb'] },
  ],
  try: [
    { prefixJa: '初めてですが、', prefixKana: 'はじめてですが、', followJa: '。', followKana: '。', vi: (x) => `Tuy là lần đầu nhưng tôi sẽ thử ${x}.`, kinds: ['verb'] },
    { prefixJa: '面白そうなので、', prefixKana: 'おもしろそうなので、', followJa: '。', followKana: '。', vi: (x) => `Trông có vẻ thú vị nên tôi sẽ thử ${x}.`, kinds: ['verb'] },
  ],
  completion: [
    { prefixJa: 'うっかり', prefixKana: 'うっかり', followJa: '。', followKana: '。', vi: (x) => `Tôi đã vô tình lỡ ${x} mất rồi.`, kinds: ['verb'] },
    { prefixJa: '急いでいたので、', prefixKana: 'いそいでいたので、', followJa: '。', followKana: '。', vi: (x) => `Vì đang vội nên tôi đã lỡ ${x} mất.`, kinds: ['verb'] },
  ],
  preparation: [
    { prefixJa: '出かける前に', prefixKana: 'でかけるまえに', followJa: '。', followKana: '。', vi: (x) => `Trước khi ra ngoài tôi sẽ ${x} sẵn.`, kinds: ['verb'] },
    { prefixJa: 'あしたまでに', prefixKana: 'あしたまでに', followJa: '。', followKana: '。', vi: (x) => `Tôi sẽ ${x} sẵn trước ngày mai.`, kinds: ['verb'] },
  ],
  guess: [
    { prefixJa: 'たぶん今日は', prefixKana: 'たぶんきょうは', followJa: '。', followKana: '。', vi: (x, _wt, k) => (k === 'verb' ? `Có lẽ hôm nay sẽ ${x}.` : `Có lẽ hôm nay là ${x}.`), kinds: ['verb', 'adj', 'noun'] },
    { prefixJa: '様子を見ると、', prefixKana: 'ようすをみると、', followJa: '。', followKana: '。', vi: (x, _wt, k) => (k === 'verb' ? `Nhìn tình hình thì có vẻ sẽ ${x}.` : `Nhìn tình hình thì có lẽ là ${x}.`), kinds: ['verb', 'adj', 'noun'] },
  ],
  hearsay: [
    { prefixJa: '友達の話によると、', prefixKana: 'ともだちのはなしによると、', followJa: '。', followKana: '。', vi: (x) => `Theo lời bạn bè kể thì nghe nói ${x}.`, kinds: ['verb', 'adj', 'noun'] },
  ],
  looks_like: [
    { prefixJa: 'これはとても', prefixKana: 'これはとても', followJa: '。', followKana: '。', vi: (x) => `Cái này trông có vẻ rất ${x}.`, kinds: ['adj', 'verb'] },
  ],
  advice: [
    { prefixJa: '健康のために、', prefixKana: 'けんこうのために、', followJa: '。', followKana: '。', vi: (x) => `Vì sức khỏe, bạn nên ${x} thì hơn.`, kinds: ['verb'] },
    { prefixJa: '念のため、', prefixKana: 'ねんのため、', followJa: '。', followKana: '。', vi: (x) => `Để chắc chắn, bạn nên ${x} thì hơn.`, kinds: ['verb'] },
  ],
  invite: [
    { prefixJa: '一緒に', prefixKana: 'いっしょに', followJa: '。', followKana: '。', vi: (x) => `Chúng ta cùng nhau ${x} nhé.`, kinds: ['verb'] },
    { prefixJa: '今度みんなで', prefixKana: 'こんどみんなで', followJa: '。', followKana: '。', vi: (x) => `Lần tới mọi người cùng ${x} nhé.`, kinds: ['verb'] },
  ],
  offer: [
    { prefixJa: 'わたしが', prefixKana: 'わたしが', followJa: '。', followKana: '。', vi: (x) => `Để tôi ${x} giúp bạn nhé?`, kinds: ['verb'] },
  ],
  too_much: [
    { prefixJa: '昨日は', prefixKana: 'きのうは', followJa: '。', followKana: '。', vi: (x, _wt, k) => (k === 'verb' ? `Hôm qua tôi đã ${x} quá nhiều.` : `Hôm qua quá ${x}.`), kinds: ['verb', 'adj'] },
  ],
  easy: [
    { prefixJa: 'この方法は', prefixKana: 'このほうほうは', followJa: '。', followKana: '。', vi: (x) => `Với cách này thì rất dễ ${x}.`, kinds: ['verb'] },
  ],
  hard: [
    { prefixJa: '最初は', prefixKana: 'さいしょは', followJa: '。', followKana: '。', vi: (x) => `Lúc đầu thì khá khó ${x}.`, kinds: ['verb'] },
  ],
  think: [
    { prefixJa: 'わたしも', prefixKana: 'わたしも', followJa: '。', followKana: '。', vi: (x, _wt, k) => (k === 'verb' ? `Tôi cũng nghĩ là sẽ ${x}.` : `Tôi cũng nghĩ là ${x}.`), kinds: ['verb', 'adj', 'noun'] },
    { prefixJa: '明日はきっと', prefixKana: 'あしたはきっと', followJa: '。', followKana: '。', vi: (x, _wt, k) => (k === 'verb' ? `Tôi nghĩ chắc chắn ngày mai sẽ ${x}.` : `Tôi nghĩ chắc chắn ngày mai là ${x}.`), kinds: ['verb', 'adj', 'noun'] },
  ],
  ga_arimasu: [
    { prefixJa: '部屋の中に', prefixKana: 'へやのなかに', followJa: '。', followKana: '。', vi: (x) => `Ở trong phòng có ${x}.`, kinds: ['noun'] },
    { prefixJa: '駅の近くに', prefixKana: 'えきのちかくに', followJa: '。', followKana: '。', vi: (x) => `Ở gần nhà ga có ${x}.`, kinds: ['noun'] },
  ],
  ga_suki: [
    { prefixJa: 'わたしは', prefixKana: 'わたしは', followJa: '。', followKana: '。', vi: (x) => `Tôi thích / giỏi ${x}.`, kinds: ['noun', 'verb'] },
  ],
  ga_hoshii: [
    { prefixJa: '今いちばん', prefixKana: 'いまいちばん', followJa: '。', followKana: '。', vi: (x) => `Bây giờ tôi muốn có ${x} nhất.`, kinds: ['noun'] },
  ],
  adj_desu: [
    { prefixJa: 'これはとても', prefixKana: 'これはとても', followJa: '。', followKana: '。', vi: (x) => `Cái này rất ${x}.`, kinds: ['adj'] },
    { prefixJa: '今日は少し', prefixKana: 'きょうはすこし', followJa: '。', followKana: '。', vi: (x) => `Hôm nay hơi ${x} một chút.`, kinds: ['adj'] },
  ],
  become: [
    { prefixJa: '最近は', prefixKana: 'さいきんは', followJa: '。', followKana: '。', vi: (x) => `Gần đây đã trở nên ${x}.`, kinds: ['verb', 'adj', 'noun'] },
  ],
  about_topic: [
    { prefixJa: '今日は', prefixKana: 'きょうは', followJa: '、みんなで話し合いました。', followKana: '、みんなではなしあいました。', vi: (x) => `Hôm nay mọi người đã cùng thảo luận về ${x}.`, kinds: ['noun'] },
    { prefixJa: 'レポートでは', prefixKana: 'レポートでは', followJa: '、詳しく説明しました。', followKana: '、くわしくせつめいしました。', vi: (x) => `Trong báo cáo, tôi đã giải thích chi tiết về ${x}.`, kinds: ['noun'] },
  ],
  toward_contrast: [
    { prefixJa: '先生は', prefixKana: 'せんせいは', followJa: '、丁寧に説明しました。', followKana: '、ていねいにせつめいしました。', vi: (x) => `Giáo viên đã giải thích tận tình đối với ${x}.`, kinds: ['noun'] },
  ],
  role_as: [
    { prefixJa: '彼は', prefixKana: 'かれは', followJa: '、毎日活躍しています。', followKana: '、まいにちかつやくしています。', vi: (x) => `Anh ấy đang hoạt động năng nổ với tư cách là ${x}.`, kinds: ['noun'] },
  ],
  for_viewpoint: [
    { prefixJa: 'わたしは、', prefixKana: 'わたしは、', followJa: '、これが一番大切です。', followKana: '、これがいちばんたいせつです。', vi: (x) => `Đối với ${x}, điều này là quan trọng nhất.`, kinds: ['noun'] },
  ],
  means_by: [
    { prefixJa: 'これは', prefixKana: 'これは', followJa: '、決まりました。', followKana: '、きまりました。', vi: (x) => `Việc này được quyết định thông qua ${x}.`, kinds: ['noun'] },
  ],
  instead_of: [
    { prefixJa: '今日は', prefixKana: 'きょうは', followJa: '、別の方法を試します。', followKana: '、べつのほうほうをためします。', vi: (x) => `Hôm nay thay cho ${x}, tôi sẽ thử cách khác.`, kinds: ['verb', 'noun'] },
  ],
  according_to: [
    { prefixJa: 'これからは', prefixKana: 'これからは', followJa: '、進めていきます。', followKana: '、すすめていきます。', vi: (x) => `Từ giờ sẽ tiến hành đúng theo ${x}.`, kinds: ['noun', 'verb'] },
  ],
  along_with: [
    { prefixJa: '次第に', prefixKana: 'しだいに', followJa: '、状況が変わってきました。', followKana: '、じょうきょうがかわってきました。', vi: (x) => `Dần dần cùng với ${x}, tình hình đã thay đổi.`, kinds: ['noun', 'verb'] },
  ],
  not_only: [
    { prefixJa: 'ここでは', prefixKana: 'ここでは', followJa: '、ほかのことも学べます。', followKana: '、ほかのこともまなべます。', vi: (x) => `Ở đây không chỉ ${x} mà còn có thể học được nhiều điều khác.`, kinds: ['noun', 'verb', 'adj'] },
  ],
  based_on: [
    { prefixJa: '今回の', prefixKana: 'こんかいの', followJa: '、新しい計画を立てました。', followKana: '、あたらしいけいかくをたてました。', vi: (x) => `Dựa trên ${x} lần này, tôi đã lập kế hoạch mới.`, kinds: ['noun'] },
  ],
  despite: [
    { prefixJa: '実は', prefixKana: 'じつは', followJa: '、結果を出すことができました。', followKana: '、けっかをだすことができました。', vi: (x) => `Thực ra mặc dù ${x} nhưng vẫn đạt được kết quả.`, kinds: ['verb', 'noun', 'adj'] },
  ],
  should: [
    { prefixJa: 'みんなで', prefixKana: 'みんなで', followJa: '。', followKana: '。', vi: (x) => `Mọi người nên ${x}.`, kinds: ['verb'] },
  ],
  decide: [
    { prefixJa: 'これからは', prefixKana: 'これからは', followJa: '。', followKana: '。', vi: (x) => `Từ nay tôi đã quyết định sẽ ${x}.`, kinds: ['verb'] },
  ],
  not_necessarily: [
    { prefixJa: 'いつも', prefixKana: 'いつも', followJa: '。', followKana: '。', vi: (x) => `Không hẳn lúc nào cũng ${x}.`, kinds: ['verb', 'noun', 'adj'] },
  ],
  definitely: [
    { prefixJa: 'きっと', prefixKana: 'きっと', followJa: '。', followKana: '。', vi: (x) => `Chắc chắn là ${x}.`, kinds: ['verb', 'noun', 'adj'] },
  ],
  impossible: [
    { prefixJa: 'そんな簡単に', prefixKana: 'そんなかんたんに', followJa: '。', followKana: '。', vi: (x) => `Làm gì có chuyện dễ dàng ${x} như vậy.`, kinds: ['verb', 'noun', 'adj'] },
  ],
  compared_to: [
    { prefixJa: '昨年と', prefixKana: 'さくねんと', followJa: '、ずっと良くなりました。', followKana: '、ずっとよくなりました。', vi: (x) => `So với ${x}, năm nay đã tốt hơn nhiều.`, kinds: ['noun'] },
  ],
  occasion: [
    { prefixJa: 'これから', prefixKana: 'これから', followJa: '、準備をしっかり整えます。', followKana: '、じゅんびをしっかりとのえます。', vi: (x) => `Nhân dịp ${x}, tôi sẽ chuẩn bị thật chu đáo.`, kinds: ['noun', 'verb'] },
  ],
  regardless: [
    { prefixJa: 'ここでは', prefixKana: 'ここでは', followJa: '、誰でも参加できます。', followKana: '、だれでもさんかできます。', vi: (x) => `Ở đây bất kể ${x}, ai cũng có thể tham gia.`, kinds: ['noun'] },
  ],
  in_addition: [
    { prefixJa: '今回は', prefixKana: 'こんかいは', followJa: '、さらに工夫しました。', followKana: '、さらにくふうしました。', vi: (x) => `Lần này bên cạnh ${x}, tôi còn cải tiến thêm nữa.`, kinds: ['noun', 'verb'] },
  ],
  end_result: [
    { prefixJa: 'いろいろ', prefixKana: 'いろいろ', followJa: '、結論が決まりました。', followKana: '、けつろんがきまりました。', vi: (x) => `Sau một hồi ${x}, kết luận đã được đưa ra.`, kinds: ['verb', 'noun'] },
  ],
};

/** Cleans a dictionary gloss like "đi; đến (nơi nào)" or "tiếng ...; ngôn ngữ" into a concise phrase. */
export function cleanMeaningVi(raw: string): string {
  const first = String(raw || '')
    .split(/[;；,，、/／]|\s\(|（/)[0]!
    .replace(/[~～〜…]/g, '')
    .replace(/\.\.\./g, '')
    .replace(/^(to |sự |việc )/i, '')
    .trim();
  return first.length > 0 ? first.toLowerCase() : String(raw || '').replace(/[~～〜…]/g, '').trim().toLowerCase();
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
  containsTargetWord: boolean;
  matchedTargetSegment: string;
}

const PLACEHOLDER_RE = /[~～〜…]{1,}|\.\.\.|N1|N2|Vる|Vた|Vて|Vない/;

/**
 * Strictly verifies that a generated/LLM example genuinely uses the learner's chosen
 * word + grammar segment and contains no dictionary placeholders or empty fields.
 */
export function verifyExampleMatchesTarget(
  example: { sentenceJa?: string; readingKana?: string; meaningVi?: string },
  target: {
    segmentJa: string;
    segmentKana: string;
    conjugatedKanji: string;
    conjugatedKana: string;
    baseKanji?: string | null;
    baseKana: string;
  }
): boolean {
  const ja = (example.sentenceJa ?? '').trim();
  const kana = (example.readingKana ?? '').trim();
  const vi = (example.meaningVi ?? '').trim();
  if (ja.length < 3 || kana.length < 2 || vi.length < 3) return false;
  if (PLACEHOLDER_RE.test(ja)) return false;

  const hasTarget =
    (target.segmentJa && ja.includes(target.segmentJa)) ||
    (target.segmentKana && kana.includes(target.segmentKana)) ||
    (target.conjugatedKanji && ja.includes(target.conjugatedKanji)) ||
    (target.baseKanji && ja.includes(target.baseKanji)) ||
    (target.baseKana && target.baseKana.length >= 2 && (ja.includes(target.baseKana) || kana.includes(target.baseKana)));

  return Boolean(hasTarget);
}

/**
 * Composes up to 2 distinct, natural, verified Japanese examples for the exact chosen
 * grammar pattern + vocabulary item.
 */
export function composeGroundedExamples(params: {
  category: GrammarCategory;
  wordKind: WordKind;
  wordTypeCode: string;
  isSentenceEnd: boolean;
  segmentJa: string;
  segmentKana: string;
  suffixJa: string;
  frame: VerbFrame | null;
  wordViPhrase: string;
  wordDisplay: string;
  wordTypeNameVi: string;
  conjugatedDisplay: string;
  formNameVi: string;
  grammarTitleJa: string;
  grammarMeaningVi: string;
}): ComposedExample[] {
  const results: ComposedExample[] = [];
  const seen = new Set<string>();
  const frame = params.wordKind === 'verb' ? params.frame : null;
  const argJa = frame?.argJa ?? '';
  const argKana = frame?.argKana ?? '';
  const x = frame?.vi ?? params.wordViPhrase;

  const pushExample = (
    sentenceJa: string,
    readingKana: string,
    meaningVi: string,
    noteVi: string,
    followJa?: string
  ) => {
    if (seen.has(sentenceJa) || PLACEHOLDER_RE.test(sentenceJa)) return;
    seen.add(sentenceJa);
    const breakdown: ComposedExample['breakdown'] = [];
    if (frame) {
      breakdown.push({
        part: frame.argJa,
        explanationVi: `Thành phần bổ nghĩa cho động từ → "${frame.vi}"`,
      });
    }
    breakdown.push({
      part: params.wordDisplay,
      explanationVi: `${params.wordTypeNameVi} — nghĩa gốc: "${params.wordViPhrase}"`,
    });
    breakdown.push({
      part: params.conjugatedDisplay,
      explanationVi: `Chia sang ${params.formNameVi} theo quy tắc mẫu ${params.grammarTitleJa}`,
    });
    breakdown.push({
      part: params.segmentJa,
      explanationVi: `Cụm ngữ pháp đã ghép: ${params.grammarMeaningVi}`,
    });
    if (followJa && followJa !== '。') {
      breakdown.push({
        part: followJa.replace(/^、/, '').replace(/。$/, ''),
        explanationVi: 'Vế sau tự nhiên, khớp ngữ cảnh và sắc thái của mẫu ngữ pháp',
      });
    }
    results.push({
      sentenceJa,
      readingKana,
      meaningVi,
      naturalnessNoteVi: noteVi,
      breakdown,
      containsTargetWord: true,
      matchedTargetSegment: params.segmentJa,
    });
  };

  // Special high-precision handling for N1はN2です (`wa_desu`)
  if (params.category === 'wa_desu' && params.wordKind === 'noun') {
    const pair = getNounPairings(params.wordTypeCode)[0]!;
    pushExample(
      `${pair.pJa}${params.segmentJa}。`,
      `${pair.pKana}${params.segmentKana}。`,
      `${pair.viPrefix} ${params.wordViPhrase}.`,
      `Câu khẳng định lịch sự tự nhiên với danh từ "${params.wordDisplay}" theo loại từ (${params.wordTypeNameVi}).`
    );
    const altVi =
      params.wordTypeCode === 'noun_suru'
        ? `Đó là ${params.wordViPhrase} quan trọng.`
        : params.wordTypeCode === 'noun_place'
          ? `Đây là ${params.wordViPhrase} nổi tiếng.`
          : `${pair.altViPrefix} ${params.wordViPhrase}.`;
    pushExample(
      `${pair.altPJa}${params.segmentJa}。`,
      `${pair.altPKana}${params.segmentKana}。`,
      altVi,
      `Biến thể thứ 2 để luyện đặt câu tự nhiên với "${params.segmentJa}".`
    );
    return results;
  }

  // Special handling for N1のN2 (`no_possessive`)
  if (params.category === 'no_possessive' && params.wordKind === 'noun') {
    const cleanSegJa = params.segmentJa.endsWith('の') ? params.segmentJa : `${params.segmentJa}の`;
    const cleanSegKana = params.segmentKana.endsWith('の') ? params.segmentKana : `${params.segmentKana}の`;
    pushExample(
      `これは${cleanSegJa}本です。`,
      `これは${cleanSegKana}ほんです。`,
      `Đây là quyển sách về/của ${params.wordViPhrase}.`,
      `Sử dụng trợ từ の để nối "${params.wordDisplay}" với danh từ phía sau.`
    );
    pushExample(
      `${cleanSegJa}話を聞きました。`,
      `${cleanSegKana}はなしをききました。`,
      `Tôi đã nghe câu chuyện về ${params.wordViPhrase}.`,
      `Biến thể mở rộng dùng cụm "${cleanSegJa}" làm định ngữ cho danh từ.`
    );
    return results;
  }

  // Special handling for curated grammar categories
  const variants = TEMPLATES[params.category]?.filter((v) => v.kinds.includes(params.wordKind)) ?? [];
  for (const v of variants.slice(0, 2)) {
    const hasFollow = v.followJa !== '。';
    if (hasFollow && params.isSentenceEnd) continue;
    const sentenceJa = `${v.prefixJa}${argJa}${params.segmentJa}${v.followJa}`;
    const readingKana = `${v.prefixKana}${argKana}${params.segmentKana}${v.followKana}`;
    pushExample(
      sentenceJa,
      readingKana,
      v.vi(x, params.wordTypeCode, params.wordKind),
      `Câu do Sakura Sensei lắp ghép đúng quy tắc chia thể và chứa chính xác cụm "${params.segmentJa}".`,
      v.followJa
    );
  }

  // Safe generic rule-grounded composer when no specialized template matched
  if (results.length === 0) {
    const endsWithPoliteCopula = /(です|でした|ます|ました|ません|でしょう|だ|だった|ない)$/.test(params.segmentJa);
    if (params.isSentenceEnd || endsWithPoliteCopula) {
      if (params.wordKind === 'noun') {
        const pair = getNounPairings(params.wordTypeCode)[0]!;
        pushExample(
          `${pair.pJa}${params.segmentJa}。`,
          `${pair.pKana}${params.segmentKana}。`,
          `${pair.viPrefix} ${params.wordViPhrase} (${cleanMeaningVi(params.grammarMeaningVi)}).`,
          `Câu lắp ghép chuẩn chứa chính xác cụm "${params.segmentJa}". Hãy đối chiếu thêm các câu tham khảo bên dưới.`
        );
      } else if (params.wordKind === 'adj') {
        pushExample(
          `これはとても${params.segmentJa}。`,
          `これはとても${params.segmentKana}。`,
          `Cái này rất ${params.wordViPhrase} (${cleanMeaningVi(params.grammarMeaningVi)}).`,
          `Câu lắp ghép chuẩn chứa chính xác cụm "${params.segmentJa}".`
        );
      } else {
        pushExample(
          `今日は${argJa}${params.segmentJa}。`,
          `きょうは${argKana}${params.segmentKana}。`,
          `Hôm nay ${x} (${cleanMeaningVi(params.grammarMeaningVi)}).`,
          `Câu lắp ghép chuẩn chứa chính xác cụm "${params.segmentJa}".`
        );
      }
    } else {
      const prefixJa = params.wordKind === 'adj' ? 'これは' : params.wordKind === 'noun' ? '' : '';
      const prefixKana = params.wordKind === 'adj' ? 'これは' : '';
      const followJa = '、とても大切です。';
      const followKana = '、とてもたいせつです。';
      pushExample(
        `${prefixJa}${argJa}${params.segmentJa}${followJa}`,
        `${prefixKana}${argKana}${params.segmentKana}${followKana}`,
        `${x} (${cleanMeaningVi(params.grammarMeaningVi)}), điều đó rất quan trọng.`,
        `Câu lắp ghép chuẩn chứa chính xác cụm "${params.segmentJa}". Bạn có thể thay vế sau theo tình huống thực tế.`,
        followJa
      );
    }
  }

  return results;
}
