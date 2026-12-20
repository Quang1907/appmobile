/**
 * SAKURA JAPANESE – Admin CMS resource registry.
 *
 * Single source of truth shared by the backend (generic CRUD router + validation)
 * and the frontend (dynamic list/detail/edit forms). Every database table that
 * backs a learning or system feature is registered here so administrators can
 * Create, Read, Update and Delete every record with complete field-level detail.
 */

export type AdminFieldType =
  | 'text'
  | 'textarea'
  | 'int'
  | 'decimal'
  | 'bool'
  | 'enum'
  | 'fk'
  | 'json'
  | 'datetime'
  | 'date'
  | 'password'
  | 'tags'
  | 'children';

export interface AdminFieldOption {
  value: string;
  label: string;
}

export type AdminLookupKey =
  | 'jlptLevels'
  | 'wordTypes'
  | 'verbGroups'
  | 'lessons'
  | 'textbooks'
  | 'topics'
  | 'radicals'
  | 'grammar'
  | 'dataSources';

/** High-cardinality tables queried live via /api/admin/entity-search */
export type AdminEntitySearchKey =
  | 'users'
  | 'vocabulary'
  | 'kanji'
  | 'sentences'
  | 'audioAssets'
  | 'imageAssets'
  | 'quizQuestions';

export interface AdminFieldDef {
  /** camelCase key used by the API & UI */
  key: string;
  /** snake_case database column (generic resources only) */
  column?: string;
  label: string;
  type: AdminFieldType;
  required?: boolean;
  max?: number;
  min?: number;
  options?: AdminFieldOption[];
  lookup?: AdminLookupKey;
  /** Server-side live search picker for large tables (users, vocabulary, kanji, sentences, media...) */
  entitySearch?: AdminEntitySearchKey;
  /** Shown in list table/cards */
  inList?: boolean;
  /** Not editable (server generated) */
  readOnly?: boolean;
  /** Only sent when creating */
  createOnly?: boolean;
  help?: string;
  defaultValue?: unknown;
  /** Sub-fields for `children` type */
  children?: AdminFieldDef[];
}

export interface AdminFilterDef {
  key: string;
  label: string;
  type: 'enum' | 'lookup' | 'entity';
  options?: AdminFieldOption[];
  lookup?: AdminLookupKey;
  entitySearch?: AdminEntitySearchKey;
}

export type AdminResourceGroup =
  | 'content'
  | 'curriculum'
  | 'media'
  | 'users'
  | 'learning'
  | 'ai'
  | 'system';

export interface AdminResourceDef {
  name: string;
  table: string;
  labelVi: string;
  descriptionVi: string;
  icon: string;
  group: AdminResourceGroup;
  /** Primary key column (generic) */
  primaryKey: string;
  /** Bespoke backend router with nested children (vocabulary, kanji, grammar, sentences, reading-passages) */
  custom?: boolean;
  /** Read & delete only (logs) */
  readOnly?: boolean;
  /** Disallow create */
  noCreate?: boolean;
  searchColumns?: string[];
  defaultOrder?: string;
  filters?: AdminFilterDef[];
  fields: AdminFieldDef[];
  /** Field shown as the title of a record */
  titleKey: string;
  subtitleKey?: string;
}

export const ADMIN_GROUP_LABELS: Record<AdminResourceGroup, string> = {
  content: 'Nội dung học tập',
  curriculum: 'Giáo trình & Phân loại',
  media: 'Âm thanh, Hình ảnh & Chibi',
  users: 'Người dùng & Tài khoản',
  learning: 'Tiến độ & Ôn tập SRS',
  ai: 'AI & Bài kiểm tra',
  system: 'Cấu hình, Nguồn dữ liệu & Offline',
};

const JLPT_OPTIONS: AdminFieldOption[] = ['N5', 'N4', 'N3', 'N2', 'N1'].map((c) => ({ value: c, label: c }));

const SKILL_DOMAIN_OPTIONS: AdminFieldOption[] = [
  { value: 'kanji', label: 'Kanji' },
  { value: 'vocabulary', label: 'Từ vựng' },
  { value: 'grammar', label: 'Ngữ pháp' },
  { value: 'conjugation', label: 'Chia thể' },
  { value: 'sentence', label: 'Câu' },
  { value: 'listening', label: 'Nghe' },
  { value: 'speaking', label: 'Nói' },
  { value: 'reading', label: 'Đọc' },
  { value: 'writing', label: 'Viết' },
];

const STUDY_STATUS_OPTIONS: AdminFieldOption[] = [
  { value: 'new', label: 'Mới' },
  { value: 'learning', label: 'Đang học' },
  { value: 'reviewing', label: 'Đang ôn' },
  { value: 'mastered', label: 'Đã thuộc' },
];

const TRANSITIVITY_OPTIONS: AdminFieldOption[] = [
  { value: 'none', label: 'Không áp dụng' },
  { value: 'intransitive', label: 'Tự động từ' },
  { value: 'transitive', label: 'Tha động từ' },
  { value: 'both', label: 'Cả hai' },
];

const SRS_FIELDS: AdminFieldDef[] = [
  { key: 'status', column: 'status', label: 'Trạng thái', type: 'enum', options: STUDY_STATUS_OPTIONS, inList: true, defaultValue: 'new' },
  { key: 'correctCount', column: 'correct_count', label: 'Số lần đúng', type: 'int', min: 0, inList: true, defaultValue: 0 },
  { key: 'wrongCount', column: 'wrong_count', label: 'Số lần sai', type: 'int', min: 0, inList: true, defaultValue: 0 },
  { key: 'streak', column: 'streak', label: 'Chuỗi đúng', type: 'int', min: 0, defaultValue: 0 },
  { key: 'confidenceLevel', column: 'confidence_level', label: 'Mức tự tin (0-5)', type: 'int', min: 0, max: 5, defaultValue: 0 },
  { key: 'easeFactor', column: 'ease_factor', label: 'Hệ số dễ (SM-2)', type: 'decimal', min: 1.3, max: 5, defaultValue: 2.5 },
  { key: 'intervalDays', column: 'interval_days', label: 'Khoảng cách ôn (ngày)', type: 'int', min: 0, defaultValue: 0 },
  { key: 'lastReviewedAt', column: 'last_reviewed_at', label: 'Ôn gần nhất', type: 'datetime' },
  { key: 'nextReviewAt', column: 'next_review_at', label: 'Lịch ôn tiếp theo', type: 'datetime', inList: true },
];

