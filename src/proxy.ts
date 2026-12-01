import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '@/prisma/db';
import { slugSchema } from '@/contracts/events';

// Check visibility before streaming begins so drafts return a real HTTP 404.
export async function proxy(request: NextRequest) {
  const slug = request.nextUrl.pathname.split('/')[2];
  const parsed = slugSchema.safeParse(slug);

  try {
    const event = parsed.success ? await getDb().orm.public.Events.where({ slug: parsed.data, published: true }).first() : null;

    if (event) return NextResponse.next();

    return NextResponse.rewrite(new URL('/activity-unavailable', request.url), {
      status: 404,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    // Preserve the public page's existing maintenance/error handling on DB failure.
    return NextResponse.next();
  }
}

export const config = { matcher: ['/events/:slug'] };
