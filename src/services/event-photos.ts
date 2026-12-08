import 'server-only';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { getDb } from '@/prisma/db';
import { ACTION_CODES, AUDIT_ACTIONS, AUDIT_TARGETS, ROLES } from '@/lib/constants';
import { COVER_MAX_BYTES } from '@/lib/local-cover';
import { albumPhotoKey, DEFAULT_PHOTO_CATEGORIES, removePhotoCategorySchema, orderAlbumPhotos, reorderAlbumSchema, EVENT_PHOTO_LIMIT, editPhotoSchema, photoVersionSchema, uploadPhotoSchema, featuredAlbumKeys, featurePhotoSchema, FEATURED_PHOTO_LIMIT, type StoredEventPhoto } from '@/contracts/event-photos';
import { audit, CmsError, cmsTransaction } from './cms';
import type { Tx } from './event-writes';
import { encodeLocalImage } from './local-covers';
import { preparePhotoThumbnail, readPhotoVariant, removePhotoPair, writePhotoPair } from './local-event-photos';

function photoDto(photo: Omit<StoredEventPhoto, 'category'>, category: string): StoredEventPhoto {
  const { id, summary, width, height, version } = photo;

  return { id, category, summary, width, height, version };
}

export async function listAlbumUploads(eventId: string, tx?: Tx) {
  const photos = await (tx ?? getDb()).orm.public.EventPhotos.where({ eventId, removedAt: null }).include('category').all();

  photos.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));

  return photos.map((photo) => photoDto(photo, photo.category.name));
}

async function listPhotoCategories(eventId: string, tx?: Tx) {
  const rows = await (tx ?? getDb()).orm.public.EventPhotoCategories.where({ eventId }).all();
  const removed = new Set(rows.filter(({ removedAt }) => removedAt).map(({ name }) => name));

  return [...new Set([...DEFAULT_PHOTO_CATEGORIES, ...rows.map(({ name }) => name)])].filter((name) => !removed.has(name));
}

export async function listEventPhotos(eventId: string) {
  const [categories, photos] = await Promise.all([listPhotoCategories(eventId), listAlbumUploads(eventId)]);

  return { categories, photos };
}

async function withAlbum<T>(actorId: string, slug: string, work: (
  tx: Tx, eventId: string, savedOrder: unknown, savedFeatured: unknown,
) => Promise<T>) {
  return cmsTransaction(actorId, ROLES.admin, async (tx) => {
    const event = await tx.orm.public.Events.where({ slug }).forUpdate().first();
    const detail = event && await tx.orm.public.EventDetails.where({ eventId: event.id }).forUpdate().first();

    if (!event || !detail) throw new CmsError(ACTION_CODES.notFound, '找不到活動相簿。');

    return work(tx, event.id, detail.albumOrder, detail.featuredPhotoKeys);
  });
}

async function categoryId(tx: Tx, eventId: string, name: string) {
  const existing = await tx.orm.public.EventPhotoCategories.where({ eventId, name }).first();

  if (existing) {
    if (existing.removedAt) await tx.orm.public.EventPhotoCategories.where({ id: existing.id }).update({ removedAt: null });

    return existing.id;
  }

  const id = randomUUID();

  await tx.orm.public.EventPhotoCategories.create({ id, eventId, name });

  return id;
}

async function albumSnapshot(tx: Tx, eventId: string, savedOrder: unknown) {
  const photos = await listAlbumUploads(eventId, tx);
  const order = orderAlbumPhotos(photos, savedOrder).map(albumPhotoKey);

  return { order, photos };
}

function saveAlbumOrder(tx: Tx, eventId: string, order: string[]) {
  return tx.orm.public.EventDetails.where({ eventId }).update({ albumOrder: order });
}

