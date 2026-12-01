import 'server-only';
import { randomUUID } from 'node:crypto';
import { createEventSchema, type CreateEventInput, type PatchEventInput } from '@/contracts/events';
import { sanitizeArticleHtml } from '@/lib/article-html';
import { getDb } from '@/prisma/db';

export type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

function runTransaction<T>(transaction: Tx | undefined, fn: (tx: Tx) => Promise<T>) { return transaction ? fn(transaction) : getDb().transaction(fn); }

type EventInput = CreateEventInput & { id: string };
type LockedEvent = EventInput & { updatedAt: Date };

function fields(event: EventInput, categoryId: string) {
  return {
    code: event.code, title: event.title, eventDate: event.date, categoryId,
    location: event.location, excerpt: event.excerpt, published: event.published,
    cover: JSON.parse(JSON.stringify(event.cover)),
  };
}

function details(event: EventInput) {
  const { youtubeId, ...video } = event.content.video;

  return {
    startTime: event.startTime, endTime: event.endTime, participantCount: event.participantCount,
    articleAuthor: event.content.article.author, articleHtml: sanitizeArticleHtml(event.content.article.bodyHtml),
    timeline: JSON.parse(JSON.stringify(event.content.timeline)),
    location: JSON.parse(JSON.stringify(event.content.location)), video: JSON.parse(JSON.stringify(video)),
    youtubeId: youtubeId ?? null,
  };
}

export async function lockEvent(tx: Tx, slug: string): Promise<LockedEvent | null> {
  const row = await tx.orm.public.Events.where({ slug }).forUpdate().first();

  if (!row) return null;
  const category = await tx.orm.public.EventCategories.where({ id: row.categoryId }).first();
  const detail = await tx.orm.public.EventDetails.where({ eventId: row.id }).forUpdate().first();

  if (!detail || !category) return null;
  const video = detail.video as Record<string, unknown>;
  const parsed = createEventSchema.parse({
    slug: row.slug, code: row.code, title: row.title, date: row.eventDate,
    category: category.name, location: row.location, excerpt: row.excerpt,
    published: row.published, cover: row.cover,
    startTime: detail.startTime.slice(0, 5), endTime: detail.endTime.slice(0, 5),
    participantCount: detail.participantCount,
    content: { article: { author: detail.articleAuthor, bodyHtml: detail.articleHtml },
      timeline: detail.timeline, location: detail.location,
      video: { ...video, ...(detail.youtubeId ? { youtubeId: detail.youtubeId } : {}) } },
  });

  return { ...parsed, id: row.id, updatedAt: row.updatedAt };
}

async function resolveCategory(tx: Tx, name: string) {
  // CMS transactions serialize category creation with the activity write.
  const existing = await tx.orm.public.EventCategories.where({ name }).first();

  if (existing) return existing.id;
  const id = randomUUID();

  await tx.orm.public.EventCategories.create({ id, name });

  return id;
}

export async function createEvent(input: CreateEventInput, transaction?: Tx) {
  const event = { ...createEventSchema.parse(input), id: randomUUID() };

  return runTransaction(transaction, async (tx) => {
    await tx.orm.public.Events.create({ id: event.id, slug: event.slug, ...fields(event, await resolveCategory(tx, event.category)) });
    await tx.orm.public.EventDetails.create({ eventId: event.id, ...details(event) });

    return { ...event, content: { ...event.content, article: { ...event.content.article, bodyHtml: sanitizeArticleHtml(event.content.article.bodyHtml) } } };
  });
}

export async function patchLockedEvent(tx: Tx, old: LockedEvent, patch: PatchEventInput, updatedAt: Date) {
  const { id, updatedAt: _version, ...editable } = old;

  void _version;
  const event = { ...createEventSchema.parse({ ...editable, ...patch }), id };

  await tx.orm.public.Events.where({ id: old.id }).update({ ...fields(event, await resolveCategory(tx, event.category)), updatedAt });
  const detail = details(event);

  if (event.content.article.bodyHtml === old.content.article.bodyHtml) {
    detail.articleHtml = old.content.article.bodyHtml;
  }
  await tx.orm.public.EventDetails.where({ eventId: old.id }).update(detail);

  return { ...event, content: { ...event.content, article: { ...event.content.article, bodyHtml: sanitizeArticleHtml(event.content.article.bodyHtml) } } };
}

export async function patchEvent(slug: string, patch: PatchEventInput, transaction?: Tx) {
  return runTransaction(transaction, async (tx) => {
    const old = await lockEvent(tx, slug);

    return old ? patchLockedEvent(tx, old, patch, new Date()) : null;
  });
}
