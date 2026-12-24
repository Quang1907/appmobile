import { z } from 'zod';

export const CommentTargetTypeEnum = z.enum(['vocabulary', 'kanji', 'grammar', 'lesson', 'radical']);
export const CommentTagEnum = z.enum(['discussion', 'mnemonic', 'question', 'example']);

export const ListCommentsQuerySchema = z.object({
  targetType: CommentTargetTypeEnum,
  targetId: z.coerce.number().int().positive(),
  tag: z.enum(['ALL', 'discussion', 'mnemonic', 'question', 'example']).default('ALL'),
  sort: z.enum(['newest', 'helpful']).default('newest'),
});

export const CreateCommentSchema = z.object({
  targetType: CommentTargetTypeEnum,
  targetId: z.coerce.number().int().positive(),
  parentId: z.coerce.number().int().positive().nullable().optional(),
  tag: CommentTagEnum.default('discussion'),
  content: z
    .string()
    .trim()
    .min(2, 'Bình luận cần tối thiểu 2 ký tự.')
    .max(1500, 'Bình luận tối đa 1500 ký tự.'),
});

export const UpdateCommentSchema = z.object({
  content: z.string().trim().min(2).max(1500).optional(),
  tag: CommentTagEnum.optional(),
  isPinned: z.boolean().optional(),
  isHidden: z.boolean().optional(),
});

export interface CommentDto {
  id: number;
  targetType: string;
  targetId: number;
  parentId: number | null;
  tag: string;
  content: string;
  likesCount: number;
  isPinned: boolean;
  likedByMe: boolean;
  canEdit: boolean;
  canDelete: boolean;
  createdAt: string;
  updatedAt: string;
  author: {
    id: number;
    displayName: string;
    role: string;
    targetJlpt: string;
    chibiCharacter: string;
  };
  replies: CommentDto[];
}
