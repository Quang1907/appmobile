# REFACTOR PROGRESS – SAKURA JAPANESE CODE QUALITY

Ngày hoàn tất: 2026-12-24

## Tiến độ thực thi theo từng nhóm

| Nhóm | Nội dung thực hiện | File thay đổi / tạo mới | Trạng thái | Kết quả kiểm thử |
|---|---|---|---|---|
| **Nhóm 1** | Dọn Dead Code trong `@sakura/shared` & `@sakura/data-engine` | `packages/shared/src/engines/grammarCompatibility.ts` (-245 dòng), `grammarComposition.ts`, `reasoning/engine.ts`, `packages/data-engine/src/datasets/grammarCurriculum.ts` | ✅ DONE | `tsc --noUnusedLocals --noUnusedParameters`: **0 lỗi**; Vitest: **76/76 passed** |
| **Nhóm 2** | Hợp nhất Duplicate Utilities trong `@sakura/backend` | Tạo mới `apps/backend/src/shared/utils/{crypto,formatters,parse}.ts`, `apps/backend/src/modules/admin/admin.validation.ts`. Cập nhật 9 service/types trong `admin/*`, `sentences/`, `ai/*`, `learning/smartLearning.service.ts` | ✅ DONE | `tsc --noUnusedLocals --noUnusedParameters`: **0 lỗi**; Clean `dist` build: **PASS** |
| **Nhóm 3** | Dọn Dead Code & Unused Dependencies trong `@sakura/mobile` | `SettingsScreen.tsx` (-34 dòng, xóa `metaQuery` gọi thừa HTTP + 6 state/handler chết), `GoalBrainScreen.tsx`, `VocabularyDetailScreen.tsx`, `apps/mobile/package.json` (gỡ `expo-haptics`, `query-string`) | ✅ DONE | `tsc --noEmit`: **0 lỗi**; Non-React unused symbols: **0**; Expo Web PWA build: **PASS (1609 modules)** |
| **Nhóm 4** | Kiểm thử hồi quy toàn hệ thống & Live API | Restart backend `dist/index.js` trên cổng `4000`, chạy regression 18 endpoint cốt lõi | ✅ DONE | **18/18 endpoint 200 OK**, **0 circular dependencies** |
