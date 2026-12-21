import type { Connection } from 'mysql2/promise';

const SEMANTIC_CATEGORIES: Array<{
  code: string;
  domain: 'noun' | 'verb' | 'subtype';
  parentCode: string | null;
  nameVi: string;
  nameEn: string;
  descriptionVi: string;
  isAnimate: number;
  canSelfMove: number;
}> = [
  // 9 core noun categories
  { code: 'HUMAN', domain: 'noun', parentCode: null, nameVi: 'Con người', nameEn: 'Human', descriptionVi: 'Người nói, nghề nghiệp, thành viên gia đình, chức danh.', isAnimate: 1, canSelfMove: 1 },
  { code: 'ANIMAL', domain: 'noun', parentCode: null, nameVi: 'Động vật', nameEn: 'Animal', descriptionVi: 'Động vật có tri giác và khả năng tự di chuyển.', isAnimate: 1, canSelfMove: 1 },
  { code: 'OBJECT', domain: 'noun', parentCode: null, nameVi: 'Đồ vật', nameEn: 'Object', descriptionVi: 'Vật thể vô tri cụ thể (mặc định không tự di chuyển nếu không có tác nhân).', isAnimate: 0, canSelfMove: 0 },
  { code: 'LOCATION', domain: 'noun', parentCode: null, nameVi: 'Địa điểm', nameEn: 'Location', descriptionVi: 'Nơi chốn, quốc gia, thành phố, phòng, tòa nhà.', isAnimate: 0, canSelfMove: 0 },
  { code: 'ORGANIZATION', domain: 'noun', parentCode: null, nameVi: 'Tổ chức', nameEn: 'Organization', descriptionVi: 'Công ty, trường học, chính phủ, đội nhóm (có thể hành động theo nghĩa hoán dụ).', isAnimate: 0, canSelfMove: 0 },
  { code: 'ABSTRACT', domain: 'noun', parentCode: null, nameVi: 'Khái niệm trừu tượng', nameEn: 'Abstract', descriptionVi: 'Ý tưởng, tình cảm, kiến thức, ngôn ngữ, vấn đề, kế hoạch.', isAnimate: 0, canSelfMove: 0 },
  { code: 'NATURAL_PHENOMENON', domain: 'noun', parentCode: null, nameVi: 'Hiện tượng tự nhiên', nameEn: 'Natural phenomenon', descriptionVi: 'Mưa, gió, tuyết, bão, động đất, ánh nắng.', isAnimate: 0, canSelfMove: 1 },
  { code: 'TIME', domain: 'noun', parentCode: null, nameVi: 'Thời gian', nameEn: 'Time', descriptionVi: 'Mốc thời gian, khoảng thời gian, ngày tháng năm, mùa.', isAnimate: 0, canSelfMove: 0 },
  { code: 'EVENT', domain: 'noun', parentCode: null, nameVi: 'Sự kiện', nameEn: 'Event', descriptionVi: 'Cuộc họp, bài thi, giờ học, buổi tiệc, chuyến du lịch.', isAnimate: 0, canSelfMove: 0 },

  // Key noun subtypes for high-precision semantic reasoning
  { code: 'VEHICLE', domain: 'subtype', parentCode: 'OBJECT', nameVi: 'Phương tiện di chuyển', nameEn: 'Vehicle', descriptionVi: 'Tàu thuyền (船), xe (車), tàu điện (電車), máy bay (飛行機) — có thể kết hợp với 行く/来る/出る/着く.', isAnimate: 0, canSelfMove: 1 },
  { code: 'TIMEPIECE', domain: 'subtype', parentCode: 'OBJECT', nameVi: 'Đồng hồ / thiết bị đo giờ', nameEn: 'Timepiece', descriptionVi: '時計, 腕時計 — có nghĩa chuyên biệt với 進む/遅れる (chạy nhanh/chậm).', isAnimate: 0, canSelfMove: 0 },
  { code: 'CLOTHING', domain: 'subtype', parentCode: 'OBJECT', nameVi: 'Trang phục / phụ kiện', nameEn: 'Clothing', descriptionVi: '手袋, 靴, 帽子, コート — đồ vật mang mặc cá nhân, không tự di chuyển.', isAnimate: 0, canSelfMove: 0 },
  { code: 'CONTAINER', domain: 'subtype', parentCode: 'OBJECT', nameVi: 'Vật chứa', nameEn: 'Container', descriptionVi: '箱, 袋, コップ, 瓶 — dùng với 入れる/出す/なくなる.', isAnimate: 0, canSelfMove: 0 },
  { code: 'FOOD_DRINK', domain: 'subtype', parentCode: 'OBJECT', nameVi: 'Thức ăn / đồ uống', nameEn: 'Food & Drink', descriptionVi: 'ご飯, パン, お茶, コーヒー, ラーメン.', isAnimate: 0, canSelfMove: 0 },
  { code: 'DEVICE', domain: 'subtype', parentCode: 'OBJECT', nameVi: 'Thiết bị / máy móc', nameEn: 'Device', descriptionVi: 'スマホ, パソコン, テレビ, カメラ.', isAnimate: 0, canSelfMove: 0 },
  { code: 'LANGUAGE', domain: 'subtype', parentCode: 'ABSTRACT', nameVi: 'Ngôn ngữ', nameEn: 'Language', descriptionVi: '日本語, 英語, ベトナム語.', isAnimate: 0, canSelfMove: 0 },
  { code: 'BODY_PART', domain: 'subtype', parentCode: 'OBJECT', nameVi: 'Bộ phận cơ thể', nameEn: 'Body part', descriptionVi: '手, 目, 耳, 口, 足, 頭, 心 — thường xuất hiện trong thành ngữ.', isAnimate: 0, canSelfMove: 0 },

  // 10 core verb semantic categories
  { code: 'MOVEMENT', domain: 'verb', parentCode: null, nameVi: 'Di chuyển', nameEn: 'Movement', descriptionVi: '行く, 来る, 帰る, 歩く, 走る, 出る, 入る, 進む.', isAnimate: 0, canSelfMove: 0 },
  { code: 'ACTION', domain: 'verb', parentCode: null, nameVi: 'Hành động', nameEn: 'Action', descriptionVi: '食べる, 飲む, 買う, 勉強する, 働く, 寝る, 起きる.', isAnimate: 0, canSelfMove: 0 },
  { code: 'COGNITION', domain: 'verb', parentCode: null, nameVi: 'Nhận thức', nameEn: 'Cognition', descriptionVi: '知る, 分かる, 思う, 考える, 覚える, 忘れる.', isAnimate: 0, canSelfMove: 0 },
  { code: 'EMOTION', domain: 'verb', parentCode: null, nameVi: 'Cảm xúc', nameEn: 'Emotion', descriptionVi: '喜ぶ, 怒る, 悲しむ, 心配する, 安心する.', isAnimate: 0, canSelfMove: 0 },
  { code: 'EXISTENCE', domain: 'verb', parentCode: null, nameVi: 'Tồn tại', nameEn: 'Existence', descriptionVi: 'いる, ある, 住む, 残る.', isAnimate: 0, canSelfMove: 0 },
  { code: 'CHANGE', domain: 'verb', parentCode: null, nameVi: 'Thay đổi trạng thái', nameEn: 'Change', descriptionVi: 'なる, なくなる, 落ちる, 増える, 減る, 進む, 遅れる, 壊れる.', isAnimate: 0, canSelfMove: 0 },
  { code: 'COMMUNICATION', domain: 'verb', parentCode: null, nameVi: 'Giao tiếp', nameEn: 'Communication', descriptionVi: '話す, 言う, 聞く, 教える, 説明する, 連絡する, 質問する.', isAnimate: 0, canSelfMove: 0 },
  { code: 'POSSESSION', domain: 'verb', parentCode: null, nameVi: 'Sở hữu / mất mát', nameEn: 'Possession', descriptionVi: '持つ, なくす, もらう, あげる, 借りる, 貸す.', isAnimate: 0, canSelfMove: 0 },
  { code: 'CREATION', domain: 'verb', parentCode: null, nameVi: 'Tạo ra', nameEn: 'Creation', descriptionVi: '作る, 書く, 描く, 建てる, 生む.', isAnimate: 0, canSelfMove: 0 },
  { code: 'DESTRUCTION', domain: 'verb', parentCode: null, nameVi: 'Phá hủy / làm hỏng', nameEn: 'Destruction', descriptionVi: '壊す, 割る, 切る, 破る, 消す.', isAnimate: 0, canSelfMove: 0 },
];

