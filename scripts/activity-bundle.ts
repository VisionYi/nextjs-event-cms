import { createHash } from 'node:crypto';
import { link, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { Client } from 'pg';
import { z } from 'zod';
import { eventCoverSchema, slugSchema, timelineItemSchema } from '@/contracts/events';
import { albumPhotoKey } from '@/contracts/event-photos';
import { COVER_ROUTE, coverIdPattern } from '@/lib/local-cover';

const label = z.string().min(1);
const fileKey = z.string().regex(coverIdPattern);
const cover = eventCoverSchema;
const stamp = z.string().min(1);
const order = z.array(label).nullable();
const location = z.strictObject({ title: z.string(), address: z.string(), reminder: z.string() });

const rowsSchema = z.strictObject({
  event_categories: z.array(z.strictObject({ id: label, name: label })),
  events: z.array(z.strictObject({
    id: label, slug: slugSchema, code: label, title: label, event_date: z.iso.date(), category_id: label,
    location: label, excerpt: z.string(), published: z.boolean(), featured: z.boolean(), cover, updated_at: stamp,
  })).min(1),
  event_details: z.array(z.strictObject({
    event_id: label, start_time: label, end_time: label, participant_count: z.number().int().nonnegative(),
    article_author: label, article_html: z.string(), album_order: order,
    featured_photo_keys: order, timeline: z.array(timelineItemSchema), location,
    video: z.strictObject({ image: cover, description: z.string(), cover: cover.optional() }),
    youtube_id: z.string().regex(/^[a-zA-Z0-9_-]{11}$/).nullable(),
  })),
  event_photo_categories: z.array(z.strictObject({ id: label, event_id: label, name: label })),
  event_photos: z.array(z.strictObject({
    id: z.uuid(), event_id: label, category_id: label, request_id: z.uuid(), file_key: fileKey, summary: z.string(),
    width: z.number().int().positive(), height: z.number().int().positive(), version: z.number().int().positive(), created_at: stamp,
  })),
});

type Rows = z.infer<typeof rowsSchema>;
type Table = keyof Rows;
const tables: Table[] = ['event_categories', 'events', 'event_details', 'event_photo_categories', 'event_photos'];
const manifestSchema = z.strictObject({
  version: z.literal(2),
  rows: rowsSchema,
  media: z.record(z.string(), z.string().regex(/^[a-f0-9]{64}$/)),
});

type MediaKind = 'covers' | 'event-photos';
type MediaPath = `${MediaKind}/${string}`;

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);

  if (!result.success) throw new Error('活動包格式錯誤：' + result.error.issues.map(({ path }) => path.join('.')).join(', '));

  return result.data;
}

function rowsShape(table: Table) {
  return Object.keys(rowsSchema.shape[table].element.shape);
}

async function readRows(db: Client) {
  const result: Record<string, unknown> = {};

  for (const table of tables) {
    const key = table === 'event_details' ? 'event_id' : 'id';
    const { rows } = await db.query(`SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.${key} COLLATE "C"), '[]'::jsonb) AS data
      FROM (SELECT ${rowsShape(table).join(',')} FROM public.${table}) r`);

    result[table] = rows[0].data;
  }

  return parse(rowsSchema, result);
}

function requireUnique(values: string[], name: string) {
  if (new Set(values).size !== values.length) throw new Error(`活動包有重複的 ${name}`);
}

