# Module & File Responsibility Audit — Sakura Japanese

> **Phạm vi kiểm toán**: Toàn bộ 4 workspace (`packages/shared`, `packages/data-engine`, `apps/backend`, `apps/mobile`) tại thời điểm `2026-12-24`.
> **Phân loại vi phạm (A–N)**:
> - **A**: File chứa nhiều trách nhiệm | **B**: Function xử lý nhiều nghiệp vụ | **C**: Phụ thuộc quá nhiều module
> - **D**: Hai module trùng nghiệp vụ | **E**: Logic bị sao chép | **F**: UI chứa business logic
> - **G**: Service chứa logic domain khác | **H**: Repository chứa nghiệp vụ | **I**: Controller/Route chứa SQL trực tiếp
> - **J**: Circular dependency | **K**: Shared module ôm đồm | **N**: Thiếu hợp đồng giao tiếp thống nhất

---

## 1. Tổng Quan Trách Nhiệm Các Module Hiện Tại

| Workspace | Module hiện tại | Số file | Tổng dòng | Trách nhiệm thực tế đang gánh | Mã vi phạm | Đánh giá |
| --- | --- | ---: | ---: | --- | --- | --- |
| `shared` | `engines/grammarComposition.ts` | 1 | 2.491 | Kana map + phân loại danh từ + thể động từ + kính ngữ + dịch Việt + ghép câu | **A, B, K** | Cần tách thành 4 sub-module domain |
| `shared` | `engines/grammarCompatibility.ts` | 1 | 1.271 | Lọc từ tương thích + kiểm tra bài tập + phân tích input người dùng | **A, B** | Tách Compatibility Rules & Exercise Evaluator |
| `shared` | `engines/conjugation.ts` | 1 | 873 | Phân loại nhóm động từ + chia thể động từ/tính từ/danh từ + validator | **A** | Tách Classifier / Transformer / Validator |
| `shared` | `engines/reasoning/` | 4 | 2.183 | Phân tích câu 10 bước, sắc thái, ngữ cảnh | Đạt tốt | Chuẩn hóa public interface |
| `shared` | `engines/smartLearning/` | 5 | 1.077 | SRS + đánh giá năng lực + phân cụm lỗi + lập lịch | **A, D** | Tách riêng Review Engine (SRS) khỏi Progress |
| `shared` | `admin/resources.ts` | 1 | 1.894 | Registry 34 tài nguyên Admin | **A, K** | Chia theo domain (content/curriculum/system) |
| `backend` | `modules/offline/` | 5 | 301 | Đóng gói & tải gói JLPT offline (5 lớp chuẩn, `Map O(N)`) | **Đạt chuẩn** | Giữ làm mẫu chuẩn |
| `backend` | `modules/vocabulary/` | 5 | 797 | Tra cứu, taxonomy, chi tiết từ vựng (5 lớp chuẩn) | **G (nhẹ)** | `vocabulary.repository` còn query `grammar_compatibility` → chuyển qua Grammar Interface |
| `backend` | `modules/grammar/` | 5 | 773 | Danh sách, chi tiết, tương thích, chấm bài (5 lớp chuẩn) | **G (nhẹ)** | Tách `GrammarCompatibilityUseCase` & `VocabularyProvider` |
| `backend` | `modules/kanji/` & `radicals/` | 10 | 468 | Kanji, nét viết KanjiVG, bộ thủ (5 lớp chuẩn) | **Đạt chuẩn** | Gộp `radicals` thành sub-domain của Kanji Module |
| `backend` | `modules/jlpt/` | 5 | 611 | Cấp độ JLPT, bài học, metadata (5 lớp chuẩn) | **Đạt chuẩn** | Giữ sạch, chỉ gọi provider các domain |
| `backend` | `modules/learning/` | 7 | 2.856 | Progress + Reviews + SRS + Errors + Sync + Notification Prefs | **A, C, D, G, I** | Bắt buộc tách thành 3 module: **Learning Progress**, **Review Engine**, **Synchronization** |
| `backend` | `modules/ai/` | 6 | 3.436 | LLM Provider + Prompt + Example Composer + Reasoning + Sentence QC + Combo QC | **A, G, I** | Tách AI Provider, Prompt Manager, Validation Engine khỏi Route/SQL |
| `backend` | `modules/goal-brain/` | 2 | 1.756 | Lập kế hoạch mục tiêu + lịch học thích nghi + SQL trực tiếp | **A, B, I** | Tách Domain Planner khỏi Repository & Controller |
| `backend` | `modules/auth/` | 1 | 494 | Đăng ký, đăng nhập, JWT, reset mật khẩu, profile + SQL | **A, I** | Tách 5 lớp chuẩn; tách User/Subscription khỏi Auth |
| `backend` | `modules/sentences/` | 1 | 454 | Câu ví dụ, sentence builder, listening, speaking + SQL | **A, I** | Tách Sentence Repository, Builder, Validator |
| `backend` | `modules/conjugation/` | 1 | 260 | Luyện chia thể + chấm điểm + SQL | **I** | Tách 5 lớp chuẩn |
| `backend` | `modules/search/` | 1 | 547 | Tìm kiếm đa thực thể (vocab/kanji/grammar/radicals) + SQL | **I** | Tách Search Repository & Service |
| `backend` | `modules/community/` | 10 | 803 | `feedback` & `notifications` đã sạch; `comments` & `audio` còn SQL trong routes | **I** | Hoàn tất tách 5 lớp cho `comments` & `audio` |
| `backend` | `modules/admin/` | 7 | 3.672 | CRUD toàn hệ thống + duyệt câu AI — toàn bộ 7 file còn SQL trong routes | **A, I** | Tách Repository + Service + Controller cho từng sub-module |
| `mobile` | `features/practice/` | 10 | 6.819 | 9 màn hình luyện tập (nổi bật `GrammarVocabScreen.tsx` 2.178 dòng) | **A, F** | Tách custom hooks (`useGrammarVocabPractice`), sub-components & API layer |
| `mobile` | `features/ai-coach/` | 5 | 3.100 | AI Teacher, Goal Brain, Learning Center, Review | **A, F** | Tách View-Model hooks & API clients khỏi Screen |
| `mobile` | `features/vocabulary/` & `grammar/` | 4 | 3.219 | Danh sách & chi tiết từ vựng/ngữ pháp (`VocabularyListScreen` 1.403 dòng) | **F** | Tách filter state & API hooks vào `hooks/` & `api/` |
| `mobile` | `lib/offlineResolver.ts` | 1 | 1.073 | Định tuyến API offline + đọc SQLite/IndexedDB + ghép DTO | **A, B, E** | Tách thành Offline Repositories theo từng domain |
| `data-engine` | `datasets/` | 15 | ~7.500 | Dữ liệu seed N5–N1 | **J** | Gỡ 3 vòng circular dependency (`* ↔ *Extra`) |

