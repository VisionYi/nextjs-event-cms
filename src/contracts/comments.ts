import { z } from 'zod';

export const commentBodySchema = z
  .string()
  .trim()
  .min(1, '請輸入留言。')
  .refine(body => body.length <= 1000, '留言最多 1,000 字元。');

export const createCommentSchema = z
  .object({
    eventId: z.string().min(1),
    body: commentBodySchema,
    requestId: z.uuid(),
  })
  .strict();

export const deleteCommentSchema = z
  .object({ eventId: z.string().min(1), commentId: z.string().min(1) })
  .strict();

export const likeCommentSchema = deleteCommentSchema
  .extend({ liked: z.boolean() })
  .strict();

export type CommentView = {
  id: string;
  author: string;
  body: string;
  createdAt: string;
  likes: number;
  likedByMe: boolean;
  canDelete: boolean;
  own: boolean;
};

export type CommentPage = {
  comments: CommentView[];
  page: number;
  pages: number;
  total: number;
  canInteract: boolean;
};
