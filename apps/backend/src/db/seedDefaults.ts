import { CHIBI_ACCESSORIES, CHIBI_CHARACTERS, CHIBI_OUTFITS } from '@sakura/shared';
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

export const DEFAULT_READING_PASSAGES = [
  {
    slug: 'n5-watashi-no-mainichi',
    jlptCode: 'N5',
    titleJa: 'わたしの毎日',
    titleVi: 'Một ngày của tôi tại Tokyo',
    textJa:
      '私は毎朝六時に起きます。朝ご飯を食べてから、学校へ行きます。図書館は静かなので、よく日本語を勉強します。週末は友達と映画を見たり、本を読んだりします。',
    readingKana:
      'わたしはまいあさろくじにおきます。あさごはんをたべてから、がっこうへいきます。としょかんはしずかなので、よくにほんごをべんきょうします。しゅうまつはともだちとえいがをみたり、ほんをよんだりします。',
    translationVi:
      'Mỗi sáng tôi thức dậy lúc 6 giờ. Sau khi ăn sáng xong tôi đi đến trường. Vì thư viện yên tĩnh nên tôi thường xuyên học tiếng Nhật ở đó. Cuối tuần tôi xem phim cùng bạn bè, đọc sách, v.v.',
    sortOrder: 1,
    questions: [
      {
        questionOrder: 1,
        questionVi: 'Nhân vật chính đi đến trường sau khi làm việc gì?',
        options: ['Sau khi ăn sáng', 'Sau khi đọc sách', 'Sau khi đi thư viện', 'Sau khi xem phim'],
        correctIndex: 0,
        explanationVi:
          'Trong bài có câu: 朝ご飯を食べてから、学校へ行きます (Sau khi ăn sáng xong thì đi đến trường).',
      },
      {
        questionOrder: 2,
        questionVi: 'Tại sao nhân vật chính hay học tiếng Nhật ở thư viện?',
        options: ['Vì gần nhà', 'Vì thư viện yên tĩnh', 'Vì có bạn bè ở đó', 'Vì miễn phí'],
        correctIndex: 1,
        explanationVi:
          '図書館は静かなので、よく日本語を勉強します (Vì thư viện yên tĩnh nên học tiếng Nhật rất tốt).',
      },
    ],
  },
  {
    slug: 'n4-shigoto-no-ato-de',
    jlptCode: 'N4',
    titleJa: '仕事のあとの楽しみ',
    titleVi: 'Niềm vui sau giờ làm việc',
    textJa:
      '仕事のあとで、毎日日本語を練習しています。最初は難しかったですが、毎日続けたおかげで、少しずつ話せるようになりました。将来は日本へ行くために、貯金しています。',
    readingKana:
      'しごとのあとで、まいにちにほんごをれんしゅうしています。さいしょはむずかしかったですが、まいにちつづけたおかげで、すこしずつはなせるようになりました。しょうらいはにほんへいくために、ちょきんしています。',
    translationVi:
      'Sau giờ làm việc, mỗi ngày tôi đều luyện tiếng Nhật. Ban đầu rất khó nhưng nhờ duy trì mỗi ngày, tôi đã dần dần nói được. Để tương lai sang Nhật Bản, tôi đang tiết kiệm tiền.',
    sortOrder: 2,
    questions: [
      {
        questionOrder: 1,
        questionVi: 'Người viết luyện tiếng Nhật vào thời điểm nào?',
        options: ['Trước khi ngủ trưa', 'Sau giờ làm việc', 'Chỉ vào cuối tuần', 'Khi đi du lịch'],
        correctIndex: 1,
        explanationVi: '仕事のあとで、毎日日本語を練習しています (Sau giờ làm việc, mỗi ngày đều luyện tiếng Nhật).',
      },
      {
        questionOrder: 2,
        questionVi: 'Mục đích tiết kiệm tiền của tác giả là gì?',
        options: ['Mua ô tô', 'Đi Nhật Bản trong tương lai', 'Mở nhà hàng', 'Mua máy tính'],
        correctIndex: 1,
        explanationVi: '将来は日本へ行くために、貯金しています (Tiết kiệm để tương lai đi Nhật Bản).',
      },
    ],
  },
  {
    slug: 'n3-wasurenai-uchi-ni',
    jlptCode: 'N3',
    titleJa: '忘れないうちに記録しよう',
    titleVi: 'Ghi chép trước khi quên',
    textJa:
      '先生の説明はとても分かりやすいのに、メモをしないとすぐ忘れてしまいます。ですから、忘れないうちに必ずノートに書くようにしています。先生のおかげで、試験にも合格できました。',
    readingKana:
      'せんせいのせつめいはとてもわかりやすいのに、メモをしないとすぐわすれてしまいます。ですから、わすれないうちにかならずノートにかくようにしています。せんせいのおかげで、しけんにもごうかくできました。',
    translationVi:
      'Mặc dù lời giải thích của thầy rất dễ hiểu, thế nhưng nếu không ghi chú tôi sẽ quên ngay. Vì thế, tôi cố gắng luôn viết vào vở tranh thủ lúc chưa quên. Nhờ có thầy, tôi đã đỗ kỳ thi.',
    sortOrder: 3,
    questions: [
      {
        questionOrder: 1,
        questionVi: 'Người viết làm gì để không quên kiến thức?',
        options: [
          'Học thuộc lòng trước khi ngủ',
          'Ghi vào vở tranh thủ lúc chưa quên',
          'Nhờ bạn ghi hộ',
          'Nghe nhạc khi học',
        ],
        correctIndex: 1,
        explanationVi:
          '忘れないうちに必ずノートに書くようにしています (Tranh thủ lúc chưa quên luôn cố gắng ghi vào vở).',
      },
    ],
  },
  {
    slug: 'n2-kibishii-joukyou',
    jlptCode: 'N2',
    titleJa: '厳しい状況での問題解決',
    titleVi: 'Giải quyết vấn đề trong hoàn cảnh khắc nghiệt',
    textJa:
      '厳しい状況にもかかわらず、チーム全員で原因を慎重に検討し、ついに問題を解決するに至った。全体の状況を正確に把握した上で行動することが不可欠である。',
    readingKana:
      'きびしいじょうきょうにもかかわらず、チームぜんいんでげんいんをしんちょうにけんとうし、ついにもんだいをかいけつするにいたった。ぜんたいのじょうきょうをせいかくにはあくしたうえでこうどうすることがふかけつである。',
    translationVi:
      'Bất chấp tình hình khắc nghiệt, toàn đội đã thận trọng xem xét nguyên nhân và cuối cùng đi đến giải quyết được vấn đề. Việc hành động trên cơ sở nắm bắt chính xác toàn bộ tình hình là điều không thể thiếu.',
    sortOrder: 4,
    questions: [
      {
        questionOrder: 1,
        questionVi: 'Theo đoạn văn, yếu tố nào là không thể thiếu khi hành động?',
        options: [
          'Hành động thật nhanh không cần thảo luận',
          'Nắm bắt chính xác toàn bộ tình hình trước khi hành động',
          'Làm việc cá nhân',
          'Từ bỏ khi gặp khó khăn',
        ],
        correctIndex: 1,
        explanationVi: '全体の状況を正確に把握した上で行動することが不可欠である.',
      },
    ],
  },
];

