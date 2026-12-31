import {
  CheckCircleIcon,
  InfoIcon,
  WarningCircleIcon,
  XCircleIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

type BannerVariant = 'error' | 'warning' | 'info' | 'success';

const variantStyles: Record<BannerVariant, string> = {
  error:
    'border-[#DC2626]/30 bg-[#FEF2F2] text-[#991B1B] dark:border-[#F87171]/30 dark:bg-[#2A1416] dark:text-[#FCA5A5]',
  warning:
    'border-[#D97706]/35 bg-[#FEF7E6] text-[#92400E] dark:border-[#FBBF24]/30 dark:bg-[#2A2212] dark:text-[#FDE68A]',
  info: 'border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--tc-ink)]',
  success:
    'border-[#16A34A]/30 bg-[#F0FDF4] text-[#166534] dark:border-[#4ADE80]/30 dark:bg-[#13261A] dark:text-[#86EFAC]',
};

const variantIcons = {
  error: XCircleIcon,
  warning: WarningCircleIcon,
  info: InfoIcon,
  success: CheckCircleIcon,
} as const;

export function StatusBanner({
  variant = 'info',
  message,
  action,
  className,
}: {
  variant?: BannerVariant;
  message: string;
  action?: ReactNode;
  className?: string;
}) {
  if (!message) return null;
  const Icon = variantIcons[variant];

  return (
    <div
      role={variant === 'error' || variant === 'warning' ? 'alert' : 'status'}
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium',
        variantStyles[variant],
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Icon className="h-4 w-4 shrink-0" weight="fill" />
        <span>{message}</span>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
