// 公開活動資料只在伺服器讀取，回傳經驗證的公開 DTO。
import 'server-only';
import { listAlbumUploads } from './event-photos';
import {
  albumPhotoKey,
  orderAlbumPhotos,
  storedPhotoAsset,
  type StoredEventPhoto,
} from '@/contracts/event-photos';
import { getDb } from '@/prisma/db';
import { eventDetailSchema, eventSummarySchema } from '@/contracts/events';
import { albumThumbnail } from '@/lib/local-cover';
import type { HomeAlbum, HomeVideo } from '@/lib/types';

export type PublicEventDetail = ReturnType<typeof eventDetailSchema.parse>;

export async function getEvent(
  slug: string,
): Promise<PublicEventDetail | null> {
  const row = await getDb()
    .orm.public.Events.include('eventDetails')
    .include('category')
    .where({ slug, published: true })
    .first();

  if (!row?.eventDetails) return null;
  const detail = row.eventDetails;
  const video = detail.video as Record<string, unknown>;

  const uploads = await listAlbumUploads(row.id);

  return eventDetailSchema.parse({
    id: row.id,
    slug: row.slug,
    code: row.code,
    title: row.title,
    date: row.eventDate,
    category: row.category.name,
    location: row.location,
    excerpt: row.excerpt,
    cover: row.cover,
    startTime: detail.startTime.slice(0, 5),
    endTime: detail.endTime.slice(0, 5),
    participantCount: detail.participantCount,
    photos: orderAlbumPhotos(uploads, detail.albumOrder).map(storedPhotoAsset),
    content: {
      article: { bodyHtml: detail.articleHtml },
      timeline: detail.timeline,
      location: detail.location,
      video: {
        ...video,
        ...(detail.youtubeId ? { youtubeId: detail.youtubeId } : {}),
      },
    },
  });
}

export async function getHomeContent() {
  const db = getDb();
  const { events, event_categories, event_details } = db.sql.public;
  const videosQuery = events
    .as('e')
    .innerJoin(event_categories.as('c'), (f, ops) =>
      ops.eq(f.e.category_id, f.c.id),
    )
    .innerJoin(event_details.as('d'), (f, ops) => ops.eq(f.e.id, f.d.event_id))
    .select((f, ops) => ({
      id: f.e.id,
      slug: f.e.slug,
      code: f.e.code,
      title: f.e.title,
      date: f.e.event_date,
      category: f.c.name,
      location: f.e.location,
      excerpt: f.e.excerpt,
      cover: f.e.cover,
      youtubeId: f.d.youtube_id,
      description: ops.raw`${f.d.video}->>'description'`.returns({
        codecId: 'pg/text@1',
        nullable: true,
      }),
      videoCover: ops.raw`${f.d.video}->'cover'`.returns({
        codecId: 'pg/jsonb@1',
        nullable: true,
      }),
    }))
    .where((f, ops) =>
      ops.and(
        ops.eq(f.e.published, true),
        ops.raw`${f.d.youtube_id} IS NOT NULL`.returns('pg/bool@1'),
      ),
    )
    .orderBy((f) => f.e.event_date, { direction: 'desc' })
    .orderBy((f, ops) => ops.raw`${f.e.id} COLLATE "C"`.returns('pg/text@1'), {
      direction: 'asc',
    })
    .limit(3);
  const [featured, videoRows, albumRows, [totals]] = await Promise.all([
    db.query(
      db.raw.sql`
      SELECT e.id, e.slug, e.code, e.title, e.event_date::text AS date, c.name AS category, e.location, e.excerpt, e.cover
      FROM events e JOIN event_categories c ON c.id=e.category_id WHERE e.published AND e.featured
        AND EXTRACT(YEAR FROM e.event_date) = (SELECT EXTRACT(YEAR FROM max(event_date)) FROM events WHERE published AND featured)
      ORDER BY e.event_date DESC,e.id COLLATE "C"
    `.returnsRow({
        id: 'pg/text@1',
        slug: 'pg/text@1',
        code: 'pg/text@1',
        title: 'pg/text@1',
        date: 'pg/text@1',
        category: 'pg/text@1',
        location: 'pg/text@1',
        excerpt: 'pg/text@1',
        cover: 'pg/jsonb@1',
      })
      .build(),
    ),
    db.query(videosQuery.build()),
    db.query(
      db.raw.sql`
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
      ORDER BY e.event_date DESC,e.id COLLATE "C"
    `.returnsRow({
        slug: 'pg/text@1',
        title: 'pg/text@1',
        date: 'pg/text@1',
        album_order: { codecId: 'pg/jsonb@1', nullable: true },
        uploads: 'pg/jsonb@1',
      })
      .build(),
    ),
    db.query(
      db.raw.sql`
      SELECT count(*)::int AS total, count(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM event_photos p WHERE p.event_id=e.id AND p.removed_at IS NULL
      ))::int AS albums
      FROM events e WHERE e.published
    `.returnsRow({ total: 'pg/int4@1', albums: 'pg/int4@1' }).build(),
    ),
  ]);
  const featuredEvents = featured.map((row) => eventSummarySchema.parse(row));
  const videos: HomeVideo[] = videoRows.map(
    ({ youtubeId, description, videoCover, ...fields }) => {
      const { id, title, date, cover } = eventSummarySchema.parse(fields);

      return {
        id,
        title,
        date,
        youtubeId: youtubeId!,
        cover:
          eventSummarySchema.shape.cover.safeParse(videoCover).data ?? cover,
        description: typeof description === 'string' ? description : '',
      };
    },
  );
  const albums: HomeAlbum[] = [];

  for (const { slug, title, date, album_order, uploads } of albumRows) {
    const featuredPhotos = orderAlbumPhotos(
      uploads as StoredEventPhoto[],
      album_order,
    ).map((entry) => {
      const { summary, src, alt, width, height } = storedPhotoAsset(entry);

      return {
        key: albumPhotoKey(entry),
        summary,
        image: { src: albumThumbnail(src), alt, width, height },
      };
    });

    if (featuredPhotos.length)
      albums.push({ slug, title, date, photos: featuredPhotos });
    if (albums.length === 4) break;
  }

  return {
    totalEvents: totals.total,
    featuredEvents,
    albums,
    albumCount: totals.albums,
    videos,
  };
}
