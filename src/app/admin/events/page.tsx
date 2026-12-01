import { DashboardContent } from '@/components/DashboardLoading';
import EventsPanel from '@/components/admin/EventsPanel';
import { emptyActivityFilters } from '@/lib/activity-list';
import { ROLES } from '@/lib/constants';
import { authorizeRole } from '@/services/auth';
import { activityCounts, adminActivityPage } from '@/services/activity-list';

export default function EventsPage() {
  return <DashboardContent inline><EventsContent /></DashboardContent>;
}

async function EventsContent() {
  const auth = await authorizeRole(ROLES.admin);

  if (!auth.ok) return <p role="alert">{auth.message}</p>;
  const filters = emptyActivityFilters;
  const now = new Date().toISOString();
  const [firstPage, counts] = await Promise.all([adminActivityPage(filters, now), activityCounts(filters, true, now)]);

  return <EventsPanel firstPage={firstPage} counts={counts} />;
}
