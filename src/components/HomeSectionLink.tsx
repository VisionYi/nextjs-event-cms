'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

export default function HomeSectionLink({ section, className, children }: {
  section: 'activities' | 'albums';
  className?: string;
  children: ReactNode;
}) {
  const hash = `#${section}`;

  return (
    <Link href={`/${hash}`} className={className} onNavigate={(event) => {
      // The router may skip scrolling when the destination hash is unchanged.
      if (window.location.pathname !== '/' || window.location.hash !== hash) return;
      const target = document.getElementById(section);

      if (!target) return;
      event.preventDefault();
      target.scrollIntoView();
    }}>
      {children}
    </Link>
  );
}
