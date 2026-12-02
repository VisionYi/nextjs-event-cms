import { IMAGE_ASSETS } from '@/lib/image-assets';

export const EVENTS = ['forest', 'hiking', 'craft'].map((id, index) => ({
  id, code: 'LAB-' + (index + 1), title: ['森林觀察演練', '丘陵散步演練', '紙藝手作演練'][index],
  date: '2026-10-03', category: '示範', location: '示範空間', excerpt: 'Route Handler 練習用合成資料。',
  startTime: '08:30', endTime: '12:00', participantCount: 12, published: index < 2,
  cover: IMAGE_ASSETS[0], story: '', photos: [],
}));

export const DETAIL = {
  article: { title: '示範紀錄', author: '練習作者', bodyHtml: '<p>路由練習用的合成活動。</p>' },
  timeline: [],
  location: { title: '示範空間', address: '', reminder: '' },
  video: { image: IMAGE_ASSETS[0], description: '' },
};
