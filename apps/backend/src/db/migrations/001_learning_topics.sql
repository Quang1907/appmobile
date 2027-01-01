-- Migration: 001_learning_topics.sql (UP)
-- Independent Japanese Learning Topics System (Categories -> Topics/Subtopics -> Lessons -> Contents/Examples/Exercises + Links to existing Vocabulary/Kanji/Grammar)

CREATE TABLE IF NOT EXISTS learning_categories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(160) NOT NULL,
  japanese_name VARCHAR(160) NULL,
  slug VARCHAR(120) NOT NULL,
  description TEXT NULL,
  icon VARCHAR(64) NOT NULL DEFAULT 'book',
  image VARCHAR(255) NULL,
  color_hex VARCHAR(16) NOT NULL DEFAULT '#E91E63',
  display_order INT UNSIGNED NOT NULL DEFAULT 1,
  status ENUM('ACTIVE', 'HIDDEN', 'DRAFT') NOT NULL DEFAULT 'ACTIVE',
  source_status ENUM('OFFICIAL', 'IMPORTED', 'AI_GENERATED', 'VERIFIED', 'REVIEW_REQUIRED') NOT NULL DEFAULT 'OFFICIAL',
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_learning_categories_slug (slug),
  KEY idx_learning_categories_order (status, display_order),
  KEY idx_learning_categories_deleted (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS learning_topics (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id INT UNSIGNED NOT NULL,
  parent_id INT UNSIGNED NULL,
  name VARCHAR(180) NOT NULL,
  slug VARCHAR(140) NOT NULL,
  japanese_name VARCHAR(180) NULL,
  description TEXT NULL,
  level ENUM('BEGINNER', 'ELEMENTARY', 'INTERMEDIATE', 'ADVANCED', 'ALL') NOT NULL DEFAULT 'BEGINNER',
  jlpt_level VARCHAR(16) NULL,
  icon VARCHAR(64) NOT NULL DEFAULT 'sparkles',
  image VARCHAR(255) NULL,
  display_order INT UNSIGNED NOT NULL DEFAULT 1,
  status ENUM('ACTIVE', 'HIDDEN', 'DRAFT') NOT NULL DEFAULT 'ACTIVE',
  source_status ENUM('OFFICIAL', 'IMPORTED', 'AI_GENERATED', 'VERIFIED', 'REVIEW_REQUIRED') NOT NULL DEFAULT 'OFFICIAL',
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_learning_topics_slug (slug),
  KEY idx_learning_topics_cat_parent (category_id, parent_id, display_order),
  KEY idx_learning_topics_status (status, deleted_at),
  CONSTRAINT fk_learning_topics_category FOREIGN KEY (category_id) REFERENCES learning_categories(id) ON DELETE CASCADE,
  CONSTRAINT fk_learning_topics_parent FOREIGN KEY (parent_id) REFERENCES learning_topics(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS learning_lessons (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  topic_id INT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  japanese_title VARCHAR(200) NULL,
  description TEXT NULL,
  lesson_order INT UNSIGNED NOT NULL DEFAULT 1,
  difficulty ENUM('EASY', 'MEDIUM', 'HARD') NOT NULL DEFAULT 'EASY',
  estimated_duration INT UNSIGNED NOT NULL DEFAULT 10,
  status ENUM('ACTIVE', 'HIDDEN', 'DRAFT') NOT NULL DEFAULT 'ACTIVE',
  source_status ENUM('OFFICIAL', 'IMPORTED', 'AI_GENERATED', 'VERIFIED', 'REVIEW_REQUIRED') NOT NULL DEFAULT 'OFFICIAL',
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_learning_lessons_topic (topic_id, lesson_order),
  KEY idx_learning_lessons_status (status, deleted_at),
  CONSTRAINT fk_learning_lessons_topic FOREIGN KEY (topic_id) REFERENCES learning_topics(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS learning_contents (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  lesson_id INT UNSIGNED NOT NULL,
  content_type ENUM('ITEM', 'RULE', 'EXCEPTION', 'TABLE_ROW', 'TIP', 'NOTE') NOT NULL DEFAULT 'ITEM',
  title VARCHAR(200) NULL,
  japanese_text VARCHAR(255) NOT NULL,
  reading VARCHAR(255) NULL,
  romaji VARCHAR(255) NULL,
  han_viet VARCHAR(160) NULL,
  vietnamese_meaning VARCHAR(255) NOT NULL,
  explanation TEXT NULL,
  display_order INT UNSIGNED NOT NULL DEFAULT 1,
  metadata JSON NULL,
  source_status ENUM('OFFICIAL', 'IMPORTED', 'AI_GENERATED', 'VERIFIED', 'REVIEW_REQUIRED') NOT NULL DEFAULT 'OFFICIAL',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_learning_contents_lesson (lesson_id, display_order),
  CONSTRAINT fk_learning_contents_lesson FOREIGN KEY (lesson_id) REFERENCES learning_lessons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS learning_examples (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  lesson_id INT UNSIGNED NOT NULL,
  japanese_sentence TEXT NOT NULL,
  hiragana TEXT NULL,
  romaji TEXT NULL,
  vietnamese_translation TEXT NOT NULL,
  explanation TEXT NULL,
  display_order INT UNSIGNED NOT NULL DEFAULT 1,
  source_status ENUM('OFFICIAL', 'IMPORTED', 'AI_GENERATED', 'VERIFIED', 'REVIEW_REQUIRED') NOT NULL DEFAULT 'OFFICIAL',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_learning_examples_lesson (lesson_id, display_order),
  CONSTRAINT fk_learning_examples_lesson FOREIGN KEY (lesson_id) REFERENCES learning_lessons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS learning_exercises (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  lesson_id INT UNSIGNED NOT NULL,
  exercise_type ENUM('MULTIPLE_CHOICE', 'READING_MATCH', 'FILL_BLANK', 'TRUE_FALSE') NOT NULL DEFAULT 'MULTIPLE_CHOICE',
  question TEXT NOT NULL,
  options JSON NOT NULL,
  correct_answer VARCHAR(255) NOT NULL,
  explanation TEXT NULL,
  difficulty ENUM('EASY', 'MEDIUM', 'HARD') NOT NULL DEFAULT 'EASY',
  display_order INT UNSIGNED NOT NULL DEFAULT 1,
  source_status ENUM('OFFICIAL', 'IMPORTED', 'AI_GENERATED', 'VERIFIED', 'REVIEW_REQUIRED') NOT NULL DEFAULT 'OFFICIAL',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_learning_exercises_lesson (lesson_id, display_order),
  CONSTRAINT fk_learning_exercises_lesson FOREIGN KEY (lesson_id) REFERENCES learning_lessons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Junction tables linking to EXISTING vocabulary, kanji, grammar without duplicating source records
CREATE TABLE IF NOT EXISTS learning_lesson_vocabulary (
  lesson_id INT UNSIGNED NOT NULL,
  vocabulary_id INT UNSIGNED NOT NULL,
  display_order INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (lesson_id, vocabulary_id),
  KEY idx_llv_vocab (vocabulary_id),
  CONSTRAINT fk_llv_lesson FOREIGN KEY (lesson_id) REFERENCES learning_lessons(id) ON DELETE CASCADE,
  CONSTRAINT fk_llv_vocab FOREIGN KEY (vocabulary_id) REFERENCES vocabulary(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS learning_lesson_kanji (
  lesson_id INT UNSIGNED NOT NULL,
  kanji_id INT UNSIGNED NOT NULL,
  display_order INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (lesson_id, kanji_id),
  KEY idx_llk_kanji (kanji_id),
  CONSTRAINT fk_llk_lesson FOREIGN KEY (lesson_id) REFERENCES learning_lessons(id) ON DELETE CASCADE,
  CONSTRAINT fk_llk_kanji FOREIGN KEY (kanji_id) REFERENCES kanji(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS learning_lesson_grammar (
  lesson_id INT UNSIGNED NOT NULL,
  grammar_id INT UNSIGNED NOT NULL,
  display_order INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (lesson_id, grammar_id),
  KEY idx_llg_grammar (grammar_id),
  CONSTRAINT fk_llg_lesson FOREIGN KEY (lesson_id) REFERENCES learning_lessons(id) ON DELETE CASCADE,
  CONSTRAINT fk_llg_grammar FOREIGN KEY (grammar_id) REFERENCES grammar(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS learning_topic_progress (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  lesson_id INT UNSIGNED NOT NULL,
  status ENUM('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED') NOT NULL DEFAULT 'IN_PROGRESS',
  score INT UNSIGNED NOT NULL DEFAULT 0,
  total_questions INT UNSIGNED NOT NULL DEFAULT 0,
  completed_at DATETIME NULL,
  last_studied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ltp_user_lesson (user_id, lesson_id),
  KEY idx_ltp_user_status (user_id, status),
  CONSTRAINT fk_ltp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ltp_lesson FOREIGN KEY (lesson_id) REFERENCES learning_lessons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
