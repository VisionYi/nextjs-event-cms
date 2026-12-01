import { DashboardContent } from '@/components/DashboardLoading';
import { ROLES } from '@/lib/constants';
import { authorizeRole } from '@/services/auth';
import { countMembers, listMembers } from '@/services/members';
import MembersPanel from '@/components/admin/MembersPanel';
import { roleSchema } from '@/lib/member-policy';

type Props = { searchParams: Promise<{ q?: string; role?: string; status?: string }> };

export default function MembersPage(props: Props) {
  return <DashboardContent><MembersContent {...props} /></DashboardContent>;
}

async function MembersContent({ searchParams }: Props) {
  const auth = await authorizeRole(ROLES.superAdmin);

  if (!auth.ok) return <p role="alert">{auth.message}</p>;
  const { q, role, status } = await searchParams;
  const filters = {
    q: typeof q === 'string' ? q.trim().slice(0, 200) : '',
    role: roleSchema.safeParse(role).data ?? '',
    status: status === 'true' || status === 'false' ? status : '',
  };
  const [firstPage, counts] = await Promise.all([listMembers(filters), countMembers(filters)]);

  return <section>
    <h2 className="mb-4">會員管理</h2>
    <MembersPanel actorId={auth.actor.id} firstPage={firstPage} filters={filters} counts={counts} />
  </section>;
}
