'use client';

import { createContext, useContext, useState } from 'react';
import { emptyActivityFilters, type ActivityFilters } from '@/lib/activity-list';

const AdminActivityFilters = createContext<{
  filters: ActivityFilters;
  setFilters: (filters: ActivityFilters) => void;
} | null>(null);

export function AdminActivityFiltersProvider({ children }: { children: React.ReactNode }) {
  const [filters, setFilters] = useState(emptyActivityFilters);

  return <AdminActivityFilters.Provider value={{ filters, setFilters }}>{children}</AdminActivityFilters.Provider>;
}

export function useAdminActivityFilters() {
  const context = useContext(AdminActivityFilters);

  if (!context) throw new Error('Admin activity filters require their layout provider.');

  return context;
}
