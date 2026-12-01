'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function DashboardNav({ label, links }: {
  label: string;
  links: readonly { href: string; label: string }[];
}) {
  const pathname = usePathname();

  return <nav aria-label={label} className="dashboard-tabs">
    {links.map(({ href, label: title }) => <Link key={href} href={href} prefetch={href !== '/admin/events'}
      aria-current={pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined}>{title}</Link>)}
  </nav>;
}
