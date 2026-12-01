import { DashboardContent } from '@/components/DashboardLoading';
import { ROLES } from '@/lib/constants';
import { cmsFields } from '@/contracts/cms';
import { notFound } from 'next/navigation';
import { authorizeRole } from '@/services/auth';
import { getDb } from '@/prisma/db';
import { listEventCategoryNames } from '@/services/event-categories';
import EventForm from '@/components/admin/EventForm';
import EventPhotos from '@/components/admin/EventPhotos';
import { listEventPhotos } from '@/services/event-photos';
import { createEventSchema } from '@/contracts/events';

type EditEventProps = {
  params: Promise<{ slug: string }>;
};

export default function EditEvent(props: EditEventProps) {
  return (
    <DashboardContent>
      <EditEventContent {...props} />
    </DashboardContent>
  );
}

async function EditEventContent({ params }: EditEventProps) {
  const auth = await authorizeRole(ROLES.admin);

  if (!auth.ok) return <p>{auth.message}</p>;
  const { slug } = await params;
  const row = await getDb()
    .orm.public.Events.include('eventDetails').include('category')
    .where({ slug })
    .first();

  if (!row?.eventDetails) notFound();
  const d = row.eventDetails;
  const data = createEventSchema.parse({
    slug,
    code: row.code,
    title: row.title,
    date: row.eventDate,
    category: row.category.name,
    location: row.location,
    excerpt: row.excerpt,
    published: row.published,
    cover: row.cover,
    startTime: d.startTime.slice(0, 5),
    endTime: d.endTime.slice(0, 5),
    participantCount: d.participantCount,
    content: {
      article: {
        author: d.articleAuthor,
        bodyHtml: d.articleHtml,
      },
      timeline: d.timeline,
      location: d.location,
      video: d.video,
    },
  });
  const fields = cmsFields.parse({
    ...Object.fromEntries(
      Object.entries(data).filter(
        ([key]) => !['content', 'published', 'slug', 'cover'].includes(key),
      ),
    ),
    article: data.content.article,
    timeline: data.content.timeline,
    video: {
      url: d.youtubeId ? `https://www.youtube.com/watch?v=${d.youtubeId}` : '',
      description: data.content.video.description,
    },
  });
  const [album, categories] = await Promise.all([listEventPhotos(row.id), listEventCategoryNames()]);

  return (
    <section>
      <EventForm
        key={slug}
        slug={slug}
        expected={row.updatedAt.toISOString()}
        published={row.published}
        categories={categories}
        initial={{ ...fields, cover: data.cover, videoCover: data.content.video.cover }}
        album={<EventPhotos slug={slug} initial={album}
          initialOrder={d.albumOrder} initialFeatured={d.featuredPhotoKeys} />}
      />
    </section>
  );
}
