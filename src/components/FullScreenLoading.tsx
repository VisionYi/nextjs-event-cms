'use client';

import { useEffect, useRef } from 'react';

let activeOverlays = 0;
let previousBodyOverflow = '';
let previousRootOverflow = '';

export default function FullScreenLoading({
  active = true,
  label = '資料載入中…',
}: {
  active?: boolean;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overlay = ref.current;

    if (activeOverlays++ === 0) {
      previousBodyOverflow = document.body.style.overflow;
      previousRootOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    }
    overlay?.focus({ preventScroll: true });

    return () => {
      if (--activeOverlays === 0) {
        document.body.style.overflow = previousBodyOverflow;
        document.documentElement.style.overflow = previousRootOverflow;
      }
      if (previousFocus?.isConnected && (document.activeElement === overlay || document.activeElement === document.body)) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [active]);

  if (!active) return null;

  return (
    <div ref={ref} className="full-screen-loading" role="status" aria-live="polite" aria-busy="true" tabIndex={-1}
      onKeyDown={event => { if (event.key === 'Tab') event.preventDefault(); }}>
      <div className="full-screen-loading__panel">
        <span className="full-screen-loading__spinner" aria-hidden="true" />
        <p>{label}</p>
      </div>
    </div>
  );
}
