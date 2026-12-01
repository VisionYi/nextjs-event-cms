import { DashboardLoadingScope } from '@/components/DashboardLoading';
import { ROLES, ACTION_CODES } from '@/lib/constants';
import { DashboardLoading } from '@/components/DashboardLoading';
import { Suspense } from 'react';
import { AdminActivityFiltersProvider } from '@/components/admin/AdminActivityFilters';
import DashboardNav from '@/components/DashboardNav';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { profileSetupPath } from '@/lib/member-policy';
import { authorizeRole } from '@/services/auth';
import '@/styles/admin.css';

async function AuthorizedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await authorizeRole(ROLES.admin);

  if (!auth.ok) {
    if (auth.code === ACTION_CODES.profileRequired) redirect(profileSetupPath('/admin/events'));
    if (auth.code === ACTION_CODES.unauthenticated)
      redirect('/login?returnTo=/admin/events');

    return (
      <main className="page status-page">
        <h1>無法查看管理後台</h1>
        <p role="alert">{auth.message}</p>
        <Link href="/">返回活動首頁</Link>
      </main>
    );
  }

  return (
    <main className="home-container dashboard-shell admin">
      <h1>管理後台</h1>
      <Suspense><DashboardNav label="管理後台分頁" links={[
        { href: '/admin/events', label: '活動管理' },
        ...(auth.actor.role === ROLES.superAdmin ? [
          { href: '/admin/members', label: '會員管理' },
          { href: '/admin/audit', label: '操作紀錄' },
        ] : []),
      ]} /></Suspense>
      <DashboardLoadingScope><AdminActivityFiltersProvider>{children}</AdminActivityFiltersProvider></DashboardLoadingScope>
    </main>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<main className="home-container dashboard-shell"><h1>管理後台</h1><DashboardLoading inline label="載入管理後台…" /></main>}>
      <AuthorizedAdminLayout>{children}</AuthorizedAdminLayout>
    </Suspense>
  );
}
