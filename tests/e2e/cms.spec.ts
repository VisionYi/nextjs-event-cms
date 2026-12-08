import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHmac, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import pg from 'pg';
import sharp from 'sharp';
import { addAlbumFixture, removeAlbumFixtureFiles } from './fixtures/album';

const capture = process.env.CAPTURE_PORTFOLIO === '1';

test.use({ viewport: { width: 1280, height: 800 } });

test('補填會員資料、草稿到發布、下架及會員越權', async ({ page, context }, testInfo) => {
  test.setTimeout(capture ? 240_000 : 60_000);
  expect([process.env.PGHOST, process.env.PGPORT, process.env.PGDATABASE]).toEqual(['127.0.0.1', '5444', 'event_cms_test']);
  const db = new pg.Client({ user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });
  const slug = 'riverwalk-' + randomUUID().slice(0, 8);
  const title = '河畔漫遊與自然觀察';
  const people = { admin: randomUUID(), member: randomUUID() };
  const coverId = randomUUID() + '.webp';
  const coverUrl = '/media/covers/' + coverId;
  const coverFile = resolve('.local-media/e2e-covers', coverId);
  const photos: string[] = [];

  async function expectMediaStatus(status: number) {
    expect((await page.request.get(coverUrl)).status()).toBe(status);
    expect((await page.request.get('/media/event-photos/' + photos[0])).status()).toBe(status);
  }

  async function show(name: string) {
    if (!capture) return;
    const output = testInfo.outputPath('screenshots');

    await mkdir(output, { recursive: true });
    await page.screenshot({
      path: `${output}/${name}.png`,
      fullPage: name !== 'editor' && name !== 'admin-events',
    });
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
      await db.query('INSERT INTO auth_users(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())', [id, '活動會員', `${kind}-${id}@example.test`]);
      await db.query('INSERT INTO members(id,email,role,user_id,full_name,nickname) VALUES($1,$2,$3,$1,$4,$5)',
        [id, `${kind}-${id}@example.test`, kind === 'admin' ? 'SUPER_ADMIN' : 'MEMBER',
          kind === 'member' ? '活動會員' : null, kind === 'member' ? '會員甲' : null]);
      await db.query('INSERT INTO auth_sessions(id,token,user_id,created_at,updated_at,expires_at) VALUES($1,$1,$1,now(),now(),now()+interval \'1 hour\')', [id]);
    }
    await page.goto('/');
    await show('home');
    await signIn('admin');
    await page.goto('/admin/events');
    await expect(page).toHaveURL(/\/member\/profile/);
    await show('profile');
    await page.getByRole('textbox', { name: '姓名', exact: true }).fill('活動編輯');
    await page.getByRole('textbox', { name: '暱稱', exact: true }).fill('小編');
    await page.getByRole('button', { name: '儲存資料' }).click();
    await expect(page).toHaveURL(/\/admin\/events$/);
    await page.getByRole('link', { name: '發起新活動' }).click();
    await page.getByLabel('活動代碼：').fill(slug);
    await page.getByLabel('活動標題', { exact: true }).fill(title);
    await page.getByLabel('活動摘要', { exact: true }).fill('沿著河畔觀察水鳥，記下季節的變化。');
    await page.getByLabel('活動日期', { exact: true }).fill('2027-01-15');
    await page.getByLabel('活動分類', { exact: true }).selectOption('自然探索');
    await page.getByLabel('活動地點', { exact: true }).fill('河濱公園');
    const editor = page.frameLocator('iframe.tox-edit-area__iframe').locator('body[contenteditable]');

    await page.waitForFunction(() => (window as unknown as { tinymce?: { activeEditor?: { initialized: boolean } } }).tinymce?.activeEditor?.initialized);
    await editor.click();
    await page.keyboard.insertText('午後沿著河畔步道散步，認識周圍的水鳥與植物。');
    await expect(editor).toContainText('河畔步道');
    await page.getByRole('region', { name: '活動內容' }).scrollIntoViewIfNeeded();
    await show('editor');
    await page.getByRole('button', { name: '全部儲存成草稿' }).click();
    await expect(page).toHaveURL(new RegExp('/admin/events/' + slug + '/edit$'));
    const cover = await sharp('public/images/demo-landscape-1.jpg').resize({ width: 320 }).webp().toBuffer({ resolveWithObject: true });
    const { rows: [draftEvent] } = await db.query<{ id: string }>(
      'UPDATE events SET cover=$1 WHERE slug=$2 RETURNING id',
      [JSON.stringify({ src: coverUrl, alt: '河畔活動封面', width: cover.info.width, height: cover.info.height }), slug],
    );

    await mkdir(resolve('.local-media/e2e-covers'), { recursive: true });
    await writeFile(coverFile, cover.data, { flag: 'wx' });
    photos.push(await addAlbumFixture(db, draftEvent.id, '自然風景', '草稿照片'));
    await expectMediaStatus(200);
    if (capture) {
      await page.goto('/admin/events');
      const table = page.getByRole('table');
      const draft = table.getByRole('row').filter({ has: page.getByRole('link', { name: title, exact: true }) });

      await expect(draft.getByRole('cell', { name: '草稿', exact: true })).toBeVisible();
      await expect(table.getByRole('cell', { name: '已發布', exact: true }).first()).toBeInViewport();
      await show('admin-events');
    }
    await signIn();
    expect((await page.goto('/events/' + slug))?.status()).toBe(404);
    await expectMediaStatus(404);
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await show('not-found');
    await signIn('admin');
    await page.goto('/admin/events/' + slug + '/edit');
    await page.getByRole('group', { name: '頁首活動操作' }).getByRole('button', { name: '活動發布' }).click();
    await expect(page.getByRole('group', { name: '頁首活動操作' }).getByRole('button', { name: '活動下架' })).toBeVisible();
    await show('draft');
    await signIn();
    expect((await page.goto('/events/' + slug))?.status()).toBe(200);
    await expectMediaStatus(200);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole('article', { name: '活動專題紀實' })).toContainText('河畔步道');
    await expect(page.getByRole('article', { name: '活動專題紀實' })).not.toContainText('活動編輯');
    await show('published');
    await signIn('member');
    await page.goto('/admin/events');
    await expect(page.getByRole('link', { name: '發起新活動' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '無法查看管理後台' })).toBeVisible();
    await expect(page.locator('main [role=alert]')).toBeVisible();
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await show('forbidden');
    await signIn('admin');
    await page.goto('/admin/events/' + slug + '/edit');
    await page.getByRole('group', { name: '頁首活動操作' }).getByRole('button', { name: '活動下架' }).click();
    await expect(page.getByRole('group', { name: '頁首活動操作' }).getByRole('button', { name: '活動發布' })).toBeVisible();
    await signIn();
    expect((await page.goto('/events/' + slug))?.status()).toBe(404);
    await expectMediaStatus(404);
    await show('unpublished');
  } finally {
    await db.query('DELETE FROM admin_audit_logs WHERE actor_id=ANY($1::text[])', [Object.values(people)]);
    await db.query('DELETE FROM event_details WHERE event_id IN (SELECT id FROM events WHERE slug=$1)', [slug]);
    await db.query('DELETE FROM events WHERE slug=$1', [slug]);
    await db.query('DELETE FROM members WHERE id=ANY($1::text[])', [Object.values(people)]);
    await db.query('DELETE FROM auth_users WHERE id=ANY($1::text[])', [Object.values(people)]);
    await db.end();
    await rm(coverFile, { force: true });
    await removeAlbumFixtureFiles(photos);
  }
});
