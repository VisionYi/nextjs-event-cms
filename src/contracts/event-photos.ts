import { z } from 'zod';
import { slugSchema } from './events';

export const EVENT_PHOTO_LIMIT = 20;

export const FEATURED_PHOTO_LIMIT = 3;

export const FEATURED_PHOTO_LIMIT_MESSAGE = '已選滿 3 張，取消一張即可更換';

export const EVENT_PHOTO_ROUTE = '/media/event-photos/';

const category = z.string().trim().min(1, '請選擇或輸入分類。').max(200, '分類最多 200 字。');
const summary = z.string().trim().max(500, '摘要最多 500 字。');
const fields = z.object({ slug: slugSchema, category, summary });

export const removePhotoCategorySchema = fields.pick({ slug: true, category: true });

export const uploadPhotoSchema = fields.extend({ requestId: z.uuid() });

export const photoVersionSchema = z.object({ slug: slugSchema, id: z.uuid(), version: z.number().int().positive() });

export const editPhotoSchema = photoVersionSchema.extend({ category, summary });

export type StoredEventPhoto = {
  id: string;
  category: string;
  summary: string;
  width: number;
  height: number;
  version: number;
};

export function storedPhotoAsset({ id, category, summary, width, height, version }: StoredEventPhoto) {
  return { id, category, summary, width, height, src: EVENT_PHOTO_ROUTE + id + '?v=' + version, alt: summary || category };
}

export const DEFAULT_PHOTO_CATEGORIES = ['人物合照', '自然風景'] as const;

export const PHOTO_MAX_PIXELS = 32_000_000;

const photoKey = z.string().regex(/^upload:.+$/, '照片識別格式有誤。');

export const reorderAlbumSchema = z.object({
  slug: slugSchema,
  expected: z.array(photoKey).max(EVENT_PHOTO_LIMIT),
  order: z.array(photoKey).max(EVENT_PHOTO_LIMIT),
});

export const featurePhotoSchema = z.object({
  slug: slugSchema,
  photoKey,
  featured: z.boolean(),
});

export function featuredAlbumKeys(order: readonly string[], storedKeys: unknown) {
  if (!Array.isArray(storedKeys)) return [];
  const keys = new Set(storedKeys);

  return order.filter((key) => keys.has(key));
}

export function albumPhotoKey(photo: { id: string }) {
  return 'upload:' + photo.id;
}

export function orderAlbumPhotos(photos: StoredEventPhoto[], order: unknown) {
  const byKey = new Map(photos.map((photo) => [albumPhotoKey(photo), photo]));
  const sorted: StoredEventPhoto[] = [];

  if (Array.isArray(order)) {
    for (const key of order) {
      const photo = byKey.get(key);

      if (photo) {
        sorted.push(photo);
        byKey.delete(key);
      }
    }
  }

  return [...sorted, ...byKey.values()];
}
