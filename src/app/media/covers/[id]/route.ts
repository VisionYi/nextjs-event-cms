import { connection } from 'next/server';
import { COVER_ROUTE, coverIdPattern } from '@/lib/local-cover';
import { ROLES } from '@/lib/constants';
import { getDb } from '@/prisma/db';
import { authorizeRole } from '@/services/auth';
import { readCover } from '@/services/local-covers';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const headers = { 'Cache-Control': 'private, no-store' };

  if (!coverIdPattern.test(id)) return new Response(null, { status: 404, headers });
  const db = getDb();
  const source = COVER_ROUTE + id;
  const [cover] = await db.query(db.raw.sql`
    SELECT e.published AND (e.cover->>'src' = ${source} OR d.youtube_id IS NOT NULL) AS published
    FROM events e LEFT JOIN event_details d ON d.event_id=e.id
    WHERE e.cover->>'src' = ${source} OR d.video->'cover'->>'src' = ${source}
    ORDER BY published DESC NULLS LAST
    LIMIT 1
  `.returnsRow({ published: { codecId: 'pg/bool@1', nullable: true } }).build());

  if (!cover || (!cover.published && !(await authorizeRole(ROLES.admin)).ok)) {
    return new Response(null, { status: 404, headers });
  }
  const image = await readCover(id);

  if (!image) return new Response(null, { status: 404, headers });

  return new Response(new Uint8Array(image), {
    headers: { ...headers, 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff' },
  });
}
