export const COVER_MAX_BYTES = 5 * 1024 * 1024;

export const COVER_ROUTE = '/media/covers/';

export const coverIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/;

export function albumThumbnail(src: string) {
  if (!src.startsWith('/media/event-photos/')) return src;

  return src + (src.includes('?') ? '&' : '?') + 'thumb=1';
}
