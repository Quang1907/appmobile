# REFACTOR PLAN – SAKURA JAPANESE CODE QUALITY

Ngày lập kế hoạch: 2026-12-24  
Nguyên tắc: `Correctness > Maintainability > Reusability > Performance > Code Size`.

## Nhóm 1: Dọn Dead Code trong `@sakura/shared` & `@sakura/data-engine`
1. Xóa `ClauseTemplate`, `buildNaturalSentenceTemplate`, `PREFIX_KANA_MAP`, `resolvePrefixKana` trong `packages/shared/src/engines/grammarCompatibility.ts`.
2. Xóa unused type import `SocialRegisterType` trong `packages/shared/src/engines/grammarComposition.ts`.
3. Đổi tên tham số không dùng thành `_tokens`, `_sentence` trong `packages/shared/src/engines/reasoning/engine.ts` (giữ nguyên public signature).
4. Xóa unused type import `JlptCode` trong `packages/data-engine/src/datasets/grammarCurriculum.ts`.
5. **Kiểm chứng**: `npm run typecheck` + `npm run test --workspace=@sakura/shared` + `npm run test --workspace=@sakura/data-engine`.

## Nhóm 2: Hợp nhất Duplicate Utilities trong `@sakura/backend`
1. Tạo 3 utility chuyên biệt, gọn nhẹ trong `apps/backend/src/shared/utils/`:
   - `crypto.ts`: `sha256Hex`
   - `formatters.ts`: `formatSqlDateTime`
   - `parse.ts`: `parseJsonStringArray`, `parsePagination`, `normalizeJlptCode`
2. Tạo `apps/backend/src/modules/admin/admin.validation.ts` gom 4 Zod preprocessors (`optNullableStr`, `optDefaultStr`, `optNullablePosInt`, `optNullableNum`).
3. Cập nhật các module backend đang lặp code (`admin/*`, `sentences`, `ai/*`, `learning/smartLearning`, `auth`, `vocabulary`, `kanji`) dùng đúng helper chuẩn.
4. **Kiểm chứng**: `npm run typecheck --workspace=@sakura/backend` + clean build `apps/backend/dist`.

## Nhóm 3: Dọn Dead Code & Unused Dependencies trong `@sakura/mobile`
1. Dọn `SettingsScreen.tsx`: xóa `metaQuery` (tránh gọi thừa `/jlpt/metadata`), xóa `TextInput`, `showDeleteBox`, `deletePassword`, `deleting`, `handleDeleteAccount`.
2. Xóa unused imports: `Ionicons` trong `GoalBrainScreen.tsx`, `SakuraButton` trong `VocabularyDetailScreen.tsx`.
3. Gỡ 2 dependency `CONFIRMED_UNUSED` (`expo-haptics`, `query-string`) khỏi `apps/mobile/package.json`.
4. **Kiểm chứng**: `npm run typecheck --workspace=@sakura/mobile` + `npm run build:web` (Node 22).

## Nhóm 4: Regression Testing toàn hệ thống & Báo cáo cuối cùng
1. Chạy full `npm run typecheck` (4 workspace) + 76 unit tests + clean backend build + Expo Web build.
2. Khởi động lại backend server, chạy script kiểm thử API end-to-end cho các luồng cốt lõi.
3. Cập nhật `REFACTOR_PROGRESS.md` và `FINAL_CODE_QUALITY_REPORT.md`.
