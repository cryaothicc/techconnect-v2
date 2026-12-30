import { ChatCircleDotsIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import type { StudyPostItem } from '@techconnect/contracts';
import { initials } from '../../lib/marketplace-ui';

const weeklyBars = [
  { day: 'Sun', pct: 28, hrs: '1.2h', peak: false },
  { day: 'Mon', pct: 56, hrs: '2.4h', peak: false },
  { day: 'Tue', pct: 74, hrs: '3.2h', peak: false },
  { day: 'Wed', pct: 40, hrs: '1.7h', peak: false },
  { day: 'Thu', pct: 94, hrs: '4.1h', peak: true },
  { day: 'Fri', pct: 52, hrs: '2.2h', peak: false },
  { day: 'Sat', pct: 44, hrs: '1.9h', peak: false },
] as const;

export function HomeRail({
  displayName,
  program,
  yearLevel,
  signedIn,
  recentPosts,
}: {
  displayName: string;
  program: string;
  yearLevel: string;
  signedIn: boolean;
  recentPosts: StudyPostItem[];
}) {
  const monogram = initials(displayName || 'CIT');

  return (
    <aside className="flex flex-col gap-6">
      <section className="rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              aria-hidden="true"
              className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] border border-[var(--tc-border)] bg-[var(--tc-subtle)] text-base font-bold text-[var(--tc-ink)]"
            >
              {monogram}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-[var(--tc-ink)]">
                {displayName}
              </h2>
              <p className="truncate text-xs text-[var(--tc-muted)]">
                {program} · Year {yearLevel}
              </p>
            </div>
          </div>

          <Link
            to="/identity"
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-[var(--tc-subtle)] px-3.5 text-xs font-semibold text-[var(--tc-ink)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
          >
            {signedIn ? 'Edit Profile' : 'Sign in'}
          </Link>
        </div>
      </section>

      <section className="rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
            Weekly study activity
          </h2>
          <Link
            to="/bookings"
            className="shrink-0 whitespace-nowrap text-xs font-medium text-[var(--accent-ink)] hover:underline"
          >
            View schedule →
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-7 items-end gap-1.5">
          {weeklyBars.map((bar) => (
            <div
              key={bar.day}
              title={`${bar.day}: ${bar.hrs}`}
              className="group flex cursor-default flex-col items-center gap-1.5 text-center"
            >
              <span
                className={
                  bar.peak
                    ? 'tc-meta-mono rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-ink)]'
                    : 'tc-meta-mono rounded-full px-1.5 py-0.5 text-[10px] font-medium text-[var(--tc-faint)] transition-colors group-hover:bg-[var(--tc-subtle)] group-hover:text-[var(--tc-ink)]'
                }
              >
                {bar.hrs}
              </span>
              <div className="flex h-24 w-full max-w-7 items-end rounded-full bg-[var(--tc-subtle)] p-1 transition-colors group-hover:bg-[var(--tc-hover)]">
                <div
                  className={
                    bar.peak
                      ? 'w-full rounded-full bg-[var(--accent)] transition-all duration-150'
                      : 'w-full rounded-full bg-[#18181B]/18 transition-all duration-150 group-hover:bg-[#18181B]/35 dark:bg-[#F4F4F5]/20 dark:group-hover:bg-[#F4F4F5]/40'
                  }
                  style={{ height: `${bar.pct}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-[var(--tc-muted)] transition-colors group-hover:text-[var(--tc-ink)]">
                {bar.day}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] lg:flex-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
            Recent Commons Q&amp;A
          </h2>
          <Link
            to="/commons"
            className="shrink-0 whitespace-nowrap text-xs font-medium text-[var(--accent-ink)] hover:underline"
          >
            Open →
          </Link>
        </div>

        <div className="mt-3 flex flex-1 flex-col gap-3">
          {recentPosts.slice(0, 2).map((post) => (
            <Link
              key={post.id}
              to="/commons"
              className="flex flex-1 flex-col justify-center rounded-2xl bg-[var(--tc-subtle)] p-3.5 transition-colors hover:bg-[var(--tc-hover)]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-medium text-[var(--tc-muted)]">
                  {post.subjectName}
                </span>
                <span className="tabular-nums shrink-0 text-[var(--tc-faint)]">
                  {post.helpfulCount} helpful
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-xs font-semibold leading-snug text-[var(--tc-ink)]">
                {post.title}
              </p>
              <p className="mt-1 truncate text-[11px] text-[var(--tc-muted)]">
                by {post.authorDisplayName}
              </p>
            </Link>
          ))}

          {recentPosts.length === 0 && (
            <Link
              to="/commons"
              className="flex items-center gap-3 rounded-2xl bg-[var(--tc-subtle)] p-3.5 text-xs text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-hover)]"
            >
              <ChatCircleDotsIcon
                className="h-4 w-4 shrink-0 text-[var(--accent-ink)]"
                weight="regular"
              />
              <span>Ask a coursework question in Subject Commons →</span>
            </Link>
          )}
        </div>
      </section>
    </aside>
  );
}
