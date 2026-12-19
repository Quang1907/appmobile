import type { JlptCode, VerbGroupCode, WordParentCategory, WordTypeCode } from '@sakura/shared';
import { POS_COLORS } from '@sakura/shared';

export interface DataSourceSeed {
  code: string;
  name: string;
  sourceType: 'dictionary' | 'kanji' | 'strokes' | 'sentences' | 'grammar' | 'nlp' | 'curated' | 'media';
  licenseName: string;
  licenseUrl: string;
  sourceUrl: string;
  version: string;
  attributionText: string;
  isOfficial: boolean;
}

export const DATA_SOURCES: DataSourceSeed[] = [
  {
    code: 'jmdict',
    name: 'JMdict / EDICT Japanese-English Dictionary',
    sourceType: 'dictionary',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project',
    version: '2026.12',
    attributionText: 'Dictionary data derived from JMdict (Electronic Dictionary Research and Development Group – EDRDG).',
    isOfficial: true,
  },
  {
    code: 'kanjidic2',
    name: 'KANJIDIC2 Kanji Dictionary',
    sourceType: 'kanji',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project',
    version: '2026.12',
    attributionText: 'Kanji readings and metadata derived from KANJIDIC2 (EDRDG).',
    isOfficial: true,
  },
  {
    code: 'kanjivg',
    name: 'KanjiVG Stroke Order & Vector Graphics',
    sourceType: 'strokes',
    licenseName: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://kanjivg.tagaini.net/',
    version: 'r2026',
    attributionText: 'Kanji stroke order diagrams and SVG vector paths are based on KanjiVG by Ulrich Apel (CC BY-SA 3.0).',
    isOfficial: true,
  },
  {
    code: 'tatoeba',
    name: 'Tatoeba Multilingual Sentence Corpus',
    sourceType: 'sentences',
    licenseName: 'CC BY 2.0 FR',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/fr/',
    sourceUrl: 'https://tatoeba.org/',
    version: '2026.12',
    attributionText: 'Example sentences inspired by and aligned with the Tatoeba corpus (CC BY 2.0 FR) with Vietnamese editorial review.',
    isOfficial: true,
  },
  {
    code: 'openjlpt_vnjp',
    name: 'OpenJLPT + VNJP / Bunchaway / NihongoFree Normalized',
    sourceType: 'grammar',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://github.com/openjlpt',
    version: '2026.12',
    attributionText: 'JLPT level classifications, Sino-Vietnamese (Hán Việt) readings, and Vietnamese grammar explanations normalized from OpenJLPT/VNJP curriculum standards.',
    isOfficial: true,
  },
  {
    code: 'kradfile',
    name: 'KRADFILE / RADKFILE Radical Decomposition',
    sourceType: 'kanji',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://www.edrdg.org/krad/kradinf.html',
    version: '2026.12',
    attributionText: 'Kanji radical decomposition based on KRADFILE (EDRDG).',
    isOfficial: true,
  },
  {
    code: 'unihan',
    name: 'Unicode Unihan Database (kVietnamese Hán Việt)',
    sourceType: 'kanji',
    licenseName: 'Unicode License v3',
    licenseUrl: 'https://www.unicode.org/license.txt',
    sourceUrl: 'https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip',
    version: '16.0',
    attributionText: 'Sino-Vietnamese (Hán Việt) readings derived from the official Unicode Unihan Database (kVietnamese).',
    isOfficial: true,
  },
  {
    code: 'viwiktionary',
    name: 'Vietnamese Wiktionary (Wiktextract / Kaikki)',
    sourceType: 'dictionary',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://vi.wiktionary.org/',
    version: '2026.12',
    attributionText: 'Vietnamese dictionary glosses derived from Vietnamese Wiktionary contributors (CC BY-SA 4.0).',
    isOfficial: true,
  },
  {
    code: 'kanjidic_vn',
    name: 'KanjiDictVN (Vietnamese Hán Việt & Kanji Definitions)',
    sourceType: 'kanji',
    licenseName: 'MIT',
    licenseUrl: 'https://opensource.org/licenses/MIT',
    sourceUrl: 'https://github.com/trungnt2910/KanjiDictVN',
    version: '2025.12',
    attributionText: 'Sino-Vietnamese readings (including Shinjitai) and Vietnamese kanji definitions from KanjiDictVN (MIT).',
    isOfficial: true,
  },
  {
    code: 'jlpt_kanji_vi',
    name: 'JLPT Kanji Multilingual Dataset (Vietnamese)',
    sourceType: 'dictionary',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://github.com/orme-jp/jlpt-kanji',
    version: '2026',
    attributionText: 'Vietnamese JLPT N5-N1 kanji and compound vocabulary meanings from orme-jp/jlpt-kanji (CC BY-SA 4.0).',
    isOfficial: true,
  },
  {
    code: 'ovdp_nhatviet',
    name: 'OVDP / Hồ Ngọc Đức Japanese-Vietnamese Dictionary',
    sourceType: 'dictionary',
    licenseName: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: 'https://github.com/catusf/tudien',
    version: '4.4',
    attributionText: 'Japanese-Vietnamese dictionary glosses from Open Vietnamese Dictionary Project (OVDP / catusf/tudien).',
    isOfficial: true,
  },
  {
    code: 'sakura_curated',
    name: 'Sakura Japanese Linguistic Editorial Dataset',
    sourceType: 'curated',
    licenseName: 'Proprietary / Project License',
    licenseUrl: 'https://sakurajapanese.app/licenses',
    sourceUrl: 'https://sakurajapanese.app',
    version: '1.0.0',
    attributionText: 'Vietnamese mnemonics, conjugation diagnostics, and data-driven grammar compatibility rules verified by Sakura Japanese.',
    isOfficial: true,
  },
];

