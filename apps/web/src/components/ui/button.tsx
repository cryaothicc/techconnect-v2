import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 rounded-full text-sm font-medium transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50 disabled:pointer-events-none',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:bg-[var(--tc-subtle)] disabled:text-[var(--tc-faint)]',
        outline:
          'border border-[var(--tc-border)] bg-[var(--tc-surface)] text-[var(--tc-ink)] hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] disabled:border-transparent disabled:bg-[var(--tc-subtle)] disabled:text-[var(--tc-faint)]',
        tinted:
          'bg-[var(--accent-soft)] text-[var(--accent-ink)] hover:bg-[var(--accent)] hover:text-white disabled:bg-[var(--tc-subtle)] disabled:text-[var(--tc-faint)]',
        ghost:
          'text-[var(--tc-muted)] hover:bg-[var(--tc-subtle)] hover:text-[var(--tc-ink)] disabled:text-[var(--tc-faint)]',
      },
      size: {
        default: 'h-10 px-5 py-2',
        sm: 'h-9 px-3.5 text-xs',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot.Root : 'button';
  return (
    <Component
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