---

## 2. Bảng Kiểm Toán Chi Tiết Các File Trọng Điểm

| File | Chức năng hiện tại | Trách nhiệm thực tế | Vấn đề | Hướng xử lý |
| --- | --- | --- | --- | --- |
| `packages/shared/src/engines/grammarComposition.ts` | Ghép từ vựng + ngữ pháp | Chứa 6 nghiệp vụ: kana map, phân loại danh từ, thể động từ, kính ngữ, dịch Việt, sinh câu | **A, B** (2.491 dòng) | Tách thành `semanticNounClassifier.ts`, `verbAspectSocial.ts`, `viMeaningComposer.ts`, `sentenceComposer.ts` |
| `packages/shared/src/engines/conjugation.ts` | Chia thể tiếng Nhật | Phân loại nhóm + quy tắc biến đổi + chấm đáp án | **A** (873 dòng) | Tách `classifier.ts`, `transformer.ts`, `validator.ts` dưới `domains/conjugation/` |
| `packages/shared/src/engines/grammarCompatibility.ts` | Kiểm tra tương thích | Lọc tương thích + chấm bài tập + kiểm tra từ thay thế | **A, B** (1.271 dòng) | Tách thành `compatibilityEngine.ts` và `exerciseEvaluator.ts` |
| `apps/backend/src/modules/learning/smartLearning.service.ts` | Dịch vụ học thông minh | Ôn tập SRS + phân cụm lỗi + tiến độ + thông báo + SQL trực tiếp | **A, G, I** (1.315 dòng) | Tách thành `learning-progress`, `review-engine`, `notifications` + Repository riêng |
| `apps/backend/src/modules/learning/sync.routes.ts` | Đồng bộ offline | Xử lý queue, upload progress, conflict resolution + SQL trong route | **A, I** (213 dòng) | Tách thành **Synchronization Module** độc lập (`modules/sync/`) |
| `apps/backend/src/modules/goal-brain/goalBrain.service.ts` | AI Goal Brain | Phân tích mục tiêu + lập kế hoạch + SQL trực tiếp | **A, I** (1.586 dòng) | Tách Domain Planning Engine (thuần TS) khỏi MySQL Repository |
| `apps/backend/src/modules/ai/ai.service.ts` | AI Teacher & ví dụ | Gọi Gemini/OpenAI/Anthropic + dựng prompt + kiểm quota + SQL | **A, G, I** (1.123 dòng) | Tách `providers/`, `prompts/`, `contextBuilder.ts`, `ai.repository.ts` |
| `apps/backend/src/modules/auth/auth.routes.ts` | Xác thực tài khoản | Auth + JWT + đổi mật khẩu + cập nhật user/plan + SQL trong route | **A, I** (494 dòng) | Tách `auth` (JWT/session) & `user` (profile/plan), chuẩn 5 lớp |
| `apps/backend/src/modules/admin/grammar.routes.ts` | Admin CRUD ngữ pháp & câu | Quản lý cả `grammar`, `patterns`, `compatibility`, `sentences` + SQL | **A, I** (827 dòng) | Tách `admin/grammar` và `admin/sentences` thành 2 bộ 5 lớp riêng |
| `apps/mobile/src/features/practice/screens/GrammarVocabScreen.tsx` | Luyện ghép từ + ngữ pháp | UI 2.178 dòng + state machine + audio + chấm câu + lọc | **A, F** (2.178 dòng) | Tách `hooks/useGrammarVocabSession.ts`, `api/grammarVocabApi.ts`, và 4 UI sub-components |
| `apps/mobile/src/lib/offlineResolver.ts` | Giải quyết API offline | Switch-case 1.073 dòng cho toàn bộ endpoint offline | **A, B, E** (1.073 dòng) | Tách thành `offline/repositories/{vocab,grammar,kanji,lesson}OfflineRepo.ts` + router registry |

---

## 3. Tóm Tắt Các Nhóm Lỗi Kiến Trúc Cần Ưu Tiên Xử Lý

1. **20 file `*.routes.ts` ở Backend còn truy cập MySQL trực tiếp** (vi phạm nghiêm trọng nguyên tắc I & hướng phụ thuộc `Presentation → Application → Domain`).
2. **Trộn lẫn Learning Progress, Review Engine (SRS) và Synchronization** trong cùng `modules/learning/`.
3. **3 vòng lặp phụ thuộc (Circular Dependencies)** trong `packages/data-engine/src/datasets/`.
4. **Domain engines quá lớn trong `packages/shared`** (`grammarComposition.ts` 2.491 dòng, `grammarCompatibility.ts` 1.271 dòng) cần tách theo trách nhiệm đơn (SRP) mà vẫn giữ nguyên 100% public exports để không vỡ tương thích ngược.
5. **UI Screens ở Mobile ôm nhiều state & API logic** (`GrammarVocabScreen` 2.178 dòng, `VocabularyListScreen` 1.403 dòng, `AdminDashboardScreen` 1.311 dòng) cần tách `hooks/`, `api/` và sub-components.
