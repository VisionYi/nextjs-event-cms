import { ROLES } from '../../src/lib/constants';
import {test,expect} from '@playwright/test';
import {randomUUID,createHmac} from 'node:crypto';
import pg from 'pg';

test('P7: public reading, member text/likes/deletion, paging and moderation',async({page,context})=>{
 if(process.env.PGDATABASE!=='event_cms_test'||process.env.PGHOST!=='127.0.0.1'||process.env.PGPORT!=='5444')throw Error('Refusing non-test DB');
 const client=new pg.Client();

await client.connect();const id=randomUUID(),other=randomUUID(),token=randomUUID();
 const signature=createHmac('sha256','isolated-e2e-secret-at-least-32-characters').update(token).digest('base64');

 try {
 await client.query('INSERT INTO auth_users(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[id,'P7 測試會員',`${id}@example.test`]);
 for(const [member,user] of [[id,id],[other,null]])await client.query('INSERT INTO members(id,email,role,active,user_id,full_name,nickname) VALUES($1,$2,$3,true,$4,$1,$5)',[member,`${member}@example.test`,ROLES.member,user,user ? '留言暱稱' : null]);
 await client.query('INSERT INTO auth_sessions(id,token,user_id,created_at,updated_at,expires_at) VALUES($1,$2,$1,now(),now(),now()+interval \'1 day\')',[id,token]);
 await page.goto('/events/forest');await expect(page.locator('#comments')).toContainText('留言公開閱讀');await expect(page.locator('#comments').getByRole('link',{name:'使用 Google 登入'})).toHaveAttribute('href',`/login?returnTo=${encodeURIComponent('/events/forest#comments')}`);await expect(page.getByLabel('分享活動心得')).toHaveCount(0);
 await context.addCookies([{name:'better-auth.session_token',value:`${token}.${signature}`,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
 await page.reload();await expect(page.getByLabel('分享活動心得')).toBeVisible();
 for(const width of [390,768,1440]){await page.setViewportSize({width,height:1000});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);}
 const text='<script>window.p7=true</script>\n第二行心得';

await page.getByLabel('分享活動心得').fill(text);await page.getByRole('button',{name:'送出留言',exact:true}).click();await expect(page.locator('.comment-list__body').filter({hasText:'第二行心得'})).toBeVisible();await expect(page.getByLabel('分享活動心得')).toHaveValue('');
 await expect(page.locator('#comments script')).toHaveCount(0);
 await page.getByRole('button',{name:'按讚 留言暱稱的留言',exact:true}).click();await expect(page.getByRole('button',{name:'取消按讚 留言暱稱的留言'})).toHaveAttribute('aria-pressed','true');
 await context.clearCookies();await page.reload();await expect(page.locator('#comments')).toContainText(text);await expect(page.locator('#comments')).toContainText('♡ 1');await expect(page.getByRole('button',{name:'刪除',exact:true})).toHaveCount(0);
 await context.addCookies([{name:'better-auth.session_token',value:`${token}.${signature}`,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);await page.reload();
 await page.getByRole('button',{name:'刪除',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();await expect(page.locator('.comment-list__body')).toContainText('第二行心得');await page.getByRole('button',{name:'刪除',exact:true}).focus();await page.keyboard.press('Enter');await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:'刪除',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'確認刪除'}).click();await expect(page.locator('#comments')).toContainText('目前沒有留言');
 for(let i=0;i<21;i++)await client.query('INSERT INTO comments(id,event_id,author_id,body,request_id) VALUES($1,$2,$3,$4,$1)',[randomUUID(),'forest',other,`分頁留言 ${i}`]);
 await page.goto('/events/forest?commentPage=2#comments');await expect(page.locator('.comment-list__item')).toHaveCount(1);await expect(page.locator('#comments')).toContainText('第 2／2 頁');await expect(page.getByRole('button',{name:'移除留言',exact:true})).toHaveCount(0);
 await client.query('UPDATE members SET role=\'ADMIN\' WHERE id=$1',[id]);await page.reload();await page.getByRole('button',{name:'移除留言',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'確認刪除'}).click();await expect(page).toHaveURL('/events/forest#comments');await expect(page.locator('.comment-list__item')).toHaveCount(20);
 const logs=(await client.query('SELECT summary FROM admin_audit_logs WHERE actor_id=$1 AND action=\'COMMENT_REMOVE\'',[id])).rows;

expect(logs).toHaveLength(1);expect(JSON.stringify(logs)).not.toContain('分頁留言');
 await client.query('UPDATE members SET active=false WHERE id=$1',[id]);await page.reload();await expect(page.getByLabel('分享活動心得')).toHaveCount(0);await expect(page.locator('.comment-list__item')).toHaveCount(20);
 const owner=new pg.Client({host:'127.0.0.1',port:5444,database:'event_cms_test',user:'memoir_owner',password:process.env.DB_OWNER_PASSWORD});

await owner.connect();
 try {await owner.query('REVOKE SELECT ON comments FROM memoir_app');await page.reload();await expect(page.locator('#comments')).toContainText('留言載入失敗');await expect(page.getByRole('heading',{name:'森林筆記日',exact:true})).toBeVisible();}finally{await owner.query('GRANT SELECT ON comments TO memoir_app');await owner.end();}
 }finally {await client.query('DELETE FROM comments WHERE author_id=ANY($1::text[])',[[id,other]]);await client.query('DELETE FROM members WHERE id=ANY($1::text[])',[[id,other]]);await client.query('DELETE FROM auth_users WHERE id=$1',[id]);await client.end();}
});
