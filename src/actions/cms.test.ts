import { ROLES, ACTION_CODES } from '@/lib/constants';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { authorizeRole } from '@/services/auth';
import {
  addMemberAction,
  saveEventAction,
  setMemberRoleAction,
  setMemberActiveAction,
  setPublishedAction,
} from './cms';

vi.mock('@/services/auth', () => ({ authorizeRole: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
describe('CMS direct action boundaries', () => {
  it.each([ACTION_CODES.forbidden, ACTION_CODES.profileRequired, ACTION_CODES.unauthenticated, ACTION_CODES.serviceUnavailable] as const)(
    'rejects %s and forged identities before parsing',
    async (code) => {
      vi.mocked(authorizeRole).mockResolvedValue({
        ok: false,
        code,
        message: '拒絕',
      });
      for (const result of await Promise.all([
        saveEventAction('forest', {
          actorId: 'fake',
          role: ROLES.superAdmin,
          video: { url: 'https://youtu.be/dQw4w9WgXcQ', description: '' },
          timeline: [{ time: '09:00', title: '報到', description: '' }],
        }),
        addMemberAction({ email: 'fake@example.test', role: ROLES.superAdmin }),
        setMemberRoleAction('fake', ROLES.superAdmin),
        setMemberActiveAction('fake', true),
        setPublishedAction('forest', 'fake', true),
      ]))
        expect(result).toMatchObject({ ok: false, code });
    },
  );
  it('validates strict payloads after authorization', async () => {
    vi.mocked(authorizeRole).mockResolvedValue({
      ok: true,
      actor: {
        id: 'trusted',
        role: ROLES.superAdmin,
        email: 'a@example.test',
        name: 'Admin',
        image: null,
        fullName: '測試姓名',
        nickname: '測試暱稱',
        googleName: 'Google 顯示名稱',
        profileComplete: true,
      },
    });
    expect(
      await addMemberAction({ email: 'x@example.test', role: 'CUSTOM' }),
    ).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(
      await saveEventAction(
        'forest',
        { slug: 'changed', actorId: 'fake' },
        '2026-11-11T00:00:00.000Z',
      ),
    ).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });
});
