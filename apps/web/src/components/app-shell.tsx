import type { ReactNode } from 'react';
import { cn } from '../lib/utils';
import { AppHeader } from './app-header';

export function AppShell({
  isTutor = false,
  children,
  className,
}: {
  isTutor?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="min-h-screen">
      <AppHeader isTutor={isTutor} />
      <main
        className={cn(
          'tc-page-enter mx-auto w-full max-w-7xl space-y-6 px-4 pb-28 pt-5 sm:px-6 md:py-8',
          className,
        )}
      >
        {children}
      </main>
    </div>
  );
}
