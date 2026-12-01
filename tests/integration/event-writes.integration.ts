import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { EVENTS, DETAIL } from '../../scripts/fixtures';
import { createEvent, patchEvent } from '@/services/event-writes';
import { getDb, getPool } from '@/prisma/db';

async function main() {
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') {
    throw new Error('Refusing non-isolated database');
  }
  const first = EVENTS[0];
  const slug = `p45-${randomBytes(8).toString('hex')}`;
  const payload = {
    slug, code: first.code, title: first.title, date: first.date, category: first.category,
    location: first.location, excerpt: first.excerpt, cover: first.cover,
    startTime: first.startTime, endTime: first.endTime, participantCount: first.participantCount,
    published: false,
    content: { ...DETAIL, location: { ...DETAIL.location, reminder: '' }, article: { ...DETAIL.article, bodyHtml: '<p>safe</p><script>bad()</script>' } },
  };
  let created = false;

  try {
    const result = await createEvent(payload);

    created = true;
    assert.equal(result.content.article.bodyHtml, '<p>safe</p>');
    assert.equal(result.date, first.date);
    await assert.rejects(createEvent(payload), (error: { sqlState?: string; cause?: { sqlState?: string } }) =>
      (error.sqlState ?? error.cause?.sqlState) === '23505',
    );
    await assert.rejects(patchEvent(slug, { startTime: '23:00' }));
    await assert.rejects(getDb().transaction(async (tx) => {
      await tx.orm.public.Events.where({ id: result.id }).update({ title: 'must roll back' });
      const detail = await tx.orm.public.EventDetails.where({ eventId: result.id }).first();

      assert.ok(detail);
      await tx.orm.public.EventDetails.create(detail);
    }), (error: { sqlState?: string; cause?: { sqlState?: string } }) =>
      (error.sqlState ?? error.cause?.sqlState) === '23505',
    );
    const beforePatch = await getPool().query('SELECT title FROM events WHERE slug=$1', [slug]);

    assert.equal(beforePatch.rows[0].title, payload.title);
    await Promise.all([patchEvent(slug, { title: 'parallel-title' }), patchEvent(slug, { excerpt: 'parallel-excerpt' })]);
    const rows = await getPool().query('SELECT title,excerpt FROM events WHERE slug=$1', [slug]);

    assert.equal(rows.rows[0].title, 'parallel-title');
    assert.equal(rows.rows[0].excerpt, 'parallel-excerpt');
    await assert.rejects(patchEvent(slug, { endTime: '00:00' }));
    const shifted = await patchEvent(slug, { date: '2027-02-05' });

    assert.equal(shifted?.date, '2027-02-05');
    await patchEvent(slug, { date: '2027-02-06' });
    const saved = await getDb().orm.public.Events.where({ slug }).first();

    assert.equal(saved?.eventDate, '2027-02-06');
    console.log('Prisma create, sanitization, parallel patches and rollback passed');
  } finally {
    if (created) {
      await getPool().query('DELETE FROM event_details WHERE event_id IN (SELECT id FROM events WHERE slug=$1)', [slug]);
      await getPool().query('DELETE FROM events WHERE slug=$1', [slug]);
    }
    await getPool().end();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
