import { createHmac, randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import pg from 'pg';

test('活動探索等待時顯示區內狀態，完成後恢復操作', async ({ page }) => {
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') {
    throw new Error('Refusing non-test DB');
  }
  const client = new pg.Client({ user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });

  await client.connect();
  try {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '重溫每一次真摯的相遇' })).toBeVisible();
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await client.query('BEGIN');
      await client.query('LOCK TABLE events IN ACCESS EXCLUSIVE MODE');
      await page.reload({ waitUntil: 'commit' });
      await expect(page.locator('#activities').getByText('活動載入中…')).toBeVisible({ timeout: 2000 });
      await expect(page.locator('.full-screen-loading')).toHaveCount(0);
      const hero = page.locator('.hero:visible');
      const grid = page.locator('#activities:visible .activity-list');

      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(hero.locator('.activity-stats dd')).toHaveText(['—', '—', '—']);
      const before = await hero.boundingBox();
      const gridBefore = await grid.boundingBox();

      await client.query('COMMIT');
      await expect(hero).toHaveAttribute('aria-busy', 'false');
      await expect(grid.locator('.event-card').first()).toBeVisible();
      const after = await hero.boundingBox();
      const gridAfter = await grid.boundingBox();

      expect(Math.abs(after!.height - before!.height)).toBeLessThan(2);
      expect(Math.abs((gridAfter!.y - after!.y) - (gridBefore!.y - before!.y))).toBeLessThan(2);
      await expect(page.locator('.full-screen-loading')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: '重溫每一次真摯的相遇' })).toBeVisible();
      await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
      await page.getByRole('searchbox', { name: '搜尋活動名稱或地點' }).focus();
      await expect(page.getByRole('searchbox', { name: '搜尋活動名稱或地點' })).toBeFocused();
    }
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
});

test('管理與會員後台首次全畫面載入，區內換頁保留導覽', async ({ page, context }) => {
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') {
    throw new Error('Refusing non-test DB');
  }
  const owner = new pg.Client({ user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });
  const id = randomUUID();
  const email = `${id}@example.test`;
  const token = randomUUID();
  const signature = createHmac('sha256', 'isolated-e2e-secret-at-least-32-characters').update(token).digest('base64');

  await owner.connect();
  try {
    await owner.query('INSERT INTO auth_users(id,name,email,email_verified,created_at,updated_at) VALUES($1,\'後台測試\',$2,true,now(),now())', [id, email]);
    await owner.query('INSERT INTO members(id,email,role,user_id,full_name,nickname) VALUES($1,$2,\'SUPER_ADMIN\',$1,$1,\'後台測試\')', [id, email]);
    await owner.query('INSERT INTO auth_sessions(id,token,user_id,created_at,updated_at,expires_at) VALUES($1,$2,$1,now(),now(),now()+interval \'1 day\')', [id, token]);
    await context.addCookies([{ name: 'better-auth.session_token', value: `${token}.${signature}`, domain: 'localhost', path: '/' }]);

    for (const [home, target, nav, link, table, homeHeading] of [
      ['/admin/members', '/admin/events', '管理後台分頁', '活動管理', 'events', '會員管理'],
    ] as const) {
      await owner.query('BEGIN');
      await owner.query(`LOCK TABLE ${table} IN ACCESS EXCLUSIVE MODE`);
      await page.goto(target, { waitUntil: 'commit' });
      await expect(page.locator('.inline-loader').last()).toBeVisible();
      await owner.query('COMMIT');
      await expect(page.locator('.full-screen-loading')).toHaveCount(0);

      await page.goto(home);
      const tabs = page.getByRole('navigation', { name: nav });

      await expect(tabs).toBeVisible();
      await expect(page.getByRole('heading', { name: homeHeading, exact: true })).toBeVisible();
      await owner.query('BEGIN');
      await owner.query(`LOCK TABLE ${table} IN ACCESS EXCLUSIVE MODE`);
      await tabs.getByRole('link', { name: link }).click();
      const inline = page.locator('.inline-loader');

      await expect(inline.first()).toBeVisible();
      await expect(inline.first()).toHaveCSS('min-height', '300px');
      await expect(inline.first().locator('span')).toHaveCount(4);
      await expect(tabs).toBeVisible();
      await expect(page.locator('.full-screen-loading')).toHaveCount(0);
      await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
      await owner.query('COMMIT');
      await expect(inline).toHaveCount(0);

    }
  } finally {
    await owner.query('ROLLBACK');
    await owner.query('DELETE FROM members WHERE id=$1', [id]);
    await owner.query('DELETE FROM auth_users WHERE id=$1', [id]);
    await owner.end();
  }
});
