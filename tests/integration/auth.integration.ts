import { ROLES } from '../../src/lib/constants';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { getAuth } from '../../src/lib/auth';
import { getPool, getDb } from '../../src/prisma/db';
import { getActorFromHeaders, InactiveMemberError } from '../../src/services/auth';
import { addMembers } from '../../src/services/members';
import { GET, POST } from '../../src/app/api/auth/[...all]/route';

async function main() {
if (process.env.PGDATABASE !== 'event_cms_test' || !['localhost','127.0.0.1'].includes(process.env.PGHOST ?? '') || process.env.PGPORT !== '5444') throw new Error('Refusing non-test database');
process.env.BETTER_AUTH_SECRET = 'isolated-test-secret-with-at-least-32-characters';
process.env.BETTER_AUTH_URL = 'http://localhost:3000';
process.env.AUTH_GOOGLE_ID = 'isolated-test-client';
process.env.AUTH_GOOGLE_SECRET = 'isolated-test-secret';
const pool = getPool();
const prefix = `p5-${randomUUID()}`;
const email = `${prefix}@example.test`;
const userId = `${prefix}-user`;
let cookie = '';

try {
  const batches = await Promise.all([addMembers([{ email: ` ${email.toUpperCase()} `, role: ROLES.admin }]), addMembers([{ email, role: ROLES.member }])]);

  assert.equal(batches.flat().filter(r=>r.status==='created').length, 1);
  const original = await getDb().orm.public.Members.where({ email }).first();

  assert(original);
  await getDb().orm.public.Members.where({ email }).update({ active: false });
  await addMembers([{ email, role: ROLES.superAdmin }]);
  const preserved = await getDb().orm.public.Members.where({ email }).first();

  assert.equal(preserved?.role, original.role); assert.equal(preserved?.active, false);
  await getDb().orm.public.Members.where({ email }).update({ active: true });
  const owner = new (await import('pg')).default.Client({ host: '127.0.0.1', port: 5444, database: 'event_cms_test', user: 'memoir_owner', password: process.env.DB_OWNER_PASSWORD });
  const failEmail = `${prefix}-fail@example.test`;

  await owner.connect();
  try {
    // Generated test-only email is safe to embed into a DDL constraint; no external input.
    await owner.query(`ALTER TABLE public.members ADD CONSTRAINT p5_batch_probe_check CHECK (email <> '${failEmail}')`);
    await assert.rejects(addMembers([{ email: `${prefix}-rollback@example.test`, role: ROLES.member }, { email: failEmail, role: ROLES.member }]));
    assert.equal((await pool.query('SELECT 1 FROM members WHERE email=$1',[`${prefix}-rollback@example.test`])).rowCount,0);
  } finally { await owner.query('ALTER TABLE public.members DROP CONSTRAINT IF EXISTS p5_batch_probe_check'); await owner.end(); }

  const auth = getAuth();
  const context = await auth.$context;

  const firstEmail = `${prefix}-first@example.test`;

  await addMembers([{ email: firstEmail, role: ROLES.member }]);
  const createFirst = () => context.internalAdapter.createOAuthUser({ name: 'First login', email: firstEmail, emailVerified: true }, { providerId: 'google', accountId: `${prefix}-google` });
  const firstAttempts = await Promise.allSettled([createFirst(), createFirst()]);
  const successful = firstAttempts.filter(result => result.status === 'fulfilled');

  assert.equal(successful.length, 1);
  const firstUser = await pool.query<{ id: string }>('SELECT id FROM auth_users WHERE email=$1',[firstEmail]);

  assert.equal(firstUser.rowCount, 1);
  const firstSession = await context.internalAdapter.createSession(firstUser.rows[0].id, false);

  assert(firstSession);
  assert.equal((await getDb().orm.public.Members.where({ email: firstEmail }).first())?.userId, firstUser.rows[0].id);


  await assert.rejects(context.internalAdapter.createUser({ name: 'Unlisted', email: `${prefix}-no@example.test`, emailVerified: true }, { method: 'oauth', oauth: { providerId: 'google', profile: {} } }));
  const profile = (address: string, verified: boolean, sub = 'test-sub') => ({ idToken: `e30.${Buffer.from(JSON.stringify({email:address,email_verified:verified,sub,name:'Test'})).toString('base64url')}.test`, accessToken: 'test' });
  // Direct profile-policy tests; real OAuth signature verification is not bypassed by the HTTP endpoint.
  const mapping = auth.options.socialProviders.google.getUserInfo;

  await assert.rejects(mapping(profile(`${prefix}-no@example.test`,true)));
  await assert.rejects(mapping(profile(email,false)));
  const mapped = await mapping(profile(email,true));

 assert.equal(mapped?.user.email,email);
  await pool.query('INSERT INTO auth_users(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())',[userId,'Test',email]);
  await pool.query('INSERT INTO auth_accounts(id,account_id,provider_id,user_id,created_at,updated_at) VALUES($1,$2,$3,$4,now(),now())',[`${prefix}-account`,'test-sub','google',userId]);
  const session = await context.internalAdapter.createSession(userId, false);

  assert(session);
  assert.equal((await getDb().orm.public.Members.where({ email }).first())?.userId,userId);
  await assert.rejects(mapping(profile(email,true,'different-sub')));
  // Cookie signing is exercised through the library's signing helper, never exposed by application code.


  cookie = `better-auth.session_token=${encodeURIComponent(`${session.token}.${createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(session.token).digest('base64')}`)}`;
  const read = await auth.api.getSession({ headers: new Headers({ cookie }) });

  assert.equal(read?.user.id,userId);
  for (const role of [ROLES.superAdmin, ROLES.admin, ROLES.member]) {
    await getDb().orm.public.Members.where({ email }).update({ role });
    assert.equal((await getActorFromHeaders(new Headers({ cookie })))?.role, role);
  }
  await getDb().orm.public.Members.where({ email }).update({ active: false });
  await assert.rejects(getActorFromHeaders(new Headers({ cookie })), InactiveMemberError);
  await getDb().orm.public.Members.where({ email }).update({ active: true });
  await pool.query('UPDATE auth_sessions SET expires_at=now()-interval \'1 second\' WHERE id=$1',[session.id]);
  assert.equal(await getActorFromHeaders(new Headers({ cookie })), null);
  const renewed = await context.internalAdapter.createSession(userId, false);

  cookie = `better-auth.session_token=${encodeURIComponent(`${renewed.token}.${createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(renewed.token).digest('base64')}`)}`;
  const forged = await auth.api.getSession({headers:new Headers({cookie:'better-auth.session_token=forged'})});

assert.equal(forged,null);
  await auth.api.signOut({headers:new Headers({cookie})});
  assert.equal(await auth.api.getSession({headers:new Headers({cookie})}),null);
  await getDb().orm.public.Members.where({ email }).update({ active: false });
  await assert.rejects(context.internalAdapter.createSession(userId, false));
  const blocked = await POST(new Request('http://localhost:3000/api/auth/sign-up/email',{method:'POST',body:'{}'}));

 assert.equal(blocked.status,404);
  const missing = await GET(new Request('http://localhost:3000/api/auth/get-session'));

assert.equal(missing.status,200);
  assert.equal(missing.headers.get('cache-control'),'private, no-store');
  const cross = await POST(new Request('http://localhost:3000/api/auth/sign-in/social',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json'},body:JSON.stringify({provider:'google',callbackURL:'/'})}));

assert(cross.status>=400);
  console.log('PASS: member uniqueness/concurrency/preservation, whitelist, identity conflict, session create/read/revoke, forged cookie, suspension, endpoint/origin guards');
} finally {
  await pool.query('DELETE FROM members WHERE email LIKE $1',[`${prefix}%`]);
  await pool.query('DELETE FROM auth_users WHERE email LIKE $1',[`${prefix}%`]);
  await pool.end();
}

}

main().catch((error) => { console.error('Auth integration failed:', error instanceof Error ? error.stack : error); process.exitCode=1; });