const VERB_FRAMES = [
  {
    lemma: '行く', kana: 'いく', group: 'group1', cat: 'MOVEMENT', vi: 'đi, di chuyển hướng ra xa người nói',
    subj: ['HUMAN', 'ANIMAL', 'ORGANIZATION', 'TIME'],
    subjSub: ['VEHICLE'],
    obj: [],
    particles: ['が', 'は', 'へ', 'に', 'と', 'で'],
    cond: 'Chủ thể là sinh vật, phương tiện di chuyển (船, 電車, バス, 飛行機), hoặc thời gian/sự việc theo nghĩa bóng (うまくいく).',
    lit: 'Đi từ vị trí hiện tại tới một địa điểm khác.',
    fig: ['うまくいく (diễn ra suôn sẻ)', '時間がいく (thời gian trôi)', '道が行く (con đường dẫn tới)'],
    notes: 'Ngoại lệ nhóm 1: thể た là 行った, thể て là 行って. Với đồ vật vô tri như 手袋 (găng tay), câu nghĩa đen là bất thường trừ nhân cách hóa/nghĩa bóng.',
    exJa: '船が行った。', exVi: 'Con tàu đã rời đi.',
  },
  {
    lemma: '来る', kana: 'くる', group: 'group3', cat: 'MOVEMENT', vi: 'đến, tiến lại gần người nói',
    subj: ['HUMAN', 'ANIMAL', 'NATURAL_PHENOMENON', 'TIME', 'EVENT', 'ORGANIZATION'],
    subjSub: ['VEHICLE'],
    obj: [],
    particles: ['が', 'は', 'へ', 'に', 'から'],
    cond: 'Chấp nhận người, động vật, phương tiện, mùa/thời gian, mưa bão, thư/email.',
    lit: 'Di chuyển tiến về phía người nói.',
    fig: ['春が来る (mùa xuân đến)', 'ピンと来る (nảy ra ý tưởng)', '連絡が来る (có liên lạc đến)'],
    notes: 'Bất quy tắc nhóm 3: 来ます / 来た / 来ない (こない).',
    exJa: '電車が来ました。', exVi: 'Tàu điện đã đến.',
  },
  {
    lemma: '進む', kana: 'すすむ', group: 'group1', cat: 'CHANGE', vi: 'tiến lên; (đồng hồ) chạy nhanh; (tiến độ) tiến triển',
    subj: ['HUMAN', 'ANIMAL', 'ABSTRACT', 'EVENT', 'ORGANIZATION'],
    subjSub: ['VEHICLE', 'TIMEPIECE'],
    obj: [],
    particles: ['が', 'は', 'に', 'へ'],
    cond: 'Với TIMEPIECE (時計), 進む mang nghĩa chuyên biệt: đồng hồ chạy nhanh hơn giờ chuẩn (hoặc kim đồng hồ tiến tới).',
    lit: 'Di chuyển hoặc tiến về phía trước.',
    fig: ['時計が進む (đồng hồ chạy nhanh)', '話が進む (câu chuyện tiến triển)', '仕事が進む (công việc thuận lợi)', '研究が進む (nghiên cứu tiến bộ)'],
    notes: 'Tuyệt đối không hiểu máy móc 時計が進んだ là "đồng hồ đang đi bộ"!',
    exJa: '時計が進んだ。', exVi: 'Đồng hồ đã chạy nhanh hơn giờ chuẩn.',
  },
  {
    lemma: '遅れる', kana: 'おくれる', group: 'group2', cat: 'CHANGE', vi: 'trễ, muộn; (đồng hồ) chạy chậm',
    subj: ['HUMAN', 'EVENT', 'ABSTRACT'],
    subjSub: ['VEHICLE', 'TIMEPIECE'],
    obj: [],
    particles: ['が', 'は', 'に'],
    cond: 'Người/phương tiện/sự kiện trễ lịch; đồng hồ chạy chậm.',
    lit: 'Đến sau thời gian dự định.',
    fig: ['時計が遅れる (đồng hồ chạy chậm)', '時代に遅れる (lạc hậu so với thời đại)'],
    notes: 'Trái nghĩa với 進む trong ngữ cảnh đồng hồ.',
    exJa: '時計が五分遅れている。', exVi: 'Đồng hồ đang chạy chậm 5 phút.',
  },
  {
    lemma: 'なくす', kana: 'なくす', group: 'group1', cat: 'POSSESSION', vi: 'làm mất (tha động từ)',
    subj: ['HUMAN', 'ORGANIZATION'],
    subjSub: [],
    obj: ['OBJECT', 'ABSTRACT', 'ANIMAL'],
    particles: ['が', 'は', 'を'],
    cond: 'Chủ thể là người đánh mất thứ gì đó (trợ từ を).',
    lit: 'Làm cho vật thuộc sở hữu bị mất đi.',
    fig: ['自信をなくす (mất tự tin)', '意識をなくす (mất ý thức)'],
    notes: 'Cặp tự/tha động từ: なくす (người làm mất, を) ↔ なくなる (vật biến mất/hết, が).',
    exJa: '手袋をなくした。', exVi: 'Tôi đã làm mất găng tay.',
  },
  {
    lemma: 'なくなる', kana: 'なくなる', group: 'group1', cat: 'CHANGE', vi: 'bị mất, hết, không còn nữa (tự động từ)',
    subj: ['OBJECT', 'ABSTRACT', 'TIME', 'EVENT', 'ANIMAL', 'HUMAN'],
    subjSub: ['CLOTHING', 'CONTAINER', 'FOOD_DRINK', 'DEVICE'],
    obj: [],
    particles: ['が', 'は'],
    cond: 'Nhấn mạnh trạng thái vật/thứ gì đó không còn nữa (không chỉ rõ thủ phạm).',
    lit: 'Không còn tồn tại hoặc hết sạch.',
    fig: ['時間がなくなる (hết thời gian)', '箱がなくなる (hết hộp)'],
    notes: 'Thường kết hợp với たら khi nói "nếu/khi hết thì..." (VD: 箱がなくなったら、買います).',
    exJa: '箱がなくなったら、買います。', exVi: 'Khi nào hết hộp thì tôi sẽ mua.',
  },
  {
    lemma: '落ちる', kana: 'おちる', group: 'group2', cat: 'CHANGE', vi: 'rơi xuống, rớt; thi trượt',
    subj: ['OBJECT', 'ANIMAL', 'HUMAN', 'NATURAL_PHENOMENON', 'ABSTRACT'],
    subjSub: ['CLOTHING', 'CONTAINER', 'FOOD_DRINK', 'DEVICE'],
    obj: [],
    particles: ['が', 'は', 'から', 'に'],
    cond: 'Vật rơi xuống đất hoặc chất lượng/kết quả giảm sút.',
    lit: 'Rơi từ trên cao xuống thấp.',
    fig: ['試験に落ちる (thi trượt)', '元気が落ちる (tinh thần sa sút)', '質が落ちる (chất lượng giảm)'],
    notes: 'Tự động từ dùng trợ từ が.',
    exJa: '手袋が落ちた。', exVi: 'Găng tay đã rơi xuống.',
  },
  {
    lemma: '持って行く', kana: 'もっていく', group: 'group1', cat: 'MOVEMENT', vi: 'mang theo đi',
    subj: ['HUMAN', 'ANIMAL'],
    subjSub: [],
    obj: ['OBJECT', 'FOOD_DRINK', 'CLOTHING', 'CONTAINER', 'DEVICE'],
    particles: ['が', 'は', 'を', 'へ', 'に'],
    cond: 'Người cầm theo đồ vật (trợ từ を) rồi di chuyển đi.',
    lit: 'Cầm/mang một vật đi tới nơi khác.',
    fig: [],
    notes: 'Thường là câu sửa chuẩn khi người học nhầm "手袋が行った" thay vì "手袋を持って行った".',
    exJa: '手袋を持って行った。', exVi: 'Đã mang theo găng tay đi.',
  },
  {
    lemma: '食べる', kana: 'たべる', group: 'group2', cat: 'ACTION', vi: 'ăn',
    subj: ['HUMAN', 'ANIMAL'],
    subjSub: [],
    obj: ['OBJECT'],
    particles: ['が', 'は', 'を', 'で', 'と'],
    cond: 'Chủ thể là người hoặc động vật; tân ngữ thường là FOOD_DRINK.',
    lit: 'Đưa thức ăn vào miệng và nuốt.',
    fig: ['ご飯が食べられる (kiếm sống được)'],
    notes: 'Động từ nhóm 2: 食べた / 食べて / 食べない.',
    exJa: 'ご飯を食べたあとで、勉強します。', exVi: 'Sau khi ăn cơm, tôi sẽ học bài.',
  },
  {
    lemma: '飲む', kana: 'のむ', group: 'group1', cat: 'ACTION', vi: 'uống',
    subj: ['HUMAN', 'ANIMAL'],
    subjSub: [],
    obj: ['OBJECT'],
    particles: ['が', 'は', 'を', 'で'],
    cond: 'Tân ngữ là đồ uống, súp hoặc thuốc.',
    lit: 'Đưa chất lỏng/thuốc vào cơ thể.',
    fig: ['条件を飲む (chấp nhận điều kiện)', '涙を飲む (nuốt nước mắt)'],
    notes: 'Động từ nhóm 1 đuôi む → 飲んだ / 飲んで.',
    exJa: 'お茶を飲みます。', exVi: 'Tôi uống trà.',
  },
  {
    lemma: '買う', kana: 'かう', group: 'group1', cat: 'POSSESSION', vi: 'mua',
    subj: ['HUMAN', 'ORGANIZATION'],
    subjSub: [],
    obj: ['OBJECT', 'ABSTRACT'],
    particles: ['が', 'は', 'を', 'で', 'に'],
    cond: 'Người/tổ chức dùng tiền mua vật phẩm, vé, tài sản.',
    lit: 'Trao đổi tiền lấy hàng hóa.',
    fig: ['怒りを買う (chọc giận người khác)', '評価を買う (được đánh giá cao)'],
    notes: 'Động từ nhóm 1 đuôi う → 買った / 買って.',
    exJa: 'スーパーでりんごを買いました。', exVi: 'Tôi đã mua táo ở siêu thị.',
  },
  {
    lemma: '勉強する', kana: 'べんきょうする', group: 'group3', cat: 'ACTION', vi: 'học tập',
    subj: ['HUMAN'],
    subjSub: [],
    obj: ['ABSTRACT'],
    particles: ['が', 'は', 'を', 'で', 'に'],
    cond: 'Chủ thể là con người; tân ngữ là môn học/ngôn ngữ (LANGUAGE) hoặc khái niệm trừu tượng.',
    lit: 'Nỗ lực tiếp thu kiến thức, kỹ năng.',
    fig: ['値段を勉強する (giảm giá chút cho khách — văn thương mại)'],
    notes: 'Động từ nhóm 3: 勉強します / 勉強した / 勉強して.',
    exJa: '日本語を勉強したあとで、寝ます。', exVi: 'Sau khi học tiếng Nhật, tôi đi ngủ.',
  },
  {
    lemma: '寝る', kana: 'ねる', group: 'group2', cat: 'ACTION', vi: 'ngủ, đi ngủ',
    subj: ['HUMAN', 'ANIMAL'],
    subjSub: [],
    obj: [],
    particles: ['が', 'は', 'に', 'で'],
    cond: 'Chủ thể là người hoặc động vật.',
    lit: 'Nằm xuống nghỉ ngơi / ngủ.',
    fig: ['在庫が寝る (hàng tồn kho nằm yên)'],
    notes: 'Động từ nhóm 2: 寝ます / 寝た / 寝て.',
    exJa: '毎日十一時に寝ます。', exVi: 'Mỗi ngày tôi đi ngủ lúc 11 giờ.',
  },
  {
    lemma: 'いる', kana: 'いる', group: 'group2', cat: 'EXISTENCE', vi: 'có, tồn tại (người và động vật)',
    subj: ['HUMAN', 'ANIMAL'],
    subjSub: [],
    obj: [],
    particles: ['が', 'は', 'に'],
    cond: 'Chỉ dùng cho sinh vật (người, động vật); đồ vật vô tri phải dùng ある.',
    lit: 'Tồn tại ở một nơi nào đó.',
    fig: [],
    notes: 'Lỗi kinh điển N5: không dùng 机がいる (phải là 机がある).',
    exJa: '教室に先生がいます。', exVi: 'Trong lớp học có giáo viên.',
  },
  {
    lemma: 'ある', kana: 'ある', group: 'group1', cat: 'EXISTENCE', vi: 'có, tồn tại (đồ vật, sự kiện, trừu tượng)',
    subj: ['OBJECT', 'LOCATION', 'ABSTRACT', 'EVENT', 'TIME'],
    subjSub: ['CLOTHING', 'CONTAINER', 'FOOD_DRINK', 'DEVICE', 'VEHICLE', 'TIMEPIECE'],
    obj: [],
    particles: ['が', 'は', 'に'],
    cond: 'Dùng cho đồ vật, địa điểm, sự kiện, ý tưởng, thời gian.',
    lit: 'Tồn tại ở một nơi hoặc có sẵn.',
    fig: ['時間がたくさんある (có nhiều thời gian)', '会議がある (có cuộc họp)'],
    notes: 'Ngoại lệ phủ định: ない (KHÔNG phải あらない).',
    exJa: '机の上に箱があります。', exVi: 'Trên bàn có cái hộp.',
  },
  {
    lemma: '走る', kana: 'はしる', group: 'group1', cat: 'MOVEMENT', vi: 'chạy',
    subj: ['HUMAN', 'ANIMAL'],
    subjSub: ['VEHICLE'],
    obj: [],
    particles: ['が', 'は', 'を', 'で', 'に'],
    cond: 'Người, động vật, hoặc phương tiện (電車/車が走る).',
    lit: 'Di chuyển nhanh bằng chân hoặc bánh xe.',
    fig: ['涙が走る (nước mắt trào ra)'],
    notes: 'Ngoại lệ giả nhóm 2: 走る là động từ NHÓM 1 (走った, 走って).',
    exJa: '電車が速く走っています。', exVi: 'Tàu điện đang chạy nhanh.',
  },
  {
    lemma: '見る', kana: 'みる', group: 'group2', cat: 'COGNITION', vi: 'nhìn, xem',
    subj: ['HUMAN', 'ANIMAL'],
    subjSub: [],
    obj: ['OBJECT', 'ABSTRACT', 'EVENT', 'HUMAN', 'ANIMAL', 'LOCATION', 'NATURAL_PHENOMENON'],
    particles: ['が', 'は', 'を', 'で'],
    cond: 'Quan sát bằng thị giác hoặc trải nghiệm xem phim/mơ.',
    lit: 'Nhận biết sự vật qua mắt.',
    fig: ['夢を見る (nằm mơ)', '医者に見てもらう (được bác sĩ khám)'],
    notes: 'Động từ nhóm 2: 見た / 見て.',
    exJa: '昨日、映画を見ました。', exVi: 'Hôm qua tôi đã xem phim.',
  },
  {
    lemma: '読む', kana: 'よむ', group: 'group1', cat: 'COGNITION', vi: 'đọc',
    subj: ['HUMAN'],
    subjSub: ['DEVICE'],
    obj: ['OBJECT', 'ABSTRACT'],
    particles: ['が', 'は', 'を', 'で'],
    cond: 'Đọc sách, báo, thư, hoặc nghĩa bóng là đọc không khí/tình thế.',
    lit: 'Hiểu nội dung chữ viết.',
    fig: ['空気を読む (đọc hiểu bầu không khí)'],
    notes: 'Động từ nhóm 1 đuôi む → 読んだ / 読んで.',
    exJa: '図書館で本を読みます。', exVi: 'Tôi đọc sách ở thư viện.',
  },
  {
    lemma: '書く', kana: 'かく', group: 'group1', cat: 'CREATION', vi: 'viết',
    subj: ['HUMAN'],
    subjSub: [],
    obj: ['OBJECT', 'ABSTRACT'],
    particles: ['が', 'は', 'を', 'に', 'で'],
    cond: 'Tạo văn bản, thư từ, ghi chú, báo cáo.',
    lit: 'Ghi ký tự lên giấy hoặc màn hình.',
    fig: [],
    notes: 'Động từ nhóm 1 đuôi く → 書いた / 書いて.',
    exJa: '日本語で日記を書きます。', exVi: 'Tôi viết nhật ký bằng tiếng Nhật.',
  },
  {
    lemma: '話す', kana: 'はなす', group: 'group1', cat: 'COMMUNICATION', vi: 'nói chuyện',
    subj: ['HUMAN', 'ORGANIZATION'],
    subjSub: [],
    obj: ['ABSTRACT'],
    particles: ['が', 'は', 'を', 'と', 'に', 'で'],
    cond: 'Giao tiếp bằng ngôn ngữ (日本語で) hoặc nói với ai (友達と).',
    lit: 'Phát ngôn, trò chuyện.',
    fig: [],
    notes: 'Động từ nhóm 1 đuôi す → 話した / 話して.',
    exJa: '友達と日本語で話します。', exVi: 'Tôi nói chuyện với bạn bằng tiếng Nhật.',
  },
  {
    lemma: '壊す', kana: 'こわす', group: 'group1', cat: 'DESTRUCTION', vi: 'làm hỏng, phá vỡ (tha động từ)',
    subj: ['HUMAN', 'ANIMAL', 'NATURAL_PHENOMENON'],
    subjSub: [],
    obj: ['OBJECT', 'ABSTRACT'],
    particles: ['が', 'は', 'を'],
    cond: 'Làm hư hại đồ vật, sức khỏe hoặc bầu không khí.',
    lit: 'Phá hủy cấu trúc vật thể.',
    fig: ['体を壊す (bị ốm, hỏng sức khỏe)', '雰囲気を壊す (phá hỏng bầu không khí)'],
    notes: 'Cặp tự/tha: 壊す (を) ↔ 壊れる (が).',
    exJa: '無理をして体を壊しました。', exVi: 'Tôi đã làm quá sức nên bị suy sụp sức khỏe.',
  },
];

