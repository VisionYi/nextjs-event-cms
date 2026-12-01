import { buttonStyles } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowRight, Compass, Images, Trees } from 'lucide-react';
import { HOME } from '@/lib/data';
import { DEFAULT_EVENT_COVER } from '@/lib/image-assets';
import type { EventSummary } from '@/lib/types';
import ActivityImage from './ActivityImage';
import FeaturedCarousel from './FeaturedCarousel';
import HomeSectionLink from './HomeSectionLink';

export default function HeroSection({
  totalEvents,
  featuredEvents = [],
  albumCount,
  hasFeaturedAlbums = false,
  videoCount,
}: {
  totalEvents?: number;
  featuredEvents?: EventSummary[];
  albumCount?: number;
  hasFeaturedAlbums?: boolean;
  videoCount?: number;
}) {
  const loading = totalEvents === undefined;
  const titleId = loading ? 'hero-title-loading' : 'hero-title';
  const stats = [
    { value: totalEvents, label: '場溫暖活動' },
    { value: albumCount, label: '本回憶相簿' },
    { value: videoCount, label: '部精選影片' },
  ];

  return (
    <section className="hero" aria-labelledby={titleId} aria-busy={loading}>
      <div className="hero__inner">
        <div className="hero__content">
          <p className="hero__eyebrow">
            <span className="status-dot" />
            {HOME.hero.eyebrow}
          </p>
          <h1 className="hero__title" id={titleId}>
            {HOME.hero.title}
            <br />
            <span>{HOME.hero.highlight}</span>
          </h1>
          <p className="hero__description">{HOME.hero.description}</p>
          <div className="hero__actions">
            <HomeSectionLink section="activities" className={buttonStyles({ variant: 'highlight', size: 'lg', rounded: true })}>
              <Compass size={18} aria-hidden="true" />
              探索活動紀錄
            </HomeSectionLink>
            {hasFeaturedAlbums && <HomeSectionLink section="albums" className={buttonStyles({ variant: 'secondary', size: 'lg', rounded: true })}>
              <Images size={18} aria-hidden="true" />
              瀏覽回憶相簿
            </HomeSectionLink>}
          </div>
          <dl className="activity-stats" aria-label="首頁展示資料統計">
            {stats.map((stat) => (
              <div className="activity-stats__item" key={stat.label}>
                <dt>{stat.label}</dt>
                <dd>{stat.value ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="hero__showcase">
          {featuredEvents.length > 0 ? <>
            <FeaturedCarousel label={HOME.hero.badge} slides={featuredEvents.map((event, index) => ({
              key: event.id,
              card: (
                <Link className="hero__visual" href={`/events/${event.slug}`} aria-label={event.title}>
                  <ActivityImage image={event.cover} className="hero__photo" priority={index === 0} />
                  <span className="hero__featured">
                    <span className="hero__featured-icon">
                      <Trees size={24} aria-hidden="true" />
                    </span>
                    <span className="hero__featured-copy">
                      <span className="hero__featured-label">{HOME.hero.featuredLabel}</span>
                      <strong>{event.title}</strong>
                      <span>{event.location}</span>
                    </span>
                    <ArrowRight size={20} className="shrink-0" aria-hidden="true" />
                  </span>
                </Link>
              ),
            }))} />
            <p className="hero__badge">
              <span className="status-dot" />
              {HOME.hero.badge}
            </p>
          </> : <div className="hero__visual hero__visual--placeholder" aria-hidden="true">
            {!loading && <ActivityImage image={DEFAULT_EVENT_COVER} className="hero__photo" priority />}
          </div>}
        </div>
      </div>
    </section>
  );
}
