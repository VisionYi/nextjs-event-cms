import { connection } from 'next/server';
import { DashboardContent } from '@/components/DashboardLoading';
import { redirect } from 'next/navigation';
import { authorizeRole } from '@/services/auth';
import { ACTION_CODES, ROLES } from '@/lib/constants';
import { safeReturnPath } from '@/lib/member-policy';
import { normalizeName } from '@/lib/profile';
import MemberProfileForm from '@/components/MemberProfileForm';

type ProfileProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function Profile({ searchParams }: ProfileProps) {
  await connection();
  const auth = await authorizeRole(ROLES.member, { allowIncompleteProfile: true });

  if (!auth.ok) {
    if (auth.code === ACTION_CODES.unauthenticated) redirect('/login?returnTo=/member/profile');

    return <p role="alert">{auth.message}</p>;
  }
  const params = await searchParams;
  const returnTo = safeReturnPath(params.returnTo);
  const needsSetup = !auth.actor.profileComplete;

  if (!needsSetup && params.setup === '1') redirect(returnTo);
  const suggestedNickname = normalizeName(auth.actor.googleName ?? '').slice(0, 80).trim();

  return <section className="profile-page member-profile">
    <h2>{needsSetup ? '完成帳戶資料' : '帳戶資料'}</h2>
    <p>{auth.actor.email}</p>
    <p>網站會顯示你的暱稱。參加活動時，請在 Google 表單填寫這裡設定的姓名。</p>
    <MemberProfileForm
      fullName={auth.actor.fullName ?? ''}
      nickname={auth.actor.nickname ?? suggestedNickname}
      returnTo={needsSetup ? returnTo : undefined}
    />
  </section>;
}

export default function Page(props: ProfileProps) {
  return <DashboardContent><Profile {...props} /></DashboardContent>;
}
