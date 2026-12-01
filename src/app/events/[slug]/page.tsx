import FullScreenLoading from '@/components/FullScreenLoading';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getEvent, type PublicEventDetail } from '@/services/events';
import EventComments from '@/components/EventComments';
import { Clock3, Sprout } from 'lucide-react';
import { formatClock } from '@/lib/date';
import EventHero from '@/components/EventHero';
import PhotoGallery from '@/components/PhotoGallery';
import ArticleBody from '@/components/ArticleBody';
import VideoPlayer from '@/components/VideoPlayer';

function EventStory({ event }: { event: PublicEventDetail }) {
  const article = event.content.article;

  return (
    <article className="detail-card event-story" aria-label="活動專題紀實">
      <header className="event-story__header">
        <h2 className="event-story__eyebrow">
          <Sprout size={18} aria-hidden="true" />
          活動專題紀實・STORY
        </h2>
      </header>
      <ArticleBody html={article.bodyHtml} />
    </article>
  );
}

function EventTimeline({ event }: { event: PublicEventDetail }) {
  return (
    <section className="sidebar-card" aria-labelledby="timeline-title">
      <h2 className="sidebar-card__title" id="timeline-title">
        <Clock3 size={22} aria-hidden="true" />
        {event.date.slice(5).replace('-', '/')} 活動時間軸
      </h2>
      <p className="sidebar-card__intro">這一天，我們一起做了什麼？</p>
      <ol className="event-timeline">
        {event.content.timeline.map((item, index) => (
          <li className="event-timeline__item" key={`${item.time}-${index}`}>
            <time
              className="event-timeline__time"
              dateTime={`${event.date}T${item.time}`}
            >
              {formatClock(event.date, item.time)}
            </time>
            <h3 className="event-timeline__title">{item.title}</h3>
            {item.description && (
              <p className="event-timeline__description">{item.description}</p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ commentPage?: string }>;
}) {
  await connection();
  const { slug } = await params;
  const commentPage = Number((await searchParams).commentPage ?? 1);
  const event = await getEvent(slug);

  if (!event) notFound();

  const { video, timeline } = event.content;
  const hasSidebar = Boolean(timeline.length);
  const layout = [
    'event-detail__layout',
    !video.youtubeId && 'event-detail__layout--no-video',
    !hasSidebar && 'event-detail__layout--no-sidebar',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <main className="page event-detail">
      <EventHero event={event} />
      <div className={layout}>
        <EventStory event={event} />
        {hasSidebar && (
          <aside className="detail-sidebar" aria-label="活動資訊">
            {timeline.length > 0 && <EventTimeline event={event} />}
          </aside>
        )}
        {video.youtubeId && (
          <section
            className="detail-card detail-video"
            aria-label="活動精華影片"
          >
            <div className="detail-section-title">
              <h2>活動精華影片</h2>
            </div>
            <VideoPlayer
              key={video.youtubeId}
              title="活動精華影片"
              youtubeId={video.youtubeId}
              cover={video.cover ?? event.cover}
            />
            {video.description && (
              <p className="detail-video__description">{video.description}</p>
            )}
          </section>
        )}
        <PhotoGallery photos={event.photos} />
        <Suspense fallback={<section className="detail-card">載入留言中…</section>}>
          <EventComments eventId={event.id} slug={slug} page={commentPage} />
        </Suspense>
      </div>
    </main>
  );
}

export default function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ commentPage?: string }>;
}) {
  return (
    <Suspense fallback={<FullScreenLoading label="載入活動中…" />}>
      <Detail params={params} searchParams={searchParams} />
    </Suspense>
  );
}
