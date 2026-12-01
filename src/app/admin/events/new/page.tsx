import { DashboardContent } from '@/components/DashboardLoading';
import { ROLES } from '@/lib/constants';
import { formatMemberName } from '@/lib/member-policy';
import { authorizeRole } from '@/services/auth';
import { listEventCategoryNames } from '@/services/event-categories';
import { DEFAULT_EVENT_COVER } from '@/lib/image-assets';
import EventForm from '@/components/admin/EventForm';

async function NewEvent() {
  const auth = await authorizeRole(ROLES.admin);

  if (!auth.ok) return <p>{auth.message}</p>;
  const categories = await listEventCategoryNames();

  return (
    <section>
      <EventForm
        categories={categories}
        initial={{
          code: '',
          title: '',
          date: '',
          startTime: '09:00',
          endTime: '17:00',
          category: '',
          location: '',
          participantCount: 0,
          excerpt: '',
          cover: DEFAULT_EVENT_COVER,
          article: { author: formatMemberName(auth.actor.fullName, auth.actor.nickname) ?? '會員', bodyHtml: '' },
        }}
      />
    </section>
  );
}

export default function Page() {
  return <DashboardContent><NewEvent /></DashboardContent>;
}
