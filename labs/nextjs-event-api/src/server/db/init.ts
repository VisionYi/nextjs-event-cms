// 本機初始化腳本：準備角色、開發／測試資料表與示範資料；不是正式 migration。
import pg from 'pg';
import { EVENTS, DETAIL } from './fixtures';

async function main() {
  const { Client } = pg;
  const ownerPassword = process.env.DB_OWNER_PASSWORD;
  const appPassword = process.env.DB_APP_PASSWORD;

  if (!ownerPassword || !appPassword) throw new Error('Missing database credentials in .env');
// owner 只供本機建庫與建表；網站執行時使用權限較小的 event_api_app。
  const options = { host: process.env.PGHOST || 'postgres', port: Number(process.env.PGPORT || 5432), user: 'event_api_owner', password: ownerPassword };
  const admin = new Client({ ...options, database: 'event_api' });

  await admin.connect();
  try {
    const role = await admin.query("SELECT 1 FROM pg_roles WHERE rolname = 'event_api_app'");

    // 角色已存在就沿用，不會因重跑初始化而改變現有密碼。
    if (!role.rowCount) {
      // CREATE ROLE 的密碼位置不能像一般資料值直接用 $1；單引號先依 SQL 規則轉義。
      const literal = appPassword.replaceAll("'", "''");

      await admin.query(
        `CREATE ROLE event_api_app LOGIN PASSWORD '${literal}' NOSUPERUSER NOCREATEDB NOCREATEROLE`,
      );
    }
    await admin.query("ALTER ROLE event_api_app SET statement_timeout = '3s'");
    const test = await admin.query("SELECT 1 FROM pg_database WHERE datname = 'event_api_test'");

    if (!test.rowCount) await admin.query('CREATE DATABASE event_api_test OWNER event_api_owner');
  } finally {
    await admin.end();
  }

  // 兩個資料庫各自建表：event_api 給網站使用，event_api_test 給整合測試使用。
  for (const database of ['event_api', 'event_api_test']) {
    const client = new Client({ ...options, database });

    await client.connect();
    try {
      // 主鍵識別資料，UNIQUE 防止 slug 重複；event_id 外鍵連接兩張表。
      // IF NOT EXISTS 只跳過已存在的表，不會替舊表補欄位；結構演進要靠 migration。
      // REVOKE／GRANT 限制 app 帳號的權限，讓它能查寫業務資料但不能建表。
      await client.query(`CREATE TABLE IF NOT EXISTS events (
      id text PRIMARY KEY, slug text NOT NULL UNIQUE, code text NOT NULL, title text NOT NULL,
      event_date date NOT NULL, category text NOT NULL, location text NOT NULL,
      excerpt text NOT NULL, published boolean NOT NULL, cover jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS event_details (
      event_id text PRIMARY KEY REFERENCES events(id), start_time time NOT NULL, end_time time NOT NULL,
      participant_count integer NOT NULL, story text NOT NULL, article_title text NOT NULL,
      article_author text NOT NULL, article_html text NOT NULL, photos jsonb NOT NULL,
      timeline jsonb NOT NULL, location jsonb NOT NULL, video jsonb NOT NULL, youtube_id text
    );
    REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    GRANT USAGE ON SCHEMA public TO event_api_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON events, event_details TO event_api_app;`);
      // Seed 使用假資料；ON CONFLICT DO NOTHING 保留已存在的列，不會覆寫編輯內容。
      // $1、$2 等是參數位置，值放在陣列中交給 pg，不直接拼接到 SQL。
      for (const event of EVENTS) {
        await client.query(
          'INSERT INTO events (id,slug,code,title,event_date,category,location,excerpt,published,cover) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING',
          [
            event.id,
            event.id,
            event.code,
            event.title,
            event.date,
            event.category,
            event.location,
            event.excerpt,
            event.published,
            JSON.stringify(event.cover),
          ],
        );
        await client.query(
          'INSERT INTO event_details (event_id,start_time,end_time,participant_count,story,article_title,article_author,article_html,photos,timeline,location,video,youtube_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT DO NOTHING',
          [
            event.id,
            event.startTime,
            event.endTime,
            event.participantCount,
            event.story,
            DETAIL.article.title,
            DETAIL.article.author,
            DETAIL.article.bodyHtml,
            JSON.stringify(event.photos),
            JSON.stringify(DETAIL.timeline),
            JSON.stringify(DETAIL.location),
            JSON.stringify(DETAIL.video),
            null,
          ],
        );
      }
      console.log(`${database}: initialized`);
    } finally {
      await client.end();
    }
  }
}

main().catch(() => {
  console.error('Route Handler lab initialization failed');
  process.exitCode = 1;
});