export const ADMIN_RESOURCES: AdminResourceDef[] = [
  // ==========================================================================
  // CONTENT (bespoke routers with nested children)
  // ==========================================================================
  {
    name: 'vocabulary',
    table: 'vocabulary',
    labelVi: 'Từ vựng',
    descriptionVi: 'Từ vựng N5–N1, nhiều nghĩa, thẻ ngữ nghĩa, chia thể, media và liên kết Kanji.',
    icon: 'book',
    group: 'content',
    primaryKey: 'id',
    custom: true,
    titleKey: 'kanji',
    subtitleKey: 'primaryMeaningVi',
    filters: [
      { key: 'jlpt', label: 'JLPT', type: 'enum', options: JLPT_OPTIONS },
      { key: 'wordTypeId', label: 'Loại từ', type: 'lookup', lookup: 'wordTypes' },
      { key: 'verbGroupId', label: 'Nhóm động từ', type: 'lookup', lookup: 'verbGroups' },
      { key: 'lessonId', label: 'Bài học', type: 'lookup', lookup: 'lessons' },
      { key: 'topicId', label: 'Chủ đề', type: 'lookup', lookup: 'topics' },
    ],
    fields: [
      { key: 'id', label: 'ID', type: 'int', readOnly: true, inList: true },
      { key: 'canonicalKey', label: 'Khóa định danh (tự sinh)', type: 'text', readOnly: true },
      { key: 'kanji', label: 'Kanji', type: 'text', max: 120, inList: true },
      { key: 'hiragana', label: 'Hiragana', type: 'text', required: true, max: 120, inList: true },
      { key: 'katakana', label: 'Katakana', type: 'text', max: 120 },
      { key: 'romaji', label: 'Romaji (để trống = tự sinh)', type: 'text', max: 160 },
      { key: 'hanViet', label: 'Âm Hán Việt', type: 'text', max: 160, inList: true },
      { key: 'primaryMeaningVi', label: 'Nghĩa tiếng Việt chính', type: 'text', required: true, max: 255, inList: true },
      { key: 'primaryMeaningEn', label: 'Nghĩa tiếng Anh', type: 'text', max: 255 },
      { key: 'wordTypeId', label: 'Loại từ', type: 'fk', lookup: 'wordTypes', required: true, inList: true },
      { key: 'verbGroupId', label: 'Nhóm động từ', type: 'fk', lookup: 'verbGroups' },
      { key: 'transitivity', label: 'Tự/Tha động từ', type: 'enum', options: TRANSITIVITY_OPTIONS, defaultValue: 'none' },
      { key: 'verbEnding', label: 'Đuôi động từ (tự tính)', type: 'text', readOnly: true },
      { key: 'jlptLevelId', label: 'Cấp độ JLPT', type: 'fk', lookup: 'jlptLevels', required: true, inList: true },
      { key: 'lessonId', label: 'Bài học', type: 'fk', lookup: 'lessons' },
      { key: 'topicId', label: 'Chủ đề', type: 'fk', lookup: 'topics' },
      { key: 'pitchAccent', label: 'Trọng âm (pitch accent)', type: 'text', max: 32 },
      { key: 'frequencyRank', label: 'Hạng tần suất', type: 'int', min: 1 },
      { key: 'audioAssetId', label: 'Âm thanh đính kèm', type: 'fk', entitySearch: 'audioAssets' },
      { key: 'imageAssetId', label: 'Hình ảnh minh họa', type: 'fk', entitySearch: 'imageAssets' },
      { key: 'usageNoteVi', label: 'Ghi chú cách dùng', type: 'textarea', max: 2000 },
      { key: 'isOfficial', label: 'Dữ liệu chính thức', type: 'bool', defaultValue: true },
      { key: 'tags', label: 'Thẻ ngữ nghĩa (vd: event_noun, state_verb)', type: 'tags' },
      {
        key: 'senses',
        label: 'Các tầng nghĩa (vocabulary_senses)',
        type: 'children',
        children: [
          { key: 'senseOrder', label: 'Thứ tự', type: 'int', min: 1 },
          { key: 'meaningVi', label: 'Nghĩa tiếng Việt', type: 'text', required: true, max: 300 },
          { key: 'meaningEn', label: 'Nghĩa tiếng Anh', type: 'text', max: 300 },
          { key: 'wordTypeId', label: 'Loại từ riêng (bỏ trống = theo từ chính)', type: 'fk', lookup: 'wordTypes' },
          { key: 'jlptLevelId', label: 'JLPT riêng (bỏ trống = theo từ chính)', type: 'fk', lookup: 'jlptLevels' },
          { key: 'nuanceVi', label: 'Sắc thái', type: 'text', max: 500 },
          { key: 'exampleJa', label: 'Ví dụ tiếng Nhật', type: 'text', max: 500 },
          { key: 'exampleVi', label: 'Ví dụ tiếng Việt', type: 'text', max: 500 },
        ],
      },
      {
        key: 'kanjiLinks',
        label: 'Liên kết chữ Kanji (kanji_vocabulary — bỏ trống = tự tách từ Kanji)',
        type: 'children',
        children: [
          { key: 'kanjiId', label: 'Chữ Kanji', type: 'fk', entitySearch: 'kanji', required: true },
          { key: 'isPrimaryExample', label: 'Là từ ví dụ tiêu biểu của Kanji này', type: 'bool', defaultValue: false },
        ],
      },
      {
        key: 'autoGenerateConjugations',
        label: 'Tự sinh bảng chia thể bằng Conjugation Engine (khi danh sách bên dưới trống)',
        type: 'bool',
        defaultValue: true,
      },
      {
        key: 'conjugations',
        label: 'Bảng chia thể (verb_conjugations — xóa hết để tự sinh lại)',
        type: 'children',
        children: [
          { key: 'formCode', label: 'Mã thể (ta, te, nai, masu...)', type: 'text', required: true, max: 40 },
          { key: 'formNameVi', label: 'Tên thể (VI)', type: 'text', required: true, max: 100 },
          { key: 'formNameJa', label: 'Tên thể (JA)', type: 'text', required: true, max: 100 },
          { key: 'conjugatedKanji', label: 'Dạng chia (Kanji)', type: 'text', required: true, max: 120 },
          { key: 'conjugatedKana', label: 'Dạng chia (Kana)', type: 'text', required: true, max: 120 },
          { key: 'conjugatedRomaji', label: 'Romaji (để trống = tự sinh)', type: 'text', max: 160 },
          { key: 'ruleExplanationVi', label: 'Giải thích quy tắc', type: 'text', max: 400 },
          { key: 'isIrregular', label: 'Bất quy tắc', type: 'bool', defaultValue: false },
        ],
      },
      { key: 'createdAt', label: 'Ngày tạo', type: 'datetime', readOnly: true },
      { key: 'updatedAt', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'kanji',
    table: 'kanji',
    labelVi: 'Kanji',
    descriptionVi: 'Hán tự, âm On/Kun/Nanori, bộ thủ, nét viết KanjiVG và từ ghép liên kết.',
    icon: 'edit-3',
    group: 'content',
    primaryKey: 'id',
    custom: true,
    titleKey: 'characterJa',
    subtitleKey: 'meaningVi',
    filters: [
      { key: 'jlpt', label: 'JLPT', type: 'enum', options: JLPT_OPTIONS },
      { key: 'radicalId', label: 'Bộ thủ', type: 'lookup', lookup: 'radicals' },
    ],
    fields: [
      { key: 'id', label: 'ID', type: 'int', readOnly: true, inList: true },
      { key: 'characterJa', label: 'Chữ Kanji', type: 'text', required: true, max: 8, inList: true },
      { key: 'unicodeHex', label: 'Mã Unicode (để trống = tự sinh)', type: 'text', max: 16 },
      { key: 'hanViet', label: 'Âm Hán Việt', type: 'text', required: true, max: 120, inList: true },
      { key: 'meaningVi', label: 'Nghĩa tiếng Việt', type: 'text', required: true, max: 255, inList: true },
      { key: 'meaningEn', label: 'Nghĩa tiếng Anh', type: 'text', max: 255 },
      { key: 'strokeCount', label: 'Số nét', type: 'int', required: true, min: 1, max: 40, inList: true },
      { key: 'jlptLevelId', label: 'Cấp độ JLPT', type: 'fk', lookup: 'jlptLevels', required: true, inList: true },
      { key: 'grade', label: 'Lớp (Kyōiku 1–10)', type: 'int', min: 1, max: 10 },
      { key: 'frequencyRank', label: 'Hạng tần suất', type: 'int', min: 1 },
      { key: 'primaryRadicalId', label: 'Bộ thủ chính', type: 'fk', lookup: 'radicals' },
      { key: 'audioAssetId', label: 'Âm thanh đính kèm', type: 'fk', entitySearch: 'audioAssets' },
      { key: 'mnemonicVi', label: 'Mẹo ghi nhớ', type: 'textarea', max: 2000 },
      { key: 'isOfficial', label: 'Dữ liệu chính thức', type: 'bool', defaultValue: true },
      {
        key: 'readings',
        label: 'Cách đọc On/Kun/Nanori (kanji_readings)',
        type: 'children',
        children: [
          {
            key: 'readingType',
            label: 'Loại',
            type: 'enum',
            required: true,
            options: [
              { value: 'on', label: 'Âm On' },
              { value: 'kun', label: 'Âm Kun' },
              { value: 'nanori', label: 'Nanori' },
            ],
            defaultValue: 'on',
          },
          { key: 'readingKana', label: 'Cách đọc (Kana)', type: 'text', required: true, max: 64 },
          { key: 'readingRomaji', label: 'Romaji (để trống = tự sinh)', type: 'text', max: 80 },
          { key: 'isCommon', label: 'Thông dụng', type: 'bool', defaultValue: true },
        ],
      },
      {
        key: 'radicals',
        label: 'Bộ thủ cấu thành (kanji_radicals)',
        type: 'children',
        children: [
          { key: 'radicalId', label: 'Bộ thủ', type: 'fk', lookup: 'radicals', required: true },
          { key: 'isPrimary', label: 'Bộ chính', type: 'bool', defaultValue: false },
          { key: 'position', label: 'Vị trí (hen, tsukuri, kanmuri...)', type: 'text', max: 40 },
        ],
      },
      {
        key: 'strokes',
        label: 'Nét viết KanjiVG (kanji_strokes)',
        type: 'children',
        children: [
          { key: 'strokeNumber', label: 'Thứ tự nét', type: 'int', required: true, min: 1, max: 40 },
          { key: 'svgPath', label: 'SVG path (d)', type: 'textarea', required: true },
          { key: 'strokeType', label: 'Loại nét', type: 'text', max: 32 },
          { key: 'startX', label: 'Điểm bắt đầu X (để trống = tự tính)', type: 'decimal' },
          { key: 'startY', label: 'Điểm bắt đầu Y (để trống = tự tính)', type: 'decimal' },
          { key: 'labelX', label: 'Vị trí số nét X (để trống = tự tính)', type: 'decimal' },
          { key: 'labelY', label: 'Vị trí số nét Y (để trống = tự tính)', type: 'decimal' },
        ],
      },
      {
        key: 'compoundVocabulary',
        label: 'Từ vựng chứa Kanji này (kanji_vocabulary)',
        type: 'children',
        children: [
          { key: 'vocabularyId', label: 'Từ vựng liên kết', type: 'fk', entitySearch: 'vocabulary', required: true },
          { key: 'isPrimaryExample', label: 'Ví dụ tiêu biểu', type: 'bool', defaultValue: false },
        ],
      },
      { key: 'createdAt', label: 'Ngày tạo', type: 'datetime', readOnly: true },
      { key: 'updatedAt', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'radicals',
    table: 'radicals',
    labelVi: 'Bộ thủ',
    descriptionVi: '214 bộ thủ Khang Hy, biến thể, tên Hán Việt, nghĩa và mẹo nhớ.',
    icon: 'grid',
    group: 'content',
    primaryKey: 'id',
    searchColumns: ['character_ja', 'variant_forms', 'name_vi', 'name_ja', 'meaning_vi'],
    defaultOrder: 'radical_number ASC',
    titleKey: 'characterJa',
    subtitleKey: 'nameVi',
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'radicalNumber', column: 'radical_number', label: 'Số thứ tự', type: 'int', required: true, min: 1, max: 999, inList: true },
      { key: 'characterJa', column: 'character_ja', label: 'Bộ thủ', type: 'text', required: true, max: 8, inList: true },
      { key: 'variantForms', column: 'variant_forms', label: 'Biến thể', type: 'text', max: 64 },
      { key: 'nameVi', column: 'name_vi', label: 'Tên Hán Việt', type: 'text', required: true, max: 120, inList: true },
      { key: 'nameJa', column: 'name_ja', label: 'Tên tiếng Nhật', type: 'text', required: true, max: 120 },
      { key: 'meaningVi', column: 'meaning_vi', label: 'Nghĩa tiếng Việt', type: 'text', required: true, max: 200, inList: true },
      { key: 'meaningEn', column: 'meaning_en', label: 'Nghĩa tiếng Anh', type: 'text', required: true, max: 200 },
      { key: 'strokeCount', column: 'stroke_count', label: 'Số nét', type: 'int', required: true, min: 1, max: 30, inList: true },
      { key: 'positionHint', column: 'position_hint', label: 'Vị trí thường gặp', type: 'text', max: 64 },
      { key: 'mnemonicVi', column: 'mnemonic_vi', label: 'Mẹo ghi nhớ', type: 'textarea', max: 2000 },
    ],
  },
  {
    name: 'grammar',
    table: 'grammar',
    labelVi: 'Ngữ pháp',
    descriptionVi: 'Mẫu ngữ pháp N5–N1, công thức, quy tắc tương thích từ loại, âm thanh và câu ví dụ.',
    icon: 'layers',
    group: 'content',
    primaryKey: 'id',
    custom: true,
    titleKey: 'titleJa',
    subtitleKey: 'meaningVi',
    filters: [
      { key: 'jlpt', label: 'JLPT', type: 'enum', options: JLPT_OPTIONS },
      { key: 'lessonId', label: 'Bài học', type: 'lookup', lookup: 'lessons' },
    ],
    fields: [
      { key: 'id', label: 'ID', type: 'int', readOnly: true, inList: true },
      { key: 'slug', label: 'Slug (mã duy nhất)', type: 'text', required: true, max: 96, inList: true },
      { key: 'titleJa', label: 'Mẫu ngữ pháp', type: 'text', required: true, max: 200, inList: true },
      { key: 'titleRomaji', label: 'Romaji', type: 'text', required: true, max: 200 },
      { key: 'meaningVi', label: 'Nghĩa tiếng Việt', type: 'text', required: true, max: 300, inList: true },
      { key: 'meaningEn', label: 'Nghĩa tiếng Anh', type: 'text', max: 300 },
      { key: 'jlptLevelId', label: 'Cấp độ JLPT', type: 'fk', lookup: 'jlptLevels', required: true, inList: true },
      { key: 'lessonId', label: 'Bài học', type: 'fk', lookup: 'lessons' },
      { key: 'audioAssetId', label: 'Âm thanh đính kèm', type: 'fk', entitySearch: 'audioAssets' },
      { key: 'summaryVi', label: 'Tóm tắt', type: 'textarea', required: true },
      { key: 'detailedExplanationVi', label: 'Giải thích chi tiết', type: 'textarea', required: true },
      { key: 'nuanceVi', label: 'Sắc thái', type: 'textarea' },
      { key: 'followingClauseRuleVi', label: 'Quy tắc vế sau', type: 'textarea', required: true },
      { key: 'exceptionsVi', label: 'Ngoại lệ', type: 'textarea' },
      { key: 'sortOrder', label: 'Thứ tự hiển thị', type: 'int', min: 1, defaultValue: 1 },
      { key: 'isOfficial', label: 'Dữ liệu chính thức', type: 'bool', defaultValue: true },
      {
        key: 'patterns',
        label: 'Công thức (grammar_patterns)',
        type: 'children',
        children: [
          { key: 'patternOrder', label: 'Thứ tự', type: 'int', min: 1 },
          { key: 'formulaJa', label: 'Công thức JA (vd: Vた + あとで)', type: 'text', required: true, max: 200 },
          { key: 'formulaVi', label: 'Công thức VI', type: 'text', required: true, max: 255 },
          { key: 'connectorJa', label: 'Từ nối (JA)', type: 'text', max: 80 },
          { key: 'connectorKana', label: 'Từ nối (Kana)', type: 'text', max: 80 },
          { key: 'notesVi', label: 'Ghi chú', type: 'text', max: 500 },
        ],
      },
      {
        key: 'compatibilityRules',
        label: 'Quy tắc tương thích từ loại (grammar_compatibility)',
        type: 'children',
        children: [
          { key: 'patternOrder', label: 'Áp dụng cho công thức số (bỏ trống = công thức 1)', type: 'int', min: 1 },
          { key: 'wordTypeId', label: 'Loại từ', type: 'fk', lookup: 'wordTypes', required: true },
          { key: 'verbGroupId', label: 'Nhóm động từ', type: 'fk', lookup: 'verbGroups' },
          { key: 'requiredConjugation', label: 'Thể cần chia (ta, te, nai, dictionary, noun_no...)', type: 'text', required: true, max: 40 },
          { key: 'prefixJa', label: 'Tiền tố', type: 'text', max: 40 },
          { key: 'suffixJa', label: 'Hậu tố (JA)', type: 'text', max: 80 },
          { key: 'suffixKana', label: 'Hậu tố (Kana)', type: 'text', max: 80 },
          { key: 'requiredTag', label: 'Thẻ bắt buộc', type: 'text', max: 64 },
          { key: 'excludedTag', label: 'Thẻ loại trừ', type: 'text', max: 64 },
          {
            key: 'transitivityFilter',
            label: 'Lọc tự/tha',
            type: 'enum',
            options: [
              { value: 'any', label: 'Bất kỳ' },
              { value: 'transitive', label: 'Tha động từ' },
              { value: 'intransitive', label: 'Tự động từ' },
            ],
            defaultValue: 'any',
          },
          { key: 'followingClauseType', label: 'Kiểu vế sau', type: 'text', max: 64, defaultValue: 'action_clause' },
          { key: 'followingClauseHintVi', label: 'Gợi ý vế sau', type: 'text', required: true, max: 300 },
          { key: 'transformationRuleVi', label: 'Quy tắc biến đổi', type: 'text', required: true, max: 400 },
          { key: 'exceptionNotesVi', label: 'Ngoại lệ', type: 'text', max: 400 },
          { key: 'exampleBaseJa', label: 'Ví dụ gốc', type: 'text', max: 80 },
          { key: 'exampleTransformedJa', label: 'Ví dụ đã chia', type: 'text', max: 120 },
        ],
      },
      {
        key: 'examples',
        label: 'Câu ví dụ (grammar_examples)',
        type: 'children',
        children: [
          { key: 'patternOrder', label: 'Áp dụng cho công thức số', type: 'int', min: 1 },
          { key: 'sentenceId', label: 'Câu ví dụ', type: 'fk', entitySearch: 'sentences', required: true },
          { key: 'targetVocabularyId', label: 'Từ vựng mục tiêu', type: 'fk', entitySearch: 'vocabulary' },
          { key: 'conjugatedSegmentJa', label: 'Đoạn đã chia', type: 'text', required: true, max: 120 },
          { key: 'explanationVi', label: 'Giải thích', type: 'textarea', required: true },
          { key: 'sortOrder', label: 'Thứ tự', type: 'int', min: 1 },
        ],
      },
      { key: 'createdAt', label: 'Ngày tạo', type: 'datetime', readOnly: true },
      { key: 'updatedAt', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'sentences',
    table: 'sentences',
    labelVi: 'Câu ví dụ',
    descriptionVi: 'Câu song ngữ Nhật–Việt, âm thanh luyện nghe/nói và phân tích thành phần câu.',
    icon: 'message-square',
    group: 'content',
    primaryKey: 'id',
    custom: true,
    titleKey: 'textJa',
    subtitleKey: 'meaningVi',
    filters: [
      { key: 'jlpt', label: 'JLPT', type: 'enum', options: JLPT_OPTIONS },
      { key: 'grammarId', label: 'Ngữ pháp', type: 'lookup', lookup: 'grammar' },
      { key: 'lessonId', label: 'Bài học', type: 'lookup', lookup: 'lessons' },
    ],
    fields: [
      { key: 'id', label: 'ID', type: 'int', readOnly: true, inList: true },
      { key: 'canonicalHash', label: 'Hash SHA-256 (tự sinh)', type: 'text', readOnly: true },
      { key: 'textJa', label: 'Câu tiếng Nhật', type: 'text', required: true, max: 500, inList: true },
      { key: 'readingKana', label: 'Cách đọc (Kana)', type: 'text', required: true, max: 600 },
      { key: 'romaji', label: 'Romaji (để trống = tự sinh)', type: 'text', max: 600 },
      { key: 'meaningVi', label: 'Nghĩa tiếng Việt', type: 'text', required: true, max: 500, inList: true },
      { key: 'meaningEn', label: 'Nghĩa tiếng Anh', type: 'text', max: 500 },
      { key: 'jlptLevelId', label: 'Cấp độ JLPT', type: 'fk', lookup: 'jlptLevels', required: true, inList: true },
      { key: 'lessonId', label: 'Bài học', type: 'fk', lookup: 'lessons' },
      { key: 'grammarId', label: 'Ngữ pháp', type: 'fk', lookup: 'grammar' },
      { key: 'audioAssetId', label: 'Âm thanh đính kèm', type: 'fk', entitySearch: 'audioAssets' },
      { key: 'isOfficial', label: 'Dữ liệu chính thức', type: 'bool', defaultValue: true },
      {
        key: 'tokens',
        label: 'Phân tích thành phần (sentence_words)',
        type: 'children',
        children: [
          { key: 'tokenOrder', label: 'Thứ tự', type: 'int', min: 1 },
          { key: 'surfaceJa', label: 'Từ (JA)', type: 'text', required: true, max: 80 },
          { key: 'readingKana', label: 'Cách đọc', type: 'text', required: true, max: 80 },
          { key: 'vocabularyId', label: 'Từ vựng liên kết', type: 'fk', entitySearch: 'vocabulary' },
          { key: 'wordTypeCode', label: 'Mã loại từ (vd: noun_common, verb_group1, particle)', type: 'text', required: true, max: 48, defaultValue: 'noun_common' },
          { key: 'grammaticalRoleVi', label: 'Vai trò ngữ pháp', type: 'text', required: true, max: 150 },
          { key: 'isGrammarTarget', label: 'Là phần ngữ pháp mục tiêu', type: 'bool', defaultValue: false },
        ],
      },
      { key: 'createdAt', label: 'Ngày tạo', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'reading-passages',
    table: 'reading_passages',
    labelVi: 'Bài đọc hiểu',
    descriptionVi: 'Đoạn văn luyện đọc hiểu JLPT N5–N1 kèm Furigana, bản dịch và câu hỏi trắc nghiệm.',
    icon: 'book-open',
    group: 'content',
    primaryKey: 'id',
    custom: true,
    titleKey: 'titleJa',
    subtitleKey: 'titleVi',
    filters: [
      { key: 'jlpt', label: 'JLPT', type: 'enum', options: JLPT_OPTIONS },
      { key: 'lessonId', label: 'Bài học', type: 'lookup', lookup: 'lessons' },
    ],
    fields: [
      { key: 'id', label: 'ID', type: 'int', readOnly: true, inList: true },
      { key: 'slug', label: 'Slug (mã duy nhất)', type: 'text', required: true, max: 96, inList: true },
      { key: 'jlptLevelId', label: 'Cấp độ JLPT', type: 'fk', lookup: 'jlptLevels', required: true, inList: true },
      { key: 'lessonId', label: 'Bài học', type: 'fk', lookup: 'lessons' },
      { key: 'titleJa', label: 'Tiêu đề tiếng Nhật', type: 'text', required: true, max: 200, inList: true },
      { key: 'titleVi', label: 'Tiêu đề tiếng Việt', type: 'text', required: true, max: 200, inList: true },
      { key: 'textJa', label: 'Đoạn văn tiếng Nhật', type: 'textarea', required: true },
      { key: 'readingKana', label: 'Phiên âm Hiragana (Furigana)', type: 'textarea', required: true },
      { key: 'translationVi', label: 'Bản dịch tiếng Việt', type: 'textarea', required: true },
      { key: 'audioAssetId', label: 'Âm thanh đọc đoạn văn', type: 'fk', entitySearch: 'audioAssets' },
      { key: 'sortOrder', label: 'Thứ tự hiển thị', type: 'int', min: 1, defaultValue: 1 },
      { key: 'isOfficial', label: 'Hiển thị chính thức', type: 'bool', defaultValue: true, inList: true },
      {
        key: 'questions',
        label: 'Câu hỏi đọc hiểu (reading_passage_questions)',
        type: 'children',
        children: [
          { key: 'questionOrder', label: 'Thứ tự câu', type: 'int', min: 1 },
          { key: 'questionVi', label: 'Câu hỏi (VI)', type: 'text', required: true, max: 500 },
          {
            key: 'optionsJson',
            label: 'Danh sách đáp án (JSON mảng)',
            type: 'json',
            required: true,
            help: 'Ví dụ: ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"]',
          },
          { key: 'correctIndex', label: 'Chỉ số đáp án đúng (0 = A, 1 = B...)', type: 'int', required: true, min: 0, max: 10, defaultValue: 0 },
          { key: 'explanationVi', label: 'Giải thích chi tiết', type: 'textarea', required: true },
        ],
      },
      { key: 'createdAt', label: 'Ngày tạo', type: 'datetime', readOnly: true },
      { key: 'updatedAt', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'writing-prompts',
    table: 'writing_prompts',
    labelVi: 'Đề luyện viết & Sửa lỗi AI',
    descriptionVi: 'Kho đề luyện viết câu tiếng Nhật theo từng mẫu ngữ pháp N5–N1, kèm công thức, câu mẫu và lỗi sai thường gặp.',
    icon: 'edit-3',
    group: 'content',
    primaryKey: 'id',
    defaultOrder: 'jlpt_level_id ASC, id ASC',
    searchColumns: ['slug', 'topic_vi', 'target_pattern_ja', 'formula_ja', 'model_answer_ja', 'model_answer_vi'],
    titleKey: 'targetPatternJa',
    subtitleKey: 'topicVi',
    filters: [
      { key: 'jlptLevelId', label: 'JLPT', type: 'lookup', lookup: 'jlptLevels' },
      { key: 'grammarId', label: 'Ngữ pháp', type: 'lookup', lookup: 'grammar' },
      { key: 'lessonId', label: 'Bài học', type: 'lookup', lookup: 'lessons' },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true, inList: true },
      { key: 'slug', column: 'slug', label: 'Slug (mã duy nhất)', type: 'text', required: true, max: 120, inList: true },
      { key: 'jlptLevelId', column: 'jlpt_level_id', label: 'Cấp độ JLPT', type: 'fk', lookup: 'jlptLevels', required: true, inList: true },
      { key: 'lessonId', column: 'lesson_id', label: 'Bài học', type: 'fk', lookup: 'lessons' },
      { key: 'grammarId', column: 'grammar_id', label: 'Cấu trúc ngữ pháp', type: 'fk', lookup: 'grammar', inList: true },
      { key: 'category', column: 'category', label: 'Chủ đề tình huống', type: 'text', required: true, max: 48, defaultValue: 'daily_life', inList: true },
      { key: 'difficulty', column: 'difficulty', label: 'Độ khó (1-3)', type: 'int', required: true, min: 1, max: 3, defaultValue: 1, inList: true },
      { key: 'targetPatternJa', column: 'target_pattern_ja', label: 'Mẫu ngữ pháp mục tiêu', type: 'text', required: true, max: 160, inList: true },
      { key: 'formulaJa', column: 'formula_ja', label: 'Công thức chia thể', type: 'text', required: true, max: 220 },
      { key: 'topicVi', column: 'topic_vi', label: 'Đề bài tiếng Việt', type: 'textarea', required: true, max: 500, inList: true },
      { key: 'scenarioVi', column: 'scenario_vi', label: 'Bối cảnh giao tiếp', type: 'textarea' },
      { key: 'hintStarterJa', column: 'hint_starter_ja', label: 'Gợi ý mở đầu (JA)', type: 'text', required: true, max: 300 },
      { key: 'suggestedVocabJson', column: 'suggested_vocab_json', label: 'Từ vựng gợi ý (JSON)', type: 'json' },
      { key: 'modelAnswerJa', column: 'model_answer_ja', label: 'Đáp án mẫu (JA)', type: 'text', required: true, max: 500 },
      { key: 'modelAnswerKana', column: 'model_answer_kana', label: 'Đáp án mẫu (Kana)', type: 'text', required: true, max: 600 },
      { key: 'modelAnswerVi', column: 'model_answer_vi', label: 'Dịch nghĩa đáp án (VI)', type: 'text', required: true, max: 500 },
      { key: 'commonMistakeJa', column: 'common_mistake_ja', label: 'Câu sai hay gặp (JA)', type: 'text', max: 300 },
      { key: 'mistakeExplanationVi', column: 'mistake_explanation_vi', label: 'Giải thích lỗi sai (VI)', type: 'textarea', max: 500 },
      { key: 'isOfficial', column: 'is_official', label: 'Chính thức', type: 'bool', defaultValue: true, inList: true },
      { key: 'createdAt', column: 'created_at', label: 'Ngày tạo', type: 'datetime', readOnly: true },
    ],
  },

  // ==========================================================================
  // CURRICULUM & TAXONOMY (generic)
  // ==========================================================================
  {
    name: 'jlpt-levels',
    table: 'jlpt_levels',
    labelVi: 'Cấp độ JLPT',
    descriptionVi: 'Cấu hình 5 cấp độ N5–N1 và chỉ tiêu nội dung.',
    icon: 'award',
    group: 'curriculum',
    primaryKey: 'id',
    defaultOrder: 'sort_order ASC',
    searchColumns: ['code', 'name_vi', 'name_ja'],
    titleKey: 'code',
    subtitleKey: 'nameVi',
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'code', column: 'code', label: 'Mã', type: 'text', required: true, max: 4, inList: true },
      { key: 'nameVi', column: 'name_vi', label: 'Tên tiếng Việt', type: 'text', required: true, max: 100, inList: true },
      { key: 'nameJa', column: 'name_ja', label: 'Tên tiếng Nhật', type: 'text', required: true, max: 100 },
      { key: 'descriptionVi', column: 'description_vi', label: 'Mô tả', type: 'textarea', required: true },
      { key: 'sortOrder', column: 'sort_order', label: 'Thứ tự', type: 'int', required: true, min: 1, inList: true },
      { key: 'targetVocabCount', column: 'target_vocab_count', label: 'Chỉ tiêu từ vựng', type: 'int', min: 0, defaultValue: 0, inList: true },
      { key: 'targetKanjiCount', column: 'target_kanji_count', label: 'Chỉ tiêu Kanji', type: 'int', min: 0, defaultValue: 0 },
      { key: 'targetGrammarCount', column: 'target_grammar_count', label: 'Chỉ tiêu ngữ pháp', type: 'int', min: 0, defaultValue: 0 },
    ],
  },
  {
    name: 'textbooks',
    table: 'textbooks',
    labelVi: 'Giáo trình',
    descriptionVi: 'Bộ giáo trình theo từng cấp độ JLPT.',
    icon: 'book-open',
    group: 'curriculum',
    primaryKey: 'id',
    defaultOrder: 'sort_order ASC',
    searchColumns: ['code', 'title', 'title_ja'],
    titleKey: 'title',
    subtitleKey: 'code',
    filters: [{ key: 'jlptLevelId', label: 'JLPT', type: 'lookup', lookup: 'jlptLevels' }],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'code', column: 'code', label: 'Mã', type: 'text', required: true, max: 64, inList: true },
      { key: 'title', column: 'title', label: 'Tên giáo trình', type: 'text', required: true, max: 200, inList: true },
      { key: 'titleJa', column: 'title_ja', label: 'Tên tiếng Nhật', type: 'text', max: 200 },
      { key: 'jlptLevelId', column: 'jlpt_level_id', label: 'Cấp độ JLPT', type: 'fk', lookup: 'jlptLevels', required: true, inList: true },
      { key: 'descriptionVi', column: 'description_vi', label: 'Mô tả', type: 'textarea' },
      { key: 'totalLessons', column: 'total_lessons', label: 'Tổng số bài', type: 'int', min: 0, defaultValue: 0, inList: true },
      { key: 'sortOrder', column: 'sort_order', label: 'Thứ tự', type: 'int', min: 1, defaultValue: 1 },
    ],
  },
  {
    name: 'lessons',
    table: 'lessons',
    labelVi: 'Bài học',
    descriptionVi: 'Bài học thuộc giáo trình, thời lượng và quyền truy cập FREE/PRO.',
    icon: 'list',
    group: 'curriculum',
    primaryKey: 'id',
    defaultOrder: 'jlpt_level_id ASC, lesson_number ASC',
    searchColumns: ['code', 'title_vi', 'title_ja'],
    titleKey: 'titleVi',
    subtitleKey: 'code',
    filters: [
      { key: 'jlptLevelId', label: 'JLPT', type: 'lookup', lookup: 'jlptLevels' },
      { key: 'textbookId', label: 'Giáo trình', type: 'lookup', lookup: 'textbooks' },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'textbookId', column: 'textbook_id', label: 'Giáo trình', type: 'fk', lookup: 'textbooks', required: true },
      { key: 'jlptLevelId', column: 'jlpt_level_id', label: 'Cấp độ JLPT', type: 'fk', lookup: 'jlptLevels', required: true, inList: true },
      { key: 'lessonNumber', column: 'lesson_number', label: 'Số bài', type: 'int', required: true, min: 1, inList: true },
      { key: 'code', column: 'code', label: 'Mã', type: 'text', required: true, max: 64 },
      { key: 'titleVi', column: 'title_vi', label: 'Tên bài (VI)', type: 'text', required: true, max: 200, inList: true },
      { key: 'titleJa', column: 'title_ja', label: 'Tên bài (JA)', type: 'text', required: true, max: 200 },
      { key: 'summaryVi', column: 'summary_vi', label: 'Tóm tắt', type: 'textarea' },
      { key: 'studyNotesVi', column: 'study_notes_vi', label: 'Trọng tâm & Ghi chú học bài', type: 'textarea' },
      { key: 'keyCaveatsJson', column: 'key_caveats_json', label: 'Nội dung cần lưu ý & So sánh (JSON)', type: 'json' },
      { key: 'estimatedMinutes', column: 'estimated_minutes', label: 'Thời lượng (phút)', type: 'int', min: 1, defaultValue: 25 },
      { key: 'isFree', column: 'is_free', label: 'Miễn phí (FREE)', type: 'bool', defaultValue: true, inList: true },
      { key: 'sortOrder', column: 'sort_order', label: 'Thứ tự', type: 'int', min: 1, defaultValue: 1 },
    ],
  },
  {
    name: 'topics',
    table: 'topics',
    labelVi: 'Chủ đề',
    descriptionVi: 'Chủ đề từ vựng (ẩm thực, công việc, du lịch...).',
    icon: 'tag',
    group: 'curriculum',
    primaryKey: 'id',
    defaultOrder: 'sort_order ASC',
    searchColumns: ['slug', 'name_vi', 'name_ja'],
    titleKey: 'nameVi',
    subtitleKey: 'slug',
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'slug', column: 'slug', label: 'Slug', type: 'text', required: true, max: 64, inList: true },
      { key: 'nameVi', column: 'name_vi', label: 'Tên (VI)', type: 'text', required: true, max: 120, inList: true },
      { key: 'nameJa', column: 'name_ja', label: 'Tên (JA)', type: 'text', required: true, max: 120, inList: true },
      { key: 'icon', column: 'icon', label: 'Icon', type: 'text', max: 64, defaultValue: 'sakura' },
      { key: 'colorHex', column: 'color_hex', label: 'Màu (#hex)', type: 'text', max: 16, defaultValue: '#FF8FAB' },
      { key: 'sortOrder', column: 'sort_order', label: 'Thứ tự', type: 'int', min: 1, defaultValue: 1 },
    ],
  },
  {
    name: 'word-types',
    table: 'word_types',
    labelVi: 'Loại từ',
    descriptionVi: 'Hệ thống phân loại từ loại và màu sắc thống nhất toàn ứng dụng.',
    icon: 'type',
    group: 'curriculum',
    primaryKey: 'id',
    defaultOrder: 'id ASC',
    searchColumns: ['code', 'name_vi', 'name_ja'],
    titleKey: 'nameVi',
    subtitleKey: 'code',
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'code', column: 'code', label: 'Mã', type: 'text', required: true, max: 48, inList: true },
      {
        key: 'parentCategory',
        column: 'parent_category',
        label: 'Nhóm cha',
        type: 'enum',
        required: true,
        options: [
          { value: 'noun', label: 'Danh từ' },
          { value: 'verb', label: 'Động từ' },
          { value: 'adjective', label: 'Tính từ' },
          { value: 'other', label: 'Khác' },
        ],
        inList: true,
      },
      { key: 'nameVi', column: 'name_vi', label: 'Tên (VI)', type: 'text', required: true, max: 120, inList: true },
      { key: 'nameJa', column: 'name_ja', label: 'Tên (JA)', type: 'text', required: true, max: 120 },
      { key: 'colorHex', column: 'color_hex', label: 'Màu (#hex)', type: 'text', required: true, max: 16, inList: true },
      { key: 'descriptionVi', column: 'description_vi', label: 'Mô tả', type: 'textarea', max: 500 },
    ],
  },
  {
    name: 'verb-groups',
    table: 'verb_groups',
    labelVi: 'Nhóm động từ',
    descriptionVi: 'Nhóm 1 (五段), Nhóm 2 (一段), Nhóm 3 (不規則).',
    icon: 'git-branch',
    group: 'curriculum',
    primaryKey: 'id',
    defaultOrder: 'group_number ASC',
    searchColumns: ['code', 'name_vi', 'name_ja'],
    titleKey: 'nameVi',
    subtitleKey: 'code',
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'code', column: 'code', label: 'Mã', type: 'text', required: true, max: 32, inList: true },
      { key: 'groupNumber', column: 'group_number', label: 'Số nhóm', type: 'int', required: true, min: 1, max: 9, inList: true },
      { key: 'nameVi', column: 'name_vi', label: 'Tên (VI)', type: 'text', required: true, max: 120, inList: true },
      { key: 'nameJa', column: 'name_ja', label: 'Tên (JA)', type: 'text', required: true, max: 120 },
      { key: 'descriptionVi', column: 'description_vi', label: 'Mô tả quy tắc', type: 'textarea', required: true },
    ],
  },

  // ==========================================================================
  // MEDIA & CHIBI WARDROBE
  // ==========================================================================
  {
    name: 'audio-assets',
    table: 'audio_assets',
    labelVi: 'Âm thanh',
    descriptionVi: 'Tệp âm thanh/TTS cho từ vựng, Kanji, câu, ngữ pháp, hội thoại và bài nghe.',
    icon: 'volume-2',
    group: 'media',
    primaryKey: 'id',
    defaultOrder: 'id DESC',
    searchColumns: ['asset_key', 'text_ja', 'voice_name'],
    titleKey: 'textJa',
    subtitleKey: 'assetKey',
    filters: [
      {
        key: 'entityType',
        label: 'Loại nội dung',
        type: 'enum',
        options: [
          { value: 'vocabulary', label: 'Từ vựng' },
          { value: 'kanji', label: 'Kanji' },
          { value: 'sentence', label: 'Câu' },
          { value: 'grammar', label: 'Ngữ pháp' },
          { value: 'dialogue', label: 'Hội thoại' },
          { value: 'listening', label: 'Bài nghe' },
        ],
      },
      { key: 'jlptCode', label: 'JLPT', type: 'enum', options: JLPT_OPTIONS },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'assetKey', column: 'asset_key', label: 'Mã tài nguyên', type: 'text', required: true, max: 128, inList: true },
      {
        key: 'entityType',
        column: 'entity_type',
        label: 'Loại nội dung',
        type: 'enum',
        required: true,
        options: [
          { value: 'vocabulary', label: 'Từ vựng' },
          { value: 'kanji', label: 'Kanji' },
          { value: 'sentence', label: 'Câu' },
          { value: 'grammar', label: 'Ngữ pháp' },
          { value: 'dialogue', label: 'Hội thoại' },
          { value: 'listening', label: 'Bài nghe' },
        ],
        inList: true,
      },
      { key: 'entityId', column: 'entity_id', label: 'ID nội dung', type: 'int', min: 1 },
      { key: 'textJa', column: 'text_ja', label: 'Văn bản tiếng Nhật', type: 'textarea', required: true, inList: true },
      { key: 'url', column: 'url', label: 'URL tệp (để trống = TTS trên thiết bị)', type: 'text', max: 500 },
      { key: 'voiceName', column: 'voice_name', label: 'Giọng đọc', type: 'text', max: 80, defaultValue: 'ja-JP-Nanami' },
      { key: 'durationMs', column: 'duration_ms', label: 'Thời lượng (ms)', type: 'int', min: 0, defaultValue: 0 },
      { key: 'fileSizeBytes', column: 'file_size_bytes', label: 'Dung lượng (byte)', type: 'int', min: 0, defaultValue: 0 },
      { key: 'jlptCode', column: 'jlpt_code', label: 'JLPT', type: 'enum', options: JLPT_OPTIONS, inList: true },
      { key: 'createdAt', column: 'created_at', label: 'Ngày tạo', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'image-assets',
    table: 'image_assets',
    labelVi: 'Hình ảnh',
    descriptionVi: 'Chibi, nền Sakura, sơ đồ Kanji, minh họa từ vựng, huy hiệu, trang phục.',
    icon: 'image',
    group: 'media',
    primaryKey: 'id',
    defaultOrder: 'id DESC',
    searchColumns: ['asset_key', 'title', 'url'],
    titleKey: 'title',
    subtitleKey: 'assetKey',
    filters: [
      {
        key: 'category',
        label: 'Danh mục',
        type: 'enum',
        options: [
          { value: 'chibi', label: 'Chibi' },
          { value: 'sakura_bg', label: 'Nền Sakura' },
          { value: 'kanji_diagram', label: 'Sơ đồ Kanji' },
          { value: 'vocab_illustration', label: 'Minh họa từ vựng' },
          { value: 'badge', label: 'Huy hiệu' },
          { value: 'outfit', label: 'Trang phục' },
        ],
      },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'assetKey', column: 'asset_key', label: 'Mã tài nguyên', type: 'text', required: true, max: 128, inList: true },
      {
        key: 'category',
        column: 'category',
        label: 'Danh mục',
        type: 'enum',
        required: true,
        options: [
          { value: 'chibi', label: 'Chibi' },
          { value: 'sakura_bg', label: 'Nền Sakura' },
          { value: 'kanji_diagram', label: 'Sơ đồ Kanji' },
          { value: 'vocab_illustration', label: 'Minh họa từ vựng' },
          { value: 'badge', label: 'Huy hiệu' },
          { value: 'outfit', label: 'Trang phục' },
        ],
        inList: true,
      },
      { key: 'title', column: 'title', label: 'Tiêu đề', type: 'text', required: true, max: 150, inList: true },
      { key: 'url', column: 'url', label: 'URL hình ảnh', type: 'text', required: true, max: 500 },
      { key: 'width', column: 'width', label: 'Rộng (px)', type: 'int', min: 1 },
      { key: 'height', column: 'height', label: 'Cao (px)', type: 'int', min: 1 },
      { key: 'fileSizeBytes', column: 'file_size_bytes', label: 'Dung lượng (byte)', type: 'int', min: 0, defaultValue: 0 },
      { key: 'jlptCode', column: 'jlpt_code', label: 'JLPT', type: 'enum', options: JLPT_OPTIONS },
      { key: 'createdAt', column: 'created_at', label: 'Ngày tạo', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'chibi-items',
    table: 'chibi_items',
    labelVi: 'Tủ đồ & Nhân vật Chibi',
    descriptionVi: 'Quản lý nhân vật Chibi, trang phục, phụ kiện, mốc XP mở khóa và màu huy hiệu.',
    icon: 'smile',
    group: 'media',
    primaryKey: 'id',
    defaultOrder: 'category ASC, sort_order ASC',
    searchColumns: ['item_code', 'name_vi', 'role_vi', 'description_vi'],
    titleKey: 'nameVi',
    subtitleKey: 'itemCode',
    filters: [
      {
        key: 'category',
        label: 'Phân loại',
        type: 'enum',
        options: [
          { value: 'character', label: 'Nhân vật' },
          { value: 'outfit', label: 'Trang phục' },
          { value: 'accessory', label: 'Phụ kiện' },
        ],
      },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'itemCode', column: 'item_code', label: 'Mã vật phẩm', type: 'text', required: true, max: 64, inList: true },
      {
        key: 'category',
        column: 'category',
        label: 'Phân loại',
        type: 'enum',
        required: true,
        options: [
          { value: 'character', label: 'Nhân vật' },
          { value: 'outfit', label: 'Trang phục' },
          { value: 'accessory', label: 'Phụ kiện' },
        ],
        inList: true,
      },
      { key: 'nameVi', column: 'name_vi', label: 'Tên hiển thị (VI)', type: 'text', required: true, max: 150, inList: true },
      { key: 'roleVi', column: 'role_vi', label: 'Vai trò (dành cho nhân vật)', type: 'text', max: 255 },
      { key: 'descriptionVi', column: 'description_vi', label: 'Mô tả chi tiết', type: 'textarea', max: 500 },
      { key: 'unlockXp', column: 'unlock_xp', label: 'Mốc XP mở khóa', type: 'int', min: 0, defaultValue: 0, inList: true },
      { key: 'badgeColor', column: 'badge_color', label: 'Màu huy hiệu (#hex)', type: 'text', max: 16, defaultValue: '#FF8FAB' },
      { key: 'imageAssetId', column: 'image_asset_id', label: 'Hình ảnh liên kết', type: 'fk', entitySearch: 'imageAssets' },
      { key: 'sortOrder', column: 'sort_order', label: 'Thứ tự hiển thị', type: 'int', min: 1, defaultValue: 1 },
      { key: 'isActive', column: 'is_active', label: 'Đang kích hoạt', type: 'bool', defaultValue: true, inList: true },
      { key: 'createdAt', column: 'created_at', label: 'Ngày tạo', type: 'datetime', readOnly: true },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },

  // ==========================================================================
  // USERS & ACCOUNTS
  // ==========================================================================
  {
    name: 'users',
    table: 'users',
    labelVi: 'Người dùng',
    descriptionVi: 'Tài khoản, phân quyền Admin/User, gói FREE/PRO, XP, chuỗi ngày và Chibi.',
    icon: 'users',
    group: 'users',
    primaryKey: 'id',
    defaultOrder: 'id DESC',
    searchColumns: ['email', 'display_name'],
    titleKey: 'displayName',
    subtitleKey: 'email',
    filters: [
      {
        key: 'role',
        label: 'Vai trò',
        type: 'enum',
        options: [
          { value: 'user', label: 'User' },
          { value: 'admin', label: 'Admin' },
        ],
      },
      {
        key: 'plan',
        label: 'Gói',
        type: 'enum',
        options: [
          { value: 'FREE', label: 'FREE' },
          { value: 'PRO', label: 'PRO' },
        ],
      },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true, inList: true },
      { key: 'email', column: 'email', label: 'Email', type: 'text', required: true, max: 255, inList: true },
      { key: 'password', column: 'password_hash', label: 'Mật khẩu (bắt buộc khi tạo, để trống = giữ nguyên khi sửa)', type: 'password', min: 8, max: 128 },
      { key: 'displayName', column: 'display_name', label: 'Tên hiển thị', type: 'text', required: true, max: 120, inList: true },
      { key: 'avatarUrl', column: 'avatar_url', label: 'Ảnh đại diện (URL)', type: 'text', max: 500 },
      {
        key: 'role',
        column: 'role',
        label: 'Vai trò',
        type: 'enum',
        required: true,
        options: [
          { value: 'user', label: 'User' },
          { value: 'admin', label: 'Admin' },
        ],
        defaultValue: 'user',
        inList: true,
      },
      {
        key: 'plan',
        column: 'plan',
        label: 'Gói',
        type: 'enum',
        required: true,
        options: [
          { value: 'FREE', label: 'FREE' },
          { value: 'PRO', label: 'PRO' },
        ],
        defaultValue: 'FREE',
        inList: true,
      },
      { key: 'planExpiresAt', column: 'plan_expires_at', label: 'Hạn gói PRO', type: 'datetime' },
      { key: 'targetJlpt', column: 'target_jlpt', label: 'Mục tiêu JLPT', type: 'enum', options: JLPT_OPTIONS, defaultValue: 'N5' },
      { key: 'xp', column: 'xp', label: 'XP', type: 'int', min: 0, defaultValue: 0, inList: true },
      { key: 'streakDays', column: 'streak_days', label: 'Chuỗi ngày học', type: 'int', min: 0, defaultValue: 0 },
      { key: 'lastStudyDate', column: 'last_study_date', label: 'Ngày học gần nhất', type: 'date' },
      { key: 'chibiCharacter', column: 'chibi_character', label: 'Nhân vật Chibi', type: 'text', max: 40, defaultValue: 'sakura_guide' },
      { key: 'chibiOutfit', column: 'chibi_outfit', label: 'Trang phục Chibi', type: 'text', max: 40, defaultValue: 'sakura_kimono' },
      { key: 'chibiAccessory', column: 'chibi_accessory', label: 'Phụ kiện Chibi', type: 'text', max: 40, defaultValue: 'sakura_hairpin' },
      { key: 'isActive', column: 'is_active', label: 'Đang hoạt động', type: 'bool', defaultValue: true, inList: true },
      { key: 'createdAt', column: 'created_at', label: 'Ngày tạo', type: 'datetime', readOnly: true },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'user-settings',
    table: 'user_settings',
    labelVi: 'Cài đặt người dùng',
    descriptionVi: 'Giao diện, ẩn/hiện Kanji–Kana–Romaji–Hán Việt, tốc độ âm thanh, nhắc học.',
    icon: 'sliders',
    group: 'users',
    primaryKey: 'user_id',
    defaultOrder: 'user_id DESC',
    titleKey: 'userId',
    subtitleKey: 'themeMode',
    filters: [{ key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' }],
    fields: [
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true, createOnly: true },
      {
        key: 'themeMode',
        column: 'theme_mode',
        label: 'Chế độ giao diện',
        type: 'enum',
        options: [
          { value: 'light', label: 'Sáng' },
          { value: 'dark', label: 'Tối' },
          { value: 'system', label: 'Theo hệ thống' },
        ],
        defaultValue: 'light',
        inList: true,
      },
      { key: 'enableSakuraAnimation', column: 'enable_sakura_animation', label: 'Hiệu ứng hoa anh đào', type: 'bool', defaultValue: true },
      { key: 'showKanji', column: 'show_kanji', label: 'Hiện Kanji', type: 'bool', defaultValue: true },
      { key: 'showHiragana', column: 'show_hiragana', label: 'Hiện Hiragana', type: 'bool', defaultValue: true },
      { key: 'showKatakana', column: 'show_katakana', label: 'Hiện Katakana', type: 'bool', defaultValue: true },
      { key: 'showRomaji', column: 'show_romaji', label: 'Hiện Romaji', type: 'bool', defaultValue: false },
      { key: 'showHanViet', column: 'show_han_viet', label: 'Hiện Hán Việt', type: 'bool', defaultValue: true },
      { key: 'showMeaningVi', column: 'show_meaning_vi', label: 'Hiện nghĩa tiếng Việt', type: 'bool', defaultValue: true },
      { key: 'showAudio', column: 'show_audio', label: 'Hiện âm thanh', type: 'bool', defaultValue: true },
      { key: 'showExample', column: 'show_example', label: 'Hiện ví dụ', type: 'bool', defaultValue: true },
      { key: 'audioSpeed', column: 'audio_speed', label: 'Tốc độ âm thanh', type: 'decimal', min: 0.5, max: 2, defaultValue: 1, inList: true },
      { key: 'dailyGoalMinutes', column: 'daily_goal_minutes', label: 'Mục tiêu (phút/ngày)', type: 'int', min: 1, defaultValue: 20, inList: true },
      { key: 'reminderEnabled', column: 'reminder_enabled', label: 'Bật nhắc học', type: 'bool', defaultValue: true },
      { key: 'reminderTime', column: 'reminder_time', label: 'Giờ nhắc (HH:MM)', type: 'text', max: 8, defaultValue: '20:00' },
      { key: 'uiLanguage', column: 'ui_language', label: 'Ngôn ngữ giao diện', type: 'text', max: 8, defaultValue: 'vi' },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'user-devices',
    table: 'user_devices',
    labelVi: 'Thiết bị',
    descriptionVi: 'Quản lý thiết bị đăng nhập iOS/Android/Web của người dùng.',
    icon: 'smartphone',
    group: 'users',
    primaryKey: 'id',
    defaultOrder: 'last_active_at DESC',
    searchColumns: ['device_uid', 'device_name', 'app_version'],
    titleKey: 'deviceName',
    subtitleKey: 'platform',
    filters: [
      { key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' },
      {
        key: 'platform',
        label: 'Nền tảng',
        type: 'enum',
        options: [
          { value: 'ios', label: 'iOS' },
          { value: 'android', label: 'Android' },
          { value: 'web', label: 'Web' },
        ],
      },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      { key: 'deviceUid', column: 'device_uid', label: 'Mã thiết bị', type: 'text', required: true, max: 128 },
      { key: 'deviceName', column: 'device_name', label: 'Tên thiết bị', type: 'text', required: true, max: 150, inList: true },
      {
        key: 'platform',
        column: 'platform',
        label: 'Nền tảng',
        type: 'enum',
        required: true,
        options: [
          { value: 'ios', label: 'iOS' },
          { value: 'android', label: 'Android' },
          { value: 'web', label: 'Web' },
        ],
        inList: true,
      },
      { key: 'appVersion', column: 'app_version', label: 'Phiên bản app', type: 'text', max: 32 },
      { key: 'lastSyncAt', column: 'last_sync_at', label: 'Đồng bộ gần nhất', type: 'datetime', inList: true },
      { key: 'lastActiveAt', column: 'last_active_at', label: 'Hoạt động gần nhất', type: 'datetime', readOnly: true },
      { key: 'createdAt', column: 'created_at', label: 'Ngày tạo', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'password-resets',
    table: 'password_resets',
    labelVi: 'Yêu cầu đặt lại mật khẩu',
    descriptionVi: 'Tạo mã khôi phục, gia hạn, đánh dấu đã dùng hoặc thu hồi mã đặt lại mật khẩu.',
    icon: 'key',
    group: 'users',
    primaryKey: 'id',
    defaultOrder: 'id DESC',
    titleKey: 'userId',
    subtitleKey: 'expiresAt',
    filters: [{ key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' }],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      {
        key: 'resetCode',
        column: 'reset_code_hash',
        label: 'Mã khôi phục (mã hóa bcrypt; để trống khi sửa = giữ nguyên)',
        type: 'password',
        min: 6,
        max: 64,
        help: 'Nhập mã khôi phục mới (tối thiểu 6 ký tự) để cấp hoặc thay đổi mã đặt lại mật khẩu.',
      },
      { key: 'expiresAt', column: 'expires_at', label: 'Thời điểm hết hạn (YYYY-MM-DD HH:mm:ss)', type: 'datetime', required: true, inList: true },
      { key: 'usedAt', column: 'used_at', label: 'Đã dùng lúc (điền để vô hiệu hóa)', type: 'datetime', inList: true },
      { key: 'createdAt', column: 'created_at', label: 'Ngày tạo', type: 'datetime', readOnly: true },
    ],
  },

  // ==========================================================================
  // LEARNING PROGRESS & SRS
  // ==========================================================================
  {
    name: 'learning-progress',
    table: 'learning_progress',
    labelVi: 'Tiến độ tổng hợp',
    descriptionVi: 'Tiến độ theo kỹ năng (Kanji, từ vựng, ngữ pháp, chia thể, câu, nghe, nói, đọc, viết).',
    icon: 'trending-up',
    group: 'learning',
    primaryKey: 'id',
    defaultOrder: 'updated_at DESC',
    titleKey: 'skillDomain',
    subtitleKey: 'userId',
    filters: [
      { key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' },
      { key: 'skillDomain', label: 'Kỹ năng', type: 'enum', options: SKILL_DOMAIN_OPTIONS },
      { key: 'jlptLevelId', label: 'JLPT', type: 'lookup', lookup: 'jlptLevels' },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      { key: 'skillDomain', column: 'skill_domain', label: 'Kỹ năng', type: 'enum', required: true, options: SKILL_DOMAIN_OPTIONS, inList: true },
      { key: 'jlptLevelId', column: 'jlpt_level_id', label: 'Cấp độ JLPT', type: 'fk', lookup: 'jlptLevels' },
      { key: 'totalStudied', column: 'total_studied', label: 'Đã học', type: 'int', min: 0, defaultValue: 0, inList: true },
      { key: 'totalMastered', column: 'total_mastered', label: 'Đã thuộc', type: 'int', min: 0, defaultValue: 0, inList: true },
      { key: 'correctCount', column: 'correct_count', label: 'Số lần đúng', type: 'int', min: 0, defaultValue: 0 },
      { key: 'wrongCount', column: 'wrong_count', label: 'Số lần sai', type: 'int', min: 0, defaultValue: 0 },
      { key: 'accuracy', column: 'accuracy', label: 'Độ chính xác (%)', type: 'decimal', min: 0, max: 100, defaultValue: 0, inList: true },
      { key: 'studyMinutes', column: 'study_minutes', label: 'Số phút học', type: 'int', min: 0, defaultValue: 0 },
      { key: 'lastStudiedAt', column: 'last_studied_at', label: 'Học gần nhất', type: 'datetime' },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'vocabulary-progress',
    table: 'vocabulary_progress',
    labelVi: 'Tiến độ từ vựng',
    descriptionVi: 'SRS từng từ vựng của người dùng (kể cả độ chính xác chia thể).',
    icon: 'book',
    group: 'learning',
    primaryKey: 'id',
    defaultOrder: 'updated_at DESC',
    titleKey: 'vocabularyId',
    subtitleKey: 'status',
    filters: [
      { key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' },
      { key: 'status', label: 'Trạng thái', type: 'enum', options: STUDY_STATUS_OPTIONS },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      { key: 'vocabularyId', column: 'vocabulary_id', label: 'Từ vựng', type: 'fk', entitySearch: 'vocabulary', required: true, min: 1, inList: true },
      ...SRS_FIELDS,
      { key: 'conjugationCorrect', column: 'conjugation_correct', label: 'Chia thể đúng', type: 'int', min: 0, defaultValue: 0 },
      { key: 'conjugationWrong', column: 'conjugation_wrong', label: 'Chia thể sai', type: 'int', min: 0, defaultValue: 0 },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'kanji-progress',
    table: 'kanji_progress',
    labelVi: 'Tiến độ Kanji',
    descriptionVi: 'SRS từng chữ Kanji và điểm luyện viết KanjiVG.',
    icon: 'edit-3',
    group: 'learning',
    primaryKey: 'id',
    defaultOrder: 'updated_at DESC',
    titleKey: 'kanjiId',
    subtitleKey: 'status',
    filters: [
      { key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' },
      { key: 'status', label: 'Trạng thái', type: 'enum', options: STUDY_STATUS_OPTIONS },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      { key: 'kanjiId', column: 'kanji_id', label: 'Chữ Kanji', type: 'fk', entitySearch: 'kanji', required: true, min: 1, inList: true },
      ...SRS_FIELDS,
      { key: 'writingAttempts', column: 'writing_attempts', label: 'Số lần luyện viết', type: 'int', min: 0, defaultValue: 0 },
      { key: 'bestWritingScore', column: 'best_writing_score', label: 'Điểm viết cao nhất', type: 'decimal', min: 0, max: 100, defaultValue: 0 },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'grammar-progress',
    table: 'grammar_progress',
    labelVi: 'Tiến độ ngữ pháp',
    descriptionVi: 'SRS từng mẫu ngữ pháp và số câu đã tự tạo.',
    icon: 'layers',
    group: 'learning',
    primaryKey: 'id',
    defaultOrder: 'updated_at DESC',
    titleKey: 'grammarId',
    subtitleKey: 'status',
    filters: [
      { key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' },
      { key: 'status', label: 'Trạng thái', type: 'enum', options: STUDY_STATUS_OPTIONS },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      { key: 'grammarId', column: 'grammar_id', label: 'Ngữ pháp', type: 'fk', lookup: 'grammar', required: true, inList: true },
      ...SRS_FIELDS,
      { key: 'sentencesBuilt', column: 'sentences_built', label: 'Số câu đã tạo', type: 'int', min: 0, defaultValue: 0 },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'review-queue',
    table: 'review_queue',
    labelVi: 'Hàng đợi ôn tập (SRS)',
    descriptionVi: 'Lịch ôn tập thông minh 9 kỹ năng, ưu tiên nội dung hay sai.',
    icon: 'repeat',
    group: 'learning',
    primaryKey: 'id',
    defaultOrder: 'next_review_at ASC',
    titleKey: 'skillDomain',
    subtitleKey: 'itemId',
    filters: [
      { key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' },
      { key: 'skillDomain', label: 'Kỹ năng', type: 'enum', options: SKILL_DOMAIN_OPTIONS },
      { key: 'status', label: 'Trạng thái', type: 'enum', options: STUDY_STATUS_OPTIONS },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      { key: 'skillDomain', column: 'skill_domain', label: 'Kỹ năng', type: 'enum', required: true, options: SKILL_DOMAIN_OPTIONS, inList: true },
      { key: 'itemId', column: 'item_id', label: 'ID nội dung', type: 'int', required: true, min: 1, inList: true },
      { key: 'status', column: 'status', label: 'Trạng thái', type: 'enum', options: STUDY_STATUS_OPTIONS, defaultValue: 'learning', inList: true },
      { key: 'correctCount', column: 'correct_count', label: 'Số lần đúng', type: 'int', min: 0, defaultValue: 0 },
      { key: 'wrongCount', column: 'wrong_count', label: 'Số lần sai', type: 'int', min: 0, defaultValue: 0 },
      { key: 'lapseCount', column: 'lapse_count', label: 'Số lần quên', type: 'int', min: 0, defaultValue: 0 },
      { key: 'streak', column: 'streak', label: 'Chuỗi đúng', type: 'int', min: 0, defaultValue: 0 },
      { key: 'confidenceLevel', column: 'confidence_level', label: 'Mức tự tin', type: 'int', min: 0, max: 5, defaultValue: 1 },
      { key: 'easeFactor', column: 'ease_factor', label: 'Hệ số dễ', type: 'decimal', min: 1.3, max: 5, defaultValue: 2.5 },
      { key: 'intervalDays', column: 'interval_days', label: 'Khoảng cách (ngày)', type: 'int', min: 0, defaultValue: 1 },
      { key: 'priorityScore', column: 'priority_score', label: 'Điểm ưu tiên', type: 'decimal', min: 0, defaultValue: 100 },
      { key: 'lastReviewedAt', column: 'last_reviewed_at', label: 'Ôn gần nhất', type: 'datetime' },
      { key: 'nextReviewAt', column: 'next_review_at', label: 'Lịch ôn tiếp theo', type: 'datetime', required: true, inList: true },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'learning-history',
    table: 'learning_history',
    labelVi: 'Lịch sử học tập',
    descriptionVi: 'Nhật ký hoạt động học, XP nhận được và thời lượng.',
    icon: 'clock',
    group: 'learning',
    primaryKey: 'id',
    defaultOrder: 'created_at DESC',
    searchColumns: ['activity_type', 'entity_type'],
    titleKey: 'activityType',
    subtitleKey: 'skillDomain',
    filters: [
      { key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' },
      { key: 'skillDomain', label: 'Kỹ năng', type: 'enum', options: SKILL_DOMAIN_OPTIONS },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      { key: 'activityType', column: 'activity_type', label: 'Hoạt động', type: 'text', required: true, max: 64, inList: true },
      { key: 'skillDomain', column: 'skill_domain', label: 'Kỹ năng', type: 'enum', required: true, options: SKILL_DOMAIN_OPTIONS, inList: true },
      { key: 'entityType', column: 'entity_type', label: 'Loại nội dung', type: 'text', max: 32 },
      { key: 'entityId', column: 'entity_id', label: 'ID nội dung', type: 'int', min: 1 },
      { key: 'xpEarned', column: 'xp_earned', label: 'XP nhận được', type: 'int', min: 0, defaultValue: 0, inList: true },
      { key: 'durationSeconds', column: 'duration_seconds', label: 'Thời lượng (giây)', type: 'int', min: 0, defaultValue: 0 },
      { key: 'isSuccess', column: 'is_success', label: 'Thành công', type: 'bool', defaultValue: true },
      { key: 'metadataJson', column: 'metadata_json', label: 'Metadata (JSON)', type: 'json' },
      { key: 'createdAt', column: 'created_at', label: 'Thời điểm', type: 'datetime', readOnly: true, inList: true },
    ],
  },

  // ==========================================================================
  // QUIZ & AI
  // ==========================================================================
  {
    name: 'quiz-questions',
    table: 'quiz_questions',
    labelVi: 'Câu hỏi kiểm tra',
    descriptionVi: 'Ngân hàng câu hỏi: nghĩa từ, đọc Kanji, chia thể, ghép ngữ pháp, nghe, đọc, sắp xếp câu.',
    icon: 'help-circle',
    group: 'ai',
    primaryKey: 'id',
    defaultOrder: 'id DESC',
    searchColumns: ['prompt_ja', 'prompt_vi', 'correct_answer'],
    titleKey: 'promptJa',
    subtitleKey: 'questionType',
    filters: [
      { key: 'jlptLevelId', label: 'JLPT', type: 'lookup', lookup: 'jlptLevels' },
      { key: 'lessonId', label: 'Bài học', type: 'lookup', lookup: 'lessons' },
      {
        key: 'questionType',
        label: 'Dạng câu hỏi',
        type: 'enum',
        options: [
          { value: 'vocab_meaning', label: 'Nghĩa từ vựng' },
          { value: 'kanji_reading', label: 'Đọc Kanji' },
          { value: 'conjugation', label: 'Chia thể' },
          { value: 'grammar_combine', label: 'Ghép ngữ pháp' },
          { value: 'listening', label: 'Nghe' },
          { value: 'reading', label: 'Đọc hiểu' },
          { value: 'sentence_order', label: 'Sắp xếp câu' },
        ],
      },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'jlptLevelId', column: 'jlpt_level_id', label: 'Cấp độ JLPT', type: 'fk', lookup: 'jlptLevels', required: true, inList: true },
      { key: 'lessonId', column: 'lesson_id', label: 'Bài học', type: 'fk', lookup: 'lessons' },
      {
        key: 'questionType',
        column: 'question_type',
        label: 'Dạng câu hỏi',
        type: 'enum',
        required: true,
        options: [
          { value: 'vocab_meaning', label: 'Nghĩa từ vựng' },
          { value: 'kanji_reading', label: 'Đọc Kanji' },
          { value: 'conjugation', label: 'Chia thể' },
          { value: 'grammar_combine', label: 'Ghép ngữ pháp' },
          { value: 'listening', label: 'Nghe' },
          { value: 'reading', label: 'Đọc hiểu' },
          { value: 'sentence_order', label: 'Sắp xếp câu' },
        ],
        inList: true,
      },
      { key: 'promptJa', column: 'prompt_ja', label: 'Đề bài (JA)', type: 'textarea', required: true, inList: true },
      { key: 'promptVi', column: 'prompt_vi', label: 'Đề bài (VI)', type: 'textarea' },
      { key: 'optionsJson', column: 'options_json', label: 'Các lựa chọn (JSON mảng)', type: 'json', help: 'Ví dụ: ["食べた", "食べて", "食べない"]' },
      { key: 'correctAnswer', column: 'correct_answer', label: 'Đáp án đúng', type: 'text', required: true, max: 300, inList: true },
      { key: 'explanationVi', column: 'explanation_vi', label: 'Giải thích', type: 'textarea', required: true },
      {
        key: 'relatedEntityType',
        column: 'related_entity_type',
        label: 'Liên kết với',
        type: 'enum',
        options: [
          { value: 'vocabulary', label: 'Từ vựng' },
          { value: 'kanji', label: 'Kanji' },
          { value: 'grammar', label: 'Ngữ pháp' },
          { value: 'sentence', label: 'Câu' },
        ],
      },
      { key: 'relatedEntityId', column: 'related_entity_id', label: 'ID liên kết', type: 'int', min: 1 },
      { key: 'createdAt', column: 'created_at', label: 'Ngày tạo', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'quiz-results',
    table: 'quiz_results',
    labelVi: 'Kết quả bài tập',
    descriptionVi: 'Kết quả làm bài, đáp án người học và phản hồi chi tiết.',
    icon: 'check-square',
    group: 'ai',
    primaryKey: 'id',
    defaultOrder: 'created_at DESC',
    searchColumns: ['user_answer', 'expected_answer', 'feedback_vi'],
    titleKey: 'expectedAnswer',
    subtitleKey: 'skillDomain',
    filters: [
      { key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' },
      { key: 'skillDomain', label: 'Kỹ năng', type: 'enum', options: SKILL_DOMAIN_OPTIONS },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      { key: 'quizQuestionId', column: 'quiz_question_id', label: 'Câu hỏi kiểm tra', type: 'fk', entitySearch: 'quizQuestions' },
      { key: 'skillDomain', column: 'skill_domain', label: 'Kỹ năng', type: 'enum', required: true, options: SKILL_DOMAIN_OPTIONS, inList: true },
      { key: 'relatedEntityId', column: 'related_entity_id', label: 'ID nội dung', type: 'int', min: 1 },
      { key: 'userAnswer', column: 'user_answer', label: 'Đáp án người học', type: 'text', required: true, max: 500, inList: true },
      { key: 'expectedAnswer', column: 'expected_answer', label: 'Đáp án đúng', type: 'text', required: true, max: 500, inList: true },
      { key: 'isCorrect', column: 'is_correct', label: 'Đúng', type: 'bool', required: true, defaultValue: true, inList: true },
      { key: 'score', column: 'score', label: 'Điểm', type: 'decimal', min: 0, max: 100, defaultValue: 0 },
      { key: 'responseTimeMs', column: 'response_time_ms', label: 'Thời gian trả lời (ms)', type: 'int', min: 0, defaultValue: 0 },
      { key: 'feedbackVi', column: 'feedback_vi', label: 'Phản hồi', type: 'textarea' },
      { key: 'createdAt', column: 'created_at', label: 'Thời điểm', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'ai-generations',
    table: 'ai_generations',
    labelVi: 'Nhật ký & Kiểm duyệt AI',
    descriptionVi: 'Toàn bộ nội dung AI tạo (tách biệt dữ liệu chính thức), kiểm duyệt, biên tập và duyệt lên kho câu.',
    icon: 'cpu',
    group: 'ai',
    primaryKey: 'id',
    defaultOrder: 'created_at DESC',
    searchColumns: ['provider', 'model_name', 'prompt_input'],
    titleKey: 'taskType',
    subtitleKey: 'modelName',
    filters: [
      { key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' },
      {
        key: 'taskType',
        label: 'Tác vụ',
        type: 'enum',
        options: [
          { value: 'example_generation', label: 'Tạo câu ví dụ' },
          { value: 'sentence_explanation', label: 'Giải thích câu' },
          { value: 'sentence_correction', label: 'Sửa câu' },
          { value: 'teacher_chat', label: 'AI Teacher' },
          { value: 'conjugation_help', label: 'Hỗ trợ chia thể' },
        ],
      },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      { key: 'provider', column: 'provider', label: 'Nhà cung cấp', type: 'text', required: true, max: 40, defaultValue: 'sakura_linguistic_ai', inList: true },
      { key: 'modelName', column: 'model_name', label: 'Model', type: 'text', required: true, max: 80, defaultValue: 'admin-curated-v1' },
      {
        key: 'taskType',
        column: 'task_type',
        label: 'Tác vụ',
        type: 'enum',
        required: true,
        options: [
          { value: 'example_generation', label: 'Tạo câu ví dụ' },
          { value: 'sentence_explanation', label: 'Giải thích câu' },
          { value: 'sentence_correction', label: 'Sửa câu' },
          { value: 'teacher_chat', label: 'AI Teacher' },
          { value: 'conjugation_help', label: 'Hỗ trợ chia thể' },
        ],
        defaultValue: 'example_generation',
        inList: true,
      },
      { key: 'jlptCode', column: 'jlpt_code', label: 'JLPT', type: 'enum', options: JLPT_OPTIONS },
      { key: 'grammarId', column: 'grammar_id', label: 'Ngữ pháp liên kết', type: 'fk', lookup: 'grammar' },
      { key: 'vocabularyId', column: 'vocabulary_id', label: 'Từ vựng liên kết', type: 'fk', entitySearch: 'vocabulary' },
      { key: 'promptInput', column: 'prompt_input', label: 'Đầu vào (Prompt)', type: 'textarea', required: true },
      { key: 'responseJson', column: 'response_json', label: 'Phản hồi AI (JSON)', type: 'json', required: true, help: 'Admin có thể biên tập lại nội dung AI trước khi duyệt.' },
      { key: 'tokensUsed', column: 'tokens_used', label: 'Token', type: 'int', min: 0, defaultValue: 0, inList: true },
      { key: 'estimatedCostUsd', column: 'estimated_cost_usd', label: 'Chi phí (USD)', type: 'decimal', min: 0, defaultValue: 0, inList: true },
      { key: 'isOfficial', column: 'is_official', label: 'Đã duyệt thành dữ liệu chính thức', type: 'bool', defaultValue: false, inList: true, help: 'Chỉ bật sau khi Admin kiểm duyệt nội dung.' },
      { key: 'createdAt', column: 'created_at', label: 'Thời điểm', type: 'datetime', readOnly: true },
    ],
  },

  // ==========================================================================
  // SYSTEM DATA, CONFIGS, PROVENANCE & OFFLINE
  // ==========================================================================
  {
    name: 'system-configs',
    table: 'system_configs',
    labelVi: 'Cấu hình hệ thống & Pháp lý',
    descriptionVi: 'Giới hạn lượt AI FREE/PRO, nội dung quyền riêng tư, điều khoản và cờ tính năng.',
    icon: 'settings',
    group: 'system',
    primaryKey: 'id',
    defaultOrder: 'category ASC, id ASC',
    searchColumns: ['config_key', 'label_vi', 'value_text', 'description_vi'],
    titleKey: 'labelVi',
    subtitleKey: 'configKey',
    filters: [
      {
        key: 'category',
        label: 'Nhóm cấu hình',
        type: 'enum',
        options: [
          { value: 'ai_quota', label: 'Hạn mức AI' },
          { value: 'subscription', label: 'Gói FREE/PRO' },
          { value: 'legal', label: 'Pháp lý & Điều khoản' },
          { value: 'app', label: 'Ứng dụng' },
          { value: 'feature_flag', label: 'Cờ tính năng' },
        ],
      },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'configKey', column: 'config_key', label: 'Khóa cấu hình', type: 'text', required: true, max: 96, inList: true },
      {
        key: 'category',
        column: 'category',
        label: 'Nhóm cấu hình',
        type: 'enum',
        required: true,
        options: [
          { value: 'ai_quota', label: 'Hạn mức AI' },
          { value: 'subscription', label: 'Gói FREE/PRO' },
          { value: 'legal', label: 'Pháp lý & Điều khoản' },
          { value: 'app', label: 'Ứng dụng' },
          { value: 'feature_flag', label: 'Cờ tính năng' },
        ],
        defaultValue: 'app',
        inList: true,
      },
      { key: 'labelVi', column: 'label_vi', label: 'Tên hiển thị', type: 'text', required: true, max: 180, inList: true },
      { key: 'valueText', column: 'value_text', label: 'Giá trị văn bản / số', type: 'textarea', inList: true },
      { key: 'valueJson', column: 'value_json', label: 'Giá trị JSON mở rộng', type: 'json' },
      { key: 'descriptionVi', column: 'description_vi', label: 'Mô tả tác dụng', type: 'textarea', max: 500 },
      { key: 'isPublic', column: 'is_public', label: 'Công khai cho ứng dụng', type: 'bool', defaultValue: false, inList: true },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'data-sources',
    table: 'data_sources',
    labelVi: 'Nguồn dữ liệu',
    descriptionVi: 'JMdict, KANJIDIC2, KanjiVG, Tatoeba... giấy phép và ghi công.',
    icon: 'database',
    group: 'system',
    primaryKey: 'id',
    defaultOrder: 'id ASC',
    searchColumns: ['code', 'name', 'license_name'],
    titleKey: 'name',
    subtitleKey: 'licenseName',
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'code', column: 'code', label: 'Mã', type: 'text', required: true, max: 64, inList: true },
      { key: 'name', column: 'name', label: 'Tên nguồn', type: 'text', required: true, max: 150, inList: true },
      {
        key: 'sourceType',
        column: 'source_type',
        label: 'Loại',
        type: 'enum',
        required: true,
        options: ['dictionary', 'kanji', 'strokes', 'sentences', 'grammar', 'nlp', 'curated', 'media'].map((v) => ({ value: v, label: v })),
        inList: true,
      },
      { key: 'licenseName', column: 'license_name', label: 'Giấy phép', type: 'text', required: true, max: 120, inList: true },
      { key: 'licenseUrl', column: 'license_url', label: 'URL giấy phép', type: 'text', max: 500 },
      { key: 'sourceUrl', column: 'source_url', label: 'URL nguồn', type: 'text', max: 500 },
      { key: 'version', column: 'version', label: 'Phiên bản', type: 'text', max: 64 },
      { key: 'attributionText', column: 'attribution_text', label: 'Ghi công', type: 'textarea', required: true },
      { key: 'isOfficial', column: 'is_official', label: 'Chính thức', type: 'bool', defaultValue: true },
      { key: 'createdAt', column: 'created_at', label: 'Ngày tạo', type: 'datetime', readOnly: true },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'data-provenance',
    table: 'data_provenance',
    labelVi: 'Nguồn gốc dữ liệu',
    descriptionVi: 'Truy vết nguồn gốc từng bản ghi, độ tin cậy và trạng thái kiểm duyệt.',
    icon: 'link',
    group: 'system',
    primaryKey: 'id',
    defaultOrder: 'id DESC',
    searchColumns: ['external_id', 'notes'],
    titleKey: 'entityType',
    subtitleKey: 'entityId',
    filters: [
      {
        key: 'entityType',
        label: 'Loại',
        type: 'enum',
        options: ['vocabulary', 'kanji', 'radical', 'grammar', 'sentence', 'audio', 'image'].map((v) => ({ value: v, label: v })),
      },
      { key: 'sourceId', label: 'Nguồn', type: 'lookup', lookup: 'dataSources' },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      {
        key: 'entityType',
        column: 'entity_type',
        label: 'Loại',
        type: 'enum',
        required: true,
        options: ['vocabulary', 'kanji', 'radical', 'grammar', 'sentence', 'audio', 'image'].map((v) => ({ value: v, label: v })),
        inList: true,
      },
      { key: 'entityId', column: 'entity_id', label: 'ID bản ghi', type: 'int', required: true, min: 1, inList: true },
      { key: 'sourceId', column: 'source_id', label: 'Nguồn dữ liệu', type: 'fk', lookup: 'dataSources', required: true, inList: true },
      { key: 'externalId', column: 'external_id', label: 'Mã ngoài', type: 'text', max: 128 },
      { key: 'confidenceScore', column: 'confidence_score', label: 'Độ tin cậy (0-1)', type: 'decimal', min: 0, max: 1, defaultValue: 1 },
      { key: 'verified', column: 'verified', label: 'Đã kiểm duyệt', type: 'bool', defaultValue: true, inList: true },
      { key: 'notes', column: 'notes', label: 'Ghi chú', type: 'text', max: 500 },
      { key: 'importedAt', column: 'imported_at', label: 'Nhập lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'offline-packages',
    table: 'offline_packages',
    labelVi: 'Gói học Offline',
    descriptionVi: 'Gói tải N5–N1: phiên bản, số lượng nội dung, dung lượng, checksum, FREE/PRO và đóng gói lại.',
    icon: 'download-cloud',
    group: 'system',
    primaryKey: 'id',
    defaultOrder: 'id ASC',
    searchColumns: ['package_code', 'title_vi', 'version'],
    titleKey: 'titleVi',
    subtitleKey: 'version',
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'packageCode', column: 'package_code', label: 'Mã gói', type: 'text', required: true, max: 32, inList: true },
      { key: 'jlptCode', column: 'jlpt_code', label: 'JLPT', type: 'enum', required: true, options: JLPT_OPTIONS, inList: true },
      { key: 'titleVi', column: 'title_vi', label: 'Tên gói', type: 'text', required: true, max: 150, inList: true },
      { key: 'version', column: 'version', label: 'Phiên bản', type: 'text', required: true, max: 32, inList: true },
      { key: 'vocabCount', column: 'vocab_count', label: 'Số từ vựng', type: 'int', min: 0, defaultValue: 0 },
      { key: 'kanjiCount', column: 'kanji_count', label: 'Số Kanji', type: 'int', min: 0, defaultValue: 0 },
      { key: 'grammarCount', column: 'grammar_count', label: 'Số ngữ pháp', type: 'int', min: 0, defaultValue: 0 },
      { key: 'sentenceCount', column: 'sentence_count', label: 'Số câu', type: 'int', min: 0, defaultValue: 0 },
      { key: 'sizeBytes', column: 'size_bytes', label: 'Dung lượng (byte)', type: 'int', min: 0, defaultValue: 0, inList: true },
      { key: 'checksumSha256', column: 'checksum_sha256', label: 'Checksum SHA-256', type: 'text', required: true, max: 64 },
      { key: 'isProOnly', column: 'is_pro_only', label: 'Chỉ dành cho PRO', type: 'bool', defaultValue: false, inList: true },
      { key: 'updatedAt', column: 'updated_at', label: 'Cập nhật lúc', type: 'datetime', readOnly: true },
    ],
  },
  {
    name: 'sync-queue',
    table: 'sync_queue',
    labelVi: 'Nhật ký đồng bộ',
    descriptionVi: 'Các thay đổi đồng bộ giữa thiết bị và máy chủ, quản lý và xử lý xung đột.',
    icon: 'refresh-cw',
    group: 'system',
    primaryKey: 'id',
    defaultOrder: 'server_received_at DESC',
    searchColumns: ['device_uid', 'client_mutation_id', 'entity_type', 'resolution_note'],
    titleKey: 'entityType',
    subtitleKey: 'operation',
    filters: [
      { key: 'userId', label: 'Người dùng', type: 'entity', entitySearch: 'users' },
      {
        key: 'status',
        label: 'Trạng thái',
        type: 'enum',
        options: [
          { value: 'applied', label: 'Đã áp dụng' },
          { value: 'conflict_resolved', label: 'Đã giải quyết xung đột' },
          { value: 'rejected', label: 'Từ chối' },
        ],
      },
    ],
    fields: [
      { key: 'id', column: 'id', label: 'ID', type: 'int', readOnly: true },
      { key: 'userId', column: 'user_id', label: 'Người dùng', type: 'fk', entitySearch: 'users', required: true, min: 1, inList: true },
      { key: 'deviceUid', column: 'device_uid', label: 'Mã thiết bị', type: 'text', required: true, max: 128 },
      { key: 'clientMutationId', column: 'client_mutation_id', label: 'Mã thay đổi (Idempotency)', type: 'text', required: true, max: 128 },
      { key: 'entityType', column: 'entity_type', label: 'Loại thực thể', type: 'text', required: true, max: 48, inList: true },
      { key: 'entityId', column: 'entity_id', label: 'ID thực thể', type: 'text', required: true, max: 64 },
      {
        key: 'operation',
        column: 'operation',
        label: 'Thao tác',
        type: 'enum',
        required: true,
        options: [
          { value: 'upsert', label: 'Upsert' },
          { value: 'delete', label: 'Delete' },
          { value: 'review_submit', label: 'Review Submit' },
          { value: 'settings_update', label: 'Settings Update' },
        ],
        defaultValue: 'upsert',
        inList: true,
      },
      { key: 'payloadJson', column: 'payload_json', label: 'Dữ liệu (JSON)', type: 'json', required: true },
      { key: 'clientTimestamp', column: 'client_timestamp', label: 'Thời gian client', type: 'datetime', required: true },
      { key: 'serverReceivedAt', column: 'server_received_at', label: 'Máy chủ nhận lúc', type: 'datetime', readOnly: true },
      {
        key: 'status',
        column: 'status',
        label: 'Trạng thái',
        type: 'enum',
        options: [
          { value: 'applied', label: 'Đã áp dụng' },
          { value: 'conflict_resolved', label: 'Đã giải quyết xung đột' },
          { value: 'rejected', label: 'Từ chối' },
        ],
        defaultValue: 'applied',
        inList: true,
      },
      { key: 'resolutionNote', column: 'resolution_note', label: 'Ghi chú xử lý', type: 'text', max: 255 },
    ],
  },
];

export function getAdminResource(name: string): AdminResourceDef | undefined {
  return ADMIN_RESOURCES.find((r) => r.name === name);
}
