'use client';

import { useEffect, useState } from 'react';
import type { ActivityFilters } from '@/lib/activity-list';
import type { ListPage } from '@/lib/list-page';

type Counts = { matched: number; total: number };
type Results<T> = { page: ListPage<T>; counts: Counts };

const pendingPage: ListPage<never> = { rows: [], next: null };

export function useActivityResults<T>(
  firstPage: ListPage<T>,
  initialCounts: Counts,
  filters: ActivityFilters,
  load: (filters: ActivityFilters) => Promise<Results<T> | null>,
) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{
    firstPage: ListPage<T>;
    filters: ActivityFilters;
    attempt: number;
    result: Results<T> | null;
  }>();
  const filtered = Object.values(filters).some(Boolean);
  const current = response?.firstPage === firstPage && response.filters === filters && response.attempt === attempt
    ? response
    : undefined;

  useEffect(() => {
    if (!filtered) return;
    let active = true;

    void load(filters).catch(() => null).then((result) => {
      if (active) setResponse({ firstPage, filters, attempt, result });
    });

    return () => { active = false; };
  }, [attempt, filtered, filters, firstPage, load]);

  return {
    first: filtered ? current?.result?.page ?? pendingPage : firstPage,
    counts: current?.result?.counts ?? initialCounts,
    loading: filtered && !current,
    failed: filtered && current?.result === null,
    retry: () => setAttempt((value) => value + 1),
  };
}
