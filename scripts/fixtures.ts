// Fictional examples created for this portfolio. All IDs are stable across clean installs.
import { DEFAULT_EVENT_COVER, IMAGE_ASSETS } from '@/lib/image-assets';

const demoEvents = [
  ['forest', '森林筆記示範日', '自然探索', '2026-10-03'],
  ['hiking', '丘陵散步示範日', '自然探索', '2026-09-19'],
  ['charity', '社區共作示範日', '社區活動', '2026-08-15'],
  ['craft', '紙藝工坊示範日', '手作體驗', '2026-07-18'],
  ['river', '河岸觀察示範日', '戶外活動', '2026-06-20'],
  ['seminar', '故事分享示範日', '交流聚會', '2026-05-16'],
  ['demo-exhibit', '小小成果展示日', '社區活動', '2026-04-18'],
] as const;

export const EVENTS = demoEvents.map(([id, title, category, date], index) => ({
  id, slug: id, code: 'DEMO-' + id.toUpperCase(), title, category, date,
  startTime: '08:30', endTime: '12:00', participantCount: 12,
  published: true, location: '示範活動空間', excerpt: '作品演示用的合成活動資料。',
  cover: IMAGE_ASSETS[index % IMAGE_ASSETS.length],
}));

export const DETAIL = {
  article: { author: '示範編輯', bodyHtml: '<p>這是一份為作品集撰寫的示範活動紀實。內容用來驗證草稿、發布和公開閱讀流程。</p>' },
  timeline: [{ time: '09:00', title: '集合與開場', description: '示範時間軸' }],
  location: { title: '示範活動空間', address: '', reminder: '' },
  video: { image: DEFAULT_EVENT_COVER, description: '' },
};