async function mediaPaths(rows: Rows) {
  const paths = new Set<MediaPath>();
  const staticImages = new Set<string>();
  const categories = new Set(rows.event_categories.map(({ id }) => id));
  const events = new Set(rows.events.map(({ id }) => id));
  const details = new Map(rows.event_details.map((detail) => [detail.event_id, detail]));
  const photoCategories = new Map(rows.event_photo_categories.map(({ id, event_id }) => [id, event_id]));

  requireUnique(rows.events.map(({ id }) => id), '活動 ID');
  requireUnique(rows.events.map(({ slug }) => slug), '活動 slug');
  requireUnique(rows.event_categories.map(({ id }) => id), '分類 ID');
  requireUnique(rows.event_categories.map(({ name }) => name), '分類名稱');
  requireUnique(rows.event_details.map(({ event_id }) => event_id), '活動詳情');
  requireUnique(rows.event_photo_categories.map(({ id }) => id), '相簿分類 ID');
  requireUnique(rows.event_photos.map(({ id }) => id), '上傳照片 ID');

  function photoFiles(key: string) {
    if (!coverIdPattern.test(key)) throw new Error('活動包有無效的相簿圖檔名稱');
    paths.add(`event-photos/${key}`);
    paths.add(`event-photos/${key.replace(/\.webp$/, '-thumb.webp')}`);
  }

  function collect(src: string) {
    if (src.startsWith(COVER_ROUTE)) {
      const key = src.slice(COVER_ROUTE.length);

      if (!coverIdPattern.test(key)) throw new Error('活動包有無效的封面檔名稱');
      paths.add(`covers/${key}`);
    } else if (src.startsWith('/images/') && !src.includes('..')) {
      staticImages.add(src);
    } else {
      throw new Error('活動包有尚未支援的本機圖檔引用');
    }
  }

  if (details.size !== events.size || rows.event_photo_categories.some(({ event_id }) => !events.has(event_id))) {
    throw new Error('活動包有未對應的活動詳情或相簿分類');
  }
  for (const photo of rows.event_photos) {
    if (photoCategories.get(photo.category_id) !== photo.event_id) throw new Error('活動包有未對應的照片分類');
    photoFiles(photo.file_key);
  }
  for (const event of rows.events) {
    const detail = details.get(event.id);

    if (!categories.has(event.category_id) || !detail) throw new Error(`活動缺少分類或詳情：${event.slug}`);
    collect(event.cover.src);
    collect(detail.video.image.src);
    if (detail.video.cover) collect(detail.video.cover.src);
    for (const match of detail.article_html.matchAll(/(?:["'])(\/(?:images|media)\/[^"'<>\s?#]+)/g)) {
      const src = match[1];

      if (src.startsWith('/media/event-photos/')) {
        if (!rows.event_photos.some(({ id }) => src === '/media/event-photos/' + id)) {
          throw new Error(`文章引用不存在的上傳照片：${event.slug}`);
        }
      } else {
        collect(src);
      }
    }
    const keys = rows.event_photos.filter(({ event_id }) => event_id === event.id).map(albumPhotoKey);

    requireUnique(keys, '相簿照片');
    if ([...(detail.album_order ?? []), ...(detail.featured_photo_keys ?? [])].some((key) => !keys.includes(key))) {
      throw new Error(`相簿排序或精選有未對應的照片：${event.slug}`);
    }
  }
  for (const src of staticImages) {
    if (!(await lstat(join('public', src)).catch(() => null))?.isFile()) throw new Error(`專案缺少靜態素材：${src}`);
  }

  return [...paths].sort();
}

function storagePath(path: MediaPath) {
  const kind = dirname(path);
  const configured = kind === 'covers' ? process.env.COVER_UPLOAD_DIR : process.env.EVENT_PHOTO_UPLOAD_DIR;

  return resolve(configured || join('.local-media', kind), basename(path));
}

async function bytes(path: string, name: string) {
  if (!(await lstat(path).catch(() => null))?.isFile()) throw new Error(`缺少素材：${name}`);

  return readFile(path);
}

function sha(data: Buffer) {
  return createHash('sha256').update(data).digest('hex');
}

export async function loadBundle(path: string) {
  const contents: unknown = JSON.parse((await bytes(join(path, 'manifest.json'), 'manifest.json')).toString());

  if (contents && typeof contents === 'object' && 'version' in contents && contents.version === 1) {
    throw new Error('活動包 v1 含舊相簿資料，請使用新版網站匯出的 v2 活動包。');
  }

  const manifest = parse(manifestSchema, contents);
  const paths = await mediaPaths(manifest.rows);

  if (JSON.stringify(paths) !== JSON.stringify(Object.keys(manifest.media).sort())) throw new Error('活動包媒體清單與資料引用不一致');
  const media = await Promise.all(paths.map(async (key) => {
    const data = await bytes(join(path, key), key);

    if (sha(data) !== manifest.media[key]) throw new Error(`媒體校驗失敗：${key}`);

    return { key, data, hash: manifest.media[key] };
  }));

  return { rows: manifest.rows, media };
}

export async function importBundle(db: Client, bundle: Awaited<ReturnType<typeof loadBundle>>) {
  let committing = false;
  const created: string[] = [];

  await db.query('BEGIN');
  try {
    await db.query('SELECT id FROM public.admin_locks WHERE id=\'cms\' FOR UPDATE');
    await db.query(`LOCK TABLE ${tables.map((table) => 'public.' + table).join(',')} IN SHARE ROW EXCLUSIVE MODE`);
    const { rows: [state] } = await db.query(`SELECT (${tables.map((table) =>
      `EXISTS (SELECT 1 FROM public.${table})`).join(' OR ')}) AS occupied`);

    if (state.occupied) {
      if (JSON.stringify(await readRows(db)) !== JSON.stringify(bundle.rows)) {
        throw new Error('資料庫已有不同的活動內容，匯入停止。請用空白開發庫。');
      }
    } else {
      for (const table of tables) {
        const columns = rowsShape(table).join(',');

        await db.query(`INSERT INTO public.${table} (${columns})
          SELECT ${columns} FROM jsonb_populate_recordset(NULL::public.${table}, $1::jsonb)`, [JSON.stringify(bundle.rows[table])]);
      }
    }
    for (const { key, data, hash } of bundle.media) {
      const target = storagePath(key);

      if (await lstat(target).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error; })) {
        if (sha(await bytes(target, key)) !== hash) throw new Error(`本機媒體有同名不同內容的檔案：${key}`);
        continue;
      }
      const directory = dirname(target);

      await mkdir(directory, { recursive: true, mode: 0o700 });
      const staging = await mkdtemp(join(directory, '.activity-import-'));
      const stagedFile = join(staging, 'media');

      try {
        await writeFile(stagedFile, data, { flag: 'wx', mode: 0o600 });
        await link(stagedFile, target);
        created.push(target);
      } finally {
        await rm(staging, { recursive: true, force: true });
      }
    }
    committing = true;
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {});
    // A lost COMMIT response can be ambiguous. Keep media for a safe retry.
    if (!committing) await Promise.all(created.map((path) => rm(path, { force: true })));
    throw error;
  }
}
