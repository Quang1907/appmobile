import type { RowDataPacket } from 'mysql2';
import { executeSql, queryOne, queryRows } from './pool.js';

type IdRow = RowDataPacket & { id: number };
type CntRow = RowDataPacket & { cnt: number };

interface FullTopicLesson {
  topicSlug: string;
  title: string;
  japaneseTitle: string;
  description: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  rows: Array<['ITEM' | 'EXCEPTION' | 'RULE', string, string, string, string, string, string, string]>;
  examples: Array<[string, string, string, string, string]>;
  exercises: Array<[string, string[], string, string]>;
}

const REMAINING_TOPICS_SEED: FullTopicLesson[] = [
  {
    topicSlug: 'numbers-0-10',
    title: 'Số từ 0 đến 10 & Cách đọc kép',
    japaneseTitle: '0から10までの数字',
    description: 'Nắm chắc 11 con số nền tảng và lý do 4, 7, 9 có 2 cách đọc.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', '0', '0 / 零', 'ゼロ・れい', 'zero / rei', 'LINH', 'Số 0', 'ゼロ dùng trong giao tiếp, số điện thoại.'],
      ['ITEM', '1', '1 / 一', 'いち', 'ichi', 'NHẤT', 'Một', 'Số nền tảng.'],
      ['ITEM', '2', '2 / 二', 'に', 'ni', 'NHỊ', 'Hai', 'Số nền tảng.'],
      ['ITEM', '3', '3 / 三', 'さん', 'san', 'TAM', 'Ba', 'Số nền tảng.'],
      ['EXCEPTION', '4', '4 / 四', 'よん・し', 'yon / shi', 'TỨ', 'Bốn', '⚠️ よん phổ biến hơn để tránh âm し (tử).'],
      ['ITEM', '5', '5 / 五', 'ご', 'go', 'NGŨ', 'Năm', 'Số nền tảng.'],
      ['ITEM', '6', '6 / 六', 'ろく', 'roku', 'LỤC', 'Sáu', 'Số nền tảng.'],
      ['EXCEPTION', '7', '7 / 七', 'なな・しち', 'nana / shichi', 'THẤT', 'Bảy', '⚠️ なな tránh nhầm âm với いち.'],
      ['ITEM', '8', '8 / 八', 'はち', 'hachi', 'BÁT', 'Tám', 'Số nền tảng.'],
      ['EXCEPTION', '9', '9 / 九', 'きゅう・く', 'kyuu / ku', 'CỬU', 'Chín', '⚠️ く dùng trong 9時 (くじ), 9月 (くがつ).'],
      ['ITEM', '10', '10 / 十', 'じゅう', 'juu', 'THẬP', 'Mười', 'Số nền tảng.'],
    ],
    examples: [
      ['電話番号はゼロ九ゼロです。', 'でんわばんごうはゼロきゅうゼロです。', 'Denwa bangou wa zero kyuu zero desu.', 'Số điện thoại bắt đầu bằng 090.', 'Số 0 trong số điện thoại đọc là ゼロ.'],
    ],
    exercises: [
      ['Số 4 trong tiếng Nhật thường đọc là gì để tránh đồng âm với 死 (tử)?', ['し', 'よん', 'よっ', 'しい'], 'よん', 'よん được dùng phổ biến hơn し.'],
    ],
  },
  {
    topicSlug: 'numbers-11-99',
    title: 'Ghép số từ 11 đến 99',
    japaneseTitle: '11から99までの数字',
    description: 'Quy tắc ghép hàng chục (十) + hàng đơn vị chuẩn xác.',
    difficulty: 'EASY',
    rows: [
      ['RULE', '11', '11 / 十一', 'じゅういち', 'juu-ichi', 'THẬP NHẤT', 'Mười một', '十 (10) + 一 (1).'],
      ['ITEM', '14', '14 / 十四', 'じゅうよん', 'juu-yon', 'THẬP TỨ', 'Mười bốn', 'Đọc よん phổ biến hơn し.'],
      ['ITEM', '20', '20 / 二十', 'にじゅう', 'ni-juu', 'NHỊ THẬP', 'Hai mươi', '二 (2) + 十 (10).'],
      ['ITEM', '45', '45 / 四十五', 'よんじゅうご', 'yonjuu-go', 'TỨ THẬP NGŨ', 'Bốn mươi lăm', 'Đọc よんじゅう (không đọc しじゅう).'],
      ['ITEM', '78', '78 / 七十八', 'ななじゅうはち', 'nanajuu-hachi', 'THẤT THẬP BÁT', 'Bảy mươi tám', 'Đọc ななじゅう phổ biến hơn しちじゅう.'],
      ['ITEM', '99', '99 / 九十九', 'きゅうじゅうきゅう', 'kyuujuu-kyuu', 'CỬU THẬP CỬU', 'Chín mươi chín', 'Đọc きゅうじゅうきゅう.'],
    ],
    examples: [
      ['この本は九十九ページあります。', 'このほんはきゅうじゅうきゅうページあります。', 'Kono hon wa kyuujuu-kyuu peeji arimasu.', 'Cuốn sách này có 99 trang.', 'Số 99 đọc là きゅうじゅうきゅう.'],
    ],
    exercises: [
      ['Số 45 đọc chuẩn là gì?', ['しじゅうご', 'よんじゅうご', 'よじゅうご', 'しちじゅうご'], 'よんじゅうご', '40 luôn đọc là よんじゅう.'],
    ],
  },
  {
    topicSlug: 'numbers-ordinal',
    title: 'Số thứ tự (〜番目・第〜)',
    japaneseTitle: '序数（〜番目・第〜）',
    description: 'Cách nói thứ nhất, thứ hai, vị trí xếp hạng trong tiếng Nhật.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Thứ nhất', '一番目 / 第一', 'いちばんめ / だいいち', 'ichibanme / dai-ichi', 'NHẤT PHIÊN MỤC', 'Thứ nhất', '一番目 dùng trong đời sống; 第一 trang trọng.'],
      ['ITEM', 'Thứ hai', '二番目 / 第二', 'にばんめ / だいに', 'nibanme / dai-ni', 'NHỊ PHIÊN MỤC', 'Thứ hai', 'Dùng chỉ thứ tự lần lượt.'],
      ['ITEM', 'Thứ ba', '三番目 / 第三', 'さんばんめ / だいさん', 'sanbanme / dai-san', 'TAM PHIÊN MỤC', 'Thứ ba', 'Ví dụ: 三番目の駅 (ga thứ 3).'],
      ['ITEM', 'Hạng nhất', '一位', 'いちい', 'ichii', 'NHẤT VỊ', 'Hạng nhất / Giải nhất', 'Dùng cho bảng xếp hạng.'],
    ],
    examples: [
      ['右から二番目の人が田中さんです。', 'みぎからにばんめのひとがたなかさんです。', 'Migi kara nibanme no hito ga Tanaka-san desu.', 'Người thứ 2 từ bên phải sang là anh Tanaka.', 'N + 番目の + N.'],
    ],
    exercises: [
      ['"Người thứ hai" nói thế nào?', ['二番目の人', '二人の番', '第二人', '二目の人'], '二番目の人', 'Dùng 〜番目の + Danh từ.'],
    ],
  },
  {
    topicSlug: 'numbers-quantity',
    title: 'Đếm số lượng chung (ひとつ〜とお)',
    japaneseTitle: '数量の数え方（ひとつ〜とお）',
    description: 'Bộ số đếm thuần Nhật (âm Kun) dùng được cho hầu hết đồ vật từ 1 đến 10.',
    difficulty: 'EASY',
    rows: [
      ['EXCEPTION', '1 cái', '一つ', 'ひとつ', 'hitotsu', 'NHẤT', '1 cái', 'Âm Kun thuần Nhật.'],
      ['EXCEPTION', '2 cái', '二つ', 'ふたつ', 'futatsu', 'NHỊ', '2 cái', 'Âm Kun thuần Nhật.'],
      ['EXCEPTION', '3 cái', '三つ', 'みっつ', 'mittsu', 'TAM', '3 cái', 'Chú ý xúc âm っ.'],
      ['EXCEPTION', '4 cái', '四つ', 'よっつ', 'yottsu', 'TỨ', '4 cái', 'Chú ý xúc âm っ.'],
      ['EXCEPTION', '5 cái', '五つ', 'いつつ', 'itsutsu', 'NGŨ', '5 cái', 'Không có xúc âm.'],
      ['EXCEPTION', '6 cái', '六つ', 'むっつ', 'muttsu', 'LỤC', '6 cái', 'Chú ý xúc âm っ.'],
      ['EXCEPTION', '7 cái', '七つ', 'ななつ', 'nanatsu', 'THẤT', '7 cái', 'Không có xúc âm.'],
      ['EXCEPTION', '8 cái', '八つ', 'やっつ', 'yattsu', 'BÁT', '8 cái', 'Chú ý xúc âm っ.'],
      ['EXCEPTION', '9 cái', '九つ', 'ここのつ', 'kokonotsu', 'CỬU', '9 cái', 'Đọc ここのつ.'],
      ['EXCEPTION', '10 cái', '十', 'とお', 'too', 'THẬP', '10 cái', '⚠️ Không có つ ở cuối!'],
    ],
    examples: [
      ['りんごを三つください。', 'りんごをみっつください。', 'Ringo o mittsu kudasai.', 'Cho tôi 3 quả táo.', 'Số lượng đứng trước động từ.'],
    ],
    exercises: [
      ['Cách đọc của 「十」 (10 cái) theo âm Kun là gì?', ['とおつ', 'とお', 'じゅうつ', 'とっつ'], 'とお', '10 cái đọc là とお, không thêm つ.'],
    ],
  },
  {
    topicSlug: 'numbers-hundreds',
    title: 'Biến âm hàng trăm (百)',
    japaneseTitle: '百の変音',
    description: 'Phân biệt ひゃく, びゃく (300) và ぴゃく (600, 800).',
    difficulty: 'MEDIUM',
    rows: [
      ['ITEM', '100', '百', 'ひゃく', 'hyaku', 'BÁCH', '100', 'Không thêm いち.'],
      ['EXCEPTION', '300', '三百', 'さんびゃく', 'sanbyaku', 'TAM BÁCH', '300', '⚠️ Biến âm びゃく.'],
      ['EXCEPTION', '600', '六百', 'ろっぴゃく', 'roppyaku', 'LỤC BÁCH', '600', '⚠️ Biến âm っぴゃく.'],
      ['EXCEPTION', '800', '八百', 'はっぴゃく', 'happyaku', 'BÁT BÁCH', '800', '⚠️ Biến âm っぴゃく.'],
    ],
    examples: [
      ['このパンは三百円です。', 'このパンはさんびゃくえんです。', 'Kono pan wa sanbyaku-en desu.', 'Ổ bánh mì này giá 300 yên.', '300 đọc là さんびゃく.'],
    ],
    exercises: [
      ['600 đọc chuẩn là gì?', ['ろくひゃく', 'ろくびゃく', 'ろっぴゃく', 'ろっびゃく'], 'ろっぴゃく', '600 biến âm thành ろっぴゃく.'],
    ],
  },
  {
    topicSlug: 'numbers-thousands',
    title: 'Biến âm hàng nghìn (千) & Vạn (万)',
    japaneseTitle: '千・万の読み方',
    description: 'Ngoại lệ 3000 (さんぜん), 8000 (はっせん) và cách quy đổi đơn vị 万 (10.000).',
    difficulty: 'MEDIUM',
    rows: [
      ['ITEM', '1.000', '千', 'せん', 'sen', 'THIÊN', '1.000', 'Đọc せん.'],
      ['EXCEPTION', '3.000', '三千', 'さんぜん', 'sanzen', 'TAM THIÊN', '3.000', '⚠️ Biến âm ぜん.'],
      ['EXCEPTION', '8.000', '八千', 'はっせん', 'hassen', 'BÁT THIÊN', '8.000', '⚠️ Biến âm っせん.'],
      ['RULE', '10.000', '一万', 'いちまん', 'ichiman', 'NHẤT VẠN', '10.000 (1 vạn)', '⚠️ Luôn có いち trước 万.'],
    ],
    examples: [
      ['靴は八千円でした。', 'くつははっせんでした。', 'Kutsu wa hassen-en deshita.', 'Đôi giày giá 8.000 yên.', '8.000 đọc là はっせん.'],
    ],
    exercises: [
      ['3.000 đọc chuẩn là gì?', ['さんせん', 'さんぜん', 'さっせん', 'みせん'], 'さんぜん', '3.000 biến âm thành さんぜん.'],
    ],
  },
  {
    topicSlug: 'numbers-special',
    title: 'Cách đọc số đặc biệt trong giao tiếp',
    japaneseTitle: '特殊な数字の読み方',
    description: 'Khi nào dùng よん/し, なな/しち, きゅう/く, ゼロ/れい.',
    difficulty: 'MEDIUM',
    rows: [
      ['RULE', '4: よん vs し', '四', 'よん / し', 'yon / shi', 'TỨ', 'Số 4', '4月 đọc しがつ, nhưng 4時 đọc よじ, 4人 đọc よにん.'],
      ['RULE', '7: なな vs しち', '七', 'なな / しち', 'nana / shichi', 'THẤT', 'Số 7', '7月 đọc しちがつ, 7時 đọc しちじ, 7人 đọc ななにん.'],
      ['RULE', '9: きゅう vs く', '九', 'きゅう / く', 'kyuu / ku', 'CỬU', 'Số 9', '9月 đọc くがつ, 9時 đọc くじ, 9分 đọc きゅうふん.'],
    ],
    examples: [
      ['九月九日の九時に会いましょう。', 'くがつここのかのくじにあいましょう。', 'Kugatsu kokonoka no kuji ni aimashou.', 'Hãy gặp nhau lúc 9 giờ ngày 9 tháng 9.', 'Cả 3 vị trí đều có cách đọc đặc biệt!'],
    ],
    exercises: [
      ['Tháng 4 đọc là gì?', ['よんがつ', 'よがつ', 'しがつ', 'よっがつ'], 'しがつ', '4月 là ngoại lệ đọc しがつ.'],
    ],
  },
  {
    topicSlug: 'time-seconds',
    title: 'Cách đọc Giây (〜秒)',
    japaneseTitle: '秒の読み方（〜秒）',
    description: 'Đơn vị giây (びょう) không có biến âm phức tạp.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', '1 giây', '1秒', 'いちびょう', 'ichi-byou', 'NHẤT MIỂU', '1 giây', 'Không biến âm.'],
      ['ITEM', '10 giây', '10秒', 'じゅうびょう', 'juu-byou', 'THẬP MIỂU', '10 giây', 'Đọc chuẩn.'],
      ['ITEM', '30 giây', '30秒', 'さんじゅうびょう', 'sanjuu-byou', 'TAM THẬP MIỂU', '30 giây', 'Đọc chuẩn.'],
      ['ITEM', 'Mấy giây?', '何秒', 'なんびょう', 'nan-byou', 'HÀ MIỂU', 'Mấy giây?', 'Hỏi thời gian ngắn.'],
    ],
    examples: [
      ['百メートルを十二秒で走りました。', 'ひゃくメートルをじゅうにびょうではしりました。', 'Hyaku meetoru o juuni-byou de hashirimashita.', 'Tôi đã chạy 100 mét trong 12 giây.', 'Dùng trợ từ で chỉ thời lượng hoàn thành.'],
    ],
    exercises: [
      ['"10 giây" đọc là gì?', ['じゅっぴょう', 'じゅうびょう', 'とうびょう', 'じっびょう'], 'じゅうびょう', '〜秒 không biến âm xúc âm.'],
    ],
  },
  {
    topicSlug: 'time-of-day',
    title: 'Các buổi trong ngày (朝・昼・夕方・夜)',
    japaneseTitle: '一日の時間帯',
    description: 'Phân biệt 午前 (AM), 午後 (PM) và 5 khung giờ trong ngày.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Sáng (AM)', '午前', 'ごぜん', 'gozen', 'NGỌ TIỀN', 'Buổi sáng (trước 12h trưa)', 'Đặt trước số giờ: 午前八時.'],
      ['ITEM', 'Chiều (PM)', '午後', 'ごご', 'gogo', 'NGỌ HẬU', 'Buổi chiều (sau 12h trưa)', 'Đặt trước số giờ: 午後三時.'],
      ['ITEM', 'Sáng sớm', '朝', 'あさ', 'asa', 'TRIÊU', 'Buổi sáng', '朝ごはん (bữa sáng).'],
      ['ITEM', 'Buổi trưa', '昼', 'ひる', 'hiru', 'TRÚ', 'Buổi trưa / Ban ngày', '昼休み (giờ nghỉ trưa).'],
      ['ITEM', 'Chiều tà', '夕方', 'ゆうがた', 'yuugata', 'TỊCH PHƯƠNG', 'Chiều tối (khoảng 16h–18h)', 'Lúc mặt trời lặn.'],
      ['ITEM', 'Buổi tối / Đêm', '夜', 'よる', 'yoru', 'DẠ', 'Buổi tối / Ban đêm', '夜遅く (tối muộn).'],
    ],
    examples: [
      ['午前九時から午後五時まで働きます。', 'ごぜんくじからごごごじまではたらきます。', 'Gozen kuji kara gogo goji made hatarakimasu.', 'Tôi làm việc từ 9 giờ sáng đến 5 giờ chiều.', '午前/午後 đứng trước giờ.'],
    ],
    exercises: [
      ['「午後」 có nghĩa là gì?', ['Buổi sáng (AM)', 'Buổi chiều (PM)', 'Nửa đêm', 'Chiều tà'], 'Buổi chiều (PM)', '午後 = Ngọ Hậu (sau 12 giờ trưa).'],
    ],
  },
  {
    topicSlug: 'time-tense-words',
    title: 'Quá khứ, Hiện tại, Tương lai',
    japaneseTitle: '過去・現在・未来',
    description: 'Các trạng từ chỉ mốc thời gian: 昔, さっき, 今, これから, 将来.',
    difficulty: 'MEDIUM',
    rows: [
      ['ITEM', 'Ngày xưa', '昔', 'むかし', 'mukashi', 'TÍCH', 'Ngày xưa', 'Chỉ quá khứ xa.'],
      ['ITEM', 'Vừa nãy', 'さっき', 'さっき', 'sakki', '—', 'Vừa mới lúc nãy', 'Dùng trong văn nói.'],
      ['ITEM', 'Bây giờ', '今', 'いま', 'ima', 'KIM', 'Bây giờ / Hiện tại', 'Mốc hiện tại.'],
      ['ITEM', 'Từ bây giờ', 'これから', 'これから', 'korekara', '—', 'Từ bây giờ trở đi', 'Chỉ tương lai gần.'],
      ['ITEM', 'Tương lai', '将来', 'しょうらい', 'shourai', 'TƯƠNG LAI', 'Tương lai', 'Chỉ tương lai xa (nghề nghiệp, ước mơ).'],
    ],
    examples: [
      ['将来の夢は医者になることです。', 'しょうらいのゆめはいしゃになることです。', 'Shourai no yume wa isha ni naru koto desu.', 'Ước mơ tương lai là trở thành bác sĩ.', '将来 chỉ tương lai cá nhân.'],
    ],
    exercises: [
      ['Từ nào có nghĩa là "vừa mới lúc nãy"?', ['昔', 'さっき', 'これから', '将来'], 'さっき', 'さっき = vừa nãy.'],
    ],
  },
  {
    topicSlug: 'time-duration',
    title: 'Khoảng thời gian & Thời lượng (〜時間・〜分間)',
    japaneseTitle: '時間量の表現',
    description: 'Phân biệt mốc thời gian (4時 = lúc 4h) với thời lượng (4時間 = trong 4 tiếng).',
    difficulty: 'EASY',
    rows: [
      ['RULE', '1 tiếng đồng hồ', '1時間', 'いちじかん', 'ichijikan', 'NHẤT THỜI GIAN', '1 tiếng đồng hồ', 'Thêm 間 vào sau 時.'],
      ['EXCEPTION', '4 tiếng đồng hồ', '4時間', 'よじかん', 'yojikan', 'TỨ THỜI GIAN', '4 tiếng đồng hồ', '⚠️ Giữ ngoại lệ よじ + かん.'],
      ['ITEM', '1 tiếng rưỡi', '1時間半', 'いちじかんはん', 'ichijikan-han', 'NHẤT THỜI GIAN BÁN', '1 tiếng rưỡi', '半 (はん) = rưỡi.'],
      ['ITEM', 'Bao lâu?', 'どのくらい', 'どのくらい', 'donokurai', '—', 'Mất bao lâu?', 'Dùng hỏi khoảng thời gian.'],
    ],
    examples: [
      ['毎日二時間日本語を勉強します。', 'まいにちにじかんにほんごをべんきょうします。', 'Mainichi nijikan nihongo o benkyou shimasu.', 'Mỗi ngày tôi học tiếng Nhật 2 tiếng.', 'Thời lượng không cần trợ từ に.'],
    ],
    exercises: [
      ['"4 tiếng đồng hồ" đọc là gì?', ['よんじかん', 'よじかん', 'しじかん', 'よっじかん'], 'よじかん', '4時間 giữ nguyên ngoại lệ よじ.'],
    ],
  },
  {
    topicSlug: 'dates-years',
    title: 'Cách đọc Năm (〜年) & Niên hiệu Nhật',
    japaneseTitle: '年と元号',
    description: 'Đọc năm dương lịch và 3 niên hiệu hiện đại: 昭和, 平成, 令和.',
    difficulty: 'MEDIUM',
    rows: [
      ['ITEM', 'Năm 2026', '2026年', 'にせんにじゅうろくねん', 'nisen-nijuuroku-nen', 'NIÊN', 'Năm 2026', 'Đọc số + ねん.'],
      ['EXCEPTION', '4 năm', '4年', 'よねん', 'yonen', 'TỨ NIÊN', '4 năm', '⚠️ Bỏ ん của よん → よねん.'],
      ['ITEM', 'Niên hiệu Reiwa', '令和', 'れいわ', 'Reiwa', 'LỆNH HÒA', 'Niên hiệu hiện tại (từ 2019)', '令和元年 = 2019.'],
      ['ITEM', 'Niên hiệu Heisei', '平成', 'へいせい', 'Heisei', 'BÌNH THÀNH', 'Niên hiệu 1989–2019', 'Thường gặp trên giấy tờ Nhật.'],
    ],
    examples: [
      ['私は二〇〇〇年に生まれました。', 'わたしはにせんねんにうまれました。', 'Watashi wa nisen-nen ni umaremashita.', 'Tôi sinh năm 2000.', 'Mốc năm đi với trợ từ に.'],
    ],
    exercises: [
      ['"4 năm" đọc chuẩn là gì?', ['よんねん', 'よねん', 'しねん', 'よっねん'], 'よねん', '4年 là ngoại lệ đọc よねん.'],
    ],
  },
  {
    topicSlug: 'dates-relative',
    title: 'Ngày tương đối (一昨日・昨日・今日・明日・明後日)',
    japaneseTitle: '相対的な日付',
    description: '5 từ chỉ ngày tương đối đọc theo âm đặc biệt (jukujikun).',
    difficulty: 'EASY',
    rows: [
      ['EXCEPTION', 'Hôm kia', '一昨日', 'おととい', 'ototoi', 'NHẤT TẠC NHẬT', 'Hôm kia (2 ngày trước)', '⚠️ Đọc đặc biệt おととい.'],
      ['EXCEPTION', 'Hôm qua', '昨日', 'きのう', 'kinou', 'TẠC NHẬT', 'Hôm qua', '⚠️ Đọc đặc biệt きのう.'],
      ['EXCEPTION', 'Hôm nay', '今日', 'きょう', 'kyou', 'KIM NHẬT', 'Hôm nay', '⚠️ Đọc đặc biệt きょう.'],
      ['EXCEPTION', 'Ngày mai', '明日', 'あした', 'ashita', 'MINH NHẬT', 'Ngày mai', '⚠️ Đọc đặc biệt あした (trang trọng: あす).'],
      ['EXCEPTION', 'Ngày kia', '明後日', 'あさって', 'asatte', 'MINH HẬU NHẬT', 'Ngày kia (2 ngày tới)', '⚠️ Đọc đặc biệt あさって.'],
    ],
    examples: [
      ['明後日、友達と京都へ行きます。', 'あさって、ともだちときょうとへいきます。', 'Asatte, tomodachi to Kyouto e ikimasu.', 'Ngày kia tôi đi Kyoto cùng bạn.', '明後日 đọc là あさって.'],
    ],
    exercises: [
      ['「明後日」 đọc là gì?', ['きのう', 'おととい', 'あした', 'あさって'], 'あさって', '明後日 = ngày kia (あさって).'],
    ],
  },
  {
    topicSlug: 'dates-holidays',
    title: 'Các ngày lễ lớn ở Nhật Bản',
    japaneseTitle: '日本の祝日・行事',
    description: 'Tết Dương lịch (お正月), Tuần lễ Vàng (GW), lễ Obon.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Tết Nhật', 'お正月', 'おしょうがつ', 'oshougatsu', 'CHÍNH NGUYỆT', 'Tết Dương lịch (1/1)', 'Kỳ nghỉ quan trọng nhất năm của Nhật.'],
      ['ITEM', 'Tuần lễ Vàng', 'ゴールデンウィーク', 'ゴールデンウィーク', 'Gooruden Wiiku', '—', 'Tuần lễ Vàng (cuối tháng 4 – đầu tháng 5)', 'Viết tắt là GW.'],
      ['ITEM', 'Lễ Obon', 'お盆', 'おぼん', 'obon', 'BỒN', 'Lễ Vu Lan Nhật (giữa tháng 8)', 'Dịp về quê thăm tổ tiên.'],
      ['ITEM', 'Ngày lễ quốc gia', '祝日', 'しゅくじつ', 'shukujitsu', 'CHÚC NHẬT', 'Ngày lễ đỏ trên lịch', 'Ngày nghỉ toàn quốc.'],
    ],
    examples: [
      ['お正月に家族と初詣に行きます。', 'おしょうがつにかぞくとはつもうでにいきます。', 'Oshougatsu ni kazoku to hatsumoude ni ikimasu.', 'Dịp Tết tôi cùng gia đình đi lễ chùa đầu năm.', '初詣 = đi lễ đầu năm.'],
    ],
    exercises: [
      ['Ngày lễ quốc gia (ngày đỏ trên lịch) trong tiếng Nhật là gì?', ['平日', '祝日', '月末', '週末'], '祝日', '祝日 (しゅくじつ) = ngày lễ quốc gia.'],
    ],
  },
  {
    topicSlug: 'weekdays-work-rest',
    title: 'Ngày thường, Cuối tuần & Ngày nghỉ',
    japaneseTitle: '平日・週末・休日',
    description: 'Phân biệt 平日, 週末, 休日, 連休 trong lịch làm việc.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Ngày thường', '平日', 'へいじつ', 'heijitsu', 'BÌNH NHẬT', 'Ngày làm việc (Thứ 2 – Thứ 6)', 'Đối lập với 休日.'],
      ['ITEM', 'Cuối tuần', '週末', 'しゅうまつ', 'shuumatsu', 'CHU MẠT', 'Cuối tuần (Thứ 7, Chủ Nhật)', '週末の予定 (kế hoạch cuối tuần).'],
      ['ITEM', 'Ngày nghỉ', '休日', 'きゅうじつ', 'kyuujitsu', 'HƯU NHẬT', 'Ngày nghỉ', 'Bao gồm cuối tuần và ngày lễ.'],
      ['ITEM', 'Kỳ nghỉ liên tiếp', '連休', 'れんきゅう', 'renkyuu', 'LIÊN HƯU', 'Nghỉ lễ dài ngày (3 ngày trở lên)', '三連休 = nghỉ 3 ngày liên tiếp.'],
    ],
    examples: [
      ['平日は会社で働いて、週末は休みます。', 'へいじつはかいしゃではたらいて、しゅうまつはやすみます。', 'Heijitsu wa kaisha de hataraite, shuumatsu wa yasumimasu.', 'Ngày thường tôi làm ở công ty, cuối tuần nghỉ ngơi.', '平日 vs 週末.'],
    ],
    exercises: [
      ['「平日」 chỉ những ngày nào?', ['Thứ 7 & Chủ Nhật', 'Thứ 2 đến Thứ 6', 'Ngày lễ Tết', 'Ngày nghỉ phép'], 'Thứ 2 đến Thứ 6', '平日 = ngày thường/ngày làm việc.'],
    ],
  },
  {
    topicSlug: 'calendar-months-years',
    title: 'Đếm số tháng (〜か月) & Số năm',
    japaneseTitle: 'か月の数え方',
    description: 'Chú ý biến âm いっかげつ (1 tháng), ろっかげつ (6 tháng), じゅっかげつ (10 tháng).',
    difficulty: 'MEDIUM',
    rows: [
      ['EXCEPTION', '1 tháng', '一か月', 'いっかげつ', 'ikkagetsu', 'NHẤT CÁ NGUYỆT', '1 tháng (thời lượng)', '⚠️ Biến âm xúc âm いっかげつ.'],
      ['ITEM', '3 tháng', '三か月', 'さんかげつ', 'sankagetsu', 'TAM CÁ NGUYỆT', '3 tháng', 'Đọc chuẩn.'],
      ['EXCEPTION', '6 tháng', '六か月', 'ろっかげつ', 'rokkagetsu', 'LỤC CÁ NGUYỆT', '6 tháng (nửa năm = 半年)', '⚠️ Biến âm ろっかげつ.'],
      ['ITEM', 'Nửa năm', '半年', 'はんとし', 'hantoshi', 'BÁN NIÊN', 'Nửa năm (6 tháng)', 'Rất thông dụng trong giao tiếp.'],
    ],
    examples: [
      ['日本へ来てから三か月になります。', 'にほんへきてからさんかげつになります。', 'Nihon e kite kara sankagetsu ni narimasu.', 'Từ khi đến Nhật đã được 3 tháng.', '〜か月 chỉ khoảng thời gian.'],
    ],
    exercises: [
      ['"1 tháng" (thời lượng) đọc đúng là gì?', ['いちがつ', 'いっかげつ', 'いちかげつ', 'ひとつき'], 'いっかげつ', '1か月 đọc biến âm là いっかげつ.'],
    ],
  },
  {
    topicSlug: 'calendar-solar-lunar',
    title: 'Tây lịch (西暦), Niên hiệu (和暦) & Âm lịch (旧暦)',
    japaneseTitle: '西暦・和暦・旧暦',
    description: 'Hiểu 3 hệ thống lịch thường gặp tại Nhật Bản.',
    difficulty: 'MEDIUM',
    rows: [
      ['ITEM', 'Dương lịch / Tây lịch', '西暦', 'せいれき', 'seireki', 'TÂY LỊCH', 'Lịch Dương (2026...)', 'Dùng quốc tế.'],
      ['ITEM', 'Lịch niên hiệu Nhật', '和暦', 'われき', 'wareki', 'HÒA LỊCH', 'Lịch theo đời Thiên hoàng (令和8年)', 'Dùng nhiều trong giấy tờ hành chính Nhật.'],
      ['ITEM', 'Âm lịch', '旧暦', 'きゅうれき', 'kyuureki', 'CỰU LỊCH', 'Âm lịch', 'Nhật Bản đã chuyển sang Dương lịch từ thời Minh Trị.'],
    ],
    examples: [
      ['申込書に西暦で生年月日を書いてください。', 'もうしこみしょにせいれきでせいねんがっぴをかいてください。', 'Moushikomisho ni seireki de seinengappi o kaite kudasai.', 'Hãy viết ngày sinh theo Dương lịch vào đơn đăng ký.', '西暦 = Tây lịch.'],
    ],
    exercises: [
      ['「和暦」 là loại lịch nào?', ['Dương lịch quốc tế', 'Lịch theo niên hiệu Nhật Bản', 'Âm lịch', 'Lịch tuần'], 'Lịch theo niên hiệu Nhật Bản', '和暦 (われき) dùng 令和, 平成, 昭和.'],
    ],
  },
  {
    topicSlug: 'age-groups',
    title: 'Các nhóm độ tuổi trong xã hội',
    japaneseTitle: '世代・年齢層',
    description: 'Từ vựng phân loại độ tuổi từ trẻ sơ sinh đến người cao tuổi.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Em bé', '赤ちゃん', 'あかちゃん', 'akachan', 'XÍCH', 'Trẻ sơ sinh / Em bé', 'Cách gọi thân mật.'],
      ['ITEM', 'Trẻ em', '子供', 'こども', 'kodomo', 'TỬ CUNG', 'Trẻ em / Con cái', 'Dưới tuổi thiếu niên.'],
      ['ITEM', 'Thanh niên / Tuổi trẻ', '若者', 'わかもの', 'wakamono', 'NHƯỢC GIẢ', 'Người trẻ / Thanh niên', 'Nhóm 15–30 tuổi.'],
      ['ITEM', 'Trung niên', '中年', 'ちゅうねん', 'chuunen', 'TRUNG NIÊN', 'Tuổi trung niên', 'Khoảng 40–60 tuổi.'],
      ['ITEM', 'Người cao tuổi', '高齢者 / お年寄り', 'こうれいしゃ / おとしより', 'koureisha / otoshiyori', 'CAO LINH GIẢ', 'Người cao tuổi', '高齢者 trang trọng hơn お年寄り.'],
    ],
    examples: [
      ['日本は高齢者が増えています。', 'にほんはこうれいしゃがふえています。', 'Nihon wa koureisha ga fuete imasu.', 'Nhật Bản đang có số người cao tuổi tăng lên.', '高齢者 = người cao tuổi.'],
    ],
    exercises: [
      ['Từ nào chỉ "người cao tuổi"?', ['若者', '中年', '高齢者', '赤ちゃん'], '高齢者', '高齢者 (こうれいしゃ) = người cao tuổi.'],
    ],
  },
  {
    topicSlug: 'money-payment-discount',
    title: 'Thanh toán & Giảm giá khi mua sắm',
    japaneseTitle: '支払い・割引',
    description: 'Từ vựng thiết yếu tại quầy thu ngân siêu thị, combini.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Thanh toán', 'お会計', 'おかいけい', 'okaikei', 'HỘI KẾ', 'Tính tiền / Thanh toán', 'お会計をお願いします (Cho tôi tính tiền).'],
      ['ITEM', 'Tiền mặt', '現金', 'げんきん', 'genkin', 'HIỆN KIM', 'Tiền mặt', '現金で払います.'],
      ['ITEM', 'Thẻ thanh toán', 'クレジットカード', 'クレジットカード', 'kurejitto kaado', '—', 'Thẻ tín dụng', 'カードは使えますか (Có dùng thẻ được không?).'],
      ['ITEM', 'Giảm nửa giá', '半額', 'はんがく', 'hangaku', 'BÁN NGẠCH', 'Giảm 50%', 'Rất hay thấy ở siêu thị Nhật buổi tối!'],
      ['ITEM', 'Đã gồm thuế', '税込', 'ぜいこみ', 'zeikomi', 'THUẾ', 'Giá đã bao gồm thuế', 'Đối lập: 税抜 (chưa gồm thuế).'],
    ],
    examples: [
      ['夕方になるとお弁当が半額になります。', 'ゆうがたになるとおべんとうがはんがくになります。', 'Yuugata ni naru to obentou ga hangaku ni narimasu.', 'Đến chiều tối cơm hộp sẽ được giảm nửa giá.', '半額 = giảm 50%.'],
    ],
    exercises: [
      ['「半額」 trên tem siêu thị Nhật nghĩa là gì?', ['Miễn thuế', 'Giảm 50%', 'Mua 1 tặng 1', 'Hết hàng'], 'Giảm 50%', '半 (nửa) + 額 (số tiền) = nửa giá.'],
    ],
  },
  {
    topicSlug: 'money-coins-bills',
    title: 'Tiền xu (小銭) & Tiền giấy (お札) Nhật Bản',
    japaneseTitle: '硬貨と紙幣',
    description: '6 mệnh giá tiền xu và 3 mệnh giá tiền giấy thông dụng của Nhật.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Tiền lẻ / Tiền xu', '小銭 / 硬貨', 'こぜに / こうか', 'kozeni / kouka', 'TIỂU TIỀN', 'Tiền lẻ / Tiền xu', 'Gồm 1, 5, 10, 50, 100, 500 yên.'],
      ['ITEM', 'Tiền giấy', 'お札 / 紙幣', 'おさつ / しへい', 'osatsu / shihei', 'CHỈ TỆ', 'Tiền giấy', 'Gồm 1.000, 5.000, 10.000 yên.'],
      ['ITEM', 'Đổi tiền lẻ', '両替', 'りょうがえ', 'ryougae', 'LƯỠNG THẾ', 'Đổi tiền (từ tiền lớn sang tiền lẻ)', '両替機 = máy đổi tiền.'],
    ],
    examples: [
      ['小銭が足りないので、千円札で払います。', 'こぜにがたりないので、せんえんさつではらいます。', 'Kozeni ga tarinai node, sen-en satsu de haraimasu.', 'Vì thiếu tiền lẻ nên tôi trả bằng tờ 1.000 yên.', '小銭 = tiền lẻ.'],
    ],
    exercises: [
      ['「お札」 có nghĩa là gì?', ['Tiền xu', 'Tiền giấy', 'Tiền thừa', 'Hóa đơn'], 'Tiền giấy', 'お札 (おさつ) = tờ tiền giấy.'],
    ],
  },
  {
    topicSlug: 'units-weight-volume',
    title: 'Đơn vị Khối lượng & Thể tích',
    japaneseTitle: '重さと体積の単位',
    description: 'g, kg, ml, L khi nấu ăn và đi siêu thị.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Gram', 'グラム (g)', 'ぐらむ', 'guramu', '—', 'Gram', '豚肉二百グラム (200g thịt heo).'],
      ['ITEM', 'Kilogram', 'キログラム (kg)', 'きろぐらむ', 'kiroguramu', '—', 'Kilogram', 'Thường nói tắt là キロ.'],
      ['ITEM', 'Mililit', 'ミリリットル (ml)', 'みりりっとる', 'miririttoru', '—', 'Mililit', '水五百ミリリットル (500ml nước).'],
      ['ITEM', 'Lít', 'リットル (L)', 'りっとる', 'rittoru', '—', 'Lít', '牛乳一リットル (1 lít sữa).'],
    ],
    examples: [
      ['毎日水を二リットル飲みます。', 'まいにちみずをにリットルのみます。', 'Mainichi mizu o ni rittoru nomimasu.', 'Mỗi ngày tôi uống 2 lít nước.', 'リットル = lít.'],
    ],
    exercises: [
      ['Đơn vị đo thể tích "lít" trong tiếng Nhật là gì?', ['グラム', 'メートル', 'リットル', 'センチ'], 'リットル', 'リットル = Lít.'],
    ],
  },
  {
    topicSlug: 'units-area-temp-speed',
    title: 'Diện tích (畳・㎡), Nhiệt độ (℃) & Tốc độ',
    japaneseTitle: '面積・温度・速度',
    description: 'Đơn vị chiếu Tatami (畳) đặc trưng khi thuê nhà ở Nhật.',
    difficulty: 'MEDIUM',
    rows: [
      ['ITEM', 'Chiếu Tatami', '〜畳', '〜じょう', '-jou', 'ĐIỆP', 'Đơn vị diện tích phòng (~1.62 m²)', '六畳の部屋 (phòng 6 chiếu ~10 m²).'],
      ['ITEM', 'Mét vuông', '平方メートル', 'へいほうメートル', 'heihou meetoru', 'BÌNH PHƯƠNG', 'Mét vuông (m²)', 'Đơn vị diện tích chuẩn.'],
      ['ITEM', 'Nhiệt độ', '〜度', '〜ど', '-do', 'ĐỘ', 'Độ C (℃)', '今日は三十度です (Hôm nay 30 độ).'],
      ['ITEM', 'Tốc độ', '時速〜キロ', 'じそく〜キロ', 'jisoku ~kiro', 'THỜI TỐC', 'Vận tốc ~ km/h', '時速六十キロ (60 km/h).'],
    ],
    examples: [
      ['私の部屋は六畳です。', 'わたしのへやはろくじょうです。', 'Watashi no heya wa rokujou desu.', 'Phòng của tôi rộng 6 chiếu tatami.', '畳 là đơn vị đo phòng phổ biến nhất ở Nhật.'],
    ],
    exercises: [
      ['Khi thuê nhà ở Nhật, 「六畳」 dùng để chỉ điều gì?', ['Tầng 6', 'Diện tích 6 chiếu tatami', 'Giá 6 vạn yên', '6 phút đi bộ'], 'Diện tích 6 chiếu tatami', '畳 (じょう) đo diện tích phòng.'],
    ],
  },
  {
    topicSlug: 'counters-general',
    title: 'Lượng từ đếm đồ vật nhỏ (〜個)',
    japaneseTitle: '個（こ）の数え方',
    description: 'Biến âm xúc âm っこ ở số 1, 6, 8, 10.',
    difficulty: 'EASY',
    rows: [
      ['EXCEPTION', '1 cái', '1個', 'いっこ', 'ikko', 'NHẤT CÁ', '1 cái (vật nhỏ, tròn)', '⚠️ Biến âm いっこ.'],
      ['ITEM', '2 cái', '2個', 'にこ', 'niko', 'NHỊ CÁ', '2 cái', 'Đọc chuẩn.'],
      ['EXCEPTION', '6 cái', '6個', 'ろっこ', 'rokko', 'LỤC CÁ', '6 cái', '⚠️ Biến âm ろっこ.'],
      ['EXCEPTION', '8 cái', '8個', 'はっこ', 'hakko', 'BÁT CÁ', '8 cái', '⚠️ Biến âm はっこ.'],
      ['EXCEPTION', '10 cái', '10個', 'じゅっこ', 'jukko', 'THẬP CÁ', '10 cái', '⚠️ Biến âm じゅっこ.'],
    ],
    examples: [
      ['卵を六個買いました。', 'たまごをろっこかいました。', 'Tamago o rokko kaimashita.', 'Tôi đã mua 6 quả trứng.', '6個 đọc là ろっこ.'],
    ],
    exercises: [
      ['「1個」 đọc chuẩn là gì?', ['いちこ', 'いっこ', 'ひとつこ', 'いっご'], 'いっこ', '1個 biến âm xúc âm thành いっこ.'],
    ],
  },
  {
    topicSlug: 'counters-flat-long',
    title: 'Lượng từ vật mỏng (〜枚) & vật dài (〜本)',
    japaneseTitle: '枚（まい）・本（ほん）',
    description: 'Phân biệt 〜枚 (không biến âm) và 〜本 (biến âm ぽん / ぼん).',
    difficulty: 'MEDIUM',
    rows: [
      ['ITEM', '1 tờ / chiếc', '1枚', 'いちまい', 'ichimai', 'NHẤT MAI', '1 tờ giấy, áo, đĩa', '〜枚 giữ nguyên まい ở mọi số.'],
      ['EXCEPTION', '1 cây/chai', '1本', 'いっぽん', 'ippon', 'NHẤT BỔN', '1 cây bút, chai nước, ô', '⚠️ Biến âm いっぽん.'],
      ['EXCEPTION', '3 cây/chai', '3本', 'さんぼん', 'sanbon', 'TAM BỔN', '3 cây/chai', '⚠️ Biến âm さんぼん.'],
      ['EXCEPTION', '6 cây/chai', '6本', 'ろっぽん', 'roppon', 'LỤC BỔN', '6 cây/chai', '⚠️ Biến âm ろっぽん.'],
    ],
    examples: [
      ['切手を二枚とペンを一本買いました。', 'きってをにまいとペンをいっぽんかいました。', 'Kitte o nimai to pen o ippon kaimashita.', 'Tôi đã mua 2 con tem và 1 cây bút.', 'Tem (mỏng) dùng 枚, bút (dài) dùng 本.'],
    ],
    exercises: [
      ['「3本」 đọc chuẩn là gì?', ['さんほん', 'さんぽん', 'さんぼん', 'みほん'], 'さんぼん', '3本 biến âm thành さんぼん.'],
    ],
  },
  {
    topicSlug: 'counters-animals',
    title: 'Lượng từ đếm động vật (〜匹・〜頭・〜羽)',
    japaneseTitle: '動物の助数詞',
    description: 'Động vật nhỏ dùng 匹, động vật lớn dùng 頭, chim & thỏ dùng 羽.',
    difficulty: 'MEDIUM',
    rows: [
      ['EXCEPTION', '1 con vật nhỏ', '1匹', 'いっぴき', 'ippiki', 'NHẤT THẤT', '1 con chó/mèo/cá/côn trùng', '⚠️ Biến âm いっぴき (3匹 さんびき).'],
      ['EXCEPTION', '1 con vật lớn', '1頭', 'いっとう', 'ittou', 'NHẤT ĐẦU', '1 con bò/ngựa/voi', '⚠️ Biến âm いっとう.'],
      ['ITEM', '1 con chim/thỏ', '1羽', 'いちわ', 'ichiwa', 'NHẤT VŨ', '1 con chim, gà, thỏ', 'Thỏ cũng đếm bằng 羽!'],
    ],
    examples: [
      ['うちには猫が二匹います。', 'うちにはねこがにひきいます。', 'Uchi ni wa neko ga nihiki imasu.', 'Nhà tôi có 2 con mèo.', 'Mèo đếm bằng 〜匹.'],
    ],
    exercises: [
      ['Con voi/ngựa (động vật kích thước lớn) đếm bằng lượng từ nào?', ['〜匹', '〜頭', '〜羽', '〜枚'], '〜頭', 'Động vật lớn dùng 〜頭 (とう).'],
    ],
  },
  {
    topicSlug: 'counters-books-machines',
    title: 'Lượng từ đếm sách (〜冊) & máy móc/xe (〜台)',
    japaneseTitle: '冊（さつ）・台（だい）',
    description: 'Quyển sách/vở dùng 冊, xe cộ/máy tính/đồ gia dụng dùng 台.',
    difficulty: 'EASY',
    rows: [
      ['EXCEPTION', '1 quyển', '1冊', 'いっさつ', 'issatsu', 'NHẤT SÁCH', '1 quyển sách, vở, tạp chí', '⚠️ Biến âm いっさつ (8冊 はっさつ, 10冊 じゅっさつ).'],
      ['ITEM', '2 quyển', '2冊', 'にさつ', 'nisatsu', 'NHỊ SÁCH', '2 quyển sách', 'Đọc chuẩn.'],
      ['ITEM', '1 chiếc xe/máy', '1台', 'いちだい', 'ichidai', 'NHẤT ĐÀI', '1 chiếc xe hơi, xe đạp, máy tính, TV', '〜台 không có biến âm.'],
    ],
    examples: [
      ['図書館で本を三冊借りました。', 'としょかんでほんをさんさつかりました。', 'Toshokan de hon o sansatsu karimashita.', 'Tôi đã mượn 3 quyển sách ở thư viện.', 'Sách đếm bằng 〜冊.'],
    ],
    exercises: [
      ['Xe đạp và máy tính đếm bằng lượng từ nào?', ['〜冊', '〜本', '〜台', '〜枚'], '〜台', 'Máy móc và phương tiện đếm bằng 〜台.'],
    ],
  },
  {
    topicSlug: 'positions-relative',
    title: 'Vị trí tương đối (隣・横・近く・向かい)',
    japaneseTitle: '相対的な位置',
    description: 'Các từ chỉ vị trí nâng cao dùng khi chỉ đường và mô tả không gian.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Bên cạnh', '隣', 'となり', 'tonari', 'LÂN', 'Bên cạnh (cùng loại: nhà bên, người bên)', '銀行の隣 (bên cạnh ngân hàng).'],
      ['ITEM', 'Ngay bên hông', '横', 'よこ', 'yoko', 'HOÀNH', 'Bên cạnh / Chiều ngang', 'Dùng được cho cả 2 vật khác loại.'],
      ['ITEM', 'Gần', '近く', 'ちかく', 'chikaku', 'CẬN', 'Ở gần', '駅の近く (gần nhà ga).'],
      ['ITEM', 'Đối diện', '向かい', 'むかい', 'mukai', 'HƯỚNG', 'Phía đối diện (bên kia đường)', 'スーパーの向かい.'],
    ],
    examples: [
      ['郵便局は銀行の隣にあります。', 'ゆうびんきょくはぎんこうのとなりにあります。', 'Yuubinkyoku wa ginkou no tonari ni arimasu.', 'Bưu điện ở ngay bên cạnh ngân hàng.', 'N1の隣に.'],
    ],
    exercises: [
      ['「向かい」 có nghĩa là gì?', ['Bên trong', 'Phía đối diện', 'Ở giữa', 'Phía trên'], 'Phía đối diện', '向かい (むかい) = đối diện.'],
    ],
  },
  {
    topicSlug: 'directions-intercardinal',
    title: '4 Hướng phụ (北東・南東・北西・南西)',
    japaneseTitle: '四隅の方角',
    description: 'Lưu ý trật tự chữ Hán trong tiếng Nhật ngược với tiếng Việt (Bắc/Nam đứng trước Đông/Tây).',
    difficulty: 'MEDIUM',
    rows: [
      ['RULE', 'Đông Bắc', '北東', 'ほくとう', 'hokutou', 'BẮC ĐÔNG', 'Hướng Đông Bắc', 'Tiếng Nhật viết 北 trước 東.'],
      ['RULE', 'Đông Nam', '南東', 'なんとう', 'nantou', 'NAM ĐÔNG', 'Hướng Đông Nam', 'Tiếng Nhật viết 南 trước 東.'],
      ['RULE', 'Tây Bắc', '北西', 'ほくせい', 'hokusei', 'BẮC TÂY', 'Hướng Tây Bắc', 'Tiếng Nhật viết 北 trước 西.'],
      ['RULE', 'Tây Nam', '南西', 'なんせい', 'nansei', 'NAM TÂY', 'Hướng Tây Nam', 'Tiếng Nhật viết 南 trước 西.'],
    ],
    examples: [
      ['台風は北東へ進んでいます。', 'たいふうはほくとうへすすんでいます。', 'Taifuu wa hokutou e susunde imasu.', 'Cơn bão đang di chuyển về hướng Đông Bắc.', '北東 = Đông Bắc.'],
    ],
    exercises: [
      ['Hướng "Đông Nam" trong tiếng Nhật viết là gì?', ['東南', '南東', '東北', '西南'], '南東', 'Tiếng Nhật đặt 南/北 trước 東/西 → 南東 (なんとう).'],
    ],
  },
  {
    topicSlug: 'colors-shades',
    title: 'Màu sáng, màu tối & sắc độ',
    japaneseTitle: '色の濃淡・明るさ',
    description: 'Miêu tả sắc độ màu: 明るい, 暗い, 濃い, 薄い.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Sáng', '明るい', 'あかるい', 'akarui', 'MINH', 'Sáng sủa (màu sáng)', '明るい青 (xanh dương sáng).'],
      ['ITEM', 'Tối', '暗い', 'くらい', 'kurai', 'ÁM', 'Tối (màu tối)', '暗い色 (màu tối).'],
      ['ITEM', 'Đậm', '濃い', 'こい', 'koi', 'NỒNG', 'Đậm màu / Đậm vị', '濃い緑 (xanh lá đậm).'],
      ['ITEM', 'Nhạt', '薄い', 'うすい', 'usui', 'BẠC', 'Nhạt màu / Mỏng', '薄いピンク (hồng nhạt).'],
    ],
    examples: [
      ['春は明るい色の服を着たいです。', 'はるはあかるいいろのふくをきたいです。', 'Haru wa akarui iro no fuku o kitai desu.', 'Mùa xuân tôi muốn mặc quần áo màu sáng.', '明るい色 = màu sáng.'],
    ],
    exercises: [
      ['"Xanh lá đậm" nói thế nào?', ['薄い緑', '濃い緑', '暗い緑', '高い緑'], '濃い緑', '濃い (こい) = đậm màu.'],
    ],
  },
  {
    topicSlug: 'shapes-dimensions',
    title: 'Các cặp tính từ Kích thước trái nghĩa',
    japaneseTitle: '大きさ・長さの対義語',
    description: 'Ghi nhớ nhanh qua các cặp tính từ い đối lập.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'To / Nhỏ', '大きい / 小さい', 'おおきい / ちいさい', 'ookii / chiisai', 'ĐẠI / TIỂU', 'To / Nhỏ', 'Cặp cơ bản nhất.'],
      ['ITEM', 'Rộng / Hẹp', '広い / 狭い', 'ひろい / せまい', 'hiroi / semai', 'QUẢNG / HIỆP', 'Rộng / Chật hẹp', 'Dùng cho phòng, đường.'],
      ['ITEM', 'Béo-to / Mảnh-nhỏ', '太い / 細い', 'ふとい / ほそい', 'futoi / hosoi', 'THÁI / TẾ', 'To (đường kính) / Mảnh', 'Dùng cho thân cây, sợi dây, nét bút.'],
      ['ITEM', 'Nặng / Nhẹ', '重い / 軽い', 'おもい / かるい', 'omoi / karui', 'TRỌNG / KHINH', 'Nặng / Nhẹ', 'Dùng cho trọng lượng.'],
    ],
    examples: [
      ['この道は広くて歩きやすいです。', 'このみちはひろくてあるきやすいです。', 'Kono michi wa hirokute arukiyasui desu.', 'Con đường này rộng và dễ đi bộ.', '広い = rộng.'],
    ],
    exercises: [
      ['Trái nghĩa với 「広い」 (rộng) là gì?', ['低い', '狭い', '細い', '軽い'], '狭い', '狭い (せまい) = hẹp.'],
    ],
  },
  {
    topicSlug: 'weather-seasons',
    title: 'Nhiệt độ & Cảm giác thời tiết 4 mùa',
    japaneseTitle: '気温と体感表現',
    description: 'Phân biệt 暑い (nóng thời tiết) vs 熱い (nóng đồ vật), 寒い vs 冷たい.',
    difficulty: 'EASY',
    rows: [
      ['RULE', 'Nóng (thời tiết)', '暑い', 'あつい', 'atsui', 'THỬ', 'Nóng bức (thời tiết)', 'Khác chữ Hán với 熱い (nóng đồ vật/nước).'],
      ['RULE', 'Lạnh (thời tiết)', '寒い', 'さむい', 'samui', 'HÀN', 'Lạnh (thời tiết)', 'Khác với 冷たい (lạnh khi chạm vào).'],
      ['ITEM', 'Ấm áp', '暖かい', 'あたたかい', 'atatakai', 'NOÃN', 'Ấm áp (mùa xuân)', 'Khác với 温かい (đồ ăn/đồ uống ấm).'],
      ['ITEM', 'Mát mẻ', '涼しい', 'すずしい', 'suzushii', 'LƯƠNG', 'Mát mẻ (mùa thu)', 'Thời tiết dễ chịu.'],
    ],
    examples: [
      ['秋は涼しくて過ごしやすいです。', 'あきはすずしくてすごしやすいです。', 'Aki wa suzushikute sugoshiiyasui desu.', 'Mùa thu mát mẻ và rất dễ chịu.', '涼しい = mát mẻ.'],
    ],
    exercises: [
      ['Chữ Hán nào dùng cho "trời nóng"?', ['熱い', '暑い', '厚い', '暖かい'], '暑い', '暑い (Thử) dùng cho thời tiết nóng.'],
    ],
  },
  {
    topicSlug: 'family-relatives',
    title: 'Ông bà & Quan hệ họ hàng',
    japaneseTitle: '祖父母・親戚',
    description: 'Phân biệt trường âm giữa Ông/Bà và Chú/Cô.',
    difficulty: 'EASY',
    rows: [
      ['RULE', 'Ông nội/ngoại', '祖父 / おじいさん', 'そふ / おじいさん', 'sofu / ojiisan', 'TỔ PHỤ', 'Ông', '⚠️ Có trường âm い: おじいさん.'],
      ['RULE', 'Bà nội/ngoại', '祖母 / おばあさん', 'そぼ / おばあさん', 'sobo / obaasan', 'TỔ MẪU', 'Bà', '⚠️ Có trường âm あ: おばあさん.'],
      ['RULE', 'Chú / Bác trai', '叔父 / おじさん', 'おじ / おじさん', 'oji / ojisan', 'THÚC PHỤ', 'Chú / Cậu / Bác trai', 'Không có trường âm い.'],
      ['RULE', 'Cô / Dì / Bác gái', '叔母 / おばさん', 'おば / おばさん', 'oba / obasan', 'THÚC MẪU', 'Cô / Dì / Bác gái', 'Không có trường âm あ.'],
      ['ITEM', 'Anh chị em họ', 'いとこ', 'いとこ', 'itoko', '—', 'Anh chị em họ', 'Dùng chung cho cả nam và nữ.'],
    ],
    examples: [
      ['夏休みに祖父の家へ行きます。', 'なつやすみにそふのいえへいきます。', 'Natsuyasumi ni sofu no ie e ikimasu.', 'Nghỉ hè tôi về nhà ông chơi.', '祖父 = ông mình.'],
    ],
    exercises: [
      ['「おじさん」 (không trường âm) có nghĩa là gì?', ['Ông', 'Chú / Bác trai', 'Anh trai', 'Em trai'], 'Chú / Bác trai', 'おじさん = chú/bác, おじいさん = ông.'],
    ],
  },
  {
    topicSlug: 'body-limbs-organs',
    title: 'Tay, Chân & Cơ quan bên trong',
    japaneseTitle: '手足と内臓',
    description: 'Từ vựng bộ phận cơ thể thường dùng khi đi khám bệnh tại Nhật.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Ngón tay', '指', 'ゆび', 'yubi', 'CHỈ', 'Ngón tay / Ngón chân', '指輪 (nhẫn).'],
      ['ITEM', 'Vai', '肩', 'かた', 'kata', 'KIÊN', 'Vai', '肩が凝る (mỏi vai).'],
      ['ITEM', 'Bụng', 'お腹', 'おなか', 'onaka', 'PHÚC', 'Bụng', 'お腹が空いた (đói bụng).'],
      ['ITEM', 'Lưng', '背中', 'せなか', 'senaka', 'BỐI TRUNG', 'Lưng', '背中が痛い (đau lưng).'],
      ['ITEM', 'Tim', '心臓', 'しんぞう', 'shinzou', 'TÂM TẠNG', 'Trái tim', 'Cơ quan cơ thể.'],
    ],
    examples: [
      ['お腹が痛いので、病院へ行きます。', 'おなかがいたいので、びょういんへいきます。', 'Onaka ga itai node, byouin e ikimasu.', 'Vì đau bụng nên tôi đi bệnh viện.', 'お腹 = bụng.'],
    ],
    exercises: [
      ['「お腹が空いた」 có nghĩa là gì?', ['Đau bụng', 'Đói bụng', 'No bụng', 'Mỏi vai'], 'Đói bụng', 'お腹が空く = đói bụng.'],
    ],
  },
  {
    topicSlug: 'plants-trees-flowers',
    title: 'Cây cối, Hoa & Thiên nhiên',
    japaneseTitle: '木・花・自然',
    description: 'Từ vựng thiên nhiên và hoa đặc trưng Nhật Bản.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Hoa anh đào', '桜', 'さくら', 'sakura', 'ANH', 'Hoa anh đào', 'Quốc hoa Nhật Bản, nở vào mùa xuân.'],
      ['ITEM', 'Lá cây', '葉', 'は', 'ha', 'DIỆP', 'Lá cây', '紅葉 (lá đỏ mùa thu).'],
      ['ITEM', 'Rừng', '森', 'もり', 'mori', 'SÂM', 'Rừng rậm', 'Gồm 3 chữ 木 ghép lại.'],
      ['ITEM', 'Cỏ', '草', 'くさ', 'kusa', 'THẢO', 'Cỏ', '草原 (thảo nguyên).'],
    ],
    examples: [
      ['四月に公園の桜が咲きます。', 'しがつにこうえんのさくらがさきます。', 'Shigatsu ni kouen no sakura ga sakimasu.', 'Tháng 4 hoa anh đào trong công viên nở.', '桜が咲く = hoa anh đào nở.'],
    ],
    exercises: [
      ['Chữ Hán 「森」 (3 chữ 木) có nghĩa là gì?', ['Lá cây', 'Cỏ', 'Rừng rậm', 'Hoa'], 'Rừng rậm', '森 (もり) = rừng rậm.'],
    ],
  },
  {
    topicSlug: 'plants-veggies-fruits',
    title: 'Rau củ & Trái cây phổ biến',
    japaneseTitle: '野菜・果物',
    description: 'Từ vựng rau củ quả hay gặp khi đi chợ & siêu thị Nhật.',
    difficulty: 'EASY',
    rows: [
      ['ITEM', 'Táo', 'りんご', 'りんご', 'ringo', '—', 'Quả táo', 'Đếm bằng 〜個 hoặc 〜つ.'],
      ['ITEM', 'Quýt', 'みかん', 'みかん', 'mikan', '—', 'Quả quýt', 'Trái cây mùa đông Nhật Bản.'],
      ['ITEM', 'Dâu tây', 'いちご', 'いちご', 'ichigo', '—', 'Quả dâu tây', 'Rất phổ biến vào mùa xuân.'],
      ['ITEM', 'Cà rốt', 'にんじん', 'にんじん', 'ninjin', '—', 'Củ cà rốt', 'Rau củ phổ biến.'],
      ['ITEM', 'Khoai tây', 'じゃがいも', 'じゃがいも', 'jagaimo', '—', 'Khoai tây', 'Dùng nấu cà ri Nhật.'],
      ['ITEM', 'Hành tây', '玉ねぎ', 'たまねぎ', 'tamanegi', 'NGỌC THÔNG', 'Hành tây', 'Rau củ cơ bản.'],
    ],
    examples: [
      ['スーパーでりんごとにんじんを買いました。', 'スーパーでりんごとにんじんをかいました。', 'Suupaa de ringo to ninjin o kaimashita.', 'Tôi đã mua táo và cà rốt ở siêu thị.', 'りんご = táo, にんじん = cà rốt.'],
    ],
    exercises: [
      ['「玉ねぎ」 là loại rau củ nào?', ['Cà rốt', 'Khoai tây', 'Hành tây', 'Cà chua'], 'Hành tây', '玉ねぎ (たまねぎ) = hành tây.'],
    ],
  },
];

