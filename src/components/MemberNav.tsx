import { buttonStyles } from '@/components/ui/button';
import { ROLES, ROLE_NAMES } from '@/lib/constants';
import Link from 'next/link';
import MemberMenu from './MemberMenu';
import { getActor, InactiveMemberError } from '@/services/auth';
import { profileSetupPath, roleSchema } from '@/lib/member-policy';
import { LogoutButton, MemberAvatar } from './LoginButton';

export async function MemberNav() {
  let actor: Awaited<ReturnType<typeof getActor>> = null;
  let unavailable = false;

  try {
    actor = await getActor();
  } catch (error) {
    unavailable = !(error instanceof InactiveMemberError);
  }
  if (unavailable)
    return (
      <span className="member-status" role="status">
        登入狀態暫不可用，請重新整理
      </span>
    );
  if (!actor)
    return (
      <Link className={buttonStyles({ variant: 'outline', className: 'member-login' })} href="/login">
        登入
      </Link>
    );
  const role = roleSchema.safeParse(actor.role);

  if (!role.success) return <span role="status">會員權限異常</span>;

  return (
    <MemberMenu>
      <summary>
        <MemberAvatar image={actor.image} name={actor.name} />
        <span className="member-name">{actor.name}</span>
      </summary>
      <div className="member-menu">
        <strong>
          {actor.name}（{ROLE_NAMES[role.data]}）
        </strong>
        <div className="flex items-center gap-3 ">
          {actor.profileComplete ? <>
            <Link className="underline" href="/member/profile">會員後台</Link>
            {role.data !== ROLES.member && <Link className="underline" href="/admin/events">管理後台</Link>}
          </> : <Link className="underline" href={profileSetupPath()}>完成帳戶資料</Link>}
          <LogoutButton />
        </div>
      </div>
    </MemberMenu>
  );
}
