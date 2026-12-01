// Fictional examples created for this portfolio. All IDs are stable across clean installs.
import { DEFAULT_EVENT_COVER, IMAGE_ASSETS } from '@/lib/image-assets';

const demoEvents = [
  ['forest', '森林筆記日', '自然探索', '2026-10-03'],
  ['hiking', '丘陵散步日', '自然探索', '2026-09-19'],
  ['charity', '社區共作日', '社區活動', '2026-08-15'],
  ['craft', '紙藝工坊日', '手作體驗', '2026-07-18'],
  ['river', '河岸觀察日', '戶外活動', '2026-06-20'],
  ['seminar', '故事分享日', '交流聚會', '2026-05-16'],
  ['community-exhibit', '小小成果展示日', '社區活動', '2026-04-18'],
] as const;

export const EVENTS = demoEvents.map(([id, title, category, date], index) => ({
  id, slug: id, code: 'EH-' + id.toUpperCase(), title, category, date,
  startTime: '08:30', endTime: '12:00', participantCount: 12,
  published: true, location: '社區活動中心', excerpt: '在週末相聚，分享沿途的發現與回憶。',
  cover: IMAGE_ASSETS[index % IMAGE_ASSETS.length],
}));

export const DETAIL = {
  article: { author: '活動編輯部', bodyHtml: '<p>晨間集合後，夥伴們沿著步道出發，午後回到活動中心分享旅程中的發現。</p>' },
  timeline: [{ time: '09:00', title: '集合與開場', description: '和夥伴會合，整理活動裝備' }],
  location: { title: '社區活動中心', address: '', reminder: '' },
  video: { image: DEFAULT_EVENT_COVER, description: '' },
};
