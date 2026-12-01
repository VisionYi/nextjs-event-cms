import { ROLES, ACTION_CODES } from '@/lib/constants';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { authorizeRole } from '@/services/auth';
import {
  createComment,
  deleteComment,
  setCommentLiked,
} from '@/services/comments';
import {
  createCommentAction,
  deleteCommentAction,
  setCommentLikedAction,
} from './comments';

vi.mock('server-only', () => ({}));
vi.mock('@/services/auth', () => ({ authorizeRole: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/services/comments', () => ({
  createComment: vi.fn(),
  deleteComment: vi.fn(),
  setCommentLiked: vi.fn(),
}));
beforeEach(() => vi.resetAllMocks());
describe('comment action boundary', () => {
  it.each([ACTION_CODES.unauthenticated, ACTION_CODES.forbidden, ACTION_CODES.profileRequired, ACTION_CODES.serviceUnavailable] as const)(
    'rejects %s before reaching services',
    async (code) => {
      vi.mocked(authorizeRole).mockResolvedValue({
        ok: false,
        code,
        message: '拒絕',
      });
      for (const result of await Promise.all([
        createCommentAction({ authorId: 'fake' }),
        deleteCommentAction({ role: ROLES.admin }),
        setCommentLikedAction({ liked: true }),
      ]))
        expect(result).toMatchObject({ ok: false, code });
      expect(createComment).not.toHaveBeenCalled();
      expect(deleteComment).not.toHaveBeenCalled();
      expect(setCommentLiked).not.toHaveBeenCalled();
    },
  );
  it('uses the authenticated member ID', async () => {
    vi.mocked(authorizeRole).mockResolvedValue({
      ok: true,
      actor: {
        id: 'trusted',
        email: 'a@example.test',
        role: ROLES.member,
        name: '會員',
        image: null,
        fullName: '測試姓名',
        nickname: '測試暱稱',
        googleName: 'Google 顯示名稱',
        profileComplete: true,
      },
    });
    expect(await createCommentAction({ body: 'hello' })).toMatchObject({
      ok: true,
    });
    expect(createComment).toHaveBeenCalledWith('trusted', { body: 'hello' });
  });
});
