'use client';

import { useState, useTransition } from 'react';
import type { ListCursor, ListPage } from '@/lib/list-page';

export function useAppendPage<T extends { id: string }>(first: ListPage<T>, load: (cursor: ListCursor) => Promise<ListPage<T> | null>) {
  const [state, setState] = useState(() => ({ first, ...first, error: false }));
  const [pending, startTransition] = useTransition();

  if (state.first !== first) setState({ first, ...first, error: false });

  function more() {
    const cursor = state.next;

    if (pending || !cursor) return;
    startTransition(async () => {
      const page = await load(cursor).catch(() => null);

      setState((current) => {
        if (current.first !== first) return current;
        if (!page) return { ...current, error: true };
        const ids = new Set(current.rows.map(({ id }) => id));

        return { first, rows: [...current.rows, ...page.rows.filter(({ id }) => !ids.has(id))], next: page.next, error: false };
      });
    });
  }

  return { ...state, pending, more };
}
