# REUSABILITY AUDIT – SAKURA JAPANESE

Ngày kiểm toán: 2026-12-24

## 1. Đánh giá tái sử dụng hiện tại

### A. Shared Domain Engines (`packages/shared/src/engines/`) — TỐT
- **Japanese Text & Kana**: `kana.ts` (`kanaToRomaji`, `katakanaToHiragana`, `normalizeJapanese`).
- **Conjugation Engine**: `conjugation.ts` (phân loại động từ nhóm 1/2/3, tính từ い/な, chia đủ các thể).
- **Grammar Compatibility & Composition**: `grammarCompatibility.ts`, `grammarComposition.ts`.
- **Quality & Reasoning Engines**: `fifteenLayerAnalyzer.ts`, `sentenceQualityAudit.ts`, `grammarVocabCombinationQc.ts`, `reasoning/engine.ts`.
- **Kanji Stroke Engine**: `kanjiStroke.ts` (`parseSvgPathToPoints`, `resamplePolyline`, chấm điểm vẽ nét).
- **Spaced Repetition & Adaptive**: `fsrs.ts`, `srs.ts`, `goalBrain.ts`, `errorClassifier.ts`.
- **Đánh giá**: Cả Backend và Mobile đều dùng chung 1 nguồn chuẩn từ `@sakura/shared`, không có tình trạng mỗi bên tự viết lại thuật toán.

### B. Backend Shared Utilities (`apps/backend/src/shared/`) — CẦN BỔ SUNG CÓ CHỌN LỌC
Trước refactor, Backend mới có `errors/AppError.ts`, `cache/`, `ws/`. Thiếu các utility nhỏ gọn theo đúng domain kỹ thuật khiến code bị lặp ở các module:
- `apps/backend/src/shared/utils/crypto.ts` → `sha256Hex(value)`
- `apps/backend/src/shared/utils/formatters.ts` → `formatSqlDateTime(val)`
- `apps/backend/src/shared/utils/parse.ts` → `parseJsonStringArray(val)`, `parsePagination(query, opts)`, `normalizeJlptCode(val)`
- `apps/backend/src/modules/admin/admin.validation.ts` → Zod preprocessors dùng riêng cho Admin CRUD (`optNullableStr`, `optDefaultStr`, `optNullablePosInt`, `optNullableNum`).

### C. Mobile Shared Components & Libs (`apps/mobile/src/`) — TỐT
- **UI Primitives**: `components/SakuraPrimitives.tsx` (`SakuraScreen`, `SakuraCard`, `SakuraButton`, `SakuraChip`, `SectionHeader`), `SakuraAlertModal.tsx`, `PosBadge.tsx`, `VisibilityToggleBar.tsx`, `ChibiMascot.tsx`.
- **Shared Services**: `lib/api.ts`, `lib/speech.ts`, `lib/offlineDb.ts` (native SQLite + `.web.ts` IndexedDB), `lib/syncEngine.ts`, `lib/ws.ts`, `lib/useOfflineData.ts`.
- **Đánh giá**: Cấu trúc tái sử dụng đã gọn, không cần tạo thêm hook/wrapper giả.
