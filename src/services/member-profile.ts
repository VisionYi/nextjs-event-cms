import 'server-only';
import { normalizeName } from '@/lib/profile';
import { getDb } from '@/prisma/db';

export class ProfileError extends Error {}

export async function saveMemberProfile(memberId: string, nickname: string, fullName: string) {
  const name = normalizeName(fullName);
  const displayName = normalizeName(nickname);

  if (!name || !displayName || name.length > 80 || displayName.length > 80) {
    throw new ProfileError('請填寫姓名及暱稱，各最多 80 字。');
  }
  await getDb().transaction(async (tx) => {
    const member = await tx.orm.public.Members.where({ id: memberId, active: true }).select('id').forUpdate().first();

    if (!member) throw new ProfileError('會員目前無法操作。');
    await tx.orm.public.Members.where({ id: member.id }).update({
      nickname: displayName, fullName: name, updatedAt: new Date(),
    });
  });
}
