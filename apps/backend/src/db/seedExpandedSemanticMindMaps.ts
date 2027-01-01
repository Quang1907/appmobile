import type { RowDataPacket } from 'mysql2';
import { executeSql, queryOne } from './pool.js';

type IdRow = RowDataPacket & { id: number };

interface SeedNode {
  label: string;
  reading: string;
  romaji?: string;
  hanViet?: string;
  meaningVi: string;
  wordType?: string;
  jlpt?: string;
  exampleJa?: string;
  exampleVi?: string;
  relationType?: string;
  antonymOf?: string;
}

interface SeedBranch {
  label: string;
  reading: string;
  meaningVi: string;
  categoryKey: string;
  colorHex: string;
  nodes: SeedNode[];
}

interface SeedMindMap {
  slug: string;
  title: string;
  titleReading: string;
  meaningVi: string;
  jlptLevel: string;
  description: string;
  mnemonicVi: string;
  branches: SeedBranch[];
}

const EXPANDED_SEMANTIC_MAPS: SeedMindMap[] = [
  {
    slug: 'semantic-travel-transport',
    title: '旅行・交通',
    titleReading: 'りょこう・こうつう',
    meaningVi: 'Du lịch & Giao thông (Phương tiện · Nhà ga · Hành động)',
    jlptLevel: 'N4',
    description: 'Mạng lưới từ vựng thực tế khi di chuyển bằng tàu điện, máy bay và du lịch tại Nhật.',
    mnemonicVi: 'Nhớ cặp đối lập: 出発する (khởi hành) ↔ 到着する (đến nơi); 乗る (lên xe) ↔ 降りる (xuống xe).',
    branches: [
      {
        label: 'Phương tiện (乗り物)',
        reading: 'のりもの',
        meaningVi: 'Các phương tiện công cộng',
        categoryKey: 'transport',
        colorHex: '#0284C7',
        nodes: [
          { label: '電車', reading: 'でんしゃ', romaji: 'densha', hanViet: 'ĐIỆN XA', meaningVi: 'Tàu điện', wordType: '名詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
          { label: '新幹線', reading: 'しんかんせん', romaji: 'shinkansen', hanViet: 'TÂN CÁN TUYẾN', meaningVi: 'Tàu cao tốc Shinkansen', wordType: '名詞', jlpt: 'N4', relationType: 'CATEGORY_MEMBER' },
          { label: '地下鉄', reading: 'ちかてつ', romaji: 'chikatetsu', hanViet: 'ĐỊA HẠ THIẾT', meaningVi: 'Tàu điện ngầm', wordType: '名詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
          { label: '飛行機', reading: 'ひこうき', romaji: 'hikouki', hanViet: 'PHI HÀNH CƠ', meaningVi: 'Máy bay', wordType: '名詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
        ],
      },
      {
        label: 'Tại nhà ga (駅)',
        reading: 'えき',
        meaningVi: 'Vé, cửa soát vé, chuyển tuyến',
        categoryKey: 'place',
        colorHex: '#7C3AED',
        nodes: [
          { label: '切符', reading: 'きっぷ', romaji: 'kippu', hanViet: 'THIẾT PHÙ', meaningVi: 'Vé tàu / vé xe', wordType: '名詞', jlpt: 'N5', relationType: 'SAME_CONTEXT' },
          { label: '改札', reading: 'かいさつ', romaji: 'kaisatsu', hanViet: 'CẢI TRÁT', meaningVi: 'Cửa soát vé', wordType: '名詞', jlpt: 'N3', relationType: 'SAME_CONTEXT' },
          { label: '乗り換え', reading: 'のりかえ', romaji: 'norikae', meaningVi: 'Chuyển tàu / đổi tuyến', wordType: '名詞・する', jlpt: 'N4', relationType: 'SAME_CONTEXT' },
          { label: '時刻表', reading: 'じこくひょう', romaji: 'jikokuhyou', hanViet: 'THỜI KHẮC BIỂU', meaningVi: 'Bảng giờ tàu chạy', wordType: '名詞', jlpt: 'N3', relationType: 'SAME_CONTEXT' },
        ],
      },
      {
        label: 'Hành động du lịch',
        reading: 'こうどう',
        meaningVi: 'Đặt chỗ, khởi hành, đến nơi',
        categoryKey: 'action',
        colorHex: '#16A34A',
        nodes: [
          { label: '予約する', reading: 'よやくする', romaji: 'yoyaku suru', hanViet: 'DỰ ƯỚC', meaningVi: 'Đặt trước (vé, khách sạn)', wordType: '動詞 (Nhóm 3)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
          { label: '出発する', reading: 'しゅっぱつする', romaji: 'shuppatsu suru', hanViet: 'XUẤT PHÁT', meaningVi: 'Khởi hành', wordType: '動詞 (Nhóm 3)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
          { label: '到着する', reading: 'とうちゃくする', romaji: 'touchaku suru', hanViet: 'ĐÁO TRƯỚC', meaningVi: 'Đến nơi', wordType: '動詞 (Nhóm 3)', jlpt: 'N3', relationType: 'ANTONYM', antonymOf: '出発する' },
          { label: '案内する', reading: 'あんないする', romaji: 'annai suru', hanViet: 'ÁN NỘI', meaningVi: 'Hướng dẫn / dẫn đường', wordType: '動詞 (Nhóm 3)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
        ],
      },
    ],
  },
  {
    slug: 'semantic-school-study',
    title: '学校・勉強',
    titleReading: 'がっこう・べんきょう',
    meaningVi: 'Trường học & Học tập (Bài vở · Hành động · Kết quả)',
    jlptLevel: 'N5',
    description: 'Mạng lưới từ vựng học đường, ôn thi JLPT và kết quả học tập.',
    mnemonicVi: 'Nhớ cặp đối lập: 予習 (chuẩn bị bài trước) ↔ 復習 (ôn tập sau); 覚える (nhớ) ↔ 忘れる (quên); 合格 (đỗ) ↔ 不合格 (trượt).',
    branches: [
      {
        label: 'Học liệu & Lớp học',
        reading: 'じゅぎょう',
        meaningVi: 'Sách vở, tiết học, kỳ thi',
        categoryKey: 'study',
        colorHex: '#2563EB',
        nodes: [
          { label: '授業', reading: 'じゅぎょう', romaji: 'jugyou', hanViet: 'THỤ NGHIỆP', meaningVi: 'Tiết học / giờ giảng', wordType: '名詞', jlpt: 'N5', relationType: 'SAME_CONTEXT' },
          { label: '宿題', reading: 'しゅくだい', romaji: 'shukudai', hanViet: 'TÚC ĐỀ', meaningVi: 'Bài tập về nhà', wordType: '名詞', jlpt: 'N5', relationType: 'SAME_CONTEXT' },
          { label: '教科書', reading: 'きょうかしょ', romaji: 'kyoukasho', hanViet: 'GIÁO KHOA THƯ', meaningVi: 'Sách giáo khoa', wordType: '名詞', jlpt: 'N4', relationType: 'SAME_CONTEXT' },
          { label: '試験', reading: 'しけん', romaji: 'shiken', hanViet: 'THÍ NGHIỆM', meaningVi: 'Kỳ thi / bài kiểm tra', wordType: '名詞', jlpt: 'N4', relationType: 'SAME_CONTEXT' },
        ],
      },
      {
        label: 'Hành động học tập',
        reading: 'べんきょう',
        meaningVi: 'Soạn bài, ôn bài, ghi nhớ',
        categoryKey: 'action',
        colorHex: '#16A34A',
        nodes: [
          { label: '予習する', reading: 'よしゅうする', romaji: 'yoshuu suru', hanViet: 'DỰ TẬP', meaningVi: 'Chuẩn bị bài trước', wordType: '動詞 (Nhóm 3)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
          { label: '復習する', reading: 'ふくしゅうする', romaji: 'fukushuu suru', hanViet: 'PHỤC TẬP', meaningVi: 'Ôn tập lại bài đã học', wordType: '動詞 (Nhóm 3)', jlpt: 'N4', relationType: 'ANTONYM', antonymOf: '予習する' },
          { label: '覚える', reading: 'おぼえる', romaji: 'oboeru', meaningVi: 'Ghi nhớ / thuộc lòng', wordType: '他動詞 (Nhóm 2)', jlpt: 'N5', relationType: 'ACTION_RELATION' },
          { label: '忘れる', reading: 'わすれる', romaji: 'wasureru', meaningVi: 'Quên', wordType: '他動詞 (Nhóm 2)', jlpt: 'N5', relationType: 'ANTONYM', antonymOf: '覚える' },
        ],
      },
      {
        label: 'Kết quả & Đánh giá',
        reading: 'けっか',
        meaningVi: 'Đỗ, trượt, điểm số',
        categoryKey: 'result',
        colorHex: '#D97706',
        nodes: [
          { label: '合格', reading: 'ごうかく', romaji: 'goukaku', hanViet: 'HỢP CÁCH', meaningVi: 'Thi đỗ', wordType: '名詞・する', jlpt: 'N3', relationType: 'CATEGORY_MEMBER' },
          { label: '不合格', reading: 'ふごうかく', romaji: 'fugoukaku', hanViet: 'BẤT HỢP CÁCH', meaningVi: 'Thi trượt', wordType: '名詞', jlpt: 'N3', relationType: 'ANTONYM', antonymOf: '合格' },
          { label: '満点', reading: 'まんてん', romaji: 'manten', hanViet: 'MÃN ĐIỂM', meaningVi: 'Điểm tuyệt đối (100%)', wordType: '名詞', jlpt: 'N3', relationType: 'RELATED_MEANING' },
          { label: '成績', reading: 'せいせき', romaji: 'seiseki', hanViet: 'THÀNH TÍCH', meaningVi: 'Thành tích học tập', wordType: '名詞', jlpt: 'N3', relationType: 'RELATED_MEANING' },
        ],
      },
    ],
  },
  {
    slug: 'semantic-home-living',
    title: '家・生活',
    titleReading: 'いえ・せいかつ',
    meaningVi: 'Nhà cửa & Sinh hoạt (Không gian · Việc nhà · Gia dụng)',
    jlptLevel: 'N5',
    description: 'Mạng lưới từ vựng không gian sống và sinh hoạt hằng ngày trong ngôi nhà Nhật.',
    mnemonicVi: '玄関 (lối vào tháo giày) là nét văn hóa đặc trưng của nhà Nhật.',
    branches: [
      {
        label: 'Không gian trong nhà',
        reading: 'へや',
        meaningVi: 'Các phòng & khu vực',
        categoryKey: 'place',
        colorHex: '#7C3AED',
        nodes: [
          { label: '玄関', reading: 'げんかん', romaji: 'genkan', hanViet: 'HUYỀN QUAN', meaningVi: 'Lối vào nhà (chỗ để giày)', wordType: '名詞', jlpt: 'N5', relationType: 'PART_WHOLE' },
          { label: '居間', reading: 'いま', romaji: 'ima', hanViet: 'CƯ GIAN', meaningVi: 'Phòng khách', wordType: '名詞', jlpt: 'N4', relationType: 'PART_WHOLE' },
          { label: '台所', reading: 'だいどころ', romaji: 'daidokoro', hanViet: 'ĐÀI SỞ', meaningVi: 'Nhà bếp', wordType: '名詞', jlpt: 'N5', relationType: 'PART_WHOLE' },
          { label: 'お風呂', reading: 'おふろ', romaji: 'ofuro', meaningVi: 'Bồn tắm / nhà tắm', wordType: '名詞', jlpt: 'N5', relationType: 'PART_WHOLE' },
        ],
      },
      {
        label: 'Việc nhà (家事)',
        reading: 'かじ',
        meaningVi: 'Dọn dẹp, giặt giũ, đổ rác',
        categoryKey: 'action',
        colorHex: '#16A34A',
        nodes: [
          { label: '掃除する', reading: 'そうじする', romaji: 'souji suru', hanViet: 'TẢO TRỪ', meaningVi: 'Quét dọn / dọn dẹp', wordType: '動詞 (Nhóm 3)', jlpt: 'N5', relationType: 'ACTION_RELATION' },
          { label: '洗濯する', reading: 'せんたくする', romaji: 'sentaku suru', hanViet: 'TIỂN TRẠC', meaningVi: 'Giặt giũ quần áo', wordType: '動詞 (Nhóm 3)', jlpt: 'N5', relationType: 'ACTION_RELATION' },
          { label: '片付ける', reading: 'かたづける', romaji: 'katazukeru', meaningVi: 'Thu dọn gọn gàng', wordType: '他動詞 (Nhóm 2)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
          { label: 'ゴミを出す', reading: 'ゴミをだす', romaji: 'gomi o dasu', meaningVi: 'Đem rác đi đổ', wordType: '表現', jlpt: 'N4', relationType: 'ACTION_RELATION' },
        ],
      },
      {
        label: 'Đồ gia dụng (家電)',
        reading: 'かでん',
        meaningVi: 'Thiết bị điện trong nhà',
        categoryKey: 'appliance',
        colorHex: '#EA580C',
        nodes: [
          { label: '冷蔵庫', reading: 'れいぞうこ', romaji: 'reizouko', hanViet: 'LÃNH TÀNG KHỐ', meaningVi: 'Tủ lạnh', wordType: '名詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
          { label: '洗濯機', reading: 'せんたくき', romaji: 'sentakuki', hanViet: 'TIỂN TRẠC CƠ', meaningVi: 'Máy giặt', wordType: '名詞', jlpt: 'N4', relationType: 'CATEGORY_MEMBER' },
          { label: 'エアコン', reading: 'エアコン', romaji: 'eakon', meaningVi: 'Máy điều hòa', wordType: '名詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
          { label: '電子レンジ', reading: 'でんしレンジ', romaji: 'denshi renji', meaningVi: 'Lò vi sóng', wordType: '名詞', jlpt: 'N3', relationType: 'CATEGORY_MEMBER' },
        ],
      },
    ],
  },
  {
    slug: 'semantic-relationships',
    title: '人間関係',
    titleReading: 'にんげんかんけい',
    meaningVi: 'Mối quan hệ & Giao tiếp (Bạn bè · Ứng xử · Tính cách)',
    jlptLevel: 'N4',
    description: 'Mạng lưới từ vựng về con người, giao tiếp xã hội và miêu tả tính cách.',
    mnemonicVi: 'Phân biệt 優しい (hiền hậu, tốt bụng) với 親切 (nhiệt tình giúp đỡ người khác).',
    branches: [
      {
        label: 'Mối quan hệ xung quanh',
        reading: 'かんけい',
        meaningVi: 'Bạn bè, người yêu, người quen',
        categoryKey: 'people',
        colorHex: '#E91E63',
        nodes: [
          { label: '友達', reading: 'ともだち', romaji: 'tomodachi', hanViet: 'HỮU ĐẠT', meaningVi: 'Bạn bè', wordType: '名詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
          { label: '親友', reading: 'しんゆう', romaji: 'shinyuu', hanViet: 'THÂN HỮU', meaningVi: 'Bạn thân', wordType: '名詞', jlpt: 'N3', relationType: 'RELATED_MEANING' },
          { label: '恋人', reading: 'こいびと', romaji: 'koibito', hanViet: 'LUYẾN NHÂN', meaningVi: 'Người yêu', wordType: '名詞', jlpt: 'N3', relationType: 'CATEGORY_MEMBER' },
          { label: '知り合い', reading: 'しりあい', romaji: 'shiriai', meaningVi: 'Người quen', wordType: '名詞', jlpt: 'N3', relationType: 'CATEGORY_MEMBER' },
        ],
      },
      {
        label: 'Hành động giao tiếp',
        reading: 'かいわ',
        meaningVi: 'Chào hỏi, mời, từ chối, xin lỗi',
        categoryKey: 'action',
        colorHex: '#16A34A',
        nodes: [
          { label: '挨拶する', reading: 'あいさつする', romaji: 'aisatsu suru', meaningVi: 'Chào hỏi', wordType: '動詞 (Nhóm 3)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
          { label: '紹介する', reading: 'しょうかいする', romaji: 'shoukai suru', hanViet: 'GIỚI THIỆU', meaningVi: 'Giới thiệu', wordType: '動詞 (Nhóm 3)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
          { label: '誘う', reading: 'さそう', romaji: 'sasou', meaningVi: 'Rủ / mời đi chơi', wordType: '他動詞 (Nhóm 1)', jlpt: 'N3', relationType: 'ACTION_RELATION' },
          { label: '断る', reading: 'ことわる', romaji: 'kotowaru', meaningVi: 'Từ chối', wordType: '他動詞 (Nhóm 1)', jlpt: 'N3', relationType: 'ANTONYM', antonymOf: '誘う' },
          { label: '謝る', reading: 'あやまる', romaji: 'ayamaru', meaningVi: 'Xin lỗi', wordType: '自動詞 (Nhóm 1)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
        ],
      },
      {
        label: 'Tính cách (性格)',
        reading: 'せいかく',
        meaningVi: 'Tính từ miêu tả con người',
        categoryKey: 'trait',
        colorHex: '#D97706',
        nodes: [
          { label: '優しい', reading: 'やさしい', romaji: 'yasashii', meaningVi: 'Hiền lành / dịu dàng', wordType: 'い形容詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
          { label: '親切', reading: 'しんせつ', romaji: 'shinsetsu', hanViet: 'THÂN THIẾT', meaningVi: 'Tốt bụng / tận tình', wordType: 'な形容詞', jlpt: 'N4', relationType: 'SYNONYM' },
          { label: '真面目', reading: 'まじめ', romaji: 'majime', hanViet: 'CHÂN DIỆN MỤC', meaningVi: 'Nghiêm túc / chăm chỉ', wordType: 'な形容詞', jlpt: 'N4', relationType: 'CATEGORY_MEMBER' },
          { label: '明るい', reading: 'あかるい', romaji: 'akarui', meaningVi: 'Vui vẻ / hoạt bát', wordType: 'い形容詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
        ],
      },
    ],
  },
  {
    slug: 'semantic-tech-smartphone',
    title: 'IT・スマホ',
    titleReading: 'アイティー・スマホ',
    meaningVi: 'Công nghệ & Điện thoại (Thiết bị · Thao tác · Mạng)',
    jlptLevel: 'N3',
    description: 'Mạng lưới từ vựng công nghệ thông tin và thao tác điện thoại dùng mỗi ngày.',
    mnemonicVi: 'Nhớ cặp đối lập: 送信 (gửi đi) ↔ 受信 (nhận về); 保存 (lưu) ↔ 削除 (xóa).',
    branches: [
      {
        label: 'Thiết bị & Giao diện',
        reading: 'きき',
        meaningVi: 'Điện thoại, máy tính, màn hình',
        categoryKey: 'device',
        colorHex: '#0284C7',
        nodes: [
          { label: 'スマホ', reading: 'スマホ', romaji: 'sumaho', meaningVi: 'Điện thoại thông minh', wordType: '名詞', jlpt: 'N4', relationType: 'CATEGORY_MEMBER' },
          { label: 'パソコン', reading: 'パソコン', romaji: 'pasokon', meaningVi: 'Máy tính cá nhân', wordType: '名詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
          { label: '画面', reading: 'がめん', romaji: 'gamen', hanViet: 'HỌA DIỆN', meaningVi: 'Màn hình', wordType: '名詞', jlpt: 'N3', relationType: 'PART_WHOLE' },
          { label: '充電', reading: 'じゅうでん', romaji: 'juuden', hanViet: 'SUNG ĐIỆN', meaningVi: 'Sạc pin', wordType: '名詞・する', jlpt: 'N3', relationType: 'SAME_CONTEXT' },
        ],
      },
      {
        label: 'Thao tác số (操作)',
        reading: 'そうさ',
        meaningVi: 'Tìm kiếm, gửi, lưu, xóa',
        categoryKey: 'action',
        colorHex: '#16A34A',
        nodes: [
          { label: '検索する', reading: 'けんさくする', romaji: 'kensaku suru', hanViet: 'KIỂM SÁCH', meaningVi: 'Tìm kiếm (Google...)', wordType: '動詞 (Nhóm 3)', jlpt: 'N3', relationType: 'ACTION_RELATION' },
          { label: '送信する', reading: 'そうしんする', romaji: 'soushin suru', hanViet: 'TỐNG TÍN', meaningVi: 'Gửi tin nhắn / email', wordType: '動詞 (Nhóm 3)', jlpt: 'N3', relationType: 'ACTION_RELATION' },
          { label: '保存する', reading: 'ほぞんする', romaji: 'hozon suru', hanViet: 'BẢO TỒN', meaningVi: 'Lưu lại (file, ảnh)', wordType: '動詞 (Nhóm 3)', jlpt: 'N3', relationType: 'ACTION_RELATION' },
          { label: '削除する', reading: 'さくじょする', romaji: 'sakujo suru', hanViet: 'TƯỚC TRỪ', meaningVi: 'Xóa bỏ', wordType: '動詞 (Nhóm 3)', jlpt: 'N2', relationType: 'ANTONYM', antonymOf: '保存する' },
        ],
      },
    ],
  },
  {
    slug: 'semantic-time-schedule',
    title: '時間・予定',
    titleReading: 'じかん・よてい',
    meaningVi: 'Thời gian & Lịch trình (Hẹn · Trễ · Quản lý)',
    jlptLevel: 'N4',
    description: 'Mạng lưới từ vựng về kế hoạch, đúng giờ, trễ hẹn và quản lý lịch trình.',
    mnemonicVi: 'Nhớ cặp đối lập: 間に合う (kịp giờ) ↔ 遅刻する (đi trễ); 忙しい (bận) ↔ 暇 (rảnh).',
    branches: [
      {
        label: 'Hành động quản lý lịch',
        reading: 'よてい',
        meaningVi: 'Lên lịch, kịp giờ, trễ, hoãn',
        categoryKey: 'action',
        colorHex: '#2563EB',
        nodes: [
          { label: '間に合う', reading: 'まにあう', romaji: 'maniau', meaningVi: 'Kịp giờ', wordType: '自動詞 (Nhóm 1)', jlpt: 'N4', exampleJa: '電車に間に合いました。', exampleVi: 'Tôi đã kịp chuyến tàu.', relationType: 'ACTION_RELATION' },
          { label: '遅刻する', reading: 'ちこくする', romaji: 'chikoku suru', hanViet: 'TRÌ KHẮC', meaningVi: 'Đi trễ / muộn giờ', wordType: '動詞 (Nhóm 3)', jlpt: 'N4', relationType: 'ANTONYM', antonymOf: '間に合う' },
          { label: '延期する', reading: 'えんきする', romaji: 'enki suru', hanViet: 'DIÊN KỲ', meaningVi: 'Hoãn sang ngày khác', wordType: '動詞 (Nhóm 3)', jlpt: 'N3', relationType: 'ACTION_RELATION' },
          { label: '締切', reading: 'しめきり', romaji: 'shimekiri', meaningVi: 'Hạn chót (deadline)', wordType: '名詞', jlpt: 'N3', relationType: 'SAME_CONTEXT' },
        ],
      },
      {
        label: 'Trạng thái bận / rảnh',
        reading: 'じょうたい',
        meaningVi: 'Bận rộn, rảnh rỗi, gấp gáp',
        categoryKey: 'state',
        colorHex: '#EA580C',
        nodes: [
          { label: '忙しい', reading: 'いそがしい', romaji: 'isogashii', meaningVi: 'Bận rộn', wordType: 'い形容詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
          { label: '暇', reading: 'ひま', romaji: 'hima', hanViet: 'HẠ', meaningVi: 'Rảnh rỗi', wordType: 'な形容詞', jlpt: 'N5', relationType: 'ANTONYM', antonymOf: '忙しい' },
          { label: '余裕', reading: 'よゆう', romaji: 'yoyuu', hanViet: 'DƯ DỤ', meaningVi: 'Dư dả (thời gian/tiền bạc)', wordType: '名詞', jlpt: 'N3', relationType: 'RELATED_MEANING' },
        ],
      },
    ],
  },
];

async function main() {
  let mapsCreated = 0;
  let nodesCreated = 0;

  for (const mm of EXPANDED_SEMANTIC_MAPS) {
    const existing = await queryOne<IdRow>(`SELECT id FROM mind_maps WHERE slug = ?`, [mm.slug]);
    if (existing) continue;

    const mRes = await executeSql(
      `INSERT INTO mind_maps (slug, title, title_reading, meaning_vi, map_type, jlpt_level, description, mnemonic_vi, status, verification_status)
       VALUES (?, ?, ?, ?, 'SEMANTIC_NETWORK', ?, ?, ?, 'ACTIVE', 'VERIFIED')`,
      [mm.slug, mm.title, mm.titleReading, mm.meaningVi, mm.jlptLevel, mm.description, mm.mnemonicVi]
    );
    const mapId = mRes.insertId;
    mapsCreated++;

    const rootRes = await executeSql(
      `INSERT INTO mind_map_nodes (mindmap_id, parent_id, node_type, label, reading, meaning_vi, jlpt_level, category_key, color_hex, display_order, verification_status)
       VALUES (?, NULL, 'ROOT', ?, ?, ?, ?, 'root', '#E91E63', 1, 'VERIFIED')`,
      [mapId, mm.title, mm.titleReading, mm.meaningVi, mm.jlptLevel]
    );
    const rootNodeId = rootRes.insertId;
    nodesCreated++;

    const nodeIdByLabel = new Map<string, number>();

    for (let bi = 0; bi < mm.branches.length; bi++) {
      const br = mm.branches[bi]!;
      const bRes = await executeSql(
        `INSERT INTO mind_map_nodes (mindmap_id, parent_id, node_type, label, reading, meaning_vi, category_key, color_hex, display_order, verification_status)
         VALUES (?, ?, 'BRANCH', ?, ?, ?, ?, ?, ?, 'VERIFIED')`,
        [mapId, rootNodeId, br.label, br.reading, br.meaningVi, br.categoryKey, br.colorHex, bi + 1]
      );
      const branchId = bRes.insertId;
      nodesCreated++;

      for (let ni = 0; ni < br.nodes.length; ni++) {
        const nd = br.nodes[ni]!;
        const vocabMatch = await queryOne<IdRow>(
          `SELECT id FROM vocabulary WHERE kanji = ? OR hiragana = ? LIMIT 1`,
          [nd.label, nd.reading]
        );
        const nRes = await executeSql(
          `INSERT INTO mind_map_nodes (
             mindmap_id, parent_id, vocabulary_id, node_type, label, reading, romaji, han_viet,
             meaning_vi, word_type_label, jlpt_level, category_key, color_hex,
             example_ja, example_vi, display_order, verification_status
           ) VALUES (?, ?, ?, 'WORD', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED')`,
          [
            mapId,
            branchId,
            vocabMatch?.id ?? null,
            nd.label,
            nd.reading,
            nd.romaji ?? null,
            nd.hanViet ?? null,
            nd.meaningVi,
            nd.wordType ?? null,
            nd.jlpt ?? null,
            br.categoryKey,
            br.colorHex,
            nd.exampleJa ?? null,
            nd.exampleVi ?? null,
            ni + 1,
          ]
        );
        nodeIdByLabel.set(nd.label, nRes.insertId);
        nodesCreated++;

        await executeSql(
          `INSERT INTO mind_map_relations (mindmap_id, source_node_id, target_node_id, relation_type, description, verification_status, source)
           VALUES (?, ?, ?, ?, ?, 'VERIFIED', 'LINGUISTIC_VERIFIED')`,
          [mapId, branchId, nRes.insertId, nd.relationType ?? 'RELATED_MEANING', `${br.label} → ${nd.label}`]
        );

        if (nd.antonymOf && nodeIdByLabel.has(nd.antonymOf)) {
          await executeSql(
            `INSERT INTO mind_map_relations (mindmap_id, source_node_id, target_node_id, relation_type, description, verification_status, source)
             VALUES (?, ?, ?, 'ANTONYM', ?, 'VERIFIED', 'LINGUISTIC_VERIFIED')`,
            [mapId, nodeIdByLabel.get(nd.antonymOf)!, nRes.insertId, `Trái nghĩa: ${nd.antonymOf} ↔ ${nd.label}`]
          );
        }
      }
    }
  }

  console.log(`✅ Expanded Semantic Mind Maps: +${mapsCreated} maps, +${nodesCreated} nodes.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ seedExpandedSemanticMindMaps failed:', err);
  process.exit(1);
});
