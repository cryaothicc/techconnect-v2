import type { IdentityRole } from '@techconnect/contracts';
import { cn } from '../../lib/utils';

export function resolvePrimaryRole(
  roles: readonly IdentityRole[] = [],
): IdentityRole {
  if (roles.includes('admin')) return 'admin';
  if (roles.includes('tutor')) return 'tutor';
  return 'learner';
}

const roleStyles: Record<IdentityRole, string> = {
  learner:
    'border border-[var(--tc-border)] bg-[var(--tc-surface)] text-[var(--tc-muted)]',
  tutor:
    'border border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent-ink)]',
  admin: 'border border-transparent bg-[var(--accent)] text-white',
};

const roleLabels: Record<IdentityRole, string> = {
  learner: 'Learner',
  tutor: 'Tutor',
  admin: 'Admin',
};

export function RoleBadge({
  accountRole,
  className,
}: {
  accountRole: IdentityRole;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-tight',
        roleStyles[accountRole],
        className,
      )}
    >
      {roleLabels[accountRole]}
    </span>
  );
}
