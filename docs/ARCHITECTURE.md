# SAKURA JAPANESE – Kiến Trúc Hệ Thống & Đặc Tả Kỹ Thuật

## 1. Tầm Nhìn & Triết Lý Sản Phẩm
**SAKURA JAPANESE** là hệ sinh thái học tiếng Nhật đa nền tảng (iOS, Android, Web/PWA) từ **JLPT N5 đến N1**, đặt trọng tâm vào việc **vận dụng từ vựng thực tế vào ngữ pháp để tự chia thể và tạo câu hoàn chỉnh**, thay vì chỉ đọc lý thuyết rời rạc.

Luồng học trung tâm:
```
Chọn Ngữ pháp (N5–N1)
  → Grammar Compatibility Engine lọc đúng Từ vựng tương thích (loại từ, nhóm động từ, nhãn ngữ nghĩa)
  → Người học tự chia thể (Verb/Adj Conjugation Engine kiểm tra bằng quy tắc ngôn ngữ học thực tế)
  → Giải thích chi tiết lỗi sai bằng tiếng Việt (sai nhóm, sai âm biến 音便, thiếu trợ từ, sai thể)
  → Hoàn thành câu & AI phân tích từng thành phần + tạo ví dụ tự nhiên đúng trình độ
  → Luyện nghe (TTS đa tốc độ), luyện nói (Speech Recognition), luyện viết Kanji (KanjiVG), và ôn tập SRS thông minh
```

## 2. Kiến Trúc Monorepo Dùng Chung Logic (Single Source of Truth)

```
sakura-japanese/
├── packages/
│   ├── shared/              # Dùng chung 100% giữa Backend + iOS + Android + Web
│   │   ├── types/           # Domain TypeScript types
│   │   ├── constants/       # Hệ thống màu từ loại (POS Colors) & chủ đề Sakura
│   │   └── engines/
│   │       ├── conjugation.ts           # Bộ máy chia thể động từ nhóm 1/2/3, tính từ い/な, danh từ + chẩn đoán lỗi
│   │       ├── grammarCompatibility.ts  # Bộ máy lọc từ tương thích ngữ pháp & kiểm tra câu
│   │       ├── kanjiStrokeValidator.ts  # Phân tích SVG KanjiVG & chấm điểm hình dạng/thứ tự nét
│   │       ├── srs.ts                   # Thuật toán Spaced Repetition 9 kỹ năng, ưu tiên lỗi sai
│   │       └── kanaRomaji.ts            # Chuyển đổi Kana ↔ Romaji, chuẩn hóa văn bản Nhật
│   └── data-engine/         # ETL chuẩn hóa, khử trùng lặp, kiểm định & lưu nguồn dữ liệu
│       ├── parsers/         # KanjiVG SVG, JMdict XML, KANJIDIC2 XML, Tatoeba TSV
│       ├── datasets/        # Dữ liệu N5–N1 đã chuẩn hóa, kiểm định và gắn nguồn gốc
│       └── scripts/         # fetch-kanjivg, normalize, validate, seed-mysql
├── apps/
│   ├── backend/             # Node.js + Express + TypeScript + MySQL 8 + Redis (optional) + WebSocket
│   │   ├── db/              # MySQL pool, schema.sql (41 bảng), migration runner
│   │   ├── repositories/    # Data Access Layer
│   │   ├── services/        # Auth, AI Multi-Provider, Sync Conflict Resolver, Offline Packager
│   │   ├── controllers/     # REST & WS handlers
│   │   └── routes/          # 15 cụm REST API có Helmet, CORS, Rate Limit, Zod validation
│   └── mobile/              # React Native + Expo Router + React Native Web + PWA
│       ├── app/             # Toàn bộ 28 màn hình sản phẩm thực tế
│       ├── src/
│       │   ├── theme/       # Sakura Light/Dark Mode & POS colors
│       │   ├── components/  # SakuraPetals, ChibiMascot, KanjiCanvas, VisibilityToggleBar...
│       │   ├── storage/     # SQLite (iOS/Android) & IndexedDB (Web) + Sync Engine
│       │   ├── services/    # API client, Audio TTS/STT, WebSocket client
│       │   └── store/       # Zustand stores (Auth, Settings, Offline, Study Session)
│       ├── public/          # PWA manifest.json & Service Worker sw.js
│       ├── app.json         # Cấu hình Apple App Store & Google Play Store
│       └── eas.json         # Cấu hình build EAS production iOS/Android
├── docs/                    # Tài liệu kiến trúc, database, bản quyền dữ liệu, hướng dẫn phát hành Store
└── docker-compose.yml       # MySQL 8.4 + Redis 7 cho môi trường phát triển/triển khai
```

## 3. Chiến Lược Đa Nền Tảng (iOS, Android, Web)
- **Giao diện & điều hướng**: Expo Router v4+ dùng chung 1 codebase cho iOS, Android và Web (`react-native-web`).
- **Offline Storage**:
  - iOS & Android: `expo-sqlite` lưu trữ gói dữ liệu N5–N1 cục bộ và hàng đợi đồng bộ `sync_queue`.
  - Web: `IndexedDB` kết hợp Service Worker (`public/sw.js`) và `manifest.json` cho phép cài đặt như PWA và học offline.
- **Đồng bộ & Giải quyết xung đột**:
  - Mỗi thiết bị có `device_uid` riêng (`user_devices`).
  - Mọi tiến độ offline được gán `client_mutation_id` (idempotent) + `client_timestamp`.
  - Server giải quyết xung đột theo chiến lược `max_progress_merge` cho số lần học/điểm cao nhất kết hợp `last_write_wins` cho cài đặt, đảm bảo **không bao giờ mất tiến độ khi đổi máy**.
- **AI An Toàn & Tách Biệt Dữ Liệu Chính Thức**:
  - Toàn bộ khóa API (Gemini / OpenAI / Anthropic) chỉ nằm ở Backend `.env`, tuyệt đối không có ở Frontend.
  - Mọi câu AI tạo đều lưu tại `ai_generations` với `is_official = 0` và chỉ được sinh dựa trên ngữ cảnh từ điển + quy tắc chia thể chính thức từ `packages/shared`.
  - Hỗ trợ gói `FREE` (giới hạn lượt AI/ngày, học cơ bản + N5 offline) và `PRO` (offline trọn bộ N5–N1, AI Teacher nâng cao, luyện nói không giới hạn).
