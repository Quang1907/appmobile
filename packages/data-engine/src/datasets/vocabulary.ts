import type { JlptCode, Transitivity, VerbGroupCode, WordTypeCode } from '@sakura/shared';
import { EXTRA_VOCABULARY_DATASET } from './vocabularyExtra.js';

export interface VocabSenseSeed {
  meaningVi: string;
  meaningEn: string;
  nuanceVi?: string;
  exampleJa?: string;
  exampleVi?: string;
}

export interface VocabularySeed {
  kanji: string | null;
  hiragana: string;
  katakana?: string | null;
  hanViet?: string | null;
  primaryMeaningVi: string;
  primaryMeaningEn: string;
  wordTypeCode: WordTypeCode;
  verbGroupCode?: VerbGroupCode | null;
  transitivity?: Transitivity;
  jlptCode: JlptCode;
  lessonCode: string;
  topicSlug: string;
  pitchAccent?: string;
  usageNoteVi?: string;
  tags: string[];
  senses?: VocabSenseSeed[];
}

export const VOCABULARY_DATASET: VocabularySeed[] = [
  // =========================================================================
  // VERBS GROUP 1 (五段動詞 - ALL 9 ENDINGS + EXCEPTIONS + N5..N1)
  // =========================================================================
  {
    kanji: '飲む', hiragana: 'のむ', hanViet: 'ẨM',
    primaryMeaningVi: 'uống', primaryMeaningEn: 'to drink',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L03', topicSlug: 'food_drink', pitchAccent: '1',
    usageNoteVi: 'Động từ nhóm 1 đuôi む → thể て/た biến âm mũi thành んで/んだ (飲んだ).',
    tags: ['daily_action', 'volitional_action', 'consumable'],
    senses: [
      { meaningVi: 'uống (nước, trà, cà phê, thuốc)', meaningEn: 'to drink, to take medicine', exampleJa: '毎朝コーヒーを飲みます。', exampleVi: 'Mỗi sáng tôi uống cà phê.' },
      { meaningVi: 'chấp nhận (điều kiện, đề nghị)', meaningEn: 'to accept (terms)', nuanceVi: 'Dùng ở trình độ N2–N1.' },
    ],
  },
  {
    kanji: '行く', hiragana: 'いく', hanViet: 'HÀNH',
    primaryMeaningVi: 'đi', primaryMeaningEn: 'to go',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N5', lessonCode: 'N5-L03', topicSlug: 'travel_transport', pitchAccent: '0',
    usageNoteVi: 'Ngoại lệ quan trọng nhất nhóm 1: thể て là 行って, thể た là 行った (không phải 行いて/行いた).',
    tags: ['daily_action', 'motion', 'volitional_action'],
  },
  {
    kanji: '帰る', hiragana: 'かえる', hanViet: 'QUY',
    primaryMeaningVi: 'trở về (nhà, quê)', primaryMeaningEn: 'to return home',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N5', lessonCode: 'N5-L03', topicSlug: 'travel_transport', pitchAccent: '1',
    usageNoteVi: 'Động từ nhóm 1 đặc biệt kết thúc bằng える nhưng vẫn thuộc Nhóm 1 (帰った, 帰らない).',
    tags: ['daily_action', 'motion', 'volitional_action'],
  },
  {
    kanji: '書く', hiragana: 'かく', hanViet: 'THƯ',
    primaryMeaningVi: 'viết', primaryMeaningEn: 'to write',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'study_school', pitchAccent: '1',
    usageNoteVi: 'Động từ nhóm 1 đuôi く → thể て/た là 書いて/書いた.',
    tags: ['daily_action', 'study', 'skill_activity', 'volitional_action'],
  },
  {
    kanji: '読む', hiragana: 'よむ', hanViet: 'ĐỘC',
    primaryMeaningVi: 'đọc', primaryMeaningEn: 'to read',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'study_school', pitchAccent: '1',
    tags: ['daily_action', 'study', 'skill_activity', 'volitional_action'],
  },
  {
    kanji: '話す', hiragana: 'はなす', hanViet: 'THOẠI',
    primaryMeaningVi: 'nói chuyện, kể', primaryMeaningEn: 'to speak, to talk',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'daily_life', pitchAccent: '2',
    tags: ['daily_action', 'skill_activity', 'volitional_action', 'communication'],
  },
  {
    kanji: '聞く', hiragana: 'きく', hanViet: 'VĂN',
    primaryMeaningVi: 'nghe, hỏi', primaryMeaningEn: 'to listen, to ask',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'hobbies_culture', pitchAccent: '0',
    tags: ['daily_action', 'volitional_action', 'simultaneous_friendly'],
    senses: [
      { meaningVi: 'nghe (nhạc, tin tức)', meaningEn: 'to listen, to hear', exampleJa: '音楽を聞きながら勉強します。', exampleVi: 'Tôi vừa nghe nhạc vừa học bài.' },
      { meaningVi: 'hỏi (thầy cô, đường đi)', meaningEn: 'to ask', exampleJa: '先生に聞きました。', exampleVi: 'Tôi đã hỏi thầy giáo.' },
    ],
  },
  {
    kanji: '買う', hiragana: 'かう', hanViet: 'MÃI',
    primaryMeaningVi: 'mua', primaryMeaningEn: 'to buy',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L03', topicSlug: 'daily_life', pitchAccent: '0',
    usageNoteVi: 'Đuôi う chuyển thành わ ở thể ない (買わない), không phải 買あない.',
    tags: ['daily_action', 'volitional_action'],
  },
  {
    kanji: '待つ', hiragana: 'まつ', hanViet: 'ĐÃI',
    primaryMeaningVi: 'chờ đợi', primaryMeaningEn: 'to wait',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L05', topicSlug: 'daily_life', pitchAccent: '1',
    tags: ['daily_action', 'volitional_action'],
  },
  {
    kanji: '遊ぶ', hiragana: 'あそぶ', hanViet: 'DU',
    primaryMeaningVi: 'chơi, đi chơi', primaryMeaningEn: 'to play, to hang out',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N5', lessonCode: 'N5-L07', topicSlug: 'hobbies_culture', pitchAccent: '0',
    tags: ['daily_action', 'volitional_action', 'hobby'],
  },
  {
    kanji: '泳ぐ', hiragana: 'およぐ', hanViet: 'VỊNH',
    primaryMeaningVi: 'bơi lội', primaryMeaningEn: 'to swim',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N5', lessonCode: 'N5-L07', topicSlug: 'hobbies_culture', pitchAccent: '2',
    usageNoteVi: 'Đuôi ぐ chia thể て/た có biến âm đục: 泳いで / 泳いだ.',
    tags: ['skill_activity', 'volitional_action', 'hobby'],
  },
  {
    kanji: '走る', hiragana: 'はしる', hanViet: 'TẨU',
    primaryMeaningVi: 'chạy', primaryMeaningEn: 'to run',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N5', lessonCode: 'N5-L07', topicSlug: 'daily_life', pitchAccent: '2',
    usageNoteVi: 'Nhóm 1 đặc biệt kết thúc bằng いる (走った, 走らない).',
    tags: ['daily_action', 'motion', 'volitional_action'],
  },
  {
    kanji: '作る', hiragana: 'つくる', hanViet: 'TÁC',
    primaryMeaningVi: 'làm, chế tạo, nấu (món ăn)', primaryMeaningEn: 'to make, to create',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L07', topicSlug: 'food_drink', pitchAccent: '2',
    tags: ['daily_action', 'skill_activity', 'volitional_action'],
  },
  {
    kanji: '使う', hiragana: 'つかう', hanViet: 'SỬ',
    primaryMeaningVi: 'sử dụng, dùng', primaryMeaningEn: 'to use',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L05', topicSlug: 'daily_life', pitchAccent: '0',
    tags: ['daily_action', 'skill_activity', 'volitional_action'],
  },
  {
    kanji: '撮る', hiragana: 'とる', hanViet: 'TOÁT',
    primaryMeaningVi: 'chụp (ảnh), quay (phim)', primaryMeaningEn: 'to take (a photo)',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L05', topicSlug: 'hobbies_culture', pitchAccent: '1',
    tags: ['daily_action', 'volitional_action', 'permission_common'],
  },
  {
    kanji: '弾く', hiragana: 'ひく', hanViet: 'ĐÀN',
    primaryMeaningVi: 'chơi (nhạc cụ dây/phím)', primaryMeaningEn: 'to play (piano/guitar)',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L07', topicSlug: 'hobbies_culture', pitchAccent: '0',
    tags: ['skill_activity', 'volitional_action', 'hobby'],
  },
  {
    kanji: '休む', hiragana: 'やすむ', hanViet: 'HƯU',
    primaryMeaningVi: 'nghỉ ngơi, nghỉ (học/làm)', primaryMeaningEn: 'to rest, to take a day off',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N5', lessonCode: 'N5-L06', topicSlug: 'daily_life', pitchAccent: '2',
    tags: ['daily_action', 'volitional_action'],
  },
  {
    kanji: '働く', hiragana: 'はたらく', hanViet: 'ĐỘNG',
    primaryMeaningVi: 'làm việc, lao động', primaryMeaningEn: 'to work',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N4', lessonCode: 'N4-L01', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['daily_action', 'volitional_action', 'work'],
  },
  {
    kanji: '急ぐ', hiragana: 'いそぐ', hanViet: 'CẤP',
    primaryMeaningVi: 'vội vã, khẩn trương', primaryMeaningEn: 'to hurry',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N4', lessonCode: 'N4-L04', topicSlug: 'daily_life', pitchAccent: '2',
    tags: ['daily_action', 'volitional_action'],
  },
  {
    kanji: '運ぶ', hiragana: 'はこぶ', hanViet: 'VẬN',
    primaryMeaningVi: 'vận chuyển, mang vác', primaryMeaningEn: 'to carry, to transport',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'transitive',
    jlptCode: 'N4', lessonCode: 'N4-L05', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['daily_action', 'volitional_action'],
  },
  {
    kanji: 'ある', hiragana: 'ある', hanViet: null,
    primaryMeaningVi: 'có (đồ vật, sự kiện)', primaryMeaningEn: 'to exist (inanimate), to have',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'daily_life', pitchAccent: '1',
    usageNoteVi: 'Ngoại lệ: thể phủ định là ない (không phải あらない).',
    tags: ['state_verb'],
  },
  {
    kanji: '決まる', hiragana: 'きまる', hanViet: 'QUYẾT',
    primaryMeaningVi: 'được quyết định (tự động từ)', primaryMeaningEn: 'to be decided',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N3', lessonCode: 'N3-L04', topicSlug: 'work_business', pitchAccent: '0',
    usageNoteVi: 'Cặp Tự động từ của 決める (tha động từ): 予定が決まりました.',
    tags: ['state_change'],
  },
  {
    kanji: '続く', hiragana: 'つづく', hanViet: 'TỤC',
    primaryMeaningVi: 'tiếp diễn, kéo dài (tự động từ)', primaryMeaningEn: 'to continue (intransitive)',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N3', lessonCode: 'N3-L04', topicSlug: 'time_nature', pitchAccent: '0',
    usageNoteVi: 'Cặp Tự động từ của 続ける: 雨が続いています.',
    tags: ['state_change'],
  },
  {
    kanji: 'いらっしゃる', hiragana: 'いらっしゃる', hanViet: null,
    primaryMeaningVi: 'đến, đi, có mặt (tôn kính ngữ)', primaryMeaningEn: 'to be, to come, to go (honorific)',
    wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity: 'intransitive',
    jlptCode: 'N1', lessonCode: 'N1-L03', topicSlug: 'work_business', pitchAccent: '4',
    usageNoteVi: 'Ngoại lệ kính ngữ nhóm 1: thể ます đổi る → い (いらっしゃいます).',
    tags: ['honorific', 'formal_verb'],
  },

  // =========================================================================
  // VERBS GROUP 2 (一段動詞 - N5..N1)
  // =========================================================================
  {
    kanji: '食べる', hiragana: 'たべる', hanViet: 'THỰC',
    primaryMeaningVi: 'ăn', primaryMeaningEn: 'to eat',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'food_drink', pitchAccent: '2',
    usageNoteVi: 'Động từ nhóm 2 mẫu mực: bỏ る ghép đuôi (食べます, 食べて, 食べた, 食べない).',
    tags: ['daily_action', 'volitional_action', 'consumable'],
  },
  {
    kanji: '見る', hiragana: 'みる', hanViet: 'KIẾN',
    primaryMeaningVi: 'xem, nhìn', primaryMeaningEn: 'to see, to watch',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'hobbies_culture', pitchAccent: '1',
    tags: ['daily_action', 'volitional_action', 'simultaneous_friendly'],
  },
  {
    kanji: '起きる', hiragana: 'おきる', hanViet: 'KHỞI',
    primaryMeaningVi: 'thức dậy, xảy ra', primaryMeaningEn: 'to wake up, to occur',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'intransitive',
    jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'daily_life', pitchAccent: '2',
    tags: ['daily_action', 'volitional_action'],
    senses: [
      { meaningVi: 'thức dậy vào buổi sáng', meaningEn: 'to wake up', exampleJa: '毎朝六時に起きます。', exampleVi: 'Mỗi sáng tôi dậy lúc 6 giờ.' },
      { meaningVi: 'xảy ra (sự cố, tai nạn)', meaningEn: 'to happen, to occur', exampleJa: '事故が起きました。', exampleVi: 'Tai nạn đã xảy ra.' },
    ],
  },
  {
    kanji: '寝る', hiragana: 'ねる', hanViet: 'TẨM',
    primaryMeaningVi: 'ngủ, đi ngủ', primaryMeaningEn: 'to sleep, to go to bed',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'intransitive',
    jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'daily_life', pitchAccent: '0',
    tags: ['daily_action', 'volitional_action'],
  },
  {
    kanji: '教える', hiragana: 'おしえる', hanViet: 'GIÁO',
    primaryMeaningVi: 'dạy, chỉ cho biết', primaryMeaningEn: 'to teach, to tell',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L06', topicSlug: 'study_school', pitchAccent: '0',
    tags: ['daily_action', 'volitional_action', 'study'],
  },
  {
    kanji: '覚える', hiragana: 'おぼえる', hanViet: 'GIÁC',
    primaryMeaningVi: 'ghi nhớ, học thuộc', primaryMeaningEn: 'to memorize, to learn',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L06', topicSlug: 'study_school', pitchAccent: '3',
    tags: ['daily_action', 'study', 'volitional_action'],
  },
  {
    kanji: '忘れる', hiragana: 'わすれる', hanViet: 'VONG',
    primaryMeaningVi: 'quên', primaryMeaningEn: 'to forget',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L06', topicSlug: 'daily_life', pitchAccent: '0',
    tags: ['mental_action'],
  },
  {
    kanji: '開ける', hiragana: 'あける', hanViet: 'KHAI',
    primaryMeaningVi: 'mở (cửa, hộp)', primaryMeaningEn: 'to open (transitive)',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L05', topicSlug: 'daily_life', pitchAccent: '0',
    tags: ['daily_action', 'volitional_action', 'permission_common'],
  },
  {
    kanji: '決める', hiragana: 'きめる', hanViet: 'QUYẾT',
    primaryMeaningVi: 'quyết định (tha động từ)', primaryMeaningEn: 'to decide (transitive)',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N4', lessonCode: 'N4-L05', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['volitional_action', 'work'],
  },
  {
    kanji: '調べる', hiragana: 'しらべる', hanViet: 'ĐIỀU',
    primaryMeaningVi: 'tra cứu, điều tra', primaryMeaningEn: 'to investigate, to look up',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N4', lessonCode: 'N4-L04', topicSlug: 'study_school', pitchAccent: '3',
    tags: ['daily_action', 'study', 'volitional_action'],
  },
  {
    kanji: '続ける', hiragana: 'つづける', hanViet: 'TỤC',
    primaryMeaningVi: 'tiếp tục (tha động từ)', primaryMeaningEn: 'to continue (transitive)',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N3', lessonCode: 'N3-L04', topicSlug: 'study_school', pitchAccent: '0',
    tags: ['volitional_action', 'study'],
  },
  {
    kanji: '諦める', hiragana: 'あきらめる', hanViet: 'ĐẾ',
    primaryMeaningVi: 'từ bỏ, bỏ cuộc', primaryMeaningEn: 'to give up',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N2', lessonCode: 'N2-L02', topicSlug: 'feelings_state', pitchAccent: '4',
    tags: ['volitional_action', 'formal_verb'],
  },
  {
    kanji: '認める', hiragana: 'みとめる', hanViet: 'NHẬN',
    primaryMeaningVi: 'công nhận, thừa nhận', primaryMeaningEn: 'to recognize, to admit',
    wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity: 'transitive',
    jlptCode: 'N2', lessonCode: 'N2-L02', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['volitional_action', 'formal_verb'],
  },

  // =========================================================================
  // VERBS GROUP 3 (不規則動詞 - する / 来る / Compound する N5..N1)
  // =========================================================================
  {
    kanji: '来る', hiragana: 'くる', hanViet: 'LAI',
    primaryMeaningVi: 'đến, tới', primaryMeaningEn: 'to come',
    wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity: 'intransitive',
    jlptCode: 'N5', lessonCode: 'N5-L03', topicSlug: 'travel_transport', pitchAccent: '1',
    usageNoteVi: 'Động từ bất quy tắc Nhóm 3: 来ます (きます), 来た (きた), 来ない (こない), 来られる (こられる).',
    tags: ['daily_action', 'motion', 'volitional_action'],
  },
  {
    kanji: '勉強する', hiragana: 'べんきょうする', hanViet: 'MIỄN CƯỜNG',
    primaryMeaningVi: 'học tập', primaryMeaningEn: 'to study',
    wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity: 'transitive',
    jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'study_school', pitchAccent: '0',
    tags: ['daily_action', 'study', 'volitional_action'],
  },
  {
    kanji: '運転する', hiragana: 'うんてんする', hanViet: 'VẬN CHUYỂN',
    primaryMeaningVi: 'lái xe', primaryMeaningEn: 'to drive',
    wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity: 'transitive',
    jlptCode: 'N4', lessonCode: 'N4-L03', topicSlug: 'travel_transport', pitchAccent: '0',
    tags: ['skill_activity', 'volitional_action'],
  },
  {
    kanji: '練習する', hiragana: 'れんしゅうする', hanViet: 'LUYỆN TẬP',
    primaryMeaningVi: 'luyện tập', primaryMeaningEn: 'to practice',
    wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity: 'transitive',
    jlptCode: 'N4', lessonCode: 'N4-L02', topicSlug: 'study_school', pitchAccent: '0',
    tags: ['daily_action', 'study', 'volitional_action'],
  },
  {
    kanji: '準備する', hiragana: 'じゅんびする', hanViet: 'CHUẨN BỊ',
    primaryMeaningVi: 'chuẩn bị', primaryMeaningEn: 'to prepare',
    wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity: 'transitive',
    jlptCode: 'N4', lessonCode: 'N4-L01', topicSlug: 'daily_life', pitchAccent: '1',
    tags: ['daily_action', 'volitional_action'],
  },
  {
    kanji: '説明する', hiragana: 'せつめいする', hanViet: 'THUYẾT MINH',
    primaryMeaningVi: 'giải thích', primaryMeaningEn: 'to explain',
    wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity: 'transitive',
    jlptCode: 'N3', lessonCode: 'N3-L02', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['volitional_action', 'work', 'communication'],
  },
  {
    kanji: '参加する', hiragana: 'さんかする', hanViet: 'THAM GIA',
    primaryMeaningVi: 'tham gia', primaryMeaningEn: 'to participate',
    wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity: 'intransitive',
    jlptCode: 'N3', lessonCode: 'N3-L01', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['volitional_action', 'work'],
  },
  {
    kanji: '解決する', hiragana: 'かいけつする', hanViet: 'GIẢI QUYẾT',
    primaryMeaningVi: 'giải quyết', primaryMeaningEn: 'to solve, to resolve',
    wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity: 'both',
    jlptCode: 'N2', lessonCode: 'N2-L03', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['volitional_action', 'work', 'formal_verb'],
  },
  {
    kanji: '検討する', hiragana: 'けんとうする', hanViet: 'KIỂM THẢO',
    primaryMeaningVi: 'xem xét, thảo luận kỹ', primaryMeaningEn: 'to consider, to examine',
    wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity: 'transitive',
    jlptCode: 'N2', lessonCode: 'N2-L03', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['volitional_action', 'work', 'formal_verb'],
  },
  {
    kanji: '把握する', hiragana: 'はあくする', hanViet: 'BẢ ÁC',
    primaryMeaningVi: 'nắm bắt, nắm rõ toàn diện', primaryMeaningEn: 'to grasp, to comprehend fully',
    wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity: 'transitive',
    jlptCode: 'N1', lessonCode: 'N1-L02', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['volitional_action', 'work', 'formal_verb'],
  },

  // =========================================================================
  // NOUNS (Common, Person, Place, Time, Thing, Suru — with event_action vs object tags!)
  // =========================================================================
  {
    kanji: '仕事', hiragana: 'しごと', hanViet: 'SĨ SỰ',
    primaryMeaningVi: 'công việc', primaryMeaningEn: 'work, job',
    wordTypeCode: 'noun_common', jlptCode: 'N5', lessonCode: 'N4-L01', topicSlug: 'work_business', pitchAccent: '0',
    usageNoteVi: 'Danh từ chỉ hoạt động/sự kiện: kết hợp tự nhiên với Nのあとで (仕事のあとで).',
    tags: ['event_action', 'purpose_noun', 'work'],
    senses: [
      { meaningVi: 'công việc, việc làm', meaningEn: 'work, job', exampleJa: '仕事のあとで、友達と食事します。', exampleVi: 'Sau giờ làm tôi ăn tối cùng bạn.' },
      { meaningVi: 'nghề nghiệp, chức trách', meaningEn: 'occupation, duty' },
    ],
  },
  {
    kanji: '授業', hiragana: 'じゅぎょう', hanViet: 'THỤ NGHIỆP',
    primaryMeaningVi: 'buổi học, tiết học', primaryMeaningEn: 'class, lesson',
    wordTypeCode: 'noun_common', jlptCode: 'N5', lessonCode: 'N4-L01', topicSlug: 'study_school', pitchAccent: '1',
    tags: ['event_action', 'study'],
  },
  {
    kanji: '食事', hiragana: 'しょくじ', hanViet: 'THỰC SỰ',
    primaryMeaningVi: 'bữa ăn', primaryMeaningEn: 'meal',
    wordTypeCode: 'noun_suru', jlptCode: 'N5', lessonCode: 'N4-L01', topicSlug: 'food_drink', pitchAccent: '0',
    tags: ['event_action', 'food'],
  },
  {
    kanji: '会議', hiragana: 'かいぎ', hanViet: 'HỘI NGHỊ',
    primaryMeaningVi: 'cuộc họp', primaryMeaningEn: 'meeting, conference',
    wordTypeCode: 'noun_suru', jlptCode: 'N4', lessonCode: 'N4-L01', topicSlug: 'work_business', pitchAccent: '1',
    tags: ['event_action', 'work'],
  },
  {
    kanji: '旅行', hiragana: 'りょこう', hanViet: 'LỮ HÀNH',
    primaryMeaningVi: 'chuyến du lịch', primaryMeaningEn: 'trip, travel',
    wordTypeCode: 'noun_suru', jlptCode: 'N5', lessonCode: 'N4-L02', topicSlug: 'travel_transport', pitchAccent: '0',
    tags: ['event_action', 'purpose_noun'],
  },
  {
    kanji: '運動', hiragana: 'うんどう', hanViet: 'VẬN ĐỘNG',
    primaryMeaningVi: 'thể dục, vận động', primaryMeaningEn: 'exercise, movement',
    wordTypeCode: 'noun_suru', jlptCode: 'N4', lessonCode: 'N4-L01', topicSlug: 'daily_life', pitchAccent: '0',
    tags: ['event_action', 'purpose_noun'],
  },
  {
    kanji: '試験', hiragana: 'しけん', hanViet: 'THÍ NGHIỆM',
    primaryMeaningVi: 'kỳ thi, bài kiểm tra', primaryMeaningEn: 'exam, test',
    wordTypeCode: 'noun_common', jlptCode: 'N4', lessonCode: 'N4-L01', topicSlug: 'study_school', pitchAccent: '2',
    tags: ['event_action', 'purpose_noun', 'study'],
  },
  {
    kanji: '健康', hiragana: 'けんこう', hanViet: 'KIỆN KHANG',
    primaryMeaningVi: 'sức khỏe', primaryMeaningEn: 'health',
    wordTypeCode: 'noun_common', jlptCode: 'N4', lessonCode: 'N4-L02', topicSlug: 'daily_life', pitchAccent: '0',
    tags: ['purpose_noun', 'abstract'],
  },
  {
    kanji: '将来', hiragana: 'しょうらい', hanViet: 'TƯƠNG LAI',
    primaryMeaningVi: 'tương lai', primaryMeaningEn: 'future',
    wordTypeCode: 'noun_time', jlptCode: 'N4', lessonCode: 'N4-L02', topicSlug: 'time_nature', pitchAccent: '1',
    tags: ['purpose_noun', 'time'],
  },
  {
    kanji: '先生', hiragana: 'せんせい', hanViet: 'TIÊN SINH',
    primaryMeaningVi: 'thầy/cô giáo', primaryMeaningEn: 'teacher, instructor',
    wordTypeCode: 'noun_person', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'people_family', pitchAccent: '3',
    tags: ['person', 'gratitude_target'],
  },
  {
    kanji: '友達', hiragana: 'ともだち', hanViet: 'HỮU ĐẠT',
    primaryMeaningVi: 'bạn bè', primaryMeaningEn: 'friend',
    wordTypeCode: 'noun_person', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'people_family', pitchAccent: '0',
    tags: ['person', 'gratitude_target'],
  },
  {
    kanji: '家族', hiragana: 'かぞく', hanViet: 'GIA TỘC',
    primaryMeaningVi: 'gia đình', primaryMeaningEn: 'family',
    wordTypeCode: 'noun_person', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'people_family', pitchAccent: '1',
    tags: ['person', 'purpose_noun', 'gratitude_target'],
  },
  {
    kanji: '学校', hiragana: 'がっこう', hanViet: 'HỌC HIỆU',
    primaryMeaningVi: 'trường học', primaryMeaningEn: 'school',
    wordTypeCode: 'noun_place', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'study_school', pitchAccent: '0',
    tags: ['place'],
  },
  {
    kanji: '日本', hiragana: 'にほん', hanViet: 'NHẬT BẢN',
    primaryMeaningVi: 'Nhật Bản', primaryMeaningEn: 'Japan',
    wordTypeCode: 'noun_place', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'travel_transport', pitchAccent: '2',
    tags: ['place'],
  },
  {
    kanji: '駅', hiragana: 'えき', hanViet: 'DỊCH',
    primaryMeaningVi: 'nhà ga', primaryMeaningEn: 'train station',
    wordTypeCode: 'noun_place', jlptCode: 'N5', lessonCode: 'N5-L03', topicSlug: 'travel_transport', pitchAccent: '1',
    tags: ['place'],
  },
  {
    kanji: '図書館', hiragana: 'としょかん', hanViet: 'ĐỒ THƯ QUÁN',
    primaryMeaningVi: 'thư viện', primaryMeaningEn: 'library',
    wordTypeCode: 'noun_place', jlptCode: 'N5', lessonCode: 'N5-L05', topicSlug: 'study_school', pitchAccent: '2',
    tags: ['place'],
  },
  {
    kanji: '毎日', hiragana: 'まいにち', hanViet: 'MỖI NHẬT',
    primaryMeaningVi: 'mỗi ngày, hằng ngày', primaryMeaningEn: 'every day',
    wordTypeCode: 'noun_time', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'time_nature', pitchAccent: '1',
    tags: ['time'],
  },
  {
    kanji: '今日', hiragana: 'きょう', hanViet: 'KIM NHẬT',
    primaryMeaningVi: 'hôm nay', primaryMeaningEn: 'today',
    wordTypeCode: 'noun_time', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'time_nature', pitchAccent: '1',
    tags: ['time'],
  },
  {
    kanji: '時間', hiragana: 'じかん', hanViet: 'THỜI GIAN',
    primaryMeaningVi: 'thời gian, tiếng đồng hồ', primaryMeaningEn: 'time, hour',
    wordTypeCode: 'noun_time', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'time_nature', pitchAccent: '0',
    tags: ['time', 'abstract'],
  },
  {
    kanji: '机', hiragana: 'つくえ', hanViet: 'CƠ',
    primaryMeaningVi: 'cái bàn', primaryMeaningEn: 'desk',
    wordTypeCode: 'noun_thing', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'daily_life', pitchAccent: '0',
    tags: ['object'],
  },
  {
    kanji: '本', hiragana: 'ほん', hanViet: 'BẢN',
    primaryMeaningVi: 'quyển sách', primaryMeaningEn: 'book',
    wordTypeCode: 'noun_thing', jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'study_school', pitchAccent: '1',
    tags: ['object'],
  },
  {
    kanji: 'ご飯', hiragana: 'ごはん', hanViet: 'PHẠN',
    primaryMeaningVi: 'cơm, bữa ăn', primaryMeaningEn: 'rice, meal',
    wordTypeCode: 'noun_thing', jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'food_drink', pitchAccent: '1',
    tags: ['object', 'food'],
  },
  {
    kanji: '映画', hiragana: 'えいが', hanViet: 'ÁNH HỌA',
    primaryMeaningVi: 'phim điện ảnh', primaryMeaningEn: 'movie, film',
    wordTypeCode: 'noun_thing', jlptCode: 'N5', lessonCode: 'N5-L07', topicSlug: 'hobbies_culture', pitchAccent: '1',
    tags: ['object', 'event_action'],
  },
  {
    kanji: '音楽', hiragana: 'おんがく', hanViet: 'ÂM NHẠC',
    primaryMeaningVi: 'âm nhạc', primaryMeaningEn: 'music',
    wordTypeCode: 'noun_common', jlptCode: 'N5', lessonCode: 'N5-L07', topicSlug: 'hobbies_culture', pitchAccent: '1',
    tags: ['hobby', 'abstract'],
  },
  {
    kanji: '日本語', hiragana: 'にほんご', hanViet: 'NHẬT BẢN NGỮ',
    primaryMeaningVi: 'tiếng Nhật', primaryMeaningEn: 'Japanese language',
    wordTypeCode: 'noun_common', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'study_school', pitchAccent: '0',
    tags: ['study', 'abstract'],
  },
  {
    kanji: '料理', hiragana: 'りょうり', hanViet: 'LIỆU LÝ',
    primaryMeaningVi: 'món ăn, việc nấu nướng', primaryMeaningEn: 'cooking, dish',
    wordTypeCode: 'noun_suru', jlptCode: 'N5', lessonCode: 'N5-L07', topicSlug: 'food_drink', pitchAccent: '1',
    tags: ['event_action', 'food'],
  },
  {
    kanji: '雨', hiragana: 'あめ', hanViet: 'VŨ',
    primaryMeaningVi: 'mưa', primaryMeaningEn: 'rain',
    wordTypeCode: 'noun_common', jlptCode: 'N5', lessonCode: 'N5-L08', topicSlug: 'time_nature', pitchAccent: '1',
    tags: ['weather', 'concession_noun'],
  },
  {
    kanji: '努力', hiragana: 'どりょく', hanViet: 'NỖ LỰC',
    primaryMeaningVi: 'sự nỗ lực', primaryMeaningEn: 'effort',
    wordTypeCode: 'noun_suru', jlptCode: 'N3', lessonCode: 'N3-L02', topicSlug: 'study_school', pitchAccent: '1',
    tags: ['gratitude_target', 'concession_noun', 'abstract'],
  },
  {
    kanji: '状況', hiragana: 'じょうきょう', hanViet: 'TRẠNG HUỐNG',
    primaryMeaningVi: 'tình hình, hoàn cảnh', primaryMeaningEn: 'situation, circumstances',
    wordTypeCode: 'noun_common', jlptCode: 'N2', lessonCode: 'N2-L01', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['concession_noun', 'formal_noun'],
  },
  {
    kanji: '事態', hiragana: 'じたい', hanViet: 'SỰ THÁI',
    primaryMeaningVi: 'tình thế nghiêm trọng, sự thể', primaryMeaningEn: 'state of affairs, situation',
    wordTypeCode: 'noun_common', jlptCode: 'N1', lessonCode: 'N1-L01', topicSlug: 'work_business', pitchAccent: '1',
    tags: ['formal_noun', 'extreme_noun'],
  },

  // =========================================================================
  // ADJECTIVES (い-adjectives & な-adjectives, N5..N1)
  // =========================================================================
  {
    kanji: '高い', hiragana: 'たかい', hanViet: 'CAO',
    primaryMeaningVi: 'cao, đắt', primaryMeaningEn: 'high, tall, expensive',
    wordTypeCode: 'adj_i', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'daily_life', pitchAccent: '2',
    tags: ['descriptive', 'reason_friendly'],
    senses: [
      { meaningVi: 'cao (độ cao, núi, tòa nhà)', meaningEn: 'tall, high', exampleJa: '富士山はとても高いです。', exampleVi: 'Núi Phú Sĩ rất cao.' },
      { meaningVi: 'đắt (giá cả)', meaningEn: 'expensive', exampleJa: 'この店は高いので、買いません。', exampleVi: 'Quán này đắt nên tôi không mua.' },
    ],
  },
  {
    kanji: '安い', hiragana: 'やすい', hanViet: 'AN',
    primaryMeaningVi: 'rẻ', primaryMeaningEn: 'cheap, inexpensive',
    wordTypeCode: 'adj_i', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'daily_life', pitchAccent: '2',
    tags: ['descriptive', 'reason_friendly'],
  },
  {
    kanji: '新しい', hiragana: 'あたらしい', hanViet: 'TÂN',
    primaryMeaningVi: 'mới', primaryMeaningEn: 'new',
    wordTypeCode: 'adj_i', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'daily_life', pitchAccent: '4',
    tags: ['descriptive', 'reason_friendly'],
  },
  {
    kanji: '美味しい', hiragana: 'おいしい', hanViet: 'MỸ VỊ',
    primaryMeaningVi: 'ngon miệng', primaryMeaningEn: 'delicious',
    wordTypeCode: 'adj_i', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'food_drink', pitchAccent: '3',
    tags: ['descriptive', 'reason_friendly'],
  },
  {
    kanji: '忙しい', hiragana: 'いそがしい', hanViet: 'MANG',
    primaryMeaningVi: 'bận rộn', primaryMeaningEn: 'busy',
    wordTypeCode: 'adj_i', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'work_business', pitchAccent: '4',
    tags: ['descriptive', 'reason_friendly', 'concession_friendly'],
  },
  {
    kanji: '難しい', hiragana: 'むずかしい', hanViet: 'NAN',
    primaryMeaningVi: 'khó', primaryMeaningEn: 'difficult',
    wordTypeCode: 'adj_i', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'study_school', pitchAccent: '0',
    tags: ['descriptive', 'reason_friendly', 'concession_friendly'],
  },
  {
    kanji: '楽しい', hiragana: 'たのしい', hanViet: 'LẠC',
    primaryMeaningVi: 'vui vẻ, thú vị', primaryMeaningEn: 'fun, enjoyable',
    wordTypeCode: 'adj_i', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'feelings_state', pitchAccent: '3',
    tags: ['descriptive', 'reason_friendly'],
  },
  {
    kanji: 'いい', hiragana: 'いい', hanViet: 'LƯƠNG',
    primaryMeaningVi: 'tốt, hay, đẹp', primaryMeaningEn: 'good',
    wordTypeCode: 'adj_i', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'daily_life', pitchAccent: '1',
    usageNoteVi: 'Ngoại lệ quan trọng: khi chia thể luôn biến về gốc よい (よくない, よかった, よくて).',
    tags: ['descriptive', 'reason_friendly'],
  },
  {
    kanji: '若い', hiragana: 'わかい', hanViet: 'NHƯỢC',
    primaryMeaningVi: 'trẻ tuổi', primaryMeaningEn: 'young',
    wordTypeCode: 'adj_i', jlptCode: 'N4', lessonCode: 'N3-L03', topicSlug: 'people_family', pitchAccent: '2',
    tags: ['descriptive', 'uchini_friendly'],
  },
  {
    kanji: '温かい', hiragana: 'あたたかい', hanViet: 'ÔN',
    primaryMeaningVi: 'ấm áp, còn nóng', primaryMeaningEn: 'warm',
    wordTypeCode: 'adj_i', jlptCode: 'N4', lessonCode: 'N3-L03', topicSlug: 'food_drink', pitchAccent: '4',
    tags: ['descriptive', 'uchini_friendly'],
  },
  {
    kanji: '厳しい', hiragana: 'きびしい', hanViet: 'NGHIÊM',
    primaryMeaningVi: 'nghiêm khắc, khắc nghiệt', primaryMeaningEn: 'strict, severe',
    wordTypeCode: 'adj_i', jlptCode: 'N3', lessonCode: 'N2-L01', topicSlug: 'work_business', pitchAccent: '3',
    tags: ['descriptive', 'concession_friendly'],
  },
  {
    kanji: '著しい', hiragana: 'いちじるしい', hanViet: 'TRỨ',
    primaryMeaningVi: 'rõ rệt, vượt bậc', primaryMeaningEn: 'remarkable, striking',
    wordTypeCode: 'adj_i', jlptCode: 'N1', lessonCode: 'N1-L02', topicSlug: 'work_business', pitchAccent: '5',
    tags: ['descriptive', 'formal_adj'],
  },
  {
    kanji: '静か', hiragana: 'しずか', hanViet: 'TĨNH',
    primaryMeaningVi: 'yên tĩnh', primaryMeaningEn: 'quiet, peaceful',
    wordTypeCode: 'adj_na', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'daily_life', pitchAccent: '1',
    tags: ['descriptive', 'reason_friendly'],
  },
  {
    kanji: '元気', hiragana: 'げんき', hanViet: 'NGUYÊN KHÍ',
    primaryMeaningVi: 'khỏe mạnh, tràn đầy năng lượng', primaryMeaningEn: 'healthy, energetic',
    wordTypeCode: 'adj_na', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'feelings_state', pitchAccent: '1',
    tags: ['descriptive', 'uchini_friendly', 'reason_friendly'],
  },
  {
    kanji: '便利', hiragana: 'べんり', hanViet: 'TIỆN LỢI',
    primaryMeaningVi: 'tiện lợi', primaryMeaningEn: 'convenient',
    wordTypeCode: 'adj_na', jlptCode: 'N5', lessonCode: 'N5-L04', topicSlug: 'daily_life', pitchAccent: '1',
    tags: ['descriptive', 'reason_friendly'],
  },
  {
    kanji: '大切', hiragana: 'たいせつ', hanViet: 'ĐẠI THIẾT',
    primaryMeaningVi: 'quan trọng, quý giá', primaryMeaningEn: 'important, precious',
    wordTypeCode: 'adj_na', jlptCode: 'N5', lessonCode: 'N5-L08', topicSlug: 'feelings_state', pitchAccent: '0',
    tags: ['descriptive', 'reason_friendly'],
  },
  {
    kanji: '必要', hiragana: 'ひつよう', hanViet: 'TẤT YẾU',
    primaryMeaningVi: 'cần thiết', primaryMeaningEn: 'necessary, essential',
    wordTypeCode: 'adj_na', jlptCode: 'N3', lessonCode: 'N3-L01', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['descriptive', 'reason_friendly'],
  },
  {
    kanji: '複雑', hiragana: 'ふくざつ', hanViet: 'PHỨC TẠP',
    primaryMeaningVi: 'phức tạp', primaryMeaningEn: 'complex, complicated',
    wordTypeCode: 'adj_na', jlptCode: 'N2', lessonCode: 'N2-L01', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['descriptive', 'concession_friendly'],
  },
  {
    kanji: '慎重', hiragana: 'しんちょう', hanViet: 'THẬN TRỌNG',
    primaryMeaningVi: 'thận trọng, cẩn mật', primaryMeaningEn: 'cautious, prudent',
    wordTypeCode: 'adj_na', jlptCode: 'N1', lessonCode: 'N1-L02', topicSlug: 'work_business', pitchAccent: '0',
    tags: ['descriptive', 'formal_adj'],
  },

  // =========================================================================
  // OTHER WORD TYPES (Adverbs, Particles, Conjunctions, Pronouns, Aux, Onomatopoeia)
  // =========================================================================
  {
    kanji: null, hiragana: 'よく', hanViet: null,
    primaryMeaningVi: 'thường xuyên, rất rõ/giỏi', primaryMeaningEn: 'often, well',
    wordTypeCode: 'adverb', jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'grammar_core', pitchAccent: '1',
    tags: ['frequency'],
  },
  {
    kanji: null, hiragana: 'だんだん', hanViet: null,
    primaryMeaningVi: 'dần dần', primaryMeaningEn: 'gradually',
    wordTypeCode: 'adverb', jlptCode: 'N4', lessonCode: 'N4-L03', topicSlug: 'grammar_core', pitchAccent: '0',
    tags: ['change_adverb'],
  },
  {
    kanji: '必ず', hiragana: 'かならず', hanViet: 'TẤT',
    primaryMeaningVi: 'nhất định, chắc chắn', primaryMeaningEn: 'certainly, without fail',
    wordTypeCode: 'adverb', jlptCode: 'N3', lessonCode: 'N3-L02', topicSlug: 'grammar_core', pitchAccent: '0',
    tags: ['certainty'],
  },
  {
    kanji: '極めて', hiragana: 'きわめて', hanViet: 'CỰC',
    primaryMeaningVi: 'cực kỳ, hết sức', primaryMeaningEn: 'extremely, exceedingly',
    wordTypeCode: 'adverb', jlptCode: 'N1', lessonCode: 'N1-L02', topicSlug: 'grammar_core', pitchAccent: '2',
    tags: ['formal_adverb'],
  },
  {
    kanji: null, hiragana: 'は', hanViet: null,
    primaryMeaningVi: 'trợ từ chỉ chủ đề câu (đọc là wa)', primaryMeaningEn: 'topic marker particle',
    wordTypeCode: 'particle', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'grammar_core',
    tags: ['core_particle'],
  },
  {
    kanji: null, hiragana: 'を', hanViet: null,
    primaryMeaningVi: 'trợ từ chỉ tân ngữ trực tiếp', primaryMeaningEn: 'direct object particle',
    wordTypeCode: 'particle', jlptCode: 'N5', lessonCode: 'N5-L02', topicSlug: 'grammar_core',
    tags: ['core_particle'],
  },
  {
    kanji: null, hiragana: 'そして', hanViet: null,
    primaryMeaningVi: 'và rồi, sau đó', primaryMeaningEn: 'and then, moreover',
    wordTypeCode: 'conjunction', jlptCode: 'N5', lessonCode: 'N5-L03', topicSlug: 'grammar_core', pitchAccent: '0',
    tags: ['connector'],
  },
  {
    kanji: null, hiragana: 'しかし', hanViet: null,
    primaryMeaningVi: 'tuy nhiên, nhưng mà', primaryMeaningEn: 'however, but',
    wordTypeCode: 'conjunction', jlptCode: 'N4', lessonCode: 'N4-L04', topicSlug: 'grammar_core', pitchAccent: '2',
    tags: ['connector'],
  },
  {
    kanji: '私', hiragana: 'わたし', hanViet: 'TƯ',
    primaryMeaningVi: 'tôi', primaryMeaningEn: 'I, me',
    wordTypeCode: 'pronoun', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'people_family', pitchAccent: '0',
    tags: ['person'],
  },
  {
    kanji: '彼', hiragana: 'かれ', hanViet: 'BỈ',
    primaryMeaningVi: 'anh ấy, bạn trai', primaryMeaningEn: 'he, boyfriend',
    wordTypeCode: 'pronoun', jlptCode: 'N5', lessonCode: 'N5-L01', topicSlug: 'people_family', pitchAccent: '1',
    tags: ['person'],
  },
  {
    kanji: null, hiragana: 'られる', hanViet: null,
    primaryMeaningVi: 'trợ động từ bị động / khả năng / kính ngữ', primaryMeaningEn: 'passive / potential / honorific auxiliary',
    wordTypeCode: 'auxiliary_verb', jlptCode: 'N4', lessonCode: 'N4-L03', topicSlug: 'grammar_core',
    tags: ['grammar_aux'],
  },
  {
    kanji: null, hiragana: 'わくわく', katakana: 'ワクワク', hanViet: null,
    primaryMeaningVi: 'háo hức, hồi hộp phấn khởi', primaryMeaningEn: 'excited, thrilled',
    wordTypeCode: 'onomatopoeia', jlptCode: 'N3', lessonCode: 'N2-L04', topicSlug: 'feelings_state', pitchAccent: '1',
    tags: ['onomatopoeia'],
  },
  {
    kanji: null, hiragana: 'ぺらぺら', katakana: 'ペラペラ', hanViet: null,
    primaryMeaningVi: 'lưu loát, trôi chảy (nói ngoại ngữ)', primaryMeaningEn: 'fluently',
    wordTypeCode: 'onomatopoeia', jlptCode: 'N2', lessonCode: 'N2-L04', topicSlug: 'study_school', pitchAccent: '1',
    tags: ['onomatopoeia'],
  },
  {
    kanji: null, hiragana: 'ぎりぎり', katakana: 'ギリギリ', hanViet: null,
    primaryMeaningVi: 'sát nút, vừa kịp lúc', primaryMeaningEn: 'at the last moment, barely',
    wordTypeCode: 'onomatopoeia', jlptCode: 'N2', lessonCode: 'N2-L04', topicSlug: 'time_nature', pitchAccent: '0',
    tags: ['onomatopoeia'],
  },
  ...EXTRA_VOCABULARY_DATASET,
];
