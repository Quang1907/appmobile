# Target Architecture — Sakura Japanese

> Kiến trúc đích tuân thủ **Clean Architecture + Modular Domain-Driven Design (DDD)**, tách bạch 11 miền nghiệp vụ cốt lõi với hướng phụ thuộc một chiều:
> `Presentation → Application → Domain ← Infrastructure`

---

## 1. Sơ Đồ Kiến Trúc Đích (Target Modular Architecture)

```mermaid
flowchart LR
  subgraph Presentation["Presentation Layer"]
    M_UI["Mobile / Web Expo Screens & Components"]
    B_HTTP["Backend Express Routes & Controllers"]
  end

  subgraph Application["Application Layer (Use Cases & Orchestration)"]
    UC_VOCAB["Vocabulary Use Cases"]
    UC_GRAM["Grammar & Compatibility Use Cases"]
    UC_KANJI["Kanji & Writing Use Cases"]
    UC_SENT["Sentence Builder & Validator Use Cases"]
    UC_PROG["Learning Progress Use Cases"]
    UC_REV["Review & SRS Queue Use Cases"]
    UC_OFF["Offline Package Use Cases"]
    UC_SYNC["Sync & Conflict Resolution Use Cases"]
    UC_AI["AI Teacher & QC Use Cases"]
  end

  subgraph Domain["Pure Domain Layer (packages/shared — Zero Framework/DB)"]
    D_CONJ["Conjugation Engine (Classifier / Transformer / Validator)"]
    D_COMPAT["Grammar Compatibility Engine"]
    D_SENT["Sentence Parser / Builder / Quality Audit"]
    D_STROKE["Kanji Stroke Engine"]
    D_SRS["SRS & Adaptive Review Engine"]
    D_GOAL["Strategic Goal Planning Engine"]
  end

  subgraph Infra["Infrastructure Layer"]
    I_MYSQL["MySQL Repositories (apps/backend)"]
    I_LOCAL["SQLite / IndexedDB Repositories (apps/mobile)"]
    I_LLM["AI Providers (Gemini / OpenAI / Anthropic)"]
    I_CACHE["Memory & Redis Cache"]
  end

  M_UI --> Application
  B_HTTP --> Application
  Application --> Domain
  Infra -. implements interfaces .-> Application
```

---

## 2. Ranh Giới 11 Miền Nghiệp Vụ Đích (Bounded Contexts)

| # | Miền nghiệp vụ | Trách nhiệm duy nhất (SRP) | Không được phép làm |
| --- | --- | --- | --- |
| **A** | **Vocabulary** | Từ vựng, nghĩa, kana, romaji, Hán Việt, loại từ, JLPT, senses, tags, ví dụ | Không chia động từ, không tự suy luận ngữ pháp, không tính SRS |
| **B** | **Kanji** | Kanji, Onyomi/Kunyomi, bộ thủ (`radicals`), nét SVG KanjiVG, `KanjiStrokeEngine`, luyện viết | Không tính điểm tổng tiến độ người dùng |
| **C** | **Grammar** | Mẫu ngữ pháp, công thức, ý nghĩa, điều kiện, sắc thái, ví dụ, JLPT, bài học | Không tự viết thuật toán chia động từ, không hardcode danh sách từ |
| **D** | **Conjugation** | Phân loại động từ 1/2/3, tính từ い/な, danh từ; chia tất cả các thể; kiểm tra chia thể | Không truy cập DB, không phụ thuộc UI |
| **E** | **Grammar Compatibility** | Đối chiếu `(GrammarPattern, WordType, VerbGroup, Conjugation)` + kiểm tra ngữ nghĩa 15 lớp + giải thích lỗi | Không trộn vào `GrammarService` hay `VocabularyService` |
| **F** | **Sentence** | Tách riêng `SentenceBuilder`, `SentenceParser`, `SentenceValidator` (9 tiêu chí + logic 2 vế) | Không trộn lẫn CRUD admin vào engine phân tích |
| **G** | **Learning Progress** | Ghi nhận hoạt động học, độ chính xác, streak, XP, thống kê tiến độ bài/từ/Kanji | Không chứa thuật toán SRS hay hàng đợi ôn tập |
| **H** | **Review Engine** | Thuật toán Spaced Repetition (SM-2/FSRS), phân cụm lỗi, ưu tiên nội dung yếu, tạo Review Queue | Không trực tiếp quản lý hồ sơ người dùng hay đồng bộ mạng |
| **I** | **Offline** | Tải gói JLPT, lưu trữ SQLite (Native) & IndexedDB (Web), phiên bản dữ liệu, đọc offline | Không xử lý conflict sync hai chiều với server |
| **J** | **Synchronization** | Sync queue, upload tiến độ cục bộ, tải cập nhật từ xa, phát hiện & giải quyết xung đột, retry | Không quản lý tải gói nội dung tĩnh |
| **K** | **AI Teacher & QC** | Tích hợp provider (Gemini/OpenAI), prompt management, context builder, reasoning, AI QC | Không tự tạo quy tắc ngữ pháp trái với dữ liệu chính thức |

