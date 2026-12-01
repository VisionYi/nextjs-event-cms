// 資料庫連線與交易共用入口。server-only 防止這個模組被 Client Component 引用。
import 'server-only';
import { Pool, type PoolClient } from 'pg';

// 開發模式熱更新可能重新載入模組；放在 globalThis 可讓同一個 Node 程序重用 Pool。
const globalDb = globalThis as typeof globalThis & { memoirPool?: Pool };

// 延遲建立 Pool：build 不需要資料庫，第一次真正查詢時才讀取環境設定。
export function getPool(): Pool {
  if (!globalDb.memoirPool) {
    if (!process.env.PGPASSWORD || process.env.PGUSER !== 'event_api_app') throw new Error('Database runtime configuration missing');

// 限制連線數與等待時間：取連線最多 1 秒、閒置 30 秒、driver 查詢等待最多 4 秒。
    // PostgreSQL 端另設 3 秒 statement_timeout，負責實際取消執行中的 SQL。
    const pool = new Pool({
      max: 5,
      connectionTimeoutMillis: 1000,
      idleTimeoutMillis: 30000,
      query_timeout: 4000,
    });

// 閒置連線也可能斷線；監聽 Pool 背景錯誤，避免把帳密或連線字串寫進日誌。
    pool.on('error', () => console.error('Database idle connection error'));
    globalDb.memoirPool = pool;
  }

  return globalDb.memoirPool;
}

// 交易中的所有 SQL 必須使用同一條 client：成功提交，失敗回滾，最後歸還連線。
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  let discard = false;

  try {
    await client.query('BEGIN');
    const result = await fn(client);

    await client.query('COMMIT');

    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // 回滾失敗時連線狀態不可信，release(true) 會丟棄它。
      discard = true;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}
