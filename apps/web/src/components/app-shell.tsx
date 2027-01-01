import { useNavigate, useRouterState } from '@tanstack/react-router';
import type { IdentityRole } from '@techconnect/contracts';
import { type ReactNode, useEffect } from 'react';
import { authClient } from '../lib/auth';
import { cn } from '../lib/utils';
import { Skeleton, SkeletonCard } from './ui/skeleton';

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
  const navigate = useNavigate();
  const session = authClient.useSession();
  const userId = session.data?.user.id;

  useEffect(() => {
    if (!session.isPending && !userId) {
      void navigate({ to: '/welcome', replace: true });
    }
  }, [session.isPending, userId, navigate]);

  if (session.isPending || !userId) {
    return (
      <main
        aria-busy="true"
        aria-label="Loading page"
        className={cn(
          'mx-auto w-full max-w-7xl space-y-6 px-4 pb-28 pt-5 sm:px-6 md:py-8',
          className,
        )}
      >
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <SkeletonCard className="space-y-4 p-6">
          <Skeleton className="h-5 w-44" />
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-3/4" />
          </div>
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-24" />
          </div>
        </SkeletonCard>
      </main>
    );
  }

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
