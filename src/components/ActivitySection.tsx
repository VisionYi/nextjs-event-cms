'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button';
import {
  activityPeriods,
  emptyActivityFilters,
  type ActivityFilters,
  type ActivityPeriod,
} from '@/lib/activity-list';
import { useActivityResults } from '@/hooks/useActivityResults';
import {
  morePublicActivities,
  searchPublicActivities,
} from '@/actions/activity-list';
import { useAppendPage } from '@/hooks/useAppendPage';
import type { publicActivityPage } from '@/services/activity-list';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarDays,
  Camera,
  ChevronDown,
  MapPin,
  Search,
  Video,
} from 'lucide-react';
import SectionHeading from './SectionHeading';
import { HOME } from '../lib/data';
import EventDate from '@/components/EventDate';
import { useEventFilters } from '../hooks/useEventFilters';
import ActivityImage from './ActivityImage';
import ActivityEmptyState from './ActivityEmptyState';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { NativeSelect } from './ui/native-select';

type FilterProps = {
  filters: ActivityFilters;
  onChange: (patch: Partial<ActivityFilters>) => void;
  queryDraft: string;
  onCompositionStart: () => void;
  onCompositionEnd: (query: string) => void;
};

function FilterBar({
  filters,
  onChange,
  queryDraft,
  onCompositionStart,
  onCompositionEnd,
  count,
  matched,
  pending,
  failed,
  total,
  categories,
  initialLoading = false,
}: FilterProps & {
  count: number;
  matched: number;
  pending: boolean;
  failed: boolean;
  total: number;
  categories: { id: string; name: string }[];
  initialLoading?: boolean;
}) {
  return (
    <fieldset className="filter-bar" disabled={initialLoading}>
      <legend className="sr-only">尋找活動回憶</legend>
      <div
        className="filter-bar__fields"
        aria-hidden={initialLoading || undefined}
      >
        <label className="filter-bar__field filter-bar__field--search">
          <span className="sr-only">搜尋活動名稱或地點</span>
          <Search size={18} aria-hidden="true" />
          <Input
            className="filter-bar__control ps-9 pe-8"
            type="search"
            maxLength={200}
            placeholder="搜尋活動名稱、關鍵字或地點…"
            value={queryDraft}
            onChange={(event) => onChange({ query: event.currentTarget.value })}
            onCompositionStart={onCompositionStart}
            onCompositionEnd={(event) =>
              onCompositionEnd(event.currentTarget.value)
            }
          />
        </label>
        <label className="filter-bar__field">
          <span className="sr-only">活動時間</span>
          <NativeSelect
            className="filter-bar__control pe-8"
            value={filters.period}
            onChange={(event) =>
              onChange({
                period: event.currentTarget.value as ActivityPeriod | '',
              })
            }
          >
            <option value="">全部近期時間</option>
            {Object.entries(activityPeriods).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </NativeSelect>
          <ChevronDown
            className="filter-bar__chevron"
            size={14}
            aria-hidden="true"
          />
        </label>
      </div>
      <div
        className="filter-bar__categories"
        role="group"
        aria-label="活動分類"
        aria-hidden={initialLoading || undefined}
      >
        {[{ id: '', name: '全部' }, ...categories].map(({ id, name }) => (
          <Button
            variant="secondary"
            className="rounded-ui-pill"
            key={id}
            type="button"
            aria-pressed={filters.category === id}
            onClick={filters.category !== id ? () => onChange({ category: id }) : undefined}
          >
            {name}
          </Button>
        ))}
        <Button
          type="button"
          variant="warning"
          className="rounded-ui-pill"
          aria-pressed={filters.featured}
          onClick={() => onChange({ featured: !filters.featured })}
        >
          精選活動
        </Button>
      </div>
      <div className="filter-bar__summary">
        <p className="filter-bar__count" aria-live="polite">
          <span className="status-dot" />
          {pending ? (
            '活動載入中…'
          ) : failed ? (
            '活動載入失敗'
          ) : (
            <>
              顯示 {count} 場活動{count !== matched && `，符合 ${matched} 場`}
              ，共 {total} 場精彩紀錄
            </>
          )}
        </p>
      </div>
    </fieldset>
  );
}

type PublicPage = Awaited<ReturnType<typeof publicActivityPage>>;

function EventCard({ event }: { event: PublicPage['rows'][number] }) {
  const href = `/events/${event.slug}`;

  return (
    <div className="event-card">
      <Link prefetch={false} className="event-card__link" href={href}>
        <div className="event-card__cover">
          <ActivityImage image={event.cover} className="event-card__image" />
          <div className="event-card__badges">
            <div className="event-card__categories">
              <Badge
                size="compact"
                variant="primary"
                className="event-card__category max-w-full"
              >
                <span className="truncate">{event.category}</span>
              </Badge>
              {event.featured && (
                <Badge size="compact" variant="warning">
                  精選活動
                </Badge>
              )}
            </div>
          </div>
          {(event.photoCount > 0 || event.videoCount > 0) && (
            <ul className="event-card__media-counts" aria-label="活動媒體數量">
              {event.photoCount > 0 && (
                <li>
                  <Camera size={16} aria-hidden="true" />
                  <span>
                    <span className="sr-only">照片 </span>
                    {event.photoCount} 張
                  </span>
                </li>
              )}
              {event.videoCount > 0 && (
                <li>
                  <Video size={16} aria-hidden="true" />
                  <span>
                    <span className="sr-only">影片 </span>
                    {event.videoCount} 部
                  </span>
                </li>
              )}
            </ul>
          )}
        </div>
        <div className="event-card__body">
          <p className="event-card__meta">
            <span>
              <CalendarDays size={14} aria-hidden="true" />
              <span>
                <EventDate date={event.date} />
              </span>
            </span>
            <span>
              <MapPin size={14} aria-hidden="true" />
              {event.location}
            </span>
          </p>
          <h3 className="event-card__title">{event.title}</h3>
          <p className="event-card__description">{event.excerpt}</p>
        </div>
      </Link>
      <div className="event-card__footer">
          <Link
            prefetch={false}
            className={buttonStyles({ variant: 'ghost' })}
            href={href}
          >
            查看活動
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
      </div>
    </div>
  );
}

function ActivityCardPlaceholders() {
  return [0, 1, 2].map((item) => (
    <li className="activity-card-placeholder" key={item} aria-hidden="true">
      <div className="event-card__cover" />
      <div className="event-card__body">
        <span />
        <span />
      </div>
    </li>
  ));
}

const noop = () => {};

export function ActivitySectionLoading() {
  return (
    <section
      className="activity-section"
      id="activities"
      aria-label="活動探索"
      aria-busy="true"
    >
      <div className="home-container">
        <SectionHeading content={HOME.events} icon={CalendarDays} />
        <FilterBar
          filters={emptyActivityFilters}
          onChange={noop}
          queryDraft=""
          onCompositionStart={noop}
          onCompositionEnd={noop}
          count={0}
          matched={0}
          total={0}
          categories={[]}
          pending
          failed={false}
          initialLoading
        />
        <ul className="activity-list">
          <ActivityCardPlaceholders />
        </ul>
      </div>
    </section>
  );
}

export default function ActivitySection({
  firstPage,
  counts: initialCounts,
  categories,
}: {
  firstPage: PublicPage;
  counts: { matched: number; total: number };
  categories: { id: string; name: string }[];
}) {
  const [filters, setFilters] = useState(emptyActivityFilters);
  const controls = useEventFilters(filters, setFilters);
  const { first, counts, loading, failed, retry } = useActivityResults(
    firstPage,
    initialCounts,
    filters,
    searchPublicActivities,
  );
  const { rows, next, error, more, pending } = useAppendPage(first, (cursor) =>
    morePublicActivities(filters, cursor),
  );
  const ready = !loading && !failed;

  return (
    <section className="activity-section" id="activities" aria-label="活動探索">
      <div className="home-container">
        <SectionHeading content={HOME.events} icon={CalendarDays} />
        <FilterBar
          filters={filters}
          onChange={controls.change}
          queryDraft={controls.query}
          onCompositionStart={controls.onCompositionStart}
          onCompositionEnd={controls.onCompositionEnd}
          count={rows.length}
          matched={counts.matched}
          total={counts.total}
          pending={loading}
          failed={failed}
          categories={categories}
        />
        {ready && !rows.length && (
          <div className="mt-10">
            <ActivityEmptyState onClear={Object.values(filters).some(Boolean) ? controls.reset : undefined} />
          </div>
        )}
        {(loading || (ready && rows.length > 0)) && (
          <ul className="activity-list" aria-busy={loading || pending}>
            {loading && <ActivityCardPlaceholders />}
            {ready &&
              rows.map((event) => (
                <li key={event.slug}>
                  <EventCard event={event} />
                </li>
              ))}
          </ul>
        )}
        {error && <p role="alert">活動載入失敗，請重試。</p>}
        {failed && (
          <Button type="button" variant="outline" onClick={retry}>
            重試
          </Button>
        )}
        {ready && next && (
          <div className="activity-more">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              rounded
              disabled={loading || pending}
              onClick={more}
            >
              {pending ? '載入中…' : '載入更多活動'}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
