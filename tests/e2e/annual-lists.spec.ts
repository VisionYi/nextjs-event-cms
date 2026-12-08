import { createHmac, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import pg from 'pg';

test('跨年活動、伺服器查詢與分批、管理清單與返回條件', async ({ page, context }) => {
  test.setTimeout(90_000);
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') {
    throw new Error('Refusing non-test DB');
  }
  const db = new pg.Client({ user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });
  const prefix = 'annual-' + randomUUID();
  const memberIds = Array.from({ length: 21 }, (_, index) => `${prefix}-member-${String(index).padStart(2, '0')}`);
  const eventIds = Array.from({ length: 31 }, (_, index) => `${prefix}-event-${String(index).padStart(2, '0')}`);
  const category = { id: prefix, name: `桌遊愛好 ${prefix.slice(-8)}` };
  const actor = memberIds[0];
  const event = eventIds[0];
  const draftSlugs = [prefix + '-draft-a', prefix + '-draft-b'];
  const token = randomUUID();
  const signature = createHmac('sha256', 'isolated-e2e-secret-at-least-32-characters').update(token).digest('base64');

  await db.connect();
  try {
    await db.query('INSERT INTO auth_users(id,name,email,email_verified,created_at,updated_at) VALUES($1,\'年度測試管理員\',$2,true,now(),now())', [actor, actor + '@example.test']);
    await db.query(`INSERT INTO members(id,email,role,user_id,full_name,nickname)
      SELECT id,id||'@example.test',CASE WHEN id=$2 THEN 'SUPER_ADMIN' ELSE 'MEMBER' END,CASE WHEN id=$2 THEN id ELSE NULL END,id,'年度暱稱'
      FROM unnest($1::text[]) AS id`, [memberIds, actor]);
    await db.query('INSERT INTO auth_sessions(id,token,user_id,created_at,updated_at,expires_at) VALUES($1,$2,$1,now(),now(),now()+interval \'1 day\')', [actor, token]);
    await db.query(`INSERT INTO events(id,slug,code,title,event_date,category_id,location,excerpt,published,cover)
      SELECT item.id,item.id,code,item.id,CASE
        WHEN item.id=$3 THEN DATE '2020-01-01'
        WHEN item.id=$4 THEN ((now() AT TIME ZONE 'Asia/Taipei')::date - interval '3 months')::date
        WHEN item.id=$5 THEN ((now() AT TIME ZONE 'Asia/Taipei')::date - interval '4 months')::date
        ELSE DATE '2042-06-01' END,category_id,location,excerpt,item.id<>$2,cover
      FROM events CROSS JOIN unnest($1::text[]) AS item(id) WHERE events.id='forest'`, [eventIds, eventIds[30], eventIds[29], eventIds[27], eventIds[28]]);
    await db.query(`INSERT INTO event_details(event_id,start_time,end_time,participant_count,article_author,article_html,timeline,location,video)
      SELECT item.id,start_time,end_time,participant_count,article_author,article_html,timeline,location,video FROM event_details CROSS JOIN unnest($1::text[]) AS item(id) WHERE event_id='forest'`, [eventIds]);
    await db.query(`INSERT INTO admin_audit_logs(id,actor_id,created_at,action,target_type,target_id,summary)
      SELECT $1 || n::text,$1,now() - interval '1 hour','TEST','event',$2,'{}'
      FROM generate_series(1,51) n`, [actor, event]);
    await db.query(`INSERT INTO admin_audit_logs(id,actor_id,created_at,action,target_type,target_id,summary)
      VALUES ($1,$2,now() - interval '2 days','MIDRANGE','event',$3,'{}'),
        ($1 || '-old',$2,now() - interval '10 days','OLDER','event',$3,'{}'),
        ($1 || '-excluded',$2,now() - interval '31 days','EXCLUDED','event',$3,'{}')`, [actor + '-next', actor, event]);
    await context.addCookies([{ name: 'better-auth.session_token', value: token + '.' + signature, domain: 'localhost', path: '/', httpOnly: true }]);

    await page.goto('/');
    const home = page.getByRole('region', { name: '活動探索' });

    await expect(home.getByRole('combobox')).toHaveCount(1);
    const cards = home.locator('.event-card');
    const fetches: string[] = [];
    const categoryButton = home.getByRole('button', { name: category.name, exact: true });
    const setPublished = (published: boolean) => db.query(
      'UPDATE events SET published=$1 WHERE id=$2', [published, eventIds[27]],
    );

    await db.query('INSERT INTO event_categories(id,name) VALUES($1,$2)', [category.id, category.name]);
    await db.query('UPDATE events SET category_id=$1 WHERE id=$2', [category.id, eventIds[27]]);
    await setPublished(false);
    await page.goto('/admin/events/new');
    await expect(page.getByLabel('活動分類', { exact: true }).locator('option', { hasText: category.name })).toHaveCount(1);
    await page.goto('/');
    await expect(home.getByRole('searchbox')).toBeEnabled();
    await expect(categoryButton).toHaveCount(0);
    await setPublished(true);
    await page.reload();
    await categoryButton.click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText(eventIds[27]);
    await page.reload();

    await home.getByRole('searchbox').fill(prefix);
    await expect(home.getByText(/符合 30 場/)).toBeVisible();
    await expect(cards).toHaveCount(6);
    page.on('request', (request) => {
      if (request.resourceType() === 'fetch' && ['/','/admin/events'].includes(new URL(request.url()).pathname)) fetches.push(request.url());
    });
    for (const count of [12, 18, 24, 30]) {
      await home.getByRole('button', { name: '載入更多活動' }).click();
      await expect(cards).toHaveCount(count);
    }
    await expect(home.getByRole('button', { name: '載入更多活動' })).toHaveCount(0);
    await expect(cards.last()).toContainText(eventIds[29]);
    await home.getByRole('searchbox').fill(eventIds[29]);
    await expect(cards).toHaveCount(1);
    const period = home.getByRole('combobox', { name: '活動時間' });

    await home.getByRole('searchbox').fill(prefix);
    await period.selectOption('3');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText(eventIds[27]);
    await period.selectOption('6');
    await expect(cards).toHaveCount(2);
    await expect(cards.last()).toContainText(eventIds[28]);
    await home.getByRole('searchbox').fill(prefix + '-missing');
    await home.getByRole('button', { name: '清除篩選' }).click();
    await expect(period).toHaveValue('');
    await expect(page).toHaveURL('/');
    await expect.poll(() => fetches.length).toBeGreaterThan(0);

    const list = '/admin/events';

    await page.goto(list);
    const table = page.getByRole('table', { name: '活動清單' });
    const q = page.getByRole('searchbox', { name: '搜尋活動' });

    await q.fill(prefix);
    await expect(page.getByText(/符合 31 場/)).toBeVisible();
    await expect(table.locator('tbody tr')).toHaveCount(20);
    await page.getByRole('button', { name: '載入更多' }).click();
    await expect(table.locator('tbody tr')).toHaveCount(31);
    await q.fill(event);
    await expect(table.locator('tbody tr')).toHaveCount(1);
    await expect(page).toHaveURL(list);

    expect(fetches.some((url) => new URL(url).pathname === '/admin/events')).toBe(true);
    await table.getByRole('link', { name: event, exact: true }).click();
    await expect(page).toHaveURL(`/admin/events/${event}/edit`);
    await page.getByRole('navigation', { name: '管理後台分頁' }).getByRole('link', { name: '活動管理' }).click();
    await expect(page).toHaveURL(list);
    await expect(q).toHaveValue(event);
    await q.fill(eventIds[30]);
    for (const slug of draftSlugs) {
      await page.getByRole('link', { name: '發起新活動' }).click();
      const form = page.locator('form:visible').filter({ has: page.getByRole('heading', { name: '新增活動', exact: true }) });
      const richText = form.frameLocator('iframe.tox-edit-area__iframe').locator('body[contenteditable]');
      const title = form.getByLabel('活動標題', { exact: true });
      const code = form.getByLabel('活動代碼：', { exact: true });

      await expect(code).toHaveValue('');
      await expect(title).toHaveValue('');
      await expect(form.getByLabel('活動日期', { exact: true })).toHaveValue('');
      await expect(form.getByLabel('YouTube 影片連結')).toHaveValue('');
      await expect(richText).toHaveText('');
      await code.fill(slug);
      await title.fill(slug);
      await form.getByLabel('活動摘要').fill('測試摘要');
      await form.getByLabel('活動日期', { exact: true }).fill('2042-08-01');
      await form.getByLabel('活動分類', { exact: true }).selectOption('自然探索');
      await form.getByLabel('活動地點').fill('測試地點');
      await richText.fill(slug + ' 內容');
      await form.getByRole('button', { name: '全部儲存成草稿', exact: true }).click();
      await expect(page).toHaveURL(url => url.pathname === `/admin/events/${slug}/edit`);
      await expect(page.frameLocator('iframe.tox-edit-area__iframe').locator('body[contenteditable]')).toHaveText(slug + ' 內容');
      await page.getByRole('navigation', { name: '管理後台分頁' }).getByRole('link', { name: '活動管理' }).click();
      await expect(q).toHaveValue(eventIds[30]);
    }
    await expect.poll(async () => (await db.query('SELECT count(*)::int AS n FROM events WHERE slug=ANY($1) AND NOT published', [draftSlugs])).rows[0].n).toBe(2);

    await page.goto('/admin/members?q=' + prefix);
    const members = page.getByRole('table', { name: '會員清單' }).locator('tbody tr');

    await expect(members).toHaveCount(20);
    await page.getByRole('button', { name: '載入更多' }).click();
    await expect(members).toHaveCount(21);
    await page.goto('/admin/audit');
    await expect(page.getByRole('button', { name: '近期 1 天' })).toHaveAttribute('aria-pressed', 'true');
    const audits = page.getByRole('table', { name: '操作紀錄' }).locator('tbody tr');
    const count = page.getByRole('status').filter({ hasText: /這段期間共/ });
    const firstTotal = Number((await count.innerText()).match(/\d+/)?.[0]);

    expect(firstTotal).toBeGreaterThanOrEqual(51);
    await expect(audits).toHaveCount(50);
    await page.getByRole('button', { name: '下一頁' }).click();
    await expect(audits).toHaveCount(Math.min(50, firstTotal - 50));
    await page.getByRole('button', { name: '近期 7 天' }).click();
    await expect(page.getByRole('button', { name: '上一頁' })).toBeDisabled();
    await expect.poll(async () => Number((await count.innerText()).match(/\d+/)?.[0])).toBeGreaterThan(firstTotal);
    const weekTotal = Number((await count.innerText()).match(/\d+/)?.[0]);

    await page.getByRole('button', { name: '近期 30 天' }).click();
    await expect.poll(async () => Number((await count.innerText()).match(/\d+/)?.[0])).toBeGreaterThan(weekTotal);
    await expect(page).toHaveURL('/admin/audit');
  } finally {
    await db.query('DELETE FROM admin_audit_logs WHERE actor_id=$1', [actor]);
    await db.query('DELETE FROM event_details WHERE event_id=ANY($1) OR event_id IN (SELECT id FROM events WHERE slug=ANY($2))', [eventIds, draftSlugs]);
    await db.query('DELETE FROM events WHERE slug=ANY($1)', [draftSlugs]);
    await db.query('DELETE FROM events WHERE id=ANY($1)', [eventIds]);
    await db.query('DELETE FROM event_categories WHERE id=$1', [category.id]);
    await db.query('DELETE FROM members WHERE id=ANY($1)', [memberIds]);
    await db.query('DELETE FROM auth_users WHERE id=$1', [actor]);
    await db.end();
  }
});
