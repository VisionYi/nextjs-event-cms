import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import pg from 'pg';
import { addAlbumFixture, removeAlbumFixtureFiles } from './fixtures/album';

test('近期影片取前三部，首頁點播才載入，詳情點擊開啟燈箱，活動卡顯示媒體數', async ({ page, context }) => {
  test.setTimeout(60_000);
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') {
    throw new Error('Refusing non-test DB');
  }
  const db = new pg.Client();
  const prefix = 'p75-video-' + randomUUID();
  const ids = ['a', 'b', 'c', 'd', 'draft'].map((suffix) => prefix + '-' + suffix);
  const titles = ['影片活動甲', '影片活動乙', '影片活動丙', '影片活動丁', '影片活動草稿'];
  const dates = ['2035-02-01', '2035-02-01', '2035-01-31', '2035-01-30', '2036-01-01'];
  const videoIds = ['testVideo01', 'testVideo02', 'testVideo03', 'testVideo04', 'testVideo05'];
  const embedPaths = videoIds.map((id) => '/embed/' + id);
  const requests: string[] = [];
  const photoIds: string[] = [];
  const section = page.getByRole('region', { name: '最近的活動精選影片' });
  const cards = section.locator('.video-card');
  const detail = page.getByRole('region', { name: '活動精華影片' });
  const players = section.locator('[data-slot="video-player"]');
  const mediaCounts = (index: number) => page.locator('.event-card')
    .filter({ has: page.getByRole('heading', { name: titles[index], exact: true }) })
    .getByRole('list', { name: '活動媒體數量' });

  await context.route(/^https?:\/\/[^/]*(?:youtube(?:-nocookie)?\.com|ytimg\.com|googlevideo\.com)(?:\/|$)/, async (route) => {
    requests.push(new URL(route.request().url()).pathname);
    await route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<p>測試播放器</p>' });
  });
  await page.setViewportSize({ width: 390, height: 320 });
  await db.connect();
  try {
    for (const [index, id] of ids.entries()) {
      await db.query(`
        INSERT INTO events (id,slug,code,title,event_date,category_id,location,excerpt,published,cover)
        SELECT $1,$1,code,$2,$3,category_id,location,excerpt,$4,cover FROM events WHERE id='forest'
      `, [id, titles[index], dates[index], index < 4]);
      await db.query(`
        INSERT INTO event_details (event_id,start_time,end_time,participant_count,article_author,article_html,timeline,location,video)
        SELECT $1,start_time,end_time,participant_count,article_author,article_html,timeline,location,
               video || jsonb_build_object('description', $2::text) FROM event_details WHERE event_id='forest'
      `, [id, '影片描述 ' + (index + 1)]);
      if (index === 1) photoIds.push(await addAlbumFixture(db, id, '自然風景', '測試影片活動照片'));
    }
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '重溫每一次真摯的相遇' })).toBeVisible();
    await expect(section).toHaveCount(0);
    await expect(mediaCounts(0)).toHaveCount(0);
    await expect(mediaCounts(1).getByRole('listitem')).toHaveText(['照片 1 張']);
    expect(requests).toEqual([]);

    await db.query('UPDATE event_details SET youtube_id=$1 WHERE event_id=$2', [videoIds[4], ids[4]]);
    await db.query('UPDATE event_details SET youtube_id=$1 WHERE event_id=$2', [videoIds[0], ids[0]]);
    await page.reload();
    await expect(cards.getByRole('heading')).toHaveText([titles[0]]);
    await expect(page.getByText('部精選影片').locator('..')).toContainText('1');
    for (const index of [1, 2, 3]) {
      await db.query('UPDATE event_details SET youtube_id=$1 WHERE event_id=$2', [videoIds[index], ids[index]]);
    }
    await page.reload();
    await expect(cards.getByRole('heading')).toHaveText(titles.slice(0, 3));
    await expect(cards.first().locator('time')).toHaveAttribute('datetime', dates[0]);
    await expect(cards.first().getByText('影片描述 1')).toBeVisible();
    await expect(mediaCounts(0).getByRole('listitem')).toHaveText(['影片 1 部']);
    await expect(mediaCounts(1).getByRole('listitem')).toHaveText(['照片 1 張', '影片 1 部']);
    await expect(mediaCounts(3).getByRole('listitem')).toHaveText(['影片 1 部']);
    await expect(section.locator('iframe')).toHaveCount(0);
    expect(requests).toEqual([]);

    const initialBox = (await players.first().boundingBox())!;

    expect(initialBox.width / initialBox.height).toBeCloseTo(16 / 9, 2);
    for (const index of [0, 1, 2]) {
      const player = players.nth(index);
      const trigger = player.getByRole('button', { name: '播放' + titles[index] + '精選影片' });

      await player.scrollIntoViewIfNeeded();
      expect(requests).toEqual(embedPaths.slice(0, index));
      await trigger.click();
      const dialog = page.getByRole('dialog');
      const frame = dialog.locator('iframe');

      await expect(frame).toHaveAttribute('src', 'https://www.youtube-nocookie.com' + embedPaths[index] + '?autoplay=1&playsinline=1');
      await expect.poll(() => requests.slice()).toEqual(embedPaths.slice(0, index + 1));
      await dialog.getByRole('button', { name: '關閉', exact: true }).click();
      await expect(page.locator('.video-lightbox iframe')).toHaveCount(0);
      await expect(trigger).toBeFocused();
    }
    expect((await players.first().boundingBox())?.height).toBe(initialBox.height);

    requests.length = 0;
    await page.goto('/events/' + ids[0]);
    const trigger = detail.getByRole('button', { name: '播放活動精華影片' });

    await trigger.scrollIntoViewIfNeeded();
    expect(requests).toEqual([]);
    await trigger.click();
    await expect(page.frameLocator('.video-lightbox iframe').getByText('測試播放器')).toBeVisible();
    expect(requests).toEqual([embedPaths[0]]);
    await page.getByRole('dialog').getByRole('button', { name: '關閉', exact: true }).click();

    await db.query('UPDATE event_details SET youtube_id=NULL WHERE event_id=$1', [ids[0]]);
    await page.goto('/');
    await expect(cards.getByRole('heading')).toHaveText(titles.slice(1, 4));
    await expect(mediaCounts(0)).toHaveCount(0);
    await db.query('UPDATE events SET published=false WHERE id=$1', [ids[1]]);
    await page.reload();
    await expect(cards.getByRole('heading')).toHaveText(titles.slice(2, 4));
  } finally {
    await db.query('DELETE FROM event_details WHERE event_id=ANY($1)', [ids]);
    await db.query('DELETE FROM events WHERE id=ANY($1)', [ids]);
    await db.end();
    await removeAlbumFixtureFiles(photoIds);
  }
});
