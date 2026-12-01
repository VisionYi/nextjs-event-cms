'use server';

import { ROLES, ACTION_CODES } from '@/lib/constants';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { authorizeRole } from '@/services/auth';
import { CmsError } from '@/services/cms';
import {
  createComment,
  deleteComment,
  setCommentLiked,
} from '@/services/comments';

async function perform(work: (id: string) => Promise<unknown>) {
  const auth = await authorizeRole(ROLES.member);

  if (!auth.ok) return auth;
  try {
    await work(auth.actor.id);
    revalidatePath('/events/[slug]', 'page');

    return { ok: true as const };
  } catch (error) {
    if (error instanceof z.ZodError)
      return {
        ok: false as const,
        code: ACTION_CODES.invalidInput,
        message: error.issues.map((i) => i.message).join('；'),
      };
    if (error instanceof CmsError)
      return { ok: false as const, code: error.code, message: error.message };
    console.error('Comment operation failed');

    return {
      ok: false as const,
      code: ACTION_CODES.serviceUnavailable,
      message: '留言服務暫時無法使用，請稍後重試。',
    };
  }
}

export async function createCommentAction(input: unknown) {
  return perform((id) => createComment(id, input));
}

export async function deleteCommentAction(input: unknown) {
  return perform((id) => deleteComment(id, input));
}

export async function setCommentLikedAction(input: unknown) {
  return perform((id) => setCommentLiked(id, input));
}
