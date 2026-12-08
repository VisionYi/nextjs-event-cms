import assert from 'node:assert/strict';
import pg from 'pg';
import { getPool } from '@/prisma/db';
import { adminActivityPage, publicActivityPage } from '@/services/activity-list';
import { emptyActivityFilters } from '@/lib/activity-list';
import { getEvent, getHomeContent } from '@/services/events';

async function main() {
  if (
    process.env.PGDATABASE !== 'event_cms_test' ||
    process.env.PGPORT !== '5444' ||
    process.env.PGHOST !== '127.0.0.1'
  )
    throw new Error('Refusing to test outside P3 test database');
  const pool = getPool();

  try {
    const obsolete = await pool.query('SELECT column_name FROM information_schema.columns WHERE table_schema=\'public\' AND table_name=\'event_details\' AND column_name IN (\'story\',\'article_title\',\'photos\')');

    assert.equal(obsolete.rowCount, 0);
    const detail = await getEvent('forest');

    assert.ok(detail);
    assert.deepEqual(detail.photos, []);
    assert.equal(Object.hasOwn(detail, 'story'), false);
    assert.equal(Object.hasOwn(detail.content.article, 'title'), false);
    assert.equal(Object.hasOwn(detail.content.article, 'author'), false);
    const events = (await publicActivityPage(emptyActivityFilters, new Date().toISOString())).rows;

    assert.equal(events.length, 6);
    assert.equal((await getEvent('forest'))?.date, '2026-10-03');
    assert.equal(await getEvent('forest\' OR true --'), null);
    assert.equal(await getEvent('not-real'), null);
    assert.equal((await getEvent('forest'))?.content.video.youtubeId, undefined);
    assert.equal((await getEvent('forest'))?.startTime, '08:30');
    process.env.TZ = 'America/Los_Angeles';
    assert.equal((await getEvent('forest'))?.date, '2026-10-03');
    process.env.TZ = 'Asia/Taipei';
    assert.equal((await getEvent('forest'))?.date, '2026-10-03');
    const { rows: [exhibit] } = await pool.query<{ date: string }>(
      'SELECT event_date::text AS date FROM events WHERE id=$1', ['community-exhibit'],
    );

    await pool.query('UPDATE events SET event_date=(SELECT event_date FROM events WHERE id=$1) WHERE id=$2', ['seminar', 'community-exhibit']);
    try {
      const now = new Date().toISOString();
      const first = await publicActivityPage(emptyActivityFilters, now);

      assert.deepEqual(first.next, { value: '2026-05-16', id: 'community-exhibit' });
      assert.deepEqual((await publicActivityPage(emptyActivityFilters, now, first.next!)).rows.map(({ id }) => id), ['seminar']);
      assert.deepEqual((await adminActivityPage(emptyActivityFilters, now)).rows.slice(-2).map(({ id }) => id), ['community-exhibit', 'seminar']);
    } finally {
      await pool.query('UPDATE events SET event_date=$1 WHERE id=$2', [exhibit.date, 'community-exhibit']);
    }
    const original = await pool.query<{ id: string; published: boolean }>('SELECT id,published FROM events');
    const forestPublished = original.rows.find((row) => row.id === 'forest')!.published;

    await pool.query('UPDATE events SET published = false WHERE id = \'forest\'');
    try {
      assert.equal(await getEvent('forest'), null);
    } finally {
      await pool.query('UPDATE events SET published = $1 WHERE id = \'forest\'', [forestPublished]);
    }
    await pool.query('UPDATE events SET published = false');
    try {
      assert.equal((await getHomeContent()).totalEvents, 0);
    } finally {
      for (const row of original.rows) {
        await pool.query('UPDATE events SET published = $1 WHERE id = $2', [row.published, row.id]);
      }
    }
    const clients = await Promise.all(Array.from({ length: 5 }, () => pool.connect()));

    try {
      await assert.rejects(pool.connect(), /timeout/i);
    } finally {
      clients.forEach((client) => client.release());
    }

    await assert.rejects(pool.query('CREATE TABLE forbidden_p3 (id int)'), { code: '42501' });
    await assert.rejects(pool.query('DROP TABLE events'), { code: '42501' });
    const started = Date.now();

    await assert.rejects(pool.query('SELECT pg_sleep(5)'), { code: '57014' });
    assert.ok(Date.now() - started < 5000, 'query exceeded 5 seconds');
    assert.equal((await pool.query('SELECT 1 AS n')).rows[0].n, 1);
    const idle = await pool.connect();
    const pid = (await idle.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;

    idle.release();
    const terminator = new pg.Client();

    await terminator.connect();
    try {
      await terminator.query('SELECT pg_terminate_backend($1)', [pid]);
    } finally {
      await terminator.end();
    }
    // Allow pg to process the idle connection error before requesting another connection.
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal((await getHomeContent()).totalEvents, 7);
    console.log(
      'Test database: reads, permissions, timeout and idle connection recovery passed',
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
