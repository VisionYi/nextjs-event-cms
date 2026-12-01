import Link from 'next/link';
import { CalendarDays, ChevronRight, MapPin, Users } from 'lucide-react';
import type { EventDetail } from '@/lib/types';
import { formatClock } from '@/lib/date';
import EventDate from '@/components/EventDate';
import ActivityImage from '@/components/ActivityImage';

export default function EventHero({ event, preview = false }: { event: Pick<EventDetail, 'title' | 'category' | 'cover' | 'code' | 'excerpt' | 'date' | 'startTime' | 'endTime' | 'location' | 'participantCount'>; preview?: boolean }) {
  return (
    <header className={preview ? 'event-hero event-hero--preview' : 'event-hero'}>
      {!preview && <div className="event-hero__navigation">
        <nav className="event-hero__breadcrumb" aria-label="麵包屑">
          <Link href="/">首頁</Link>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page">活動・{event.title}</span>
        </nav>
        <span className="event-hero__category">
          <span className="status-dot" />
          {event.category || '活動分類'}
        </span>
      </div>}
      <div className="event-hero__visual">
        <ActivityImage image={event.cover} className="event-hero__image" priority={!preview} />
        <div className="event-hero__copy">
          <p className="event-hero__code">活動代碼 #{event.code}</p>
          {preview ? <h3 className="event-hero__title">{event.title || '活動標題'}</h3> : <h1 className="event-hero__title">{event.title}</h1>}
          <p className="event-hero__subtitle">{event.excerpt}</p>
          <ul className="event-hero__meta">
            <li>
              <CalendarDays size={preview ? 8 : 16} aria-hidden="true" />
              <span>
                {event.date ? <EventDate date={event.date} showWeekday /> : '活動日期'}{' '}
                <time dateTime={`${event.date}T${event.startTime}`}>{event.date && event.startTime ? formatClock(event.date, event.startTime) : event.startTime}</time>
                {'–'}
                <time dateTime={`${event.date}T${event.endTime}`}>{event.date && event.endTime ? formatClock(event.date, event.endTime) : event.endTime}</time>
              </span>
            </li>
            <li>
              <MapPin size={preview ? 8 : 16} aria-hidden="true" />
              {preview ? (event.location || '活動地點') : <a target='_blank' className="text-white underline" href={`https://www.google.com/maps?hl=zh-TW&q=${event.location}`}>{event.location}</a>}
            </li>
            <li>
              <Users size={preview ? 8 : 16} aria-hidden="true" />
              {event.participantCount} 人共同參與
            </li>
          </ul>
        </div>
      </div>
    </header>
  );
}
