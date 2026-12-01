import * as React from 'react';
import { cn } from '@/lib/utils';
import { fieldStyles } from './field-styles';

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return <input type={type} data-slot="input" className={cn(fieldStyles, 'h-control', className)} {...props} />;
}

export { Input };
