// 公開活動資料只在伺服器讀取，回傳經驗證的公開 DTO。
import 'server-only';
import { listAlbumUploads } from './event-photos';
import { albumPhotoKey, orderAlbumPhotos, storedPhotoAsset, type StoredEventPhoto } from '@/contracts/event-photos';
import { getDb, getPool } from '@/prisma/db';
import { eventDetailSchema, eventSummarySchema } from '@/contracts/events';
import { albumThumbnail } from '@/lib/local-cover';
import type { EventSummary, HomeAlbum, HomeVideo } from '@/lib/types';

export type PublicEventDetail = ReturnType<typeof eventDetailSchema.parse>;

export async function getEvent(slug: string): Promise<PublicEventDetail | null> {
  const row = await getDb().orm.public.Events.include('eventDetails').include('category').where({ slug, published: true }).first();

  if (!row?.eventDetails) return null;
  const detail = row.eventDetails;
  const video = detail.video as Record<string, unknown>;

  const uploads = await listAlbumUploads(row.id);

  return eventDetailSchema.parse({
    id: row.id, slug: row.slug, code: row.code, title: row.title,
    date: row.eventDate, category: row.category.name, location: row.location,
    excerpt: row.excerpt, cover: row.cover,
    startTime: detail.startTime.slice(0, 5), endTime: detail.endTime.slice(0, 5),
    participantCount: detail.participantCount, photos: orderAlbumPhotos(uploads, detail.albumOrder).map(storedPhotoAsset),
    content: {
      article: { bodyHtml: detail.articleHtml },
      timeline: detail.timeline, location: detail.location,
      video: { ...video, ...(detail.youtubeId ? { youtubeId: detail.youtubeId } : {}) },
    },
  });
}

type EventRow = Omit<EventSummary, 'cover'> & { cover: unknown };

const summaryColumns = 'e.id, e.slug, e.code, e.title, e.event_date::text AS date, c.name AS category, e.location, e.excerpt, e.cover';
const newest = 'e.event_date DESC, e.id COLLATE "C"';
const hasPhotos = 'EXISTS (SELECT 1 FROM event_photos p WHERE p.event_id=e.id AND p.removed_at IS NULL)';

export async function getHomeContent() {
  const db = getPool();
  const [featured, videoRows, albumRows, totals] = await Promise.all([
    db.query<EventRow>(`
      SELECT ${summaryColumns} FROM events e JOIN event_categories c ON c.id=e.category_id WHERE e.published AND e.featured
        AND EXTRACT(YEAR FROM e.event_date) = (SELECT EXTRACT(YEAR FROM max(event_date)) FROM events WHERE published AND featured)
      ORDER BY ${newest}
    `),
    db.query<EventRow & { youtube_id: string; description: string | null; video_cover: unknown }>(`
      SELECT ${summaryColumns}, d.youtube_id, d.video->>'description' AS description, d.video->'cover' AS video_cover
      FROM events e JOIN event_categories c ON c.id=e.category_id JOIN event_details d ON d.event_id=e.id
      WHERE e.published AND d.youtube_id IS NOT NULL ORDER BY ${newest} LIMIT 3
    `),
    db.query<{slug: string; title: string; date: string; album_order: unknown; uploads: StoredEventPhoto[]}>(`
      SELECT e.slug,e.title,e.event_date::text AS date,d.album_order,
        COALESCE(u.photos,'[]'::jsonb) AS uploads
      FROM events e JOIN event_details d ON d.event_id=e.id
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object('id', p.id, 'summary', p.summary, 'width', p.width,
          'height', p.height, 'version', p.version, 'category', c.name) ORDER BY p.created_at, p.id COLLATE "C") AS photos
        FROM event_photos p JOIN event_photo_categories c ON c.event_id=p.event_id AND c.id=p.category_id
        WHERE p.event_id=e.id AND p.removed_at IS NULL AND d.featured_photo_keys ? ('upload:' || p.id)
      ) u ON true
      WHERE e.published AND jsonb_typeof(d.featured_photo_keys)='array' AND d.featured_photo_keys <> '[]'::jsonb
      ORDER BY ${newest}
    `),
    db.query<{ total: number; albums: number }>(`
      SELECT count(*)::int AS total, count(*) FILTER (WHERE ${hasPhotos})::int AS albums
      FROM events e WHERE e.published
    `),
  ]);
  const featuredEvents = featured.rows.map((row) => eventSummarySchema.parse(row));
  const videos: HomeVideo[] = videoRows.rows.map(({ youtube_id, description, video_cover, ...fields }) => {
    const { id, title, date, cover } = eventSummarySchema.parse(fields);

    return { id, title, date, cover: eventSummarySchema.shape.cover.safeParse(video_cover).data ?? cover, youtubeId: youtube_id, description: description ?? '' };
  });
  const albums: HomeAlbum[] = [];

  for (const { slug, title, date, album_order, uploads } of albumRows.rows) {
    const featuredPhotos = orderAlbumPhotos(uploads, album_order).map((entry) => {
      const { summary, src, alt, width, height } = storedPhotoAsset(entry);

      return { key: albumPhotoKey(entry), summary, image: { src: albumThumbnail(src), alt, width, height } };
    });

    if (featuredPhotos.length) albums.push({ slug, title, date, photos: featuredPhotos });
    if (albums.length === 4) break;
  }

  return { totalEvents: totals.rows[0].total, featuredEvents, albums, albumCount: totals.rows[0].albums, videos };
}
