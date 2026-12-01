import { profileSetupPath } from '../../src/lib/member-policy';
import { ROLES } from '../../src/lib/constants';
import assert from 'node:assert/strict';
import { randomUUID, generateKeyPairSync, sign } from 'node:crypto';
import { addMembers } from '../../src/services/members';
import { getPool } from '../../src/prisma/db';
import { GET, POST } from '../../src/app/api/auth/[...all]/route';

async function main() {
  if (process.env.PGDATABASE !== 'event_cms_test' || process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '5444') throw new Error('Refusing non-test DB');
  process.env.BETTER_AUTH_SECRET = 'isolated-callback-secret-more-than-32-characters';
  process.env.BETTER_AUTH_URL = 'http://localhost:3000';
  process.env.AUTH_GOOGLE_ID = 'callback-test-client';
  process.env.AUTH_GOOGLE_SECRET = 'callback-test-secret';
  const id = `callback-${randomUUID()}`;
  const email = `${id}@example.test`;
  const pool = getPool();
  const realFetch = globalThis.fetch;
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  let nonce = '';
  let stage = 'setup';
  const cookies = new Map<string,string>();
  const absorb = (response: Response) => {
    for (const value of response.headers.getSetCookie()) {
      const part = value.split(';')[0]; const pos = part.indexOf('=');

      cookies.set(part.slice(0,pos),part.slice(pos+1));
    }
  };
  const cookie = () => [...cookies].map(([key,value])=>`${key}=${value}`).join('; ');

  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

    if (url.startsWith('https://www.googleapis.com/oauth2/v3/certs')) return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: id, alg: 'RS256', use: 'sig' }] });
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: id, typ: 'JWT' })).toString('base64url');
      const body = Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'callback-test-client', sub: id, email, email_verified: true, name: 'Callback Test', picture: 'https://lh3.googleusercontent.com/test', nonce, iat: Math.floor(Date.now()/1000), exp: Math.floor(Date.now()/1000)+3600 })).toString('base64url');
      const unsigned = `${header}.${body}`;
      const idToken = `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url')}`;

      return Response.json({ access_token: 'test-access-token', refresh_token: 'test-refresh-token', token_type: 'Bearer', expires_in: 3600, id_token: idToken, scope: 'openid email profile' });
    }
    throw new Error(`Unexpected test network origin ${new URL(url).origin}`);
  };
  try {
    await addMembers([{ email, role: ROLES.superAdmin }]);
    stage = 'start';
    const setupPath = profileSetupPath('/events/forest');
    const start = await POST(new Request('http://localhost:3000/api/auth/sign-in/social', { method: 'POST', headers: { Origin: 'http://localhost:3000', 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'google', callbackURL: '/events/forest' }) }));

    assert.equal(start.status,200); absorb(start);
    const authURL = new URL((await start.json()).url);

    nonce = authURL.searchParams.get('nonce') ?? '';
    stage = 'callback';
    const callback = await GET(new Request(`http://localhost:3000/api/auth/callback/google?${new URLSearchParams({ code: 'test-code', state: authURL.searchParams.get('state')!, iss: 'https://accounts.google.com' })}`, { headers: { cookie: cookie() } }));

    assert.equal(callback.status,302, `callback status ${callback.status}`);
    assert.equal(callback.headers.get('location'),setupPath); absorb(callback);
    stage = 'session';
    const session = await GET(new Request('http://localhost:3000/api/auth/get-session',{headers:{cookie:cookie()}}));

    assert.equal((await session.json()).user.email,email);
    const records = await pool.query('SELECT m.role,a.password,a.access_token FROM members m JOIN auth_accounts a ON a.user_id=m.user_id WHERE m.email=$1',[email]);

    assert.equal(records.rows[0].role,ROLES.superAdmin); assert.equal(records.rows[0].password,null); assert.notEqual(records.rows[0].access_token,'test-access-token');
    console.log('PASS: complete mocked Google callback with signed JWT, encrypted token storage, first identity binding and session cookie');
  } catch (error) { console.error('OAuth probe stage:',stage); throw error; }
  finally { globalThis.fetch=realFetch; await pool.query('DELETE FROM members WHERE email=$1',[email]); await pool.query('DELETE FROM auth_users WHERE email=$1',[email]); await pool.end(); }
}

main().catch(error=>{console.error(error instanceof Error ? error.stack : 'callback failed');process.exitCode=1;});
