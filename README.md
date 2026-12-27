# 🌸 SAKURA JAPANESE (桜日本語)

Hệ sinh thái học tiếng Nhật đa nền tảng (**iOS**, **Android**, **Website/PWA**) từ **JLPT N5 đến N1**, đặt trọng tâm vào việc **vận dụng từ vựng thực tế kết hợp ngữ pháp, tự chia thể có chẩn đoán lỗi và tự đặt câu tiếng Nhật tự nhiên**.

## Điểm Khác Biệt Cốt Lõi

- **Grammar Compatibility Engine**: Chọn bất kỳ mẫu ngữ pháp nào (vd `～たあとで / Nのあとで`, `～たい`, `～ながら`, `～ので`, `～のに`...) → hệ thống tự động lọc **chỉ những từ vựng tương thích** (phân tách rạch ròi Động từ nhóm 1/2/3, Danh từ sự kiện như `仕事/授業/食事`, không đưa danh từ đồ vật như `机` vào bài chia thể).
- **Real Verb & Adjective Conjugation Engine**: Chia đầy đủ 18+ thể cho Động từ nhóm 1 (`五段`), nhóm 2 (`一段`), nhóm 3 (`する/来る`), ngoại lệ (`行く → 行った`, `ある → ない`, `いい → よかった`, kính ngữ `いらっしゃる`) và chẩn đoán chính xác nguyên nhân lỗi sai bằng tiếng Việt.
- **Authentic KanjiVG Stroke Order & Writing Recognizer**: Tích hợp 64 chữ Kanji N5–N1 với 560 đường nét SVG chuẩn KanjiVG (CC BY-SA 3.0), animation từng nét, viết đè mẫu, tự vẽ bằng tay/chuột và chấm điểm hướng + hình dạng nét.
- **Grounded AI Teacher & Audio**: Backend đa nhà cung cấp AI (Gemini / OpenAI / Anthropic + fallback nội bộ dựa trên từ điển thật), tuyệt đối không lộ API Key ở frontend, tách riêng `is_official = 0` trong `ai_generations`, giới hạn lượt FREE/PRO.
- **Offline-First & Multi-Device Sync**: SQLite trên iOS/Android, IndexedDB + PWA Service Worker trên Website, tải gói JLPT N5–N1, đồng bộ đa thiết bị idempotent không mất tiến độ.

## Cấu Trúc Dự Án

- `packages/shared`: Bộ máy chia thể, tương thích ngữ pháp, chấm nét KanjiVG, SRS 9 kỹ năng, Kana/Romaji & bảng màu từ loại dùng chung 100% giữa Backend + iOS + Android + Web.
- `packages/data-engine`: Parsers chuẩn (KanjiVG SVG, JMdict XML, KANJIDIC2 XML, Tatoeba TSV), dữ liệu N5–N1 đã chuẩn hóa, kiểm định và script nạp vào MySQL.
- `apps/backend`: Node.js + Express + TypeScript + MySQL 8 (41 bảng) + Redis (tùy chọn) + WebSocket (`/ws`).
- `apps/mobile`: React Native + Expo Router + React Native Web + Reanimated + Gesture Handler + Zustand + TanStack Query + `expo-sqlite` + `IndexedDB` + PWA.

## Cài Đặt & Chạy Nhanh

### 1. Khởi chạy MySQL & Redis (Docker hoặc MySQL cục bộ)

```bash
docker compose up -d
```

Hoặc cấu hình `apps/backend/.env` theo file mẫu [`apps/backend/.env.example`](apps/backend/.env.example).

### 2. Cài đặt dependencies & Build thư viện lõi

```bash
npm install
npm run build:shared
```

### 3. Chạy Migration & Nạp dữ liệu thật (bao gồm KanjiVG)

```bash
npm run db:migrate
npm run db:seed
```

### 4. Khởi chạy Backend API (Port 4000)

```bash
npm run dev:backend
```

### 5. Khởi chạy Ứng dụng (iOS, Android, Website)

```bash
# Website / PWA
npm run dev:web

# iOS Simulator / Thiết bị thật
npm run ios --workspace=@sakura/mobile

# Android Emulator / Thiết bị thật
npm run android --workspace=@sakura/mobile
```

## Chạy Toàn Bộ Kiểm Thử

```bash
npm run typecheck
npm run test
```

## Tài Khoản Demo Kiểm Thử

<!--
- **Học viên (FREE)**: `learner@sakurajapanese.app` / `Sakura123!`
- **Quản trị viên (PRO / Admin)**: `admin@sakurajapanese.app` / `AdminSakura123!`
-->

## Tài Liệu Chuyên Sâu

- [Kiến trúc hệ thống](docs/ARCHITECTURE.md)
- [Thiết kế 41 bảng MySQL](docs/DATABASE_SCHEMA.md)
- [Bản quyền & Nguồn dữ liệu](docs/DATA_LICENSES.md)
- [Hướng dẫn Build & Phát hành Apple App Store, Google Play Store & Web](docs/DEPLOYMENT_STORES.md)

<!-- cd /Users/levanquang/mobileApp/apps/backend && npx tsx src/scripts/regenerateCombosWithGemini.ts -->
<!-- ~/update-appmobile.sh -->
