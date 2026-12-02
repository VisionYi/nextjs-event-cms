import { z } from 'zod';

const image = z
  .object({
    src: z
      .string()
      .regex(/^\/images\/[a-zA-Z0-9._/-]+$/)
      .refine((s) => !s.includes('..')),
    alt: z.string().max(500),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    position: z.string().optional(),
  })
  .strict();

const photo = image.extend({ id: z.string().min(1), category: z.string().min(1) }).strict();
const timeline = z
  .object({
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    title: z.string().min(1),
    description: z.string(),
  })
  .strict();

const location = z
  .object({ title: z.string(), address: z.string(), reminder: z.string() })
  .strict();

const video = z
  .object({
    image,
    description: z.string(),
    youtubeId: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{11}$/)
      .optional(),
  })
  .strict();

const article = z
  .object({ title: z.string().min(1), author: z.string().min(1), bodyHtml: z.string().max(500000) })
  .strict();

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const fields = {
  code: z.string().min(1),
  title: z.string().min(1),
  date: z.iso.date(),
  category: z.string().min(1),
  location: z.string().min(1),
  excerpt: z.string(),
  cover: image,
  startTime: time,
  endTime: time,
  participantCount: z.number().int().nonnegative(),
  story: z.string(),
  photos: z.array(photo),
  content: z.object({ article, timeline: z.array(timeline), location, video }).strict(),
  published: z.boolean(),
};

export const slugSchema = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const createEventSchema = z
  .object({ slug: slugSchema, ...fields, published: fields.published.default(false) })
  .strict()
  .refine((v) => v.endTime > v.startTime, { message: '結束時間須晚於開始時間', path: ['endTime'] });

export const patchEventSchema = z
  .object(fields)
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: '請提供修改欄位' });

export type CreateEventInput = z.infer<typeof createEventSchema>;

export type PatchEventInput = z.infer<typeof patchEventSchema>;

export const eventSummarySchema = z
  .object({
    id: z.string(),
    slug: slugSchema,
    code: fields.code,
    title: fields.title,
    date: fields.date,
    category: fields.category,
    location: fields.location,
    excerpt: fields.excerpt,
    cover: fields.cover,
  })
  .strict();

export const eventDetailSchema = z
  .object({ id: z.string(), slug: slugSchema, ...fields })
  .omit({ published: true })
  .strict();

export const devEventSchema = z.object({ id: z.string(), slug: slugSchema, ...fields }).strict();
