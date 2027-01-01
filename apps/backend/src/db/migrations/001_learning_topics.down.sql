-- Migration: 001_learning_topics.down.sql (ROLLBACK)
DROP TABLE IF EXISTS learning_topic_progress;
DROP TABLE IF EXISTS learning_lesson_grammar;
DROP TABLE IF EXISTS learning_lesson_kanji;
DROP TABLE IF EXISTS learning_lesson_vocabulary;
DROP TABLE IF EXISTS learning_exercises;
DROP TABLE IF EXISTS learning_examples;
DROP TABLE IF EXISTS learning_contents;
DROP TABLE IF EXISTS learning_lessons;
DROP TABLE IF EXISTS learning_topics;
DROP TABLE IF EXISTS learning_categories;
