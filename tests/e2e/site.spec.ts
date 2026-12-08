import { test, expect } from '@playwright/test';
import pg from 'pg';
import { addAlbumFixture, removeAlbumFixtureFiles } from './fixtures/album';

test('搜尋、網址、活動詳情及照片分類', async ({ page }) => {
  expect([process.env.PGHOST, process.env.PGPORT, process.env.PGDATABASE]).toEqual(['127.0.0.1', '5444', 'event_cms_test']);
  const db = new pg.Client({ user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });
  const photos: string[] = [];

  await db.connect();
  try {
    for (let index = 0; index < 12; index++) {
      photos.push(await addAlbumFixture(db, 'forest', index % 2 === 0 ? '自然風景' : '人物合照', '照片 ' + index));
    }
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '重溫每一次真摯的相遇' })).toBeVisible();
    const search = page.getByRole('searchbox', { name: '搜尋活動名稱或地點' });

    await expect(search).toHaveCSS('height', '32px');
    await expect(page.getByRole('combobox', { name: '活動時間' })).toHaveCSS('height', '32px');
    const homeCategories = page.getByRole('group', { name: '活動分類' });

    await expect(homeCategories.getByRole('button', { name: /^全部/ })).toHaveAttribute('data-variant', 'secondary');
    await search.fill('森林');
    await expect(page.getByText('顯示 1 場活動')).toBeVisible();
    await expect(page).toHaveURL('/');
    await page
      .getByRole('link', { name: /森林筆記日/ })
      .last()
      .click();
    await expect(page).toHaveURL(/events\/forest/);
    await expect(page.getByRole('heading', { name: /森林筆記日/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /瀏覽更多精彩照片/ })).toBeVisible();
    await page.getByRole('button', { name: /瀏覽更多精彩照片/ }).click();
    await expect(page.getByRole('button', { name: /瀏覽更多精彩照片/ })).toHaveCount(0);
    const natureFilter = page.getByRole('group', { name: '照片分類' }).getByRole('button', { name: /自然風景/ });

    await expect(natureFilter).toHaveAttribute('data-variant', 'secondary');
    await natureFilter.hover();
    await expect(natureFilter).toHaveCSS('background-color', 'rgb(23, 105, 170)');
    await natureFilter.click();
    await expect(natureFilter).toHaveAttribute('aria-pressed', 'true');
    await expect(natureFilter).toHaveCSS('background-color', 'rgb(0, 80, 135)');
    expect((await page.request.get('/media/album-photos/' + photos[0] + '.webp')).status()).toBe(404);
  } finally {
    await db.query('DELETE FROM event_photos WHERE id=ANY($1)', [photos]);
    await db.query(`DELETE FROM event_photo_categories c WHERE c.event_id='forest'
      AND c.name IN ('自然風景','人物合照') AND NOT EXISTS (SELECT 1 FROM event_photos p WHERE p.category_id=c.id)`);
    await db.end();
    await removeAlbumFixtureFiles(photos);
  }
});
test('未預產生活動與不存在網址', async ({ page }) => {
  await page.goto('/events/hiking');
  await expect(page.getByRole('heading', { name: /丘陵散步日/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: /丘陵散步日/ })).toBeVisible();
  await page.goto('/events/not-real');
  await expect(page.getByRole('heading', { name: '找不到這個頁面' })).toBeVisible();
});

for (const width of [390, 768, 1440])
  test(`版面寬度 ${width} 無水平溢出`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/events/forest']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true);
    }
  });

test('中文組字不提前搜尋，重設會取消待提交內容', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('searchbox', { name: '搜尋活動名稱或地點' });

  await expect(search).toBeEnabled();
  await search.dispatchEvent('compositionstart');
  await search.fill('森林');
  await page.waitForTimeout(700);
  await expect(page.getByText('顯示 6 場活動')).toBeVisible();
  await search.dispatchEvent('compositionend', { data: '森林' });
  await expect(page.getByText('顯示 1 場活動')).toBeVisible();
  const clear = page.getByRole('button', { name: '清除篩選' });

  await expect(clear).toHaveCount(0);
  await search.fill('no-such-activity-fixture');
  await expect(clear).toBeVisible();
  await search.fill('示範活動空間');
  await clear.click();
  await page.waitForTimeout(700);
  await expect(page.getByText('顯示 6 場活動')).toBeVisible();
  await expect(search).toHaveValue('');
});

