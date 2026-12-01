'use client';

import { useEffect, useState } from 'react';
import {
  emptyActivityFilters,
  type ActivityFilters,
} from '@/lib/activity-list';

export function useEventFilters(
  filters: ActivityFilters,
  setFilters: (filters: ActivityFilters) => void,
) {
  const [draft, setDraft] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const query = draft ?? filters.query;

  useEffect(() => {
    if (composing || draft === null || draft.trim() === filters.query) return;
    const timer = window.setTimeout(
      () => setFilters({ ...filters, query: draft.trim() }),
      350,
    );

    return () => window.clearTimeout(timer);
  }, [composing, draft, filters, setFilters]);

  return {
    query,
    change(patch: Partial<ActivityFilters>) {
      if (patch.query !== undefined) setDraft(patch.query);
      else
        setFilters({
          ...filters,
          ...patch,
          query: composing ? filters.query : query.trim(),
        });
    },
    onCompositionStart: () => setComposing(true),
    onCompositionEnd: (value: string) => {
      setDraft(value);
      setComposing(false);
    },
    reset() {
      setDraft(null);
      setComposing(false);
      setFilters(emptyActivityFilters);
    },
  };
}
