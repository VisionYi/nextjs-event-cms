import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Slot } from 'radix-ui';

const buttonVariants = cva('', {
  variants: {
    variant: {
      primary: 'border-transparent bg-primary-400 text-white hover:bg-primary-500',
      secondary: 'border-transparent bg-primary-100 text-primary-500 hover:bg-primary-400 hover:text-white enabled:aria-pressed:bg-primary-500 enabled:aria-pressed:text-white',
      warning: 'border-transparent bg-yellow-100 text-warning-800 enabled:hover:bg-yellow-500 enabled:aria-pressed:bg-yellow-500 enabled:aria-pressed:shadow-[inset_0_0_0_1px_var(--warning-800)]',
      highlight: 'border-transparent bg-orange-500 text-white hover:bg-orange-600',
      outline: 'border-gray-500 text-primary-500 hover:bg-primary-100',
      ghost: 'border-transparent bg-transparent text-primary-500 hover:bg-primary-100',
      destructive: 'border-transparent bg-error-100 text-error-500 hover:bg-error-200',
      plain: '',
    },
    size: {
      default: 'h-control px-control-x py-control-y text-sm',
      lg: 'h-10 px-4 py-2 text-base leading-5',
      icon: 'size-control p-0 text-sm',
    },
    rounded: { false: 'rounded-ui-control', true: 'rounded-ui-pill' },
  },
  defaultVariants: { variant: 'outline', size: 'default', rounded: false },
});

type ButtonVariants = VariantProps<typeof buttonVariants>;

function buttonStyles({ variant = 'outline', size, rounded, className }: ButtonVariants & { className?: string } = {}) {
  if (variant === 'plain') return cn(className);

  return cn(
    'button inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 border font-normal no-underline hover:opacity-100',
    'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-gray-100 disabled:text-gray-500',
    'aria-disabled:cursor-not-allowed aria-disabled:opacity-60',
    buttonVariants({ variant, size, rounded }),
    className,
  );
}

function Button({
  className,
  variant = 'outline',
  size = 'default',
  rounded = false,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> & ButtonVariants & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : 'button';

  return (
    <Component
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={buttonStyles({ variant, size, rounded, className })}
      {...props}
    />
  );
}

export { Button, buttonStyles };
