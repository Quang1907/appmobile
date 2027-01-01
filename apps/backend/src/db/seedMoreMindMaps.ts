import type { RowDataPacket } from "mysql2";
import { executeSql, queryOne } from "./pool.js";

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
  mapType: "KANJI_ROOT" | "SEMANTIC_NETWORK";
  rootKanjiChar?: string;
  jlptLevel: string;
  description: string;
  mnemonicVi: string;
  branches: SeedBranch[];
}

const MORE_MIND_MAPS: SeedMindMap[] = [
  {
    slug: "semantic-emotions",
    title: "感情",
    titleReading: "かんじょう",
    meaningVi: "Cảm xúc (Vui · Buồn · Giận · Lo lắng)",
    mapType: "SEMANTIC_NETWORK",
    jlptLevel: "N4",
    description:
      "Mạng lưới từ vựng miêu tả cảm xúc tích cực, tiêu cực và trạng thái tâm lý trong giao tiếp hằng ngày.",
    mnemonicVi:
      "Tính từ cảm xúc (嬉しい, 悲しい, 怖い) khi nói về người khác thường thêm がっている hoặc そうだ.",
    branches: [
      {
        label: "Vui & Hạnh phúc (喜び)",
        reading: "よろこび",
        meaningVi: "Cảm xúc tích cực",
        categoryKey: "positive",
        colorHex: "#16A34A",
        nodes: [
          {
            label: "嬉しい",
            reading: "うれしい",
            romaji: "ureshii",
            meaningVi: "Vui mừng (nhận tin tốt)",
            wordType: "い形容詞",
            jlpt: "N5",
            exampleJa: "合格して嬉しいです。",
            exampleVi: "Tôi rất vui vì đã đỗ.",
            relationType: "SYNONYM",
          },
          {
            label: "楽しい",
            reading: "たのしい",
            romaji: "tanoshii",
            meaningVi: "Vui vẻ (trải nghiệm thú vị)",
            wordType: "い形容詞",
            jlpt: "N5",
            relationType: "SYNONYM",
          },
          {
            label: "幸せ",
            reading: "しあわせ",
            romaji: "shiawase",
            hanViet: "HẠNH",
            meaningVi: "Hạnh phúc",
            wordType: "な形容詞",
            jlpt: "N4",
            relationType: "RELATED_MEANING",
          },
          {
            label: "安心する",
            reading: "あんしんする",
            romaji: "anshin suru",
            hanViet: "AN TÂM",
            meaningVi: "Yên tâm",
            wordType: "動詞 (Nhóm 3)",
            jlpt: "N4",
            relationType: "ACTION_RELATION",
          },
        ],
      },
      {
        label: "Buồn & Cô đơn (悲しみ)",
        reading: "かなしみ",
        meaningVi: "Cảm xúc trầm lắng",
        categoryKey: "negative",
        colorHex: "#2563EB",
        nodes: [
          {
            label: "悲しい",
            reading: "かなしい",
            romaji: "kanashii",
            meaningVi: "Buồn bã",
            wordType: "い形容詞",
            jlpt: "N4",
            relationType: "ANTONYM",
            antonymOf: "嬉しい",
          },
          {
            label: "寂しい",
            reading: "さびしい",
            romaji: "sabishii",
            meaningVi: "Cô đơn / trống vắng",
            wordType: "い形容詞",
            jlpt: "N4",
            relationType: "RELATED_MEANING",
          },
          {
            label: "がっかりする",
            reading: "がっかりする",
            romaji: "gakkari suru",
            meaningVi: "Thất vọng",
            wordType: "動詞 (Nhóm 3)",
            jlpt: "N3",
            relationType: "ACTION_RELATION",
          },
        ],
      },
      {
        label: "Giận & Lo lắng (怒り・不安)",
        reading: "いかり・ふあん",
        meaningVi: "Căng thẳng, tức giận, sợ hãi",
        categoryKey: "stress",
        colorHex: "#DC2626",
        nodes: [
          {
            label: "怒る",
            reading: "おこる",
            romaji: "okoru",
            meaningVi: "Tức giận",
            wordType: "自動詞 (Nhóm 1)",
            jlpt: "N4",
            relationType: "ACTION_RELATION",
          },
          {
            label: "心配する",
            reading: "しんぱいする",
            romaji: "shinpai suru",
            hanViet: "TÂM PHỐI",
            meaningVi: "Lo lắng",
            wordType: "動詞 (Nhóm 3)",
            jlpt: "N4",
            relationType: "ANTONYM",
            antonymOf: "安心する",
          },
          {
            label: "緊張する",
            reading: "きんちょうする",
            romaji: "kinchou suru",
            hanViet: "KHẨN TRƯƠNG",
            meaningVi: "Hồi hộp / căng thẳng",
            wordType: "動詞 (Nhóm 3)",
            jlpt: "N3",
            relationType: "ACTION_RELATION",
          },
          {
            label: "怖い",
            reading: "こわい",
            romaji: "kowai",
            meaningVi: "Sợ hãi / đáng sợ",
            wordType: "い形容詞",
            jlpt: "N4",
            relationType: "RELATED_MEANING",
          },
        ],
      },
    ],
  },
  {
    slug: "semantic-cooking-taste",
    title: "料理・味",
    titleReading: "りょうり・あじ",
    meaningVi: "Nấu ăn & Hương vị (Vị giác · Chế biến)",
    mapType: "SEMANTIC_NETWORK",
    jlptLevel: "N5",
    description:
      "Mạng lưới từ vựng miêu tả vị món ăn và các động từ nấu nướng cơ bản.",
    mnemonicVi:
      "5 vị cơ bản: 甘い (ngọt), 辛い (cay), 酸っぱい (chua), 苦い (đắng), しょっぱい (mặn).",
    branches: [
      {
        label: "Vị giác (味)",
        reading: "あじ",
        meaningVi: "Tính từ miêu tả hương vị",
        categoryKey: "taste",
        colorHex: "#EA580C",
        nodes: [
          {
            label: "美味しい",
            reading: "おいしい",
            romaji: "oishii",
            meaningVi: "Ngon",
            wordType: "い形容詞",
            jlpt: "N5",
            relationType: "RELATED_MEANING",
          },
          {
            label: "甘い",
            reading: "あまい",
            romaji: "amai",
            meaningVi: "Ngọt",
            wordType: "い形容詞",
            jlpt: "N5",
            relationType: "CATEGORY_MEMBER",
          },
          {
            label: "辛い",
            reading: "からい",
            romaji: "karai",
            meaningVi: "Cay",
            wordType: "い形容詞",
            jlpt: "N5",
            relationType: "CATEGORY_MEMBER",
          },
          {
            label: "酸っぱい",
            reading: "すっぱい",
            romaji: "suppai",
            meaningVi: "Chua",
            wordType: "い形容詞",
            jlpt: "N4",
            relationType: "CATEGORY_MEMBER",
          },
          {
            label: "苦い",
            reading: "にがい",
            romaji: "nigai",
            meaningVi: "Đắng",
            wordType: "い形容詞",
            jlpt: "N4",
            relationType: "CATEGORY_MEMBER",
          },
          {
            label: "しょっぱい",
            reading: "しょっぱい",
            romaji: "shoppai",
            meaningVi: "Mặn",
            wordType: "い形容詞",
            jlpt: "N4",
            relationType: "CATEGORY_MEMBER",
          },
        ],
      },
      {
        label: "Cách chế biến (調理)",
        reading: "ちょうり",
        meaningVi: "Động từ nấu ăn",
        categoryKey: "action",
        colorHex: "#16A34A",
        nodes: [
          {
            label: "切る",
            reading: "きる",
            romaji: "kiru",
            meaningVi: "Cắt / thái",
            wordType: "他動詞 (Nhóm 1)",
            jlpt: "N5",
            relationType: "ACTION_RELATION",
          },
          {
            label: "焼く",
            reading: "やく",
            romaji: "yaku",
            meaningVi: "Nướng / rán áp chảo",
            wordType: "他動詞 (Nhóm 1)",
            jlpt: "N4",
            relationType: "ACTION_RELATION",
          },
          {
            label: "煮る",
            reading: "にる",
            romaji: "niru",
            meaningVi: "Kho / ninh / hầm",
            wordType: "他動詞 (Nhóm 2)",
            jlpt: "N3",
            relationType: "ACTION_RELATION",
          },
          {
            label: "炒める",
            reading: "いためる",
            romaji: "itameru",
            meaningVi: "Xào",
            wordType: "他動詞 (Nhóm 2)",
            jlpt: "N3",
            relationType: "ACTION_RELATION",
          },
          {
            label: "揚げる",
            reading: "あげる",
            romaji: "ageru",
            meaningVi: "Chiên ngập dầu (Tempura)",
            wordType: "他動詞 (Nhóm 2)",
            jlpt: "N3",
            relationType: "ACTION_RELATION",
          },
        ],
      },
    ],
  },
  {
    slug: "semantic-shopping",
    title: "買い物",
    titleReading: "かいもの",
    meaningVi: "Mua sắm (Giá cả · Thanh toán · Cửa hàng)",
    mapType: "SEMANTIC_NETWORK",
    jlptLevel: "N5",
    description:
      "Mạng lưới từ vựng thực tế khi đi siêu thị, trung tâm thương mại và combini tại Nhật.",
    mnemonicVi:
      "Phân biệt 安い (rẻ) ↔ 高い (đắt); 払う (trả tiền) → レシート (hóa đơn) + お釣り (tiền thừa).",
    branches: [
      {
        label: "Giá cả & Khuyến mãi",
        reading: "ねだん",
        meaningVi: "Đắt, rẻ, giảm giá",
        categoryKey: "price",
        colorHex: "#D97706",
        nodes: [
          {
            label: "安い",
            reading: "やすい",
            romaji: "yasui",
            meaningVi: "Rẻ",
            wordType: "い形容詞",
            jlpt: "N5",
            relationType: "CATEGORY_MEMBER",
          },
          {
            label: "高い",
            reading: "たかい",
            romaji: "takai",
            meaningVi: "Đắt",
            wordType: "い形容詞",
            jlpt: "N5",
            relationType: "ANTONYM",
            antonymOf: "安い",
          },
          {
            label: "割引",
            reading: "わりびき",
            romaji: "waribiki",
            meaningVi: "Giảm giá",
            wordType: "名詞",
            jlpt: "N3",
            relationType: "RELATED_MEANING",
          },
          {
            label: "半額",
            reading: "はんがく",
            romaji: "hangaku",
            meaningVi: "Giảm 50% (nửa giá)",
            wordType: "名詞",
            jlpt: "N3",
            relationType: "RELATED_MEANING",
          },
        ],
      },
      {
        label: "Hành động mua sắm",
        reading: "こうどう",
        meaningVi: "Chọn, thử, trả tiền",
        categoryKey: "action",
        colorHex: "#16A34A",
        nodes: [
          {
            label: "選ぶ",
            reading: "えらぶ",
            romaji: "erabu",
            meaningVi: "Lựa chọn",
            wordType: "他動詞 (Nhóm 1)",
            jlpt: "N4",
            relationType: "ACTION_RELATION",
          },
          {
            label: "試着する",
            reading: "しちゃくする",
            romaji: "shichaku suru",
            meaningVi: "Mặc thử đồ",
            wordType: "動詞 (Nhóm 3)",
            jlpt: "N3",
            relationType: "ACTION_RELATION",
          },
          {
            label: "払う",
            reading: "はらう",
            romaji: "harau",
            meaningVi: "Thanh toán / trả tiền",
            wordType: "他動詞 (Nhóm 1)",
            jlpt: "N4",
            relationType: "ACTION_RELATION",
          },
          {
            label: "返品する",
            reading: "へんぴんする",
            romaji: "henpin suru",
            meaningVi: "Trả hàng",
            wordType: "動詞 (Nhóm 3)",
            jlpt: "N2",
            relationType: "ACTION_RELATION",
          },
        ],
      },
      {
        label: "Tại quầy thu ngân",
        reading: "レジ",
        meaningVi: "Đồ vật khi thanh toán",
        categoryKey: "place",
        colorHex: "#7C3AED",
        nodes: [
          {
            label: "レジ",
            reading: "レジ",
            romaji: "reji",
            meaningVi: "Quầy thu ngân",
            wordType: "名詞",
            jlpt: "N4",
            relationType: "SAME_CONTEXT",
          },
          {
            label: "レシート",
            reading: "レシート",
            romaji: "reshiito",
            meaningVi: "Hóa đơn",
            wordType: "名詞",
            jlpt: "N4",
            relationType: "SAME_CONTEXT",
          },
          {
            label: "お釣り",
            reading: "おつり",
            romaji: "otsuri",
            meaningVi: "Tiền thừa",
            wordType: "名詞",
            jlpt: "N4",
            relationType: "SAME_CONTEXT",
          },
          {
            label: "レジ袋",
            reading: "レジぶくろ",
            romaji: "rejibukuro",
            meaningVi: "Túi nilon đựng đồ",
            wordType: "名詞",
            jlpt: "N3",
            relationType: "SAME_CONTEXT",
          },
        ],
      },
    ],
  },
  {
    slug: "semantic-hospital-health",
    title: "病院・体調",
    titleReading: "びょういん・たいちょう",
    meaningVi: "Bệnh viện & Sức khỏe (Triệu chứng · Điều trị)",
    mapType: "SEMANTIC_NETWORK",
    jlptLevel: "N4",
    description:
      "Mạng lưới từ vựng sinh tồn khi bị ốm và đi khám bệnh tại Nhật Bản.",
    mnemonicVi:
      "Cụm hay dùng: 熱がある (bị sốt), 咳が出る (bị ho), 薬を飲む (uống thuốc — dùng 飲む chứ không dùng 食べる!).",
    branches: [
      {
        label: "Triệu chứng (症状)",
        reading: "しょうじょう",
        meaningVi: "Mô tả tình trạng bệnh",
        categoryKey: "symptom",
        colorHex: "#DC2626",
        nodes: [
          {
            label: "風邪",
            reading: "かぜ",
            romaji: "kaze",
            hanViet: "PHONG TÀ",
            meaningVi: "Cảm cúm",
            wordType: "名詞",
            jlpt: "N5",
            relationType: "CATEGORY_MEMBER",
          },
          {
            label: "熱がある",
            reading: "ねつがある",
            romaji: "netsu ga aru",
            meaningVi: "Bị sốt",
            wordType: "表現",
            jlpt: "N4",
            relationType: "ACTION_RELATION",
          },
          {
            label: "頭が痛い",
            reading: "あたまがいたい",
            romaji: "atama ga itai",
            meaningVi: "Đau đầu",
            wordType: "表現",
            jlpt: "N5",
            relationType: "ACTION_RELATION",
          },
          {
            label: "咳が出る",
            reading: "せきがでる",
            romaji: "seki ga deru",
            meaningVi: "Bị ho",
            wordType: "表現",
            jlpt: "N3",
            relationType: "ACTION_RELATION",
          },
        ],
      },
      {
        label: "Khám & Điều trị (治療)",
        reading: "ちりょう",
        meaningVi: "Hành động tại bệnh viện",
        categoryKey: "treatment",
        colorHex: "#16A34A",
        nodes: [
          {
            label: "診察",
            reading: "しんさつ",
            romaji: "shinsatsu",
            hanViet: "CHẨN SÁT",
            meaningVi: "Khám bệnh",
            wordType: "名詞・する",
            jlpt: "N3",
            relationType: "SAME_CONTEXT",
          },
          {
            label: "薬を飲む",
            reading: "くすりをのむ",
            romaji: "kusuri o nomu",
            meaningVi: "Uống thuốc",
            wordType: "表現",
            jlpt: "N5",
            relationType: "ACTION_RELATION",
          },
          {
            label: "注射",
            reading: "ちゅうしゃ",
            romaji: "chuusha",
            hanViet: "CHÚ XẠ",
            meaningVi: "Tiêm thuốc",
            wordType: "名詞・する",
            jlpt: "N4",
            relationType: "SAME_CONTEXT",
          },
          {
            label: "治る",
            reading: "なおる",
            romaji: "naoru",
            meaningVi: "Khỏi bệnh (自動詞)",
            wordType: "自動詞 (Nhóm 1)",
            jlpt: "N4",
            relationType: "ACTION_RELATION",
          },
        ],
      },
    ],
  },
  {
    slug: "semantic-work-office",
    title: "仕事・会社",
    titleReading: "しごと・かいしゃ",
    meaningVi: "Công việc & Công sở (Chức vụ · Tác vụ)",
    mapType: "SEMANTIC_NETWORK",
    jlptLevel: "N4",
    description:
      "Mạng lưới từ vựng môi trường làm việc tại doanh nghiệp Nhật Bản.",
    mnemonicVi:
      "Quy tắc vàng công sở Nhật: 報・連・相 = 報告 (báo cáo) · 連絡 (liên lạc) · 相談 (thảo luận).",
    branches: [
      {
        label: "Nhân sự & Chức vụ",
        reading: "やくしょく",
        meaningVi: "Quan hệ trong công ty",
        categoryKey: "people",
        colorHex: "#2563EB",
        nodes: [
          {
            label: "社長",
            reading: "しゃちょう",
            romaji: "shachou",
            hanViet: "XÃ TRƯỞNG",
            meaningVi: "Giám đốc công ty",
            wordType: "名詞",
            jlpt: "N4",
            relationType: "CATEGORY_MEMBER",
          },
          {
            label: "上司",
            reading: "じょうし",
            romaji: "joushi",
            hanViet: "THƯỢNG TI",
            meaningVi: "Cấp trên",
            wordType: "名詞",
            jlpt: "N3",
            relationType: "CATEGORY_MEMBER",
          },
          {
            label: "部下",
            reading: "ぶか",
            romaji: "buka",
            hanViet: "BỘ HẠ",
            meaningVi: "Cấp dưới",
            wordType: "名詞",
            jlpt: "N3",
            relationType: "ANTONYM",
            antonymOf: "上司",
          },
          {
            label: "同僚",
            reading: "どうりょう",
            romaji: "douryou",
            hanViet: "ĐỒNG LIÊU",
            meaningVi: "Đồng nghiệp",
            wordType: "名詞",
            jlpt: "N3",
            relationType: "CATEGORY_MEMBER",
          },
        ],
      },
      {
        label: "Hành động công sở (報連相)",
        reading: "ほうれんそう",
        meaningVi: "Báo cáo, liên lạc, họp, tăng ca",
        categoryKey: "action",
        colorHex: "#16A34A",
        nodes: [
          {
            label: "報告する",
            reading: "ほうこくする",
            romaji: "houkoku suru",
            hanViet: "BÁO CÁO",
            meaningVi: "Báo cáo",
            wordType: "動詞 (Nhóm 3)",
            jlpt: "N3",
            relationType: "ACTION_RELATION",
          },
          {
            label: "連絡する",
            reading: "れんらくする",
            romaji: "renraku suru",
            hanViet: "LIÊN LẠC",
            meaningVi: "Liên lạc",
            wordType: "動詞 (Nhóm 3)",
            jlpt: "N4",
            relationType: "ACTION_RELATION",
          },
          {
            label: "相談する",
            reading: "そうだんする",
            romaji: "soudan suru",
            hanViet: "TƯƠNG ĐÀM",
            meaningVi: "Bàn bạc / hỏi ý kiến",
            wordType: "動詞 (Nhóm 3)",
            jlpt: "N4",
            relationType: "ACTION_RELATION",
          },
          {
            label: "残業する",
            reading: "ざんぎょうする",
            romaji: "zangyou suru",
            hanViet: "TÀN NGHIỆP",
            meaningVi: "Làm thêm giờ (tăng ca)",
            wordType: "動詞 (Nhóm 3)",
            jlpt: "N3",
            relationType: "ACTION_RELATION",
          },
        ],
      },
    ],
  },
  {
    slug: "kanji-mizu-water",
    title: "水",
    titleReading: "音: スイ / 訓: みず",
    meaningVi: "THỦY — Nước, Thiên nhiên & Đời sống",
    mapType: "KANJI_ROOT",
    rootKanjiChar: "水",
    jlptLevel: "N5",
    description:
      "Sơ đồ từ gốc mở rộng từ chữ Kanji 水 (Thủy) sang các nhánh đời sống & thiên nhiên.",
    mnemonicVi:
      "スイ xuất hiện trong hầu hết từ ghép Hán-Nhật (水道, 水泳, 水曜日); みず dùng độc lập nghĩa là nước lạnh.",
    branches: [
      {
        label: "Đời sống & Sinh hoạt",
        reading: "せいかつ",
        meaningVi: "Từ ghép quen thuộc hằng ngày",
        categoryKey: "life",
        colorHex: "#0284C7",
        nodes: [
          {
            label: "水曜日",
            reading: "すいようび",
            romaji: "suiyoubi",
            hanViet: "THỦY DIỆU NHẬT",
            meaningVi: "Thứ Tư",
            wordType: "名詞",
            jlpt: "N5",
            relationType: "COMPOUND_WORD",
          },
          {
            label: "水道",
            reading: "すいどう",
            romaji: "suidou",
            hanViet: "THỦY ĐẠO",
            meaningVi: "Nước máy / hệ thống cấp nước",
            wordType: "名詞",
            jlpt: "N4",
            relationType: "COMPOUND_WORD",
          },
          {
            label: "水泳",
            reading: "すいえい",
            romaji: "suiei",
            hanViet: "THỦY VỊNH",
            meaningVi: "Bơi lội",
            wordType: "名詞・する",
            jlpt: "N4",
            relationType: "COMPOUND_WORD",
          },
          {
            label: "水着",
            reading: "みずぎ",
            romaji: "mizugi",
            hanViet: "THỦY TRƯỚC",
            meaningVi: "Đồ bơi",
            wordType: "名詞",
            jlpt: "N3",
            relationType: "COMPOUND_WORD",
          },
        ],
      },
      {
        label: "Thiên nhiên & Khoa học",
        reading: "しぜん",
        meaningVi: "Từ ghép liên quan đến nước trong tự nhiên",
        categoryKey: "nature",
        colorHex: "#16A34A",
        nodes: [
          {
            label: "地下水",
            reading: "ちかすい",
            romaji: "chikasui",
            hanViet: "ĐỊA HẠ THỦY",
            meaningVi: "Nước ngầm",
            wordType: "名詞",
            jlpt: "N2",
            relationType: "COMPOUND_WORD",
          },
          {
            label: "洪水",
            reading: "こうずい",
            romaji: "kouzui",
            hanViet: "HỒNG THỦY",
            meaningVi: "Lũ lụt",
            wordType: "名詞",
            jlpt: "N2",
            relationType: "COMPOUND_WORD",
          },
          {
            label: "水分",
            reading: "すいぶん",
            romaji: "suibun",
            hanViet: "THỦY PHÂN",
            meaningVi: "Độ ẩm / lượng nước trong cơ thể",
            wordType: "名詞",
            jlpt: "N3",
            relationType: "COMPOUND_WORD",
          },
        ],
      },
    ],
  },
];

