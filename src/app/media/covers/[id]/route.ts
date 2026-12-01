import { connection } from 'next/server';
import { COVER_ROUTE, coverIdPattern } from '@/lib/local-cover';
import { ROLES } from '@/lib/constants';
import { getPool } from '@/prisma/db';
import { authorizeRole } from '@/services/auth';
import { readCover } from '@/services/local-covers';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const headers = { 'Cache-Control': 'private, no-store' };

  if (!coverIdPattern.test(id)) return new Response(null, { status: 404, headers });
  const { rows } = await getPool().query<{ published: boolean }>(
    "SELECT e.published AND (e.cover->>'src' = $1 OR d.youtube_id IS NOT NULL) AS published FROM events e LEFT JOIN event_details d ON d.event_id = e.id WHERE e.cover->>'src' = $1 OR d.video->'cover'->>'src' = $1 ORDER BY published DESC NULLS LAST LIMIT 1",
    [COVER_ROUTE + id],
  );

  if (!rows.length || (!rows[0].published && !(await authorizeRole(ROLES.admin)).ok)) {
    return new Response(null, { status: 404, headers });
  }
  const image = await readCover(id);

  if (!image) return new Response(null, { status: 404, headers });

  return new Response(new Uint8Array(image), {
    headers: { ...headers, 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff' },
  });
}
