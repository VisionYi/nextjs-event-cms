import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return <div className="dashboard-table-scroll">
    <table data-slot="table" className={cn('dashboard-table', className)} {...props} />
  </div>;
}
