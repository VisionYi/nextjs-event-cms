// 公開活動讀取層：把資料庫列整理成頁面與 API 使用的資料格式。
import 'server-only';
import { getPool } from '../db/pool';
import type { EventDetail, EventSummary } from '../../lib/types';

// 固定選取公開欄位；日期在 PostgreSQL 格式化為日曆字串，避免時區轉換造成跨日。
const summaryFields = `e.id, e.slug, e.code, e.title, to_char(e.event_date, 'YYYY-MM-DD') AS date,
 e.category, e.location, e.excerpt, e.cover`;

type SummaryRow = EventSummary;

// 資料庫 JSONB 是執行時資料，TypeScript 型別本身不會驗證其內容。
// 這裡檢查 UI 必要的圖片、文字與清單結構，並非完整 schema 驗證。
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isImage(value: unknown): boolean {
  return (
    isObject(value) &&
    typeof value.src === 'string' &&
    typeof value.alt === 'string' &&
    typeof value.width === 'number' &&
    value.width > 0 &&
    typeof value.height === 'number' &&
    value.height > 0
  );
}

function hasStrings(value: unknown, keys: string[]): boolean {
  return isObject(value) && keys.every((key) => typeof value[key] === 'string');
}

// 只列已發布活動；固定排序讓日期相同的活動仍有穩定順序。
// $1 對應參數陣列中的 slug，使用者輸入不會成為 SQL 語法。
// JOIN 連接活動摘要與詳情；不存在或未發布時回傳 null。
export async function getEvents(): Promise<EventSummary[]> {
  const { rows } = await getPool().query<SummaryRow>(
    `SELECT ${summaryFields} FROM events e WHERE e.published = true ORDER BY e.event_date DESC, e.id`,
  );

  if (rows.some((row) => !isImage(row.cover))) throw new Error('Invalid activity data');

  return rows;
}

export async function getEvent(slug: string): Promise<EventDetail | null> {
  const { rows } = await getPool().query(
    `SELECT ${summaryFields},
    to_char(d.start_time, 'HH24:MI') AS "startTime", to_char(d.end_time, 'HH24:MI') AS "endTime",
    d.participant_count AS "participantCount", d.story, d.photos, d.article_title, d.article_author,
    d.article_html, d.timeline, d.location AS detail_location, d.video, d.youtube_id
    FROM events e JOIN event_details d ON d.event_id = e.id WHERE e.published = true AND e.slug = $1`,
    [slug],
  );
  const row = rows[0];

  if (!row) return null;
  if (
    !isImage(row.cover) ||
    !Array.isArray(row.photos) ||
    !row.photos.every(
      (photo: unknown) => isImage(photo) && hasStrings(photo, ['id', 'category']),
    ) ||
    !Array.isArray(row.timeline) ||
    !row.timeline.every((item: unknown) => hasStrings(item, ['time', 'title', 'description'])) ||
    !hasStrings(row.detail_location, ['title', 'address', 'reminder']) ||
    !hasStrings(row.video, ['description']) ||
    !isImage(row.video.image)
  )
    throw new Error('Invalid activity data');

  // 明確挑選要回傳的欄位並轉成 DTO；SQL NULL 的 youtube_id 不加入可選欄位。
  return {
    id: row.id,
    slug: row.slug,
    code: row.code,
    title: row.title,
    date: row.date,
    category: row.category,
    location: row.location,
    excerpt: row.excerpt,
    cover: row.cover,
    startTime: row.startTime,
    endTime: row.endTime,
    participantCount: row.participantCount,
    story: row.story,
    photos: row.photos,
    content: {
      article: { title: row.article_title, author: row.article_author, bodyHtml: row.article_html },
      timeline: row.timeline,
      location: row.detail_location,
      video: { ...row.video, ...(row.youtube_id ? { youtubeId: row.youtube_id } : {}) },
    },
  };
}