const PARTICLE_RULES = [
  { p: 'は', role: 'Trợ từ đánh dấu chủ đề (đọc là wa)', cats: null, desc: 'Nêu chủ đề đã biết hoặc so sánh tương phản giữa hai đối tượng.', mistake: 'Nhầm は với が khi mới giới thiệu thông tin mới hoặc trước 好き/上手/ある/いる.', exJa: '私は学生です。', exVi: 'Tôi là học sinh.' },
  { p: 'が', role: 'Trợ từ đánh dấu chủ ngữ / đối tượng cảm xúc & năng lực', cats: null, desc: 'Đánh dấu chủ thể thực hiện hành động (nhấn mạnh/thông tin mới) hoặc đối tượng của ある/いる/好き/分かる/できる.', mistake: 'Dùng を thay vì が trước 好き, 分かる, できる, ある, いる.', exJa: '船が行った。', exVi: 'Con tàu đã đi.' },
  { p: 'を', role: 'Trợ từ đánh dấu tân ngữ trực tiếp / nơi đi qua', cats: null, desc: 'Chỉ đối tượng chịu tác động trực tiếp của tha động từ hoặc không gian di chuyển xuyên qua (公園を歩く).', mistake: 'Dùng を với tự động từ (VD: なくなる, 落ちる, 行く).', exJa: '手袋をなくした。', exVi: 'Tôi đã làm mất găng tay.' },
  { p: 'に', role: 'Trợ từ chỉ thời điểm, đích đến, nơi tồn tại, đối tượng hướng tới', cats: ['TIME', 'LOCATION', 'HUMAN', 'ORGANIZATION', 'EVENT'], desc: 'Xác định thời gian cụ thể (7時に), đích đến, địa điểm tồn tại với ある/いる, hoặc người nhận hành động.', mistake: 'Gắn に sau các từ thời gian tương đối như 今日, 明日, 毎日.', exJa: '七時に起きます。', exVi: 'Tôi dậy lúc 7 giờ.' },
  { p: 'へ', role: 'Trợ từ chỉ phương hướng di chuyển (đọc là e)', cats: ['LOCATION', 'ORGANIZATION'], desc: 'Dùng với động từ di chuyển như 行く, 来る, 帰る để nhấn mạnh hướng đi.', mistake: 'Dùng へ để chỉ nơi tồn tại tĩnh (phải dùng に).', exJa: '日本へ行きます。', exVi: 'Tôi đi Nhật Bản.' },
  { p: 'で', role: 'Trợ từ chỉ nơi diễn ra hành động, phương tiện, công cụ, nguyên nhân', cats: ['LOCATION', 'OBJECT', 'LANGUAGE', 'EVENT'], desc: 'Nơi xảy ra động tác, phương tiện đi lại (電車で), ngôn ngữ (日本語で) hoặc nguyên nhân nhẹ.', mistake: 'Nhầm で với に khi đi cùng động từ tồn tại (ある/いる) hoặc hành động (勉強する).', exJa: '図書館で勉強します。', exVi: 'Tôi học bài ở thư viện.' },
  { p: 'から', role: 'Trợ từ chỉ điểm bắt đầu (từ) / lý do (vì)', cats: ['TIME', 'LOCATION', 'HUMAN'], desc: 'Chỉ mốc bắt đầu về thời gian/không gian hoặc nối mệnh đề nguyên nhân chủ quan.', mistake: 'Nhầm から với まで hoặc lạm dụng khi nói điều kiện tương lai.', exJa: '九時から働きます。', exVi: 'Tôi làm việc từ 9 giờ.' },
  { p: 'まで', role: 'Trợ từ chỉ giới hạn / mốc kết thúc (cho đến khi)', cats: ['TIME', 'LOCATION', 'EVENT'], desc: 'Diễn tả hành động kéo dài liên tục cho đến một mốc thời gian/địa điểm/sự kiện. Không dùng để nối điều kiện giả định thay cho たら.', mistake: 'Dùng ～ないまで khi muốn nói "khi nào không còn/hết thì..." — phải dùng ～なくなったら!', exJa: '五時まで働きます。', exVi: 'Tôi làm việc đến 5 giờ.' },
  { p: 'と', role: 'Trợ từ chỉ đối tượng đồng hành / liệt kê / trích dẫn / điều kiện tự nhiên', cats: ['HUMAN', 'ANIMAL'], desc: 'Đi cùng ai đó (友達と), liệt kê trọn bộ (AとB), hoặc trích dẫn (～と言う / ～と思う).', mistake: 'Dùng と để chỉ công cụ/phương tiện (phải dùng で).', exJa: '友達と行きました。', exVi: 'Tôi đã đi cùng bạn.' },
  { p: 'の', role: 'Trợ từ sở hữu / bổ nghĩa giữa hai danh từ', cats: null, desc: 'Nối N1 với N2 thể hiện sở hữu, xuất xứ, nội dung hoặc ghép trước あとで / 前に / せいで / おかげで.', mistake: 'Quên の giữa hai danh từ (VD: 仕事あとで) hoặc chia danh từ sang thể た (仕事たあとで).', exJa: '仕事のあとで休む。', exVi: 'Nghỉ ngơi sau giờ làm.' },
];

