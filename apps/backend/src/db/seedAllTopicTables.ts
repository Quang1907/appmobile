import type { RowDataPacket } from 'mysql2';
import { executeSql, queryOne } from './pool.js';

type IdRow = RowDataPacket & { id: number };

interface TableLessonSeed {
  topicSlug: string;
  title: string;
  japaneseTitle: string;
  description: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  rows: Array<[
    'ITEM' | 'EXCEPTION' | 'RULE',
    string, // title
    string, // japanese_text
    string, // reading
    string, // romaji
    string, // han_viet
    string, // vietnamese_meaning
    string, // explanation
  ]>;
  examples?: Array<[string, string, string, string, string]>;
  exercises?: Array<[string, string[], string, string]>;
}

const ALL_TABLES_SEED: TableLessonSeed[] = [
  {
    topicSlug: 'numbers-basic',
    title: 'Bảng Số đếm cơ bản (0〜10) & Biến thể 4・7・9',
    japaneseTitle: '基本の数字（0〜10）',
    description: 'Toàn bộ số từ 0 đến 10 kèm 2 cách đọc của 4, 7, 9.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', '0', '0 / 零', 'ゼロ・れい', 'zero / rei', 'LINH', 'Số 0', 'ゼロ dùng trong đời sống, れい dùng trong toán học/thời tiết.'],
      ['ITEM', '1', '1 / 一', 'いち', 'ichi', 'NHẤT', 'Một', 'Số cơ bản.'],
      ['ITEM', '2', '2 / 二', 'に', 'ni', 'NHỊ', 'Hai', 'Số cơ bản.'],
      ['ITEM', '3', '3 / 三', 'さん', 'san', 'TAM', 'Ba', 'Số cơ bản.'],
      ['EXCEPTION', '4', '4 / 四', 'よん・し', 'yon / shi', 'TỨ', 'Bốn', '⚠️ よん thông dụng hơn vì し đồng âm với 死 (tử).'],
      ['ITEM', '5', '5 / 五', 'ご', 'go', 'NGŨ', 'Năm', 'Số cơ bản.'],
      ['ITEM', '6', '6 / 六', 'ろく', 'roku', 'LỤC', 'Sáu', 'Số cơ bản.'],
      ['EXCEPTION', '7', '7 / 七', 'なな・しち', 'nana / shichi', 'THẤT', 'Bảy', '⚠️ なな dùng phổ biến để tránh nhầm với いち.'],
      ['ITEM', '8', '8 / 八', 'はち', 'hachi', 'BÁT', 'Tám', 'Số cơ bản.'],
      ['EXCEPTION', '9', '9 / 九', 'きゅう・く', 'kyuu / ku', 'CỬU', 'Chín', '⚠️ く dùng trong 9時 (くじ), 9月 (くがつ).'],
      ['ITEM', '10', '10 / 十', 'じゅう', 'juu', 'THẬP', 'Mười', 'Số cơ bản.'],
    ],
  },
  {
    topicSlug: 'numbers-large',
    title: 'Bảng Số lớn (百・千・万) & Ngoại lệ biến âm',
    japaneseTitle: '大きい数字（百・千・万）',
    description: 'Cách đọc hàng trăm, hàng nghìn, hàng vạn và các biến âm bắt buộc.',
    difficulty: 'MEDIUM',
    rows: [
      ['ITEM', '100', '100 / 百', 'ひゃく', 'hyaku', 'BÁCH', 'Một trăm', 'Không đọc いちひゃく.'],
      ['EXCEPTION', '300', '300 / 三百', 'さんびゃく', 'sanbyaku', 'TAM BÁCH', 'Ba trăm', '⚠️ Biến âm đục: ひゃく → びゃく.'],
      ['EXCEPTION', '600', '600 / 六百', 'ろっぴゃく', 'roppyaku', 'LỤC BÁCH', 'Sáu trăm', '⚠️ Biến âm xúc âm + bán đục: ろっぴゃく.'],
      ['EXCEPTION', '800', '800 / 八百', 'はっぴゃく', 'happyaku', 'BÁT BÁCH', 'Tám trăm', '⚠️ Biến âm xúc âm + bán đục: はっぴゃく.'],
      ['ITEM', '1.000', '1,000 / 千', 'せん', 'sen', 'THIÊN', 'Một nghìn', 'Đọc せん (hoặc いっせん khi đứng trong số lớn).'],
      ['EXCEPTION', '3.000', '3,000 / 三千', 'さんぜん', 'sanzen', 'TAM THIÊN', 'Ba nghìn', '⚠️ Biến âm đục: せん → ぜん.'],
      ['EXCEPTION', '8.000', '8,000 / 八千', 'はっせん', 'hassen', 'BÁT THIÊN', 'Tám nghìn', '⚠️ Biến âm xúc âm: はっせん.'],
      ['ITEM', '10.000', '10,000 / 一万', 'いちまん', 'ichiman', 'NHẤT VẠN', 'Mười nghìn (1 vạn)', '⚠️ Bắt buộc có いち trước 万.'],
    ],
  },
  {
    topicSlug: 'dates-days',
    title: 'Bảng Ngày trong tháng (1日〜31日) & Ngoại lệ đọc Kun',
    japaneseTitle: '日付の読み方（1日〜31日）',
    description: 'Mùng 1 đến mùng 10, ngày 14, 20, 24 có cách đọc đặc biệt bắt buộc nhớ.',
    difficulty: 'MEDIUM',
    rows: [
      ['EXCEPTION', 'Ngày 1', '1日 / 一日', 'ついたち', 'tsuitachi', 'NHẤT NHẬT', 'Mùng 1', '⚠️ Ngoại lệ hoàn toàn (khác với いちにち = 1 ngày).'],
      ['EXCEPTION', 'Ngày 2', '2日 / 二日', 'ふつか', 'futsuka', 'NHỊ NHẬT', 'Mùng 2', '⚠️ Đọc âm Kun: ふつか.'],
      ['EXCEPTION', 'Ngày 3', '3日 / 三日', 'みっか', 'mikka', 'TAM NHẬT', 'Mùng 3', '⚠️ Đọc âm Kun: みっか.'],
      ['EXCEPTION', 'Ngày 4', '4日 / 四日', 'よっか', 'yokka', 'TỨ NHẬT', 'Mùng 4', '⚠️ Đọc âm Kun: よっか.'],
      ['EXCEPTION', 'Ngày 5', '5日 / 五日', 'いつか', 'itsuka', 'NGŨ NHẬT', 'Mùng 5', '⚠️ Đọc âm Kun: いつか.'],
      ['EXCEPTION', 'Ngày 6', '6日 / 六日', 'むいか', 'muika', 'LỤC NHẬT', 'Mùng 6', '⚠️ Đọc âm Kun: むいか.'],
      ['EXCEPTION', 'Ngày 7', '7日 / 七日', 'なのか', 'nanoka', 'THẤT NHẬT', 'Mùng 7', '⚠️ Đọc âm Kun: なのか.'],
      ['EXCEPTION', 'Ngày 8', '8日 / 八日', 'ようか', 'youka', 'BÁT NHẬT', 'Mùng 8', '⚠️ Đọc âm Kun: ようか (trường âm う).'],
      ['EXCEPTION', 'Ngày 9', '9日 / 九日', 'ここのか', 'kokonoka', 'CỬU NHẬT', 'Mùng 9', '⚠️ Đọc âm Kun: ここのか.'],
      ['EXCEPTION', 'Ngày 10', '10日 / 十日', 'とおか', 'tooka', 'THẬP NHẬT', 'Mùng 10', '⚠️ Đọc âm Kun: とおか.'],
      ['EXCEPTION', 'Ngày 14', '14日', 'じゅうよっか', 'juuyokka', 'THẬP TỨ NHẬT', 'Ngày 14', '⚠️ Giữ nguyên よっか ở đuôi.'],
      ['EXCEPTION', 'Ngày 20', '20日', 'はつか', 'hatsuka', 'NHỊ THẬP NHẬT', 'Ngày 20', '⚠️ Ngoại lệ đặc biệt: はつか.'],
      ['EXCEPTION', 'Ngày 24', '24日', 'にじゅうよっか', 'nijuuyokka', 'NHỊ THẬP TỨ NHẬT', 'Ngày 24', '⚠️ Giữ nguyên よっか ở đuôi.'],
    ],
  },
  {
    topicSlug: 'dates-months',
    title: 'Bảng 12 Tháng trong năm (1月〜12月)',
    japaneseTitle: '月の読み方（1月〜12月）',
    description: 'Lưu ý 3 tháng ngoại lệ: 4月 (しがつ), 7月 (しちがつ), 9月 (くがつ).',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Tháng 1', '1月', 'いちがつ', 'ichigatsu', 'NHẤT NGUYỆT', 'Tháng 1', 'Đọc chuẩn.'],
      ['ITEM', 'Tháng 2', '2月', 'にがつ', 'nigatsu', 'NHỊ NGUYỆT', 'Tháng 2', 'Đọc chuẩn.'],
      ['ITEM', 'Tháng 3', '3月', 'さんがつ', 'sangatsu', 'TAM NGUYỆT', 'Tháng 3', 'Đọc chuẩn.'],
      ['EXCEPTION', 'Tháng 4', '4月', 'しがつ', 'shigatsu', 'TỨ NGUYỆT', 'Tháng 4', '⚠️ Ngoại lệ: đọc しがつ (không đọc よんがつ).'],
      ['ITEM', 'Tháng 5', '5月', 'ごがつ', 'gogatsu', 'NGŨ NGUYỆT', 'Tháng 5', 'Đọc chuẩn.'],
      ['ITEM', 'Tháng 6', '6月', 'ろくがつ', 'rokugatsu', 'LỤC NGUYỆT', 'Tháng 6', 'Đọc chuẩn.'],
      ['EXCEPTION', 'Tháng 7', '7月', 'しちがつ', 'shichigatsu', 'THẤT NGUYỆT', 'Tháng 7', '⚠️ Ngoại lệ: đọc しちがつ (không đọc なながつ).'],
      ['ITEM', 'Tháng 8', '8月', 'はちがつ', 'hachigatsu', 'BÁT NGUYỆT', 'Tháng 8', 'Đọc chuẩn.'],
      ['EXCEPTION', 'Tháng 9', '9月', 'くがつ', 'kugatsu', 'CỬU NGUYỆT', 'Tháng 9', '⚠️ Ngoại lệ: đọc くがつ (không đọc きゅうがつ).'],
      ['ITEM', 'Tháng 10', '10月', 'じゅうがつ', 'juugatsu', 'THẬP NGUYỆT', 'Tháng 10', 'Đọc chuẩn.'],
      ['ITEM', 'Tháng 11', '11月', 'じゅういちがつ', 'juuichigatsu', 'THẬP NHẤT NGUYỆT', 'Tháng 11', 'Đọc chuẩn.'],
      ['ITEM', 'Tháng 12', '12月', 'じゅうにがつ', 'juunigatsu', 'THẬP NHỊ NGUYỆT', 'Tháng 12', 'Đọc chuẩn.'],
    ],
  },
  {
    topicSlug: 'weekdays-mon-sun',
    title: 'Bảng 7 Thứ trong tuần (月曜日〜日曜日)',
    japaneseTitle: '曜日一覧',
    description: 'Cách đọc và ý nghĩa Hán tự của 7 thứ trong tuần.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Thứ Hai', '月曜日', 'げつようび', 'getsuyoubi', 'NGUYỆT DIỆU NHẬT', 'Thứ Hai', 'Chữ 月 (Mặt trăng).'],
      ['ITEM', 'Thứ Ba', '火曜日', 'かようび', 'kayoubi', 'HỎA DIỆU NHẬT', 'Thứ Ba', 'Chữ 火 (Lửa).'],
      ['ITEM', 'Thứ Tư', '水曜日', 'すいようび', 'suiyoubi', 'THỦY DIỆU NHẬT', 'Thứ Tư', 'Chữ 水 (Nước).'],
      ['ITEM', 'Thứ Năm', '木曜日', 'もくようび', 'mokuyoubi', 'MỘC DIỆU NHẬT', 'Thứ Năm', 'Chữ 木 (Cây).'],
      ['ITEM', 'Thứ Sáu', '金曜日', 'きんようび', 'kinyoubi', 'KIM DIỆU NHẬT', 'Thứ Sáu', 'Chữ 金 (Kim loại/Vàng).'],
      ['ITEM', 'Thứ Bảy', '土曜日', 'どようび', 'doyoubi', 'THỔ DIỆU NHẬT', 'Thứ Bảy', 'Chữ 土 (Đất).'],
      ['ITEM', 'Chủ Nhật', '日曜日', 'にちようび', 'nichiyoubi', 'NHẬT DIỆU NHẬT', 'Chủ Nhật', 'Chữ 日 (Mặt trời).'],
    ],
  },
  {
    topicSlug: 'calendar-weeks',
    title: 'Bảng Tuần・Tháng・Năm tương đối',
    japaneseTitle: '週・月・年の表現',
    description: 'Hệ thống từ chỉ thời gian trước — này — sau.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Tuần trước', '先週', 'せんしゅう', 'senshuu', 'TIÊN CHU', 'Tuần trước', 'Dùng với thì quá khứ.'],
      ['ITEM', 'Tuần này', '今週', 'こんしゅう', 'konshuu', 'KIM CHU', 'Tuần này', 'Thời điểm hiện tại.'],
      ['ITEM', 'Tuần sau', '来週', 'らいしゅう', 'raishuu', 'LAI CHU', 'Tuần sau', 'Dùng cho tương lai.'],
      ['ITEM', 'Tháng trước', '先月', 'せんげつ', 'sengetsu', 'TIÊN NGUYỆT', 'Tháng trước', 'Chú ý đọc げつ (không đọc がつ).'],
      ['ITEM', 'Tháng này', '今月', 'こんげつ', 'kongetsu', 'KIM NGUYỆT', 'Tháng này', 'Đọc こんげつ.'],
      ['ITEM', 'Tháng sau', '来月', 'らいげつ', 'raigetsu', 'LAI NGUYỆT', 'Tháng sau', 'Đọc らいげつ.'],
      ['ITEM', 'Năm ngoái', '去年', 'きょねん', 'kyonen', 'KHỨ NIÊN', 'Năm ngoái', 'Hoặc 昨年 (さくねん - trang trọng).'],
      ['EXCEPTION', 'Năm nay', '今年', 'ことし', 'kotoshi', 'KIM NIÊN', 'Năm nay', '⚠️ Ngoại lệ đọc Kun: ことし (không đọc こんねん).'],
      ['ITEM', 'Năm sau', '来年', 'らいねん', 'rainen', 'LAI NIÊN', 'Năm sau', 'Đọc らいねん.'],
    ],
  },
  {
    topicSlug: 'age-ask-answer',
    title: 'Bảng Đếm tuổi (〜歳) & Ngoại lệ 20歳 (はたち)',
    japaneseTitle: '年齢の数え方（〜歳）',
    description: 'Biến âm xúc âm っさい và ngoại lệ đặc biệt 20 tuổi.',
    difficulty: 'EASY',
    rows: [
      ['EXCEPTION', '1 tuổi', '1歳', 'いっさい', 'issai', 'NHẤT TUẾ', '1 tuổi', '⚠️ Biến âm xúc âm: いっさい.'],
      ['ITEM', '2 tuổi', '2歳', 'にさい', 'nisai', 'NHỊ TUẾ', '2 tuổi', 'Đọc chuẩn.'],
      ['EXCEPTION', '8 tuổi', '8歳', 'はっさい', 'hassai', 'BÁT TUẾ', '8 tuổi', '⚠️ Biến âm xúc âm: はっさい.'],
      ['EXCEPTION', '10 tuổi', '10歳', 'じゅっさい', 'jussai', 'THẬP TUẾ', '10 tuổi', '⚠️ Biến âm xúc âm: じゅっさい (hoặc じっさい).'],
      ['EXCEPTION', '20 tuổi', '20歳 / 二十歳', 'はたち', 'hatachi', 'NHỊ THẬP TUẾ', '20 tuổi (tuổi trưởng thành)', '⚠️ NGOẠI LỆ ĐẶC BIỆT: Đọc là はたち (không đọc にじゅっさい trong giao tiếp tự nhiên).'],
      ['ITEM', 'Hỏi tuổi', '何歳 / おいくつ', 'なんさい / おいくつ', 'nansai / oikutsu', 'HÀ TUẾ', 'Mấy tuổi?', 'おいくつですか lịch sự hơn 何歳ですか.'],
    ],
  },
  {
    topicSlug: 'money-yen-price',
    title: 'Bảng Tiền tệ Yên (〜円) & Mua sắm',
    japaneseTitle: 'お金・値段の表現',
    description: 'Cách đọc tiền Yên, hỏi giá và các từ thanh toán thông dụng.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', '1 Yên', '1円', 'いちえん', 'ichi-en', 'NHẤT VIÊN', '1 Yên', 'Đọc chuẩn.'],
      ['EXCEPTION', '4 Yên', '4円', 'よえん', 'yo-en', 'TỨ VIÊN', '4 Yên', '⚠️ Bỏ ん của よん → よえん.'],
      ['ITEM', '100 Yên', '100円', 'ひゃくえん', 'hyaku-en', 'BÁCH VIÊN', '100 Yên', 'Đồng xu phổ biến nhất.'],
      ['ITEM', '1.000 Yên', '1,000円', 'せんえん', 'sen-en', 'THIÊN VIÊN', '1.000 Yên', 'Tờ tiền giấy mệnh giá nhỏ nhất.'],
      ['ITEM', '10.000 Yên', '10,000円', 'いちまんえん', 'ichiman-en', 'NHẤT VẠN VIÊN', '10.000 Yên', 'Tờ tiền giấy mệnh giá lớn nhất (1 man).'],
      ['ITEM', 'Giảm giá', '割引', 'わりびき', 'waribiki', 'CÁT DẪN', 'Giảm giá', 'Ví dụ: 20%割引 (giảm 20%).'],
      ['ITEM', 'Tiền thừa', 'お釣り', 'おつり', 'otsuri', 'ĐIẾU', 'Tiền thối lại', 'Khi thanh toán bằng tiền mặt.'],
    ],
  },
  {
    topicSlug: 'units-length-distance',
    title: 'Bảng Đơn vị đo lường thông dụng (単位)',
    japaneseTitle: '単位一覧',
    description: 'Chiều dài, khối lượng, thể tích, nhiệt độ và diện tích.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Centimet', 'センチ', 'せんち', 'senchi', '—', 'Centimet (cm)', 'Viết tắt của センチメートル.'],
      ['ITEM', 'Mét', 'メートル', 'めーとる', 'meetoru', '—', 'Mét (m)', 'Đơn vị chiều dài chuẩn.'],
      ['ITEM', 'Kilomet / Kilogram', 'キロ', 'きろ', 'kiro', '—', 'km hoặc kg', 'Tùy ngữ cảnh khoảng cách hay cân nặng.'],
      ['ITEM', 'Gram', 'グラム', 'ぐらむ', 'guramu', '—', 'Gram (g)', 'Đo khối lượng thực phẩm.'],
      ['ITEM', 'Lít', 'リットル', 'りっとる', 'rittoru', '—', 'Lít (L)', 'Đo thể tích chất lỏng.'],
      ['ITEM', 'Độ C', '〜度', '〜ど', '-do', 'ĐỘ', 'Độ (nhiệt độ)', 'Ví dụ: 25度 (にじゅうごど).'],
    ],
  },
  {
    topicSlug: 'counters-people',
    title: 'Bảng Lượng từ quan trọng (人・つ・本・枚・匹・冊・台)',
    japaneseTitle: '基本の助数詞',
    description: 'Tổng hợp các lượng từ hay dùng nhất kèm biến âm bắt buộc.',
    difficulty: 'MEDIUM',
    rows: [
      ['EXCEPTION', '1 người', '1人 / 一人', 'ひとり', 'hitori', 'NHẤT NHÂN', '1 người', '⚠️ Ngoại lệ hoàn toàn: ひとり.'],
      ['EXCEPTION', '2 người', '2人 / 二人', 'ふたり', 'futari', 'NHỊ NHÂN', '2 người', '⚠️ Ngoại lệ hoàn toàn: ふたり.'],
      ['ITEM', '3 người', '3人 / 三人', 'さんにん', 'sannin', 'TAM NHÂN', '3 người', 'Từ 3 người trở đi dùng 〜にん.'],
      ['EXCEPTION', '4 người', '4人 / 四人', 'よにん', 'yonin', 'TỨ NHÂN', '4 người', '⚠️ Bỏ ん của よん → よにん.'],
      ['EXCEPTION', '1 vật dài', '1本', 'いっぽん', 'ippon', 'NHẤT BỔN', '1 cây/chai/bút', '⚠️ Biến âm: いっぽん (3本 さんぼん, 6本 ろっぽん, 8本 はっぽん).'],
      ['ITEM', '1 tờ (vật mỏng)', '1枚', 'いちまい', 'ichimai', 'NHẤT MAI', '1 tờ giấy/áo', '〜枚 không có biến âm phức tạp.'],
      ['EXCEPTION', '1 con vật nhỏ', '1匹', 'いっぴき', 'ippiki', 'NHẤT THẤT', '1 con chó/mèo/cá', '⚠️ Biến âm: いっぴき (3匹 さんびき, 6匹 ろっぴき).'],
      ['EXCEPTION', '1 quyển sách', '1冊', 'いっさつ', 'issatsu', 'NHẤT SÁCH', '1 quyển sách', '⚠️ Biến âm: いっさつ (8冊 はっさつ, 10冊 じゅっさつ).'],
      ['ITEM', '1 chiếc xe/máy', '1台', 'いちだい', 'ichidai', 'NHẤT ĐÀI', '1 chiếc xe/máy tính', '〜台 không có biến âm.'],
    ],
  },
  {
    topicSlug: 'positions-basic',
    title: 'Bảng Vị trí không gian (位置)',
    japaneseTitle: '位置の言葉',
    description: 'Trên, dưới, trong, ngoài, trước, sau, trái, phải, giữa.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Trên', '上', 'うえ', 'ue', 'THƯỢNG', 'Ở trên', 'Ví dụ: 机の上 (trên bàn).'],
      ['ITEM', 'Dưới', '下', 'した', 'shita', 'HẠ', 'Ở dưới', 'Ví dụ: 椅子の下 (dưới ghế).'],
      ['ITEM', 'Trong', '中', 'なか', 'naka', 'TRUNG', 'Ở bên trong', 'Ví dụ: かばんの中 (trong cặp).'],
      ['ITEM', 'Ngoài', '外', 'そと', 'soto', 'NGOẠI', 'Ở bên ngoài', 'Ví dụ: 家の外 (ngoài nhà).'],
      ['ITEM', 'Trước', '前', 'まえ', 'mae', 'TIỀN', 'Phía trước', 'Ví dụ: 駅の前 (trước nhà ga).'],
      ['ITEM', 'Sau', '後ろ', 'うしろ', 'ushiro', 'HẬU', 'Phía sau', 'Ví dụ: 学校の後ろ (sau trường).'],
      ['ITEM', 'Bên trái', '左', 'ひだり', 'hidari', 'TẢ', 'Bên trái', 'Hướng bên trái.'],
      ['ITEM', 'Bên phải', '右', 'みぎ', 'migi', 'HỮU', 'Bên phải', 'Hướng bên phải.'],
      ['ITEM', 'Ở giữa', '間', 'あいだ', 'aida', 'GIAN', 'Ở giữa (2 vật)', 'Ví dụ: AとBの間 (giữa A và B).'],
    ],
  },
  {
    topicSlug: 'directions-cardinal',
    title: 'Bảng 8 Phương hướng (方角)',
    japaneseTitle: '東西南北・八方位',
    description: '4 hướng chính Đông-Tây-Nam-Bắc và 4 hướng phụ.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Đông', '東', 'ひがし', 'higashi', 'ĐÔNG', 'Hướng Đông', 'Âm On: とう (東京).'],
      ['ITEM', 'Tây', '西', 'にし', 'nishi', 'TÂY', 'Hướng Tây', 'Âm On: せい / さい (関西).'],
      ['ITEM', 'Nam', '南', 'みなみ', 'minami', 'NAM', 'Hướng Nam', 'Âm On: なん.'],
      ['ITEM', 'Bắc', '北', 'きた', 'kita', 'BẮC', 'Hướng Bắc', 'Âm On: ほく (北海道).'],
      ['ITEM', 'Đông Bắc', '北東', 'ほくとう', 'hokutou', 'BẮC ĐÔNG', 'Hướng Đông Bắc', 'Tiếng Nhật đặt 北/南 trước 東/西.'],
      ['ITEM', 'Đông Nam', '南東', 'なんとう', 'nantou', 'NAM ĐÔNG', 'Hướng Đông Nam', 'Đọc âm On: なんとう.'],
      ['ITEM', 'Tây Bắc', '北西', 'ほくせい', 'hokusei', 'BẮC TÂY', 'Hướng Tây Bắc', 'Đọc âm On: ほくせい.'],
      ['ITEM', 'Tây Nam', '南西', 'なんせい', 'nansei', 'NAM TÂY', 'Hướng Tây Nam', 'Đọc âm On: なんせい.'],
    ],
  },
  {
    topicSlug: 'colors-basic',
    title: 'Bảng Màu sắc (色)',
    japaneseTitle: '基本の色',
    description: 'Tên màu sắc và lưu ý khi dùng làm tính từ đuôi い.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Đỏ', '赤 / 赤い', 'あか / あかい', 'aka / akai', 'XÍCH', 'Màu đỏ', 'Có cả dạng danh từ (赤) và tính từ い (赤い).'],
      ['ITEM', 'Xanh dương', '青 / 青い', 'あお / あおい', 'ao / aoi', 'THANH', 'Màu xanh dương', 'Có dạng tính từ い: 青い空 (bầu trời xanh).'],
      ['ITEM', 'Trắng', '白 / 白い', 'しろ / しろい', 'shiro / shiroi', 'BẠCH', 'Màu trắng', 'Có dạng tính từ い: 白い雪.'],
      ['ITEM', 'Đen', '黒 / 黒い', 'くろ / くろい', 'kuro / kuroi', 'HẮC', 'Màu đen', 'Có dạng tính từ い: 黒い髪.'],
      ['ITEM', 'Vàng', '黄色 / 黄色い', 'きいろ / きいろい', 'kiiro / kiiroi', 'HOÀNG SẮC', 'Màu vàng', 'Dạng tính từ い: 黄色い花.'],
      ['ITEM', 'Xanh lá', '緑', 'みどり', 'midori', 'LỤC', 'Màu xanh lá', 'Chỉ dùng dạng danh từ + の (緑の木).'],
      ['ITEM', 'Nâu', '茶色', 'ちゃいろ', 'chairo', 'TRÀ SẮC', 'Màu nâu', 'Danh từ: 茶色の靴.'],
      ['ITEM', 'Tím', '紫', 'むらさき', 'murasaki', 'TỬ', 'Màu tím', 'Danh từ: 紫の花.'],
      ['ITEM', 'Hồng', 'ピンク', 'ぴんく', 'pinku', '—', 'Màu hồng', 'Từ mượn Katakana.'],
    ],
  },
  {
    topicSlug: 'shapes-geometry',
    title: 'Bảng Hình dạng & Kích thước (形)',
    japaneseTitle: '形と大きさ',
    description: 'Hình học cơ bản và các cặp tính từ kích thước trái nghĩa.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Hình tròn', '丸 / 円', 'まる / えん', 'maru / en', 'HOÀN / VIÊN', 'Hình tròn', 'Tính từ: 丸い (tròn).'],
      ['ITEM', 'Hình vuông', '四角 / 正方形', 'しかく / せいほうけい', 'shikaku', 'TỨ GIÁC', 'Hình vuông', 'Tính từ: 四角い (vuông).'],
      ['ITEM', 'Hình tam giác', '三角', 'さんかく', 'sankaku', 'TAM GIÁC', 'Hình tam giác', 'Danh từ.'],
      ['ITEM', 'Hình chữ nhật', '長方形', 'ちょうほうけい', 'chouhoukei', 'TRƯỜNG PHƯƠNG HÌNH', 'Hình chữ nhật', 'Thuật ngữ hình học.'],
      ['ITEM', 'Dài / Ngắn', '長い / 短い', 'ながい / みじかい', 'nagai / mijikai', 'TRƯỜNG / ĐOẢN', 'Dài / Ngắn', 'Cặp tính từ い trái nghĩa.'],
      ['ITEM', 'Cao / Thấp', '高い / 低い', 'たかい / ひくい', 'takai / hikui', 'CAO / ĐÊ', 'Cao / Thấp', 'Cặp tính từ い trái nghĩa.'],
      ['ITEM', 'Dày / Mỏng', '厚い / 薄い', 'あつい / うすい', 'atsui / usui', 'HẬU / BẠC', 'Dày / Mỏng', 'Dùng cho sách, vải, tường.'],
    ],
  },
  {
    topicSlug: 'weather-conditions',
    title: 'Bảng Thời tiết & Bốn mùa (天気・季節)',
    japaneseTitle: '天気と四季',
    description: 'Các hiện tượng thời tiết và 4 mùa Xuân-Hạ-Thu-Đông.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Nắng', '晴れ', 'はれ', 'hare', 'TÌNH', 'Trời nắng / quang đãng', 'Động từ: 晴れる.'],
      ['ITEM', 'Mưa', '雨', 'あめ', 'ame', 'VŨ', 'Mưa', '雨が降る (trời mưa).'],
      ['ITEM', 'Tuyết', '雪', 'ゆき', 'yuki', 'TUYẾT', 'Tuyết', '雪が降る (tuyết rơi).'],
      ['ITEM', 'Gió', '風', 'かぜ', 'kaze', 'PHONG', 'Gió', '風が吹く (gió thổi).'],
      ['ITEM', 'Nhiều mây', '曇り', 'くもり', 'kumori', 'ĐÀM', 'Trời nhiều mây', 'Động từ: 曇る.'],
      ['ITEM', 'Mùa Xuân', '春', 'はる', 'haru', 'XUÂN', 'Mùa Xuân', 'Mùa hoa anh đào (桜).'],
      ['ITEM', 'Mùa Hạ', '夏', 'なつ', 'natsu', 'HẠ', 'Mùa Hè', '暑い (nóng).'],
      ['ITEM', 'Mùa Thu', '秋', 'あき', 'aki', 'THU', 'Mùa Thu', '涼しい (mát mẻ), lá đỏ (紅葉).'],
      ['ITEM', 'Mùa Đông', '冬', 'ふゆ', 'fuyu', 'ĐÔNG', 'Mùa Đông', '寒い (lạnh).'],
    ],
  },
  {
    topicSlug: 'family-own-vs-other',
    title: 'Bảng Gia đình mình vs Gia đình người khác (家族)',
    japaneseTitle: '家族の呼び方',
    description: 'Quy tắc bắt buộc phân biệt cách gọi khiêm nhường (gia đình mình) và lịch sự (gia đình người khác).',
    difficulty: 'EASY',
    rows: [
      ['RULE', 'Bố', '父 / お父さん', 'ちち / おとうさん', 'chichi / otousan', 'PHỤ', 'Bố mình / Bố người khác', 'Khi nói với người ngoài về bố mình dùng 父.'],
      ['RULE', 'Mẹ', '母 / お母さん', 'はは / おかあさん', 'haha / okaasan', 'MẪU', 'Mẹ mình / Mẹ người khác', 'Nói về mẹ mình dùng 母.'],
      ['RULE', 'Anh trai', '兄 / お兄さん', 'あに / おにいさん', 'ani / oniisan', 'HUYNH', 'Anh mình / Anh người khác', 'Nói về anh mình dùng 兄.'],
      ['RULE', 'Chị gái', '姉 / お姉さん', 'あね / おねえさん', 'ane / oneesan', 'TỶ', 'Chị mình / Chị người khác', 'Nói về chị mình dùng 姉.'],
      ['RULE', 'Em trai', '弟 / 弟さん', 'おとうと / おとうとさん', 'otouto', 'ĐỆ', 'Em trai mình / người khác', 'Thêm さん cho gia đình người khác.'],
      ['RULE', 'Em gái', '妹 / 妹さん', 'いもうと / いもうとさん', 'imouto', 'MUỘI', 'Em gái mình / người khác', 'Thêm さん cho gia đình người khác.'],
      ['RULE', 'Ông / Bà', '祖父・祖母 / おじいさん・おばあさん', 'そふ・そぼ', 'sofu / sobo', 'TỔ PHỤ / TỔ MẪU', 'Ông bà mình / người khác', 'Phân biệt với chú/cô (おじさん・おばさん - không có trường âm).'],
    ],
  },
  {
    topicSlug: 'body-head-face',
    title: 'Bảng Bộ phận cơ thể (体)',
    japaneseTitle: '体の部位',
    description: 'Từ vựng các bộ phận cơ thể từ đầu đến chân.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Đầu', '頭', 'あたま', 'atama', 'ĐẦU', 'Đầu', '頭がいい (thông minh), 頭が痛い (đau đầu).'],
      ['ITEM', 'Mặt', '顔', 'かお', 'kao', 'NHAN', 'Khuôn mặt', '顔を洗う (rửa mặt).'],
      ['ITEM', 'Mắt', '目', 'め', 'me', 'MỤC', 'Mắt', 'Đọc 1 âm tiết: め.'],
      ['ITEM', 'Mũi', '鼻', 'はな', 'hana', 'TỴ', 'Mũi', 'Đồng âm với 花 (hoa), khác trọng âm.'],
      ['ITEM', 'Miệng', '口', 'くち', 'kuchi', 'KHẨU', 'Miệng', 'Cũng dùng cho 入口 (lối vào), 出口 (lối ra).'],
      ['ITEM', 'Tai', '耳', 'みみ', 'mimi', 'NHĨ', 'Tai', '耳が遠い (nghễnh ngãng).'],
      ['ITEM', 'Tay', '手', 'て', 'te', 'THỦ', 'Tay / Bàn tay', '手を洗う (rửa tay).'],
      ['ITEM', 'Chân', '足', 'あし', 'ashi', 'TÚC', 'Chân / Bàn chân', '足が速い (chạy nhanh).'],
    ],
  },
  {
    topicSlug: 'animals-pets',
    title: 'Bảng Động vật & Thực vật cơ bản (動物・植物)',
    japaneseTitle: '動物・植物一覧',
    description: 'Thú nuôi, động vật, cây cối, hoa, rau củ và trái cây.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Chó', '犬', 'いぬ', 'inu', 'KHUYỂN', 'Con chó', 'Đếm bằng 〜匹 (いっぴき).'],
      ['ITEM', 'Mèo', '猫', 'ねこ', 'neko', 'MIÊU', 'Con mèo', 'Đếm bằng 〜匹.'],
      ['ITEM', 'Chim', '鳥', 'とり', 'tori', 'ĐIỂU', 'Con chim', 'Đếm bằng 〜羽 (いちわ).'],
      ['ITEM', 'Cá', '魚', 'さかな', 'sakana', 'NGƯ', 'Con cá', 'Đếm bằng 〜匹.'],
      ['ITEM', 'Côn trùng', '虫', 'むし', 'mushi', 'TRÙNG', 'Côn trùng / sâu bọ', 'Đếm bằng 〜匹.'],
      ['ITEM', 'Cây', '木', 'き', 'ki', 'MỘC', 'Cây cối', 'Đếm bằng 〜本 (いっぽん).'],
      ['ITEM', 'Hoa', '花', 'はな', 'hana', 'HOA', 'Hoa', '桜 (hoa anh đào).'],
      ['ITEM', 'Rau củ', '野菜', 'やさい', 'yasai', 'DÃ THÁI', 'Rau củ', 'Rau nói chung.'],
      ['ITEM', 'Trái cây', '果物', 'くだもの', 'kudamono', 'QUẢ VẬT', 'Trái cây', 'りんご (táo), みかん (quýt).'],
    ],
  },
];

