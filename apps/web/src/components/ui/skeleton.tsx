import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-full bg-[var(--tc-subtle)]',
        className,
      )}
    />
  );
}

export function SkeletonCard({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]',
        className,
      )}
    >
      {children}
    </div>
  );
}
