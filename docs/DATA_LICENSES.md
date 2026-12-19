# SAKURA JAPANESE – Bản Quyền & Nguồn Dữ Liệu Ngôn Ngữ

Sakura Japanese tuân thủ nghiêm ngặt giấy phép sử dụng và phân phối của các dự án mã nguồn mở & học thuật. Mọi bản ghi trong database đều được liên kết với bảng `data_sources` và `data_provenance`.

| Mã nguồn | Nguồn dữ liệu | Giấy phép | Phạm vi sử dụng |
|---|---|---|---|
| `jmdict` | **JMdict / EDICT** (EDRDG / `jmdict-simplified` v3.6.2) | CC BY-SA 4.0 | Từ điển Nhật – Anh (`22,682` mục phổ biến), phân loại POS chính xác, nhóm động từ (Godan/Ichidan/Suru/Kuru), cách đọc Kana & từ ghép |
| `kanjidic2` | **KANJIDIC2** (EDRDG / `jmdict-simplified` v3.6.2) | CC BY-SA 4.0 | Bảng mã Kanji, âm On/Kun, số nét, cấp độ học thuật, nghĩa tiếng Anh |
| `kanjivg` | **KanjiVG** (Ulrich Apel, `r20260714`) | CC BY-SA 3.0 | Thứ tự nét viết, tọa độ và `25,206` đường dẫn SVG chuẩn cho tính năng Luyện viết Kanji (`2,389` chữ Kanji khớp 100%) |
| `kradfile` | **KRADFILE / RADKFILE** (EDRDG / `jmdict-simplified` v3.6.2) | CC BY-SA 4.0 | `214` bộ thủ Khang Hy & `7,490` liên kết phân rã bộ thủ cấu thành Kanji |
| `unihan` | **Unicode Unihan Database (`kVietnamese` + `Unihan_Variants`)** | Unicode License v3 | Bảng âm Hán Việt chuẩn hóa từ Unicode Consortium (gồm cả chuyển đổi Shinjitai ↔ Phồn thể) |
| `kanjidic_vn` | **KanjiDictVN** (`trungnt2910/KanjiDictVN`) | MIT | Âm Hán Việt chuẩn xác (gồm Shinjitai) và định nghĩa Hán tự tiếng Việt |
| `jlpt_kanji_vi` | **JLPT Kanji Multilingual Dataset** (`orme-jp/jlpt-kanji`) | CC BY-SA 4.0 | Nghĩa tiếng Việt chuẩn cho 2,383 Kanji N5–N1 và hàng nghìn từ ghép JLPT |
| `ovdp_nhatviet` | **OVDP / Hồ Ngọc Đức Nhật–Việt** (`catusf/tudien`) | CC0 1.0 | Nghĩa tiếng Việt thuần từ Dự án Từ điển Tiếng Việt Mở (OVDP) |
| `viwiktionary` | **Vietnamese Wiktionary (Wiktextract / Kaikki.org)** | CC BY-SA 4.0 | Nghĩa tiếng Việt cho từ vựng tiếng Nhật và chữ Kanji |
| `tatoeba` | **Tatoeba Corpus** | CC BY 2.0 FR | Kho câu ví dụ song ngữ Nhật – Việt (đã lọc & kiểm duyệt) |
| `openjlpt_vnjp` | **Open Anki JLPT Decks + Joyo Kanji Data + VNJP / NihongoFree** | MIT / CC BY-SA 4.0 | Phân cấp JLPT N5–N1 (`open-anki-jlpt-decks`, `kanji-jouyou.json`), bộ 39 mẫu ngữ pháp N5–N1 & quy tắc tương thích |
| `sakura_curated` | **Sakura Japanese Linguistic Team** | Bản quyền dự án | Mẹo nhớ Kanji, quy tắc chẩn đoán lỗi chia thể tiếng Việt, ví dụ tương thích kiểm duyệt |

> **Chính sách dữ liệu AI**: Mọi câu ví dụ và giải thích được tạo động bởi AI đều được đánh dấu rõ ràng (`is_official = false`, lưu tại `ai_generations`) và **không bao giờ tự động ghi đè hoặc hợp nhất** vào kho từ điển chính thức nếu chưa qua quy trình kiểm duyệt của quản trị viên.
