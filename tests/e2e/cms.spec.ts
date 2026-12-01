import { mkdir } from 'node:fs/promises';
import { createHmac, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import pg from 'pg';

const recording = process.env.RECORD_PORTFOLIO === '1';

test.use({ viewport: { width: 1280, height: 800 } });

test('補填會員資料、草稿到發布、下架及會員越權', async ({ page, context }, testInfo) => {
  test.setTimeout(recording ? 240_000 : 60_000);
  expect([process.env.PGHOST, process.env.PGPORT, process.env.PGDATABASE]).toEqual(['127.0.0.1', '5444', 'event_cms_test']);
  const db = new pg.Client({ user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });
  const slug = 'demo-release-' + randomUUID().slice(0, 8);
  const title = '活動發布流程示範';
  const people = { admin: randomUUID(), member: randomUUID() };

  let frameNumber = 0;

  async function show(label: string, seconds: number) {
    if (!recording) return;
    await page.evaluate((text) => {
      document.getElementById('portfolio-caption')?.remove();
      const caption = document.createElement('div');

      caption.id = 'portfolio-caption';
      caption.textContent = text;
      Object.assign(caption.style, {
        position: 'fixed', bottom: '20px', left: '20px', zIndex: '99999', pointerEvents: 'none',
        color: 'white', background: '#15342f', padding: '14px 20px', borderRadius: '10px', fontSize: '20px',
      });
      document.body.appendChild(caption);
    }, label);
    const output = testInfo.outputPath('demo-frames');

    await mkdir(output, { recursive: true });
    const name = String(++frameNumber).padStart(2, '0') + '-' + seconds + '.png';

    await page.screenshot({ path: `${output}/${name}` });
  }

  async function signIn(person?: keyof typeof people) {
    await context.clearCookies();
    if (!person) return;
    const token = people[person];
    const signature = createHmac('sha256', 'isolated-e2e-secret-at-least-32-characters').update(token).digest('base64');

    await context.addCookies([{ name: 'better-auth.session_token', value: token + '.' + signature,
      domain: 'localhost', path: '/', httpOnly: true }]);
  }

  await db.connect();
  try {
    for (const [kind, id] of Object.entries(people)) {
      await db.query('INSERT INTO auth_users(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())', [id, '合成測試身分', `${kind}-${id}@example.test`]);
      await db.query('INSERT INTO members(id,email,role,user_id,full_name,nickname) VALUES($1,$2,$3,$1,$4,$5)',
        [id, `${kind}-${id}@example.test`, kind === 'admin' ? 'SUPER_ADMIN' : 'MEMBER',
          kind === 'member' ? '示範會員' : null, kind === 'member' ? '會員甲' : null]);
      await db.query("INSERT INTO auth_sessions(id,token,user_id,created_at,updated_at,expires_at) VALUES($1,$1,$1,now(),now(),now()+interval '1 hour')", [id]);
    }
    await page.goto('/');
    await show('Next.js 活動 CMS · 公開活動從 PostgreSQL 讀取', 15);
    await signIn('admin');
    await page.goto('/admin/events');
    await expect(page).toHaveURL(/\/member\/profile/);
    await show('伺服器辨識尚未補填資料的管理員，導向帳戶設定', 15);
    await page.getByRole('textbox', { name: '姓名', exact: true }).fill('示範編輯');
    await page.getByRole('textbox', { name: '暱稱', exact: true }).fill('小編');
    await page.getByRole('button', { name: '儲存資料' }).click();
    await expect(page).toHaveURL(/\/admin\/events$/);
    await page.getByRole('link', { name: '發起新活動' }).click();
    await page.getByLabel('活動代碼：').fill(slug);
    await page.getByLabel('活動標題', { exact: true }).fill(title);
    await page.getByLabel('活動摘要', { exact: true }).fill('展示草稿、公開頁與權限檢查。');
    await page.getByLabel('活動日期', { exact: true }).fill('2027-01-15');
    await page.getByLabel('活動分類', { exact: true }).selectOption('自然探索');
    await page.getByLabel('活動地點', { exact: true }).fill('示範活動空間');
    await page.getByRole('textbox', { name: '文章內文' }).fill('<p>發布流程的合成示範文章。</p>');
    await show('管理員建立草稿 · Server Action 驗證角色與欄位', 16);
    await page.getByRole('button', { name: '全部儲存成草稿' }).click();
    await expect(page).toHaveURL(new RegExp('/admin/events/' + slug + '/edit$'));
    await signIn();
    expect((await page.goto('/events/' + slug))?.status()).toBe(404);
    await show('草稿留在資料庫，公開路由回 HTTP 404', 16);
    await signIn('admin');
    await page.goto('/admin/events/' + slug + '/edit');
    await page.getByRole('group', { name: '頁首活動操作' }).getByRole('button', { name: '活動發布' }).click();
    await expect(page.getByRole('group', { name: '頁首活動操作' }).getByRole('button', { name: '活動下架' })).toBeVisible();
    await show('按下發布 · 活動更新與稽核紀錄在同一筆交易保存', 16);
    await signIn();
    expect((await page.goto('/events/' + slug))?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole('article', { name: '活動專題紀實' })).toContainText('合成示範文章');
    await expect(page.getByRole('article', { name: '活動專題紀實' })).not.toContainText('示範編輯');
    await show('訪客重新請求同一網址，讀到已發布的活動與紀實', 16);
    await signIn('member');
    await page.goto('/admin/events');
    await expect(page.getByRole('link', { name: '發起新活動' })).toHaveCount(0);
    await expect(page.getByText(/沒有.*權限|無法.*管理|權限不足/)).toBeVisible();
    await show('一般會員通過登入，仍無法進入管理後台', 16);
    await signIn('admin');
    await page.goto('/admin/events/' + slug + '/edit');
    await page.getByRole('group', { name: '頁首活動操作' }).getByRole('button', { name: '活動下架' }).click();
    await expect(page.getByRole('group', { name: '頁首活動操作' }).getByRole('button', { name: '活動發布' })).toBeVisible();
    await signIn();
    expect((await page.goto('/events/' + slug))?.status()).toBe(404);
    await show('下架後恢復 HTTP 404 · 架構、交易與驗收見 repo 文件', 15);
  } finally {
    await db.query('DELETE FROM admin_audit_logs WHERE actor_id=ANY($1::text[])', [Object.values(people)]);
    await db.query('DELETE FROM event_details WHERE event_id IN (SELECT id FROM events WHERE slug=$1)', [slug]);
    await db.query('DELETE FROM events WHERE slug=$1', [slug]);
    await db.query('DELETE FROM members WHERE id=ANY($1::text[])', [Object.values(people)]);
    await db.query('DELETE FROM auth_users WHERE id=ANY($1::text[])', [Object.values(people)]);
    await db.end();
  }
});
