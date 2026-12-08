import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { getPool } from '@/prisma/db';
import { albumPhotoKey } from '@/contracts/event-photos';
import { listEventPhotos, readEventPhoto, reorderAlbumPhotos, removePhotoCategory, uploadEventPhoto, editEventPhoto, removeEventPhoto } from '@/services/event-photos';

async function main() {
  assert.deepEqual([process.env.PGHOST, process.env.PGPORT, process.env.PGDATABASE], ['127.0.0.1', '5444', 'event_cms_test']);
  const dir = await mkdtemp(join(tmpdir(), 'memoir-event-photos-'));

  process.env.EVENT_PHOTO_UPLOAD_DIR = dir;
  const pool = getPool();
  const owner = new pg.Client({ user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });
  const suffix = randomUUID();
  const [a, b, actor, other] = ['album-a', 'album-b', 'actor-a', 'actor-b'].map((prefix) => prefix + '-' + suffix);
  const file = new File([new Uint8Array(await readFile('public/images/demo-landscape-2.jpg'))], 'forest.jpg');
  const input = (slug: string, category: string) => ({ slug, category, summary: '照片摘要', requestId: randomUUID() });
  const version = (id: string, value: number, slug = a) => ({ slug, id, version: value });
  const trigger = 'reject_photo_' + suffix.replaceAll('-', '');

  await owner.connect();
  try {
    for (const id of [actor, other]) {
      await pool.query('INSERT INTO members (id,email,role,active) VALUES ($1,$2,\'ADMIN\',true)', [id, id + '@example.test']);
    }
    for (const id of [a, b]) {
      await pool.query(
        'INSERT INTO events (id,slug,code,title,event_date,category_id,location,excerpt,published,cover) SELECT $1,$1,code,title,event_date,category_id,location,excerpt,true,cover FROM events WHERE slug=$2',
        [id, 'forest'],
      );
      await pool.query(
        'INSERT INTO event_details (event_id,start_time,end_time,participant_count,article_author,article_html,timeline,location,video) SELECT $1,start_time,end_time,participant_count,article_author,article_html,timeline,location,video FROM event_details WHERE event_id=\'forest\'',
        [id],
      );
    }
    const startingKeys: string[] = [];

    for (let index = 0; index < 19; index++) {
      const { photo } = await uploadEventPhoto(actor, input(a, '合照預備'), file);

      assert(photo);
      startingKeys.push(albumPhotoKey(photo));
    }
    const first = input(a, ' 活動花絮 ');
    const second = input(a, '活動花絮');
    const results = await Promise.all([uploadEventPhoto(actor, first, file), uploadEventPhoto(other, second, file)]);

    assert.equal(results.filter((result) => result.photo).length, 1);
    assert(results.every((result) => result.used === 20));
    const index = results.findIndex((result) => result.photo);
    const saved = results[index].photo!;
    const accepted = [first, second][index];

    assert.equal(saved.category, '活動花絮');
    assert.equal((await uploadEventPhoto(actor, accepted, file)).photo?.id, saved.id);
    assert.equal((await uploadEventPhoto(actor, input(a, '新分類'), file)).photo, null);
    assert(await readEventPhoto(saved.id));
    assert(await readEventPhoto(saved.id, true));
    const expected = [...startingKeys, albumPhotoKey(saved)];
    const moved = [expected[19], ...expected.slice(0, 19)];
    const simultaneous = await Promise.all([
      reorderAlbumPhotos(actor, { slug: a, expected, order: moved }),
      reorderAlbumPhotos(other, { slug: a, expected, order: [...expected].reverse() }),
    ]);

    assert.equal(simultaneous.filter((result) => result.saved).length, 1);
    assert.deepEqual(simultaneous[0].order, simultaneous[1].order);
    await assert.rejects(reorderAlbumPhotos(actor, { slug: a, expected: simultaneous[0].order, order: [...expected.slice(1), 'upload:other'] }), /格式有誤/);

    assert.deepEqual((await listEventPhotos(b)).categories, ['人物合照', '自然風景']);
    await assert.rejects(removePhotoCategory(actor, { slug: a, category: '合照預備' }), /還有照片/);
    await assert.rejects(removePhotoCategory(actor, { slug: a, category: '活動花絮' }), /還有照片/);
    await removePhotoCategory(actor, { slug: b, category: '自然風景' });
    assert.deepEqual((await listEventPhotos(b)).categories, ['人物合照']);
    assert((await listEventPhotos(a)).categories.includes('自然風景'));
    const restored = await uploadEventPhoto(actor, input(b, '自然風景'), file);

    assert(restored.photo);
    assert((await listEventPhotos(b)).categories.includes('自然風景'));
    const sameName = await uploadEventPhoto(actor, input(b, '活動花絮'), file);

    assert(sameName.photo);
    const categoryRows = await pool.query('SELECT DISTINCT id FROM event_photo_categories WHERE event_id = ANY($1) AND name=$2', [[a, b], '活動花絮']);

    assert.equal(categoryRows.rowCount, 2);
    await assert.rejects(editEventPhoto(actor, { ...version(saved.id, 1, b), category: '跨活動', summary: '' }), /找不到/);
    const edits = await Promise.allSettled([
      editEventPhoto(actor, { ...version(saved.id, 1), category: '合照', summary: '新摘要' }),
      editEventPhoto(other, { ...version(saved.id, 1), category: '合照', summary: '新摘要' }),
    ]);

    assert.equal(edits.filter(({ status }) => status === 'fulfilled').length, 1);
    assert.equal((await listEventPhotos(a)).photos.find(({ id }) => id === saved.id)?.summary, '新摘要');
    await assert.rejects(removeEventPhoto(actor, version(saved.id, 1)), /已被更新/);
    assert.equal((await removeEventPhoto(actor, version(saved.id, 2))).used, 19);
    assert.equal(await readEventPhoto(saved.id), null);
    assert.equal(await readEventPhoto(saved.id, true), null);
    assert(!(await readdir(dir)).some((name) => name.startsWith(saved.id)));
    const afterRemove = await pool.query('SELECT album_order FROM event_details WHERE event_id=$1', [a]);

    assert(!afterRemove.rows[0].album_order.includes('upload:' + saved.id));
    await assert.rejects(uploadEventPhoto(actor, accepted, file), /已移除/);
    assert((await listEventPhotos(a)).categories.includes('合照'));
    await removePhotoCategory(actor, { slug: a, category: '合照' });
    assert(!(await listEventPhotos(a)).categories.includes('合照'));
    await assert.rejects(uploadEventPhoto(actor, accepted, file), /已移除/);
    await assert.rejects(uploadEventPhoto(actor, input(a, '無效'), new File(['invalid'], 'bad.jpg')), /靜態圖片/);
    const before = await readdir(dir);

    await owner.query(`CREATE FUNCTION ${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='PHOTO_UPLOAD' THEN RAISE EXCEPTION 'test rollback'; END IF; RETURN NEW; END $$`);
    await owner.query(`CREATE TRIGGER ${trigger} BEFORE INSERT ON admin_audit_logs FOR EACH ROW EXECUTE FUNCTION ${trigger}()`);
    await assert.rejects(uploadEventPhoto(actor, input(a, '回滾分類'), file));
    assert.deepEqual(await readdir(dir), before);
    assert(!(await listEventPhotos(a)).categories.includes('回滾分類'));
    await owner.query(`DROP TRIGGER ${trigger} ON admin_audit_logs`);
    await pool.query('UPDATE members SET active=false WHERE id=$1', [actor]);
    await assert.rejects(uploadEventPhoto(actor, input(a, '停權'), file), /沒有操作權限/);
    assert.equal((await uploadEventPhoto(other, input(a, '補最後一張'), file)).used, 20);
    await assert.rejects(reorderAlbumPhotos(other, { slug: a, expected: [...expected, 'upload:extra'], order: expected }));

    assert(await readEventPhoto(restored.photo.id));
    assert(await readEventPhoto(sameName.photo.id, true));
    console.log('Event photos integration: capacity, concurrency, retries, permissions, persistence, and rollback passed');
  } finally {
    await owner.query(`DROP TRIGGER IF EXISTS ${trigger} ON admin_audit_logs`);
    await owner.query(`DROP FUNCTION IF EXISTS ${trigger}()`);
    await owner.query('DELETE FROM admin_audit_logs WHERE actor_id = ANY($1)', [[actor, other]]);
    await pool.query('DELETE FROM event_details WHERE event_id = ANY($1)', [[a, b]]);
    await pool.query('DELETE FROM events WHERE id = ANY($1)', [[a, b]]);
    await pool.query('DELETE FROM members WHERE id = ANY($1)', [[actor, other]]);
    await owner.end();
    await pool.end();
    await rm(dir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
