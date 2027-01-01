import type { RowDataPacket } from 'mysql2';
import { executeSql, queryOne, queryRows } from './pool.js';

type IdRow = RowDataPacket & { id: number };

interface SeedSubtopic {
  name: string;
  japaneseName: string;
  slug: string;
  description: string;
  level?: 'BEGINNER' | 'ELEMENTARY' | 'INTERMEDIATE' | 'ADVANCED' | 'ALL';
  jlptLevel?: string;
}

interface SeedCategory {
  name: string;
  japaneseName: string;
  slug: string;
  description: string;
  icon: string;
  colorHex: string;
  topics: Array<{
    name: string;
    japaneseName: string;
    slug: string;
    description: string;
    level?: 'BEGINNER' | 'ELEMENTARY' | 'INTERMEDIATE' | 'ADVANCED' | 'ALL';
    jlptLevel?: string;
    subtopics?: SeedSubtopic[];
  }>;
}

const CATEGORIES_SEED: SeedCategory[] = [
  {
    name: 'Số đếm',
    japaneseName: '数字・数詞',
    slug: 'numbers',
    description: 'Hệ thống số tự nhiên, số thứ tự, số lớn và các biến âm đặc biệt trong tiếng Nhật.',
    icon: 'calculator',
    colorHex: '#E91E63',
    topics: [
      {
        name: 'Số tự nhiên',
        japaneseName: '基本の数字',
        slug: 'numbers-basic',
        description: 'Cách đọc số từ 0 đến 100 và quy tắc ghép số cơ bản.',
        level: 'BEGINNER',
        jlptLevel: 'N5',
        subtopics: [
          { name: 'Số từ 0 đến 10', japaneseName: '0〜10', slug: 'numbers-0-10', description: 'Các số nền tảng và 2 cách đọc của 4, 7, 9.', jlptLevel: 'N5' },
          { name: 'Số từ 11 đến 99', japaneseName: '11〜99', slug: 'numbers-11-99', description: 'Quy tắc ghép hàng chục với hàng đơn vị.', jlptLevel: 'N5' },
        ],
      },
      { name: 'Số thứ tự', japaneseName: '序数', slug: 'numbers-ordinal', description: 'Cách nói thứ nhất, thứ hai (〜番目, 第〜).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Số lượng', japaneseName: '数量', slug: 'numbers-quantity', description: 'Đếm số lượng chung (ひとつ〜とお) theo âm Kun.', level: 'BEGINNER', jlptLevel: 'N5' },
      {
        name: 'Số lớn',
        japaneseName: '大きい数字',
        slug: 'numbers-large',
        description: 'Hàng trăm (百), hàng nghìn (千), hàng vạn (万), hàng trăm triệu (億).',
        level: 'ELEMENTARY',
        jlptLevel: 'N5',
        subtopics: [
          { name: 'Biến âm hàng trăm (百)', japaneseName: '百の変音', slug: 'numbers-hundreds', description: '300 (さんびゃく), 600 (ろっぴゃく), 800 (はっぴゃく).', jlptLevel: 'N5' },
          { name: 'Biến âm hàng nghìn (千) & Vạn (万)', japaneseName: '千・万', slug: 'numbers-thousands', description: '3000 (さんぜん), 8000 (はっせん), 10.000 (いちまん).', jlptLevel: 'N5' },
        ],
      },
      { name: 'Cách đọc số đặc biệt', japaneseName: '特殊な読み方', slug: 'numbers-special', description: 'Phân biệt よん/し, なな/しち, きゅう/く, ゼロ/れい.', level: 'ELEMENTARY', jlptLevel: 'N5' },
    ],
  },
  {
    name: 'Thời gian',
    japaneseName: '時間',
    slug: 'time',
    description: 'Cách nói giờ, phút, giây, các buổi trong ngày và khoảng thời gian chuẩn xác.',
    icon: 'time',
    colorHex: '#3F51B5',
    topics: [
      { name: 'Giờ (〜時)', japaneseName: '時（じ）', slug: 'time-hours', description: 'Cách đọc 1時〜12時 cùng các ngoại lệ 4時・7時・9時.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Phút (〜分)', japaneseName: '分（ふん・ぷん）', slug: 'time-minutes', description: 'Quy tắc biến âm ふん / ぷん cho 1分〜60分 và 半 (rưỡi).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Giây (〜秒)', japaneseName: '秒（びょう）', slug: 'time-seconds', description: 'Cách đọc giây trong thể thao và sinh hoạt.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Buổi sáng, trưa, tối', japaneseName: '朝・昼・夜', slug: 'time-of-day', description: '午前 (AM), 午後 (PM), 朝, 昼, 夕方, 夜, 深夜.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Trước đây, hiện tại, tương lai', japaneseName: '過去・現在・未来', slug: 'time-tense-words', description: '昔, さっき, 今, これから, 将来.', level: 'ELEMENTARY', jlptLevel: 'N4' },
      { name: 'Khoảng thời gian & Thời lượng', japaneseName: '期間・時間量', slug: 'time-duration', description: '〜時間 (tiếng đồng hồ), 〜分間, 〜から〜まで.', level: 'BEGINNER', jlptLevel: 'N5' },
    ],
  },
  {
    name: 'Ngày tháng',
    japaneseName: '日付',
    slug: 'dates',
    description: 'Cách đọc ngày trong tháng (đặc biệt mùng 1–10, 14, 20, 24), tháng, năm và ngày lễ.',
    icon: 'calendar',
    colorHex: '#009688',
    topics: [
      { name: 'Ngày trong tháng (1日〜31日)', japaneseName: '日（にち・か）', slug: 'dates-days', description: 'Các ngày đọc đặc biệt: ついたち, ふつか, みっか... はつか.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Tháng trong năm (1月〜12月)', japaneseName: '月（がつ）', slug: 'dates-months', description: 'Ngoại lệ 4月 (しがつ), 7月 (しちがつ), 9月 (くがつ).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Năm (〜年)', japaneseName: '年（ねん）', slug: 'dates-years', description: 'Năm dương lịch và niên hiệu Nhật Bản (令和, 平成, 昭和).', level: 'ELEMENTARY', jlptLevel: 'N5' },
      { name: 'Hôm nay, hôm qua, ngày mai, ngày kia', japaneseName: '今日・昨日・明日・明後日', slug: 'dates-relative', description: 'Từ chỉ ngày tương đối: 一昨日, 昨日, 今日, 明日, 明後日.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Ngày lễ Nhật Bản', japaneseName: '祝日', slug: 'dates-holidays', description: 'お正月, ゴールデンウィーク, お盆 và các ngày lễ quốc gia.', level: 'ELEMENTARY', jlptLevel: 'N4' },
    ],
  },
  {
    name: 'Thứ trong tuần',
    japaneseName: '曜日',
    slug: 'weekdays',
    description: 'Thứ Hai đến Chủ Nhật, cuối tuần, ngày làm việc và ngày nghỉ.',
    icon: 'today',
    colorHex: '#FF9800',
    topics: [
      { name: 'Thứ Hai đến Chủ Nhật', japaneseName: '月曜日〜日曜日', slug: 'weekdays-mon-sun', description: '7 thứ trong tuần gắn với ngũ hành & mặt trời/mặt trăng.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Cuối tuần, ngày làm việc & ngày nghỉ', japaneseName: '週末・平日・休日', slug: 'weekdays-work-rest', description: '平日 (ngày thường), 週末 (cuối tuần), 休日 (ngày nghỉ), 連休.', level: 'BEGINNER', jlptLevel: 'N5' },
    ],
  },
  {
    name: 'Lịch',
    japaneseName: 'カレンダー',
    slug: 'calendar',
    description: 'Tuần, tháng, năm tương đối (trước/này/sau) và khái niệm lịch dương/lịch âm.',
    icon: 'calendar-outline',
    colorHex: '#673AB7',
    topics: [
      { name: 'Tuần (先週・今週・来週)', japaneseName: '週', slug: 'calendar-weeks', description: 'Cách đếm tuần (〜週間) và tuần trước/này/sau.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Tháng & Năm tương đối', japaneseName: '月・年', slug: 'calendar-months-years', description: '先月・今月・来月, 去年・今年・来年, 〜か月.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Dương lịch & Âm lịch', japaneseName: '新暦・旧暦', slug: 'calendar-solar-lunar', description: 'Khái niệm 西暦 (Tây lịch), 和暦 (niên hiệu Nhật), 旧暦 (Âm lịch).', level: 'INTERMEDIATE', jlptLevel: 'N3' },
    ],
  },
  {
    name: 'Tuổi',
    japaneseName: '年齢',
    slug: 'age',
    description: 'Cách hỏi tuổi lịch sự/thân mật, đếm tuổi (〜歳) với ngoại lệ はたち và nhóm độ tuổi.',
    icon: 'person',
    colorHex: '#EC407A',
    topics: [
      { name: 'Hỏi & trả lời tuổi (〜歳)', japaneseName: '年齢の聞き方・答え方', slug: 'age-ask-answer', description: '何歳ですか / おいくつですか, ngoại lệ 1歳 (いっさい), 8歳 (はっさい), 10歳 (じゅっさい), 20歳 (はたち).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Các nhóm độ tuổi', japaneseName: '世代・年齢層', slug: 'age-groups', description: '赤ちゃん, 子供, 若者 (tuổi trẻ), 中年 (trung niên), 高齢者 (người cao tuổi).', level: 'ELEMENTARY', jlptLevel: 'N4' },
    ],
  },
  {
    name: 'Tiền tệ',
    japaneseName: 'お金・通貨',
    slug: 'money',
    description: 'Đơn vị tiền Yên, hỏi giá, thanh toán, giảm giá, tiền lẻ và tiền giấy Nhật Bản.',
    icon: 'cash',
    colorHex: '#4CAF50',
    topics: [
      { name: 'Tiền Yên & Giá tiền', japaneseName: '円・値段', slug: 'money-yen-price', description: 'Cách đọc 〜円 (ngoại lệ 4円 よえん), いくらですか.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Thanh toán & Giảm giá', japaneseName: '支払い・割引', slug: 'money-payment-discount', description: 'お会計, 現金, カード, 割引 (giảm giá), 半額 (giảm 50%), 税込.', level: 'ELEMENTARY', jlptLevel: 'N4' },
      { name: 'Tiền lẻ & Tiền giấy', japaneseName: '小銭・お札', slug: 'money-coins-bills', description: '硬貨 / 小銭 (xu 1, 5, 10, 50, 100, 500 yên), 紙幣 / お札 (1000, 5000, 10000 yên), お釣り (tiền thừa).', level: 'ELEMENTARY', jlptLevel: 'N4' },
    ],
  },
  {
    name: 'Đơn vị đo lường',
    japaneseName: '単位',
    slug: 'units',
    description: 'Đơn vị chiều dài, khối lượng, diện tích, thể tích, nhiệt độ, tốc độ và khoảng cách.',
    icon: 'resize',
    colorHex: '#00BCD4',
    topics: [
      { name: 'Chiều dài & Khoảng cách', japaneseName: '長さ・距離', slug: 'units-length-distance', description: 'ミリ (mm), センチ (cm), メートル (m), キロ (km).', level: 'ELEMENTARY', jlptLevel: 'N4' },
      { name: 'Khối lượng & Thể tích', japaneseName: '重さ・体積', slug: 'units-weight-volume', description: 'グラム (g), キログラム (kg), ミリリットル (ml), リットル (L).', level: 'ELEMENTARY', jlptLevel: 'N4' },
      { name: 'Diện tích, Nhiệt độ & Tốc độ', japaneseName: '面積・温度・速度', slug: 'units-area-temp-speed', description: '平方メートル (m²), 畳 (chiếu tatami), 〜度 (℃), 時速〜キロ.', level: 'INTERMEDIATE', jlptLevel: 'N3' },
    ],
  },
  {
    name: 'Lượng từ',
    japaneseName: '助数詞',
    slug: 'counters',
    description: 'Hệ thống lượng từ đếm người, vật, con vật, sách, xe cộ, tờ giấy, vật dài, máy móc.',
    icon: 'layers',
    colorHex: '#FF5722',
    topics: [
      { name: 'Đếm người (〜人)', japaneseName: '人（にん）', slug: 'counters-people', description: 'Ngoại lệ 1人 (ひとり), 2人 (ふたり), 4人 (よにん).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Đếm đồ vật chung (〜つ・〜個)', japaneseName: 'つ・個（こ）', slug: 'counters-general', description: 'ひとつ〜とお và 1個 (いっこ), 6個 (ろっこ), 8個 (はっこ), 10個 (じゅっこ).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Đếm vật mỏng (〜枚) & vật dài (〜本)', japaneseName: '枚（まい）・本（ほん）', slug: 'counters-flat-long', description: '〜枚 (tờ giấy, áo) và biến âm 〜本: いっぽん, さんぼん, ろっぽん, はっぽん, じゅっぽん.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Đếm động vật (〜匹・〜頭・〜羽)', japaneseName: '匹・頭・羽', slug: 'counters-animals', description: '〜匹 (vật nhỏ: いっぴき, さんびき), 〜頭 (vật lớn), 〜羽 (chim/thỏ).', level: 'ELEMENTARY', jlptLevel: 'N4' },
      { name: 'Đếm sách (〜冊) & máy móc/xe (〜台)', japaneseName: '冊（さつ）・台（だい）', slug: 'counters-books-machines', description: '1冊 (いっさつ), 8冊 (はっさつ), 10冊 (じゅっさつ) và 〜台 (xe, máy tính).', level: 'BEGINNER', jlptLevel: 'N5' },
    ],
  },
  {
    name: 'Vị trí',
    japaneseName: '位置',
    slug: 'positions',
    description: 'Các từ chỉ vị trí không gian: trên, dưới, trong, ngoài, trước, sau, trái, phải, giữa.',
    icon: 'locate',
    colorHex: '#795548',
    topics: [
      { name: 'Vị trí cơ bản (上・下・中・外)', japaneseName: '上下・内外', slug: 'positions-basic', description: '上 (trên), 下 (dưới), 中 (trong), 外 (ngoài).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Vị trí tương đối (前・後ろ・左・右・間)', japaneseName: '前後・左右・間', slug: 'positions-relative', description: '前 (trước), 後ろ (sau), 左 (trái), 右 (phải), 隣 (bên cạnh), 間 (ở giữa), 近く (gần).', level: 'BEGINNER', jlptLevel: 'N5' },
    ],
  },
  {
    name: 'Phương hướng',
    japaneseName: '方角',
    slug: 'directions',
    description: '4 hướng chính Đông, Tây, Nam, Bắc và 4 hướng phụ Đông Bắc, Đông Nam, Tây Bắc, Tây Nam.',
    icon: 'compass',
    colorHex: '#2196F3',
    topics: [
      { name: '4 hướng chính (東・西・南・北)', japaneseName: '東西南北', slug: 'directions-cardinal', description: '東 (ひがし), 西 (にし), 南 (みなみ), 北 (きた).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: '4 hướng phụ (北東・南東・北西・南西)', japaneseName: '八方位', slug: 'directions-intercardinal', description: '北東 (Đông Bắc), 南東 (Đông Nam), 北西 (Tây Bắc), 南西 (Tây Nam).', level: 'ELEMENTARY', jlptLevel: 'N4' },
    ],
  },
  {
    name: 'Màu sắc',
    japaneseName: '色',
    slug: 'colors',
    description: 'Tên các màu sắc cơ bản, phân biệt danh từ màu sắc vs tính từ đuôi い, màu sáng và màu tối.',
    icon: 'color-palette',
    colorHex: '#9C27B0',
    topics: [
      { name: 'Màu sắc cơ bản', japaneseName: '基本の色', slug: 'colors-basic', description: '赤 (đỏ), 青 (xanh dương), 緑 (xanh lá), 黄色 (vàng), 白 (trắng), 黒 (đen), 茶色 (nâu), 紫 (tím), ピンク (hồng).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Màu sáng, màu tối & sắc độ', japaneseName: '明るい色・暗い色', slug: 'colors-shades', description: '明るい (sáng), 暗い (tối), 濃い (đậm), 薄い (nhạt).', level: 'ELEMENTARY', jlptLevel: 'N4' },
    ],
  },
  {
    name: 'Hình dạng & Kích thước',
    japaneseName: '形',
    slug: 'shapes',
    description: 'Hình tròn, vuông, tam giác, chữ nhật và các tính từ miêu tả dài, ngắn, cao, thấp, dày, mỏng.',
    icon: 'shapes',
    colorHex: '#607D8B',
    topics: [
      { name: 'Hình học cơ bản', japaneseName: '図形', slug: 'shapes-geometry', description: '丸 (hình tròn), 四角 (hình vuông), 三角 (hình tam giác), 長方形 (hình chữ nhật).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Kích thước (Dài, Ngắn, Cao, Thấp, Dày, Mỏng)', japaneseName: '大きさ・長さ', slug: 'shapes-dimensions', description: '長い/短い, 高い/低い, 厚い/薄い, 太い/細い.', level: 'BEGINNER', jlptLevel: 'N5' },
    ],
  },
  {
    name: 'Thời tiết & Bốn mùa',
    japaneseName: '天気',
    slug: 'weather',
    description: 'Nắng, mưa, tuyết, gió, mây, nhiệt độ, khí hậu và bốn mùa Xuân Hạ Thu Đông.',
    icon: 'partly-sunny',
    colorHex: '#03A9F4',
    topics: [
      { name: 'Hiện tượng thời tiết', japaneseName: '天気の表現', slug: 'weather-conditions', description: '晴れ (nắng), 雨 (mưa), 雪 (tuyết), 風 (gió), 曇り (nhiều mây), 台風 (bão).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Nhiệt độ, Khí hậu & Bốn mùa', japaneseName: '気温・季節', slug: 'weather-seasons', description: '春 (Xuân), 夏 (Hạ), 秋 (Thu), 冬 (Đông), 暑い/寒い, 暖かい/涼しい.', level: 'BEGINNER', jlptLevel: 'N5' },
    ],
  },
  {
    name: 'Gia đình',
    japaneseName: '家族',
    slug: 'family',
    description: 'Cách gọi thành viên gia đình mình (khiêm nhường) vs gia đình người khác (lịch sự).',
    icon: 'people',
    colorHex: '#F44336',
    topics: [
      { name: 'Gia đình mình vs Gia đình người khác', japaneseName: '自分の家族・他人の家族', slug: 'family-own-vs-other', description: '父/お父さん, 母/お母さん, 兄/お兄さん, 姉/お姉さん, 弟/弟さん, 妹/妹さん.', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Ông bà & Quan hệ họ hàng', japaneseName: '祖父母・親戚', slug: 'family-relatives', description: '祖父/おじいさん, 祖母/おばあさん, 叔父/おじさん, 叔母/おばさん, いとこ (anh chị em họ).', level: 'ELEMENTARY', jlptLevel: 'N4' },
    ],
  },
  {
    name: 'Cơ thể',
    japaneseName: '体',
    slug: 'body',
    description: 'Các bộ phận cơ thể từ đầu, mặt, mắt, mũi, miệng, tay, chân đến cơ quan bên trong.',
    icon: 'body',
    colorHex: '#E64A19',
    topics: [
      { name: 'Đầu & Khuôn mặt', japaneseName: '頭・顔', slug: 'body-head-face', description: '頭 (đầu), 顔 (mặt), 目 (mắt), 鼻 (mũi), 口 (miệng), 耳 (tai), 歯 (răng), 髪 (tóc).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Tay, Chân & Cơ quan cơ thể', japaneseName: '手足・内臓', slug: 'body-limbs-organs', description: '手 (tay), 足 (chân), 指 (ngón tay), 肩 (vai), お腹 (bụng), 背中 (lưng), 心臓 (tim).', level: 'ELEMENTARY', jlptLevel: 'N4' },
    ],
  },
  {
    name: 'Động vật & Thực vật',
    japaneseName: '動物・植物',
    slug: 'animals-plants',
    description: 'Động vật, thú nuôi, côn trùng, chim, cá, cây cối, hoa, rau củ và trái cây.',
    icon: 'leaf',
    colorHex: '#2E7D32',
    topics: [
      { name: 'Động vật & Thú nuôi', japaneseName: '動物・ペット', slug: 'animals-pets', description: '犬 (chó), 猫 (mèo), 鳥 (chim), 魚 (cá), 虫 (côn trùng), 馬 (ngựa), 牛 (bò).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Cây cối & Hoa', japaneseName: '木・花', slug: 'plants-trees-flowers', description: '木 (cây), 花 (hoa), 桜 (hoa anh đào), 葉 (lá), 森 (rừng).', level: 'BEGINNER', jlptLevel: 'N5' },
      { name: 'Rau củ & Trái cây', japaneseName: '野菜・果物', slug: 'plants-veggies-fruits', description: '野菜 (rau củ), 果物 (trái cây), りんご (táo), みかん (quýt), にんじん (cà rốt).', level: 'BEGINNER', jlptLevel: 'N5' },
    ],
  },
];

async function upsertCategory(cat: SeedCategory, order: number): Promise<number> {
  const existing = await queryOne<IdRow>(
    `SELECT id FROM learning_categories WHERE slug = ?`,
    [cat.slug]
  );
  if (existing) return existing.id;
  const res = await executeSql(
    `INSERT INTO learning_categories (name, japanese_name, slug, description, icon, color_hex, display_order, status, source_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'OFFICIAL')`,
    [cat.name, cat.japaneseName, cat.slug, cat.description, cat.icon, cat.colorHex, order]
  );
  return res.insertId;
}

async function upsertTopic(params: {
  categoryId: number;
  parentId: number | null;
  name: string;
  japaneseName: string;
  slug: string;
  description: string;
  level: string;
  jlptLevel: string | null;
  order: number;
}): Promise<number> {
  const existing = await queryOne<IdRow>(
    `SELECT id FROM learning_topics WHERE slug = ?`,
    [params.slug]
  );
  if (existing) return existing.id;
  const res = await executeSql(
    `INSERT INTO learning_topics (category_id, parent_id, name, slug, japanese_name, description, level, jlpt_level, display_order, status, source_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'OFFICIAL')`,
    [
      params.categoryId,
      params.parentId,
      params.name,
      params.slug,
      params.japaneseName,
      params.description,
      params.level,
      params.jlptLevel,
      params.order,
    ]
  );
  return res.insertId;
}

async function seedVerifiedStarterLessons() {
  // 1. Lesson: Giờ (〜時) with exact exceptions 4時・7時・9時
  const hoursTopic = await queryOne<IdRow>(`SELECT id FROM learning_topics WHERE slug = 'time-hours'`);
  if (hoursTopic) {
    const existingLesson = await queryOne<IdRow>(
      `SELECT id FROM learning_lessons WHERE topic_id = ? AND lesson_order = 1`,
      [hoursTopic.id]
    );
    if (!existingLesson) {
      const lRes = await executeSql(
        `INSERT INTO learning_lessons (topic_id, title, japanese_title, description, lesson_order, difficulty, estimated_duration, status, source_status)
         VALUES (?, 'Cách đọc Giờ (1時〜12時) & Ngoại lệ bắt buộc', '時間の読み方（〜時）', 'Học chuẩn cách đọc 1 giờ đến 12 giờ, đặc biệt lưu ý 3 ngoại lệ biến âm: 4時 (よじ), 7時 (しちじ), 9時 (くじ).', 1, 'EASY', 10, 'ACTIVE', 'VERIFIED')`,
        [hoursTopic.id]
      );
      const lid = lRes.insertId;
      const items = [
        ['ITEM', '1 giờ', '1時', 'いちじ', 'ichi-ji', 'NHẤT THỜI', '1 giờ', 'Đọc chuẩn theo quy tắc: いち + じ.'],
        ['ITEM', '2 giờ', '2時', 'にじ', 'ni-ji', 'NHỊ THỜI', '2 giờ', 'Đọc chuẩn: に + じ.'],
        ['ITEM', '3 giờ', '3時', 'さんじ', 'san-ji', 'TAM THỜI', '3 giờ', 'Đọc chuẩn: さん + じ.'],
        ['EXCEPTION', '4 giờ (Ngoại lệ)', '4時', 'よじ', 'yo-ji', 'TỨ THỜI', '4 giờ', '⚠️ NGOẠI LỆ: Bỏ ん của よん, đọc là よじ (KHÔNG đọc よんじ hoặc しじ).'],
        ['ITEM', '5 giờ', '5時', 'ごじ', 'go-ji', 'NGŨ THỜI', '5 giờ', 'Đọc chuẩn: ご + じ.'],
        ['ITEM', '6 giờ', '6時', 'ろくじ', 'roku-ji', 'LỤC THỜI', '6 giờ', 'Đọc chuẩn: ろく + じ.'],
        ['EXCEPTION', '7 giờ (Ngoại lệ)', '7時', 'しちじ', 'shichi-ji', 'THẤT THỜI', '7 giờ', '⚠️ NGOẠI LỆ: Chuẩn đọc là しちじ (đôi khi nghe ななじ trong phát thanh để tránh nhầm với いちじ).'],
        ['ITEM', '8 giờ', '8時', 'はちじ', 'hachi-ji', 'BÁT THỜI', '8 giờ', 'Đọc chuẩn: はち + じ.'],
        ['EXCEPTION', '9 giờ (Ngoại lệ)', '9時', 'くじ', 'ku-ji', 'CỬU THỜI', '9 giờ', '⚠️ NGOẠI LỆ: Đọc là くじ (KHÔNG đọc きゅうじ).'],
        ['ITEM', '10 giờ', '10時', 'じゅうじ', 'juu-ji', 'THẬP THỜI', '10 giờ', 'Đọc chuẩn: じゅう + じ.'],
        ['ITEM', '11 giờ', '11時', 'じゅういちじ', 'juu-ichi-ji', 'THẬP NHẤT THỜI', '11 giờ', 'Đọc chuẩn: じゅういち + じ.'],
        ['ITEM', '12 giờ', '12時', 'じゅうにじ', 'juu-ni-ji', 'THẬP NHỊ THỜI', '12 giờ', 'Đọc chuẩn: じゅうに + じ.'],
      ];
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        await executeSql(
          `INSERT INTO learning_contents (lesson_id, content_type, title, japanese_text, reading, romaji, han_viet, vietnamese_meaning, explanation, display_order, source_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED')`,
          [lid, it[0], it[1], it[2], it[3], it[4], it[5], it[6], it[7], i + 1]
        );
      }
      await executeSql(
        `INSERT INTO learning_examples (lesson_id, japanese_sentence, hiragana, romaji, vietnamese_translation, explanation, display_order, source_status)
         VALUES
         (?, '今、何時ですか。', 'いま、なんじですか。', 'Ima, nan-ji desu ka?', 'Bây giờ là mấy giờ?', 'Mẫu câu hỏi giờ cơ bản nhất với 何時 (なんじ).', 1, 'VERIFIED'),
         (?, '毎朝七時に起きます。', 'まいあさしちじにおきます。', 'Maiasa shichi-ji ni okimasu.', 'Mỗi sáng tôi thức dậy lúc 7 giờ.', 'Dùng trợ từ に sau mốc thời gian cụ thể (7時 → しちじ).', 2, 'VERIFIED'),
         (?, '会議は四時から始まります。', 'かいぎはよじからはじまります。', 'Kaigi wa yo-ji kara hajimarimasu.', 'Cuộc họp bắt đầu từ 4 giờ.', 'Chú ý 4時 đọc là よじ, không đọc よんじ.', 3, 'VERIFIED')`,
        [lid, lid, lid]
      );
      await executeSql(
        `INSERT INTO learning_exercises (lesson_id, exercise_type, question, options, correct_answer, explanation, difficulty, display_order, source_status)
         VALUES
         (?, 'READING_MATCH', 'Cách đọc chuẩn của 「4時」 là gì?', ?, 'よじ', '4時 là ngoại lệ bắt buộc, đọc là よじ (bỏ ん của よん).', 'EASY', 1, 'VERIFIED'),
         (?, 'READING_MATCH', 'Cách đọc chuẩn của 「9時」 là gì?', ?, 'くじ', '9時 là ngoại lệ bắt buộc, đọc là くじ (không đọc きゅうじ).', 'EASY', 2, 'VERIFIED'),
         (?, 'MULTIPLE_CHOICE', '「7時」 đọc chuẩn là gì?', ?, 'しちじ', '7時 đọc chuẩn là しちじ.', 'EASY', 3, 'VERIFIED')`,
        [
          lid, JSON.stringify(['よんじ', 'よじ', 'しじ', 'よっじ']),
          lid, JSON.stringify(['きゅうじ', 'くうじ', 'くじ', 'ここのじ']),
          lid, JSON.stringify(['ななじ', 'しちじ', 'ひちじ', 'しじ']),
        ]
      );

      // Link existing vocabulary & kanji by ID (no duplication!)
      const vocabIds = await queryRows<IdRow>(
        `SELECT id FROM vocabulary WHERE kanji IN ('時間', '今', '朝', '夜') OR hiragana IN ('いま', 'あさ', 'よる') LIMIT 8`
      );
      for (let i = 0; i < vocabIds.length; i++) {
        await executeSql(
          `INSERT IGNORE INTO learning_lesson_vocabulary (lesson_id, vocabulary_id, display_order) VALUES (?, ?, ?)`,
          [lid, vocabIds[i]!.id, i + 1]
        );
      }
      const kanjiIds = await queryRows<IdRow>(
        `SELECT id FROM kanji WHERE character_ja IN ('時', '分', '半', '今', '朝', '夜') LIMIT 6`
      );
      for (let i = 0; i < kanjiIds.length; i++) {
        await executeSql(
          `INSERT IGNORE INTO learning_lesson_kanji (lesson_id, kanji_id, display_order) VALUES (?, ?, ?)`,
          [lid, kanjiIds[i]!.id, i + 1]
        );
      }
    }
  }

  // 2. Lesson: Phút (〜分) with exact ふん / ぷん exceptions
  const minutesTopic = await queryOne<IdRow>(`SELECT id FROM learning_topics WHERE slug = 'time-minutes'`);
  if (minutesTopic) {
    const existingLesson = await queryOne<IdRow>(
      `SELECT id FROM learning_lessons WHERE topic_id = ? AND lesson_order = 1`,
      [minutesTopic.id]
    );
    if (!existingLesson) {
      const lRes = await executeSql(
        `INSERT INTO learning_lessons (topic_id, title, japanese_title, description, lesson_order, difficulty, estimated_duration, status, source_status)
         VALUES (?, 'Cách đọc Phút (1分〜10分) & Quy tắc biến âm ふん / ぷん', '分の読み方（〜分）', 'Nắm vững quy tắc biến âm ぷん (1, 3, 4, 6, 8, 10) và ふん (2, 5, 7, 9).', 1, 'MEDIUM', 12, 'ACTIVE', 'VERIFIED')`,
        [minutesTopic.id]
      );
      const lid = lRes.insertId;
      const items = [
        ['EXCEPTION', '1 phút', '1分', 'いっぷん', 'ippun', 'NHẤT PHÂN', '1 phút', '⚠️ Biến âm xúc âm っ + ぷん: いっぷん.'],
        ['ITEM', '2 phút', '2分', 'にふん', 'ni-fun', 'NHỊ PHÂN', '2 phút', 'Đọc ふん: にふん.'],
        ['EXCEPTION', '3 phút', '3分', 'さんぷん', 'san-pun', 'TAM PHÂN', '3 phút', '⚠️ Sau âm mũi ん chuyển thành ぷん: さんぷん.'],
        ['EXCEPTION', '4 phút', '4分', 'よんぷん', 'yon-pun', 'TỨ PHÂN', '4 phút', '⚠️ Sau ん chuyển thành ぷん: よんぷん.'],
        ['ITEM', '5 phút', '5分', 'ごふん', 'go-fun', 'NGŨ PHÂN', '5 phút', 'Đọc ふん: ごふん.'],
        ['EXCEPTION', '6 phút', '6分', 'ろっぷん', 'roppun', 'LỤC PHÂN', '6 phút', '⚠️ Biến âm xúc âm っ + ぷん: ろっぷん.'],
        ['ITEM', '7 phút', '7分', 'ななふん', 'nana-fun', 'THẤT PHÂN', '7 phút', 'Đọc ふん: ななふん (hoặc しちふん).'],
        ['EXCEPTION', '8 phút', '8分', 'はっぷん', 'happun', 'BÁT PHÂN', '8 phút', '⚠️ Biến âm xúc âm っ + ぷん: はっぷん (hoặc はちふん).'],
        ['ITEM', '9 phút', '9分', 'きゅうふん', 'kyuu-fun', 'CỬU PHÂN', '9 phút', 'Đọc ふん: きゅうふん.'],
        ['EXCEPTION', '10 phút', '10分', 'じゅっぷん', 'juppun', 'THẬP PHÂN', '10 phút', '⚠️ Biến âm xúc âm っ + ぷん: じゅっぷん (hoặc じっぷん).'],
      ];
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        await executeSql(
          `INSERT INTO learning_contents (lesson_id, content_type, title, japanese_text, reading, romaji, han_viet, vietnamese_meaning, explanation, display_order, source_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED')`,
          [lid, it[0], it[1], it[2], it[3], it[4], it[5], it[6], it[7], i + 1]
        );
      }
      await executeSql(
        `INSERT INTO learning_examples (lesson_id, japanese_sentence, hiragana, romaji, vietnamese_translation, explanation, display_order, source_status)
         VALUES
         (?, '駅から家まで十分かかります。', 'えきからいえまでじゅっぷんかかります。', 'Eki kara ie made juppun kakarimasu.', 'Từ ga đến nhà mất 10 phút.', '10分 đọc biến âm là じゅっぷん.', 1, 'VERIFIED'),
         (?, 'あと三分待ってください。', 'あとさんぷんまってください。', 'Ato san-pun matte kudasai.', 'Xin hãy đợi thêm 3 phút nữa.', '3分 đọc là さんぷん (không đọc さんふん).', 2, 'VERIFIED')`,
        [lid, lid]
      );
      await executeSql(
        `INSERT INTO learning_exercises (lesson_id, exercise_type, question, options, correct_answer, explanation, difficulty, display_order, source_status)
         VALUES
         (?, 'READING_MATCH', 'Cách đọc đúng của 「1分」 là gì?', ?, 'いっぷん', '1分 biến âm thành いっぷん.', 'EASY', 1, 'VERIFIED'),
         (?, 'READING_MATCH', 'Cách đọc đúng của 「6分」 là gì?', ?, 'ろっぷん', '6分 biến âm thành ろっぷん.', 'MEDIUM', 2, 'VERIFIED'),
         (?, 'READING_MATCH', 'Cách đọc đúng của 「10分」 là gì?', ?, 'じゅっぷん', '10分 biến âm thành じゅっぷん (hoặc じっぷん).', 'MEDIUM', 3, 'VERIFIED')`,
        [
          lid, JSON.stringify(['いちふん', 'いっぷん', 'いちぷん', 'いっふん']),
          lid, JSON.stringify(['ろくふん', 'ろくぷん', 'ろっぷん', 'ろっふん']),
          lid, JSON.stringify(['じゅうふん', 'じゅっぷん', 'じゅうぷん', 'とうふん']),
        ]
      );
    }
  }
}

