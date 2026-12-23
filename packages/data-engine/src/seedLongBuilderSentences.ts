import crypto from 'node:crypto';
import mysql, { type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import { kanaToRomaji } from '@sakura/shared';

interface SeedToken {
  surfaceJa: string;
  readingKana: string;
  wordTypeCode?: string;
  grammaticalRoleVi: string;
  isGrammarTarget?: boolean;
}

interface LongSentenceSeed {
  jlpt: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  grammarSlug: string;
  meaningVi: string;
  meaningEn: string;
  tokens: SeedToken[];
}

const LONG_SENTENCES: LongSentenceSeed[] = [
  // ==================== N5 (6-7 tokens, realistic daily life) ====================
  {
    jlpt: 'N5',
    grammarSlug: 'wa-desu',
    meaningVi: 'Anh trai tôi là kỹ sư phần mềm của một công ty Nhật Bản ở Tokyo.',
    meaningEn: 'My older brother is a software engineer at a Japanese company in Tokyo.',
    tokens: [
      { surfaceJa: '私の', readingKana: 'わたしの', grammaticalRoleVi: 'Sở hữu (của tôi)' },
      { surfaceJa: '兄は', readingKana: 'あには', grammaticalRoleVi: 'Chủ đề câu (anh trai thì)', isGrammarTarget: true },
      { surfaceJa: '東京の', readingKana: 'とうきょうの', grammaticalRoleVi: 'Định ngữ nơi chốn (ở Tokyo)' },
      { surfaceJa: '日本の', readingKana: 'にほんの', grammaticalRoleVi: 'Định ngữ (của Nhật Bản)' },
      { surfaceJa: '会社の', readingKana: 'かいしゃの', grammaticalRoleVi: 'Định ngữ (của công ty)' },
      { surfaceJa: 'エンジニアです。', readingKana: 'エンジニアです。', grammaticalRoleVi: 'Vị ngữ khẳng định lịch sự (là kỹ sư)', isGrammarTarget: true },
    ],
  },
  {
    jlpt: 'N5',
    grammarSlug: 'ni-time',
    meaningVi: 'Mỗi sáng tôi thức dậy vào lúc 6 giờ rưỡi rồi uống một tách cà phê nóng.',
    meaningEn: 'Every morning I wake up at 6:30 and drink a cup of hot coffee.',
    tokens: [
      { surfaceJa: '毎朝', readingKana: 'まいあさ', grammaticalRoleVi: 'Trạng ngữ tần suất (mỗi sáng)' },
      { surfaceJa: '六時半に', readingKana: 'ろくじはんに', grammaticalRoleVi: 'Thời điểm cụ thể với trợ từ に (vào 6 giờ rưỡi)', isGrammarTarget: true },
      { surfaceJa: '起きて、', readingKana: 'おきて、', grammaticalRoleVi: 'Động từ thể て nối chuỗi hành động (thức dậy rồi)' },
      { surfaceJa: '温かい', readingKana: 'あたたかい', grammaticalRoleVi: 'Tính từ đuôi い bổ nghĩa (nóng/ấm)' },
      { surfaceJa: 'コーヒーを', readingKana: 'コーヒーを', grammaticalRoleVi: 'Tân ngữ trực tiếp (cà phê)' },
      { surfaceJa: '飲みます。', readingKana: 'のみます。', grammaticalRoleVi: 'Vị ngữ lịch sự (uống)' },
    ],
  },
  {
    jlpt: 'N5',
    grammarSlug: 'mashita-past',
    meaningVi: 'Chủ nhật tuần trước tôi đã cùng bạn thân đi đến công viên gần nhà ga chụp ảnh.',
    meaningEn: 'Last Sunday I went to the park near the station with my close friend to take photos.',
    tokens: [
      { surfaceJa: '先週の', readingKana: 'せんしゅうの', grammaticalRoleVi: 'Thời gian quá khứ (tuần trước)' },
      { surfaceJa: '日曜日に', readingKana: 'にちようびに', grammaticalRoleVi: 'Thời điểm cụ thể (vào Chủ nhật)' },
      { surfaceJa: '友達と', readingKana: 'ともだちと', grammaticalRoleVi: 'Đối tượng đi cùng (cùng với bạn)' },
      { surfaceJa: '駅の', readingKana: 'えきの', grammaticalRoleVi: 'Định ngữ vị trí (của nhà ga)' },
      { surfaceJa: '近くの', readingKana: 'ちかくの', grammaticalRoleVi: 'Vị trí (ở gần)' },
      { surfaceJa: '公園へ', readingKana: 'こうえんへ', grammaticalRoleVi: 'Phương hướng di chuyển (đến công viên)' },
      { surfaceJa: '行きました。', readingKana: 'いきました。', grammaticalRoleVi: 'Vị ngữ quá khứ lịch sự (đã đi)', isGrammarTarget: true },
    ],
  },
  {
    jlpt: 'N5',
    grammarSlug: 'mo-also',
    meaningVi: 'Chị Hoa không chỉ giỏi tiếng Anh mà tiếng Nhật cũng nói rất trôi chảy.',
    meaningEn: 'Hoa is not only good at English, she also speaks Japanese very fluently.',
    tokens: [
      { surfaceJa: 'ホアさんは', readingKana: 'ホアさんは', grammaticalRoleVi: 'Chủ đề câu (chị Hoa thì)' },
      { surfaceJa: '英語が', readingKana: 'えいごが', grammaticalRoleVi: 'Chủ ngữ năng lực (tiếng Anh)' },
      { surfaceJa: '上手で、', readingKana: 'じょうずで、', grammaticalRoleVi: 'Tính từ な nối câu (giỏi và)' },
      { surfaceJa: '日本語も', readingKana: 'にほんごも', grammaticalRoleVi: 'Trợ từ も nhấn mạnh "cũng" (tiếng Nhật cũng)', isGrammarTarget: true },
      { surfaceJa: 'とても', readingKana: 'とても', grammaticalRoleVi: 'Phó từ mức độ (rất)' },
      { surfaceJa: '上手です。', readingKana: 'じょうずです。', grammaticalRoleVi: 'Vị ngữ tính từ (giỏi)' },
    ],
  },
  {
    jlpt: 'N5',
    grammarSlug: 'de-wa-arimasen-ja-nai',
    meaningVi: 'Hôm nay không phải là ngày nghỉ nên buổi tối tôi phải ôn tập chữ Hán ở thư viện.',
    meaningEn: 'Today is not a holiday, so in the evening I study kanji at the library.',
    tokens: [
      { surfaceJa: '今日は', readingKana: 'きょうは', grammaticalRoleVi: 'Chủ đề thời gian (hôm nay thì)' },
      { surfaceJa: '休みでは', readingKana: 'やすみでは', grammaticalRoleVi: 'Danh từ phủ định (không phải ngày nghỉ)', isGrammarTarget: true },
      { surfaceJa: 'ありませんから、', readingKana: 'ありませんから、', grammaticalRoleVi: 'Phủ định lịch sự + から chỉ nguyên nhân (vì không phải nên)', isGrammarTarget: true },
      { surfaceJa: '図書館で', readingKana: 'としょかんで', grammaticalRoleVi: 'Nơi diễn ra hành động (tại thư viện)' },
      { surfaceJa: '漢字を', readingKana: 'かんじを', grammaticalRoleVi: 'Tân ngữ (chữ Hán)' },
      { surfaceJa: '勉強します。', readingKana: 'べんきょうします。', grammaticalRoleVi: 'Vị ngữ (học tập)' },
    ],
  },
  {
    jlpt: 'N5',
    grammarSlug: 'kono-sono-ano-dono',
    meaningVi: 'Cuốn từ điển tiếng Nhật này rất dễ hiểu nhưng giá hơi đắt một chút.',
    meaningEn: 'This Japanese dictionary is very easy to understand, though a little expensive.',
    tokens: [
      { surfaceJa: 'この', readingKana: 'この', grammaticalRoleVi: 'Chỉ thị từ bổ nghĩa danh từ (này)', isGrammarTarget: true },
      { surfaceJa: '日本語の', readingKana: 'にほんごの', grammaticalRoleVi: 'Định ngữ (tiếng Nhật)' },
      { surfaceJa: '辞書は', readingKana: 'じしょは', grammaticalRoleVi: 'Chủ đề (cuốn từ điển thì)' },
      { surfaceJa: '分かりやすいですが、', readingKana: 'わかりやすいですが、', grammaticalRoleVi: 'Vế đối lập với が (dễ hiểu nhưng)' },
      { surfaceJa: '少し', readingKana: 'すこし', grammaticalRoleVi: 'Phó từ mức độ (một chút)' },
      { surfaceJa: '高いです。', readingKana: 'たかいです。', grammaticalRoleVi: 'Vị ngữ tính từ い (đắt)' },
    ],
  },
  {
    jlpt: 'N5',
    grammarSlug: 'masu-present',
    meaningVi: 'Sau giờ tan học mỗi chiều thứ Tư, tôi thường cùng các bạn đá bóng ở sân trường.',
    meaningEn: 'After school every Wednesday afternoon, I usually play soccer with friends on the school field.',
    tokens: [
      { surfaceJa: '毎週', readingKana: 'まいしゅう', grammaticalRoleVi: 'Tần suất (mỗi tuần)' },
      { surfaceJa: '水曜日の', readingKana: 'すいようびの', grammaticalRoleVi: 'Thời điểm (của thứ Tư)' },
      { surfaceJa: '午後に', readingKana: 'ごごに', grammaticalRoleVi: 'Buổi chiều (vào buổi chiều)' },
      { surfaceJa: '友達と', readingKana: 'ともだちと', grammaticalRoleVi: 'Cùng với ai (cùng bạn bè)' },
      { surfaceJa: '運動場で', readingKana: 'うんどうじょうで', grammaticalRoleVi: 'Địa điểm hành động (tại sân vận động)' },
      { surfaceJa: 'サッカーを', readingKana: 'サッカーを', grammaticalRoleVi: 'Tân ngữ (bóng đá)' },
      { surfaceJa: 'します。', readingKana: 'します。', grammaticalRoleVi: 'Vị ngữ thói quen hiện tại (chơi)', isGrammarTarget: true },
    ],
  },

  // ==================== N4 (6-7 tokens, realistic daily & workplace) ====================
  {
    jlpt: 'N4',
    grammarSlug: 'ta-ato-de',
    meaningVi: 'Sau khi hoàn thành xong báo cáo của công ty, tôi định đi ăn tối cùng đồng nghiệp gần nhà ga.',
    meaningEn: 'After finishing the company report, I plan to eat dinner with colleagues near the station.',
    tokens: [
      { surfaceJa: '会社の', readingKana: 'かいしゃの', grammaticalRoleVi: 'Định ngữ (của công ty)' },
      { surfaceJa: 'レポートを', readingKana: 'レポートを', grammaticalRoleVi: 'Tân ngữ (bản báo cáo)' },
      { surfaceJa: '書いたあとで、', readingKana: 'かいたあとで、', grammaticalRoleVi: 'Ngữ pháp Vた＋あとで (sau khi viết xong)', isGrammarTarget: true },
      { surfaceJa: '同僚と', readingKana: 'どうりょうと', grammaticalRoleVi: 'Đối tượng đi cùng (cùng đồng nghiệp)' },
      { surfaceJa: '駅の近くで', readingKana: 'えきのちかくで', grammaticalRoleVi: 'Địa điểm (ở gần nhà ga)' },
      { surfaceJa: '晩ご飯を', readingKana: 'ばんごはんを', grammaticalRoleVi: 'Tân ngữ (bữa tối)' },
      { surfaceJa: '食べるつもりです。', readingKana: 'たべるつもりです。', grammaticalRoleVi: 'Vị ngữ dự định (dự định sẽ ăn)' },
    ],
  },
  {
    jlpt: 'N4',
    grammarSlug: 'tara-conditional',
    meaningVi: 'Nếu cuối tuần này trời tạnh mưa và ấm áp hơn, gia đình tôi sẽ đi ngắm hoa anh đào ở Kyoto.',
    meaningEn: 'If the rain stops and it gets warmer this weekend, my family will go see cherry blossoms in Kyoto.',
    tokens: [
      { surfaceJa: '今週末', readingKana: 'こんしゅうまつ', grammaticalRoleVi: 'Thời gian (cuối tuần này)' },
      { surfaceJa: '雨が', readingKana: 'あめが', grammaticalRoleVi: 'Chủ ngữ (cơn mưa)' },
      { surfaceJa: 'やんで', readingKana: 'やんで', grammaticalRoleVi: 'Động từ thể て nối điều kiện (tạnh và)' },
      { surfaceJa: '暖かくなったら、', readingKana: 'あたたかくなったら、', grammaticalRoleVi: 'Ngữ pháp điều kiện ～たら (nếu trở nên ấm hơn)', isGrammarTarget: true },
      { surfaceJa: '家族と', readingKana: 'かぞくと', grammaticalRoleVi: 'Đi cùng (với gia đình)' },
      { surfaceJa: '京都へ', readingKana: 'きょうとへ', grammaticalRoleVi: 'Điểm đến (tới Kyoto)' },
      { surfaceJa: '花見に行きます。', readingKana: 'はなみにいきます。', grammaticalRoleVi: 'Vị ngữ mục đích (đi ngắm hoa anh đào)' },
    ],
  },
  {
    jlpt: 'N4',
    grammarSlug: 'te-shimau-chau',
    meaningVi: 'Vì tối qua mải xem bộ phim Nhật Bản quá hay nên sáng nay tôi đã lỡ ngủ quên mất.',
    meaningEn: 'Because I got absorbed in watching a great Japanese movie last night, I accidentally overslept this morning.',
    tokens: [
      { surfaceJa: '昨日の夜', readingKana: 'きのうのよる', grammaticalRoleVi: 'Thời gian quá khứ (tối hôm qua)' },
      { surfaceJa: '面白い', readingKana: 'おもしろい', grammaticalRoleVi: 'Tính từ bổ nghĩa (thú vị)' },
      { surfaceJa: '映画を', readingKana: 'えいがを', grammaticalRoleVi: 'Tân ngữ (bộ phim)' },
      { surfaceJa: '遅くまで見たので、', readingKana: 'おそくまでみたので、', grammaticalRoleVi: 'Vế nguyên nhân với ので (vì xem tới khuya nên)' },
      { surfaceJa: '今朝', readingKana: 'けさ', grammaticalRoleVi: 'Thời điểm (sáng nay)' },
      { surfaceJa: '寝坊してしまいました。', readingKana: 'ねぼうしてしまいました。', grammaticalRoleVi: 'Ngữ pháp ～てしまう diễn tả sự lỡ làng (lỡ ngủ quên mất)', isGrammarTarget: true },
    ],
  },
  {
    jlpt: 'N4',
    grammarSlug: 'nagara',
    meaningVi: 'Mỗi ngày trên tàu điện đi làm, tôi thường vừa nghe bản tin tiếng Nhật vừa ôn lại từ vựng mới.',
    meaningEn: 'Every day on the commuter train, I usually review new vocabulary while listening to Japanese news.',
    tokens: [
      { surfaceJa: '毎日', readingKana: 'まいにち', grammaticalRoleVi: 'Tần suất (mỗi ngày)' },
      { surfaceJa: '通勤の', readingKana: 'つうきんの', grammaticalRoleVi: 'Định ngữ (đi làm)' },
      { surfaceJa: '電車の中で', readingKana: 'でんしゃのなかで', grammaticalRoleVi: 'Không gian (trong tàu điện)' },
      { surfaceJa: 'ニュースを', readingKana: 'ニュースを', grammaticalRoleVi: 'Tân ngữ hành động phụ (bản tin)' },
      { surfaceJa: '聞きながら、', readingKana: 'ききながら、', grammaticalRoleVi: 'Ngữ pháp Vます＋ながら (vừa nghe vừa...)', isGrammarTarget: true },
      { surfaceJa: '新しい単語を', readingKana: 'あたらしいたんごを', grammaticalRoleVi: 'Tân ngữ hành động chính (từ vựng mới)' },
      { surfaceJa: '復習しています。', readingKana: 'ふくしゅうしています。', grammaticalRoleVi: 'Vị ngữ thói quen (đang ôn tập)' },
    ],
  },
  {
    jlpt: 'N4',
    grammarSlug: 'potential-form-n4',
    meaningVi: 'Nhờ kiên trì luyện tập chữ Hán mỗi tối, dạo gần đây tôi đã có thể đọc được báo tiếng Nhật đơn giản.',
    meaningEn: 'Thanks to practicing kanji every evening, recently I have become able to read simple Japanese newspapers.',
    tokens: [
      { surfaceJa: '毎晩', readingKana: 'まいばん', grammaticalRoleVi: 'Thời gian (mỗi tối)' },
      { surfaceJa: '漢字を', readingKana: 'かんじを', grammaticalRoleVi: 'Tân ngữ (chữ Hán)' },
      { surfaceJa: '練習したおかげで、', readingKana: 'れんしゅうしたおかげで、', grammaticalRoleVi: 'Nguyên nhân tích cực (nhờ đã luyện tập)' },
      { surfaceJa: '最近は', readingKana: 'さいきんは', grammaticalRoleVi: 'Thời điểm hiện tại (gần đây thì)' },
      { surfaceJa: '簡単な新聞が', readingKana: 'かんたんなしんぶんが', grammaticalRoleVi: 'Đối tượng khả năng đi với が (báo đơn giản)' },
      { surfaceJa: '読めるようになりました。', readingKana: 'よめるようになりました。', grammaticalRoleVi: 'Thể khả năng + ようになる (đã trở nên có thể đọc được)', isGrammarTarget: true },
    ],
  },
  {
    jlpt: 'N4',
    grammarSlug: 'ta-bakari',
    meaningVi: 'Vì chiếc điện thoại thông minh này tôi vừa mới mua tháng trước nên pin vẫn còn dùng rất bền.',
    meaningEn: 'Because I just bought this smartphone last month, the battery still lasts very long.',
    tokens: [
      { surfaceJa: 'このスマホは', readingKana: 'このスマホは', grammaticalRoleVi: 'Chủ đề (chiếc smartphone này thì)' },
      { surfaceJa: '先月', readingKana: 'せんげつ', grammaticalRoleVi: 'Thời điểm (tháng trước)' },
      { surfaceJa: '買ったばかりなので、', readingKana: 'かったばかりなので、', grammaticalRoleVi: 'Ngữ pháp ～たばかり (vì vừa mới mua nên)', isGrammarTarget: true },
      { surfaceJa: 'バッテリーが', readingKana: 'バッテリーが', grammaticalRoleVi: 'Chủ ngữ (pin)' },
      { surfaceJa: 'とても', readingKana: 'とても', grammaticalRoleVi: 'Mức độ (rất)' },
      { surfaceJa: '長持ちします。', readingKana: 'ながもちします。', grammaticalRoleVi: 'Vị ngữ (bền, dùng được lâu)' },
    ],
  },
  {
    jlpt: 'N4',
    grammarSlug: 'te-kudasaru-te-itadaku',
    meaningVi: 'Khi tôi mới chuyển đến Nhật Bản, anh chị cùng phòng đã tận tình chỉ giúp cách phân loại rác.',
    meaningEn: 'When I first moved to Japan, my senior colleague kindly taught me how to sort garbage.',
    tokens: [
      { surfaceJa: '日本に', readingKana: 'にほんに', grammaticalRoleVi: 'Điểm đến (đến Nhật Bản)' },
      { surfaceJa: '引っ越したとき、', readingKana: 'ひっこしたとき、', grammaticalRoleVi: 'Mốc thời gian (khi chuyển nhà)' },
      { surfaceJa: '職場の先輩が', readingKana: 'しょくばのせんぱいが', grammaticalRoleVi: 'Chủ ngữ người làm ơn (tiền bối ở công ty)' },
      { surfaceJa: '親切に', readingKana: 'しんせつに', grammaticalRoleVi: 'Trạng từ cách thức (một cách tận tình)' },
      { surfaceJa: 'ゴミの出し方を', readingKana: 'ゴミのだしかたを', grammaticalRoleVi: 'Tân ngữ (cách vứt rác)' },
      { surfaceJa: '教えてくださいました。', readingKana: 'おしえてくださいました。', grammaticalRoleVi: 'Kính ngữ ～てくださる (đã chỉ giúp cho tôi)', isGrammarTarget: true },
    ],
  },

  // ==================== N3 (6-7 tokens, nuanced real life) ====================
  {
    jlpt: 'N3',
    grammarSlug: 'noni',
    meaningVi: 'Mặc dù đã đặt báo thức từ tối hôm trước, thế mà sáng nay tôi vẫn đến cuộc họp muộn mất 10 phút.',
    meaningEn: 'Even though I set the alarm the night before, I still arrived 10 minutes late for the meeting this morning.',
    tokens: [
      { surfaceJa: '前の晩から', readingKana: 'まえのばんから', grammaticalRoleVi: 'Mốc thời gian (từ tối hôm trước)' },
      { surfaceJa: '目覚ましを', readingKana: 'めざましを', grammaticalRoleVi: 'Tân ngữ (đồng hồ báo thức)' },
      { surfaceJa: 'かけておいたのに、', readingKana: 'かけておいたのに、', grammaticalRoleVi: 'Ngữ pháp ～のに (mặc dù đã cài sẵn thế mà)', isGrammarTarget: true },
      { surfaceJa: '今朝の会議に', readingKana: 'けさのかいぎに', grammaticalRoleVi: 'Mục tiêu (cuộc họp sáng nay)' },
      { surfaceJa: '十分も', readingKana: 'じゅっぷんも', grammaticalRoleVi: 'Nhấn mạnh thời lượng (tận 10 phút)' },
      { surfaceJa: '遅刻してしまった。', readingKana: 'ちこくしてしまった。', grammaticalRoleVi: 'Vị ngữ tiếc nuối (đã lỡ trễ mất)' },
    ],
  },
  {
    jlpt: 'N3',
    grammarSlug: 'ni-totte',
    meaningVi: 'Đối với những du học sinh mới sang Nhật, việc tìm được công việc làm thêm phù hợp là điều vô cùng quan trọng.',
    meaningEn: 'For international students newly arrived in Japan, finding a suitable part-time job is extremely important.',
    tokens: [
      { surfaceJa: '来日したばかりの', readingKana: 'らいにちしたばかりの', grammaticalRoleVi: 'Định ngữ (vừa mới sang Nhật)' },
      { surfaceJa: '留学生にとって、', readingKana: 'りゅうがくせいにとって、', grammaticalRoleVi: 'Ngữ pháp Nにとって (đối với du học sinh mà nói)', isGrammarTarget: true },
      { surfaceJa: '自分に合った', readingKana: 'じぶんにあった', grammaticalRoleVi: 'Định ngữ (phù hợp với bản thân)' },
      { surfaceJa: 'アルバイトを', readingKana: 'アルバイトを', grammaticalRoleVi: 'Tân ngữ (việc làm thêm)' },
      { surfaceJa: '見つけることは', readingKana: 'みつけることは', grammaticalRoleVi: 'Danh từ hóa chủ đề (việc tìm thấy thì)' },
      { surfaceJa: '非常に重要だ。', readingKana: 'ひじょうにじゅうようだ。', grammaticalRoleVi: 'Vị ngữ đánh giá (vô cùng quan trọng)' },
    ],
  },
  {
    jlpt: 'N3',
    grammarSlug: 'toshite',
    meaningVi: 'Sau khi tốt nghiệp đại học, cô ấy đã bắt đầu làm việc tại bệnh viện lớn với tư cách là một y tá chính thức.',
    meaningEn: 'After graduating from university, she started working at a major hospital as a full-time nurse.',
    tokens: [
      { surfaceJa: '大学を', readingKana: 'だいがくを', grammaticalRoleVi: 'Tân ngữ (đại học)' },
      { surfaceJa: '卒業してから、', readingKana: 'そつぎょうしてから、', grammaticalRoleVi: 'Trình tự thời gian (sau khi tốt nghiệp)' },
      { surfaceJa: '彼女は', readingKana: 'かのじょは', grammaticalRoleVi: 'Chủ đề (cô ấy thì)' },
      { surfaceJa: '大きな病院で', readingKana: 'おおきなびょういんで', grammaticalRoleVi: 'Nơi làm việc (tại bệnh viện lớn)' },
      { surfaceJa: '看護師として', readingKana: 'かんごしとして', grammaticalRoleVi: 'Ngữ pháp Nとして (với tư cách là y tá)', isGrammarTarget: true },
      { surfaceJa: '働き始めた。', readingKana: 'はたらきはじめた。', grammaticalRoleVi: 'Vị ngữ (đã bắt đầu làm việc)' },
    ],
  },
  {
    jlpt: 'N3',
    grammarSlug: 'wake-ni-wa-ikanai',
    meaningVi: 'Vì ngày mai là kỳ thi JLPT quan trọng nên dù buồn ngủ đến đâu tôi cũng không thể đi ngủ sớm được.',
    meaningEn: 'Because tomorrow is the important JLPT exam, no matter how sleepy I am I cannot go to bed early.',
    tokens: [
      { surfaceJa: '明日は', readingKana: 'あしたは', grammaticalRoleVi: 'Chủ đề (ngày mai thì)' },
      { surfaceJa: '大切な試験なので、', readingKana: 'たいせつなしけんなので、', grammaticalRoleVi: 'Nguyên nhân (vì là kỳ thi quan trọng nên)' },
      { surfaceJa: 'どんなに', readingKana: 'どんなに', grammaticalRoleVi: 'Phó từ mức độ (dù đến đâu)' },
      { surfaceJa: '眠くても', readingKana: 'ねむくても', grammaticalRoleVi: 'Nhượng bộ (dù buồn ngủ)' },
      { surfaceJa: 'まだ寝る', readingKana: 'まだねる', grammaticalRoleVi: 'Động từ nguyên thể (đi ngủ lúc này)' },
      { surfaceJa: 'わけにはいかない。', readingKana: 'わけにはいかない。', grammaticalRoleVi: 'Ngữ pháp ～わけにはいかない (không thể nào làm thế được)', isGrammarTarget: true },
    ],
  },
  {
    jlpt: 'N3',
    grammarSlug: 'beki-da',
    meaningVi: 'Trước khi ký kết một bản hợp đồng quan trọng, bạn nên đọc kỹ từng điều khoản và hỏi lại điểm chưa rõ.',
    meaningEn: 'Before signing an important contract, you should carefully read every clause and ask about unclear points.',
    tokens: [
      { surfaceJa: '重要な', readingKana: 'じゅうような', grammaticalRoleVi: 'Tính từ bổ nghĩa (quan trọng)' },
      { surfaceJa: '契約書に', readingKana: 'けいやくしょに', grammaticalRoleVi: 'Đối tượng (vào bản hợp đồng)' },
      { surfaceJa: 'サインする前に、', readingKana: 'サインするまえに、', grammaticalRoleVi: 'Thời điểm (trước khi ký tên)' },
      { surfaceJa: '内容を', readingKana: 'ないようを', grammaticalRoleVi: 'Tân ngữ (nội dung)' },
      { surfaceJa: 'しっかり', readingKana: 'しっかり', grammaticalRoleVi: 'Phó từ (cẩn thận, kỹ lưỡng)' },
      { surfaceJa: '確認するべきだ。', readingKana: 'かくにんするべきだ。', grammaticalRoleVi: 'Ngữ pháp ～べきだ (nên xác nhận/kiểm tra)', isGrammarTarget: true },
    ],
  },
  {
    jlpt: 'N3',
    grammarSlug: 'ippou-de',
    meaningVi: 'Làm việc từ xa giúp tiết kiệm thời gian đi lại, nhưng mặt khác lại dễ khiến giao tiếp với đồng nghiệp bị giảm sút.',
    meaningEn: 'Remote work saves commuting time, while on the other hand it easily reduces communication with colleagues.',
    tokens: [
      { surfaceJa: '在宅勤務は', readingKana: 'ざいたくきんむは', grammaticalRoleVi: 'Chủ đề (làm việc tại nhà thì)' },
      { surfaceJa: '通勤時間が', readingKana: 'つうきんじかんが', grammaticalRoleVi: 'Chủ ngữ vế 1 (thời gian đi làm)' },
      { surfaceJa: '減る一方で、', readingKana: 'へるいっぽうで、', grammaticalRoleVi: 'Ngữ pháp ～一方で (trong khi một mặt giảm thì mặt khác)', isGrammarTarget: true },
      { surfaceJa: '同僚との', readingKana: 'どうりょうとの', grammaticalRoleVi: 'Quan hệ (với đồng nghiệp)' },
      { surfaceJa: '交流が', readingKana: 'こうりゅうが', grammaticalRoleVi: 'Chủ ngữ vế 2 (sự giao lưu)' },
      { surfaceJa: '少なくなりがちだ。', readingKana: 'すくなくなりがちだ。', grammaticalRoleVi: 'Vị ngữ xu hướng (dễ trở nên ít đi)' },
    ],
  },
  {
    jlpt: 'N3',
    grammarSlug: 'mono-dakara-mono-de',
    meaningVi: 'Vì đường cao tốc đột nhiên bị kẹt xe do tai nạn nên chuyến xe buýt đã đến nơi trễ hơn dự định 30 phút.',
    meaningEn: 'Because the highway suddenly jammed due to an accident, the bus arrived 30 minutes later than scheduled.',
    tokens: [
      { surfaceJa: '事故で', readingKana: 'じこで', grammaticalRoleVi: 'Nguyên nhân trực tiếp (do tai nạn)' },
      { surfaceJa: '高速道路が', readingKana: 'こうそくどうろが', grammaticalRoleVi: 'Chủ ngữ (đường cao tốc)' },
      { surfaceJa: '急に混んだもので、', readingKana: 'きゅうにこんだもので、', grammaticalRoleVi: 'Ngữ pháp ～もので giải thích lý do (vì đột nhiên đông tắc nên)', isGrammarTarget: true },
      { surfaceJa: '予定より', readingKana: 'よていより', grammaticalRoleVi: 'So sánh (so với dự định)' },
      { surfaceJa: '三十分ほど', readingKana: 'さんじゅっぷんほど', grammaticalRoleVi: 'Khoảng thời gian (khoảng 30 phút)' },
      { surfaceJa: '遅れてしまいました。', readingKana: 'おくれてしまいました。', grammaticalRoleVi: 'Vị ngữ (đã bị trễ mất)' },
    ],
  },

  // ==================== N2 (6-7 tokens, business & society) ====================
  {
    jlpt: 'N2',
    grammarSlug: 'ni-mo-kakawarazu',
    meaningVi: 'Mặc dù thời tiết bên ngoài đang có bão lớn và gió mạnh, hội thảo quốc tế vẫn thu hút rất đông người tham dự.',
    meaningEn: 'Despite the heavy storm and strong wind outside, the international seminar still attracted many participants.',
    tokens: [
      { surfaceJa: '激しい台風と', readingKana: 'はげしいたいふうと', grammaticalRoleVi: 'Danh từ 1 (cơn bão dữ dội và)' },
      { surfaceJa: '強風', readingKana: 'きょうふう', grammaticalRoleVi: 'Danh từ 2 (gió mạnh)' },
      { surfaceJa: 'にもかかわらず、', readingKana: 'にもかかわらず、', grammaticalRoleVi: 'Ngữ pháp ～にもかかわらず (mặc dù, bất chấp)', isGrammarTarget: true },
      { surfaceJa: '国際セミナーには', readingKana: 'こくさいセミナーには', grammaticalRoleVi: 'Địa điểm/Chủ đề (tại hội thảo quốc tế thì)' },
      { surfaceJa: '大勢の参加者が', readingKana: 'おおぜいのさんかしゃが', grammaticalRoleVi: 'Chủ ngữ (rất đông người tham dự)' },
      { surfaceJa: '集まった。', readingKana: 'あつまった。', grammaticalRoleVi: 'Vị ngữ (đã tập trung đến)' },
    ],
  },
  {
    jlpt: 'N2',
    grammarSlug: 'o-kikkake-ni',
    meaningVi: 'Lấy chuyến đi du lịch Nhật Bản năm ngoái làm bước ngoặt, tôi đã quyết tâm học tiếng Nhật một cách nghiêm túc.',
    meaningEn: 'Using last year’s trip to Japan as a turning point, I resolved to study Japanese seriously.',
    tokens: [
      { surfaceJa: '去年の', readingKana: 'きょねんの', grammaticalRoleVi: 'Thời gian (năm ngoái)' },
      { surfaceJa: '日本旅行', readingKana: 'にほんりょこう', grammaticalRoleVi: 'Sự kiện bước ngoặt (chuyến du lịch Nhật Bản)' },
      { surfaceJa: 'をきっかけに、', readingKana: 'をきっかけに、', grammaticalRoleVi: 'Ngữ pháp ～をきっかけに (lấy... làm bước ngoặt/khởi đầu)', isGrammarTarget: true },
      { surfaceJa: '本格的に', readingKana: 'ほんかくてきに', grammaticalRoleVi: 'Trạng từ (một cách bài bản, nghiêm túc)' },
      { surfaceJa: '日本語を', readingKana: 'にほんごを', grammaticalRoleVi: 'Tân ngữ (tiếng Nhật)' },
      { surfaceJa: '勉強し始めた。', readingKana: 'べんきょうしはじめた。', grammaticalRoleVi: 'Vị ngữ (đã bắt đầu học)' },
    ],
  },
  {
    jlpt: 'N2',
    grammarSlug: 'bakari-ka',
    meaningVi: 'Ứng dụng này không những giúp tra từ vựng nhanh chóng mà còn phân tích cả cách chia thể và lỗi ngữ pháp.',
    meaningEn: 'This app not only looks up vocabulary quickly, it also analyzes conjugations and grammar errors.',
    tokens: [
      { surfaceJa: 'このアプリは', readingKana: 'このアプリは', grammaticalRoleVi: 'Chủ đề (ứng dụng này thì)' },
      { surfaceJa: '単語を調べられる', readingKana: 'たんごをしらべられる', grammaticalRoleVi: 'Vế 1 (có thể tra từ vựng)' },
      { surfaceJa: 'ばかりか、', readingKana: 'ばかりか、', grammaticalRoleVi: 'Ngữ pháp ～ばかりか (không những... mà còn)', isGrammarTarget: true },
      { surfaceJa: '文法の誤りまで', readingKana: 'ぶんぽうのあやまりまで', grammaticalRoleVi: 'Mở rộng mức độ (tới cả lỗi ngữ pháp)' },
      { surfaceJa: '丁寧に', readingKana: 'ていねいに', grammaticalRoleVi: 'Cách thức (một cách cẩn thận)' },
      { surfaceJa: '解説してくれる。', readingKana: 'かいせつしてくれる。', grammaticalRoleVi: 'Vị ngữ (giải thích giúp cho)' },
    ],
  },
  {
    jlpt: 'N2',
    grammarSlug: 'o-tsuujite-o-tooshite',
    meaningVi: 'Thông qua hoạt động tình nguyện tại địa phương, tôi đã kết bạn được với rất nhiều người thuộc đủ mọi lứa tuổi.',
    meaningEn: 'Through local volunteer activities, I made friends with many people of all ages.',
    tokens: [
      { surfaceJa: '地域の', readingKana: 'ちいきの', grammaticalRoleVi: 'Định ngữ (của địa phương)' },
      { surfaceJa: 'ボランティア活動', readingKana: 'ボランティアかつどう', grammaticalRoleVi: 'Phương tiện/Trung gian (hoạt động tình nguyện)' },
      { surfaceJa: 'を通して、', readingKana: 'をとおして、', grammaticalRoleVi: 'Ngữ pháp ～を通して (thông qua...)', isGrammarTarget: true },
      { surfaceJa: '幅広い年代の', readingKana: 'はばひろいねんだいの', grammaticalRoleVi: 'Định ngữ (thuộc nhiều độ tuổi)' },
      { surfaceJa: '人々と', readingKana: 'ひとびとと', grammaticalRoleVi: 'Đối tượng (với mọi người)' },
      { surfaceJa: '親しくなれた。', readingKana: 'したしくなれた。', grammaticalRoleVi: 'Vị ngữ khả năng (đã có thể trở nên thân thiết)' },
    ],
  },
  {
    jlpt: 'N2',
    grammarSlug: 'ni-atatte',
    meaningVi: 'Trước thềm khai trương chi nhánh mới vào tháng tới, toàn thể nhân viên đang khẩn trương chuẩn bị mọi khâu.',
    meaningEn: 'Ahead of opening the new branch next month, all staff are hurriedly preparing every step.',
    tokens: [
      { surfaceJa: '来月の', readingKana: 'らいげつの', grammaticalRoleVi: 'Thời điểm (tháng tới)' },
      { surfaceJa: '新店舗オープン', readingKana: 'しんてんぽオープン', grammaticalRoleVi: 'Sự kiện trọng đại (khai trương cửa hàng mới)' },
      { surfaceJa: 'にあたって、', readingKana: 'にあたって、', grammaticalRoleVi: 'Ngữ pháp ～にあたって (trước thềm / nhân dịp bắt đầu)', isGrammarTarget: true },
      { surfaceJa: 'スタッフ全員で', readingKana: 'スタッフぜんいんで', grammaticalRoleVi: 'Chủ thể tập thể (toàn thể nhân viên cùng)' },
      { surfaceJa: '念入りに', readingKana: 'ねんいりに', grammaticalRoleVi: 'Cách thức (kỹ lưỡng, chu đáo)' },
      { surfaceJa: '準備を進めている。', readingKana: 'じゅんびをすすめている。', grammaticalRoleVi: 'Vị ngữ (đang xúc tiến chuẩn bị)' },
    ],
  },
  {
    jlpt: 'N2',
    grammarSlug: 'ni-hanshite',
    meaningVi: 'Trái ngược hoàn toàn với dự đoán ban đầu của các chuyên gia, doanh số sản phẩm mới đã tăng vọt gấp đôi.',
    meaningEn: 'Completely contrary to experts’ initial predictions, sales of the new product doubled.',
    tokens: [
      { surfaceJa: '専門家の', readingKana: 'せんもんかの', grammaticalRoleVi: 'Sở hữu (của chuyên gia)' },
      { surfaceJa: '当初の予想', readingKana: 'とうしょのよそう', grammaticalRoleVi: 'Đối tượng tương phản (dự đoán ban đầu)' },
      { surfaceJa: 'に反して、', readingKana: 'にはんして、', grammaticalRoleVi: 'Ngữ pháp ～に反して (trái ngược với)', isGrammarTarget: true },
      { surfaceJa: '新商品の売上が', readingKana: 'しんしょうひんのうりあげが', grammaticalRoleVi: 'Chủ ngữ (doanh số sản phẩm mới)' },
      { surfaceJa: '二倍以上に', readingKana: 'にばいいじょうに', grammaticalRoleVi: 'Mức độ (lên hơn gấp đôi)' },
      { surfaceJa: '急増した。', readingKana: 'きゅうぞうした。', grammaticalRoleVi: 'Vị ngữ (đã tăng đột biến)' },
    ],
  },
  {
    jlpt: 'N2',
    grammarSlug: 'kara-to-itte',
    meaningVi: 'Dẫu có nói là đã đỗ N2 đi chăng nữa, nếu không luyện hội thoại hằng ngày thì vẫn khó giao tiếp tự nhiên được.',
    meaningEn: 'Even if you passed N2, if you do not practice conversation daily it is still hard to communicate naturally.',
    tokens: [
      { surfaceJa: 'Ｎ２に', readingKana: 'エヌにに', grammaticalRoleVi: 'Mục tiêu (kỳ thi N2)' },
      { surfaceJa: '合格した', readingKana: 'ごうかくした', grammaticalRoleVi: 'Mệnh đề tiền đề (đã thi đỗ)' },
      { surfaceJa: 'からといって、', readingKana: 'からといって、', grammaticalRoleVi: 'Ngữ pháp ～からといって (dẫu có nói là... cũng chưa chắc)', isGrammarTarget: true },
      { surfaceJa: '毎日話さなければ', readingKana: 'まいにちはなさなければ', grammaticalRoleVi: 'Điều kiện phủ định (nếu không nói mỗi ngày)' },
      { surfaceJa: '自然に話せるように', readingKana: 'しぜんにはなせるように', grammaticalRoleVi: 'Mục tiêu (để có thể nói tự nhiên)' },
      { surfaceJa: 'なるわけではない。', readingKana: 'なるわけではない。', grammaticalRoleVi: 'Phủ định một phần (không hẳn là sẽ trở nên như vậy)' },
    ],
  },

  // ==================== N1 (6-7 tokens, formal & literary) ====================
  {
    jlpt: 'N1',
    grammarSlug: 'o-fumaete',
    meaningVi: 'Trên cơ sở tiếp thu đầy đủ ý kiến phản hồi của khách hàng, chúng tôi sẽ cải tiến lại toàn bộ giao diện hệ thống.',
    meaningEn: 'Based on carefully considering customer feedback, we will overhaul the entire system interface.',
    tokens: [
      { surfaceJa: '利用者の', readingKana: 'りようしゃの', grammaticalRoleVi: 'Sở hữu (của người dùng)' },
      { surfaceJa: '貴重なご意見', readingKana: 'きちょうなごいけん', grammaticalRoleVi: 'Cơ sở xem xét (ý kiến quý báu)' },
      { surfaceJa: 'を踏まえて、', readingKana: 'をふまえて、', grammaticalRoleVi: 'Ngữ pháp Nを踏まえて (dựa trên cơ sở xem xét kỹ)', isGrammarTarget: true },
      { surfaceJa: 'システム全体の', readingKana: 'システムぜんたいの', grammaticalRoleVi: 'Phạm vi (của toàn hệ thống)' },
      { surfaceJa: '使いやすさを', readingKana: 'つかいやすさを', grammaticalRoleVi: 'Tân ngữ (tính dễ sử dụng)' },
      { surfaceJa: '大幅に改善します。', readingKana: 'おおはばにかいぜんします。', grammaticalRoleVi: 'Vị ngữ (sẽ cải thiện mạnh mẽ)' },
    ],
  },
  {
    jlpt: 'N1',
    grammarSlug: 'o-yogi-naku-sareru',
    meaningVi: 'Do tuyến đường sắt ngừng chạy vì tuyết rơi dày đặc, nhiều hành khách buộc phải thay đổi lịch trình công tác.',
    meaningEn: 'Because railway lines halted due to heavy snow, many passengers were forced to change their business trip schedules.',
    tokens: [
      { surfaceJa: '大雪による', readingKana: 'おおゆきによる', grammaticalRoleVi: 'Nguyên nhân (do tuyết lớn)' },
      { surfaceJa: '運休のため、', readingKana: 'うんきゅうのため、', grammaticalRoleVi: 'Lý do (vì việc ngừng chạy tàu)' },
      { surfaceJa: '多くの乗客が', readingKana: 'おおくのじょうきゃくが', grammaticalRoleVi: 'Chủ ngữ (nhiều hành khách)' },
      { surfaceJa: '出張予定の', readingKana: 'しゅっちょうよていの', grammaticalRoleVi: 'Định ngữ (lịch trình công tác)' },
      { surfaceJa: '変更', readingKana: 'へんこう', grammaticalRoleVi: 'Danh từ hành động (sự thay đổi)' },
      { surfaceJa: 'を余儀なくされた。', readingKana: 'をよぎなくされた。', grammaticalRoleVi: 'Ngữ pháp Nを余儀なくされる (buộc phải làm do bất khả kháng)', isGrammarTarget: true },
    ],
  },
  {
    jlpt: 'N1',
    grammarSlug: 'sura',
    meaningVi: 'Tuần này dự án bận đến mức tối qua tôi thậm chí không có nổi 10 phút để ăn bữa tối đàng hoàng.',
    meaningEn: 'This week the project was so busy that last night I did not even have 10 minutes to eat a proper dinner.',
    tokens: [
      { surfaceJa: '今週は', readingKana: 'こんしゅうは', grammaticalRoleVi: 'Thời gian (tuần này thì)' },
      { surfaceJa: '仕事が忙しすぎて、', readingKana: 'しごとがいそがしすぎて、', grammaticalRoleVi: 'Nguyên nhân mức độ quá (vì công việc quá bận)' },
      { surfaceJa: 'ゆっくり食事する', readingKana: 'ゆっくりしょくじする', grammaticalRoleVi: 'Định ngữ (ăn cơm thong thả)' },
      { surfaceJa: '時間すら', readingKana: 'じかんすら', grammaticalRoleVi: 'Ngữ pháp Nすら (ngay cả thời gian cũng...)', isGrammarTarget: true },
      { surfaceJa: '十分に', readingKana: 'じゅうぶんに', grammaticalRoleVi: 'Phó từ (đầy đủ)' },
      { surfaceJa: '取れなかった。', readingKana: 'とれなかった。', grammaticalRoleVi: 'Vị ngữ phủ định khả năng (không thể dành ra được)' },
    ],
  },
  {
    jlpt: 'N1',
    grammarSlug: 'ni-sokushite',
    meaningVi: 'Các quy định quản lý mới cần được điều chỉnh bám sát theo thực tế thay đổi nhanh chóng của xã hội hiện đại.',
    meaningEn: 'New management rules must be revised in close accordance with the rapidly changing reality of modern society.',
    tokens: [
      { surfaceJa: '新しい規則は', readingKana: 'あたらしいきそくは', grammaticalRoleVi: 'Chủ đề (quy định mới thì)' },
      { surfaceJa: '現代社会の', readingKana: 'げんだいしゃかいの', grammaticalRoleVi: 'Định ngữ (của xã hội hiện đại)' },
      { surfaceJa: '実情', readingKana: 'じつじょう', grammaticalRoleVi: 'Thực tế khách quan (tình hình thực tế)' },
      { surfaceJa: 'に即して、', readingKana: 'にそくして、', grammaticalRoleVi: 'Ngữ pháp Nに即して (bám sát theo thực tế)', isGrammarTarget: true },
      { surfaceJa: '柔軟に', readingKana: 'じゅうなんに', grammaticalRoleVi: 'Cách thức (một cách linh hoạt)' },
      { surfaceJa: '見直すべきである。', readingKana: 'みなおすべきである。', grammaticalRoleVi: 'Vị ngữ trang trọng (cần phải xem xét lại)' },
    ],
  },
  {
    jlpt: 'N1',
    grammarSlug: 'gatera',
    meaningVi: 'Buổi chiều cuối tuần, tôi định nhân tiện đi dạo công viên gần nhà sẽ ghé vào hiệu sách mua tạp chí mới.',
    meaningEn: 'On a weekend afternoon, while taking a walk in the nearby park, I plan to stop by the bookstore for a new magazine.',
    tokens: [
      { surfaceJa: '週末の午後に', readingKana: 'しゅうまつのごごに', grammaticalRoleVi: 'Thời điểm (vào chiều cuối tuần)' },
      { surfaceJa: '近くの公園を', readingKana: 'ちかくのこうえんを', grammaticalRoleVi: 'Không gian di chuyển (công viên gần nhà)' },
      { surfaceJa: '散歩がてら、', readingKana: 'さんぽがてら、', grammaticalRoleVi: 'Ngữ pháp Nがてら (nhân tiện đi dạo thì làm luôn)', isGrammarTarget: true },
      { surfaceJa: '駅前の書店で', readingKana: 'えきまえのしょてんで', grammaticalRoleVi: 'Địa điểm (tại hiệu sách trước ga)' },
      { surfaceJa: '最新の雑誌を', readingKana: 'さいしんのざっしを', grammaticalRoleVi: 'Tân ngữ (tạp chí mới nhất)' },
      { surfaceJa: '買ってくるつもりだ。', readingKana: 'かってくるつもりだ。', grammaticalRoleVi: 'Vị ngữ dự định (định sẽ mua mang về)' },
    ],
  },
  {
    jlpt: 'N1',
    grammarSlug: 'tomo-naru-to-tomo-nareba',
    meaningVi: 'Một khi đã trở thành trưởng dự án quy mô lớn, trách nhiệm đưa ra quyết định cuối cùng sẽ vô cùng nặng nề.',
    meaningEn: 'Once you become the leader of a large-scale project, the responsibility of making final decisions becomes very heavy.',
    tokens: [
      { surfaceJa: '大規模な', readingKana: 'だいきぼな', grammaticalRoleVi: 'Tính từ bổ nghĩa (quy mô lớn)' },
      { surfaceJa: 'プロジェクトの責任者', readingKana: 'プロジェクトのせきにんしゃ', grammaticalRoleVi: 'Vị trí/Cấp bậc (người phụ trách dự án)' },
      { surfaceJa: 'ともなると、', readingKana: 'ともなると、', grammaticalRoleVi: 'Ngữ pháp ～ともなると (một khi đã ở tầm vị trí...)', isGrammarTarget: true },
      { surfaceJa: '最終判断を', readingKana: 'さいしゅうはんだんを', grammaticalRoleVi: 'Tân ngữ (quyết định cuối cùng)' },
      { surfaceJa: '下す責任は', readingKana: 'くだすせきにんは', grammaticalRoleVi: 'Chủ đề (trách nhiệm đưa ra thì)' },
      { surfaceJa: '極めて重い。', readingKana: 'きわめておもい。', grammaticalRoleVi: 'Vị ngữ (vô cùng nặng nề)' },
    ],
  },
  {
    jlpt: 'N1',
    grammarSlug: 'o-motte',
    meaningVi: 'Chúng tôi xin trân trọng thông báo lễ bế giảng khóa học tiếng Nhật năm nay sẽ khép lại bằng bài phát biểu này.',
    meaningEn: 'We hereby announce that this year’s Japanese course closing ceremony will conclude with this speech.',
    tokens: [
      { surfaceJa: '本日の', readingKana: 'ほんじつの', grammaticalRoleVi: 'Thời điểm trang trọng (của ngày hôm nay)' },
      { surfaceJa: '閉会のご挨拶', readingKana: 'へいかいのごあいさつ', grammaticalRoleVi: 'Mốc kết thúc (lời chào bế mạc)' },
      { surfaceJa: 'をもちまして、', readingKana: 'をもちまして、', grammaticalRoleVi: 'Ngữ pháp Nをもって dạng siêu trang trọng (bằng... xin khép lại)', isGrammarTarget: true },
      { surfaceJa: '今年度の', readingKana: 'こんねんどの', grammaticalRoleVi: 'Định ngữ (của năm học này)' },
      { surfaceJa: '日本語講座を', readingKana: 'にほんごこうざを', grammaticalRoleVi: 'Tân ngữ (khóa học tiếng Nhật)' },
      { surfaceJa: '終了いたします。', readingKana: 'しゅうりょういたします。', grammaticalRoleVi: 'Khiêm nhường ngữ (xin phép kết thúc)' },
    ],
  },
];

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3307),
    user: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'sakura_japanese',
    charset: 'utf8mb4',
  });

  const [jlRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM jlpt_levels');
  const jlMap = new Map(jlRows.map((r) => [String(r.code), Number(r.id)]));

  let inserted = 0;
  let skipped = 0;

  for (const item of LONG_SENTENCES) {
    const textJa = item.tokens.map((t) => t.surfaceJa).join('');
    const readingKana = item.tokens.map((t) => t.readingKana).join('');
    const romaji = kanaToRomaji(readingKana);
    const jlptId = jlMap.get(item.jlpt)!;

    const [existing] = await conn.query<RowDataPacket[]>(
      'SELECT id FROM sentences WHERE text_ja = ? LIMIT 1',
      [textJa]
    );
    if (existing.length > 0) {
      skipped++;
      continue;
    }

    const [gRows] = await conn.query<RowDataPacket[]>(
      'SELECT id, lesson_id FROM grammar WHERE slug = ? LIMIT 1',
      [item.grammarSlug]
    );
    const grammarId = gRows[0] ? Number(gRows[0].id) : null;
    const lessonId = gRows[0]?.lesson_id ? Number(gRows[0].lesson_id) : null;

    const canonicalHash = crypto.createHash('sha256').update(textJa).digest('hex');
    const [res] = await conn.execute<ResultSetHeader>(
      `INSERT INTO sentences (canonical_hash, jlpt_level_id, lesson_id, grammar_id, text_ja, reading_kana, romaji, meaning_vi, meaning_en, is_official)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [canonicalHash, jlptId, lessonId, grammarId, textJa, readingKana, romaji, item.meaningVi, item.meaningEn]
    );
    const sentenceId = Number(res.insertId);

    for (let i = 0; i < item.tokens.length; i++) {
      const tok = item.tokens[i]!;
      await conn.execute(
        `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
         VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`,
        [
          sentenceId,
          i + 1,
          tok.surfaceJa,
          tok.readingKana,
          tok.wordTypeCode ?? 'other',
          tok.grammaticalRoleVi,
          tok.isGrammarTarget ? 1 : 0,
        ]
      );
    }
    inserted++;
  }

  console.log(`✅ Seeded long realistic Sentence Builder sentences: inserted=${inserted}, skipped=${skipped}`);
  await conn.end();
}

main().catch((err) => {
  console.error('❌ seedLongBuilderSentences failed:', err);
  process.exit(1);
});
