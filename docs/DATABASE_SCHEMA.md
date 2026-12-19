# SAKURA JAPANESE – Thiết Kế Cơ Sở Dữ Liệu Quan Hệ (MySQL 8.x)

File DDL chính thức: [`apps/backend/src/db/schema.sql`](../apps/backend/src/db/schema.sql)

## Tổng Quan 41 Bảng Quan Hệ (Đầy Đủ 38 Bảng Yêu Cầu + 3 Bảng Bảo Mật/Offline)

| Nhóm | Bảng | Vai trò & Ràng buộc chính |
|---|---|---|
| **Tài khoản & Bảo mật** | `users`, `user_settings`, `user_devices`, `password_resets` | Xác thực JWT, phân quyền `user`/`admin`, gói `FREE`/`PRO`, quản lý thiết bị & khôi phục mật khẩu |
| **Chương trình học** | `jlpt_levels`, `textbooks`, `lessons`, `topics` | Cấu trúc JLPT N5–N1, giáo trình, bài học và chủ đề từ vựng |
| **Từ vựng & Phân loại** | `word_types`, `verb_groups`, `vocabulary`, `vocabulary_senses`, `vocabulary_tags`, `verb_conjugations` | Hỗ trợ 1 từ nhiều nghĩa (`vocabulary_senses`), phân loại đầy đủ Danh/Động (nhóm 1,2,3 + tự/tha động từ)/Tính (い, な)/Khác, chống trùng bằng `canonical_key` |
| **Kanji & Bộ thủ** | `radicals`, `kanji`, `kanji_readings`, `kanji_radicals`, `kanji_strokes`, `kanji_vocabulary` | Âm On/Kun, Hán Việt, 214/bộ thủ chính, đường nét SVG chuẩn KanjiVG (`kanji_strokes`), liên kết từ ghép |
| **Ngữ pháp & Tương thích** | `grammar`, `grammar_patterns`, `grammar_compatibility`, `grammar_examples`, `sentences`, `sentence_words` | Quy tắc kết hợp từ loại/nhóm động từ/thể chia/nhãn ngữ nghĩa (`grammar_compatibility`) — hoàn toàn data-driven, không viết cứng trên UI |
| **Tài nguyên Media** | `audio_assets`, `image_assets` | Quản lý âm thanh phát âm, hội thoại và hình ảnh Chibi/minh họa |
| **Tiến độ & SRS** | `learning_progress`, `vocabulary_progress`, `kanji_progress`, `grammar_progress`, `review_queue`, `quiz_questions`, `quiz_results`, `learning_history` | Theo dõi riêng 9 kỹ năng (`kanji`, `vocabulary`, `grammar`, `conjugation`, `sentence`, `listening`, `speaking`, `reading`, `writing`), ưu tiên tự động nội dung hay sai |
| **AI & Nguồn dữ liệu** | `ai_generations`, `data_sources`, `data_provenance` | Ghi nhận giấy phép & nguồn gốc từng bản ghi; tách biệt tuyệt đối kết quả AI (`is_official = 0`) |
| **Offline & Đồng bộ** | `offline_packages`, `sync_queue` | Gói tải N5–N1 có SHA-256 checksum & hàng đợi đồng bộ đa thiết bị idempotent |

## Quy Tắc Chuẩn Hóa & Tránh Trùng Lặp
1. **Unicode UTF8MB4** toàn bộ database để lưu chính xác Kanji mở rộng (CJK Extension B), Furigana và tiếng Việt có dấu.
2. **Đa nghĩa & đa cấp độ**: `vocabulary` lưu nghĩa chính để tìm kiếm nhanh (FULLTEXT index), còn `vocabulary_senses` lưu không giới hạn các nghĩa bổ sung, sắc thái và ví dụ theo từng cấp độ.
3. **Ngữ pháp đa kết hợp**: Một mẫu ngữ pháp (vd `～たあとで / Nのあとで`) có nhiều bản ghi trong `grammar_compatibility`: một quy tắc cho Động từ (yêu cầu thể `ta`), một quy tắc riêng cho Danh từ sự kiện (`required_tag = 'event_action'`, nối bằng `のあとで`), đảm bảo không bao giờ trộn danh từ vào bài tập chia thể động từ.
