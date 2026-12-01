import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva('inline-flex shrink-0 items-center rounded-ui-pill px-3 font-normal whitespace-nowrap', {
  variants: {
    variant: {
      neutral: 'bg-gray-100 text-gray-700',
      primary: 'bg-primary-100 text-default',
      success: 'bg-success-100 text-success-500',
      warning: 'bg-warning-100 text-warning-800',
      error: 'bg-error-100 text-error-700',
    },
    size: {
      default: 'h-control text-sm',
      compact: 'h-6 text-xs',
    },
  },
  defaultVariants: { variant: 'neutral', size: 'default' },
});

export function Badge({ className, variant, size, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant, size }), className)} {...props} />;
}
