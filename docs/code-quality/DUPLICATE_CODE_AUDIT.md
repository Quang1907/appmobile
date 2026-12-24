# DUPLICATE CODE AUDIT – SAKURA JAPANESE

Ngày kiểm toán: 2026-12-24  
Phạm vi: 4 cấp độ trùng lặp (Exact, Structural, Functional, Business Logic) trên toàn monorepo.

## 1. Các cụm trùng lặp cần hợp nhất (Đạt chuẩn kiểm định 10 câu hỏi Phase 4)

| # | Cấp độ | Vị trí trùng lặp | Mô tả & Bằng chứng | Quyết định hợp nhất |
|---|---|---|---|---|
| 1 | **Level 1 (Exact)** | `apps/backend/src/modules/admin/{grammar,kanji,reading,vocabulary}.types.ts` | 4 hàm Zod preprocessor `optNullableStr`, `optDefaultStr`, `optNullablePosInt`, `optNullableNum` sao chép giống hệt nhau ở 3–4 file. | Hợp nhất về `apps/backend/src/modules/admin/admin.validation.ts`. |
| 2 | **Level 1 (Exact)** | `apps/backend/src/modules/admin/{grammar,kanji,reading,vocabulary}.service.ts` | Hàm `fmtDt` (`toISOString().replace('T', ' ').slice(0, 19)`) lặp lại y hệt ở 4 admin service. | Hợp nhất thành `formatSqlDateTime` trong `apps/backend/src/shared/utils/formatters.ts`. |
| 3 | **Level 1 (Exact)** | `apps/backend/src/modules/ai/{grammarVocabQc,sentenceValidation}.service.ts`, `learning/smartLearning.service.ts`, `admin/{admin,grammar}.service.ts`, `auth/auth.service.ts` | Hàm `sha256` / `crypto.createHash('sha256').update(...).digest('hex')` viết lặp lại ở 6 service. | Hợp nhất thành `sha256Hex` trong `apps/backend/src/shared/utils/crypto.ts`. |
| 4 | **Level 2 (Structural)** | `apps/backend/src/modules/sentences/sentences.service.ts` (`parseJsonStringArray`) & `apps/backend/src/modules/admin/reading.service.ts` (`parseStrArr`) | Cùng logic parse JSON array of strings an toàn (hỗ trợ cả array đã parse lẫn JSON string). | Hợp nhất thành `parseJsonStringArray` trong `apps/backend/src/shared/utils/parse.ts`. |
| 5 | **Level 2 (Structural)** | 11 service/controller backend (`admin/*`, `vocabulary`, `kanji`, `sentences`, `conjugation`) | Logic parse phân trang `page`, `limit`, `offset` (`Math.max(1, parseInt(...))`) và lọc `normalizeJlptCode` lặp lại ở 11+ chỗ. | Hợp nhất thành `parsePagination` và `normalizeJlptCode` trong `apps/backend/src/shared/utils/parse.ts`. |

---

## 2. Các cụm giống hình thức nhưng KHÁC nghiệp vụ (Giữ riêng theo Phase 4)

| # | Vị trí | Lý do KHÔNG gộp |
|---|---|---|
| 1 | `checkTranslationAlignment` trong `fifteenLayerAnalyzer.ts` vs `sentenceQualityAudit.ts` | File 1 kiểm tra xung đột sắc thái ngữ dụng (cho phép vs cấm đoán); File 2 kiểm tra chất lượng dịch tổng quát (thiếu dịch, sót chữ Nhật, placeholder). Output và rule khác nhau → giữ riêng để không tạo coupling giả. |
| 2 | `listSentences` trong `modules/sentences/` vs `modules/admin/grammar.service.ts` | Learner endpoint bắt buộc JOIN `sentence_quality_audits` lọc `APPROVED` + trả token học tập; Admin endpoint hiển thị cả câu chưa duyệt/bị từ chối để quản trị CRUD. Khác quyền truy cập & nghiệp vụ → giữ riêng. |
| 3 | `listReadingPassages` trong `modules/sentences/` vs `modules/admin/reading.service.ts` | Learner endpoint chỉ trả `is_official = 1` kèm full questions; Admin endpoint hỗ trợ phân trang + quản trị bài nháp (`is_official = 0`). Khác nghiệp vụ → giữ riêng. |
| 4 | `packages/shared/src/engines/*` | Toàn bộ Domain Engines (Conjugation, Grammar Compatibility, Grammar Composition, 15-Layer Analyzer, Sentence Quality Audit, Reasoning Engine, Kanji Stroke Engine, FSRS/SRS) đã tập trung tại `@sakura/shared` — **0 trùng lặp business logic giữa Backend và Mobile**. |
