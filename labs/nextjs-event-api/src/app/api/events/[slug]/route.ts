// 單一活動的動態路由：GET 公開讀取，PATCH／DELETE 受本機寫入保護。
import { patchEventSchema, slugSchema } from '@/contracts/events';
import { deleteEvent, patchEvent } from '@/server/events/mutations';
import { guardDevWrite } from '@/server/local-write-guard';
import { errorResponse, failure, readJson, respondError } from '@/server/api-response';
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

type Context = { params: Promise<{ slug: string }> };

// 驗證 slug 與局部更新內容；不存在回 404，成功回傳更新後資料。
export async function PATCH(request: Request, { params }: Context) {
  const denied = guardDevWrite(request);

  if (denied) return denied;
  try {
    const slug = slugSchema.parse((await params).slug);
    const result = await patchEvent(slug, patchEventSchema.parse(await readJson(request)));

    return result ? Response.json({ data: result }) : failure(404, 'NOT_FOUND', '找不到活動。');
  } catch (error) {
    return respondError(error);
  }
}

// 刪除成功用 204 表示沒有回應本文；找不到活動回 404。
export async function DELETE(request: Request, { params }: Context) {
  const denied = guardDevWrite(request);

  if (denied) return denied;
  try {
    const slug = slugSchema.parse((await params).slug);

    return (await deleteEvent(slug))
      ? new Response(null, { status: 204 })
      : failure(404, 'NOT_FOUND', '找不到活動。');
  } catch (error) {
    return respondError(error);
  }
}
