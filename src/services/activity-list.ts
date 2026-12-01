import 'server-only';
import { getPool } from '@/prisma/db';
import { eventSummarySchema } from '@/contracts/events';
import { type ActivityFilters } from '@/lib/activity-list';
import { type ListCursor } from '@/lib/list-page';

const classified = `SELECT e.* FROM events e
  WHERE ($1::boolean OR e.published) AND ($2='' OR strpos(lower(CASE WHEN $1::boolean
    THEN concat_ws(' ',e.title,e.slug) ELSE concat_ws(' ',e.title,e.location,e.excerpt) END),lower($2))>0)
    AND ($3='' OR e.category_id=$3) AND ($4='' OR e.published::text=$4)
    AND (NOT $5::boolean OR e.featured)
    AND ($7::int IS NULL OR e.event_date BETWEEN
      (($6::timestamptz AT TIME ZONE 'Asia/Taipei')::date - make_interval(months => $7))
      AND ($6::timestamptz AT TIME ZONE 'Asia/Taipei')::date)`;

function scope(filters: ActivityFilters, admin: boolean, now: string) {
  return [admin, filters.query, filters.category, filters.published, filters.featured, now, filters.period ? Number(filters.period) : null];
}

async function rowsFor<T>(columns: string, filters: ActivityFilters, admin: boolean, now: string, after?: ListCursor) {
  const size = admin ? 20 : 6;
  const { rows } = await getPool().query<T & { id: string; date: string }>(`
    SELECT e.id, e.event_date::text AS date, ${columns}
    FROM (${classified}) e JOIN event_categories c ON c.id=e.category_id
    WHERE ($8::date IS NULL OR e.event_date < $8 OR (e.event_date=$8 AND e.id COLLATE "C" > $9::text))
    ORDER BY e.event_date DESC,e.id COLLATE "C" LIMIT $10
  `, [...scope(filters, admin, now), after?.value ?? null, after?.id ?? null, size + 1]);
  const last = rows[size - 1];

  return { rows: rows.slice(0, size), next: rows.length > size ? { value: last.date, id: last.id } : null };
}

export async function activityCounts(filters: ActivityFilters, admin: boolean, now: string) {
  const { rows: [counts] } = await getPool().query<{ matched: number; total: number }>(`
    SELECT count(*)::int AS matched,
      (SELECT count(*)::int FROM events WHERE $1::boolean OR published) AS total
    FROM (${classified}) e
  `, scope(filters, admin, now));

  return counts;
}

export async function publicActivityCategories() {
  const { rows } = await getPool().query<{ id: string; name: string }>(`
    SELECT c.id, c.name FROM event_categories c
    JOIN LATERAL (
      SELECT 1 FROM events e WHERE e.category_id=c.id AND e.published LIMIT 1
    ) visible ON true
    ORDER BY c.name, c.id
  `);

  return rows;
}

export async function publicActivityPage(filters: ActivityFilters, now: string, after?: ListCursor) {
  const page = await rowsFor<{ featured: boolean; photo_count: number; video_count: number }>(`
    e.slug,e.code,e.title,c.name AS category,e.location,e.excerpt,e.cover,e.featured,
    (SELECT count(*)::int FROM event_photos p WHERE p.event_id=e.id AND p.removed_at IS NULL) AS photo_count,
    EXISTS (SELECT 1 FROM event_details d WHERE d.event_id=e.id AND d.youtube_id IS NOT NULL)::int AS video_count
  `, filters, false, now, after);

  return {
    next: page.next,
    rows: page.rows.map(({ featured, photo_count, video_count, ...row }) => ({
      ...eventSummarySchema.parse(row), featured, photoCount: photo_count, videoCount: video_count,
    })),
  };
}

export async function adminActivityPage(filters: ActivityFilters, now: string, after?: ListCursor) {
  const page = await rowsFor<{ slug: string; title: string; category: string; published: boolean; featured: boolean; updated_at: Date }>(
    'e.slug,e.title,c.name AS category,e.published,e.featured,e.updated_at',
    filters, true, now, after,
  );

  return { next: page.next, rows: page.rows.map(({ updated_at, ...row }) => ({ ...row, version: updated_at.toISOString() })) };
}
