import assert from 'node:assert/strict';
import { getPool, withTransaction } from '../db/pool';
import { getEvent, getEvents } from '../events/repository';

async function main() {
  if (
    process.env.PGDATABASE !== 'event_api_test' ||
    process.env.PGPORT !== '5432' ||
    process.env.PGHOST !== 'postgres'
  )
    throw new Error('Refusing to test outside the lab test database');
  const pool = getPool();

  try {
    const events = await getEvents();

    assert.equal(events.length, 2);
    assert.equal((await getEvent('forest'))?.date, '2026-10-03');
    assert.equal(await getEvent("forest' OR true --"), null);
    assert.equal(await getEvent('not-real'), null);
    assert.equal((await getEvent('forest'))?.content.video.youtubeId, undefined);
    assert.equal((await getEvent('forest'))?.startTime, '08:30');
    process.env.TZ = 'America/Los_Angeles';
    assert.equal((await getEvent('forest'))?.date, '2026-10-03');
    process.env.TZ = 'Asia/Taipei';
    assert.equal((await getEvent('forest'))?.date, '2026-10-03');
    await pool.query("UPDATE events SET published = false WHERE id = 'forest'");
    try {
      assert.equal(await getEvent('forest'), null);
    } finally {
      await pool.query("UPDATE events SET published = true WHERE id = 'forest'");
    }
    const visible = await pool.query<{ id: string }>('UPDATE events SET published = false WHERE published = true RETURNING id');

    try {
      assert.equal((await getEvents()).length, 0);
    } finally {
      await pool.query('UPDATE events SET published = true WHERE id = ANY($1)', [visible.rows.map(({ id }) => id)]);
    }
    const clients = await Promise.all(Array.from({ length: 5 }, () => pool.connect()));

    try {
      await assert.rejects(pool.connect(), /timeout/i);
    } finally {
      clients.forEach((client) => client.release());
    }

    await assert.rejects(pool.query('CREATE TABLE forbidden_p3 (id int)'), { code: '42501' });
    await assert.rejects(pool.query('DROP TABLE events'), { code: '42501' });
    await assert.rejects(
      withTransaction(async (client) => {
        await client.query("UPDATE events SET title = 'ROLLBACK_TEST' WHERE id = 'forest'");
        await client.query("INSERT INTO events SELECT * FROM events WHERE id = 'forest'");
      }),
      { code: '23505' },
    );
    assert.notEqual((await getEvent('forest'))?.title, 'ROLLBACK_TEST');
    const oldTitle = (await getEvent('forest'))!.title;

    await withTransaction(async (client) => {
      await client.query("UPDATE events SET title = $1 WHERE id = 'forest'", ['COMMIT_TEST']);
    });
    try {
      assert.equal((await getEvent('forest'))?.title, 'COMMIT_TEST');
    } finally {
      await pool.query("UPDATE events SET title = $1 WHERE id = 'forest'", [oldTitle]);
    }

    const started = Date.now();

    await assert.rejects(pool.query('SELECT pg_sleep(5)'), { code: '57014' });
    assert.ok(Date.now() - started < 5000, 'query exceeded 5 seconds');
    assert.equal((await pool.query('SELECT 1 AS n')).rows[0].n, 1);
    console.log(
      'Lab test database: 2 published events, parameterization, permissions, rollback, timeout and reuse passed',
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
