// /api/events 路由入口：GET 查已發布活動，POST 在本機保護通過後新增。
import { createEventSchema } from '@/contracts/events';
import { createEvent } from '@/server/events/mutations';
import { guardDevWrite } from '@/server/local-write-guard';
import { errorResponse, readJson, respondError } from '@/server/api-response';
import { getEvents } from '@/server/events/repository';
import { connection } from 'next/server';

// connection() 讓這段在收到請求後執行；no-store 避免 HTTP 回應被快取。
export async function GET() {
  await connection();
  try {
    return Response.json({ data: await getEvents() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

// 處理順序：本機權限 → 讀取 JSON → Zod 驗證 → 交易寫入 → 201 回應。
export async function POST(request: Request) {
  const denied = guardDevWrite(request);

  if (denied) return denied;
  try {
    return Response.json(
      { data: await createEvent(createEventSchema.parse(await readJson(request))) },
      { status: 201 },
    );
  } catch (error) {
    return respondError(error);
  }
}
