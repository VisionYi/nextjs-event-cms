import { errorResponse } from '@/server/api-response';
import { sanitizeArticleHtml } from '@/lib/article-html';
import { getEvent } from '@/server/events/repository';
import { connection } from 'next/server';

// params 是非同步取得的動態網址參數；先檢查格式，再查詢已發布活動。
export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await context.params;

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return Response.json(
      { error: { code: 'INVALID_SLUG', message: '活動網址格式不正確。' } },
      { status: 400 },
    );
  }
  try {
    const event = await getEvent(slug);

    if (!event)
      return Response.json(
        { error: { code: 'NOT_FOUND', message: '找不到活動。' } },
        { status: 404 },
      );

    // 在送出 HTML 前再次清理；前端呈現文章時也會再清理。
    event.content.article.bodyHtml = sanitizeArticleHtml(event.content.article.bodyHtml);

    return Response.json({ data: event }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
