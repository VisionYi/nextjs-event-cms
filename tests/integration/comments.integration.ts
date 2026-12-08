import { ROLES } from '../../src/lib/constants';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { getPool } from '@/prisma/db';
import {
  createComment,
  deleteComment,
  setCommentLiked,
  getCommentPage,
} from '@/services/comments';

async function main() {
  if (
    process.env.PGHOST !== '127.0.0.1' ||
    process.env.PGPORT !== '5444' ||
    process.env.PGDATABASE !== 'event_cms_test'
  )
    throw Error('Refusing non-isolated database');
  const pool = getPool();
  const a = randomUUID(),
    b = randomUUID(),
    admin = randomUUID(),
    event = randomUUID();
  const owner = new pg.Client({
    host: '127.0.0.1',
    port: 5444,
    database: 'event_cms_test',
    user: 'memoir_owner',
    password: process.env.DB_OWNER_PASSWORD,
  });

  await owner.connect();
  try {
    for (const [id, role] of [
      [a, ROLES.member],
      [b, ROLES.member],
      [admin, ROLES.admin],
    ])
      await pool.query('INSERT INTO members(id,email,role) VALUES($1,$2,$3)', [
        id,
        `${id}@example.test`,
        role,
      ]);
    await pool.query(
      'INSERT INTO events(id,slug,code,title,event_date,category_id,location,excerpt,published,cover) SELECT $1,$1,code,title,event_date,category_id,location,excerpt,true,cover FROM events LIMIT 1',
      [event],
    );
    await pool.query('INSERT INTO auth_users(id,name,email,email_verified,created_at,updated_at) VALUES($1,\'Google 名稱\',$2,true,now(),now())',
      [a, a + '@example.test']);
    await pool.query('UPDATE members SET user_id=$1,nickname=\'留言暱稱\',full_name=\'報名姓名\' WHERE id=$1', [a]);
    const requestId = randomUUID();
    const input = {
      eventId: event,
      body: ' <script>純文字</script>\n第二行 ',
      requestId,
    };
    const ids = await Promise.all([
      createComment(a, input),
      createComment(a, input),
    ]);

    assert.equal(ids[0], ids[1]);
    const id = ids[0];

    await assert.rejects(createComment(a, { ...input, body: 'different' }));
    await assert.rejects(createComment(a, { ...input, authorId: b }));
    await assert.rejects(createComment(a, { ...input, body: ' ' }));
    await assert.rejects(
      createComment(a, { ...input, body: 'a'.repeat(1001) }),
    );
    await Promise.all([
      setCommentLiked(a, { eventId: event, commentId: id, liked: true }),
      setCommentLiked(a, { eventId: event, commentId: id, liked: true }),
      setCommentLiked(b, { eventId: event, commentId: id, liked: true }),
    ]);
    const publicData = await getCommentPage(event, 1, null);

    assert.equal(publicData.comments[0].author, '留言暱稱');
    assert.equal(publicData.comments[0].likes, 2);
    await pool.query('UPDATE members SET nickname=\'  \' WHERE id=$1', [a]);
    assert.equal((await getCommentPage(event, 1, null)).comments[0].author, 'Google 名稱');
    await pool.query('UPDATE auth_users SET name=\'  \' WHERE id=$1', [a]);
    assert.equal((await getCommentPage(event, 1, null)).comments[0].author, '會員');
    assert.equal(publicData.comments[0].likedByMe, false);
    assert.equal(publicData.comments[0].canDelete, false);
    assert.ok(!JSON.stringify(publicData).includes('@'));
    assert.equal(publicData.comments[0].body, input.body.trim());
    assert.equal(
      (await getCommentPage(event, 1, { id: a, role: ROLES.member })).comments[0]
        .likedByMe,
      true,
    );
    await assert.rejects(deleteComment(b, { eventId: event, commentId: id }));
    await assert.rejects(
      setCommentLiked(b, { eventId: 'forest', commentId: id, liked: true }),
    );
    await pool.query('UPDATE members SET active=false WHERE id=$1', [a]);
    await assert.rejects(
      createComment(a, { ...input, requestId: randomUUID() }),
    );
    await pool.query('UPDATE members SET active=true WHERE id=$1', [a]);
    await pool.query('UPDATE events SET published=false WHERE id=$1', [event]);
    await assert.rejects(
      setCommentLiked(b, { eventId: event, commentId: id, liked: false }),
    );
    assert.equal((await getCommentPage(event, 1, null)).total, 0);
    await pool.query('UPDATE events SET published=true WHERE id=$1', [event]);
    await pool.query('UPDATE members SET role=$1 WHERE id=$2', [
      ROLES.member,
      admin,
    ]);
    await assert.rejects(
      deleteComment(admin, { eventId: event, commentId: id }),
    );
    await pool.query('UPDATE members SET role=$1 WHERE id=$2', [
      ROLES.admin,
      admin,
    ]);
    await owner.query(
      'CREATE OR REPLACE FUNCTION p7_test_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action=\'COMMENT_REMOVE\' THEN RAISE EXCEPTION \'isolated audit failure\'; END IF; RETURN NEW; END $$; CREATE TRIGGER p7_test_audit_failure BEFORE INSERT ON admin_audit_logs FOR EACH ROW EXECUTE FUNCTION p7_test_audit_failure()',
    );
    try {
      await assert.rejects(
        deleteComment(admin, { eventId: event, commentId: id }),
      );
      assert.equal((await getCommentPage(event, 1, null)).comments[0].likes, 2);
    } finally {
      await owner.query(
        'DROP TRIGGER p7_test_audit_failure ON admin_audit_logs; DROP FUNCTION p7_test_audit_failure()',
      );
    }
    await Promise.allSettled([
      setCommentLiked(a, { eventId: event, commentId: id, liked: false }),
      deleteComment(admin, { eventId: event, commentId: id }),
    ]);
    await deleteComment(admin, { eventId: event, commentId: id });
    const row = (
      await pool.query(
        'SELECT body,deleted_at,deleted_by FROM comments WHERE id=$1',
        [id],
      )
    ).rows[0];

    assert.equal(row.body, null);
    assert.ok(row.deleted_at);
    assert.equal(row.deleted_by, admin);
    assert.equal(
      (
        await pool.query(
          'SELECT count(*)::int AS n FROM comment_likes WHERE comment_id=$1',
          [id],
        )
      ).rows[0].n,
      0,
    );
    await assert.rejects(createComment(a, input));
    const logs = (
      await pool.query(
        'SELECT summary FROM admin_audit_logs WHERE target_id=$1',
        [id],
      )
    ).rows;

    assert.equal(logs.length, 1);
    assert.ok(!JSON.stringify(logs).includes('純文字'));
    for (let i = 0; i < 21; i++)
      await createComment(a, {
        eventId: event,
        body: `page-${i}`,
        requestId: randomUUID(),
      });
    const page = await getCommentPage(event, 99, null);

    assert.equal(page.page, 2);
    assert.equal(page.comments.length, 1);
    assert.equal(page.total, 21);
    await deleteComment(a, { eventId: event, commentId: page.comments[0].id });
    assert.equal((await getCommentPage(event, 99, null)).page, 1);
    console.log(
      'PASS P7: public DTO, ownership, suspension/demotion, unpublished event, XSS text, idempotent create/likes, deletion race, audit rollback and pagination',
    );
  } finally {
    await pool.query('DELETE FROM comments WHERE event_id=$1', [event]);
    await pool.query('DELETE FROM events WHERE id=$1', [event]);
    await pool.query('DELETE FROM members WHERE id=ANY($1::text[])', [
      [a, b, admin],
    ]);
    await pool.query('DELETE FROM auth_users WHERE id=$1', [a]);
    await owner.end();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