export interface JlptLevelSeed {
  code: JlptCode;
  nameVi: string;
  nameJa: string;
  descriptionVi: string;
  sortOrder: number;
  targetVocabCount: number;
  targetKanjiCount: number;
  targetGrammarCount: number;
}

export const JLPT_LEVELS: JlptLevelSeed[] = [
  {
    code: 'N5',
    nameVi: 'Sơ cấp 1 (JLPT N5)',
    nameJa: '日本語能力試験 N5',
    descriptionVi: 'Nền tảng tiếng Nhật giao tiếp cơ bản: 3 nhóm động từ, tính từ い/な, thể て/た/ない và câu sinh hoạt hằng ngày.',
    sortOrder: 1,
    targetVocabCount: 800,
    targetKanjiCount: 100,
    targetGrammarCount: 80,
  },
  {
    code: 'N4',
    nameVi: 'Sơ cấp 2 (JLPT N4)',
    nameJa: '日本語能力試験 N4',
    descriptionVi: 'Mở rộng diễn đạt tự nhiên: sau khi (～たあとで), điều kiện, khả năng, dự định, hội thoại công việc & đời sống.',
    sortOrder: 2,
    targetVocabCount: 1500,
    targetKanjiCount: 300,
    targetGrammarCount: 150,
  },
  {
    code: 'N3',
    nameVi: 'Trung cấp (JLPT N3)',
    nameJa: '日本語能力試験 N3',
    descriptionVi: 'Cầu nối sơ – cao cấp: sắc thái nguyên nhân/nhượng bộ (～ので, ～のに, ～おかげで), đọc hiểu tin tức và hội thoại linh hoạt.',
    sortOrder: 3,
    targetVocabCount: 3000,
    targetKanjiCount: 650,
    targetGrammarCount: 200,
  },
  {
    code: 'N2',
    nameVi: 'Trung cao cấp (JLPT N2)',
    nameJa: '日本語能力試験 N2',
    descriptionVi: 'Tiếng Nhật công sở & học thuật: diễn đạt trang trọng, nghị luận, văn phong báo chí và giao tiếp doanh nghiệp Nhật.',
    sortOrder: 4,
    targetVocabCount: 6000,
    targetKanjiCount: 1000,
    targetGrammarCount: 220,
  },
  {
    code: 'N1',
    nameVi: 'Cao cấp (JLPT N1)',
    nameJa: '日本語能力試験 N1',
    descriptionVi: 'Thành thạo tiếng Nhật chuyên sâu: văn chương, học thuật, sắc thái tinh tế và cấu trúc trang trọng bậc cao.',
    sortOrder: 5,
    targetVocabCount: 10000,
    targetKanjiCount: 2000,
    targetGrammarCount: 250,
  },
];