test('無 class 的文章標籤套用公開版型，表格在手機可橫向捲動', async ({ page }) => {
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') throw new Error('Refusing non-isolated database');
  const db = new pg.Client();

  await db.connect();
  const old = await db.query('SELECT article_html FROM event_details WHERE event_id=\'forest\'');

  try {
    await db.query('UPDATE event_details SET article_html=$1 WHERE event_id=\'forest\'', [
      '<h3>新文章標題</h3><p>新文章段落 <mark>重點</mark></p><blockquote><p>新文章引用</p></blockquote>' +
      '<ul><li>清單</li></ul><figure><img src="/images/demo-landscape-3.jpg" alt="野餐" width="512" height="279"><figcaption>圖說</figcaption></figure>' +
      '<table><caption>活動整理</caption><thead><tr><th scope="col">名稱</th></tr></thead><tbody><tr><td>森林活動</td></tr></tbody></table>',
    ]);
    await page.setViewportSize({ width: 390, height: 850 });
    await page.goto('/events/forest');
    const story = page.locator('.event-story__body');
    const scroll = story.getByRole('region', { name: '文章表格，可水平捲動' });

    await expect(story.locator('h3')).toHaveCSS('font-size', '22px');
    await expect(story.locator('p').first()).toHaveCSS('font-size', '16px');
    await expect(story.locator('blockquote p')).toHaveCSS('font-size', '20px');
    await expect(story.locator('mark')).toHaveCSS('font-weight', '700');
    await expect(story.locator('ul')).toHaveCSS('list-style-type', 'disc');
    await expect(story.locator('figcaption')).toHaveCSS('text-align', 'center');
    await expect(scroll.getByRole('table', { name: '活動整理' })).toBeVisible();
    await expect(scroll).toHaveAttribute('tabindex', '0');
    expect(await scroll.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await db.query('UPDATE event_details SET article_html=$1 WHERE event_id=\'forest\'', [old.rows[0].article_html]);
    await db.end();
  }
});

test('重新載入活動時讀取最新資料並重置暫存篩選', async ({ page }) => {
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') throw new Error('Refusing non-isolated database');
  const db = new pg.Client();

  await db.connect();
  const old = await db.query('SELECT title FROM events WHERE id=\'forest\'');

  try {
    await page.goto('/');
    const search = page.getByRole('searchbox', { name: '搜尋活動名稱或地點' });

    await search.fill('森林');
    await expect(page.getByText('顯示 1 場活動')).toBeVisible();
    await db.query('UPDATE events SET title=$1 WHERE id=\'forest\'', ['森林測試更新']);
    await page.reload();
    await expect(page.getByRole('link', { name: /森林測試更新/ }).last()).toBeVisible();
    await expect(search).toHaveValue('');
  } finally {
    await db.query('UPDATE events SET title=$1 WHERE id=\'forest\'', [old.rows[0].title]);
    await db.end();
  }
});

test('手動重新整理遇到活動載入失敗時顯示提示', async ({ page }) => {
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') throw new Error('Refusing non-isolated database');
  const db = new pg.Client();

  await db.connect();
  const old = await db.query('SELECT cover FROM events WHERE id=\'forest\'');

  try {
    await page.goto('/');
    await expect(page.locator('a[href="/events/forest"]').last()).toBeVisible();
    await db.query('UPDATE events SET cover=$1 WHERE id=\'forest\'', [JSON.stringify({})]);
    await page.reload();
    await expect(page.getByText('活動載入失敗，請重新整理頁面。')).toBeVisible();
  } finally {
    await db.query('UPDATE events SET cover=$1 WHERE id=\'forest\'', [JSON.stringify(old.rows[0].cover)]);
    await db.end();
  }
});

test('SSR 初始資料不會請求活動 API', async ({ page }) => {
  let calls = 0;

  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/events') calls++;
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '重新載入活動' })).toHaveCount(0);
  expect(calls).toBe(0);
});


test('活動使用摘要，活動負責人與區塊標題同列', async ({ page }) => {
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') throw Error('Refusing non-test DB');
  const client = new pg.Client();

  await client.connect();
  try {
    const { rows } = await client.query('SELECT excerpt,article_author FROM events e JOIN event_details d ON d.event_id=e.id WHERE e.slug=\'forest\'');

    await page.goto('/events/forest');
    await expect(page.locator('.event-hero__subtitle')).toHaveText(rows[0].excerpt);
    await expect(page.locator('.event-story__title')).toHaveCount(0);
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(page.locator('.event-story__eyebrow')).toBeVisible();
      const title = await page.locator('.event-story__eyebrow').boundingBox();

      expect(title).not.toBeNull();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    }
  } finally {
    await client.end();
  }
});
