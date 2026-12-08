import 'server-only';
import { getDb } from '@/prisma/db';
import { eventSummarySchema } from '@/contracts/events';
import { type ActivityFilters } from '@/lib/activity-list';
import { type ListCursor } from '@/lib/list-page';

const publicPageSize = 6;
const adminPageSize = 20;

function filteredEvents(db: ReturnType<typeof getDb>, filters: ActivityFilters, admin: boolean, now: string) {
  return db.raw.sql`SELECT e.* FROM events e
    WHERE (${admin}::boolean OR e.published)
      AND (${filters.query}='' OR strpos(lower(CASE WHEN ${admin}::boolean
        THEN concat_ws(' ',e.title,e.slug) ELSE concat_ws(' ',e.title,e.location,e.excerpt) END),lower(${filters.query}))>0)
      AND (${filters.category}='' OR e.category_id=${filters.category})
      AND (${filters.published}='' OR e.published::text=${filters.published})
      AND (NOT ${filters.featured}::boolean OR e.featured)
      AND (NULLIF(${filters.period || ''}, '')::int IS NULL OR e.event_date BETWEEN
        ((${now}::timestamptz AT TIME ZONE 'Asia/Taipei')::date - make_interval(months => NULLIF(${filters.period || ''}, '')::int))
        AND (${now}::timestamptz AT TIME ZONE 'Asia/Taipei')::date)`
    .returnsRow({ id: 'pg/text@1' });
}

function pageQuery(db: ReturnType<typeof getDb>, filters: ActivityFilters, admin: boolean, now: string, after?: ListCursor) {
  return db.raw.sql`
    SELECT e.*, c.name AS category
    FROM (${filteredEvents(db, filters, admin, now)}) e JOIN event_categories c ON c.id=e.category_id
    WHERE (NULLIF(${after?.value ?? ''}, '')::date IS NULL
      OR e.event_date < NULLIF(${after?.value ?? ''}, '')::date
      OR (e.event_date=NULLIF(${after?.value ?? ''}, '')::date AND e.id COLLATE "C" > ${after?.id ?? ''}))
    ORDER BY e.event_date DESC,e.id COLLATE "C"
    LIMIT ${(admin ? adminPageSize : publicPageSize) + 1}`
    .returnsRow({ id: 'pg/text@1' });
}

function paginate<T extends { id: string; date: string }>(rows: T[], size: number) {
  const last = rows[size - 1];

  return { rows: rows.slice(0, size), next: rows.length > size ? { value: last.date, id: last.id } : null };
}

export async function activityCounts(filters: ActivityFilters, admin: boolean, now: string) {
  const db = getDb();
  const [counts] = await db.query(db.raw.sql`
    SELECT count(*)::int AS matched,
      (SELECT count(*)::int FROM events WHERE ${admin}::boolean OR published) AS total
    FROM (${filteredEvents(db, filters, admin, now)}) e
  `.returnsRow({ matched: 'pg/int4@1', total: 'pg/int4@1' }).build());

  return counts;
}

export async function publicActivityCategories() {
  return getDb().orm.public.EventCategories
    .where((category) => category.events.some((event) => event.published.eq(true)))
    .select('id', 'name')
    .orderBy([(c) => c.name.asc(), (c) => c.id.asc()])
    .all();
}

export async function publicActivityPage(filters: ActivityFilters, now: string, after?: ListCursor) {
  const db = getDb();
  const rows = await db.query(db.raw.sql`
    SELECT e.id, e.event_date::text AS date,e.slug,e.code,e.title,e.category,e.location,e.excerpt,e.cover,e.featured,
      (SELECT count(*)::int FROM event_photos p WHERE p.event_id=e.id AND p.removed_at IS NULL) AS photo_count,
      EXISTS (SELECT 1 FROM event_details d WHERE d.event_id=e.id AND d.youtube_id IS NOT NULL)::int AS video_count
    FROM (${pageQuery(db, filters, false, now, after)}) e
    ORDER BY e.event_date DESC,e.id COLLATE "C"
  `.returnsRow({
    id: 'pg/text@1', date: 'pg/text@1', slug: 'pg/text@1', code: 'pg/text@1', title: 'pg/text@1',
    category: 'pg/text@1', location: 'pg/text@1', excerpt: 'pg/text@1', cover: 'pg/jsonb@1',
    featured: 'pg/bool@1', photo_count: 'pg/int4@1', video_count: 'pg/int4@1',
  }).build());
  const page = paginate(rows, publicPageSize);

  return {
    next: page.next,
    rows: page.rows.map(({ featured, photo_count, video_count, ...row }) => ({
      ...eventSummarySchema.parse(row), featured, photoCount: photo_count, videoCount: video_count,
    })),
  };
}

export async function adminActivityPage(filters: ActivityFilters, now: string, after?: ListCursor) {
  const db = getDb();
  const rows = await db.query(db.raw.sql`
    SELECT e.id, e.event_date::text AS date,e.slug,e.title,e.category,e.published,e.featured,e.updated_at
    FROM (${pageQuery(db, filters, true, now, after)}) e
    ORDER BY e.event_date DESC,e.id COLLATE "C"
  `.returnsRow({
    id: 'pg/text@1', date: 'pg/text@1', slug: 'pg/text@1', title: 'pg/text@1', category: 'pg/text@1',
    published: 'pg/bool@1', featured: 'pg/bool@1', updated_at: 'pg/timestamptz-date@1',
  }).build());
  const page = paginate(rows, adminPageSize);

  return { next: page.next, rows: page.rows.map(({ updated_at, ...row }) => ({ ...row, version: updated_at.toISOString() })) };
}
