import { ChatCircleDotsIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import type {
  Booking,
  IdentityMe,
  IdentityRole,
  StudyPostItem,
} from '@techconnect/contracts';
import { useEffect, useState } from 'react';
import {
  PROFILE_PREFS_EVENT,
  readProfilePrefs,
  resolveProfileIdentity,
} from '../../lib/profile-prefs';
import { EditProfileModal } from '../edit-profile-modal';
import { RoleBadge, resolvePrimaryRole } from '../ui/role-badge';
import { Skeleton } from '../ui/skeleton';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function buildWeeklyActivity(bookings: readonly Booking[]) {
  const now = new Date();
  const manilaDateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = Number(manilaDateParts.find((p) => p.type === 'year')?.value ?? 0);
  const m = Number(manilaDateParts.find((p) => p.type === 'month')?.value ?? 1);
  const d = Number(manilaDateParts.find((p) => p.type === 'day')?.value ?? 1);
  const todayManilaMidnightUtc = Date.UTC(y, m - 1, d) - 8 * 3600 * 1000;
  const todayDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const weekStartMs = todayManilaMidnightUtc - todayDow * 86400 * 1000;
  const weekEndMs = weekStartMs + 7 * 86400 * 1000;

  const hoursByDay = [0, 0, 0, 0, 0, 0, 0];
  for (const b of bookings) {
    if (b.status !== 'completed') continue;
    const startMs = new Date(b.startsAt).getTime();
    const endMs = new Date(b.endsAt).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs)
      continue;
    if (startMs < weekStartMs || startMs >= weekEndMs) continue;
    const dayIndex = Math.min(
      6,
      Math.max(0, Math.floor((startMs - weekStartMs) / 86400000)),
    );
    hoursByDay[dayIndex] += (endMs - startMs) / 3600000;
  }

  const maxHours = Math.max(...hoursByDay);
  return {
    hasActivity: maxHours > 0,
    bars: DAY_LABELS.map((day, idx) => {
      const hours = hoursByDay[idx];
      const rounded = Math.round(hours * 10) / 10;
      const label =
        rounded === 0 ? '0h' : rounded % 1 === 0 ? `${rounded}h` : `${rounded.toFixed(1)}h`;
      return {
        day,
        hours: rounded,
        label,
        pct:
          maxHours > 0 && hours > 0
            ? Math.max(14, Math.round((hours / maxHours) * 100))
            : 0,
        peak: maxHours > 0 && hours === maxHours,
      };
    }),
  };
}