const IDIOMS = [
  { expr: '時計が進む', kana: 'とけいがすすむ', regex: '時計が?(少し|五分|5分|だいぶ|ちょっと)?進(む|んだ|んで|みます|みました|んでいる)', cat: 'domain_figurative', lit: 'Đồng hồ tiến về phía trước', fig: 'Đồng hồ chạy nhanh hơn giờ chuẩn (hoặc kim đồng hồ nhích tới).', nuance: 'Cách diễn đạt chuẩn tự nhiên trong tiếng Nhật — hoàn toàn KHÔNG phải nhân cách hóa đồng hồ đi bộ.', exJa: '時計が進んだ。', exVi: 'Đồng hồ chạy nhanh rồi.', jlpt: 'N4' },
  { expr: '時計が遅れる', kana: 'とけいがおくれる', regex: '時計が.*遅れ(る|た|て|ます|ました)', cat: 'domain_figurative', lit: 'Đồng hồ bị chậm lại', fig: 'Đồng hồ chạy chậm hơn giờ chuẩn.', nuance: 'Cách nói cố định chuẩn của người Nhật khi chỉnh giờ.', exJa: '時計が十分遅れた。', exVi: 'Đồng hồ chạy chậm 10 phút.', jlpt: 'N4' },
  { expr: '時間が経つ', kana: 'じかんがたつ', regex: '時間が.*経(つ|った|って|ちます)', cat: 'figurative', lit: 'Thời gian đứng lên/đi qua', fig: 'Thời gian trôi qua.', nuance: 'Ẩn dụ thời gian như dòng chảy tự nhiên.', exJa: '時間が経つのは早い。', exVi: 'Thời gian trôi qua thật nhanh.', jlpt: 'N4' },
  { expr: '気がつく', kana: 'きがつく', regex: '気が(つ|付)(く|いた|いて|きます|きました)', cat: 'idiom', lit: 'Khí gắn vào', fig: 'Nhận ra, để ý thấy.', nuance: 'Thành ngữ cực kỳ thông dụng dùng trợ từ に cho điều nhận ra.', exJa: '忘れ物に気がついた。', exVi: 'Tôi đã nhận ra mình để quên đồ.', jlpt: 'N4' },
  { expr: '頭がいい', kana: 'あたまがいい', regex: '頭が(いい|良い|よく|よかった)', cat: 'idiom', lit: 'Cái đầu tốt', fig: 'Thông minh, nhanh trí.', nuance: 'Không hiểu theo nghĩa đen về sức khỏe của đầu.', exJa: '彼女は本当に頭がいい。', exVi: 'Cô ấy thực sự rất thông minh.', jlpt: 'N5' },
  { expr: '手が出ない', kana: 'てがでない', regex: '手が(出|で)(ない|ません|なかった)', cat: 'idiom', lit: 'Tay không ra được', fig: 'Đắt quá không mua nổi hoặc khó quá không làm nổi.', nuance: 'Thành ngữ chỉ cảm giác bất lực trước giá cả hoặc độ khó.', exJa: '高すぎて手が出ない。', exVi: 'Đắt quá nên không mua nổi.', jlpt: 'N2' },
  { expr: '目が回る', kana: 'めがまわる', regex: '目が(回|まわ)(る|った|って|ります)', cat: 'idiom', lit: 'Mắt quay tròn', fig: 'Chóng mặt; bận tối mắt tối mũi.', nuance: 'Dùng nhiều trong hội thoại diễn tả sự bận rộn cực độ.', exJa: '忙しくて目が回る。', exVi: 'Bận đến hoa cả mắt.', jlpt: 'N3' },
  { expr: '道が混む', kana: 'みちがこむ', regex: '道が(混|こ)(む|んだ|んで|みます|んでいる)', cat: 'metonymy', lit: 'Con đường đông đúc', fig: 'Đường bị kẹt xe / đông phương tiện.', nuance: 'Hoán dụ: nói "đường đông" để chỉ lượng xe cộ/người trên đường đông.', exJa: '朝は道が混みます。', exVi: 'Buổi sáng đường đông xe.', jlpt: 'N4' },
  { expr: '気が合う', kana: 'きがあう', regex: '気が(合|あ)(う|った|って|います)', cat: 'idiom', lit: 'Khí hợp nhau', fig: 'Hợp tính, ăn ý với nhau.', nuance: 'Miêu tả mối quan hệ bạn bè/đồng nghiệp.', exJa: '彼とは気が合う。', exVi: 'Tôi rất hợp tính với anh ấy.', jlpt: 'N3' },
  { expr: '腹が立つ', kana: 'はらがたつ', regex: '腹が(立|た)(つ|った|って|ちます)', cat: 'idiom', lit: 'Bụng đứng lên', fig: 'Tức giận, bực mình.', nuance: 'Diễn tả cảm xúc bực tức tự nhiên (còn thể tha là 腹を立てる).', exJa: 'その態度に腹が立った。', exVi: 'Tôi đã tức giận vì thái độ đó.', jlpt: 'N3' },
];

