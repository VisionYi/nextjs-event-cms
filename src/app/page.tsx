import { connection } from 'next/server';
import Link from 'next/link';
import { HandHeart, Images, Sparkles, Video, CalendarDays } from 'lucide-react';
import SectionHeading from '../components/SectionHeading';
import { HOME } from '../lib/data';
import type { HomeAlbum, HomeVideo } from '@/lib/types';
import ActivityImage from '../components/ActivityImage';
import HeroSection from '../components/HomeActivities';
import ActivitySection, {
  ActivitySectionLoading,
} from '../components/ActivitySection';
import { emptyActivityFilters } from '@/lib/activity-list';
import {
  activityCounts,
  publicActivityCategories,
  publicActivityPage,
} from '@/services/activity-list';
import FeaturedCarousel from '../components/FeaturedCarousel';
import VideoPlayer from '../components/VideoPlayer';
import { Suspense } from 'react';
import { formatDate } from '@/lib/date';
import { getHomeContent } from '@/services/events';

function AlbumSection({ albums }: { albums: HomeAlbum[] }) {
  if (!albums.length) return null;

  return (
    <section
      className="album-section"
      id="albums"
      aria-label={HOME.albums.eyebrow}
    >
      <div className="home-container">
        <SectionHeading content={HOME.albums} icon={Images} warm />
        <ul className="album-grid" data-count={albums.length}>
          {albums.map((album) => (
            <li className="album-grid__item" key={album.slug}>
              <div className="album-grid__media">
                <FeaturedCarousel
                  label={album.title}
                  slides={album.photos.map(({ key, image, summary }) => ({
                    key,
                    card: (
                      <Link
                        className="album-card"
                        href={`/events/${album.slug}#event-album`}
                      >
                        <ActivityImage
                          image={image}
                          className="album-card__image"
                        />
                        <div className="album-card__copy">
                          <h3 className="album-card__title">
                            <time
                              className="album-card__date"
                              dateTime={album.date}
                            >
                              {formatDate(album.date)}
                            </time>
                            {album.title}
                          </h3>
                          {summary && (
                            <p className="album-card__subtitle">{summary}</p>
                          )}
                        </div>
                      </Link>
                    ),
                  }))}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function VideoSection({ videos }: { videos: HomeVideo[] }) {
  if (!videos.length) return null;

  return (
    <section className="video-section" aria-label={HOME.videos.eyebrow}>
      <div className="home-container">
        <SectionHeading content={HOME.videos} icon={Video} />
        <ul className="video-grid">
          {videos.map((video) => (
            <li key={video.id}>
              <div className="video-card">
                <VideoPlayer
                  key={video.youtubeId}
                  title={`${video.title}精選影片`}
                  youtubeId={video.youtubeId}
                  cover={video.cover}
                />
                <div className="video-card__body">
                  <time
                    className="video-card__date inline-flex"
                    dateTime={video.date}
                  >
                    <CalendarDays size={14} aria-hidden="true" />
                    <span>{formatDate(video.date)}</span>
                  </time>
                  <h3 className="video-card__title">{video.title}</h3>
                  {video.description && (
                    <p className="video-card__description">
                      {video.description}
                    </p>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CommunityBanner() {
  return (
    <section className="community-section" aria-label="一起留下生命回憶">
      <div className="home-container">
        <div className="community-banner">
          <p className="community-banner__eyebrow">
            <HandHeart size={18} aria-hidden="true" />
            {HOME.banner.eyebrow}
          </p>
          <h2 className="community-banner__title">
            {HOME.banner.title}
            <br />
            {HOME.banner.highlight}
          </h2>
          <p className="community-banner__description">
            {HOME.banner.description}
          </p>
          <Sparkles
            className="community-banner__decoration"
            size={160}
            strokeWidth={0.7}
            aria-hidden="true"
          />
        </div>
      </div>
    </section>
  );
}

async function HomeExplore() {
  await connection();
  const filters = emptyActivityFilters;
  const now = new Date().toISOString();
  const data = await Promise.all([
    publicActivityPage(filters, now),
    activityCounts(filters, false, now),
    publicActivityCategories(),
  ]).catch(() => {
    console.error('Unable to load public activities');

    return null;
  });

  if (!data)
    return (
      <section id="activities" className="home-container">
        <p role="alert">活動載入失敗，請重新整理頁面。</p>
      </section>
    );
  const [firstPage, counts, categories] = data;

  return (
    <ActivitySection
      firstPage={firstPage}
      counts={counts}
      categories={categories}
    />
  );
}

type HomeContent = ReturnType<typeof getHomeContent>;

async function HomeHero({ content }: { content: HomeContent }) {
  const data = await content.catch(() => null);

  return (
    <HeroSection
      totalEvents={data?.totalEvents ?? 0}
      featuredEvents={data?.featuredEvents ?? []}
      albumCount={data?.albumCount ?? 0}
      hasFeaturedAlbums={Boolean(data?.albums.length)}
      videoCount={data?.videos.length ?? 0}
    />
  );
}

async function HomeMedia({ content }: { content: HomeContent }) {
  const data = await content.catch(() => null);

  if (!data)
    return (
      <p role="alert" className="home-container">
        精選內容載入失敗，請重新整理頁面。
      </p>
    );

  return (
    <>
      <AlbumSection albums={data.albums} />
      <VideoSection videos={data.videos} />
    </>
  );
}

async function loadHomeContent() {
  await connection();

  return getHomeContent();
}

export default function Page() {
  const content = loadHomeContent();

  return (
    <main>
      <Suspense fallback={<HeroSection />}>
        <HomeHero content={content} />
      </Suspense>
      <Suspense fallback={<ActivitySectionLoading />}>
        <HomeExplore />
      </Suspense>
      <Suspense fallback={null}>
        <HomeMedia content={content} />
        <CommunityBanner />
      </Suspense>
    </main>
  );
}
