-- ============================================================================
-- SAKURA JAPANESE - Production MySQL 8.x Database Schema (UTF8MB4)
-- Covers all 38 core tables + auth/device/offline release tables
-- Supports multi-sense vocabulary, verb conjugation, data-driven grammar
-- compatibility, KanjiVG stroke data, provenance, SRS, AI logs, & offline sync
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. DATA PROVENANCE & SOURCES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS data_sources (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  source_type ENUM('dictionary', 'kanji', 'strokes', 'sentences', 'grammar', 'nlp', 'curated', 'media') NOT NULL,
  license_name VARCHAR(120) NOT NULL,
  license_url VARCHAR(500) NULL,
  source_url VARCHAR(500) NULL,
  version VARCHAR(64) NULL,
  attribution_text TEXT NOT NULL,
  is_official TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS data_provenance (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  entity_type ENUM('vocabulary', 'kanji', 'radical', 'grammar', 'sentence', 'audio', 'image') NOT NULL,
  entity_id INT UNSIGNED NOT NULL,
  source_id INT UNSIGNED NOT NULL,
  external_id VARCHAR(128) NULL,
  confidence_score DECIMAL(4,3) NOT NULL DEFAULT 1.000,
  verified TINYINT(1) NOT NULL DEFAULT 1,
  notes VARCHAR(500) NULL,
  imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_provenance (entity_type, entity_id, source_id),
  KEY idx_provenance_entity (entity_type, entity_id),
  CONSTRAINT fk_provenance_source FOREIGN KEY (source_id) REFERENCES data_sources(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. USERS, AUTH, SETTINGS, DEVICES & SUBSCRIPTION (FREE / PRO)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  avatar_url VARCHAR(500) NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  plan ENUM('FREE', 'PRO') NOT NULL DEFAULT 'FREE',
  plan_expires_at DATETIME NULL,
  target_jlpt VARCHAR(4) NOT NULL DEFAULT 'N5',
  xp INT UNSIGNED NOT NULL DEFAULT 0,
  streak_days INT UNSIGNED NOT NULL DEFAULT 0,
  last_study_date DATE NULL,
  chibi_character VARCHAR(40) NOT NULL DEFAULT 'sakura_guide',
  chibi_outfit VARCHAR(40) NOT NULL DEFAULT 'sakura_kimono',
  chibi_accessory VARCHAR(40) NOT NULL DEFAULT 'sakura_hairpin',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_users_role (role),
  KEY idx_users_plan (plan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_settings (
  user_id INT UNSIGNED PRIMARY KEY,
  theme_mode ENUM('light', 'dark', 'system') NOT NULL DEFAULT 'light',
  enable_sakura_animation TINYINT(1) NOT NULL DEFAULT 1,
  show_kanji TINYINT(1) NOT NULL DEFAULT 1,
  show_hiragana TINYINT(1) NOT NULL DEFAULT 1,
  show_katakana TINYINT(1) NOT NULL DEFAULT 1,
  show_romaji TINYINT(1) NOT NULL DEFAULT 0,
  show_han_viet TINYINT(1) NOT NULL DEFAULT 1,
  show_meaning_vi TINYINT(1) NOT NULL DEFAULT 1,
  show_audio TINYINT(1) NOT NULL DEFAULT 1,
  show_example TINYINT(1) NOT NULL DEFAULT 1,
  audio_speed DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  daily_goal_minutes INT UNSIGNED NOT NULL DEFAULT 20,
  reminder_enabled TINYINT(1) NOT NULL DEFAULT 1,
  reminder_time VARCHAR(8) NOT NULL DEFAULT '20:00',
  ui_language VARCHAR(8) NOT NULL DEFAULT 'vi',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_user_settings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_devices (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  device_uid VARCHAR(128) NOT NULL,
  device_name VARCHAR(150) NOT NULL,
  platform ENUM('ios', 'android', 'web') NOT NULL,
  app_version VARCHAR(32) NULL,
  refresh_token_hash VARCHAR(255) NULL,
  last_sync_at DATETIME NULL,
  last_active_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_device (user_id, device_uid),
  KEY idx_user_devices_user (user_id),
  CONSTRAINT fk_user_devices_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  reset_code_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_password_resets_user (user_id),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. CURRICULUM STRUCTURE (JLPT, TEXTBOOKS, LESSONS, TOPICS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS jlpt_levels (
  id TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(4) NOT NULL UNIQUE,
  name_vi VARCHAR(100) NOT NULL,
  name_ja VARCHAR(100) NOT NULL,
  description_vi TEXT NOT NULL,
  sort_order TINYINT UNSIGNED NOT NULL,
  target_vocab_count INT UNSIGNED NOT NULL DEFAULT 0,
  target_kanji_count INT UNSIGNED NOT NULL DEFAULT 0,
  target_grammar_count INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS textbooks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  title_ja VARCHAR(200) NULL,
  jlpt_level_id TINYINT UNSIGNED NOT NULL,
  description_vi TEXT NULL,
  total_lessons INT UNSIGNED NOT NULL DEFAULT 0,
  sort_order INT UNSIGNED NOT NULL DEFAULT 1,
  CONSTRAINT fk_textbooks_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lessons (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  textbook_id INT UNSIGNED NOT NULL,
  jlpt_level_id TINYINT UNSIGNED NOT NULL,
  lesson_number INT UNSIGNED NOT NULL,
  code VARCHAR(64) NOT NULL UNIQUE,
  title_vi VARCHAR(200) NOT NULL,
  title_ja VARCHAR(200) NOT NULL,
  summary_vi TEXT NULL,
  study_notes_vi TEXT NULL,
  key_caveats_json JSON NULL,
  estimated_minutes INT UNSIGNED NOT NULL DEFAULT 25,
  is_free TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 1,
  UNIQUE KEY uq_textbook_lesson (textbook_id, lesson_number),
  KEY idx_lessons_jlpt_num (jlpt_level_id, lesson_number),
  CONSTRAINT fk_lessons_textbook FOREIGN KEY (textbook_id) REFERENCES textbooks(id) ON DELETE CASCADE,
  CONSTRAINT fk_lessons_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS topics (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  name_vi VARCHAR(120) NOT NULL,
  name_ja VARCHAR(120) NOT NULL,
  icon VARCHAR(64) NOT NULL DEFAULT 'sakura',
  color_hex VARCHAR(16) NOT NULL DEFAULT '#FF8FAB',
  sort_order INT UNSIGNED NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. MEDIA ASSETS (AUDIO & IMAGES)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audio_assets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  asset_key VARCHAR(128) NOT NULL UNIQUE,
  entity_type ENUM('vocabulary', 'kanji', 'sentence', 'grammar', 'dialogue', 'listening') NOT NULL,
  entity_id INT UNSIGNED NULL,
  text_ja TEXT NOT NULL,
  url VARCHAR(500) NULL,
  voice_name VARCHAR(80) NOT NULL DEFAULT 'ja-JP-Nanami',
  duration_ms INT UNSIGNED NOT NULL DEFAULT 0,
  file_size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
  jlpt_code VARCHAR(4) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audio_entity (entity_type, entity_id),
  KEY idx_audio_jlpt (jlpt_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS image_assets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  asset_key VARCHAR(128) NOT NULL UNIQUE,
  category ENUM('chibi', 'sakura_bg', 'kanji_diagram', 'vocab_illustration', 'badge', 'outfit') NOT NULL,
  title VARCHAR(150) NOT NULL,
  url VARCHAR(500) NOT NULL,
  width INT UNSIGNED NULL,
  height INT UNSIGNED NULL,
  file_size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
  jlpt_code VARCHAR(4) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_image_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. WORD TAXONOMY, VOCABULARY, SENSES, TAGS & CONJUGATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS word_types (
  id TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(48) NOT NULL UNIQUE,
  parent_category ENUM('noun', 'verb', 'adjective', 'other') NOT NULL,
  name_vi VARCHAR(120) NOT NULL,
  name_ja VARCHAR(120) NOT NULL,
  color_hex VARCHAR(16) NOT NULL,
  description_vi VARCHAR(500) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS verb_groups (
  id TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  group_number TINYINT UNSIGNED NOT NULL,
  name_vi VARCHAR(120) NOT NULL,
  name_ja VARCHAR(120) NOT NULL,
  description_vi TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vocabulary (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  canonical_key VARCHAR(160) NOT NULL UNIQUE,
  kanji VARCHAR(120) NULL,
  hiragana VARCHAR(120) NOT NULL,
  katakana VARCHAR(120) NULL,
  romaji VARCHAR(160) NOT NULL,
  han_viet VARCHAR(160) NULL,
  primary_meaning_vi VARCHAR(255) NOT NULL,
  primary_meaning_en VARCHAR(255) NOT NULL,
  word_type_id TINYINT UNSIGNED NOT NULL,
  verb_group_id TINYINT UNSIGNED NULL,
  transitivity ENUM('none', 'intransitive', 'transitive', 'both') NOT NULL DEFAULT 'none',
  verb_ending VARCHAR(8) NULL,
  jlpt_level_id TINYINT UNSIGNED NOT NULL,
  lesson_id INT UNSIGNED NULL,
  topic_id INT UNSIGNED NULL,
  pitch_accent VARCHAR(32) NULL,
  frequency_rank INT UNSIGNED NULL,
  audio_asset_id INT UNSIGNED NULL,
  image_asset_id INT UNSIGNED NULL,
  usage_note_vi TEXT NULL,
  is_official TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_vocab_jlpt_lesson (jlpt_level_id, lesson_id),
  KEY idx_vocab_word_type (word_type_id),
  KEY idx_vocab_verb_group (verb_group_id),
  KEY idx_vocab_topic (topic_id),
  KEY idx_vocab_kanji (kanji),
  KEY idx_vocab_hiragana (hiragana),
  FULLTEXT KEY ft_vocab_search (kanji, hiragana, romaji, han_viet, primary_meaning_vi, primary_meaning_en),
  CONSTRAINT fk_vocab_word_type FOREIGN KEY (word_type_id) REFERENCES word_types(id) ON DELETE RESTRICT,
  CONSTRAINT fk_vocab_verb_group FOREIGN KEY (verb_group_id) REFERENCES verb_groups(id) ON DELETE SET NULL,
  CONSTRAINT fk_vocab_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE RESTRICT,
  CONSTRAINT fk_vocab_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL,
  CONSTRAINT fk_vocab_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL,
  CONSTRAINT fk_vocab_audio FOREIGN KEY (audio_asset_id) REFERENCES audio_assets(id) ON DELETE SET NULL,
  CONSTRAINT fk_vocab_image FOREIGN KEY (image_asset_id) REFERENCES image_assets(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vocabulary_senses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vocabulary_id INT UNSIGNED NOT NULL,
  sense_order TINYINT UNSIGNED NOT NULL DEFAULT 1,
  meaning_vi VARCHAR(300) NOT NULL,
  meaning_en VARCHAR(300) NOT NULL,
  word_type_id TINYINT UNSIGNED NULL,
  jlpt_level_id TINYINT UNSIGNED NULL,
  nuance_vi VARCHAR(500) NULL,
  example_ja VARCHAR(500) NULL,
  example_vi VARCHAR(500) NULL,
  UNIQUE KEY uq_vocab_sense (vocabulary_id, sense_order),
  CONSTRAINT fk_vsense_vocab FOREIGN KEY (vocabulary_id) REFERENCES vocabulary(id) ON DELETE CASCADE,
  CONSTRAINT fk_vsense_wtype FOREIGN KEY (word_type_id) REFERENCES word_types(id) ON DELETE SET NULL,
  CONSTRAINT fk_vsense_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vocabulary_tags (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vocabulary_id INT UNSIGNED NOT NULL,
  tag VARCHAR(64) NOT NULL,
  UNIQUE KEY uq_vocab_tag (vocabulary_id, tag),
  KEY idx_vtag_tag (tag),
  CONSTRAINT fk_vtag_vocab FOREIGN KEY (vocabulary_id) REFERENCES vocabulary(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS verb_conjugations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vocabulary_id INT UNSIGNED NOT NULL,
  form_code VARCHAR(40) NOT NULL,
  form_name_vi VARCHAR(100) NOT NULL,
  form_name_ja VARCHAR(100) NOT NULL,
  conjugated_kanji VARCHAR(120) NOT NULL,
  conjugated_kana VARCHAR(120) NOT NULL,
  conjugated_romaji VARCHAR(160) NOT NULL,
  rule_explanation_vi VARCHAR(400) NOT NULL,
  is_irregular TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_vocab_form (vocabulary_id, form_code),
  KEY idx_vconj_form (form_code),
  CONSTRAINT fk_vconj_vocab FOREIGN KEY (vocabulary_id) REFERENCES vocabulary(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. KANJI, READINGS, RADICALS, STROKES (KANJIVG) & VOCAB LINKS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS radicals (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  radical_number SMALLINT UNSIGNED NOT NULL UNIQUE,
  character_ja VARCHAR(8) NOT NULL,
  variant_forms VARCHAR(64) NULL,
  name_vi VARCHAR(120) NOT NULL,
  name_ja VARCHAR(120) NOT NULL,
  meaning_vi VARCHAR(200) NOT NULL,
  meaning_en VARCHAR(200) NOT NULL,
  stroke_count TINYINT UNSIGNED NOT NULL,
  position_hint VARCHAR(64) NULL,
  mnemonic_vi TEXT NULL,
  KEY idx_radicals_char (character_ja),
  KEY idx_radicals_strokes (stroke_count)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kanji (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_ja VARCHAR(8) NOT NULL UNIQUE,
  unicode_hex VARCHAR(16) NOT NULL UNIQUE,
  han_viet VARCHAR(120) NOT NULL,
  meaning_vi VARCHAR(255) NOT NULL,
  meaning_en VARCHAR(255) NOT NULL,
  stroke_count TINYINT UNSIGNED NOT NULL,
  jlpt_level_id TINYINT UNSIGNED NOT NULL,
  grade TINYINT UNSIGNED NULL,
  frequency_rank INT UNSIGNED NULL,
  primary_radical_id INT UNSIGNED NULL,
  mnemonic_vi TEXT NULL,
  audio_asset_id INT UNSIGNED NULL,
  is_official TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_kanji_jlpt (jlpt_level_id),
  KEY idx_kanji_strokes (stroke_count),
  KEY idx_kanji_radical (primary_radical_id),
  CONSTRAINT fk_kanji_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE RESTRICT,
  CONSTRAINT fk_kanji_radical FOREIGN KEY (primary_radical_id) REFERENCES radicals(id) ON DELETE SET NULL,
  CONSTRAINT fk_kanji_audio FOREIGN KEY (audio_asset_id) REFERENCES audio_assets(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kanji_readings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kanji_id INT UNSIGNED NOT NULL,
  reading_type ENUM('on', 'kun', 'nanori') NOT NULL,
  reading_kana VARCHAR(64) NOT NULL,
  reading_romaji VARCHAR(80) NOT NULL,
  is_common TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_kanji_reading (kanji_id, reading_type, reading_kana),
  KEY idx_kread_kanji (kanji_id),
  CONSTRAINT fk_kread_kanji FOREIGN KEY (kanji_id) REFERENCES kanji(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kanji_radicals (
  kanji_id INT UNSIGNED NOT NULL,
  radical_id INT UNSIGNED NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  position VARCHAR(40) NULL,
  PRIMARY KEY (kanji_id, radical_id),
  KEY idx_krad_radical (radical_id),
  CONSTRAINT fk_krad_kanji FOREIGN KEY (kanji_id) REFERENCES kanji(id) ON DELETE CASCADE,
  CONSTRAINT fk_krad_radical FOREIGN KEY (radical_id) REFERENCES radicals(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kanji_strokes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kanji_id INT UNSIGNED NOT NULL,
  stroke_number TINYINT UNSIGNED NOT NULL,
  svg_path TEXT NOT NULL,
  stroke_type VARCHAR(32) NULL,
  start_x DECIMAL(6,2) NULL,
  start_y DECIMAL(6,2) NULL,
  label_x DECIMAL(6,2) NULL,
  label_y DECIMAL(6,2) NULL,
  UNIQUE KEY uq_kanji_stroke (kanji_id, stroke_number),
  CONSTRAINT fk_kstroke_kanji FOREIGN KEY (kanji_id) REFERENCES kanji(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kanji_vocabulary (
  kanji_id INT UNSIGNED NOT NULL,
  vocabulary_id INT UNSIGNED NOT NULL,
  is_primary_example TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (kanji_id, vocabulary_id),
  KEY idx_kvocab_vocab (vocabulary_id),
  CONSTRAINT fk_kvocab_kanji FOREIGN KEY (kanji_id) REFERENCES kanji(id) ON DELETE CASCADE,
  CONSTRAINT fk_kvocab_vocab FOREIGN KEY (vocabulary_id) REFERENCES vocabulary(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. GRAMMAR, PATTERNS, COMPATIBILITY RULES, EXAMPLES & SENTENCES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS grammar (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(96) NOT NULL UNIQUE,
  title_ja VARCHAR(200) NOT NULL,
  title_romaji VARCHAR(200) NOT NULL,
  meaning_vi VARCHAR(300) NOT NULL,
  meaning_en VARCHAR(300) NOT NULL,
  jlpt_level_id TINYINT UNSIGNED NOT NULL,
  lesson_id INT UNSIGNED NULL,
  summary_vi TEXT NOT NULL,
  detailed_explanation_vi TEXT NOT NULL,
  nuance_vi TEXT NULL,
  following_clause_rule_vi TEXT NOT NULL,
  exceptions_vi TEXT NULL,
  audio_asset_id INT UNSIGNED NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 1,
  is_official TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_grammar_jlpt (jlpt_level_id),
  KEY idx_grammar_lesson (lesson_id),
  CONSTRAINT fk_grammar_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE RESTRICT,
  CONSTRAINT fk_grammar_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL,
  CONSTRAINT fk_grammar_audio FOREIGN KEY (audio_asset_id) REFERENCES audio_assets(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS grammar_patterns (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  grammar_id INT UNSIGNED NOT NULL,
  pattern_order TINYINT UNSIGNED NOT NULL DEFAULT 1,
  formula_ja VARCHAR(200) NOT NULL,
  formula_vi VARCHAR(255) NOT NULL,
  connector_ja VARCHAR(80) NOT NULL,
  connector_kana VARCHAR(80) NOT NULL,
  notes_vi VARCHAR(500) NULL,
  UNIQUE KEY uq_grammar_pattern (grammar_id, pattern_order),
  CONSTRAINT fk_gpat_grammar FOREIGN KEY (grammar_id) REFERENCES grammar(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS grammar_compatibility (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  grammar_id INT UNSIGNED NOT NULL,
  pattern_id INT UNSIGNED NULL,
  word_type_id TINYINT UNSIGNED NOT NULL,
  verb_group_id TINYINT UNSIGNED NULL,
  required_conjugation VARCHAR(40) NOT NULL,
  prefix_ja VARCHAR(40) NOT NULL DEFAULT '',
  suffix_ja VARCHAR(80) NOT NULL DEFAULT '',
  suffix_kana VARCHAR(80) NOT NULL DEFAULT '',
  required_tag VARCHAR(64) NULL,
  excluded_tag VARCHAR(64) NULL,
  transitivity_filter ENUM('any', 'transitive', 'intransitive') NOT NULL DEFAULT 'any',
  following_clause_type VARCHAR(64) NOT NULL DEFAULT 'action_clause',
  following_clause_hint_vi VARCHAR(300) NOT NULL,
  transformation_rule_vi VARCHAR(400) NOT NULL,
  exception_notes_vi VARCHAR(400) NULL,
  example_base_ja VARCHAR(80) NULL,
  example_transformed_ja VARCHAR(120) NULL,
  KEY idx_gcompat_grammar (grammar_id),
  KEY idx_gcompat_wtype (word_type_id),
  CONSTRAINT fk_gcompat_grammar FOREIGN KEY (grammar_id) REFERENCES grammar(id) ON DELETE CASCADE,
  CONSTRAINT fk_gcompat_pattern FOREIGN KEY (pattern_id) REFERENCES grammar_patterns(id) ON DELETE SET NULL,
  CONSTRAINT fk_gcompat_wtype FOREIGN KEY (word_type_id) REFERENCES word_types(id) ON DELETE RESTRICT,
  CONSTRAINT fk_gcompat_vgroup FOREIGN KEY (verb_group_id) REFERENCES verb_groups(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sentences (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  canonical_hash CHAR(64) NOT NULL UNIQUE,
  text_ja VARCHAR(500) NOT NULL,
  reading_kana VARCHAR(600) NOT NULL,
  romaji VARCHAR(600) NOT NULL,
  meaning_vi VARCHAR(500) NOT NULL,
  meaning_en VARCHAR(500) NULL,
  jlpt_level_id TINYINT UNSIGNED NOT NULL,
  lesson_id INT UNSIGNED NULL,
  grammar_id INT UNSIGNED NULL,
  audio_asset_id INT UNSIGNED NULL,
  is_official TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sentences_jlpt (jlpt_level_id),
  KEY idx_sentences_grammar (grammar_id),
  CONSTRAINT fk_sentences_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sentences_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL,
  CONSTRAINT fk_sentences_grammar FOREIGN KEY (grammar_id) REFERENCES grammar(id) ON DELETE SET NULL,
  CONSTRAINT fk_sentences_audio FOREIGN KEY (audio_asset_id) REFERENCES audio_assets(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sentence_words (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sentence_id INT UNSIGNED NOT NULL,
  token_order SMALLINT UNSIGNED NOT NULL,
  surface_ja VARCHAR(80) NOT NULL,
  reading_kana VARCHAR(80) NOT NULL,
  vocabulary_id INT UNSIGNED NULL,
  word_type_code VARCHAR(48) NOT NULL,
  grammatical_role_vi VARCHAR(150) NOT NULL,
  is_grammar_target TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_sentence_token (sentence_id, token_order),
  KEY idx_swords_vocab (vocabulary_id),
  CONSTRAINT fk_swords_sentence FOREIGN KEY (sentence_id) REFERENCES sentences(id) ON DELETE CASCADE,
  CONSTRAINT fk_swords_vocab FOREIGN KEY (vocabulary_id) REFERENCES vocabulary(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS grammar_examples (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  grammar_id INT UNSIGNED NOT NULL,
  pattern_id INT UNSIGNED NULL,
  sentence_id INT UNSIGNED NOT NULL,
  target_vocabulary_id INT UNSIGNED NULL,
  conjugated_segment_ja VARCHAR(120) NOT NULL,
  explanation_vi TEXT NOT NULL,
  sort_order TINYINT UNSIGNED NOT NULL DEFAULT 1,
  UNIQUE KEY uq_gex_grammar_sentence (grammar_id, sentence_id),
  CONSTRAINT fk_gex_grammar FOREIGN KEY (grammar_id) REFERENCES grammar(id) ON DELETE CASCADE,
  CONSTRAINT fk_gex_pattern FOREIGN KEY (pattern_id) REFERENCES grammar_patterns(id) ON DELETE SET NULL,
  CONSTRAINT fk_gex_sentence FOREIGN KEY (sentence_id) REFERENCES sentences(id) ON DELETE CASCADE,
  CONSTRAINT fk_gex_vocab FOREIGN KEY (target_vocabulary_id) REFERENCES vocabulary(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS writing_prompts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(120) NOT NULL UNIQUE,
  jlpt_level_id TINYINT UNSIGNED NOT NULL,
  lesson_id INT UNSIGNED NULL,
  grammar_id INT UNSIGNED NULL,
  category VARCHAR(48) NOT NULL DEFAULT 'grammar_composition',
  difficulty TINYINT UNSIGNED NOT NULL DEFAULT 1,
  topic_vi VARCHAR(500) NOT NULL,
  scenario_vi TEXT NULL,
  target_pattern_ja VARCHAR(160) NOT NULL,
  formula_ja VARCHAR(220) NOT NULL,
  hint_starter_ja VARCHAR(300) NOT NULL,
  suggested_vocab_json JSON NULL,
  model_answer_ja VARCHAR(500) NOT NULL,
  model_answer_kana VARCHAR(600) NOT NULL,
  model_answer_vi VARCHAR(500) NOT NULL,
  common_mistake_ja VARCHAR(300) NULL,
  mistake_explanation_vi VARCHAR(500) NULL,
  is_official TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_wp_jlpt (jlpt_level_id),
  KEY idx_wp_grammar (grammar_id),
  KEY idx_wp_lesson (lesson_id),
  CONSTRAINT fk_wp_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE RESTRICT,
  CONSTRAINT fk_wp_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL,
  CONSTRAINT fk_wp_grammar FOREIGN KEY (grammar_id) REFERENCES grammar(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. LEARNING PROGRESS, SRS REVIEW QUEUE, QUIZZES & HISTORY
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS learning_progress (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  skill_domain ENUM('kanji', 'vocabulary', 'grammar', 'conjugation', 'sentence', 'listening', 'speaking', 'reading', 'writing') NOT NULL,
  jlpt_level_id TINYINT UNSIGNED NULL,
  total_studied INT UNSIGNED NOT NULL DEFAULT 0,
  total_mastered INT UNSIGNED NOT NULL DEFAULT 0,
  correct_count INT UNSIGNED NOT NULL DEFAULT 0,
  wrong_count INT UNSIGNED NOT NULL DEFAULT 0,
  accuracy DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  study_minutes INT UNSIGNED NOT NULL DEFAULT 0,
  last_studied_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_learning_progress (user_id, skill_domain, jlpt_level_id),
  CONSTRAINT fk_lprog_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_lprog_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vocabulary_progress (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  vocabulary_id INT UNSIGNED NOT NULL,
  status ENUM('new', 'learning', 'reviewing', 'mastered') NOT NULL DEFAULT 'new',
  correct_count INT UNSIGNED NOT NULL DEFAULT 0,
  wrong_count INT UNSIGNED NOT NULL DEFAULT 0,
  conjugation_correct INT UNSIGNED NOT NULL DEFAULT 0,
  conjugation_wrong INT UNSIGNED NOT NULL DEFAULT 0,
  streak INT UNSIGNED NOT NULL DEFAULT 0,
  confidence_level TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ease_factor DECIMAL(4,2) NOT NULL DEFAULT 2.50,
  interval_days INT UNSIGNED NOT NULL DEFAULT 0,
  last_reviewed_at DATETIME NULL,
  next_review_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_vocab_prog (user_id, vocabulary_id),
  KEY idx_vprog_next_review (user_id, next_review_at),
  CONSTRAINT fk_vprog_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_vprog_vocab FOREIGN KEY (vocabulary_id) REFERENCES vocabulary(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kanji_progress (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  kanji_id INT UNSIGNED NOT NULL,
  status ENUM('new', 'learning', 'reviewing', 'mastered') NOT NULL DEFAULT 'new',
  correct_count INT UNSIGNED NOT NULL DEFAULT 0,
  wrong_count INT UNSIGNED NOT NULL DEFAULT 0,
  writing_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  best_writing_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  streak INT UNSIGNED NOT NULL DEFAULT 0,
  confidence_level TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ease_factor DECIMAL(4,2) NOT NULL DEFAULT 2.50,
  interval_days INT UNSIGNED NOT NULL DEFAULT 0,
  last_reviewed_at DATETIME NULL,
  next_review_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_kanji_prog (user_id, kanji_id),
  KEY idx_kprog_next_review (user_id, next_review_at),
  CONSTRAINT fk_kprog_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_kprog_kanji FOREIGN KEY (kanji_id) REFERENCES kanji(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS grammar_progress (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  grammar_id INT UNSIGNED NOT NULL,
  status ENUM('new', 'learning', 'reviewing', 'mastered') NOT NULL DEFAULT 'new',
  correct_count INT UNSIGNED NOT NULL DEFAULT 0,
  wrong_count INT UNSIGNED NOT NULL DEFAULT 0,
  sentences_built INT UNSIGNED NOT NULL DEFAULT 0,
  streak INT UNSIGNED NOT NULL DEFAULT 0,
  confidence_level TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ease_factor DECIMAL(4,2) NOT NULL DEFAULT 2.50,
  interval_days INT UNSIGNED NOT NULL DEFAULT 0,
  last_reviewed_at DATETIME NULL,
  next_review_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_grammar_prog (user_id, grammar_id),
  KEY idx_gprog_next_review (user_id, next_review_at),
  CONSTRAINT fk_gprog_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_gprog_grammar FOREIGN KEY (grammar_id) REFERENCES grammar(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS review_queue (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  skill_domain ENUM('kanji', 'vocabulary', 'grammar', 'conjugation', 'sentence', 'listening', 'speaking', 'reading', 'writing') NOT NULL,
  item_id INT UNSIGNED NOT NULL,
  status ENUM('new', 'learning', 'reviewing', 'mastered') NOT NULL DEFAULT 'learning',
  correct_count INT UNSIGNED NOT NULL DEFAULT 0,
  wrong_count INT UNSIGNED NOT NULL DEFAULT 0,
  lapse_count INT UNSIGNED NOT NULL DEFAULT 0,
  streak INT UNSIGNED NOT NULL DEFAULT 0,
  confidence_level TINYINT UNSIGNED NOT NULL DEFAULT 1,
  ease_factor DECIMAL(4,2) NOT NULL DEFAULT 2.50,
  interval_days INT UNSIGNED NOT NULL DEFAULT 1,
  priority_score DECIMAL(8,2) NOT NULL DEFAULT 100.00,
  last_reviewed_at DATETIME NULL,
  next_review_at DATETIME NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review_item (user_id, skill_domain, item_id),
  KEY idx_review_due (user_id, next_review_at, priority_score),
  CONSTRAINT fk_review_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_questions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  jlpt_level_id TINYINT UNSIGNED NOT NULL,
  lesson_id INT UNSIGNED NULL,
  question_type ENUM('vocab_meaning', 'kanji_reading', 'conjugation', 'grammar_combine', 'listening', 'reading', 'sentence_order') NOT NULL,
  prompt_ja TEXT NOT NULL,
  prompt_vi TEXT NULL,
  options_json JSON NULL,
  correct_answer VARCHAR(300) NOT NULL,
  explanation_vi TEXT NOT NULL,
  related_entity_type ENUM('vocabulary', 'kanji', 'grammar', 'sentence') NULL,
  related_entity_id INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_quiz_jlpt_type (jlpt_level_id, question_type),
  CONSTRAINT fk_quiz_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE RESTRICT,
  CONSTRAINT fk_quiz_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_results (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  quiz_question_id INT UNSIGNED NULL,
  skill_domain ENUM('kanji', 'vocabulary', 'grammar', 'conjugation', 'sentence', 'listening', 'speaking', 'reading', 'writing') NOT NULL,
  related_entity_id INT UNSIGNED NULL,
  user_answer VARCHAR(500) NOT NULL,
  expected_answer VARCHAR(500) NOT NULL,
  is_correct TINYINT(1) NOT NULL,
  score DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  response_time_ms INT UNSIGNED NOT NULL DEFAULT 0,
  feedback_vi TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qres_user_created (user_id, created_at),
  CONSTRAINT fk_qres_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_qres_question FOREIGN KEY (quiz_question_id) REFERENCES quiz_questions(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS learning_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  activity_type VARCHAR(64) NOT NULL,
  skill_domain ENUM('kanji', 'vocabulary', 'grammar', 'conjugation', 'sentence', 'listening', 'speaking', 'reading', 'writing') NOT NULL,
  entity_type VARCHAR(32) NULL,
  entity_id INT UNSIGNED NULL,
  xp_earned INT UNSIGNED NOT NULL DEFAULT 0,
  duration_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  is_success TINYINT(1) NOT NULL DEFAULT 1,
  metadata_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_lhist_user_date (user_id, created_at),
  CONSTRAINT fk_lhist_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. AI GENERATIONS (STRICTLY SEPARATED FROM OFFICIAL DICTIONARY DATA)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_generations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  provider VARCHAR(40) NOT NULL,
  model_name VARCHAR(80) NOT NULL,
  task_type ENUM('example_generation', 'sentence_explanation', 'sentence_correction', 'teacher_chat', 'conjugation_help') NOT NULL,
  jlpt_code VARCHAR(4) NULL,
  grammar_id INT UNSIGNED NULL,
  vocabulary_id INT UNSIGNED NULL,
  prompt_input TEXT NOT NULL,
  response_json JSON NOT NULL,
  tokens_used INT UNSIGNED NOT NULL DEFAULT 0,
  estimated_cost_usd DECIMAL(10,6) NOT NULL DEFAULT 0.000000,
  is_official TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ai_user_date (user_id, created_at),
  CONSTRAINT fk_ai_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ai_grammar FOREIGN KEY (grammar_id) REFERENCES grammar(id) ON DELETE SET NULL,
  CONSTRAINT fk_ai_vocab FOREIGN KEY (vocabulary_id) REFERENCES vocabulary(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. OFFLINE PACKAGES & BIDIRECTIONAL SYNC QUEUE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS offline_packages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_code VARCHAR(32) NOT NULL UNIQUE,
  jlpt_code VARCHAR(4) NOT NULL,
  title_vi VARCHAR(150) NOT NULL,
  version VARCHAR(32) NOT NULL,
  vocab_count INT UNSIGNED NOT NULL DEFAULT 0,
  kanji_count INT UNSIGNED NOT NULL DEFAULT 0,
  grammar_count INT UNSIGNED NOT NULL DEFAULT 0,
  sentence_count INT UNSIGNED NOT NULL DEFAULT 0,
  size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  checksum_sha256 CHAR(64) NOT NULL,
  is_pro_only TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sync_queue (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  device_uid VARCHAR(128) NOT NULL,
  client_mutation_id VARCHAR(128) NOT NULL,
  entity_type VARCHAR(48) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  operation ENUM('upsert', 'delete', 'review_submit', 'settings_update') NOT NULL,
  payload_json JSON NOT NULL,
  client_timestamp DATETIME(3) NOT NULL,
  server_received_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  status ENUM('applied', 'conflict_resolved', 'rejected') NOT NULL DEFAULT 'applied',
  resolution_note VARCHAR(255) NULL,
  UNIQUE KEY uq_sync_mutation (user_id, client_mutation_id),
  KEY idx_sync_user_time (user_id, server_received_at),
  CONSTRAINT fk_sync_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. READING PASSAGES & COMPREHENSION QUESTIONS (LUYỆN ĐỌC HIỂU JLPT)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reading_passages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(96) NOT NULL UNIQUE,
  jlpt_level_id TINYINT UNSIGNED NOT NULL,
  lesson_id INT UNSIGNED NULL,
  title_ja VARCHAR(200) NOT NULL,
  title_vi VARCHAR(200) NOT NULL,
  text_ja TEXT NOT NULL,
  reading_kana TEXT NOT NULL,
  translation_vi TEXT NOT NULL,
  audio_asset_id INT UNSIGNED NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 1,
  is_official TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_reading_jlpt (jlpt_level_id, sort_order),
  CONSTRAINT fk_reading_jlpt FOREIGN KEY (jlpt_level_id) REFERENCES jlpt_levels(id) ON DELETE RESTRICT,
  CONSTRAINT fk_reading_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL,
  CONSTRAINT fk_reading_audio FOREIGN KEY (audio_asset_id) REFERENCES audio_assets(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reading_passage_questions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  passage_id INT UNSIGNED NOT NULL,
  question_order TINYINT UNSIGNED NOT NULL DEFAULT 1,
  question_vi VARCHAR(500) NOT NULL,
  options_json JSON NOT NULL,
  correct_index TINYINT UNSIGNED NOT NULL DEFAULT 0,
  explanation_vi TEXT NOT NULL,
  UNIQUE KEY uq_reading_question (passage_id, question_order),
  CONSTRAINT fk_rq_passage FOREIGN KEY (passage_id) REFERENCES reading_passages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 12. CHIBI WARDROBE & MASCOT ITEMS (NHÂN VẬT, TRANG PHỤC & PHỤ KIỆN CHIBI)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chibi_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  item_code VARCHAR(64) NOT NULL UNIQUE,
  category ENUM('character', 'outfit', 'accessory') NOT NULL,
  name_vi VARCHAR(150) NOT NULL,
  role_vi VARCHAR(255) NULL,
  description_vi VARCHAR(500) NULL,
  unlock_xp INT UNSIGNED NOT NULL DEFAULT 0,
  badge_color VARCHAR(16) NOT NULL DEFAULT '#FF8FAB',
  image_asset_id INT UNSIGNED NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_chibi_category (category, sort_order),
  CONSTRAINT fk_chibi_image FOREIGN KEY (image_asset_id) REFERENCES image_assets(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 13. SYSTEM CONFIGURATIONS (HẠN MỨC AI, GÓI FREE/PRO, PHÁP LÝ & CẤU HÌNH APP)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_configs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  config_key VARCHAR(96) NOT NULL UNIQUE,
  category ENUM('ai_quota', 'subscription', 'legal', 'app', 'feature_flag') NOT NULL DEFAULT 'app',
  label_vi VARCHAR(180) NOT NULL,
  value_text TEXT NULL,
  value_json JSON NULL,
  description_vi VARCHAR(500) NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_sysconfig_cat (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
