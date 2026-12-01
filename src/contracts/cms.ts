import { z } from 'zod';
import { createEventSchema, timelineItemSchema } from './events';
import { parseYouTubeId } from '@/lib/event-media';

export const cmsFields = z
  .object(createEventSchema.shape)
  .omit({ slug: true, code: true, cover: true, content: true, published: true })
  .extend({
    code: z.string().optional(),
    resetVideoCover: z.boolean().optional(),
    resetCover: z.boolean().optional(),
    timeline: z.array(timelineItemSchema.extend({
      title: z.string().trim().min(1, '請輸入時間軸標題。'),
    })).optional(),
    video: z.object({
      url: z.string().trim().refine(
        (value) => parseYouTubeId(value) !== undefined,
        '請輸入有效的 HTTPS YouTube 影片連結。',
      ),
      description: z.string(),
    }).strict().optional(),
    article: z
      .object({
        author: z.string().min(1),
        bodyHtml: z.string().max(500000),
      })
      .strict(),
  })
  .strict()
  .refine((v) => v.endTime > v.startTime, { path: ['endTime'], message: '結束時間須晚於開始時間。' });

export type CmsFields = z.infer<typeof cmsFields>;