export const DEFAULT_SYSTEM_CONFIGS = [
  {
    configKey: 'ai_daily_limit_free',
    category: 'ai_quota',
    labelVi: 'Giới hạn lượt AI Teacher/ngày (Gói FREE)',
    valueText: '15',
    valueJson: null,
    descriptionVi: 'Số lượt gọi AI tạo ví dụ / hỏi đáp Sakura Sensei mỗi ngày cho tài khoản FREE.',
    isPublic: true,
  },
  {
    configKey: 'ai_daily_limit_pro',
    category: 'ai_quota',
    labelVi: 'Giới hạn lượt AI Teacher/ngày (Gói PRO)',
    valueText: '250',
    valueJson: null,
    descriptionVi: 'Số lượt gọi AI tạo ví dụ / hỏi đáp Sakura Sensei mỗi ngày cho tài khoản PRO.',
    isPublic: true,
  },
  {
    configKey: 'free_plan_summary_vi',
    category: 'subscription',
    labelVi: 'Mô tả quyền lợi gói FREE',
    valueText: 'Gói FREE bao gồm học cơ bản N5–N1, gói Offline N5 và 15 lượt AI Teacher/ngày.',
    valueJson: null,
    descriptionVi: 'Hiển thị ở trang Cài đặt và nâng cấp gói.',
    isPublic: true,
  },
  {
    configKey: 'pro_plan_summary_vi',
    category: 'subscription',
    labelVi: 'Mô tả quyền lợi gói PRO',
    valueText: 'Đã mở khóa toàn bộ gói Offline N5–N1, 250 lượt AI Teacher/ngày và luyện phát âm nâng cao.',
    valueJson: null,
    descriptionVi: 'Hiển thị ở trang Cài đặt và nâng cấp gói.',
    isPublic: true,
  },
  {
    configKey: 'legal_privacy_vi',
    category: 'legal',
    labelVi: 'Chính sách Quyền riêng tư (Privacy Policy)',
    valueText:
      '1. Dữ liệu thu thập: Sakura Japanese chỉ lưu email, tên hiển thị và tiến độ học tập (từ vựng, Kanji, ngữ pháp, SRS, XP) nhằm đồng bộ giữa các thiết bị iOS, Android và Website của bạn.\n\n2. Quyền Micro & Giọng nói: Âm thanh luyện phát âm chỉ phục vụ nhận diện tiếng Nhật trực tiếp trong phiên luyện nói và không được ghi âm hay chia sẻ cho bên thứ ba ngoài mục đích chấm phát âm.\n\n3. Quyền xóa dữ liệu vĩnh viễn: Bạn có toàn quyền tự xóa tài khoản và toàn bộ lịch sử học tập bất kỳ lúc nào tại mục Cài đặt → Xóa tài khoản vĩnh viễn (tuân thủ Apple App Store Guideline 5.1.1(v) và Google Play Data Safety).',
    valueJson: null,
    descriptionVi: 'Nội dung hiển thị ở màn hình Quyền riêng tư & Điều khoản.',
    isPublic: true,
  },
  {
    configKey: 'legal_terms_vi',
    category: 'legal',
    labelVi: 'Điều khoản sử dụng & Bản quyền học liệu',
    valueText:
      '• Nội dung từ điển, nghĩa tiếng Việt và nét viết Kanji chuẩn hóa từ các nguồn mã nguồn mở có giấy phép hợp lệ: JMdict / KANJIDIC2 / KRADFILE (EDRDG – CC BY-SA 4.0), KanjiVG (Ulrich Apel – CC BY-SA 3.0), Unicode Unihan kVietnamese (Unicode License v3), KanjiDictVN (MIT), JLPT Kanji Multilingual VI (CC BY-SA 4.0), OVDP Nhật–Việt (CC0 1.0), Vietnamese Wiktionary (CC BY-SA 4.0), OpenJLPT (MIT) và Tatoeba (CC BY 2.0 FR).\n\n• Câu ví dụ và giải thích do AI tạo luôn được gắn nhãn tách biệt với từ điển chính thức và dùng cho mục đích tham khảo học tập.\n\n• Gói FREE cung cấp lộ trình học cơ bản + Offline N5; gói PRO mở rộng toàn bộ gói Offline N5–N1 và lượt AI Teacher nâng cao.',
    valueJson: null,
    descriptionVi: 'Nội dung điều khoản hiển thị ở màn hình Pháp lý.',
    isPublic: true,
  },
];

