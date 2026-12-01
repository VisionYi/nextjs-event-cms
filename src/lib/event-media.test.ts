import { describe, expect, it } from 'vitest';
import { cmsFields } from '@/contracts/cms';
import { parseYouTubeId, sortTimeline } from './event-media';

describe('活動影片與時間軸輸入', () => {
  it.each([
    ' https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=15 ',
    'https://youtu.be/dQw4w9WgXcQ?si=example',
    'https://youtube.com/shorts/dQw4w9WgXcQ',
  ])('從 %s 取出影片 ID', (url) => {
    expect(parseYouTubeId(url)).toBe('dQw4w9WgXcQ');
  });

  it.each([
    'http://youtu.be/dQw4w9WgXcQ',
    'https://www.youtube.com.example/watch?v=dQw4w9WgXcQ',
    'https://someone@www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/invalid',
    'https://youtube.com/watch?v=dQw4w9WgXcQ&v=invalid',
  ])('拒絕 %s', (url) => {
    expect(cmsFields.shape.video.safeParse({ url, description: '' }).success).toBe(false);
  });

  it('接受清空影片與時間軸，拒絕無效時間和空白標題', () => {
    const timeline = cmsFields.shape.timeline;

    expect(parseYouTubeId('  ')).toBeNull();
    expect(timeline.parse([])).toEqual([]);
    expect(timeline.safeParse([{ time: '25:00', title: '活動', description: '' }]).success).toBe(false);
    expect(timeline.safeParse([{ time: '10:00', title: ' ', description: '' }]).success).toBe(false);
  });

  it('依時間排序並保留同時段的輸入順序', () => {
    const items = [
      { time: '14:00', title: '第一組' },
      { time: '09:00', title: '報到' },
      { time: '14:00', title: '第二組' },
    ];

    expect(sortTimeline(items).map((item) => item.title)).toEqual(['報到', '第一組', '第二組']);
    expect(items[0].title).toBe('第一組');
  });
});