async function main() {
  let mapsCreated = 0;
  let nodesCreated = 0;

  for (const mm of MORE_MIND_MAPS) {
    const existing = await queryOne<IdRow>(
      `SELECT id FROM mind_maps WHERE slug = ?`,
      [mm.slug],
    );
    if (existing) continue;

    let rootKanjiId: number | null = null;
    if (mm.rootKanjiChar) {
      const k = await queryOne<IdRow>(
        `SELECT id FROM kanji WHERE character_ja = ? LIMIT 1`,
        [mm.rootKanjiChar],
      );
      rootKanjiId = k?.id ?? null;
    }

    const mRes = await executeSql(
      `INSERT INTO mind_maps (slug, title, title_reading, meaning_vi, map_type, root_kanji_id, jlpt_level, description, mnemonic_vi, status, verification_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'VERIFIED')`,
      [
        mm.slug,
        mm.title,
        mm.titleReading,
        mm.meaningVi,
        mm.mapType,
        rootKanjiId,
        mm.jlptLevel,
        mm.description,
        mm.mnemonicVi,
      ],
    );
    const mapId = mRes.insertId;
    mapsCreated++;

    const rootRes = await executeSql(
      `INSERT INTO mind_map_nodes (mindmap_id, parent_id, kanji_id, node_type, label, reading, meaning_vi, jlpt_level, category_key, color_hex, display_order, verification_status)
       VALUES (?, NULL, ?, 'ROOT', ?, ?, ?, ?, 'root', '#E91E63', 1, 'VERIFIED')`,
      [
        mapId,
        rootKanjiId,
        mm.title,
        mm.titleReading,
        mm.meaningVi,
        mm.jlptLevel,
      ],
    );
    const rootNodeId = rootRes.insertId;
    nodesCreated++;

    const nodeIdByLabel = new Map<string, number>();

    for (let bi = 0; bi < mm.branches.length; bi++) {
      const br = mm.branches[bi]!;
      const bRes = await executeSql(
        `INSERT INTO mind_map_nodes (mindmap_id, parent_id, node_type, label, reading, meaning_vi, category_key, color_hex, display_order, verification_status)
         VALUES (?, ?, 'BRANCH', ?, ?, ?, ?, ?, ?, 'VERIFIED')`,
        [
          mapId,
          rootNodeId,
          br.label,
          br.reading,
          br.meaningVi,
          br.categoryKey,
          br.colorHex,
          bi + 1,
        ],
      );
      const branchId = bRes.insertId;
      nodesCreated++;

      for (let ni = 0; ni < br.nodes.length; ni++) {
        const nd = br.nodes[ni]!;
        const vocabMatch = await queryOne<IdRow>(
          `SELECT id FROM vocabulary WHERE kanji = ? OR hiragana = ? LIMIT 1`,
          [nd.label, nd.reading],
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
          ],
        );
        nodeIdByLabel.set(nd.label, nRes.insertId);
        nodesCreated++;

        await executeSql(
          `INSERT INTO mind_map_relations (mindmap_id, source_node_id, target_node_id, relation_type, description, verification_status, source)
           VALUES (?, ?, ?, ?, ?, 'VERIFIED', 'LINGUISTIC_VERIFIED')`,
          [
            mapId,
            branchId,
            nRes.insertId,
            nd.relationType ?? "RELATED_MEANING",
            `${br.label} → ${nd.label}`,
          ],
        );

        if (nd.antonymOf && nodeIdByLabel.has(nd.antonymOf)) {
          await executeSql(
            `INSERT INTO mind_map_relations (mindmap_id, source_node_id, target_node_id, relation_type, description, verification_status, source)
             VALUES (?, ?, ?, 'ANTONYM', ?, 'VERIFIED', 'LINGUISTIC_VERIFIED')`,
            [
              mapId,
              nodeIdByLabel.get(nd.antonymOf)!,
              nRes.insertId,
              `Trái nghĩa: ${nd.antonymOf} ↔ ${nd.label}`,
            ],
          );
        }
      }
    }
  }

  console.log(`✅ Added ${mapsCreated} new Mind Maps (${nodesCreated} nodes).`);
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ seedMoreMindMaps failed:", err);
  process.exit(1);
});
