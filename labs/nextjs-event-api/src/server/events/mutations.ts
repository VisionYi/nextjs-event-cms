// 本機活動寫入邏輯：Route Handler 驗證 HTTP 輸入後呼叫這裡。
import 'server-only';
import { randomUUID } from 'node:crypto';
import { withTransaction } from '../db/pool';
import { createEventSchema, type CreateEventInput, type PatchEventInput } from '@/contracts/events';
import { sanitizeArticleHtml } from '@/lib/article-html';
import type { PoolClient } from 'pg';

type DevEvent = CreateEventInput & { id: string };

// 共用寫入函式接收交易內的 client，讓活動與詳情兩張表一起成功或一起回滾。
async function store(client: PoolClient, event: DevEvent, create: boolean) {
  const {
    id,
    slug,
    code,
    title,
    date,
    category,
    location,
    excerpt,
    published,
    cover,
    startTime,
    endTime,
    participantCount,
    story,
    photos,
    content,
  } = event;
  // HTML 即使通過資料形狀驗證，也要清理不允許的標籤和屬性。
  const article = { ...content.article, bodyHtml: sanitizeArticleHtml(content.article.bodyHtml) };

  // $n 搭配參數陣列傳資料；JSONB 內容序列化後再交給 PostgreSQL。
  if (create) {
    await client.query(
      'INSERT INTO events(id,slug,code,title,event_date,category,location,excerpt,published,cover) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [id, slug, code, title, date, category, location, excerpt, published, JSON.stringify(cover)],
    );
    await client.query(
      'INSERT INTO event_details(event_id,start_time,end_time,participant_count,story,article_title,article_author,article_html,photos,timeline,location,video,youtube_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
      [
        id,
        startTime,
        endTime,
        participantCount,
        story,
        article.title,
        article.author,
        article.bodyHtml,
        JSON.stringify(photos),
        JSON.stringify(content.timeline),
        JSON.stringify(content.location),
        JSON.stringify(content.video),
        content.video.youtubeId ?? null,
      ],
    );
  } else {
    await client.query(
      'UPDATE events SET code=$2,title=$3,event_date=$4,category=$5,location=$6,excerpt=$7,published=$8,cover=$9,updated_at=now() WHERE id=$1',
      [id, code, title, date, category, location, excerpt, published, JSON.stringify(cover)],
    );
    await client.query(
      'UPDATE event_details SET start_time=$2,end_time=$3,participant_count=$4,story=$5,article_title=$6,article_author=$7,article_html=$8,photos=$9,timeline=$10,location=$11,video=$12,youtube_id=$13 WHERE event_id=$1',
      [
        id,
        startTime,
        endTime,
        participantCount,
        story,
        article.title,
        article.author,
        article.bodyHtml,
        JSON.stringify(photos),
        JSON.stringify(content.timeline),
        JSON.stringify(content.location),
        JSON.stringify(content.video),
        content.video.youtubeId ?? null,
      ],
    );
  }

  return { ...event, content: { ...content, article } };
}

// FOR UPDATE 鎖定符合的兩表資料列直到交易結束，避免並發更新互相覆蓋。
// slug 是參數值；沒有活動時回傳 null。
async function locked(client: PoolClient, slug: string): Promise<DevEvent | null> {
  const { rows } = await client.query(
    'SELECT e.*, to_char(e.event_date,\'YYYY-MM-DD\') as date, to_char(d.start_time,\'HH24:MI\') as start_time, to_char(d.end_time,\'HH24:MI\') as end_time, d.participant_count,d.story,d.article_title,d.article_author,d.article_html,d.photos,d.timeline,d.location as detail_location,d.video,d.youtube_id FROM events e JOIN event_details d ON d.event_id=e.id WHERE e.slug=$1 FOR UPDATE OF e,d',
    [slug],
  );
  const r = rows[0];

  if (!r) return null;

  return {
    id: r.id,
    slug: r.slug,
    code: r.code,
    title: r.title,
    date: r.date,
    category: r.category,
    location: r.location,
    excerpt: r.excerpt,
    cover: r.cover,
    published: r.published,
    startTime: r.start_time,
    endTime: r.end_time,
    participantCount: r.participant_count,
    story: r.story,
    photos: r.photos,
    content: {
      article: { title: r.article_title, author: r.article_author, bodyHtml: r.article_html },
      timeline: r.timeline,
      location: r.detail_location,
      video: { ...r.video, ...(r.youtube_id ? { youtubeId: r.youtube_id } : {}) },
    },
  };
}

// 新增的 id 由伺服器產生；withTransaction 負責 BEGIN／COMMIT／ROLLBACK。
export async function createEvent(input: CreateEventInput) {
  return withTransaction((client) => store(client, { ...input, id: randomUUID() }, true));
}

// PATCH 合併頂層提供的欄位，再以完整 schema 驗證；巢狀群組提供時會整組替換。
export async function patchEvent(slug: string, patch: PatchEventInput) {
  return withTransaction(async (client) => {
    const old = await locked(client, slug);

    if (!old) return null;
    const { id, ...editable } = old;
    const next = createEventSchema.parse({ ...editable, ...patch });

    return store(client, { ...next, id }, false);
  });
}

// 刪除時先移除有外鍵的詳情，再刪主表；任一步失敗都會回滾。
export async function deleteEvent(slug: string) {
  return withTransaction(async (client) => {
    const old = await locked(client, slug);

    if (!old) return false;
    await client.query('DELETE FROM event_details WHERE event_id=$1', [old.id]);
    await client.query('DELETE FROM events WHERE id=$1', [old.id]);

    return true;
  });
}
