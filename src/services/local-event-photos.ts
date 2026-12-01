import 'server-only';
import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { coverIdPattern } from '@/lib/local-cover';

function photoPath(key: string) {
  if (!coverIdPattern.test(key.replace(/-thumb\.webp$/, '.webp'))) throw new Error('Invalid photo file key');
  const directory = process.env.EVENT_PHOTO_UPLOAD_DIR;

  if (!directory && process.env.PGDATABASE === 'event_cms_test') {
    throw new Error('Test photo storage must be isolated');
  }

  return join(resolve(/* turbopackIgnore: true */ directory || '.local-media/event-photos'), key);
}

export async function removePhotoFile(key: string) {
  try {
    await unlink(/* turbopackIgnore: true */ photoPath(key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('Event photo cleanup pending', key);
    }
  }
}

export async function writePhotoFile(key: string, data: Buffer) {
  const path = photoPath(key);

  await mkdir(/* turbopackIgnore: true */ resolve(path, '..'), { recursive: true, mode: 0o700 });
  const file = await open(/* turbopackIgnore: true */ path, 'wx', 0o600);

  try {
    await file.writeFile(data);
    await file.close();
  } catch (error) {
    await file.close().catch(() => {});
    await removePhotoFile(key);
    throw error;
  }
}

export async function readPhotoFile(key: string) {
  try {
    return await readFile(/* turbopackIgnore: true */ photoPath(key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function thumbnailKey(key: string) {
  return key.replace(/\.webp$/, '-thumb.webp');
}

export async function preparePhotoThumbnail(data: Buffer) {
  return sharp(data).resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true }).webp({ quality: 70 }).toBuffer();
}

export async function writePhotoPair(key: string, data: Buffer, thumbnail: Buffer) {
  await writePhotoFile(key, data);
  try {
    await writePhotoFile(thumbnailKey(key), thumbnail);
  } catch (error) {
    await removePhotoFile(key);
    throw error;
  }
}

export async function removePhotoPair(key: string) {
  await Promise.all([removePhotoFile(key), removePhotoFile(thumbnailKey(key))]);
}

export async function readPhotoVariant(key: string, thumbnail: boolean) {
  if (!thumbnail) return readPhotoFile(key);
  const storedThumbnail = await readPhotoFile(thumbnailKey(key));

  if (storedThumbnail) return storedThumbnail;
  // Photos uploaded before thumbnail support still get a small preview.
  const original = await readPhotoFile(key);

  return original ? preparePhotoThumbnail(original) : null;
}
