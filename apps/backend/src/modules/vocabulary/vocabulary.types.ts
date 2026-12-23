export interface VocabularyListQuery {
  jlpt?: string;
  lessonId?: string;
  lessonFrom?: string;
  lessonTo?: string;
  wordType?: string;
  parentCategory?: string;
  verbGroup?: string;
  transitivity?: string;
  topic?: string;
  kanji?: string;
  radicalId?: string;
  search?: string;
  studyStatus?: string;
  sortBy?: string;
  page?: string;
  limit?: string;
}

export interface VocabularySampleWordDto {
  id: number;
  display: string;
  hiragana: string;
  meaningVi: string;
}

export interface VocabularyExampleDto {
  id: number | string;
  text_ja: string;
  reading_kana: string;
  romaji?: string | null;
  meaning_vi: string;
  meaning_en?: string | null;
  grammar_title_ja?: string | null;
  usage_context?: string | null;
  explanation_vi?: string | null;
}
