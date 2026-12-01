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

    return new NextResponse('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>找不到頁面｜天堂體系</title><body style="font-family:sans-serif;padding:10vh 8vw"><h1>找不到這個頁面</h1><p>活動尚未公開，或已經下架。</p><a href="/">回到首頁</a></body></html>', { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  } catch {
    // Preserve the public page's existing maintenance/error handling on DB failure.
    return NextResponse.next();
  }
}

export const config = { matcher: ['/events/:slug'] };
