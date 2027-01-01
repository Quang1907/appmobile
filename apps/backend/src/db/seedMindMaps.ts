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
  usageNoteVi?: string;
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
  mapType: 'KANJI_ROOT' | 'SEMANTIC_NETWORK';
  rootKanjiChar?: string;
  jlptLevel: string;
  description: string;
  mnemonicVi: string;
  branches: SeedBranch[];
}

const MIND_MAPS_SEED: SeedMindMap[] = [
  {
    slug: 'kanji-kin-money-gold',
    title: '金',
    titleReading: 'キン・コン / かね・かな',
    meaningVi: 'KIM — Tiền bạc, Vàng, Kim loại & Đời sống',
    mapType: 'KANJI_ROOT',
    rootKanjiChar: '金',
    jlptLevel: 'N5',
    description: 'Sơ đồ từ gốc mở rộng toàn diện từ chữ Kanji 金 (Kim) sang 3 nhánh thực tế: Tài chính, Kim loại & Đời sống.',
    mnemonicVi: 'Mẹo đọc: きん thường xuất hiện trong từ ghép Hán-Nhật (現金, 貯金, 金曜日); かね dùng cho tiền bạc (お金, 金持ち); かな xuất hiện trong từ cố định (金槌, 金縛り).',
    branches: [
      {
        label: 'Cách đọc (読み方)',
        reading: 'よみかた',
        meaningVi: 'Âm On & Âm Kun cốt lõi',
        categoryKey: 'reading',
        colorHex: '#2563EB',
        nodes: [
          { label: '音読み：キン・コン', reading: 'きん・こん', meaningVi: 'Âm On — dùng trong từ ghép Hán-Nhật', usageNoteVi: 'Ví dụ: 現金 (げんきん), 金色 (きんいろ), 金剛 (こんごう).', relationType: 'SAME_READING' },
          { label: '訓読み：かね・かな', reading: 'かね・かな', meaningVi: 'Âm Kun — dùng độc lập nghĩa là tiền hoặc kim loại', usageNoteVi: 'Ví dụ: お金 (おかね), 金持ち (かねもち), 金槌 (かなづち).', relationType: 'SAME_READING' },
        ],
      },
      {
        label: 'Tiền bạc & Tài chính',
        reading: 'おかね・きんゆう',
        meaningVi: 'Từ vựng tiền tệ & giao dịch',
        categoryKey: 'finance',
        colorHex: '#D97706',
        nodes: [
          { label: 'お金', reading: 'おかね', romaji: 'okane', hanViet: 'KIM', meaningVi: 'Tiền', wordType: '名詞', jlpt: 'N5', exampleJa: 'お金を貯めます。', exampleVi: 'Tôi tiết kiệm tiền.', relationType: 'COMPOUND_WORD' },
          { label: '現金', reading: 'げんきん', romaji: 'genkin', hanViet: 'HIỆN KIM', meaningVi: 'Tiền mặt', wordType: '名詞', jlpt: 'N4', exampleJa: '現金で払います。', exampleVi: 'Tôi trả bằng tiền mặt.', relationType: 'COMPOUND_WORD' },
          { label: '金額', reading: 'きんがく', romaji: 'kingaku', hanViet: 'KIM NGẠCH', meaningVi: 'Số tiền', wordType: '名詞', jlpt: 'N3', relationType: 'COMPOUND_WORD' },
          { label: '料金', reading: 'りょうきん', romaji: 'ryoukin', hanViet: 'LIỆU KIM', meaningVi: 'Phí / cước phí', wordType: '名詞', jlpt: 'N4', relationType: 'COMPOUND_WORD' },
          { label: '税金', reading: 'ぜいきん', romaji: 'zeikin', hanViet: 'THUẾ KIM', meaningVi: 'Thuế', wordType: '名詞', jlpt: 'N3', relationType: 'COMPOUND_WORD' },
          { label: '貯金', reading: 'ちょきん', romaji: 'chokin', hanViet: 'TRỮ KIM', meaningVi: 'Tiền tiết kiệm', wordType: '名詞・する', jlpt: 'N3', exampleJa: '毎月貯金しています。', exampleVi: 'Mỗi tháng tôi đều tiết kiệm tiền.', relationType: 'COMPOUND_WORD' },
          { label: '借金', reading: 'しゃっきん', romaji: 'shakkin', hanViet: 'TÁ KIM', meaningVi: 'Nợ / vay tiền', wordType: '名詞・する', jlpt: 'N3', relationType: 'COMPOUND_WORD', antonymOf: '貯金' },
          { label: '資金', reading: 'しきん', romaji: 'shikin', hanViet: 'TƯ KIM', meaningVi: 'Vốn / nguồn vốn', wordType: '名詞', jlpt: 'N2', relationType: 'COMPOUND_WORD' },
          { label: '賞金', reading: 'しょうきん', romaji: 'shoukin', hanViet: 'THƯỞNG KIM', meaningVi: 'Tiền thưởng', wordType: '名詞', jlpt: 'N2', relationType: 'COMPOUND_WORD' },
          { label: '金融', reading: 'きんゆう', romaji: 'kinyuu', hanViet: 'KIM DUNG', meaningVi: 'Tài chính', wordType: '名詞', jlpt: 'N2', relationType: 'COMPOUND_WORD' },
          { label: '金庫', reading: 'きんこ', romaji: 'kinko', hanViet: 'KIM KHỐ', meaningVi: 'Két sắt', wordType: '名詞', jlpt: 'N2', relationType: 'COMPOUND_WORD' },
          { label: '金持ち', reading: 'かねもち', romaji: 'kanemochi', hanViet: 'KIM TRÌ', meaningVi: 'Người giàu có', wordType: '名詞', jlpt: 'N3', relationType: 'COMPOUND_WORD' },
        ],
      },
      {
        label: 'Vàng, Kim loại & Màu sắc',
        reading: 'きんぞく・いろ',
        meaningVi: 'Chất liệu kim loại & màu vàng',
        categoryKey: 'material',
        colorHex: '#EA580C',
        nodes: [
          { label: '黄金', reading: 'おうごん', romaji: 'ougon', hanViet: 'HOÀNG KIM', meaningVi: 'Vàng ròng', wordType: '名詞', jlpt: 'N1', relationType: 'COMPOUND_WORD' },
          { label: '金属', reading: 'きんぞく', romaji: 'kinzoku', hanViet: 'KIM THUỘC', meaningVi: 'Kim loại', wordType: '名詞', jlpt: 'N3', relationType: 'COMPOUND_WORD' },
          { label: '金色', reading: 'きんいろ', romaji: 'kin-iro', hanViet: 'KIM SẮC', meaningVi: 'Màu vàng ánh kim', wordType: '名詞', jlpt: 'N3', relationType: 'COMPOUND_WORD' },
          { label: '金髪', reading: 'きんぱつ', romaji: 'kinpatsu', hanViet: 'KIM PHÁT', meaningVi: 'Tóc vàng', wordType: '名詞', jlpt: 'N2', relationType: 'COMPOUND_WORD' },
          { label: '金貨', reading: 'きんか', romaji: 'kinka', hanViet: 'KIM HÓA', meaningVi: 'Đồng tiền vàng', wordType: '名詞', jlpt: 'N2', relationType: 'COMPOUND_WORD' },
          { label: '金槌', reading: 'かなづち', romaji: 'kanazuchi', hanViet: 'KIM CHÙY', meaningVi: 'Cái búa (nghĩa bóng: người không biết bơi)', wordType: '名詞', jlpt: 'N2', relationType: 'COMPOUND_WORD' },
        ],
      },
      {
        label: 'Thời gian & Đời sống',
        reading: 'じかん・せいかつ',
        meaningVi: 'Từ ghép quen thuộc hằng ngày',
        categoryKey: 'life',
        colorHex: '#16A34A',
        nodes: [
          { label: '金曜日', reading: 'きんようび', romaji: 'kinyoubi', hanViet: 'KIM DIỆU NHẬT', meaningVi: 'Thứ Sáu', wordType: '名詞', jlpt: 'N5', exampleJa: '金曜日に映画を見ます。', exampleVi: 'Thứ Sáu tôi sẽ đi xem phim.', relationType: 'COMPOUND_WORD' },
          { label: '金星', reading: 'きんせい', romaji: 'kinsei', hanViet: 'KIM TINH', meaningVi: 'Sao Kim', wordType: '名詞', jlpt: 'N2', relationType: 'COMPOUND_WORD' },
          { label: '金魚', reading: 'きんぎょ', romaji: 'kingyo', hanViet: 'KIM NGƯ', meaningVi: 'Cá vàng', wordType: '名詞', jlpt: 'N3', relationType: 'COMPOUND_WORD' },
          { label: '金縛り', reading: 'かなしばり', romaji: 'kanashibari', hanViet: 'KIM PHƯỢC', meaningVi: 'Hiện tượng bóng đè', wordType: '名詞', jlpt: 'N1', relationType: 'COMPOUND_WORD' },
        ],
      },
    ],
  },
  {
    slug: 'semantic-opposite-actions',
    title: '反対の行動',
    titleReading: 'はんたいのこうどう',
    meaningVi: 'Hành động đối lập (Tự động từ ↔ Tha động từ)',
    mapType: 'SEMANTIC_NETWORK',
    jlptLevel: 'N4',
    description: 'Sơ đồ ngữ nghĩa phân biệt rõ cặp Tự động từ (自動詞), Tha động từ (他動詞) và Từ trái nghĩa (反対語).',
    mnemonicVi: 'Nhớ nhanh: 上げる/下げる (tha động từ, đi với を) là con người tác động; 上がる/下がる (tự động từ, đi với が) là sự vật tự biến đổi.',
    branches: [
      {
        label: 'Lên & Xuống (上下)',
        reading: 'じょうげ',
        meaningVi: 'Cặp động từ tăng/giảm, nâng/hạ',
        categoryKey: 'antonym',
        colorHex: '#DC2626',
        nodes: [
          { label: '上げる', reading: 'あげる', romaji: 'ageru', meaningVi: 'Nâng lên / Giơ lên (他動詞)', wordType: '他動詞 (Nhóm 2)', jlpt: 'N5', exampleJa: '手を上げます。', exampleVi: 'Giơ tay lên.', relationType: 'ACTION_RELATION' },
          { label: '下げる', reading: 'さげる', romaji: 'sageru', meaningVi: 'Hạ xuống / Giảm xuống (他動詞)', wordType: '他動詞 (Nhóm 2)', jlpt: 'N4', exampleJa: '音量を下げます。', exampleVi: 'Giảm âm lượng xuống.', relationType: 'ANTONYM', antonymOf: '上げる' },
          { label: '上がる', reading: 'あがる', romaji: 'agaru', meaningVi: 'Tăng lên / Đi lên (自動詞)', wordType: '自動詞 (Nhóm 1)', jlpt: 'N4', exampleJa: '気温が上がります。', exampleVi: 'Nhiệt độ tăng lên.', relationType: 'ACTION_RELATION' },
          { label: '下がる', reading: 'さがる', romaji: 'sagaru', meaningVi: 'Giảm xuống / Hạ xuống (自動詞)', wordType: '自動詞 (Nhóm 1)', jlpt: 'N4', exampleJa: '熱が下がりました。', exampleVi: 'Cơn sốt đã hạ.', relationType: 'ANTONYM', antonymOf: '上がる' },
        ],
      },
      {
        label: 'Tiến & Lui (進退)',
        reading: 'しんたい',
        meaningVi: 'Cặp động từ tiến lên & quay lại',
        categoryKey: 'action',
        colorHex: '#16A34A',
        nodes: [
          { label: '進む', reading: 'すすむ', romaji: 'susumu', meaningVi: 'Tiến lên (自動詞)', wordType: '自動詞 (Nhóm 1)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
          { label: '戻る', reading: 'もどる', romaji: 'modoru', meaningVi: 'Quay lại / Trở về (自動詞)', wordType: '自動詞 (Nhóm 1)', jlpt: 'N4', relationType: 'ANTONYM', antonymOf: '進む' },
          { label: '進める', reading: 'すすめる', romaji: 'susumeru', meaningVi: 'Xúc tiến / Đẩy mạnh (他動詞)', wordType: '他動詞 (Nhóm 2)', jlpt: 'N3', relationType: 'ACTION_RELATION' },
          { label: '戻す', reading: 'もどす', romaji: 'modosu', meaningVi: 'Trả lại vị trí cũ (他動詞)', wordType: '他動詞 (Nhóm 1)', jlpt: 'N3', relationType: 'ANTONYM', antonymOf: '進める' },
        ],
      },
      {
        label: 'Di chuyển (移動)',
        reading: 'いどう',
        meaningVi: 'Đi, đến và qua lại',
        categoryKey: 'movement',
        colorHex: '#2563EB',
        nodes: [
          { label: '行く', reading: 'いく', romaji: 'iku', meaningVi: 'Đi (rời khỏi vị trí người nói)', wordType: '自動詞 (Nhóm 1)', jlpt: 'N5', relationType: 'ACTION_RELATION' },
          { label: '来る', reading: 'くる', romaji: 'kuru', meaningVi: 'Đến (hướng về phía người nói)', wordType: '自動詞 (Nhóm 3)', jlpt: 'N5', relationType: 'ANTONYM', antonymOf: '行く' },
          { label: '行ったり来たり', reading: 'いったりきたり', romaji: 'ittari kitari', meaningVi: 'Đi đi lại lại', wordType: '表現', jlpt: 'N4', exampleJa: '部屋の中を行ったり来たりしています。', exampleVi: 'Đang đi đi lại lại trong phòng.', relationType: 'RELATED_MEANING' },
        ],
      },
    ],
  },
  {
    slug: 'semantic-traffic-light',
    title: '信号',
    titleReading: 'しんごう',
    meaningVi: 'Đèn giao thông & Sang đường an toàn',
    mapType: 'SEMANTIC_NETWORK',
    jlptLevel: 'N5',
    description: 'Mạng lưới từ vựng thực tế theo ngữ cảnh giao thông đường phố tại Nhật Bản.',
    mnemonicVi: 'Ở Nhật đèn xanh giao thông gọi là 青信号 (あおしんごう — đèn xanh dương), không gọi là 緑信号!',
    branches: [
      {
        label: 'Màu sắc đèn (色)',
        reading: 'いろ',
        meaningVi: '3 màu tín hiệu giao thông',
        categoryKey: 'color',
        colorHex: '#D97706',
        nodes: [
          { label: '青信号', reading: 'あおしんごう', romaji: 'aoshingou', meaningVi: 'Đèn xanh', wordType: '名詞', jlpt: 'N5', usageNoteVi: 'Người Nhật dùng chữ 青 (thanh) cho đèn xanh giao thông.', relationType: 'CATEGORY_MEMBER' },
          { label: '赤信号', reading: 'あかしんごう', romaji: 'akashingou', meaningVi: 'Đèn đỏ', wordType: '名詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
          { label: '黄色信号', reading: 'きいろしんごう', romaji: 'kiiroshingou', meaningVi: 'Đèn vàng', wordType: '名詞', jlpt: 'N5', relationType: 'CATEGORY_MEMBER' },
        ],
      },
      {
        label: 'Hành động (動作)',
        reading: 'どうさ',
        meaningVi: 'Các động từ đi kèm khi gặp đèn giao thông',
        categoryKey: 'action',
        colorHex: '#16A34A',
        nodes: [
          { label: '止まる', reading: 'とまる', romaji: 'tomaru', meaningVi: 'Dừng lại', wordType: '自動詞 (Nhóm 1)', jlpt: 'N5', exampleJa: '赤信号で止まります。', exampleVi: 'Dừng lại khi gặp đèn đỏ.', relationType: 'ACTION_RELATION' },
          { label: '待つ', reading: 'まつ', romaji: 'matsu', meaningVi: 'Chờ đợi', wordType: '動詞 (Nhóm 1)', jlpt: 'N5', relationType: 'ACTION_RELATION' },
          { label: '渡る', reading: 'わたる', romaji: 'wataru', meaningVi: 'Băng qua đường', wordType: '自動詞 (Nhóm 1)', jlpt: 'N5', exampleJa: '横断歩道を渡ります。', exampleVi: 'Băng qua vạch sang đường.', relationType: 'ACTION_RELATION' },
          { label: '急ぐ', reading: 'いそぐ', romaji: 'isogu', meaningVi: 'Vội vàng', wordType: '動詞 (Nhóm 1)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
          { label: '注意する', reading: 'ちゅういする', romaji: 'chuui suru', meaningVi: 'Chú ý / cẩn thận', wordType: '動詞 (Nhóm 3)', jlpt: 'N4', relationType: 'ACTION_RELATION' },
        ],
      },
      {
        label: 'Địa điểm (場所)',
        reading: 'ばしょ',
        meaningVi: 'Hạ tầng giao thông xung quanh',
        categoryKey: 'place',
        colorHex: '#7C3AED',
        nodes: [
          { label: '横断歩道', reading: 'おうだんほどう', romaji: 'oudan hodou', hanViet: 'HOÀNH ĐOẠN BỘ ĐẠO', meaningVi: 'Vạch sang đường cho người đi bộ', wordType: '名詞', jlpt: 'N3', relationType: 'SAME_CONTEXT' },
          { label: '歩道橋', reading: 'ほどうきょう', romaji: 'hodoukyou', hanViet: 'BỘ ĐẠO KIỀU', meaningVi: 'Cầu vượt đi bộ', wordType: '名詞', jlpt: 'N3', relationType: 'SAME_CONTEXT' },
          { label: '交差点', reading: 'こうさてん', romaji: 'kousaten', hanViet: 'GIAO XOA ĐIỂM', meaningVi: 'Ngã tư / giao lộ', wordType: '名詞', jlpt: 'N5', relationType: 'SAME_CONTEXT' },
        ],
      },
    ],
  },
  {
    slug: 'semantic-smell-scent',
    title: '匂い',
    titleReading: 'におい',
    meaningVi: 'Mùi hương (Tích cực, Tiêu cực & Động từ)',
    mapType: 'SEMANTIC_NETWORK',
    jlptLevel: 'N4',
    description: 'Mạng lưới từ vựng miêu tả mùi hương tự nhiên trong giao tiếp tiếng Nhật.',
    mnemonicVi: 'Phân biệt chữ Hán: 匂い dùng cho mùi nói chung (thường dễ chịu), 臭い dùng cho mùi khó chịu/hôi.',
    branches: [
      {
        label: 'Mùi tích cực (良い匂い)',
        reading: 'いいにおい',
        meaningVi: 'Các từ chỉ mùi thơm dễ chịu',
        categoryKey: 'positive',
        colorHex: '#16A34A',
        nodes: [
          { label: 'いい匂い', reading: 'いいにおい', romaji: 'ii nioi', meaningVi: 'Mùi dễ chịu / thơm', wordType: '表現', jlpt: 'N4', relationType: 'SYNONYM' },
          { label: '香り', reading: 'かおり', romaji: 'kaori', hanViet: 'HƯƠNG', meaningVi: 'Hương thơm (trà, hoa, nước hoa)', wordType: '名詞', jlpt: 'N3', relationType: 'SYNONYM' },
          { label: '香ばしい', reading: 'こうばしい', romaji: 'koubashii', meaningVi: 'Thơm bùi / thơm phức (đồ nướng, cà phê)', wordType: 'い形容詞', jlpt: 'N2', relationType: 'RELATED_MEANING' },
        ],
      },
      {
        label: 'Mùi tiêu cực (嫌な臭い)',
        reading: 'いやなにおい',
        meaningVi: 'Các từ chỉ mùi khó chịu',
        categoryKey: 'negative',
        colorHex: '#DC2626',
        nodes: [
          { label: '臭い', reading: 'くさい', romaji: 'kusai', hanViet: 'XÚ', meaningVi: 'Hôi / có mùi khó chịu', wordType: 'い形容詞', jlpt: 'N3', relationType: 'ANTONYM', antonymOf: 'いい匂い' },
          { label: '悪臭', reading: 'あくしゅう', romaji: 'akushuu', hanViet: 'ÁC XÚ', meaningVi: 'Mùi hôi thối nồng nặc', wordType: '名詞', jlpt: 'N1', relationType: 'RELATED_MEANING' },
          { label: '生臭い', reading: 'なまぐさい', romaji: 'namagusai', meaningVi: 'Tanh (cá sống, máu)', wordType: 'い形容詞', jlpt: 'N2', relationType: 'RELATED_MEANING' },
          { label: '焦げ臭い', reading: 'こげくさい', romaji: 'kogekusai', meaningVi: 'Có mùi khét', wordType: 'い形容詞', jlpt: 'N2', relationType: 'RELATED_MEANING' },
        ],
      },
      {
        label: 'Động từ đi kèm (動詞)',
        reading: 'どうし',
        meaningVi: 'Cách diễn đạt hành động với mùi',
        categoryKey: 'action',
        colorHex: '#2563EB',
        nodes: [
          { label: '匂いがする', reading: 'においがする', romaji: 'nioi ga suru', meaningVi: 'Có mùi (tỏa ra)', wordType: '表現', jlpt: 'N4', exampleJa: 'いい匂いがしますね。', exampleVi: 'Có mùi thơm quá nhỉ!', relationType: 'ACTION_RELATION' },
          { label: '匂いを嗅ぐ', reading: 'においをかぐ', romaji: 'nioi o kagu', meaningVi: 'Ngửi mùi', wordType: '表現', jlpt: 'N3', relationType: 'ACTION_RELATION' },
          { label: '匂いが消える', reading: 'においがきえる', romaji: 'nioi ga kieru', meaningVi: 'Mùi biến mất', wordType: '表現', jlpt: 'N3', relationType: 'ACTION_RELATION' },
          { label: '匂いが広がる', reading: 'においがひろがる', romaji: 'nioi ga hirogaru', meaningVi: 'Mùi lan tỏa ra', wordType: '表現', jlpt: 'N3', relationType: 'ACTION_RELATION' },
        ],
      },
    ],
  },
];

async function main() {
  let mapsCreated = 0;
  let nodesCreated = 0;
  let relationsCreated = 0;

  for (const mm of MIND_MAPS_SEED) {
    const existing = await queryOne<IdRow>(`SELECT id FROM mind_maps WHERE slug = ?`, [mm.slug]);
    if (existing) continue;

    let rootKanjiId: number | null = null;
    if (mm.rootKanjiChar) {
      const k = await queryOne<IdRow>(`SELECT id FROM kanji WHERE character_ja = ? LIMIT 1`, [mm.rootKanjiChar]);
      rootKanjiId = k?.id ?? null;
    }

    const mRes = await executeSql(
      `INSERT INTO mind_maps (slug, title, title_reading, meaning_vi, map_type, root_kanji_id, jlpt_level, description, mnemonic_vi, status, verification_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'VERIFIED')`,
      [mm.slug, mm.title, mm.titleReading, mm.meaningVi, mm.mapType, rootKanjiId, mm.jlptLevel, mm.description, mm.mnemonicVi]
    );
    const mapId = mRes.insertId;
    mapsCreated++;

    // Root node
    const rootRes = await executeSql(
      `INSERT INTO mind_map_nodes (mindmap_id, parent_id, kanji_id, node_type, label, reading, meaning_vi, jlpt_level, category_key, color_hex, display_order, verification_status)
       VALUES (?, NULL, ?, 'ROOT', ?, ?, ?, ?, 'root', '#E91E63', 1, 'VERIFIED')`,
      [mapId, rootKanjiId, mm.title, mm.titleReading, mm.meaningVi, mm.jlptLevel]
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
      const branchNodeId = bRes.insertId;
      nodesCreated++;

      for (let ni = 0; ni < br.nodes.length; ni++) {
        const nd = br.nodes[ni]!;
        // Auto-link to existing vocabulary table by kanji/hiragana (no duplication!)
        const vocabMatch = await queryOne<IdRow>(
          `SELECT id FROM vocabulary WHERE kanji = ? OR hiragana = ? LIMIT 1`,
          [nd.label, nd.reading]
        );
        const nRes = await executeSql(
          `INSERT INTO mind_map_nodes (
             mindmap_id, parent_id, vocabulary_id, node_type, label, reading, romaji, han_viet,
             meaning_vi, word_type_label, jlpt_level, category_key, color_hex,
             example_ja, example_vi, usage_note_vi, display_order, verification_status
           ) VALUES (?, ?, ?, 'WORD', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED')`,
          [
            mapId,
            branchNodeId,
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
            nd.usageNoteVi ?? null,
            ni + 1,
          ]
        );
        const nodeId = nRes.insertId;
        nodeIdByLabel.set(nd.label, nodeId);
        nodesCreated++;

        await executeSql(
          `INSERT INTO mind_map_relations (mindmap_id, source_node_id, target_node_id, relation_type, description, verification_status, source)
           VALUES (?, ?, ?, ?, ?, 'VERIFIED', 'LINGUISTIC_VERIFIED')`,
          [mapId, branchNodeId, nodeId, nd.relationType ?? 'RELATED_MEANING', `${br.label} → ${nd.label}`]
        );
        relationsCreated++;

        if (nd.antonymOf && nodeIdByLabel.has(nd.antonymOf)) {
          await executeSql(
            `INSERT INTO mind_map_relations (mindmap_id, source_node_id, target_node_id, relation_type, description, verification_status, source)
             VALUES (?, ?, ?, 'ANTONYM', ?, 'VERIFIED', 'LINGUISTIC_VERIFIED')`,
            [mapId, nodeIdByLabel.get(nd.antonymOf)!, nodeId, `Trái nghĩa: ${nd.antonymOf} ↔ ${nd.label}`]
          );
          relationsCreated++;
        }
      }
    }
  }

  console.log(`✅ Seeded Mind Maps: ${mapsCreated} maps, ${nodesCreated} nodes, ${relationsCreated} relations.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ seedMindMaps failed:', err);
  process.exit(1);
});