---

## 3. Cấu Trúc Chuẩn Bên Trong Mỗi Module

### Backend (`apps/backend/src/modules/<feature>/`)
```text
<feature>/
├── <feature>.types.ts        # DTO, Zod schemas, domain interfaces
├── <feature>.repository.ts   # 100% SQL / MySQL queries (không chứa business logic)
├── <feature>.service.ts      # Application use-cases & orchestration (không chứa req/res)
├── <feature>.controller.ts   # Nhận req, gọi service, trả res.json (không chứa SQL)
├── <feature>.routes.ts       # Chỉ khai báo Express Router + middleware
└── index.ts                  # Public barrel — điểm giao tiếp duy nhất cho module khác
```

### Shared Domain (`packages/shared/src/engines/`)
- Tách các engine lớn (`grammarComposition.ts`, `conjugation.ts`, `grammarCompatibility.ts`) thành thư mục có trách nhiệm đơn (`classifier`, `transformer`, `validator`, `rules`) và re-export đầy đủ tại `packages/shared/src/index.ts` (100% backward-compatible).

### Mobile (`apps/mobile/src/features/<feature>/`)
```text
<feature>/
├── api/          # Typed API calls (tách khỏi Screen)
├── hooks/        # Custom hooks / state machines (tách business logic khỏi UI)
├── components/   # Sub-components nội bộ của feature
├── screens/      # Màn hình trình bày (Presentation)
├── types.ts      # View-model & DTO types
└── index.ts      # Public exports cho feature khác
```

---

## 4. Hợp Đồng Giao Tiếp Giữa Các Module (Inter-Module Contracts)

1. **Grammar Compatibility Flow**:
   `GrammarController` → `GrammarService` → `GrammarCompatibilityEngine` (`@sakura/shared`) ← `VocabularyProvider` + `ConjugationEngine` → `CompatibilityResult` (kèm `APPROVED` QC gate).
2. **Learning & Review Flow**:
   `Vocabulary / Grammar / Kanji` → `LearningActivityRecorder` (`modules/learning-progress`) → `ReviewEngine` (`modules/review-engine`) → `ReviewQueue`.
3. **Offline & Sync Separation**:
   - `OfflineModule` (`apps/mobile/src/features/offline` + `src/lib/offline/`) chỉ quản lý tải gói & đọc cục bộ qua repository theo domain.
   - `SyncModule` (`apps/backend/src/modules/sync` + `apps/mobile/src/lib/sync/`) chỉ quản lý `sync_queue`, upload/download delta và conflict resolution.

---

## 5. Lộ Trình Thực Thi 12 Phase (Có Checkpoint & Kiểm Thử Sau Mỗi Phase)

| Phase | Nội dung thực hiện | Checkpoint bắt buộc |
| --- | --- | --- |
| **Phase 1–4** | Deep Audit + Dependency Graph + Target Architecture (**ĐÃ HOÀN TẤT**) | Xuất đủ 3 báo cáo nền tảng |
| **Phase 5** | Gỡ 3 circular dependencies trong `packages/data-engine/src/datasets/` + lập `FILE_MAPPING.md` | 0 circular deps, `data-engine` tests pass |
| **Phase 6** | Refactor Shared Domain (`grammarComposition`, `conjugation`, `grammarCompatibility`) theo SRP | 76/76 unit tests pass, `tsc --noEmit` = 0 |
| **Phase 7** | Hoàn tất tách 5 lớp cho 20 file Backend còn lại trong Blacklist + tách `learning` thành `learning-progress`, `review-engine`, `sync` | 0 SQL trong `*.routes.ts`, `tsc --noEmit` = 0 |
| **Phase 8** | Refactor các God-screens Mobile (`GrammarVocabScreen`, `VocabularyListScreen`, `AdminDashboardScreen`) tách `hooks/` & `api/` + public `index.ts` cho từng feature | `tsc --noEmit` = 0, Expo Web build pass |
| **Phase 9** | Tách `offlineResolver.ts` (1.073 dòng) thành domain Offline Repositories + Sync Module độc lập | Offline + Sync hoạt động nguyên vẹn |
| **Phase 10** | Tách `AI Teacher` thành `providers/`, `prompts/`, `contextBuilder`, `ai.repository` | Live Gemini & AI Teacher endpoints 200 OK |
| **Phase 11–12** | Kiểm thử hồi quy toàn hệ thống + hoàn thiện toàn bộ tài liệu trong `docs/` | 100% tiêu chuẩn Mục X đạt |
