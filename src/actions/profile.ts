'use server';

import { revalidatePath } from 'next/cache';
import { ROLES } from '@/lib/constants';
import { authorizeRole } from '@/services/auth';
import { saveMemberProfile, ProfileError } from '@/services/member-profile';

export type ProfileActionState = { message: string; ok?: boolean };

export async function profileAction(_: ProfileActionState, form: FormData): Promise<ProfileActionState> {
  const auth = await authorizeRole(ROLES.member, { allowIncompleteProfile: true });

  if (!auth.ok) return { message: auth.message };
  const fullName = form.get('fullname');
  const nickname = form.get('nickname');

  if (typeof fullName !== 'string' || typeof nickname !== 'string') return { message: '請檢查欄位格式。' };
  try {
    await saveMemberProfile(auth.actor.id, nickname, fullName);
    revalidatePath('/', 'layout');

    return { message: '會員資料已儲存。', ok: true };
  } catch (error) {
    if (error instanceof ProfileError) return { message: error.message };
    console.error('Member profile update failed');

    return { message: '操作失敗，請稍後重試。' };
  }
}