async function main() {
  let lessonsAdded = 0;
  let contentsAdded = 0;
  let examplesAdded = 0;
  let exercisesAdded = 0;

  for (const seed of REMAINING_TOPICS_SEED) {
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

    const cCnt = await queryOne<CntRow>(`SELECT COUNT(*) AS cnt FROM learning_contents WHERE lesson_id = ?`, [lesson.id]);
    if ((cCnt?.cnt ?? 0) === 0) {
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

    const exCnt = await queryOne<CntRow>(`SELECT COUNT(*) AS cnt FROM learning_examples WHERE lesson_id = ?`, [lesson.id]);
    if ((exCnt?.cnt ?? 0) === 0) {
      for (let i = 0; i < seed.examples.length; i++) {
        const ex = seed.examples[i]!;
        await executeSql(
          `INSERT INTO learning_examples (lesson_id, japanese_sentence, hiragana, romaji, vietnamese_translation, explanation, display_order, source_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'VERIFIED')`,
          [lesson.id, ex[0], ex[1], ex[2], ex[3], ex[4], i + 1]
        );
        examplesAdded++;
      }
    }

    const qCnt = await queryOne<CntRow>(`SELECT COUNT(*) AS cnt FROM learning_exercises WHERE lesson_id = ?`, [lesson.id]);
    if ((qCnt?.cnt ?? 0) === 0) {
      for (let i = 0; i < seed.exercises.length; i++) {
        const q = seed.exercises[i]!;
        await executeSql(
          `INSERT INTO learning_exercises (lesson_id, exercise_type, question, options, correct_answer, explanation, difficulty, display_order, source_status)
           VALUES (?, 'MULTIPLE_CHOICE', ?, ?, ?, ?, ?, ?, 'VERIFIED')`,
          [lesson.id, q[0], JSON.stringify(q[1]), q[2], q[3], seed.difficulty, i + 1]
        );
        exercisesAdded++;
      }
    }
  }

  // Also ensure every existing lesson from seedAllTopicTables has at least 2 auto-derived verified exercises from its own table rows if it had 0 exercises
  const lessonsWithoutQuiz = await queryRows<IdRow>(
    `SELECT l.id FROM learning_lessons l
     WHERE l.deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM learning_exercises e WHERE e.lesson_id = l.id)`
  );
  for (const l of lessonsWithoutQuiz) {
    const rows = await queryRows<RowDataPacket & { japanese_text: string; reading: string; vietnamese_meaning: string; explanation: string }>(
      `SELECT japanese_text, reading, vietnamese_meaning, explanation FROM learning_contents WHERE lesson_id = ? ORDER BY display_order ASC`,
      [l.id]
    );
    if (rows.length >= 4) {
      const picks = rows.slice(0, 3);
      for (let i = 0; i < picks.length; i++) {
        const target = picks[i]!;
        const distractors = rows
          .filter((r) => r.vietnamese_meaning !== target.vietnamese_meaning)
          .slice(0, 3)
          .map((r) => r.vietnamese_meaning);
        if (distractors.length === 3) {
          const opts = [target.vietnamese_meaning, ...distractors].sort();
          await executeSql(
            `INSERT INTO learning_exercises (lesson_id, exercise_type, question, options, correct_answer, explanation, difficulty, display_order, source_status)
             VALUES (?, 'MULTIPLE_CHOICE', ?, ?, ?, ?, 'EASY', ?, 'VERIFIED')`,
            [
              l.id,
              `Nghĩa tiếng Việt của 「${target.japanese_text} (${target.reading})」 là gì?`,
              JSON.stringify(opts),
              target.vietnamese_meaning,
              target.explanation || `${target.japanese_text} (${target.reading}) = ${target.vietnamese_meaning}.`,
              i + 1,
            ]
          );
          exercisesAdded++;
        }
      }
    }
  }

  console.log(
    `✅ Full Learning Topics Seed complete: +${lessonsAdded} lessons, +${contentsAdded} contents, +${examplesAdded} examples, +${exercisesAdded} exercises.`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Full seed failed:', err);
  process.exit(1);
});