export async function reorderAlbumPhotos(actor: string, raw: unknown) {
  const { slug, expected, order } = reorderAlbumSchema.parse(raw);

  return withAlbum(actor, slug, async (tx, eventId, savedOrder, savedFeatured) => {
    const current = await albumSnapshot(tx, eventId, savedOrder);

    if (current.order.length !== expected.length || current.order.some((key, index) => key !== expected[index])) {
      const categories = await listPhotoCategories(eventId, tx);

      return { saved: false as const, ...current, categories, featuredKeys: featuredAlbumKeys(current.order, savedFeatured) };
    }
    const proposed = new Set(order);

    if (order.length !== current.order.length || proposed.size !== order.length || current.order.some((key) => !proposed.has(key))) {
      throw new CmsError(ACTION_CODES.invalidInput, '照片順序格式有誤。');
    }
    if (order.some((key, index) => key !== current.order[index])) {
      await saveAlbumOrder(tx, eventId, order);
      await audit(tx, actor, AUDIT_ACTIONS.photoReorder, AUDIT_TARGETS.event, eventId, { count: order.length });
    }

    return { saved: true as const, order };
  });
}

export async function setEventPhotoFeatured(actor: string, raw: unknown) {
  const { slug, photoKey, featured } = featurePhotoSchema.parse(raw);

  return withAlbum(actor, slug, async (tx, eventId, savedOrder, savedFeatured) => {
    const { order } = await albumSnapshot(tx, eventId, savedOrder);
    const featuredKeys = featuredAlbumKeys(order, savedFeatured);

    if (!order.includes(photoKey)) throw new CmsError(ACTION_CODES.notFound, '找不到這場活動的照片，請重新載入。');
    if (featuredKeys.includes(photoKey) === featured) return { saved: true as const, featuredKeys };
    if (featured && featuredKeys.length >= FEATURED_PHOTO_LIMIT) return { saved: false as const, featuredKeys };

    const next = featured
      ? featuredAlbumKeys(order, [...featuredKeys, photoKey])
      : featuredKeys.filter((key) => key !== photoKey);

    await tx.orm.public.EventDetails.where({ eventId }).update({ featuredPhotoKeys: next });
    await audit(tx, actor, AUDIT_ACTIONS.photoFeature, AUDIT_TARGETS.photo, photoKey.slice(photoKey.indexOf(':') + 1), {
      eventId, photoKey, featured,
    });

    return { saved: true as const, featuredKeys: next };
  });
}

export async function removePhotoCategory(actor: string, raw: unknown) {
  const { slug, category } = removePhotoCategorySchema.parse(raw);

  return withAlbum(actor, slug, async (tx, eventId, savedOrder) => {
    const current = await albumSnapshot(tx, eventId, savedOrder);

    if (current.photos.some((photo) => photo.category === category)) {
      throw new CmsError(ACTION_CODES.conflict, '這個分類還有照片，無法刪除。');
    }
    const existing = await tx.orm.public.EventPhotoCategories.where({ eventId, name: category }).first();
    const removedAt = new Date();

    if (existing?.removedAt) return;
    if (existing) {
      await tx.orm.public.EventPhotoCategories.where({ id: existing.id }).update({ removedAt });
    } else {
      if (!DEFAULT_PHOTO_CATEGORIES.some((name) => name === category)) return;
      await tx.orm.public.EventPhotoCategories.create({ id: randomUUID(), eventId, name: category, removedAt });
    }
    await audit(tx, actor, AUDIT_ACTIONS.photoCategoryRemove, AUDIT_TARGETS.event, eventId, { category });
  });
}

export async function uploadEventPhoto(actorId: string, raw: z.input<typeof uploadPhotoSchema>, file: File) {
  const input = uploadPhotoSchema.parse(raw);

  if (!file.size || file.size > COVER_MAX_BYTES) {
    throw new CmsError(ACTION_CODES.invalidInput, '圖片須小於或等於 5 MiB。');
  }
  const image = await encodeLocalImage(file).catch((error: Error) => {
    throw new CmsError(ACTION_CODES.invalidInput, error.message);
  });
  const thumbnail = await preparePhotoThumbnail(image.data);
  const id = randomUUID();
  const fileKey = id + '.webp';
  let wroteFile = false;
  let readyToCommit = false;

  try {
    return await withAlbum(actorId, input.slug, async (tx, eventId, savedOrder) => {
      const existing = await tx.orm.public.EventPhotos.where({ eventId, requestId: input.requestId }).include('category').first();
      const { order } = await albumSnapshot(tx, eventId, savedOrder);
      const used = order.length;

      if (existing?.removedAt) throw new CmsError(ACTION_CODES.conflict, '這張照片已移除。');
      if (existing) return { photo: photoDto(existing, existing.category.name), used };
      if (used >= EVENT_PHOTO_LIMIT) return { photo: null, used };

      const category = await categoryId(tx, eventId, input.category);
      const photo = {
        id, eventId, categoryId: category, requestId: input.requestId, fileKey,
        summary: input.summary, width: image.width, height: image.height, version: 1,
      };

      await writePhotoPair(fileKey, image.data, thumbnail);
      wroteFile = true;
      await tx.orm.public.EventPhotos.create(photo);
      await saveAlbumOrder(tx, eventId, [...order, albumPhotoKey(photo)]);
      await audit(tx, actorId, AUDIT_ACTIONS.photoUpload, AUDIT_TARGETS.photo, id, { eventId });
      readyToCommit = true;

      return { photo: photoDto(photo, input.category), used: used + 1 };
    });
  } catch (error) {
    // Once the callback returns, a lost connection can leave the commit outcome unknown.
    if (wroteFile && !readyToCommit) await removePhotoPair(fileKey);
    if (wroteFile && readyToCommit) console.error('Event photo commit outcome requires reconciliation', fileKey);
    throw error;
  }
}

