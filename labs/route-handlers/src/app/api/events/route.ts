import { errorResponse } from '@/server/api-response';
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
