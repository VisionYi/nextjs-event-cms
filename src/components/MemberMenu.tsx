'use client';

import { useEffect, useRef } from 'react';

export default function MemberMenu({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function dismiss(event: PointerEvent | FocusEvent) {
      const target = event.target;

      if (event.type === 'focusin' && (target === document.body || target === document.documentElement)) return;
      if (target instanceof Node && ref.current?.open && !ref.current.contains(target)) ref.current.open = false;
    }

    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && ref.current?.open) {
        ref.current.open = false;
        ref.current.querySelector('summary')?.focus();
      }
    }

    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);

    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  return <details ref={ref} className="member-nav" onClick={event => {
    if (event.target instanceof Element && event.target.closest('a')) event.currentTarget.open = false;
  }}>{children}</details>;
}
