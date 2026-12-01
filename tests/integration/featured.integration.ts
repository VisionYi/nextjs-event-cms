import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { getPool } from '@/prisma/db';
import { albumPhotoKey } from '@/contracts/event-photos';
import { AUDIT_ACTIONS, ROLES } from '@/lib/constants';
import { publishCmsEvent, setCmsEventFeatured } from '@/services/cms';
import { editEventPhoto, removeEventPhoto, reorderAlbumPhotos, setEventPhotoFeatured, uploadEventPhoto } from '@/services/event-photos';
import { getHomeContent } from '@/services/events';
import { publicActivityPage } from '@/services/activity-list';
import { emptyActivityFilters } from '@/lib/activity-list';

async function main() {
  assert.deepEqual([process.env.PGHOST, process.env.PGPORT, process.env.PGDATABASE], ['127.0.0.1', '5444', 'event_cms_test']);
  const pool = getPool();
  const owner = new pg.Client({ user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });
  const directory = await mkdtemp(join(tmpdir(), 'memoir-featured-'));
  const prefix = 'p75-' + randomUUID();
  const members = ['admin', 'other', 'member', 'suspended'].map((role) => prefix + '-' + role);
  const [admin, other, member, suspended] = members;
  const ids = ['a', 'b', 'c', 'd', 'e', 'draft'].map((key) => prefix + '-' + key);
  const [a, b, c, d, e, draft] = ids;
  const dates = ['2032-01-02', '2032-01-02', '2031-12-31', '2031-11-01', '2030-01-01', '2033-01-01'];
  const photoPath = '/images/demo-landscape-2.jpg';
  const star = (actor: string, slug: string, photoKey: string, featured = true) =>
    setEventPhotoFeatured(actor, { slug, photoKey, featured });
  const fixtureSlugs = (rows: { slug: string }[]) => rows.map(({ slug }) => slug).filter((slug) => slug.startsWith(prefix));

  process.env.EVENT_PHOTO_UPLOAD_DIR = directory;
  await owner.connect();
  try {
    const baseline = await getHomeContent();

    for (const [index, id] of members.entries()) {
      await pool.query('INSERT INTO members (id,email,role,active) VALUES ($1,$2,$3,$4)', [
        id, id + '@example.test', id === member ? ROLES.member : ROLES.admin, index !== 3,
      ]);
    }
    for (const [index, id] of ids.entries()) {
      await pool.query(`
        INSERT INTO events (id,slug,code,title,event_date,category_id,location,excerpt,published,cover)
        SELECT $1,$1,code,$1,$2,category_id,location,excerpt,$3,cover FROM events WHERE id='forest'
      `, [id, dates[index], id !== draft]);
      await pool.query(`
        INSERT INTO event_details (event_id,start_time,end_time,participant_count,article_author,article_html,timeline,location,video)
        SELECT $1,start_time,end_time,participant_count,article_author,article_html,timeline,location,video
        FROM event_details WHERE event_id='forest'
      `, [id]);
    }

    const uploadedKeysByEvent = new Map<string, string[]>();
    const file = new File([new Uint8Array(await readFile('public' + photoPath))], 'forest.jpg');

    for (const id of ids) {
      const keys: string[] = [];

      for (let index = 0; index < (id === a ? 4 : 1); index++) {
        const { photo } = await uploadEventPhoto(admin, { slug: id, requestId: randomUUID(), category: '人物合照', summary: `摘要 ${index}` }, file);

        assert(photo);
        keys.push(albumPhotoKey(photo));
      }
      uploadedKeysByEvent.set(id, keys);
    }
    const keys = uploadedKeysByEvent.get(a)!;
    const listed = async () => (await publicActivityPage({ ...emptyActivityFilters, query: prefix }, new Date().toISOString())).rows;
    const fresh = await getHomeContent();

    assert.deepEqual(fixtureSlugs(await listed()).sort(), [a, b, c, d, e].sort());
    assert.deepEqual(fixtureSlugs(fresh.featuredEvents), []);
    assert.deepEqual(fixtureSlugs(fresh.albums), []);
    assert.equal(fresh.albumCount, baseline.albumCount + 5);
    for (const actor of [member, suspended]) {
      await assert.rejects(setCmsEventFeatured(actor, a, true), /沒有操作權限/);
      await assert.rejects(star(actor, a, keys[0]), /沒有操作權限/);
    }
    await assert.rejects(star(admin, b, keys[1]), /找不到這場活動的照片/);
    const { rows: [before] } = await pool.query('SELECT updated_at FROM events WHERE id=$1', [a]);

    for (const id of [a, a, b, c, draft]) await setCmsEventFeatured(admin, id, true);
    const { rows: [eventAudit] } = await pool.query('SELECT count(*)::int AS count FROM admin_audit_logs WHERE target_id=$1 AND action=$2', [a, AUDIT_ACTIONS.eventFeature]);
    const { rows: [after] } = await pool.query('SELECT updated_at FROM events WHERE id=$1', [a]);

    assert.equal(eventAudit.count, 1);
    assert.deepEqual(after, before);
    assert.deepEqual(fixtureSlugs((await getHomeContent()).featuredEvents), [a, b]);
    assert.deepEqual(fixtureSlugs((await getHomeContent()).albums), []);

    const upload = await uploadEventPhoto(admin, { slug: a, requestId: randomUUID(), category: '自然風景', summary: '上傳摘要' }, file);

    assert(upload.photo);
    const uploaded = upload.photo;
    const uploadKey = 'upload:' + uploaded.id;

    await assert.rejects(star(admin, b, uploadKey), /找不到這場活動的照片/);
    await star(admin, a, keys[1]);
    await star(admin, a, uploadKey);
    const competing = await Promise.all([star(admin, a, keys[0]), star(other, a, keys[2])]);

    assert.equal(competing.filter(({ saved }) => saved).length, 1);
    assert.deepEqual(competing[0].featuredKeys, competing[1].featuredKeys);
    assert.equal(competing[0].featuredKeys.length, 3);
    assert.equal((await star(admin, a, keys[3])).saved, false);
    assert.equal((await star(other, a, uploadKey)).saved, true);
    const { rows: [photoAudit] } = await pool.query('SELECT count(*)::int AS count FROM admin_audit_logs WHERE target_id=$1 AND action=$2', [uploaded.id, AUDIT_ACTIONS.photoFeature]);

    assert.equal(photoAudit.count, 1);
    for (const id of [b, c, d, e, draft]) await star(admin, id, uploadedKeysByEvent.get(id)![0]);
    let home = await getHomeContent();

    assert.deepEqual(fixtureSlugs(home.albums), [a, b, c, d]);
    assert.equal((await listed()).find(({ id }) => id === a)?.photoCount, keys.length + 1);
    assert.equal(home.albums[0].date, dates[0]);
    assert.deepEqual(home.albums[0].photos.map(({ key }) => key), competing[0].saved
      ? [keys[0], keys[1], uploadKey]
      : [keys[1], keys[2], uploadKey]);
    assert.deepEqual(home.albums[1].photos.map(({ key }) => key), uploadedKeysByEvent.get(b));
    const reordered = await reorderAlbumPhotos(admin, { slug: a, expected: [...keys, uploadKey], order: [uploadKey, ...keys] });

    assert(reordered.saved);
    assert.match((await getHomeContent()).albums[0].photos[0].image.src, /\/media\/event-photos\/.+\?v=1&thumb=1$/);
    const edited = await editEventPhoto(admin, { slug: a, id: uploaded.id, version: 1, category: '自然風景', summary: '更新後的摘要' });

    assert.equal((await getHomeContent()).albums[0].photos[0].summary, '更新後的摘要');
    assert.equal((await removeEventPhoto(admin, { slug: a, id: uploaded.id, version: edited.version })).featuredKeys.length, 2);
    assert.equal((await listed()).find(({ id }) => id === a)?.photoCount, keys.length);
    assert.equal((await star(admin, a, keys[3])).saved, true);
    assert.equal((await removeEventPhoto(admin, { slug: a, id: keys[1].slice('upload:'.length), version: 1 })).featuredKeys.length, 2);
    assert(!(await getHomeContent()).albums[0].photos.some(({ key }) => key === uploadKey));

    const setPublished = async (id: string, published: boolean) => {
      const { rows: [row] } = await pool.query('SELECT updated_at FROM events WHERE id=$1', [id]);

      await publishCmsEvent(admin, id, row.updated_at.toISOString(), published);
    };

    await setPublished(a, false);
    home = await getHomeContent();
    assert.deepEqual(fixtureSlugs(home.featuredEvents), [b]);
    assert.deepEqual(fixtureSlugs(home.albums), [b, c, d, e]);
    assert.equal(home.albumCount, baseline.albumCount + 4);
    await setCmsEventFeatured(admin, b, false);
    assert.deepEqual(fixtureSlugs((await getHomeContent()).featuredEvents), [c]);
    await setPublished(draft, true);
    assert.deepEqual(fixtureSlugs((await getHomeContent()).featuredEvents), [draft]);
    await setPublished(a, true);
    await setPublished(draft, false);
    home = await getHomeContent();
    assert.deepEqual(fixtureSlugs(home.featuredEvents), [a]);
    assert.deepEqual(fixtureSlugs(home.albums), [a, b, c, d]);
    console.log('P7.5 integration: defaults, permissions, audit, concurrent cap, reorder, photo edits/deletions, years, publish, and album count passed');
  } finally {
    await owner.query('DELETE FROM admin_audit_logs WHERE actor_id=ANY($1)', [members]);
    await pool.query('DELETE FROM event_details WHERE event_id=ANY($1)', [ids]);
    await pool.query('DELETE FROM events WHERE id=ANY($1)', [ids]);
    await pool.query('DELETE FROM members WHERE id=ANY($1)', [members]);
    await owner.end();
    await pool.end();
    await rm(directory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
