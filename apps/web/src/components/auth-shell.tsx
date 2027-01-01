import { ArrowLeftIcon, MoonIcon, SunIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTheme } from '../lib/theme';
import { cn } from '../lib/utils';
import { BrandMark } from './ui/brand-mark';

export function AuthShell({
  title,
  subtitle,
  maxWidthClass = 'max-w-md',
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  maxWidthClass?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { dark, toggleTheme } = useTheme();

  return (
    <div className="flex min-h-screen flex-col bg-[var(--tc-bg)] text-[var(--tc-ink)]">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/welcome" className="tc-logo-link group flex items-center gap-2.5">
          <BrandMark className="h-8 w-8 transition-transform duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] group-hover:scale-[1.03] motion-reduce:transition-none" />
          <span className="text-base font-semibold tracking-tight text-[var(--tc-ink)]">
            TechConnect
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            to="/welcome"
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[var(--tc-muted)] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:bg-[var(--tc-surface)] hover:text-[var(--tc-ink)]"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" weight="bold" />
            <span>Landing page</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="grid h-9 w-9 place-items-center rounded-full bg-[var(--tc-surface)] text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:text-[var(--tc-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50"
          >
            {dark ? (
              <SunIcon className="h-4 w-4" weight="regular" />
            ) : (
              <MoonIcon className="h-4 w-4" weight="regular" />
            )}
          </button>
        </div>
      </header>

      <main className="tc-page-enter flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className={cn('w-full space-y-5', maxWidthClass)}>
          <div className="space-y-4 rounded-3xl border border-[var(--tc-border)]/80 bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)] sm:p-7">
            <div className="space-y-1">
              <h1 className="text-xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-2xl">
                {title}
              </h1>
              <p className="text-xs leading-relaxed text-[var(--tc-muted)] sm:text-sm">
                {subtitle}
              </p>
            </div>

            {children}

            {footer && (
              <div className="border-t border-[var(--tc-border)]/70 pt-4 text-center text-xs text-[var(--tc-muted)]">
                {footer}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