async function editablePhoto(tx: Tx, eventId: string, input: z.infer<typeof photoVersionSchema>) {
  const photo = await tx.orm.public.EventPhotos.where({ id: input.id, eventId, removedAt: null }).first();

  if (!photo) throw new CmsError(ACTION_CODES.notFound, '找不到這場活動的照片，請重新載入。');
  if (photo.version !== input.version) {
    throw new CmsError(ACTION_CODES.conflict, '照片已被更新，請重新載入再操作。');
  }

  return photo;
}

export async function editEventPhoto(actorId: string, raw: z.input<typeof editPhotoSchema>) {
  const input = editPhotoSchema.parse(raw);

  return withAlbum(actorId, input.slug, async (tx, eventId) => {
    const photo = await editablePhoto(tx, eventId, input);
    const category = await categoryId(tx, eventId, input.category);
    const changes = { categoryId: category, summary: input.summary, version: photo.version + 1 };

    await tx.orm.public.EventPhotos.where({ id: photo.id }).update(changes);
    await audit(tx, actorId, AUDIT_ACTIONS.photoUpdate, AUDIT_TARGETS.photo, photo.id, { eventId });

    return photoDto({ ...photo, ...changes }, input.category);
  });
}

export async function removeEventPhoto(actorId: string, raw: z.input<typeof photoVersionSchema>) {
  const input = photoVersionSchema.parse(raw);
  const result = await withAlbum(actorId, input.slug, async (tx, eventId, savedOrder, savedFeatured) => {
    const photo = await editablePhoto(tx, eventId, input);
    const { order } = await albumSnapshot(tx, eventId, savedOrder);
    const next = order.filter((key) => key !== albumPhotoKey(photo));
    const featuredKeys = featuredAlbumKeys(next, savedFeatured);

    await tx.orm.public.EventPhotos.where({ id: photo.id }).update({ removedAt: new Date(), version: photo.version + 1 });
    await tx.orm.public.EventDetails.where({ eventId }).update({ albumOrder: next, featuredPhotoKeys: featuredKeys });
    await audit(tx, actorId, AUDIT_ACTIONS.photoRemove, AUDIT_TARGETS.photo, photo.id, { eventId });

    return { fileKey: photo.fileKey, used: next.length, featuredKeys };
  });

  await removePhotoPair(result.fileKey);

  return { used: result.used, featuredKeys: result.featuredKeys };
}

export async function readEventPhoto(id: string, thumbnail = false, canReadDraft?: () => Promise<boolean>) {
  const db = getDb();
  const { event_photos, events } = db.sql.public;
  const [photo] = await db.query(event_photos.as('photo')
    .innerJoin(events.as('event'), (f, ops) => ops.eq(f.photo.event_id, f.event.id))
    .select((f) => ({ fileKey: f.photo.file_key, published: f.event.published }))
    .where((f, ops) => ops.and(ops.eq(f.photo.id, id), ops.raw`${f.photo.removed_at} IS NULL`.returns('pg/bool@1')))
    .build());

  if (!photo || (!photo.published && !(await canReadDraft?.()))) return null;

  return readPhotoVariant(photo.fileKey, thumbnail);
}
