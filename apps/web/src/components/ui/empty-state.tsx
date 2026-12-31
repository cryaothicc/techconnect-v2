import type { Icon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { TactileIcon } from './tactile-icon';

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: Icon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-surface)]/75 px-6 py-8 text-center',
        className,
      )}
    >
      {icon && (
        <TactileIcon
          icon={icon}
          accent="neutral"
          size="md"
          className="mb-3 text-[var(--accent-ink)]"
        />
      )}
      <p className="text-sm font-semibold text-[var(--tc-ink)]">{title}</p>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--tc-muted)]">
        {description}
      </p>
      {action && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>
      )}
    </div>
  );
}