async function main() {
  let lessonsAdded = 0;
  let contentsAdded = 0;

  for (const seed of ALL_TABLES_SEED) {
    const topic = await queryOne<IdRow>(`SELECT id FROM learning_topics WHERE slug = ?`, [seed.topicSlug]);
    if (!topic) continue;

    let lesson = await queryOne<IdRow>(
      `SELECT id FROM learning_lessons WHERE topic_id = ? AND lesson_order = 1`,
      [topic.id]
    );
    if (!lesson) {
      const res = await executeSql(
        `INSERT INTO learning_lessons (topic_id, title, japanese_title, description, lesson_order, difficulty, estimated_duration, status, source_status)
         VALUES (?, ?, ?, ?, 1, ?, 10, 'ACTIVE', 'VERIFIED')`,
        [topic.id, seed.title, seed.japaneseTitle, seed.description, seed.difficulty]
      );
      lesson = { id: res.insertId } as IdRow;
      lessonsAdded++;
    }

    const existingCount = await queryOne<RowDataPacket & { cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM learning_contents WHERE lesson_id = ?`,
      [lesson.id]
    );
    if ((existingCount?.cnt ?? 0) === 0) {
      for (let i = 0; i < seed.rows.length; i++) {
        const r = seed.rows[i]!;
        await executeSql(
          `INSERT INTO learning_contents (lesson_id, content_type, title, japanese_text, reading, romaji, han_viet, vietnamese_meaning, explanation, display_order, source_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED')`,
          [lesson.id, r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], i + 1]
        );
        contentsAdded++;
      }
    }
  }

  console.log(`✅ Expanded all 17 categories tables: +${lessonsAdded} lessons, +${contentsAdded} verified table rows.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Expand tables seed failed:', err);
  process.exit(1);
});
