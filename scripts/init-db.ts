// 本機初始化：contract 是資料表唯一來源；不重置資料，不保存 migration 歷史。
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { EVENTS, DETAIL } from './fixtures';
import { createEventSchema } from '@/contracts/events';
import { importBundle, loadBundle } from './activity-bundle';
import { configureTestEnvironment, localAdminConnection } from './local-db-config';

const testOnly = process.argv.includes('--test-only');

function prisma(args: string[], url?: string) {
  const result = spawnSync(process.execPath, ['./node_modules/prisma8-cli/dist/prisma.js', ...args], {
    env: { ...process.env, ...(url ? { SCHEMA_DATABASE_URL: url } : {}), DO_NOT_TRACK: '1' },
    encoding: 'utf8',
  });

  if (result.stdout) process.stdout.write(url ? result.stdout.replaceAll(url, '[redacted]') : result.stdout);
  if (result.stderr) process.stderr.write(url ? result.stderr.replaceAll(url, '[redacted]') : result.stderr);
  if (result.status !== 0) throw new Error('Schema initialization failed');
}

async function seedDemoAlbum(db: pg.Client) {
  const directory = resolve(process.env.EVENT_PHOTO_UPLOAD_DIR || '.local-media/event-photos');
  const demoPhotos = [
    ['d0a4ade4-eaef-4ce0-aacc-93e7447daff1', 'test', 'public/images/demo-landscape-2.jpg'],
    ['d0a4ade4-eaef-4ce0-aacc-93e7447daff2', '山谷遠景', 'public/images/demo-landscape-3.jpg'],
    ['d0a4ade4-eaef-4ce0-aacc-93e7447daff3', '山坡風景', 'public/images/demo-landscape-1.jpg'],
  ] as const;
  const category = 'demo-forest-album';

  await mkdir(directory, { recursive: true, mode: 0o700 });
  await db.query('INSERT INTO event_photo_categories (id,event_id,name) VALUES ($1,\'forest\',\'自然風景\')', [category]);
  for (const [id, summary, source] of demoPhotos) {
    const [large, thumbnail] = await Promise.all([
      sharp(source).webp().toBuffer(),
      sharp(source).resize({ width: 480 }).webp().toBuffer(),
    ]);

    for (const [filename, bytes] of [[id + '.webp', large], [id + '-thumb.webp', thumbnail]] as const) {
      const target = join(directory, filename);

      try {
        await writeFile(target, bytes, { flag: 'wx', mode: 0o600 });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || !(await readFile(target)).equals(bytes)) throw error;
      }
    }
    await db.query(
      'INSERT INTO event_photos (id,event_id,category_id,request_id,file_key,summary,width,height) VALUES ($1,\'forest\',$2,$1,$3,$4,960,540)',
      [id, category, id + '.webp', summary],
    );
  }
  const order = demoPhotos.map(([id]) => 'upload:' + id);

  await db.query('UPDATE event_details SET album_order=$1,featured_photo_keys=$2 WHERE event_id=\'forest\'', [
    JSON.stringify(order), JSON.stringify(order.slice(0, 2)),
  ]);
}

