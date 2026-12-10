import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Client } from 'pg';
import sharp from 'sharp';

import { testEnvironment } from '../../../scripts/local-db-config';

const directory = testEnvironment.EVENT_PHOTO_UPLOAD_DIR;

export async function addAlbumFixture(db: Client, eventId: string, category: string, summary: string, portrait = false) {
  const id = randomUUID();
  const width = portrait ? 288 : 512;
  const height = portrait ? 512 : 286;
  const full = await sharp({ create: { width, height, channels: 3, background: '#369' } }).webp().toBuffer();
  const thumbnail = await sharp(full).resize({
    width: 480, height: 480, fit: 'inside', withoutEnlargement: true,
  }).webp().toBuffer();
  const fileKey = id + '.webp';

  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, fileKey), full);
  await writeFile(join(directory, id + '-thumb.webp'), thumbnail);
  await db.query('INSERT INTO event_photo_categories(id,event_id,name) VALUES ($1,$2,$3) ON CONFLICT (event_id,name) DO NOTHING',
    [randomUUID(), eventId, category]);
  await db.query(`
    INSERT INTO event_photos(id,event_id,category_id,request_id,file_key,summary,width,height)
    SELECT $1,$2,id,$1,$3,$4,$5,$6 FROM event_photo_categories WHERE event_id=$2 AND name=$7
  `, [id, eventId, fileKey, summary, width, height, category]);

  return id;
}

export async function removeAlbumFixtureFiles(ids: string[]) {
  await Promise.all(ids.flatMap((id) => [
    rm(join(directory, id + '.webp'), { force: true }),
    rm(join(directory, id + '-thumb.webp'), { force: true }),
  ]));
}