async function main() {
  let catCount = 0;
  let topicCount = 0;
  let subtopicCount = 0;

  for (let ci = 0; ci < CATEGORIES_SEED.length; ci++) {
    const cat = CATEGORIES_SEED[ci]!;
    const categoryId = await upsertCategory(cat, ci + 1);
    catCount++;

    for (let ti = 0; ti < cat.topics.length; ti++) {
      const t = cat.topics[ti]!;
      const topicId = await upsertTopic({
        categoryId,
        parentId: null,
        name: t.name,
        japaneseName: t.japaneseName,
        slug: t.slug,
        description: t.description,
        level: t.level ?? 'BEGINNER',
        jlptLevel: t.jlptLevel ?? 'N5',
        order: ti + 1,
      });
      topicCount++;

      if (t.subtopics) {
        for (let si = 0; si < t.subtopics.length; si++) {
          const st = t.subtopics[si]!;
          await upsertTopic({
            categoryId,
            parentId: topicId,
            name: st.name,
            japaneseName: st.japaneseName,
            slug: st.slug,
            description: st.description,
            level: st.level ?? 'BEGINNER',
            jlptLevel: st.jlptLevel ?? 'N5',
            order: si + 1,
          });
          subtopicCount++;
        }
      }
    }
  }

  await seedVerifiedStarterLessons();

  console.log(
    `✅ Seeded Learning Topics: ${catCount} categories, ${topicCount} topics, ${subtopicCount} subtopics + verified starter lessons (Giờ & Phút).`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Seed Learning Topics failed:', err);
  process.exit(1);
});
