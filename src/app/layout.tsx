import { buttonStyles } from '@/components/ui/button';
import { Suspense } from 'react';
import { MemberNav } from '@/components/MemberNav';
import HomeSectionLink from '@/components/HomeSectionLink';
import '../styles/auth.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { HOME } from '../lib/data';
import '../styles/globals.css';
import '../styles/base.css';
import '../styles/app.css';
import '../styles/home.css';
import '../styles/detail.css';
import '../styles/dialog.css';
import '../styles/loading.css';
import { ErrorDialogProvider } from '../components/ErrorDialog';

export const metadata: Metadata = { title: '天堂體系活動回憶錄', description: '活動回憶展示網站' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" data-scroll-behavior="smooth">
      <body>
        <ErrorDialogProvider>
          <div className="site-header-shell">
            <header className="site-header">
              <Link href="/" className="site-header__brand">
                <Image
                  unoptimized
                  width={40}
                  height={40}
                  src="/brand/logo-mark.svg"
                  alt=""
                  className="site-header__mark shrink-0"
                />
                <span className="site-header__wordmark">
                  <span className="site-header__title">天堂體系</span>
                  <span className="site-header__subtitle">活動回憶展示網站</span>
                </span>
              </Link>
              <div className="site-header__actions">
                <HomeSectionLink section="activities" className={buttonStyles({ variant: 'highlight', className: 'site-header__nav-link' })}>探索活動</HomeSectionLink>
                <Suspense fallback={<span aria-label="讀取登入狀態">…</span>}><MemberNav /></Suspense>
              </div>
            </header>
          </div>
          <p className="mx-auto max-w-screen-xl px-4 py-2 text-sm">作品演示 · 活動與圖片皆為示範資料</p>
        {children}
          <footer className="site-footer">
            <div className="site-footer__inner">
              <Link href="/" className="site-footer__title">
                <Image
                  unoptimized
                  width={32}
                  height={32}
                  src="/brand/logo-mark.svg"
                  alt=""
                  className="site-footer__mark"
                />
                {HOME.footer.title}
              </Link>
              <p className="site-footer__description">{HOME.footer.description}</p>
              <div className="site-footer__bottom">
                <p>{HOME.footer.copyright}</p>
                <ul className="site-footer__values">
                  {HOME.footer.values.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </div>
            </div>
          </footer>
        </ErrorDialogProvider>
      </body>
    </html>
  );
}
