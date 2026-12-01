import 'server-only';
import { normalizeName } from '@/lib/profile';
import { getPool } from '@/prisma/db';

export class ProfileError extends Error {}

export async function saveMemberProfile(memberId: string, nickname: string, fullName: string) {
  const name = normalizeName(fullName);
  const displayName = normalizeName(nickname);

  if (!name || !displayName || name.length > 80 || displayName.length > 80) {
    throw new ProfileError('請填寫姓名及暱稱，各最多 80 字。');
  }
  const { rowCount } = await getPool().query(
    'UPDATE members SET nickname=$2,full_name=$3,updated_at=now() WHERE id=$1 AND active',
    [memberId, displayName, name],
  );

  if (!rowCount) throw new ProfileError('會員目前無法操作。');
}
