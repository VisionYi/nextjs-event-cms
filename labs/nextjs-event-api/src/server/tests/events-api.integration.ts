import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { EVENTS, DETAIL } from '../db/fixtures';

async function main() {
  if (
    process.env.PGDATABASE !== 'event_api_test' ||
    process.env.PGHOST !== 'postgres' ||
    process.env.PGPORT !== '5432'
  )
    throw new Error('Refusing non-test database');
  const token = randomBytes(32).toString('hex');
  const port = '3214';
  const child = spawn(process.execPath, ['.next/standalone/server.js'], {
    env: { ...process.env, HOSTNAME: '127.0.0.1', PORT: port, ENABLE_LOCAL_API_WRITES: 'true', LOCAL_API_TOKEN: token },
    stdio: 'ignore',
  });
  const base = `http://127.0.0.1:${port}`;
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
  const slug = `p4-test-${randomBytes(5).toString('hex')}`;
  const first = EVENTS[0];
  const payload = {
    slug,
    code: 'P4-TEST',
    title: first.title,
    date: first.date,
    category: first.category,
    location: first.location,
    excerpt: first.excerpt,
    cover: first.cover,
    startTime: first.startTime,
    endTime: first.endTime,
    participantCount: first.participantCount,
    story: first.story,
    photos: first.photos,
    content: {
      ...DETAIL,
      article: { ...DETAIL.article, bodyHtml: '<p>safe</p><script>alert(1)</script>' },
    },
    published: false,
  };
  let created = false;

  try {
    let ready = false;

    for (let i = 0; i < 100; i++) {
      try {
        const r = await fetch(base + '/api/events');

        if (r.status === 200) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ready, 'test server failed to start');
    assert.equal((await fetch(base + '/api/events')).status, 200);
    assert.equal((await fetch(base + '/api/dev/events', { method: 'POST' })).status, 404);
    assert.equal((await fetch(base + '/api/events/not-found')).status, 404);
    assert.equal((await fetch(base + '/api/events/Bad_slug')).status, 400);
    assert.equal((await fetch(base + '/api/events', { method: 'POST' })).status, 401);
    assert.equal(
      (
        await fetch(base + '/api/events', {
          method: 'POST',
          headers: { authorization: headers.authorization, 'content-type': 'text/plain' },
          body: 'x',
        })
      ).status,
      415,
    );
    assert.equal(
      (await fetch(base + '/api/events', { method: 'POST', headers, body: '{' })).status,
      400,
    );
    assert.equal(
      (
        await fetch(base + '/api/events', {
          method: 'POST',
          headers,
          body: JSON.stringify({ x: 'x'.repeat(1024 * 1024) }),
        })
      ).status,
      413,
    );
    const create = await fetch(base + '/api/events', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    assert.equal(create.status, 201, await create.clone().text());
    created = true;
    assert.equal(
      (
        await fetch(base + '/api/events', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        })
      ).status,
      409,
    );
    assert.equal((await fetch(base + '/api/events/' + slug)).status, 404);
    const patch = await fetch(base + '/api/events/' + slug, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ published: true, title: 'P4 API 測試' }),
    });

    assert.equal(patch.status, 200, await patch.clone().text());
    const pub = await fetch(base + '/api/events/' + slug);

    assert.equal(pub.status, 200);
    const published = (await pub.json()).data;

    assert.equal(published.title, 'P4 API 測試');
    assert.equal(published.content.article.bodyHtml, '<p>safe</p>');
    assert.equal((await fetch(base + '/api/events/' + slug, { method: 'POST' })).status, 405);
    const del = await fetch(base + '/api/events/' + slug, { method: 'DELETE', headers });

    assert.equal(del.status, 204);
    created = false;
    assert.equal((await fetch(base + '/api/events/' + slug)).status, 404);
    const owner = new pg.Client({
      host: 'postgres',
      port: 5432,
      database: 'event_api_test',
      user: 'event_api_owner',
      password: process.env.DB_OWNER_PASSWORD,
    });

    await owner.connect();
    const failSlug = `${slug}-rollback`;
    let constraintCreated = false;

    try {
      await owner.query(
        "ALTER TABLE event_details ADD CONSTRAINT p4_test_reject CHECK (article_title <> 'P4_FORCE_FAILURE')",
      );
      constraintCreated = true;
      const failing = {
        ...payload,
        slug: failSlug,
        content: {
          ...payload.content,
          article: { ...payload.content.article, title: 'P4_FORCE_FAILURE' },
        },
      };
      const failed = await fetch(base + '/api/events', {
        method: 'POST',
        headers,
        body: JSON.stringify(failing),
      });

      assert.equal(failed.status, 500);
      const check = await owner.query('SELECT count(*)::int as n FROM events WHERE slug=$1', [
        failSlug,
      ]);

      assert.equal(check.rows[0].n, 0);
    } finally {
      if (constraintCreated)
        await owner.query('ALTER TABLE event_details DROP CONSTRAINT p4_test_reject');
      await owner.end();
    }
    const disabled = spawn(process.execPath, ['.next/standalone/server.js'], {
      env: { ...process.env, HOSTNAME: '127.0.0.1', PORT: '3215', PGPORT: '1', ENABLE_LOCAL_API_WRITES: 'false' },
      stdio: 'ignore',
    });

    try {
      let status = 0;

      for (let i = 0; i < 100; i++) {
        try {
          status = (await fetch('http://127.0.0.1:3215/api/events')).status;
          if (status === 503) break;
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      assert.equal(status, 503);
      assert.equal(
        (await fetch('http://127.0.0.1:3215/api/events', { method: 'POST', headers })).status,
        403,
      );
    } finally {
      disabled.kill('SIGTERM');
    }
    console.log(
      'P4 HTTP test passed: GET, CRUD, 400/401/404/409/413/415/405, transaction and isolated test database',
    );
  } finally {
    if (created)
      await fetch(base + '/api/events/' + slug, { method: 'DELETE', headers }).catch(() => {});
    child.kill('SIGTERM');
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
