// 本機示範寫入的保護，並非正式使用者登入或管理員授權。
import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { failure } from './api-response';

// 必須明確啟用、連到允許的本機 DB，並設定 token；任何條件不符就回 403。
export function guardDevWrite(request: Request): Response | null {
  if (
    process.env.ENABLE_LOCAL_API_WRITES !== 'true' ||
    !['event_api', 'event_api_test'].includes(process.env.PGDATABASE || '') ||
    !(
      (process.env.PGHOST === '127.0.0.1' && process.env.PGPORT === '5445') ||
      (process.env.PGHOST === 'postgres' && process.env.PGPORT === '5432')
    ) ||
    !process.env.LOCAL_API_TOKEN
  )
    return failure(403, 'DEV_DISABLED', '本機寫入功能未啟用。');
  // 從 Authorization: Bearer <token> 取值；不把 token 寫入 log 或回應。
  const received = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? '';
  const a = Buffer.from(received),
    b = Buffer.from(process.env.LOCAL_API_TOKEN);

  // 先確認長度相同，再用 timingSafeEqual 比較內容；驗證失敗回 401。
  if (a.length !== b.length || !timingSafeEqual(a, b))
    return failure(401, 'UNAUTHORIZED', '本機憑證不正確。');

  // null 代表通過，呼叫端可繼續處理寫入。
  return null;
}
