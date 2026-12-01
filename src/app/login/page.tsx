import FullScreenLoading from '@/components/FullScreenLoading';
import { Suspense } from 'react';
import Link from 'next/link';
import { LoginButton } from '@/components/LoginButton';
import { safeReturnPath } from '@/lib/member-policy';

async function LoginContent({searchParams}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams;

  return (
    <main className="login-page">
      <section className="login-panel">
        <p>天堂體系活動回憶錄</p>
        <h1>會員登入</h1>
        <p>使用已開放的 Google 帳號，繼續一起留下美好回憶。</p>
        <p>本網站僅限白名單會員登入，不提供自行註冊或密碼登入。</p>
        {params.error && (
          <p role="alert">
            登入未完成，可能尚未開放、已停用或驗證逾時。請確認帳號後重新登入。
          </p>
        )}
        {process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET && process.env.BETTER_AUTH_SECRET
          ? <LoginButton returnTo={safeReturnPath(params.returnTo)} />
          : <p>本機尚未設定 Google 登入。設定步驟見專案 README。</p>}
        <Link href="/">返回活動首頁</Link>
      </section>
    </main>
  );
}

export default function LoginPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  return (
    <Suspense fallback={<FullScreenLoading label="載入登入頁中…" />}>
      <LoginContent {...props} />
    </Suspense>
  );
}