export interface TextbookSeed {
  code: string;
  title: string;
  titleJa: string;
  jlptCode: JlptCode;
  descriptionVi: string;
  totalLessons: number;
  sortOrder: number;
}

export const TEXTBOOKS: TextbookSeed[] = [
  { code: 'minna_n5', title: 'Sakura Minna N5 (Sơ cấp I)', titleJa: 'さくら初級 I', jlptCode: 'N5', descriptionVi: 'Lộ trình chuẩn N5 gồm 20 bài học kết hợp từ vựng, chia thể và thực hành đặt câu.', totalLessons: 20, sortOrder: 1 },
  { code: 'minna_n4', title: 'Sakura Minna N4 (Sơ cấp II)', titleJa: 'さくら初級 II', jlptCode: 'N4', descriptionVi: 'Lộ trình N4 chuyên sâu về chia thể nâng cao, bị động, sai khiến và nối câu.', totalLessons: 5, sortOrder: 2 },
  { code: 'sakura_n3', title: 'Sakura Trung Cấp N3', titleJa: 'さくら中級 N3', jlptCode: 'N3', descriptionVi: 'Luyện đọc hiểu, sắc thái ngữ pháp trung cấp và giao tiếp tự nhiên.', totalLessons: 4, sortOrder: 3 },
  { code: 'sakura_n2', title: 'Sakura Business & N2', titleJa: 'さくらビジネス N2', jlptCode: 'N2', descriptionVi: 'Ngữ pháp văn viết, phân tích tình huống và tiếng Nhật công sở N2.', totalLessons: 4, sortOrder: 4 },
  { code: 'sakura_n1', title: 'Sakura Master N1', titleJa: 'さくら上級 N1', jlptCode: 'N1', descriptionVi: 'Tinh hoa ngữ pháp cao cấp, từ Hán Nhật chuyên sâu và diễn đạt chuẩn bản xứ.', totalLessons: 4, sortOrder: 5 },
];

export interface LessonSeed {
  code: string;
  textbookCode: string;
  jlptCode: JlptCode;
  lessonNumber: number;
  titleVi: string;
  titleJa: string;
  summaryVi: string;
  estimatedMinutes: number;
  isFree: boolean;
}