const ERROR_PATTERNS = [
  { code: 'CALQUE_NAI_MADE', type: 'GRAMMAR_ERROR' as const, regex: 'ないまで[、,。\\s]*', title: 'Nhầm 「～ないまで」 thay vì 「～なくなったら」', expl: '「まで」 chỉ mốc kết thúc của hành động liên tục (đến khi...), không diễn tả điều kiện giả định khi hết/không còn đồ vật. Khi muốn nói "khi nào hết/không còn thì mua", cần dùng 「～なくなったら」 (tự động từ なくなる chia thể điều kiện たら).', fix: '箱がなくなったら、買います。', contrast: '• まで = kéo dài liên tục cho đến mốc đó (VD: 5時まで待つ = đợi đến 5 giờ).\n• たら = khi/sau khi điều kiện xảy ra rồi làm hành động tiếp theo (VD: 箱がなくなったら買う = khi hết hộp thì mua).', jlpt: 'N4', sev: 3 },
  { code: 'IRREG_IKU_TA_TE', type: 'GRAMMAR_ERROR' as const, regex: '行いた|行いて', title: 'Sai ngoại lệ động từ nhóm 1 「行く」', expl: '「行く」 là ngoại lệ đặc biệt của nhóm 1: thể た là 「行った」, thể て là 「行って」 (không phải 行いた / 行いて).', fix: '行った / 行って', contrast: '書く → 書いた (đúng) nhưng 行く → 行った (ngoại lệ).', jlpt: 'N5', sev: 3 },
  { code: 'DA_BEFORE_NODE_NONI', type: 'GRAMMAR_ERROR' as const, regex: 'だ(ので|のに)', title: 'Dùng sai 「だ」 trước ので / のに', expl: 'Trước ので và のに, danh từ và tính từ な phải nối bằng 「な」 (なので / なのに), không dùng 「だ」.', fix: 'なので / なのに', contrast: '静かだので (sai) → 静かなので (đúng).', jlpt: 'N4', sev: 2 },
  { code: 'NOUN_TA_ATO_DE', type: 'GRAMMAR_ERROR' as const, regex: '(仕事|授業|食事|会議|試験|旅行|運動)た(あとで|後で|前に|まえに)', title: 'Chia danh từ sang thể た', expl: 'Danh từ sự kiện không chia thể た; phải nối bằng trợ từ 「の」.', fix: '仕事のあとで / 授業の前に', contrast: 'Vた + あとで (động từ) vs Nの + あとで (danh từ).', jlpt: 'N5', sev: 3 },
  { code: 'MASU_BEFORE_CLAUSE', type: 'GRAMMAR_ERROR' as const, regex: 'ます(あとで|後で|前に|まえに|ために|ので|のに|と思います|ことができます|つもり|はず)', title: 'Dùng thể lịch sự ます trong mệnh đề phụ', expl: 'Trước các liên từ/mẫu ngữ pháp như あとで, 前に, ために, ので, のに, と思います, ことができる... bắt buộc dùng thể thường (る/た/ない).', fix: 'Đổi động từ sang thể thường (る / た / ない).', contrast: '食べますあとで (sai) → 食べたあとで (đúng).', jlpt: 'N4', sev: 2 },
  { code: 'OKAGE_NEGATIVE_EVENT', type: 'SEMANTIC_ERROR' as const, regex: '(事故|病気|風邪|台風|遅刻|失敗|渋滞)のおかげで', title: 'Dùng sai sắc thái 「おかげで」 cho sự việc tiêu cực', expl: '「おかげで」 mang nghĩa tích cực ("nhờ có..."). Với nguyên nhân tiêu cực như tai nạn, bệnh tật, trễ giờ, kẹt xe phải dùng 「せいで」 ("tại vì...").', fix: '事故のせいで / 風邪のせいで', contrast: 'おかげで (kết quả tốt) ↔ せいで (kết quả xấu).', jlpt: 'N4', sev: 2 },
  { code: 'DOUBLE_PARTICLE', type: 'GRAMMAR_ERROR' as const, regex: '(がが|をを|にに|でで|へへ|のの|とと)', title: 'Lặp trợ từ liên tiếp', expl: 'Một thành phần ngữ pháp không thể lặp hai trợ từ giống hệt nhau liền kề.', fix: 'Giữ lại một trợ từ duy nhất.', contrast: 'VD: 私は本をを読みます (sai) → 私は本を読みます (đúng).', jlpt: 'N5', sev: 2 },
  { code: 'SHIZARU_O_ENAI', type: 'GRAMMAR_ERROR' as const, regex: 'しざるを得ない|しざるをえない', title: 'Sai ngoại lệ 「する」 với ～ざるを得ない', expl: 'Khi kết hợp với ～ざるを得ない (N2), 「する」 biến đổi đặc biệt thành 「せざるを得ない」.', fix: 'せざるを得ない', contrast: 'しざるを得ない (sai) → せざるを得ない (đúng).', jlpt: 'N2', sev: 3 },
  { code: 'V_TA_MAE_NI', type: 'GRAMMAR_ERROR' as const, regex: '(食べた|飲んだ|行った|帰った|寝た|勉強した)(前に|まえに)', title: 'Dùng thể た trước 前に', expl: 'Trước 「前に」 (trước khi), động từ luôn chia ở thể từ điển (Vる), không dùng thể た.', fix: 'Vる + 前に (VD: 寝る前に, 食べる前に)', contrast: 'Vた + あとで (sau khi) ↔ Vる + 前に (trước khi).', jlpt: 'N5', sev: 2 },
  { code: 'V_RU_ATO_DE', type: 'GRAMMAR_ERROR' as const, regex: '(食べる|飲む|行く|帰る|寝る|勉強する)(あとで|後で)', title: 'Dùng thể từ điển trước あとで', expl: 'Trước 「あとで」 (sau khi), động từ phải chia sang thể た.', fix: 'Vた + あとで (VD: 食べたあとで)', contrast: '食べるあとで (sai) → 食べたあとで (đúng).', jlpt: 'N4', sev: 2 },
];