async function main() {
  if (testOnly) configureTestEnvironment();
  else if (process.env.APP_ENV !== 'local') throw new Error('Expected APP_ENV=local');

  const bundlePath = testOnly ? undefined : process.env.SEED_BUNDLE;
  const bundle = bundlePath ? await loadBundle(bundlePath) : undefined;
  const { PGUSER, PGPASSWORD: appPassword } = process.env;
  const options = localAdminConnection();
  const { database } = options;

  if (!PGUSER || !appPassword) throw new Error('Local database credentials missing');
  const appRole = pg.escapeIdentifier(PGUSER);
  const admin = new pg.Client({ ...options, database: 'postgres' });

  await admin.connect();
  try {
    const role = await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [PGUSER]);

    if (!role.rowCount) {
      const literal = pg.escapeLiteral(appPassword);

      await admin.query(`CREATE ROLE ${appRole} LOGIN PASSWORD ${literal} NOSUPERUSER NOCREATEDB NOCREATEROLE`);
      await admin.query(`ALTER ROLE ${appRole} SET statement_timeout='3s'`);
    }
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database]);

    if (!exists.rowCount) await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(database)} OWNER ${pg.escapeIdentifier(options.user)}`);
  } finally {
    await admin.end();
  }
  prisma(['contract', 'emit']);
  const url = new URL(`postgresql://${options.host}:${options.port}/${encodeURIComponent(database)}`);

  url.username = encodeURIComponent(options.user);
  url.password = encodeURIComponent(options.password);
  // 不自動同意刪欄位、改名、型別轉換或放寬權限；需要人工決策時即停止。
  prisma(['db', 'update', '--no-advance-ref', '--dry-run', '--no-interactive'], url.href);
  prisma(['db', 'update', '--no-advance-ref', '--no-interactive'], url.href);
  const owner = new pg.Client({ ...options, database });

  await owner.connect();
  try {
    await owner.query(`GRANT USAGE ON SCHEMA prisma TO ${appRole}; GRANT SELECT ON prisma.signatures TO ${appRole}`);
    await owner.query('INSERT INTO admin_locks(id) VALUES (\'cms\') ON CONFLICT DO NOTHING');
    await owner.query(`GRANT SELECT, UPDATE ON admin_locks TO ${appRole}; REVOKE ALL ON admin_audit_logs FROM ${appRole}; GRANT SELECT, INSERT ON admin_audit_logs TO ${appRole}`);
    await owner.query(`REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLES FROM ${appRole};
      GRANT USAGE ON SCHEMA public TO ${appRole};
      GRANT SELECT, INSERT, UPDATE, DELETE ON public.events, public.event_details, public.members, public.auth_users, public.auth_accounts, public.auth_sessions, public.auth_verifications TO ${appRole};
      GRANT SELECT, INSERT, UPDATE, DELETE ON public.comments, public.comment_likes TO ${appRole};
      GRANT SELECT, INSERT ON public.event_categories TO ${appRole};
      GRANT SELECT, INSERT ON public.event_photo_categories TO ${appRole};
      GRANT UPDATE (removed_at) ON public.event_photo_categories TO ${appRole};
      GRANT SELECT, INSERT, UPDATE ON public.event_photos TO ${appRole};`);
    if (bundle) await importBundle(owner, bundle);
  } finally {
    await owner.end();
  }
  if (bundle) return;
  const client = new pg.Client({ ...options, database, user: PGUSER, password: appPassword });

  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM admin_locks WHERE id=\'cms\' FOR UPDATE');
    const { rows: [state] } = await client.query('SELECT EXISTS (SELECT FROM events) AS seeded');

    if (state.seeded) {
      await client.query('COMMIT');
      console.log(`${database}: existing activity data preserved`);

      return;
    }
    for (const name of new Set(EVENTS.map(({ category }) => category))) {
      await client.query('INSERT INTO event_categories(id,name) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING', [randomUUID(), name]);
    }
    for (const { id, ...fixture } of EVENTS) {
      const event = createEventSchema.parse({ ...fixture, content: DETAIL });

      await client.query(
        'INSERT INTO events (id,slug,code,title,event_date,category_id,location,excerpt,published,cover,featured) VALUES ($1,$2,$3,$4,$5,(SELECT id FROM event_categories WHERE name=$6),$7,$8,$9,$10,$11)',
        [
          id,
          event.slug,
          event.code,
          event.title,
          event.date,
          event.category,
          event.location,
          event.excerpt,
          event.published,
          JSON.stringify(event.cover),
          !testOnly && id === 'forest',
        ],
      );
      await client.query(
        'INSERT INTO event_details (event_id,start_time,end_time,participant_count,article_author,article_html,timeline,location,video,youtube_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [
          id,
          event.startTime,
          event.endTime,
          event.participantCount,
          event.content.article.author,
          event.content.article.bodyHtml,
          JSON.stringify(event.content.timeline),
          JSON.stringify(event.content.location),
          JSON.stringify(event.content.video),
          null,
        ],
      );
    }
    if (!testOnly) await seedDemoAlbum(client);
    await client.query('COMMIT');
    console.log(`${database}: initialized without overwriting existing data`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error && !('severity' in error) ? error.message : '本機資料庫初始化失敗');
  process.exitCode = 1;
});
