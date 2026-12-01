import 'server-only';
import { type ROLES, ACTION_CODES } from '@/lib/constants';
import { headers } from 'next/headers';
import { getAuth } from '@/lib/auth';
import { getDb } from '@/prisma/db';
import { hasRole } from '@/lib/member-policy';

export class InactiveMemberError extends Error {}

export async function getActor() { return getActorFromHeaders(await headers()); }

export async function getActorFromHeaders(requestHeaders: Headers) {
  const session = await getAuth().api.getSession({ headers: requestHeaders });

  if (!session) return null;
  const member = await getDb().orm.public.Members.where({ userId: session.user.id }).first();

  if (!member?.active) throw new InactiveMemberError();

  const nickname = member.nickname?.trim() || null;
  const fullName = member.fullName?.trim() || null;

  return {
    id: member.id, role: member.role, email: member.email, fullName, nickname,
    name: nickname ?? '會員', googleName: session.user.name, image: session.user.image,
    profileComplete: !!(nickname && fullName),
  };
}

export async function authorizeRole(required: ROLES, { allowIncompleteProfile = false } = {}) {
  try {
    const actor = await getActor();

    if (!actor) return { ok: false as const, code: ACTION_CODES.unauthenticated, message: '請先登入。' };
    if (!hasRole(actor.role, required)) return { ok: false as const, code: ACTION_CODES.forbidden, message: '沒有操作權限。' };

    if (!allowIncompleteProfile && !actor.profileComplete) {
      return { ok: false as const, code: ACTION_CODES.profileRequired, message: '請先填寫姓名和暱稱。' };
    }

    return { ok: true as const, actor };
  } catch (error) {
    if (error instanceof InactiveMemberError) {
      return { ok: false as const, code: ACTION_CODES.forbidden, message: '會員已停用或沒有操作權限。' };
    }

    console.error('Authorization unavailable');

    return { ok: false as const, code: ACTION_CODES.serviceUnavailable, message: '服務暫時無法使用。' };
  }
}