export async function seedReasoningDefaults(conn: Connection): Promise<void> {
  for (const c of SEMANTIC_CATEGORIES) {
    await conn.execute(
      `INSERT INTO semantic_categories (code, domain, parent_code, name_vi, name_en, description_vi, is_animate, can_self_move)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         name_vi = VALUES(name_vi),
         description_vi = VALUES(description_vi),
         is_animate = VALUES(is_animate),
         can_self_move = VALUES(can_self_move)`,
      [c.code, c.domain, c.parentCode, c.nameVi, c.nameEn, c.descriptionVi, c.isAnimate, c.canSelfMove]
    );
  }

  for (const vf of VERB_FRAMES) {
    await conn.execute(
      `INSERT INTO verb_frames (
         lemma_ja, reading_kana, verb_group_code, semantic_category, meaning_vi,
         subject_categories_json, subject_subtypes_json, object_categories_json, required_particles_json,
         usage_conditions_vi, literal_sense_vi, figurative_senses_json, special_notes_vi, example_ja, example_vi
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         meaning_vi = VALUES(meaning_vi),
         subject_categories_json = VALUES(subject_categories_json),
         subject_subtypes_json = VALUES(subject_subtypes_json),
         figurative_senses_json = VALUES(figurative_senses_json),
         special_notes_vi = VALUES(special_notes_vi),
         example_ja = VALUES(example_ja),
         example_vi = VALUES(example_vi)`,
      [
        vf.lemma,
        vf.kana,
        vf.group,
        vf.cat,
        vf.vi,
        JSON.stringify(vf.subj),
        JSON.stringify(vf.subjSub),
        JSON.stringify(vf.obj),
        JSON.stringify(vf.particles),
        vf.cond,
        vf.lit,
        JSON.stringify(vf.fig),
        vf.notes,
        vf.exJa,
        vf.exVi,
      ]
    );
  }

  for (const pr of PARTICLE_RULES) {
    await conn.execute(
      `INSERT INTO particle_rules (
         particle_ja, role_vi, allowed_noun_categories_json, description_vi, common_mistake_vi, example_ja, example_vi
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         role_vi = VALUES(role_vi),
         description_vi = VALUES(description_vi),
         common_mistake_vi = VALUES(common_mistake_vi)`,
      [pr.p, pr.role, pr.cats ? JSON.stringify(pr.cats) : null, pr.desc, pr.mistake, pr.exJa, pr.exVi]
    );
  }

  for (const id of IDIOMS) {
    await conn.execute(
      `INSERT INTO idioms_expressions (
         expression_ja, reading_kana, pattern_regex, category, literal_meaning_vi,
         figurative_meaning_vi, nuance_vi, example_ja, example_vi, jlpt_code
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         figurative_meaning_vi = VALUES(figurative_meaning_vi),
         nuance_vi = VALUES(nuance_vi),
         example_ja = VALUES(example_ja),
         example_vi = VALUES(example_vi)`,
      [id.expr, id.kana, id.regex, id.cat, id.lit, id.fig, id.nuance, id.exJa, id.exVi, id.jlpt]
    );
  }

  for (const ep of ERROR_PATTERNS) {
    await conn.execute(
      `INSERT INTO semantic_error_patterns (
         error_code, error_type, match_regex, title_vi, explanation_vi, suggested_correction_ja, contrast_note_vi, jlpt_code, severity
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         title_vi = VALUES(title_vi),
         explanation_vi = VALUES(explanation_vi),
         suggested_correction_ja = VALUES(suggested_correction_ja),
         contrast_note_vi = VALUES(contrast_note_vi)`,
      [ep.code, ep.type, ep.regex, ep.title, ep.expl, ep.fix, ep.contrast, ep.jlpt, ep.sev]
    );
  }
}
