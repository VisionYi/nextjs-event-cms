import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { fieldStyles } from './field-styles';

export function Textarea({ className, compact = false, ...props }: ComponentProps<'textarea'> & { compact?: boolean }) {
  return <textarea data-slot="textarea" className={cn(fieldStyles, compact ? 'min-h-0' : 'min-h-textarea', 'resize-y', className)} {...props} />;
}
