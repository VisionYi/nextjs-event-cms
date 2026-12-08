import { expect, test } from '@playwright/test';
import { createHmac, randomUUID } from 'node:crypto';
import pg from 'pg';
import { ROLES } from '../../src/lib/constants';

test('共用樣式維持核准色票、尺寸、欄位狀態與響應式版面', async ({ page, context }) => {
  test.setTimeout(90_000);
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') {
    throw new Error('Refusing non-test DB');
  }

  const client = new pg.Client();
  const id = `design-e2e-${randomUUID()}`;
  const token = randomUUID();
  const signature = createHmac('sha256', 'isolated-e2e-secret-at-least-32-characters').update(token).digest('base64');
  const defaultBlue = 'rgb(23, 105, 170)';
  const focusBlue = 'rgb(0, 80, 135)';

  await client.connect();
  try {
    await page.goto('/login');
    const secondary = page.getByRole('button', { name: '使用 Google 登入' });

    await expect(secondary).toHaveCSS('background-color', 'rgb(225, 236, 255)');
    await secondary.hover();
    await expect(secondary).toHaveCSS('background-color', defaultBlue);
    await expect(secondary).toHaveCSS('color', 'rgb(255, 255, 255)');

    await client.query('INSERT INTO auth_users(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())', [id, '樣式測試會員', `${id}@example.test`]);
    await client.query('INSERT INTO members(id,email,role,active,user_id,full_name,nickname) VALUES($1,$2,$3,true,$1,$1,$4)', [id, `${id}@example.test`, ROLES.superAdmin, '樣式測試會員']);
    await client.query('INSERT INTO auth_sessions(id,token,user_id,created_at,updated_at,expires_at) VALUES($1,$2,$1,now(),now(),now()+interval \'1 day\')', [id, token]);
    await context.addCookies([{ name: 'better-auth.session_token', value: `${token}.${signature}`, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);

    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const action = page.locator('.event-card__footer').getByRole('link', { name: '查看活動' }).first();

      await expect(page.getByRole('link', { name: '探索活動紀錄' })).toHaveCSS('border-radius', '9999px');
      await expect(action).toHaveCSS('height', '32px');
      await expect(action).toHaveCSS('padding', '4px 10px');
      await expect(action).toHaveCSS('font-weight', '400');
      await expect(action).toHaveCSS('border-color', 'rgba(0, 0, 0, 0)');
      await expect(action).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await action.hover();
      await expect(action).toHaveCSS('background-color', 'rgb(225, 236, 255)');
      await expect(page.locator('.event-card [data-slot="badge"]').first()).toHaveCSS('font-weight', '400');
      const headerHighlight = page.getByRole('link', { name: '探索活動', exact: true });
      const heroHighlight = page.getByRole('link', { name: '探索活動紀錄', exact: true });

      for (const button of [headerHighlight, heroHighlight]) {
        await expect(button).toHaveCSS('background-color', 'rgb(252, 148, 48)');
        await expect(button).toHaveCSS('color', 'rgb(255, 255, 255)');
      }
      await expect(heroHighlight).toHaveCSS('height', '40px');
      await expect(heroHighlight).toHaveCSS('font-size', '16px');
      await expect(heroHighlight).toHaveCSS('padding', '8px 16px');
      await heroHighlight.hover();
      await expect(heroHighlight).toHaveCSS('background-color', 'rgb(242, 130, 19)');

      await page.goto('/admin/events');
      await page.mouse.move(0, 0);
      const filters = page.locator('.admin-event-filters:visible');
      const search = filters.getByRole('searchbox', { name: '搜尋活動' });

      await expect(search).toHaveCSS('height', '32px');
      await expect(search).toHaveCSS('padding', '4px 10px');
      const star = page.getByRole('button', { name: /^首頁精選 / }).first();

      await expect(star).toHaveCSS('width', '32px');
      await expect(star).toHaveCSS('height', '32px');

      await page.goto('/admin/events/forest/edit');
      for (const name of ['活動內容', '活動時間軸', '活動照片', '活動精選影片']) {
        await expect(page.getByRole('heading', { name, exact: true, level: 3 })).toHaveCSS('font-size', '20px');
      }
      const select = page.getByLabel('活動分類', { exact: true });
      const textarea = page.locator('textarea[data-slot="textarea"]:visible').first();

      await expect(select).toHaveCSS('height', '32px');
      await expect(select).toHaveCSS('padding', '4px 10px');
      await expect(textarea).toHaveCSS('min-height', '0px');
      await expect(textarea).toHaveCSS('padding', '4px 10px');
      const destructive = page.getByRole('button', { name: '移除第 1 筆', exact: true });

      await expect(page.frameLocator('iframe.tox-edit-area__iframe').locator('body[contenteditable]')).toBeVisible();
      await expect(async () => {
        await destructive.hover();
        await expect(destructive).toHaveCSS('background-color', 'rgb(253, 209, 210)', { timeout: 1000 });
      }).toPass({ timeout: 10000 });
      await page.goto('/member/profile');
      const name = page.getByRole('textbox', { name: '姓名', exact: true });

      await expect(name).toHaveCSS('height', '32px');
      await expect(name).toHaveCSS('padding', '4px 10px');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    }

    const name = page.getByRole('textbox', { name: '姓名', exact: true });

    await name.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(name).toBeFocused();
    await expect(name).toHaveCSS('outline-style', 'solid');
    await expect(name).toHaveCSS('outline-color', focusBlue);
    await name.evaluate(element => element.setAttribute('aria-invalid', 'true'));
    await expect(name).toHaveCSS('border-color', 'rgb(199, 44, 44)');
    await name.evaluate(element => {
      element.removeAttribute('aria-invalid');
      element.setAttribute('disabled', '');
    });
    await expect(name).toHaveCSS('background-color', 'rgb(237, 241, 246)');
  } finally {
    await client.query('DELETE FROM members WHERE id=$1', [id]);
    await client.query('DELETE FROM auth_users WHERE id=$1', [id]);
    await client.end();
  }
});