export function HomeRail({
  me,
  loading = false,
  sessionName,
  sessionEmail,
  program,
  yearLevel,
  roles = [],
  signedIn,
  bookings = [],
  recentPosts,
  onProfileSaved,
}: {
  me: IdentityMe | null;
  loading?: boolean;
  sessionName?: string | null;
  sessionEmail?: string | null;
  program: string;
  yearLevel: string;
  roles?: readonly IdentityRole[];
  signedIn: boolean;
  bookings?: readonly Booking[];
  recentPosts: StudyPostItem[];
  onProfileSaved?: () => void;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [prefsTick, setPrefsTick] = useState(0);

  useEffect(() => {
    const onUpdated = () => setPrefsTick((n) => n + 1);
    window.addEventListener(PROFILE_PREFS_EVENT, onUpdated);
    return () => window.removeEventListener(PROFILE_PREFS_EVENT, onUpdated);
  }, []);

  void prefsTick;
  const prefs = readProfilePrefs(me?.userId);
  const {
    displayName: resolvedName,
    handle,
    showHandle,
    initial,
  } = resolveProfileIdentity({
    profile: {
      displayName: me?.profile?.displayName,
      username: prefs.username,
      hideDisplayName: prefs.hideDisplayName,
    },
    session: {
      user: {
        name: sessionName,
        email: sessionEmail,
      },
    },
  });
  const primaryRole = resolvePrimaryRole(roles);
  const metadataLine = [
    program.trim(),
    yearLevel.trim() ? `Year ${yearLevel.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const weeklyActivity = buildWeeklyActivity(bookings);

  return (
    <aside className="flex flex-col gap-6">
      <section className="rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]">
        {loading ? (
          <div
            aria-label="Loading profile"
            className="flex min-h-[60px] items-center justify-between gap-3"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <Skeleton className="h-12 w-12 shrink-0 rounded-[14px]" />
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-28" />
              </div>
            </div>
            <Skeleton className="h-8 w-22 shrink-0" />
          </div>
        ) : (
          <div className="flex min-h-[60px] items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              {prefs.avatarDataUrl ? (
                <img
                  src={prefs.avatarDataUrl}
                  alt={resolvedName}
                  className="h-12 w-12 shrink-0 rounded-[14px] border border-[var(--tc-border)] object-cover"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] border border-[var(--tc-border)] bg-[var(--tc-subtle)] text-base font-bold text-[var(--tc-ink)]"
                >
                  {initial}
                </div>
              )}
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
                  <h2 className="max-w-full truncate text-[15px] font-semibold leading-tight text-[var(--tc-ink)]">
                    {resolvedName}
                  </h2>
                  {signedIn && <RoleBadge accountRole={primaryRole} />}
                </div>
                {showHandle && handle && (
                  <p className="w-full truncate text-xs leading-tight text-[var(--tc-muted)]">
                    {handle}
                  </p>
                )}
                {metadataLine && (
                  <p className="w-full truncate text-xs leading-tight text-[var(--tc-muted)]">
                    {metadataLine}
                  </p>
                )}
              </div>
            </div>

            {signedIn ? (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-[var(--tc-subtle)] px-3 text-xs font-semibold text-[var(--tc-ink)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
              >
                Edit Profile
              </button>
            ) : (
              <Link
                to="/login"
                className="inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-[var(--tc-subtle)] px-3.5 text-xs font-semibold text-[var(--tc-ink)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
              >
                Sign in
              </Link>
            )}
          </div>
        )}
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
          {weeklyActivity.bars.map((bar) => (
            <div
              key={bar.day}
              title={`${bar.day}: ${bar.label}`}
              className="group flex cursor-default flex-col items-center gap-1.5 text-center"
            >
              <span
                className={
                  bar.peak
                    ? 'tc-meta-mono rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-ink)]'
                    : 'tc-meta-mono rounded-full px-1.5 py-0.5 text-[10px] font-medium text-[var(--tc-faint)] transition-colors group-hover:bg-[var(--tc-subtle)] group-hover:text-[var(--tc-ink)]'
                }
              >
                {bar.label}
              </span>
              <div className="flex h-24 w-full max-w-7 items-end rounded-full bg-[var(--tc-subtle)] p-1 transition-colors group-hover:bg-[var(--tc-hover)]">
                {bar.pct > 0 ? (
                  <div
                    className={
                      bar.peak
                        ? 'w-full rounded-full bg-[var(--accent)] transition-all duration-150'
                        : 'w-full rounded-full bg-[#18181B]/18 transition-all duration-150 group-hover:bg-[#18181B]/35 dark:bg-[#F4F4F5]/20 dark:group-hover:bg-[#F4F4F5]/40'
                    }
                    style={{ height: `${bar.pct}%` }}
                  />
                ) : (
                  <div className="h-1 w-full rounded-full bg-[var(--tc-border)]" />
                )}
              </div>
              <span className="text-[11px] font-medium text-[var(--tc-muted)] transition-colors group-hover:text-[var(--tc-ink)]">
                {bar.day}
              </span>
            </div>
          ))}
        </div>

        {!weeklyActivity.hasActivity && (
          <p className="mt-3 text-center text-xs text-[var(--tc-muted)]">
            No study activity yet this week
          </p>
        )}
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

      <EditProfileModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        me={me}
        fallbackName={resolvedName}
        onSaved={onProfileSaved}
      />
    </aside>
  );
}
