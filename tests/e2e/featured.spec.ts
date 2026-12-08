import { test, expect, type Locator } from '@playwright/test';
import { createHmac, randomUUID } from 'node:crypto';
import pg from 'pg';
import { addAlbumFixture, removeAlbumFixtureFiles } from './fixtures/album';
import { ROLES } from '../../src/lib/constants';

function isFirstSlide(card: Locator) {
  return card.evaluate((element) => {
    const viewport = element.closest('[data-slot="carousel-content"]');

    return !!viewport && Math.abs(element.getBoundingClientRect().left - viewport.getBoundingClientRect().left) < 3;
  });
}

async function expectAlbumToFitTile(album: Locator) {
  await expect.poll(() => album.evaluate((element) => {
    const tile = element.closest('.album-grid__item')!.getBoundingClientRect();
    const media = [...element.querySelectorAll('[data-slot="carousel-content"], .album-card, .album-card__image')];

    return media.length > 0 && media.every((item) => {
      const rect = item.getBoundingClientRect();

      return Math.abs(rect.height - tile.height) < 1 && Math.abs(rect.width - tile.width) < 1;
    });
  })).toBe(true);
}

test('管理員精選、首頁雙輪播與手機滑動', async ({ page, context, browser, baseURL }) => {
  test.setTimeout(90_000);
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') {
    throw new Error('Refusing non-test DB');
  }
  const client = new pg.Client();
  const owner = new pg.Client({ user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });
  const id = 'p75-e2e-' + randomUUID();
  const ids = ['a', 'b', 'c', 'd'].map((key) => id + '-' + key);
  const photosByEvent = new Map<string, string[]>();
  const titles = ['P7.5 最新活動', 'P7.5 同年活動', 'P7.5 前一場活動', 'P7.5 前兩場活動'];
  const token = randomUUID();
  const signature = createHmac('sha256', 'isolated-e2e-secret-at-least-32-characters').update(token).digest('base64');
  const guestContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const guest = await guestContext.newPage();
  const hero = guest.getByRole('region', { name: '最新年度相聚記事' });
  const albums = guest.getByRole('region', { name: '最近的精選回憶相簿' });
  const activityAlbum = (index: number) => albums.getByRole('region', { name: titles[index], exact: true });
  const activityCards = guest.locator('.activity-list .event-card');
  const activityCard = (index: number) => activityCards.filter({ has: guest.getByRole('heading', { name: titles[index], exact: true }) });
  const featuredActivities = guest.getByRole('button', { name: '精選活動', exact: true });

  await client.connect();
  await owner.connect();
  try {
    await client.query('INSERT INTO auth_users (id,name,email,email_verified,created_at,updated_at) VALUES ($1,$2,$3,true,now(),now())', [id, 'P7.5 管理員', id + '@example.test']);
    await client.query('INSERT INTO members (id,email,role,active,user_id,full_name,nickname) VALUES ($1,$2,$3,true,$1,$1,$4)', [id, id + '@example.test', ROLES.admin, '精選管理員']);
    await client.query('INSERT INTO auth_sessions (id,token,user_id,created_at,updated_at,expires_at) VALUES ($1,$2,$1,now(),now(),now()+interval \'1 day\')', [id, token]);
    await context.addCookies([{
      name: 'better-auth.session_token', value: token + '.' + signature, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax',
    }]);

    for (const [index, slug] of ids.entries()) {
      await client.query(`
        INSERT INTO events (id,slug,code,title,event_date,category_id,location,excerpt,published,cover)
        SELECT $1,$1,code,$2,$3,category_id,location,excerpt,$4,cover FROM events WHERE id='forest'
      `, [slug, titles[index], '2035-01-0' + (4 - index), index > 0]);
      await client.query(`
        INSERT INTO event_details (event_id,start_time,end_time,participant_count,article_author,article_html,timeline,location,video)
        SELECT $1,start_time,end_time,participant_count,article_author,article_html,timeline,location,video
        FROM event_details WHERE event_id='forest'
      `, [slug]);
      const photos: string[] = [];

      photosByEvent.set(slug, photos);
      for (let position = 0; position < (index === 0 ? 4 : 1); position++) {
        const category = position % 2 === 0 ? '人物合照' : '自然風景';

        photos.push(await addAlbumFixture(client, slug, category, '測試摘要 ' + position, position === 1));
      }
      await client.query('UPDATE event_details SET album_order=$2 WHERE event_id=$1',
        [slug, JSON.stringify(photos.map((id) => 'upload:' + id))]);
    }
    await guest.goto('/');
    await expect(guest.getByRole('heading', { name: '重溫每一次真摯的相遇' })).toBeVisible();
    await expect(hero).toHaveCount(0);
    await expect(albums).toHaveCount(0);
    await expect(guest.getByRole('link', { name: '瀏覽回憶相簿' })).toHaveCount(0);

    const openAdminList = async () => {
      await page.goto('/admin/events');
      await page.getByRole('searchbox', { name: '搜尋活動' }).fill(id);
    };
    const eventStar = (index: number) => page.getByRole('button', { name: '首頁精選 ' + titles[index], exact: true });
    const photoStar = (position: number) => page.getByRole('button', { name: '首頁精選照片：測試摘要 ' + position, exact: true });

    await openAdminList();
    await expect(eventStar(0)).toHaveAttribute('aria-pressed', 'false');
    await eventStar(0).click();
    await expect(eventStar(0)).toHaveAttribute('aria-pressed', 'true');
    await expect(eventStar(0).locator('svg')).toHaveCSS('fill', 'rgb(255, 210, 60)');
    await page.goto('/admin/events/' + ids[0] + '/edit');
    for (const index of [0, 1, 2]) {
      await photoStar(index).click();
      await expect(photoStar(index)).toHaveAttribute('aria-pressed', 'true');
    }
    const featuredFilter = page.getByRole('group', { name: '照片分類' }).getByRole('button').last();

    await expect(featuredFilter).toHaveText('精選 3/3');
    await expect(featuredFilter).toHaveAttribute('data-variant', 'warning');
    await expect(featuredFilter).toHaveCSS('background-color', 'rgb(255, 223, 194)');
    await expect(page.locator('.photo-card__category[data-slot=badge]').first()).toHaveText('人物合照');
    await expect(page.getByText('已選滿 3 張，取消一張即可更換')).toHaveCount(0);
    await expect(photoStar(3)).toBeDisabled();
    await expect(photoStar(3)).toHaveAttribute('title', '已選滿 3 張，取消一張即可更換');
    await expect(photoStar(0)).toHaveCSS('border-top-width', '0px');
    await expect(photoStar(0)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(photoStar(0).locator('svg')).toHaveCSS('fill', 'rgb(255, 210, 60)');
    await page.reload();
    await featuredFilter.click();
    await expect(featuredFilter).toHaveCSS('background-color', 'rgb(255, 210, 60)');
    const peopleFilter = page.getByRole('button', { name: /^人物合照/ });

    await expect(peopleFilter).toHaveAttribute('data-variant', 'secondary');
    await peopleFilter.click();
    await expect(peopleFilter).toHaveCSS('background-color', 'rgb(0, 80, 135)');
    await expect(page.getByRole('button', { name: /^首頁精選照片：/ })).toHaveCount(2);
    await photoStar(2).click();
    await expect(photoStar(2)).toHaveCount(0);
    await expect(featuredFilter).toHaveText('精選 2/3');
    await expect(featuredFilter).toBeFocused();

    await guest.reload();
    await expect(guest.getByRole('heading', { name: '重溫每一次真摯的相遇' })).toBeVisible();
    await expect(hero).toHaveCount(0);
    await expect(albums).toHaveCount(0);
    await expect(featuredActivities).toHaveText('精選活動');

    await openAdminList();
    await expect(eventStar(0)).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '發布 ' + titles[0], exact: true }).click();
    await expect(page.getByRole('button', { name: '下架 ' + titles[0], exact: true })).toBeVisible();
    await guest.reload();
    await expect(hero.getByRole('link', { name: titles[0], exact: true })).toHaveAttribute('href', '/events/' + ids[0]);
    await expect(hero.getByRole('button')).toHaveCount(0);
    await expect(featuredActivities).toHaveText('精選活動');
    await expect(featuredActivities).toHaveAttribute('data-variant', 'warning');
    const featuredBadge = activityCard(0).locator('.event-card__categories [data-slot="badge"]').getByText('精選活動', { exact: true });

    await expect(featuredBadge).toHaveCSS('background-color', 'rgb(255, 223, 194)');
    await expect(activityCard(1).getByText('精選活動', { exact: true })).toHaveCount(0);
    await featuredActivities.click();
    await expect(guest).toHaveURL('/');
    await expect(featuredActivities).toHaveAttribute('aria-pressed', 'true');
    await expect(activityCards).toHaveCount(1);
    await featuredActivities.click();
    await expect(guest).toHaveURL('/');
    await expect(activityCard(1)).toBeVisible();
    await expect(activityAlbum(0).locator('[data-slot="carousel-item"]')).toHaveCount(2);
    await expect(activityAlbum(0).locator('time').first()).toHaveAttribute('datetime', '2035-01-04');
    await expect(activityAlbum(0).getByRole('button', { name: '下一張' })).toBeEnabled();
    const albumButton = guest.getByRole('link', { name: '瀏覽回憶相簿' });

    await expect(albumButton).toHaveAttribute('href', '/#albums');
    await expect(albumButton).toHaveCSS('height', '40px');
    await expect(albumButton).toHaveCSS('font-size', '16px');
    await expect(albumButton).toHaveCSS('padding', '8px 16px');
    await activityAlbum(0).getByRole('link').first().click();
    await expect(guest).toHaveURL('/events/' + ids[0] + '#event-album');
    await expect(guest.locator('#event-album')).toBeInViewport();

    await eventStar(1).click();
    await expect(eventStar(1)).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/admin/events/' + ids[1] + '/edit');
    await photoStar(0).click();
    await expect(photoStar(0)).toHaveAttribute('aria-pressed', 'true');
    await guest.goto('/');
    const newest = hero.getByRole('link', { name: titles[0], exact: true });
    const next = hero.getByRole('link', { name: titles[1], exact: true });
    const firstPhoto = activityAlbum(0).getByRole('link').filter({ hasText: '測試摘要 0' });
    const nextPhoto = activityAlbum(0).getByRole('link').filter({ hasText: '測試摘要 1' });

    await expect(activityAlbum(1).getByRole('button')).toHaveCount(0);

    await expect.poll(() => isFirstSlide(newest)).toBe(true);
    await hero.getByRole('button', { name: '下一張' }).click();
    await expect.poll(() => isFirstSlide(next)).toBe(true);
    await hero.press('ArrowLeft');
    await expect.poll(() => isFirstSlide(newest)).toBe(true);
    await hero.press('ArrowRight');
    await expect.poll(() => isFirstSlide(next)).toBe(true);

    const viewport = activityAlbum(0).locator('[data-slot="carousel-content"]');

    await viewport.scrollIntoViewIfNeeded();
    const box = (await viewport.boundingBox())!;
    const mobileTile = (await activityAlbum(0).locator('xpath=ancestor::li').boundingBox())!;

    expect(mobileTile.width / mobileTile.height).toBeCloseTo(4 / 3, 2);
    await expectAlbumToFitTile(activityAlbum(0));
    const cdp = await guestContext.newCDPSession(guest);
    const point = { x: Math.round(box.x + box.width * 0.8), y: Math.round(box.y + box.height * 0.5) };

    await expect.poll(() => isFirstSlide(firstPhoto)).toBe(true);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    for (let step = 1; step <= 6; step++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ ...point, x: Math.round(point.x - box.width * 0.1 * step) }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => isFirstSlide(nextPhoto)).toBe(true);
    await expectAlbumToFitTile(activityAlbum(0));

    for (const id of ids.slice(2)) {
      await client.query('UPDATE event_details SET featured_photo_keys=$1 WHERE event_id=$2',
        [JSON.stringify(['upload:' + photosByEvent.get(id)![0]]), id]);
    }
    const wide = await browser.newPage({ baseURL });

    try {
      for (const width of [768, 1148, 1440]) {
        await wide.setViewportSize({ width, height: 900 });
        await wide.mouse.move(0, 0);
        await wide.goto('/');
        const wideAlbums = wide.getByRole('region', { name: '最近的精選回憶相簿' });
        const entries = wideAlbums.locator('.album-grid__item');

        await expect(entries).toHaveCount(4);
        const [lead, side, third, lower] = await entries.evaluateAll((items) =>
          items.map((element) => element.getBoundingClientRect().toJSON()));

        expect(lead.width).toBeCloseTo(side.width, 0);
        expect(lead.height).toBeGreaterThan(side.height * 2);
        expect(side.top).toBe(lead.top);
        expect(third.top).toBeGreaterThan(side.top);
        expect(lower.top).toBe(third.top);
        expect(third.width).toBeCloseTo(lower.width, 0);
        expect(side.width).toBeGreaterThan(third.width * 2);
        const firstEntry = entries.first();
        const controls = firstEntry.locator('.home-carousel-controls');

        await expectAlbumToFitTile(firstEntry.getByRole('region'));
        await expect(controls).toHaveCSS('opacity', '0');
        await firstEntry.hover();
        await expect(controls).toHaveCSS('opacity', '1');
        await firstEntry.getByRole('button', { name: '下一張' }).click();
        await expect.poll(() => isFirstSlide(firstEntry.getByRole('link').filter({ hasText: '測試摘要 1' }))).toBe(true);
        await expectAlbumToFitTile(firstEntry.getByRole('region'));
        await expect(entries.nth(1).getByRole('button')).toHaveCount(0);
      }
    } finally {
      await wide.close();
    }

    await openAdminList();
    await page.getByRole('button', { name: '下架 ' + titles[0], exact: true }).click();
    await expect(page.getByRole('button', { name: '發布 ' + titles[0], exact: true })).toBeVisible();
    await expect(eventStar(0)).toHaveAttribute('aria-pressed', 'true');
    await guest.reload();
    await expect(hero.getByRole('link', { name: titles[1], exact: true })).toBeVisible();
    await expect(hero.getByRole('link', { name: titles[0], exact: true })).toHaveCount(0);
    await expect(featuredActivities).toHaveText('精選活動');
    await expect(activityCard(0)).toHaveCount(0);
    await expect(activityAlbum(0)).toHaveCount(0);
    await expect(albums.locator('.album-grid__item')).toHaveCount(3);
    await expect(albums.getByRole('button')).toHaveCount(0);
  } finally {
    await guestContext.close();
    await owner.query('DELETE FROM admin_audit_logs WHERE actor_id=$1', [id]);
    await client.query('DELETE FROM event_details WHERE event_id=ANY($1)', [ids]);
    await client.query('DELETE FROM events WHERE id=ANY($1)', [ids]);
    await client.query('DELETE FROM members WHERE id=$1', [id]);
    await client.query('DELETE FROM auth_users WHERE id=$1', [id]);
    await client.end();
    await owner.end();
    await removeAlbumFixtureFiles([...photosByEvent.values()].flat());
  }
});
