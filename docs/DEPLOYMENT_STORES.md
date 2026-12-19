# Hướng Dẫn Build & Phát Hành SAKURA JAPANESE lên Apple App Store, Google Play Store và Website

Ứng dụng `apps/mobile` đã được cấu hình sẵn `app.json` (iOS Bundle ID `com.sakurajapanese.app`, Android Package `com.sakurajapanese.app`, quyền micro/speech, App Icon 1024×1024, Splash Screen, Web PWA) và `eas.json`.

## 1. Triển Khai Backend Production (Node.js + MySQL 8 + Redis)
1. Thiết lập MySQL 8 (UTF8MB4) và Redis (tùy chọn).
2. Cấu hình biến môi trường từ `apps/backend/.env.example`:
   - Đặt `NODE_ENV=production`
   - Đặt `JWT_SECRET` và `JWT_REFRESH_SECRET` ngẫu nhiên tối thiểu 32 ký tự.
   - Cấu hình `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`.
   - Cấu hình 1 trong các khóa AI backend: `GEMINI_API_KEY`, `OPENAI_API_KEY`, hoặc `ANTHROPIC_API_KEY` (tuyệt đối không đưa vào frontend).
   - Thiết lập `CORS_ORIGIN=https://sakurajapanese.app`.
3. Chạy build, migration và seed dữ liệu chính thức:
   ```bash
   npm run build:shared
   npm run build:backend
   npm run db:migrate
   npm run db:seed
   npm run start --workspace=@sakura/backend
   ```

## 2. Phát Hành Lên Apple App Store (iOS)
Yêu cầu: Tài khoản Apple Developer Program (\$99/năm) và Expo EAS CLI (`npm i -g eas-cli`).

```bash
cd apps/mobile
eas login
eas project:init   # Cập nhật projectId thực tế trong app.json
```

Cập nhật `apps/mobile/eas.json`:
- Thay `EXPO_PUBLIC_API_URL` trong profile `production` bằng domain HTTPS backend của bạn (vd `https://api.sakurajapanese.app/api`).
- Điền `appleId`, `ascAppId`, `appleTeamId` trong mục `submit.production.ios`.

Build bản `.ipa` chuẩn Store và đẩy trực tiếp lên App Store Connect / TestFlight:
```bash
eas build --platform ios --profile production
eas submit --platform ios --profile production
```

Checklist kiểm duyệt Apple App Review:
- Quyền `NSMicrophoneUsageDescription` & `NSSpeechRecognitionUsageDescription` đã khai báo rõ tiếng Việt trong `app.json`.
- `ITSAppUsesNonExemptEncryption: false` đã bật sẵn.
- Hỗ trợ đăng nhập & khám phá học thử không bắt buộc tạo tài khoản ngay lập tức.
- Hỗ trợ Light Mode, Dark Mode và iPad (`supportsTablet: true`).

## 3. Phát Hành Lên Google Play Store (Android)
Yêu cầu: Tài khoản Google Play Console và file `google-play-service-account.json`.

Build gói **Android App Bundle (`.aab`)** chuẩn Google Play (đã cấu hình `buildType: "app-bundle"` trong `eas.json`):
```bash
cd apps/mobile
eas build --platform android --profile production
eas submit --platform android --profile production
```
(Hoặc dùng `--profile preview` để xuất file `.apk` cài test nội bộ ngay trên máy Android).

## 4. Phát Hành Website & PWA (Offline-Ready)
Xuất bản gói static production Web + Service Worker (`public/sw.js`) + `manifest.json`:
```bash
EXPO_PUBLIC_API_URL=https://api.sakurajapanese.app/api npm run build:web
```
Thư mục đầu ra `apps/mobile/dist/` có thể deploy ngay lên Vercel, Cloudflare Pages, Netlify hoặc Nginx với SPA fallback (`/* → /index.html`) và HTTPS để kích hoạt tính năng cài đặt PWA & học offline qua IndexedDB.
