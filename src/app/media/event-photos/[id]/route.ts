import { connection } from 'next/server';
import { z } from 'zod';
import { ROLES } from '@/lib/constants';
import { authorizeRole } from '@/services/auth';
import { readEventPhoto } from '@/services/event-photos';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const headers = { 'Cache-Control': 'private, no-store' };

  if (!z.uuid().safeParse(id).success) {
    return new Response(null, { status: 404, headers });
  }
  try {
    const image = await readEventPhoto(id, new URL(request.url).searchParams.has('thumb'), async () => (await authorizeRole(ROLES.admin)).ok);

    if (!image) return new Response(null, { status: 404, headers });

    return new Response(new Uint8Array(image), {
      headers: { ...headers, 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch (error) {
    console.error('Unable to read event photo', error);

    return new Response(null, { status: 503, headers });
  }
}
