import type { RowDataPacket } from 'mysql2';

export type TopicStatus = 'ACTIVE' | 'HIDDEN' | 'DRAFT';
export type SourceStatus = 'OFFICIAL' | 'IMPORTED' | 'AI_GENERATED' | 'VERIFIED' | 'REVIEW_REQUIRED';
export type TopicLevel = 'BEGINNER' | 'ELEMENTARY' | 'INTERMEDIATE' | 'ADVANCED' | 'ALL';

export interface LearningCategoryRow extends RowDataPacket {
  id: number;
  name: string;
  japanese_name: string | null;
  slug: string;
  description: string | null;
  icon: string;
  image: string | null;
  color_hex: string;
  display_order: number;
  status: TopicStatus;
  source_status: SourceStatus;
  topic_count?: number;
  lesson_count?: number;
  completed_count?: number;
}

export interface LearningTopicRow extends RowDataPacket {
  id: number;
  category_id: number;
  parent_id: number | null;
  name: string;
  slug: string;
  japanese_name: string | null;
  description: string | null;
  level: TopicLevel;
  jlpt_level: string | null;
  icon: string;
  image: string | null;
  display_order: number;
  status: TopicStatus;
  source_status: SourceStatus;
  category_name?: string;
  lesson_count?: number;
  completed_count?: number;
}

export interface LearningLessonRow extends RowDataPacket {
  id: number;
  topic_id: number;
  title: string;
  japanese_title: string | null;
  description: string | null;
  lesson_order: number;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  estimated_duration: number;
  status: TopicStatus;
  source_status: SourceStatus;
  progress_status?: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  progress_score?: number;
}