export const LESSONS: LessonSeed[] = [
  // N5 (Lessons 1..8)
  { code: 'N5-L01', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 1, titleVi: 'Bài 1: Con người, Thời gian & Sinh hoạt', titleJa: '第1課：人・時間・毎日', summaryVi: 'Làm quen đại từ, danh từ chỉ người/thời gian/địa điểm và câu giới thiệu.', estimatedMinutes: 20, isFree: true },
  { code: 'N5-L02', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 2, titleVi: 'Bài 2: Động từ Nhóm 1, 2, 3 & Hành động hằng ngày', titleJa: '第2課：動詞グループと日常行動', summaryVi: 'Phân biệt 3 nhóm động từ và thực hành chia thể ます, thể て, thể た.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L03', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 3, titleVi: 'Bài 3: Di chuyển, Ẩm thực & Mua sắm', titleJa: '第3課：移動・食事・買い物', summaryVi: 'Vận dụng 行く・来る・帰る, 食べる・飲む kết hợp ～たい và ～てから.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L04', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 4, titleVi: 'Bài 4: Tính từ い & な – Miêu tả cuộc sống', titleJa: '第4課：い形容詞とな形容詞', summaryVi: 'Phân loại tính từ đuôi い/な, ngoại lệ いい và bổ nghĩa danh từ.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L05', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 5, titleVi: 'Bài 5: Cho phép, Cấm đoán & Quy tắc', titleJa: '第5課：許可と禁止', summaryVi: 'Thực hành chia thể て với ～てもいいです và ～てはいけません.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L06', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 6, titleVi: 'Bài 6: Thể ない – Phủ định & Nghĩa vụ', titleJa: '第6課：ない形と義務', summaryVi: 'Chia động từ sang thể ない và ghép với ～ないで, ～なければなりません.', estimatedMinutes: 30, isFree: true },
  { code: 'N5-L07', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 7, titleVi: 'Bài 7: Khả năng, Sở thích & Liệt kê', titleJa: '第7課：能力・趣味・列挙', summaryVi: 'Diễn đạt khả năng với ～ことができます và liệt kê hành động ～たり～たりします.', estimatedMinutes: 30, isFree: true },
  { code: 'N5-L08', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 8, titleVi: 'Bài 8: Trình bày quan điểm & Trải nghiệm', titleJa: '第8課：意見と経験', summaryVi: 'Dùng thể thông thường với ～と思います và ～たことがある.', estimatedMinutes: 30, isFree: true },
  { code: 'N5-L09', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 9, titleVi: 'Bài 9: Sở thích, Năng lực & Lý do', titleJa: '第9課：好き・上手・理由', summaryVi: 'Ôn tập động từ chỉ sở thích và trợ từ が.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L10', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 10, titleVi: 'Bài 10: Gặp gỡ, Cho mượn & Vay mượn', titleJa: '第10課：会う・貸す・借りる', summaryVi: 'Thực hành động từ nhóm 1 và nhóm 2 trong giao tiếp hằng ngày (会う, 貸す, 借りる).', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L11', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 11, titleVi: 'Bài 11: Số lượng & Gửi nhận bưu kiện', titleJa: '第11課：数え方と送る', summaryVi: 'Cách đếm đồ vật và động từ nhóm 1 送る.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L12', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 12, titleVi: 'Bài 12: So sánh & Động từ nhóm 1 đặc biệt', titleJa: '第12課：比較と切る', summaryVi: 'Phân biệt động từ nhóm 1 đuôi いる như 切る (切った) với động từ nhóm 2.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L13', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 13, titleVi: 'Bài 13: Mang theo & Hoạt động ngoài trời', titleJa: '第13課：持つ・散歩', summaryVi: 'Vận dụng 持つ, 散歩 với mẫu mong muốn ～たい và mục đích.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L14', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 14, titleVi: 'Bài 14: Sinh hoạt gia đình & Nhờ vả', titleJa: '第14課：洗う・掃除', summaryVi: 'Chia thể て với 洗う (洗って) và danh từ する 掃除.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L15', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 15, titleVi: 'Bài 15: Tư thế, Trạng thái & Xin phép', titleJa: '第15課：座る・立つ', summaryVi: 'Dùng 座る, 立つ kết hợp ～てもいいですか và ～ています.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L16', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 16, titleVi: 'Bài 16: Phương tiện giao thông & Chuỗi hành động', titleJa: '第16課：乗る・降りる・電車', summaryVi: 'Phân biệt 乗る (Nhóm 1) và 降りる (Nhóm 2) khi đi tàu điện.', estimatedMinutes: 30, isFree: true },
  { code: 'N5-L17', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 17, titleVi: 'Bài 17: Sức khỏe, Bệnh viện & Thao tác', titleJa: '第17課：押す・病院', summaryVi: 'Thực hành thể ない và nghĩa vụ với 押す, 病院.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L18', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 18, titleVi: 'Bài 18: Tài năng & Sở thích ca hát', titleJa: '第18課：歌う・趣味', summaryVi: 'Vận dụng 歌う với ～ことができます và thể khả năng.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L19', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 19, titleVi: 'Bài 19: Trải nghiệm leo núi & Thể た', titleJa: '第19課：登る・経験', summaryVi: 'Thực hành động từ nhóm 1 登る (登った) cùng ～たことがあります.', estimatedMinutes: 25, isFree: true },
  { code: 'N5-L20', textbookCode: 'minna_n5', jlptCode: 'N5', lessonNumber: 20, titleVi: 'Bài 20: Thể thông thường & Tổng ôn N5', titleJa: '第20課：知る・普通形まとめ', summaryVi: 'Thành thạo 知る (nhóm 1 đặc biệt) và toàn bộ hệ thống thể ngắn N5.', estimatedMinutes: 30, isFree: true },
  // N4 (Lessons 1..5)
  { code: 'N4-L01', textbookCode: 'minna_n4', jlptCode: 'N4', lessonNumber: 1, titleVi: 'Bài 1: Trình tự thời gian (～たあとで / Nのあとで)', titleJa: '第1課：時間の前後（～たあとで）', summaryVi: 'Phân biệt động từ thể た + あとで và danh từ sự kiện + のあとで.', estimatedMinutes: 30, isFree: true },
  { code: 'N4-L02', textbookCode: 'minna_n4', jlptCode: 'N4', lessonNumber: 2, titleVi: 'Bài 2: Hành động song song & Mục đích', titleJa: '第2課：同時進行と目的', summaryVi: 'Thành thạo ～ながら (vừa... vừa...) và ～ために (để / vì).', estimatedMinutes: 30, isFree: true },
  { code: 'N4-L03', textbookCode: 'minna_n4', jlptCode: 'N4', lessonNumber: 3, titleVi: 'Bài 3: Thay đổi trạng thái & Nỗ lực', titleJa: '第3課：変化と習慣', summaryVi: 'Kết hợp động từ khả năng với ～ようになります và ～ようにする.', estimatedMinutes: 30, isFree: true },
  { code: 'N4-L04', textbookCode: 'minna_n4', jlptCode: 'N4', lessonNumber: 4, titleVi: 'Bài 4: Nguyên nhân lịch sự (～ので) & Thử nghiệm (～てみる)', titleJa: '第4課：理由と試行', summaryVi: 'Phân biệt kết hợp của ～ので theo Động/Tính/Danh từ và thực hành ～てみる.', estimatedMinutes: 30, isFree: true },
  { code: 'N4-L05', textbookCode: 'minna_n4', jlptCode: 'N4', lessonNumber: 5, titleVi: 'Bài 5: Lời khuyên (～ほうがいい) & Giao tiếp công sở', titleJa: '第5課：アドバイスと職場表現', summaryVi: 'Đưa ra lời khuyên tự nhiên với động từ thể た/ない + ほうがいいです.', estimatedMinutes: 30, isFree: true },
  // N3 (Lessons 1..4)
  { code: 'N3-L01', textbookCode: 'sakura_n3', jlptCode: 'N3', lessonNumber: 1, titleVi: 'Bài 1: Nhượng bộ & Nghịch lý (～のに)', titleJa: '第1課：逆接と不満（～のに）', summaryVi: 'Diễn đạt cảm xúc bất ngờ, tiếc nuối khi kết quả trái kỳ vọng.', estimatedMinutes: 35, isFree: true },
  { code: 'N3-L02', textbookCode: 'sakura_n3', jlptCode: 'N3', lessonNumber: 2, titleVi: 'Bài 2: Nguyên nhân tích cực (～おかげで)', titleJa: '第2課：感謝の理由（～おかげで）', summaryVi: 'Biểu đạt lòng biết ơn và nguyên nhân mang lại kết quả tốt.', estimatedMinutes: 35, isFree: true },
  { code: 'N3-L03', textbookCode: 'sakura_n3', jlptCode: 'N3', lessonNumber: 3, titleVi: 'Bài 3: Tranh thủ thời điểm (～うちに)', titleJa: '第3課：変化の前（～うちに）', summaryVi: 'Thực hiện hành động trước khi trạng thái thay đổi với ～うちに.', estimatedMinutes: 35, isFree: true },
  { code: 'N3-L04', textbookCode: 'sakura_n3', jlptCode: 'N3', lessonNumber: 4, titleVi: 'Bài 4: Từ vựng học thuật & Tự/Tha động từ N3', titleJa: '第4課：自動詞・他動詞の使い分け', summaryVi: 'Phân biệt cặp tự động từ – tha động từ thường gặp trong JLPT N3.', estimatedMinutes: 35, isFree: true },
  // N2 (Lessons 1..4)
  { code: 'N2-L01', textbookCode: 'sakura_n2', jlptCode: 'N2', lessonNumber: 1, titleVi: 'Bài 1: Nhượng bộ trang trọng (～にもかかわらず)', titleJa: '第1課：硬い逆接（～にもかかわらず）', summaryVi: 'Diễn đạt "mặc dù..." trong báo cáo, tin tức và bài luận N2.', estimatedMinutes: 40, isFree: true },
  { code: 'N2-L02', textbookCode: 'sakura_n2', jlptCode: 'N2', lessonNumber: 2, titleVi: 'Bài 2: Bắt buộc phải làm (～ざるを得ない)', titleJa: '第2課：やむを得ない状況（～ざるを得ない）', summaryVi: 'Chia động từ sang gốc ない + ざるを得ない (ngoại lệ する → せざるを得ない).', estimatedMinutes: 40, isFree: true },
  { code: 'N2-L03', textbookCode: 'sakura_n2', jlptCode: 'N2', lessonNumber: 3, titleVi: 'Bài 3: Giải quyết vấn đề & Thảo luận công việc', titleJa: '第3課：問題解決とビジネス表現', summaryVi: 'Từ vựng danh động từ nhóm 3 (解決する, 検討する) trong họp hành.', estimatedMinutes: 40, isFree: true },
  { code: 'N2-L04', textbookCode: 'sakura_n2', jlptCode: 'N2', lessonNumber: 4, titleVi: 'Bài 4: Từ tượng thanh & Trạng từ sắc thái N2', titleJa: '第4課：副詞とオノマトペ', summaryVi: 'Sử dụng trạng từ và từ tượng thanh để câu tiếng Nhật giàu sắc thái.', estimatedMinutes: 35, isFree: true },
  // N1 (Lessons 1..4)
  { code: 'N1-L01', textbookCode: 'sakura_n1', jlptCode: 'N1', lessonNumber: 1, titleVi: 'Bài 1: Đến mức độ cực điểm (～に至って)', titleJa: '第1課：極限の事態（～に至って）', summaryVi: 'Văn phong cao cấp diễn đạt khi sự việc đã tiến đến giai đoạn nghiêm trọng.', estimatedMinutes: 45, isFree: true },
  { code: 'N1-L02', textbookCode: 'sakura_n1', jlptCode: 'N1', lessonNumber: 2, titleVi: 'Bài 2: Phân tích dữ liệu & Đánh giá chuyên sâu', titleJa: '第2課：分析・評価の語彙', summaryVi: 'Nắm vững từ Hán Nhật N1: 把握する, 著しい, 慎重, 不可欠.', estimatedMinutes: 45, isFree: true },
  { code: 'N1-L03', textbookCode: 'sakura_n1', jlptCode: 'N1', lessonNumber: 3, titleVi: 'Bài 3: Lập luận học thuật & Kính ngữ nâng cao', titleJa: '第3課：学術論文と敬語', summaryVi: 'Thực hành tôn kính ngữ ngoại lệ (いらっしゃる, おっしゃる, くださる).', estimatedMinutes: 45, isFree: true },
  { code: 'N1-L04', textbookCode: 'sakura_n1', jlptCode: 'N1', lessonNumber: 4, titleVi: 'Bài 4: Tổng hợp kỹ năng đọc – viết tự nhiên N1', titleJa: '第4課：総合読解と作文', summaryVi: 'Ghép ngữ pháp phức hợp và viết đoạn văn nghị luận mạch lạc.', estimatedMinutes: 45, isFree: true },
];

export const TOPICS = [
  { slug: 'daily_life', nameVi: 'Đời sống hằng ngày', nameJa: '日常生活', icon: 'sun', colorHex: '#FF8FAB', sortOrder: 1 },
  { slug: 'food_drink', nameVi: 'Ẩm thực & Đồ uống', nameJa: '食事・飲み物', icon: 'utensils', colorHex: '#FB7185', sortOrder: 2 },
  { slug: 'study_school', nameVi: 'Học tập & Trường học', nameJa: '勉強・学校', icon: 'book', colorHex: '#818CF8', sortOrder: 3 },
  { slug: 'work_business', nameVi: 'Công việc & Công sở', nameJa: '仕事・ビジネス', icon: 'briefcase', colorHex: '#38BDF8', sortOrder: 4 },
  { slug: 'travel_transport', nameVi: 'Du lịch & Di chuyển', nameJa: '旅行・交通', icon: 'plane', colorHex: '#34D399', sortOrder: 5 },
  { slug: 'hobbies_culture', nameVi: 'Sở thích & Văn hóa', nameJa: '趣味・文化', icon: 'music', colorHex: '#C084FC', sortOrder: 6 },
  { slug: 'people_family', nameVi: 'Con người & Quan hệ', nameJa: '人・家族', icon: 'users', colorHex: '#F472B6', sortOrder: 7 },
  { slug: 'time_nature', nameVi: 'Thời gian & Thiên nhiên', nameJa: '時間・自然', icon: 'clock', colorHex: '#FBBF24', sortOrder: 8 },
  { slug: 'feelings_state', nameVi: 'Cảm xúc & Trạng thái', nameJa: '気持ち・状態', icon: 'heart', colorHex: '#EC4899', sortOrder: 9 },
  { slug: 'grammar_core', nameVi: 'Hư từ & Kết nối câu', nameJa: '機能語・接続', icon: 'link', colorHex: '#F59E0B', sortOrder: 10 },
];

export const WORD_TYPES: Array<{
  code: WordTypeCode;
  parentCategory: WordParentCategory;
  nameVi: string;
  nameJa: string;
  colorHex: string;
  descriptionVi: string;
}> = Object.values(POS_COLORS).map((p) => ({
  code: p.code,
  parentCategory: p.parentCategory,
  nameVi: p.labelVi,
  nameJa: p.labelJa,
  colorHex: p.hex,
  descriptionVi: `${p.labelVi} (${p.labelJa})`,
}));

export const VERB_GROUPS: Array<{
  code: VerbGroupCode;
  groupNumber: number;
  nameVi: string;
  nameJa: string;
  descriptionVi: string;
}> = [
  {
    code: 'group1',
    groupNumber: 1,
    nameVi: 'Nhóm 1: Động từ 五段 (Godan)',
    nameJa: '五段動詞（1グループ）',
    descriptionVi: 'Đuôi biến đổi trên 5 hàng nguyên âm あ・い・う・え・お. Chú ý quy tắc âm biến 音便 khi chia thể て/た và ngoại lệ 行く → 行った.',
  },
  {
    code: 'group2',
    groupNumber: 2,
    nameVi: 'Nhóm 2: Động từ 一段 (Ichidan)',
    nameJa: '一段動詞（2グループ）',
    descriptionVi: 'Kết thúc bằng ～いる hoặc ～える (vd 食べる, 見る). Chia thể đơn giản bằng cách bỏ る rồi ghép đuôi.',
  },
  {
    code: 'group3',
    groupNumber: 3,
    nameVi: 'Nhóm 3: Động từ Bất quy tắc (Irregular)',
    nameJa: '不規則動詞（3グループ）',
    descriptionVi: 'Gồm 来る (くる) và する cùng toàn bộ động từ ghép Danh từ + する (vd 勉強する, 運転する).',
  },
];
