import 'server-only';
import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { PHOTO_MAX_PIXELS } from '@/contracts/event-photos';
import { COVER_MAX_BYTES, COVER_ROUTE, coverIdPattern } from '@/lib/local-cover';

export function prepareCover(file: File) {
  if (!file.size || file.size > COVER_MAX_BYTES) {
    return Promise.reject(new Error('封面圖片須小於或等於 5 MiB。'));
  }

  return encodeLocalImage(file).then(({ data, width, height }) => {
    const id = `${randomUUID()}.webp`;

    return { id, data, image: { src: COVER_ROUTE + id, width, height } };
  });
}

export async function encodeLocalImage(file: File) {
  const input = Buffer.from(await file.arrayBuffer());

  try {
    const image = sharp(input, { limitInputPixels: PHOTO_MAX_PIXELS, failOn: 'warning' });
    const metadata = await image.metadata();

    if (!metadata.format || !['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages ?? 1) > 1) {
      throw new Error('Unsupported image');
    }

    const { data, info } = await image.autoOrient()
      .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
      .webp()
      .toBuffer({ resolveWithObject: true });

    return { data, width: info.width, height: info.height };
  } catch {
    throw new Error('請選擇有效的 JPEG、PNG 或 WebP 靜態圖片（最多 3210 萬像素）。');
  }
}

function coverDirectory() {
  const configured = process.env.COVER_UPLOAD_DIR;

  if (process.env.PGDATABASE === 'event_cms_test' && !configured) {
    throw new Error('Test cover storage must be isolated');
  }

  return resolve(/* turbopackIgnore: true */ configured || '.local-media/covers');
}

export async function writeCover(id: string, data: Buffer) {
  const directory = coverDirectory();

  await mkdir(/* turbopackIgnore: true */ directory, { recursive: true, mode: 0o700 });
  const file = await open(/* turbopackIgnore: true */ join(directory, id), 'wx', 0o600);

  try {
    await file.writeFile(data);
    await file.close();
  } catch (error) {
    await file.close().catch(() => {});
    await removeCover(id);
    throw error;
  }
}

export async function removeCover(id: string) {
  await unlink(/* turbopackIgnore: true */ join(coverDirectory(), id)).catch(() => {});
}

export async function readCover(id: string) {
  if (!coverIdPattern.test(id)) return null;

  try {
    return await readFile(/* turbopackIgnore: true */ join(coverDirectory(), id));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}
