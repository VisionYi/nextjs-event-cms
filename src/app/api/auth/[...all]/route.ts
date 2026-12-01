import { getAuth } from '@/lib/auth';
import { profileSetupPath, safeReturnPath } from '@/lib/member-policy';

async function handle(request: Request) {
  const path = new URL(request.url).pathname.slice('/api/auth'.length);

  if (!(request.method === 'GET' ? ['/callback/google', '/get-session'] : ['/sign-in/social', '/sign-out']).includes(path)) return new Response(null, { status: 404 });
  try {
    if (request.method === 'POST') {
      const expected = process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL).origin : null;

      if (!expected || request.headers.get('origin') !== expected) return Response.json({ message: '請求來源不允許。' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }
    if (path === '/sign-in/social') {
      const body = await request.clone().json();

      if (Object.keys(body).some(key => !['provider', 'callbackURL'].includes(key)) || body.provider !== 'google' || body.idToken || body.callbackURL !== safeReturnPath(body.callbackURL) || body.newUserCallbackURL || body.errorCallbackURL) return Response.json({ message: '登入請求無效。' }, { status: 400 });
      const headers = new Headers(request.headers);

      headers.delete('Content-Length');
      request = new Request(request.url, {
        method: request.method,
        headers,
        body: JSON.stringify({ provider: 'google', callbackURL: profileSetupPath(body.callbackURL) }),
      });
    }
    const response = await getAuth().handler(request);

    response.headers.set('Cache-Control', 'private, no-store');

    return response;
  } catch (error) {
    const diagnostic = error as { name?: string; code?: string; cause?: { code?: string } };

    console.error('Authentication unavailable', { name: diagnostic?.name, code: diagnostic?.code, causeCode: diagnostic?.cause?.code });

 return Response.json({ message: '登入服務暫時無法使用。' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}

export const GET = handle;

export const POST = handle;
