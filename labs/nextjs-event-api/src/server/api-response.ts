// HTTP 共用工具：統一錯誤格式、限制 JSON 本文大小，避免每個路由重複處理。
import { ZodError } from 'zod';

// 回傳固定的 { error: { code, message, details? } }，讓呼叫端能一致處理。
export function failure(status: number, code: string, message: string, details?: unknown) {
  return Response.json({ error: { code, message, ...(details ? { details } : {}) } }, { status });
}

// 將驗證、唯一限制與資料庫連線錯誤轉成 HTTP 狀態碼；未知錯誤不向外暴露內部內容。
export function errorResponse(error: unknown) {
  if (error instanceof ZodError)
    return failure(
      400,
      'VALIDATION_ERROR',
      '輸入資料不正確。',
      error.issues.map(({ path, message }) => ({ path, message })),
    );
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505')
    return failure(409, 'CONFLICT', '活動代碼已存在。');

  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';

  if (
    /^(08|53|57P01|57014|ECONN|ETIMEDOUT)/.test(code) ||
    (error instanceof Error && /timeout/i.test(error.message))
  )
    return failure(503, 'SERVICE_UNAVAILABLE', '服務暫時無法使用，請稍後再試。');

  return failure(500, 'INTERNAL_ERROR', '發生未預期錯誤，請稍後再試。');
}

// 只接受 JSON，逐塊讀取時限制最多 1 MiB；格式或大小不符時丟出 ApiInputError。
export async function readJson(request: Request) {
  if (!/^(application\/json)(?:\s*;|\s*$)/i.test(request.headers.get('content-type') ?? ''))
    throw new ApiInputError(415, 'UNSUPPORTED_MEDIA_TYPE', '請使用 JSON 格式。');
  const reader = request.body?.getReader();

  if (!reader) throw new ApiInputError(400, 'INVALID_JSON', 'JSON 格式不正確。');
  const chunks: Uint8Array[] = [];
  let size = 0;

  for (;;) {
    const { done, value } = await reader.read();

    if (done) break;
    size += value.byteLength;
    if (size > 1024 * 1024) {
      await reader.cancel();
      throw new ApiInputError(413, 'TOO_LARGE', '資料超過大小限制。');
    }
    chunks.push(value);
  }
  const raw = new TextDecoder().decode(Buffer.concat(chunks));

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new ApiInputError(400, 'INVALID_JSON', 'JSON 格式不正確。');
  }
}

// 自訂錯誤攜帶 HTTP 狀態與安全訊息；respondError 統一轉成回應。
export class ApiInputError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function respondError(error: unknown) {
  return error instanceof ApiInputError ? failure(error.status, error.code, error.message) : errorResponse(error);
}
