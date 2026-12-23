import { z } from 'zod';

export const FeedbackCategoryEnum = z.enum([
  'content_error',
  'feature_request',
  'missing_data',
  'bug_report',
  'other',
]);

export const FeedbackTargetTypeEnum = z.enum([
  'vocabulary',
  'kanji',
  'grammar',
  'lesson',
  'radical',
  'general',
]);

export const CreateFeedbackSchema = z.object({
  category: FeedbackCategoryEnum.default('other'),
  targetType: FeedbackTargetTypeEnum.default('general'),
  targetId: z.coerce.number().int().positive().nullable().optional(),
  targetLabel: z.string().trim().max(200).nullable().optional(),
  rating: z.coerce.number().int().min(1).max(5).nullable().optional(),
  title: z.string().trim().min(3, 'Tiêu đề góp ý cần tối thiểu 3 ký tự.').max(200),
  content: z.string().trim().min(6, 'Nội dung góp ý cần tối thiểu 6 ký tự.').max(3000),
  contactName: z.string().trim().max(120).nullable().optional(),
  contactEmail: z.string().trim().email('Email không hợp lệ.').max(255).or(z.literal('')).nullable().optional(),
});

export type CreateFeedbackInput = z.infer<typeof CreateFeedbackSchema>;

export interface FeedbackDto {
  id: number;
  userId: number | null;
  contactName: string | null;
  contactEmail: string | null;
  category: string;
  targetType: string;
  targetId: number | null;
  targetLabel: string | null;
  rating: number | null;
  title: string;
  content: string;
  status: string;
  adminReply: string | null;
  repliedAt: string | null;
  createdAt: string;
}
