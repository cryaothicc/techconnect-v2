import {
  BookOpenIcon,
  CalendarBlankIcon,
  ChatCircleDotsIcon,
  HouseIcon,
  MoonIcon,
  ShieldCheckIcon,
  SunIcon,
  UserIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { useTheme } from '../lib/theme';
import { BrandMark } from './ui/brand-mark';

const navItems = [
  { to: '/', label: 'Home', ariaLabel: 'Home', exact: true, Icon: HouseIcon },
  {
    to: '/tutors',
    label: 'Tutors',
    ariaLabel: 'Find Tutors',
    exact: false,
    Icon: UsersIcon,
  },
  {
    to: '/bookings',
    label: 'Bookings',
    ariaLabel: 'My bookings',
    exact: false,
    Icon: CalendarBlankIcon,
  },
  {
    to: '/resources',
    label: 'Resources',
    ariaLabel: 'Resources',
    exact: false,
    Icon: BookOpenIcon,
  },
  {
    to: '/commons',
    label: 'Commons',
    ariaLabel: 'Commons',
    exact: false,
    Icon: ChatCircleDotsIcon,
  },
] as const;

export function AppHeader({ isTutor = false }: { isTutor?: boolean }) {
  const { dark, toggleTheme } = useTheme();

  return (
    <>
      <header className="sticky top-0 z-30 bg-[var(--tc-bg)]/90 backdrop-blur-sm transition-colors duration-200 md:pt-4">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="group flex items-center gap-2.5">
            <BrandMark className="h-8 w-8 transition-transform duration-150 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
            <span className="text-base font-semibold tracking-tight text-[var(--tc-ink)]">
              TechConnect
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-full bg-[var(--tc-surface)] p-1 shadow-[var(--tc-shadow)] md:flex"
          >
            {navItems.map(({ to, label, ariaLabel, exact, Icon }) => (
              <Link
                key={to}
                to={to}
                aria-label={ariaLabel}
                activeOptions={{ exact }}
                activeProps={{
                  className:
                    'inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-3.5 py-1.5 text-xs font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#18181B]',
                }}
                inactiveProps={{
                  className:
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-subtle)] hover:text-[var(--tc-ink)]',
                }}
              >
                <Icon className="h-3.5 w-3.5" weight="regular" />
                <span>{label}</span>
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {isTutor && (
              <Link
                to="/availability"
                className="hidden h-9 items-center rounded-full bg-[var(--tc-surface)] px-3.5 text-xs font-medium text-[var(--tc-ink)] shadow-[var(--tc-shadow)] sm:inline-flex"
              >
                Tutor hours
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                dark ? 'Switch to light theme' : 'Switch to dark theme'
              }
              className="grid h-9 w-9 place-items-center rounded-full bg-[var(--tc-surface)] text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors hover:text-[var(--tc-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50"
            >
              {dark ? (
                <SunIcon className="h-4 w-4" weight="regular" />
              ) : (
                <MoonIcon className="h-4 w-4" weight="regular" />
              )}
            </button>

            <Link
              to="/safety"
              aria-label="Safety and support"
              title="Safety"
              className="grid h-9 w-9 place-items-center rounded-full bg-[var(--tc-surface)] text-[var(--tc-muted)] shadow-[var(--tc-shadow)] transition-colors hover:text-[var(--tc-ink)]"
            >
              <ShieldCheckIcon className="h-4 w-4" weight="regular" />
            </Link>

            <Link
              to="/identity"
              aria-label="Account and profile"
              title="Account"
              className="grid h-9 w-9 place-items-center rounded-full bg-[#18181B] text-white shadow-[var(--tc-shadow)] transition-opacity hover:opacity-90 dark:bg-[#F4F4F5] dark:text-[#18181B]"
            >
              <UserIcon className="h-4 w-4" weight="regular" />
            </Link>
          </div>
        </div>
      </header>

      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#18181B] p-1.5 shadow-xl dark:bg-[#F4F4F5] md:hidden"
      >
        {navItems.map(({ to, label, ariaLabel, exact, Icon }) => (
          <Link
            key={to}
            to={to}
            aria-label={ariaLabel}
            title={label}
            activeOptions={{ exact }}
            activeProps={{
              className:
                'grid h-10 w-12 place-items-center rounded-full bg-white text-[#18181B] transition-colors dark:bg-[#18181B] dark:text-white',
            }}
            inactiveProps={{
              className:
                'grid h-10 w-11 place-items-center rounded-full text-zinc-400 transition-colors hover:text-white dark:text-zinc-600 dark:hover:text-[#18181B]',
            }}
          >
            <Icon className="h-4 w-4" weight="regular" />
          </Link>
        ))}
      </nav>
    </>
  );
}
