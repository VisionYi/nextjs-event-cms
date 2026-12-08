import { ROLES } from '../../src/lib/constants';
import assert from 'node:assert/strict';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_EVENT_COVER, IMAGE_ASSETS } from '@/lib/image-assets';
import { createEvent } from '@/services/event-writes';
import { getPool, getDb } from '@/prisma/db';
import {
  addCmsMember,
  changeCmsMember,
  saveCmsEvent,
  publishCmsEvent,
  cmsTransaction,
} from '@/services/cms';

async function main() {
  if (
    process.env.PGHOST !== '127.0.0.1' ||
    process.env.PGPORT !== '5444' ||
    process.env.PGDATABASE !== 'event_cms_test'
  )
    throw Error('Refusing non-test database');
  const coverDir = await mkdtemp(join(tmpdir(), 'memoir-cover-integration-'));

  process.env.COVER_UPLOAD_DIR = coverDir;
  const p = getPool();
  const prefix = `p6-${randomUUID()}`;
  const a = prefix + 'a',
    b = prefix + 'b';

  await p.query(
    'INSERT INTO members(id,email,role,active,full_name,nickname) VALUES($1,$2,$3,true,\'管理員姓名\',\'管理員暱稱\')',
    [a, a + '@example.test', ROLES.superAdmin],
  );
  const category = '桌遊愛好 ' + prefix;
  const sibling = prefix + '-b';
  const rollbackCategory = category + ' 未提交';
  const input = {
    code: 'P6',
    title: '測試活動',
    date: '2026-11-11',
    startTime: '09:00',
    endTime: '17:00',
    category,
    location: '本機',
    participantCount: 0,
    excerpt: '摘要',
    video: { url: 'https://youtu.be/dQw4w9WgXcQ', description: '影片摘要' },
    timeline: [
      { time: '13:00', title: '下午', description: '' },
      { time: '09:00', title: '報到', description: '集合' },
    ],
    article: {
      author: '測試',
      bodyHtml: '<p>safe</p><script>bad()</script>',
    },
  };

  try {
    await addCmsMember(a, b + '@example.test', ROLES.member);
    const member = (
      await p.query('SELECT * FROM members WHERE email=$1', [
        b + '@example.test',
      ])
    ).rows[0];

    await assert.rejects(
      addCmsMember(a, ' ' + b.toUpperCase() + '@EXAMPLE.TEST ', ROLES.admin),
    );
    await assert.rejects(saveCmsEvent(member.id, input, prefix));
    const second = (await p.query('SELECT id FROM members WHERE email=$1', [b + '@example.test'])).rows[0].id;

    await changeCmsMember(a, second, { role: ROLES.admin });
    await p.query('UPDATE members SET full_name=$1,nickname=$2 WHERE id=$3', ['第二管理員', '副手', second]);
    await Promise.all([
      saveCmsEvent(a, input, prefix),
      saveCmsEvent(second, { ...input, category: ` ${category} ` }, sibling),
    ]);
    const categories = await p.query('SELECT c.name, count(*)::int AS uses FROM event_categories c JOIN events e ON e.category_id=c.id WHERE e.slug=ANY($1) GROUP BY c.id', [[prefix, sibling]]);

    assert.deepEqual(categories.rows, [{ name: category, uses: 2 }]);
    await assert.rejects(cmsTransaction(a, ROLES.admin, async (tx) => {
      const row = await tx.orm.public.EventCategories.where({ name: category }).first();

      assert.ok(row);
      await createEvent({
        slug: prefix + '-rollback', title: input.title, code: 'rollback', date: input.date, category: rollbackCategory,
        cover: DEFAULT_EVENT_COVER, location: input.location, excerpt: input.excerpt, published: false,
        startTime: input.startTime, endTime: input.endTime, participantCount: 0,
        content: { article: input.article, timeline: [], location: { title: '', address: '', reminder: '' },
          video: { image: DEFAULT_EVENT_COVER, description: '' } },
      }, tx);
      throw Error('category rollback');
    }), /category rollback/);
    assert.equal((await p.query('SELECT id FROM event_categories WHERE name=$1', [rollbackCategory])).rowCount, 0);
    let row = (await p.query('SELECT * FROM events WHERE slug=$1', [prefix]))
      .rows[0];
    const version = row.updated_at.toISOString();

    assert.equal(row.published, false);
    assert.equal(row.code, prefix);
    const readAuthor = async () => (await p.query('SELECT article_author FROM event_details WHERE event_id=$1', [row.id])).rows[0].article_author;

    assert.equal(await readAuthor(), '管理員姓名（管理員暱稱）');
    await assert.rejects(saveCmsEvent(a, input, prefix), /這個活動代碼已經使用/);
    assert.equal(
      (
        await p.query(
          'SELECT article_html FROM event_details WHERE event_id=$1',
          [row.id],
        )
      ).rows[0].article_html,
      '<p>safe</p>',
    );
    const results = await Promise.allSettled([
      saveCmsEvent(a, { ...input, title: 'A' }, prefix, version),
      saveCmsEvent(a, { ...input, title: 'B' }, prefix, version),
    ]);

    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    row = (await p.query('SELECT * FROM events WHERE slug=$1', [prefix]))
      .rows[0];
    await publishCmsEvent(a, prefix, row.updated_at.toISOString(), true);
    assert.equal(await readAuthor(), '管理員姓名（管理員暱稱）');
    const readMedia = async () => (await p.query(
      'SELECT youtube_id, video, timeline, article_html, location FROM event_details WHERE event_id=$1',
      [row.id],
    )).rows[0];
    const readVersion = async () => (await p.query(
      'SELECT updated_at FROM events WHERE id=$1', [row.id],
    )).rows[0].updated_at.toISOString();
    const originalCover = IMAGE_ASSETS[1];
    const file = new File([new Uint8Array(await readFile('public/images/demo-landscape-2.jpg'))], 'cover.jpg');

    assert.deepEqual(row.cover, DEFAULT_EVENT_COVER);
    await p.query('UPDATE events SET cover=$1 WHERE id=$2', [JSON.stringify(originalCover), row.id]);
    assert.deepEqual((await saveCmsEvent(a, input, prefix, await readVersion())).cover, originalCover);
    await assert.rejects(saveCmsEvent(a, input, prefix, version, file));
    await assert.rejects(saveCmsEvent(a, input, prefix, await readVersion(),
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.jpg')), /5 MiB/);
    assert.deepEqual(await readdir(coverDir), []);
    const originalMedia = await readMedia();

    assert.equal(originalMedia.youtube_id, 'dQw4w9WgXcQ');
    assert.deepEqual(originalMedia.timeline.map((item: { title: string }) => item.title), ['報到', '下午']);
    await saveCmsEvent(a, { ...input, video: undefined, timeline: undefined }, prefix, await readVersion());
    assert.deepEqual(await readMedia(), originalMedia);
    const mediaVersion = await readVersion();
    const auditCount = async () => (await p.query(
      'SELECT count(*) FROM admin_audit_logs WHERE target_id=$1', [row.id],
    )).rows[0].count;
    const previousCount = await auditCount();

    await saveCmsEvent(a, input, prefix, mediaVersion);
    assert.equal(await auditCount(), previousCount);
    assert.equal(await readVersion(), mediaVersion);
    const cleared = { ...input, video: { url: '', description: '影片摘要' }, timeline: [] };
    const owner = new pg.Client({
      host: '127.0.0.1', port: 5444, database: 'event_cms_test',
      user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD,
    });

    await owner.connect();
    try {
      await owner.query('REVOKE INSERT ON admin_audit_logs FROM memoir_app');
      try {
        await assert.rejects(saveCmsEvent(a, cleared, prefix, mediaVersion, file, file));
        assert.deepEqual(await readdir(coverDir), []);
        assert.deepEqual((await p.query('SELECT cover FROM events WHERE id=$1', [row.id])).rows[0].cover, originalCover);
        assert.deepEqual(await readMedia(), originalMedia);
        assert.equal(await readVersion(), mediaVersion);
      } finally {
        await owner.query('GRANT INSERT ON admin_audit_logs TO memoir_app');
      }
    } finally {
      await owner.end();
    }
    await saveCmsEvent(a, cleared, prefix, mediaVersion);
    assert.deepEqual(await readMedia(), {
      ...originalMedia, youtube_id: null, timeline: [],
    });
    const log = (await p.query(
      'SELECT summary FROM admin_audit_logs WHERE target_id=$1 AND summary ? \'timeline\'',
      [row.id],
    )).rows[0].summary;

    assert.deepEqual(log, {
      timeline: { beforeCount: 2, afterCount: 0 }, video: ['youtubeId'],
    });
    await assert.rejects(saveCmsEvent(a, input, prefix, mediaVersion));

    await changeCmsMember(a, member.id, { role: ROLES.admin });
    await changeCmsMember(a, member.id, { active: false });
    await assert.rejects(saveCmsEvent(member.id, input, prefix + 'x'));
    const before = (
      await p.query('SELECT count(*) FROM admin_audit_logs WHERE actor_id=$1', [
        a,
      ])
    ).rows[0].count;

    await assert.rejects(
      cmsTransaction(a, ROLES.superAdmin, async (tx) => {
        await tx.orm.public.Members.where({ id: member.id }).update({
          active: true,
        });
        await tx.orm.public.AdminAuditLogs.create({
          id: randomUUID(),
          actorId: a,
          action: 'ROLLBACK',
          targetType: 'member',
          targetId: member.id,
          summary: {},
        });
        throw Error('rollback');
      }),
    );
    assert.equal(
      (await p.query('SELECT active FROM members WHERE id=$1', [member.id]))
        .rows[0].active,
      false,
    );
    assert.equal(
      (
        await p.query(
          'SELECT count(*) FROM admin_audit_logs WHERE actor_id=$1',
          [a],
        )
      ).rows[0].count,
      before,
    );
    await assert.rejects(
      p.query('UPDATE admin_audit_logs SET action=$1 WHERE actor_id=$2', [
        'forged',
        a,
      ]),
    );
    await assert.rejects(
      p.query('DELETE FROM admin_audit_logs WHERE actor_id=$1', [a]),
    );
    // Isolate the last-super-admin scenario by disabling other test super admins, restoring them afterwards.
    const others = (
      await p.query(
        'SELECT id FROM members WHERE role=\'SUPER_ADMIN\' AND active=true AND id<>$1',
        [a],
      )
    ).rows.map((r) => r.id);

    try {
      await p.query(
        'UPDATE members SET active=false WHERE id=ANY($1::text[])',
        [others],
      );
      await assert.rejects(changeCmsMember(a, a, { active: false }));
      await assert.rejects(changeCmsMember(a, a, { role: ROLES.admin }));
      await changeCmsMember(a, member.id, { active: true });
      await changeCmsMember(a, member.id, { role: ROLES.superAdmin });
      const r = await Promise.allSettled([
        changeCmsMember(a, a, { active: false }),
        changeCmsMember(member.id, member.id, { active: false }),
      ]);

      assert.equal(r.filter((v) => v.status === 'fulfilled').length, 1);
    } finally {
      await p.query('UPDATE members SET active=true WHERE id=ANY($1::text[])', [
        others,
      ]);
    }
    assert.ok(
      (await getDb().orm.public.AdminAuditLogs.where({ actorId: a }).all())
        .length >= 6,
    );
    console.log(
      'CMS: normalized duplicate, role denial, clean HTML, stale conflict, publication, suspension, audit rollback, append-only grants and concurrent last-admin passed',
    );
  } finally {
    await p.query(
      'DELETE FROM event_details WHERE event_id IN(SELECT id FROM events WHERE slug=ANY($1))',
      [[prefix, sibling]],
    );
    await p.query('DELETE FROM events WHERE slug=ANY($1)', [[prefix, sibling]]);
    const cleanup = new pg.Client({ user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });

    await cleanup.connect();
    try {
      await cleanup.query('DELETE FROM event_categories WHERE name=ANY($1)', [[category, rollbackCategory]]);
    } finally {
      await cleanup.end();
    }
    await p.query('DELETE FROM members WHERE id=$1 OR email=$2', [
      a,
      b + '@example.test',
    ]);
    await rm(coverDir, { recursive: true, force: true });
    await p.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
