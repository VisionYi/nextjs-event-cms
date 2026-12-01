import { Suspense } from 'react';
import { DashboardLoadingScope } from '@/components/DashboardLoading';
import DashboardNav from '@/components/DashboardNav';

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  return <DashboardLoadingScope>
    <main className="home-container dashboard-shell">
      <h1>會員後台</h1>
      <Suspense><DashboardNav label="會員後台分頁" links={[
        { href: '/member/profile', label: '帳戶資料' },
      ]} /></Suspense>
      {children}
    </main>
  </DashboardLoadingScope>;
}
