import { ROLES } from '../../src/lib/constants';
import { test, expect } from '@playwright/test';
import { createHmac, randomUUID } from 'node:crypto';
import pg from 'pg';

function testClient() {
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') throw new Error('Refusing non-test DB');

  return new pg.Client();
}

for (const width of [390, 768, 1440]) test(`登入頁 ${width}、拒絕訊息與 Google 轉址`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/login?error=access_denied');
  await expect(page.getByRole('heading', { name: '會員登入' })).toBeVisible();
  await expect(page.locator('.login-panel').getByRole('alert')).toContainText('登入未完成');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.route('https://accounts.google.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>OAuth test boundary</p>' }));
  await page.getByRole('button', { name: '使用 Google 登入' }).click();
  await page.waitForURL('https://accounts.google.com/**');
  const url = new URL(page.url());

  expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3210/api/auth/callback/google');
  expect(url.searchParams.get('scope')).toContain('openid');
  expect(url.searchParams.get('scope')).not.toContain('drive');
});

test('會員 Navbar、頭像替代、即時降權與登出撤銷', async ({ page, context }) => {
  const client = testClient();
  const id = `e2e-${randomUUID()}`;
  const token = randomUUID();
  const signature = createHmac('sha256', 'isolated-e2e-secret-at-least-32-characters').update(token).digest('base64');

  await client.connect();
  try {
    await client.query('INSERT INTO auth_users(id,name,email,email_verified,image,created_at,updated_at) VALUES($1,$2,$3,true,$4,now(),now())', [id, '測試會員', `${id}@example.test`, 'https://evil.test/image']);
    await client.query('INSERT INTO members(id,email,role,active,user_id,full_name,nickname) VALUES($1,$2,$3,true,$1,$1,$4)', [id, `${id}@example.test`, ROLES.superAdmin, '測試會員']);
    await client.query('INSERT INTO auth_sessions(id,token,user_id,created_at,updated_at,expires_at) VALUES($1,$2,$1,now(),now(),now()+interval \'1 day\')', [id, token]);
    await context.addCookies([{ name: 'better-auth.session_token', value: `${token}.${signature}`, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    await client.query('UPDATE members SET nickname=NULL WHERE id=$1', [id]);
    await page.goto('/admin/events');
    await expect(page.getByRole('heading', { name: '完成帳戶資料' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: '姓名', exact: true })).toHaveValue(id);
    await expect(page.locator('.member-name')).toHaveText('會員');
    await expect(page.getByRole('navigation', { name: '管理後台分頁' })).toHaveCount(0);
    await page.getByRole('button', { name: '儲存資料' }).click();
    await expect(page).toHaveURL('/admin/events');
    await page.goto('/');
    await page.locator('.member-nav summary').click();
    await expect(page.locator('.member-menu')).toContainText('測試會員（超級管理員）');
    await expect(page.locator('.member-menu').getByRole('link')).toHaveText(['會員後台', '管理後台']);
    const trigger = page.locator('.member-nav summary');
    const menu = page.locator('.member-menu');
    let crashed = false;
    const errors: string[] = [];

    page.on('crash', () => { crashed = true; });
    page.on('pageerror', (error) => errors.push(error.message));
    for (let cycle = 0; cycle < 12; cycle++) {
      await trigger.focus();
      await menu.getByText('測試會員（超級管理員）', { exact: true }).click();
      await expect(menu).toBeVisible();
    }
    await trigger.focus();
    await page.keyboard.press('Tab');
    await expect(menu.getByRole('link', { name: '會員後台' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(menu).toBeHidden();
    for (const [name, path] of [['會員後台', '/member/profile'], ['管理後台', '/admin/events']]) {
      await trigger.click();
      await menu.getByRole('link', { name, exact: true }).click();
      await expect(page).toHaveURL(path);
      await page.goBack();
      await expect(page).toHaveURL('/');
      await expect(menu).toBeHidden();
    }
    expect(crashed).toBe(false);
    expect(errors).toEqual([]);
    await trigger.click();
    await expect(page.locator('.member-menu')).not.toContainText('@example.test');
    await page.locator('.hero__title').click();
    await expect(page.locator('.member-nav')).not.toHaveAttribute('open');
    await page.locator('.member-nav summary').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.member-nav')).not.toHaveAttribute('open');
    await expect(page.getByLabel('測試會員的頭像')).toHaveClass(/fallback/);
    await client.query('UPDATE members SET role=$1 WHERE id=$2', [ROLES.member, id]);
    await page.reload();
    await page.locator('.member-nav summary').click();
    await expect(page.locator('.member-menu')).toContainText('測試會員（一般會員）');
    await expect(page.locator('.member-menu').getByRole('link')).toHaveText(['會員後台']);
    await page.getByRole('button', { name: '登出', exact: true }).click();
    await expect(page.getByRole('link', { name: '登入', exact: true })).toBeVisible();
    expect((await client.query('SELECT 1 FROM auth_sessions WHERE id=$1', [id])).rowCount).toBe(0);
  } finally {
    await client.query('DELETE FROM members WHERE id=$1', [id]);
    await client.query('DELETE FROM auth_users WHERE id=$1', [id]);
    await client.end();
  }
});
