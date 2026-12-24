# Dependency & Coupling Audit — Sakura Japanese

> Kết quả phân tích đồ thị phụ thuộc tĩnh (AST/import graph) trên toàn bộ 4 workspace (`packages/shared`, `packages/data-engine`, `apps/backend`, `apps/mobile`).

---

## 1. Sơ Đồ Phụ Thuộc Hiện Tại (Current Dependency Graph)

```mermaid
flowchart TD
  subgraph Shared["packages/shared (Domain & Engines)"]
    S_TYPES["types/"]
    S_KANA["engines/kanaRomaji"]
    S_CONJ["engines/conjugation"]
    S_COMP["engines/grammarComposition (2491L)"]
    S_COMPAT["engines/grammarCompatibility (1271L)"]
    S_REAS["engines/reasoning/"]
    S_SMART["engines/smartLearning/"]
    S_QC["engines/sentenceQualityAudit + aiSentenceValidator + comboQc"]
  end

  S_CONJ --> S_KANA
  S_COMP --> S_KANA
  S_COMPAT --> S_CONJ
  S_COMPAT --> S_COMP
  S_COMPAT --> S_REAS
  S_QC --> S_COMP
  S_QC --> S_CONJ
  S_SMART --> S_REAS

  subgraph Backend["apps/backend/src"]
    B_APP["app.ts"]
    B_DB["db/pool.ts (MySQL)"]
    B_LEARN["modules/learning (Progress+SRS+Sync+Errors)"]
    B_AI["modules/ai (LLM+Validation+QC)"]
    B_GRAM["modules/grammar"]
    B_VOCAB["modules/vocabulary"]
    B_KANJI["modules/kanji"]
    B_ADMIN["modules/admin"]
    B_COMM["modules/community"]
  end

  B_APP --> B_GRAM & B_VOCAB & B_KANJI & B_LEARN & B_AI & B_ADMIN & B_COMM
  B_GRAM --> B_AI
  B_GRAM --> B_LEARN
  B_KANJI --> B_LEARN
  B_COMM --> B_LEARN
  B_ADMIN --> B_AI
  B_GRAM & B_VOCAB & B_LEARN & B_AI & B_ADMIN --> B_DB
```

---

## 2. Phát Hiện Vòng Phụ Thuộc (Circular Dependencies)

Quét DFS trên toàn bộ đồ thị import phát hiện **3 vòng lặp thực tế** (0 vòng ở `shared`, `backend`, `mobile`; **3 vòng** tại `packages/data-engine/src/datasets/`):

| # | Chu trình vòng lặp phát hiện | Nguyên nhân | Cách tháo gỡ |
| --- | --- | --- | --- |
| 1 | `datasets/kanji.ts` → `datasets/kanjiExtra.ts` → `datasets/kanji.ts` | `kanjiExtra.ts` import type `RawKanjiSeed` từ `kanji.ts`, trong khi `kanji.ts` import mảng dữ liệu từ `kanjiExtra.ts` | Tách interface `RawKanjiSeed` ra `datasets/types.ts` |
| 2 | `datasets/vocabulary.ts` → `datasets/vocabularyExtra.ts` → `datasets/vocabulary.ts` | `vocabularyExtra.ts` import type `RawVocabSeed` từ `vocabulary.ts` | Tách interface `RawVocabSeed` ra `datasets/types.ts` |
| 3 | `datasets/grammar.ts` → `datasets/grammarExtra.ts` → `datasets/grammar.ts` | `grammarExtra.ts` import type `RawGrammarSeed` từ `grammar.ts` | Tách interface `RawGrammarSeed` ra `datasets/types.ts` |

---

## 3. Phân Tích Liên Kết Chéo Module (Cross-Module Coupling)

### A. Backend (`apps/backend/src/modules/`)
| Module nguồn | Đang phụ thuộc trực tiếp vào | Vấn đề kiến trúc | Giải pháp chuẩn hóa |
| --- | --- | --- | --- |
| `modules/grammar` | `modules/ai/grammarVocabQc.service.ts`, `modules/learning/progress.service.ts` | Import trực tiếp file nội bộ của 2 module khác | Giao tiếp qua public barrel `modules/ai/index.ts` & `modules/learning-progress/index.ts` (interface contract) |
| `modules/kanji`, `modules/conjugation`, `modules/sentences` | `modules/learning/progress.service.ts` | Cùng phụ thuộc trực tiếp vào `progress.service.ts` thay vì contract chung | Chuẩn hóa `LearningActivityRecorder` interface ở tầng Application |
| `modules/community` (`notifications`) | `modules/learning/smartLearning.service.ts` | Module cộng đồng gọi trực tiếp vào `smartLearning.service.ts` chỉ để đọc/ghi bảng `notification_preferences` | Tách `notifications` khỏi `smartLearning.service.ts` thành repository & service độc lập |
| `modules/admin` | `modules/ai/sentenceValidation.service.ts`, `modules/ai/grammarVocabQc.service.ts` | Gọi thẳng implementation nội bộ | Gọi qua `SentenceValidationContract` / `ComboQcContract` |
| `modules/vocabulary` | Truy vấn SQL trực tiếp sang bảng `grammar_compatibility`, `grammar_examples`, `grammar_vocab_combinations` | Vi phạm ranh giới Database giữa Vocabulary và Grammar | Tách truy vấn ví dụ/ngữ pháp liên kết qua port/adapter đọc chung |

### B. Mobile (`apps/mobile/src/features/`)
| Feature nguồn | Đang import chéo từ | Vấn đề kiến trúc | Giải pháp chuẩn hóa |
| --- | --- | --- | --- |
| `features/community` (`SearchScreen`) | `features/kanji/components/KanjiHandwritingPad` | Import sâu vào thư mục nội bộ `components/` của feature khác | Export `KanjiHandwritingPad` qua public API `features/kanji/index.ts` hoặc đưa về `src/components/` dùng chung |
| `features/jlpt` (`LessonDetailScreen`) | `features/practice/components/ReadingPassageCard`, `features/community/components/EntityCommentsSection` | Import sâu xuyên 2 feature khác | Export qua public `index.ts` của từng feature hoặc tách widget tái sử dụng vào `src/components/` |
| `features/grammar`, `features/kanji`, `features/vocabulary` | `features/community/components/EntityCommentsSection` | 4 feature cùng import thẳng file nội bộ của `community` | Xuất `EntityCommentsSection` tại public barrel `features/community/index.ts` |
| `lib/offlineResolver.ts` | Import trực tiếp `offlineDb` + xử lý toàn bộ 8 domain | Điểm nghẽn phụ thuộc tập trung (Single Point of Coupling — 1.073 dòng) | Tách thành các `OfflineRepository` theo từng domain, đăng ký qua route dispatcher mỏng |

---

## 4. Điểm Khỏe Hiện Tại Cần Bảo Toàn

1. **Tầng Domain trong `packages/shared` đã hoàn toàn độc lập framework**: Không có bất kỳ import nào từ `express`, `mysql2`, `react`, `react-native`, hay `expo`.
2. **Mobile `app/` đã siêu mỏng 100%**: 38/38 màn hình đều nằm trong `src/features/<feature>/screens/`, mọi file trong `app/` chỉ là 1 dòng re-export cho Expo Router.
3. **0 lỗi circular dependency** trong cả `shared`, `backend` và `mobile`.
