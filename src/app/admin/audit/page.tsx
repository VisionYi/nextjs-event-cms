import { DashboardContent } from '@/components/DashboardLoading';
import AuditLogPanel from '@/components/admin/AuditLogPanel';
import { ROLES } from '@/lib/constants';
import { auditLogPage } from '@/services/audit-log';
import { authorizeRole } from '@/services/auth';

export default function AuditPage() {
  return <DashboardContent inline><AuditContent /></DashboardContent>;
}

async function AuditContent() {
  const auth = await authorizeRole(ROLES.superAdmin);

  if (!auth.ok) return <p role="alert">{auth.message}</p>;

  return <AuditLogPanel initial={await auditLogPage(1)} />;
}
