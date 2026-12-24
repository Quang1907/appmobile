# DEAD CODE AUDIT – SAKURA JAPANESE

Ngày kiểm toán: 2026-12-24  
Phạm vi: Toàn bộ 333 file TypeScript/JavaScript trên 4 workspace (`packages/shared`, `packages/data-engine`, `apps/backend`, `apps/mobile`) + toàn bộ assets (`apps/mobile/assets`).

## 1. Phân loại kết quả

| Nhóm | Số lượng | Hành động |
|---|---:|---|
| `CONFIRMED_UNUSED` | 15 mục (240+ dòng dead functions, 11 unused imports/states, 2 unused deps) | Xóa / dọn sạch an toàn trong Phase 5 |
| `RUNTIME_ENTRY` | 10 file CLI/migration/ingestion + 7 Expo peer deps | Giữ nguyên (entry point runtime/CLI) |
| `PUBLIC_API` | 2 tham số public engine (`_tokens`, `_sentence`) | Tiền tố `_` giữ nguyên signature public |
| `DEAD_ASSETS` | 0 file (5/5 assets đang được dùng) | Không cần xóa |
| `COMMENTED_OUT_CODE` | 0 block lớn | Sạch |

---

## 2. Chi tiết `CONFIRMED_UNUSED` (Sẽ xử lý trực tiếp)

| # | File & Dòng | Loại vấn đề | Mức độ | Bằng chứng phát hiện | Phương án xử lý |
|---|---|---|---|---|---|
| 1 | `packages/shared/src/engines/grammarCompatibility.ts:153-351` | Dead Interface & Function (`ClauseTemplate`, `buildNaturalSentenceTemplate`) | Cao | `tsc --noUnusedLocals`: TS6133. Đã bị thay thế bởi `grammarComposition.ts`. | Xóa hoàn toàn (~198 dòng). |
| 2 | `packages/shared/src/engines/grammarCompatibility.ts:353-397` | Dead Constant & Function (`PREFIX_KANA_MAP`, `resolvePrefixKana`) | Trung bình | `tsc --noUnusedLocals`: TS6133. Không được gọi ở bất kỳ đâu. | Xóa hoàn toàn (~45 dòng). |
| 3 | `packages/shared/src/engines/grammarComposition.ts:9` | Unused Type Import (`SocialRegisterType`) | Thấp | `tsc --noUnusedLocals`: TS6196. | Xóa import thừa. |
| 4 | `packages/data-engine/src/datasets/grammarCurriculum.ts:1` | Unused Type Import (`JlptCode`) | Thấp | `tsc --noUnusedLocals`: TS6196. | Xóa import thừa. |
| 5 | `apps/mobile/src/features/home/screens/SettingsScreen.tsx:83-94` | Dead Query (`metaQuery` gọi `/jlpt/metadata`) | Cao | `tsc --noUnusedLocals`: TS6133. Gây dư thừa 1 HTTP request mỗi lần mở Settings dù không render. | Xóa `metaQuery` thừa. |
| 6 | `apps/mobile/src/features/home/screens/SettingsScreen.tsx:10,42-44,179-194` | Dead UI State & Handler (`TextInput`, `showDeleteBox`, `deletePassword`, `deleting`, `handleDeleteAccount`) | Trung bình | `tsc --noUnusedLocals`: TS6133 (6 lỗi). Không còn JSX nào sử dụng sau khi tách UI. | Xóa import, state và handler thừa. |
| 7 | `apps/mobile/src/features/ai-coach/screens/GoalBrainScreen.tsx:1` | Unused Import (`Ionicons`) | Thấp | `tsc --noUnusedLocals`: TS6133. | Xóa import thừa. |
| 8 | `apps/mobile/src/features/vocabulary/screens/VocabularyDetailScreen.tsx:8` | Unused Import (`SakuraButton`) | Thấp | `tsc --noUnusedLocals`: TS6133. | Xóa import thừa. |
| 9 | `apps/mobile/package.json:23,30` | Unused Dependencies (`expo-haptics`, `query-string`) | Trung bình | `grep` toàn monorepo trả về 0 import/plugin reference. | Gỡ khỏi `apps/mobile/package.json`. |

---

## 3. Chi tiết `RUNTIME_ENTRY` & `PUBLIC_API` (Giữ nguyên)

- **Backend CLI/Migration**: `apps/backend/src/db/migrate.ts`, `apps/backend/src/db/seed.ts`, `apps/backend/src/scripts/*` → `RUNTIME_ENTRY` (chạy qua `npm run db:migrate`, `npm run db:seed`, CLI scripts).
- **Data-Engine CLI Pipelines**: 9 script trong `packages/data-engine/src/` (`ingestLibraries.ts`, `compileOpenJlptGrammar.ts`, `cleanGrammarCompatibility.ts`, `ingestLessonReadings.ts`, `ingestLessonSentences.ts`, `ingestMassiveWritingData.ts`, `organizeCurriculumLessons.ts`, `seedLongBuilderSentences.ts`, `translateDatabaseVi.ts`) → `RUNTIME_ENTRY` (chạy trực tiếp bằng `tsx` để biên dịch/nạp dữ liệu từ nguồn mở).
- **Reasoning Public Signatures**: `runContextEngine(..., _tokens, ...)` và `runNaturalnessEngine(_sentence, ...)` trong `packages/shared/src/engines/reasoning/engine.ts` → `PUBLIC_API` (tiền tố `_` để sạch `noUnusedParameters` mà không phá signature).
- **Expo Runtime Peer Dependencies**: `@expo/metro-runtime`, `expo-font`, `expo-linking`, `expo-splash-screen`, `react-dom`, `react-native-screens`, `react-native-web` → `RUNTIME_ENTRY` (bắt buộc bởi Expo Router & React Native Web bundler).
