import { useRouterState } from '@tanstack/react-router';
import type { IdentityRole } from '@techconnect/contracts';
import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

export function AppShell({
  isTutor: _isTutor = false,
  roles: _roles,
  children,
  className,
}: {
  isTutor?: boolean;
  roles?: IdentityRole[];
  children: ReactNode;
  className?: string;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <main
      key={pathname}
      className={cn(
        'tc-page-enter mx-auto w-full max-w-7xl space-y-6 px-4 pb-28 pt-5 sm:px-6 md:py-8',
        className,
      )}
    >
      {children}
    </main>
  );
}
