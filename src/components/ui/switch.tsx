'use client';

import type { ComponentProps } from 'react';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn('inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-ui-pill border border-gray-500 bg-gray-100 px-[3px] transition-colors motion-reduce:transition-none data-[state=checked]:border-primary-400 data-[state=checked]:bg-primary-400 disabled:cursor-not-allowed disabled:opacity-60', className)}
      {...props}
    >
      <SwitchPrimitive.Thumb className="size-4 rounded-full bg-white shadow-[var(--shadow-thumb)] transition-transform motion-reduce:transition-none data-[state=checked]:translate-x-5" />
    </SwitchPrimitive.Root>
  );
}