/**
 * Idempotently seeds default rows for reading_passages, chibi_items & system_configs
 * using INSERT IGNORE so admin modifications are never overwritten.
 */
export async function seedAdminManagedDefaults(conn: Connection): Promise<void> {
  // 1. Reading Passages (only seed if table exists and jlpt_levels has rows)
  const [jlptRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM jlpt_levels');
  const jlptByCode = new Map(jlptRows.map((r) => [String(r.code), Number(r.id)]));

  if (jlptByCode.size > 0) {
    for (const p of DEFAULT_READING_PASSAGES) {
      const jlptId = jlptByCode.get(p.jlptCode);
      if (!jlptId) continue;
      const [existing] = await conn.query<RowDataPacket[]>(
        'SELECT id FROM reading_passages WHERE slug = ?',
        [p.slug]
      );
      let passageId: number;
      if (existing[0]) {
        passageId = Number(existing[0].id);
      } else {
        const [res] = await conn.execute<ResultSetHeader>(
          `INSERT INTO reading_passages (slug, jlpt_level_id, title_ja, title_vi, text_ja, reading_kana, translation_vi, sort_order, is_official)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [p.slug, jlptId, p.titleJa, p.titleVi, p.textJa, p.readingKana, p.translationVi, p.sortOrder]
        );
        passageId = Number(res.insertId);
      }
      for (const q of p.questions) {
        await conn.execute(
          `INSERT IGNORE INTO reading_passage_questions (passage_id, question_order, question_vi, options_json, correct_index, explanation_vi)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [passageId, q.questionOrder, q.questionVi, JSON.stringify(q.options), q.correctIndex, q.explanationVi]
        );
      }
    }
  }

  // 2. Chibi Wardrobe Items
  let order = 1;
  for (const c of CHIBI_CHARACTERS) {
    await conn.execute(
      `INSERT IGNORE INTO chibi_items (item_code, category, name_vi, role_vi, description_vi, unlock_xp, badge_color, sort_order, is_active)
       VALUES (?, 'character', ?, ?, ?, ?, '#FF8FAB', ?, 1)`,
      [c.id, c.nameVi, c.roleVi, c.roleVi, c.unlockXp, order++]
    );
  }
  order = 1;
  for (const o of CHIBI_OUTFITS) {
    await conn.execute(
      `INSERT IGNORE INTO chibi_items (item_code, category, name_vi, role_vi, description_vi, unlock_xp, badge_color, sort_order, is_active)
       VALUES (?, 'outfit', ?, NULL, ?, ?, ?, ?, 1)`,
      [o.id, o.nameVi, o.descriptionVi, o.unlockXp, o.badgeColor, order++]
    );
  }
  order = 1;
  for (const a of CHIBI_ACCESSORIES) {
    await conn.execute(
      `INSERT IGNORE INTO chibi_items (item_code, category, name_vi, role_vi, description_vi, unlock_xp, badge_color, sort_order, is_active)
       VALUES (?, 'accessory', ?, NULL, ?, ?, ?, ?, 1)`,
      [a.id, a.nameVi, a.descriptionVi, a.unlockXp, a.badgeColor, order++]
    );
  }

  // 3. System Configs
  for (const cfg of DEFAULT_SYSTEM_CONFIGS) {
    await conn.execute(
      `INSERT IGNORE INTO system_configs (config_key, category, label_vi, value_text, value_json, description_vi, is_public)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        cfg.configKey,
        cfg.category,
        cfg.labelVi,
        cfg.valueText,
        cfg.valueJson ? JSON.stringify(cfg.valueJson) : null,
        cfg.descriptionVi,
        cfg.isPublic ? 1 : 0,
      ]
    );
  }
}
