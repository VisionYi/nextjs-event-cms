'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { safeReturnPath } from '@/lib/member-policy';

export function LoginButton({ returnTo = '/' }: { returnTo?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  return <><Button variant="secondary" disabled={pending} onClick={async () => {
    setPending(true); setError('');
    try {
      const response = await fetch('/api/auth/sign-in/social', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'google', callbackURL: safeReturnPath(returnTo) }) });
      const data = await response.json();

      if (!response.ok || !data.url) throw new Error();
      const url = new URL(data.url);

      if (url.origin !== 'https://accounts.google.com') throw new Error();
      window.location.assign(url.href);
    } catch { setError('目前無法啟動 Google 登入，請稍後重試。'); setPending(false); }
  }}>{pending ? '正在前往 Google…' : '使用 Google 登入'}</Button>{error && <p role="alert">{error}</p>}</>;
}

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  return <><Button variant="outline" disabled={pending} onClick={async () => {
    setPending(true); setError('');
    try {
      const response = await fetch('/api/auth/sign-out', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });

      if (!response.ok) throw new Error();
      router.refresh();
    } catch { setError('登出未完成，請重試。'); }
    finally { setPending(false); }
  }}>{pending ? '登出中…' : '登出'}</Button>{error && <p role="alert">{error}</p>}</>;
}

export function MemberAvatar({ image, name }: { image?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  let allowed = false;

  try { const url = new URL(image ?? '');

 allowed = url.protocol === 'https:' && (url.hostname === 'lh3.googleusercontent.com' || url.hostname.endsWith('.googleusercontent.com')); } catch { /* show fallback */ }

  // Google provides the final avatar size; no server-side image proxy is needed.
  // eslint-disable-next-line @next/next/no-img-element
  return allowed && !failed ? <img className="member-avatar" src={image!} alt={`${name}的頭像`} width={32} height={32} referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : <span className="member-avatar member-avatar--fallback" aria-label={`${name}的頭像`}>{name.slice(0, 1)}</span>;
}
