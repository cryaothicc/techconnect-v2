import {
  ArrowUpRightIcon,
  BellIcon,
  CalendarBlankIcon,
  ImageIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  Booking,
  IdentityMe,
  Notice,
  Subject,
} from '@techconnect/contracts';
import { useEffect, useState } from 'react';
import { AppHeader } from '../components/app-header';
import { Button } from '../components/ui/button';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import {
  bookingActions,
  formatManila,
  initials,
  read,
} from '../lib/marketplace-ui';

export const Route = createFileRoute('/bookings')({ component: BookingsPage });

type BookingTab = 'upcoming' | 'past' | 'cancelled';

function bookingTabForStatus(status: Booking['status']): BookingTab {
  if (status === 'completed') return 'past';
  if (status === 'cancelled' || status === 'no_show' || status === 'dropped') {
    return 'cancelled';
  }
  return 'upcoming';
}

function statusIndicator(status: Booking['status']) {
  if (status === 'in_progress') {
    return {
      label: 'Live',
      dot: 'bg-[#16A34A] dark:bg-[#4ADE80]',
      pulse: true,
    };
  }
  if (status === 'confirmed') {
    return {
      label: 'Confirmed',
      dot: 'bg-[#16A34A] dark:bg-[#4ADE80]',
      pulse: false,
    };
  }
  if (status === 'requested') {
    return {
      label: 'Scheduled',
      dot: 'bg-[var(--accent)]',
      pulse: false,
    };
  }
  if (status === 'completed') {
    return {
      label: 'Completed',
      dot: 'bg-[var(--accent)]',
      pulse: false,
    };
  }
  return {
    label: status === 'no_show' ? 'No show' : 'Cancelled',
    dot: 'bg-[#D97706] dark:bg-[#FBBF24]',
    pulse: false,
  };
}

function BookingsPage() {
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [tab, setTab] = useState<BookingTab>('upcoming');
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
  const loadKey = userId ? `${userId}:${revision}` : null;

  useEffect(() => {
    if (!loadKey) {
      setBookings([]);
      setNotices([]);
      setSubjects([]);
      setMe(null);
      return;
    }
    let active = true;
    Promise.all([
      api.api.marketplace.bookings.$get().then((r) => read<Booking[]>(r)),
      api.api.marketplace.notifications.$get().then((r) => read<Notice[]>(r)),
      api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
      api.api.marketplace.subjects
        .$get()
        .then((r) => read<Subject[]>(r))
        .catch(() => [] as Subject[]),
    ])
      .then(([b, n, p, s]) => {
        if (active) {
          setBookings(b);
          setNotices(n);
          setMe(p);
          setSubjects(Array.isArray(s) ? s : []);
        }
      })
      .catch(() => {
        if (active) setMessage('Could not load bookings.');
      });
    return () => {
      active = false;
    };
  }, [loadKey]);

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn();
      setRevision((n) => n + 1);
      setMessage('Updated.');
    } catch {
      setMessage('Request could not be completed.');
    }
  }

  async function screenshot(id: string) {
    try {
      const result = await read<{ url: string | null }>(
        await api.api.marketplace.bookings[':id'].screenshot.$get({
          param: { id },
        }),
      );
      if (result.url) window.open(result.url, '_blank', 'noopener,noreferrer');
      else setMessage('No screenshot attached.');
    } catch {
      setMessage('Screenshot unavailable.');
    }
  }

  const subjectById = new Map(subjects.map((s) => [s.id, s.name]));
  const counts = {
    upcoming: bookings.filter(
      (b) => bookingTabForStatus(b.status) === 'upcoming',
    ).length,
    past: bookings.filter((b) => bookingTabForStatus(b.status) === 'past')
      .length,
    cancelled: bookings.filter(
      (b) => bookingTabForStatus(b.status) === 'cancelled',
    ).length,
  };
  const visibleBookings = bookings.filter(
    (b) => bookingTabForStatus(b.status) === tab,
  );

  const tabs: { id: BookingTab; label: string; count: number }[] = [
    { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
    { id: 'past', label: 'Past', count: counts.past },
    { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
  ];

  return (
    <div className="min-h-screen">
      <AppHeader isTutor={me?.roles.includes('tutor')} />

      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 pb-24 pt-5 sm:px-6 md:py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
              My bookings
            </h1>
            <p className="mt-1 text-sm text-[var(--tc-muted)]">
              Manage upcoming peer sessions, open live classrooms, and review
              past bookings.
            </p>
          </div>
          <Link
            to="/tutors"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--tc-surface)] px-4 text-sm font-medium text-[var(--tc-ink)] shadow-[var(--tc-shadow)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
          >
            <span>Find a Tutor</span>
            <ArrowUpRightIcon className="h-4 w-4" weight="regular" />
          </Link>
        </div>

        {!userId && (
          <div className="rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
            <p className="text-sm text-[var(--tc-muted)]">
              <Link
                to="/identity"
                className="font-semibold text-[var(--accent-ink)] underline"
              >
                Sign in
              </Link>{' '}
              to view and manage your peer tutoring bookings.
            </p>
          </div>
        )}

        {userId && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Booking status filter"
                className="inline-flex items-center gap-1 rounded-full bg-[var(--tc-surface)] p-1 shadow-[var(--tc-shadow)]"
              >
                {tabs.map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(item.id)}
                      className={
                        active
                          ? 'inline-flex items-center gap-2 rounded-full bg-[#18181B] px-4 py-1.5 text-xs font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#18181B]'
                          : 'inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-subtle)] hover:text-[var(--tc-ink)]'
                      }
                    >
                      <span>{item.label}</span>
                      <span
                        className={
                          active
                            ? 'tc-meta-mono text-[11px] opacity-80'
                            : 'tc-meta-mono text-[11px] text-[var(--tc-faint)]'
                        }
                      >
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {visibleBookings.length > 0 ? (
              <section
                aria-label="Bookings list"
                className="grid gap-5 md:grid-cols-2"
              >
                {visibleBookings.map((b) => {
                  const trackName = subjectById.get(b.subjectId) ?? 'CIT Track';
                  const status = statusIndicator(b.status);
                  const canOpenClassroom = [
                    'confirmed',
                    'in_progress',
                    'completed',
                  ].includes(b.status);
                  const isActiveSession =
                    b.status === 'confirmed' || b.status === 'in_progress';

                  return (
                    <article
                      key={b.id}
                      className="flex h-full min-w-0 flex-col rounded-3xl border border-transparent bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] transition-all duration-150 hover:border-[var(--accent)]/30"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            aria-hidden="true"
                            className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] border border-[var(--tc-border)] bg-[var(--accent-soft)] text-sm font-bold text-[var(--tc-ink)]"
                          >
                            {initials(trackName)}
                          </div>
                          <div className="min-w-0">
                            <h2 className="truncate text-base font-semibold text-[var(--tc-ink)]">
                              {b.topicTitle}
                            </h2>
                            <p className="truncate text-xs text-[var(--tc-muted)]">
                              {trackName} · {b.mode} · {b.status}
                            </p>
                          </div>
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-[var(--tc-muted)]">
                          {status.pulse ? (
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="tc-pulse-dot absolute inline-flex h-full w-full rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
                              <span
                                className={`relative inline-flex h-1.5 w-1.5 rounded-full ${status.dot}`}
                              />
                            </span>
                          ) : (
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${status.dot}`}
                            />
                          )}
                          {status.label}
                        </span>
                      </div>

                      <p className="mt-3.5 line-clamp-2 min-h-[2.5rem] text-sm leading-5 text-[var(--tc-muted)]">
                        {b.problemDescription}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--tc-subtle)] px-3 py-1 text-xs text-[var(--tc-muted)]">
                          <CalendarBlankIcon
                            className="h-3.5 w-3.5 shrink-0 text-[var(--tc-faint)]"
                            weight="regular"
                          />
                          <span className="tc-meta-mono">
                            {formatManila(b.startsAt)}
                          </span>
                          <span>Asia/Manila</span>
                        </span>
                      </div>

                      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                        {canOpenClassroom && (
                          <Link
                            to="/classroom/$sessionId"
                            params={{ sessionId: b.id }}
                            className={
                              isActiveSession
                                ? 'inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]'
                                : 'inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-4 text-xs font-medium text-[var(--tc-ink)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]'
                            }
                          >
                            <span>Open classroom</span>
                            <ArrowUpRightIcon
                              className="h-3.5 w-3.5"
                              weight="regular"
                            />
                          </Link>
                        )}

                        {bookingActions(b, userId).map((action) => (
                          <Button
                            key={action}
                            type="button"
                            size="sm"
                            variant="outline"
                            className="capitalize"
                            onClick={() =>
                              void run(async () =>
                                read(
                                  await api.api.marketplace.bookings[
                                    ':id'
                                  ].actions.$post({
                                    param: { id: b.id },
                                    json: { action },
                                  }),
                                ),
                              )
                            }
                          >
                            {action.replace('_', ' ')}
                          </Button>
                        ))}

                        {b.status === 'completed' && b.learnerId === userId && (
                          <Link
                            to="/support"
                            search={{ tutorId: b.tutorId }}
                            className="inline-flex h-9 items-center rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-3.5 text-xs font-medium text-[var(--tc-ink)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                          >
                            Tip tutor
                          </Link>
                        )}

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void screenshot(b.id)}
                        >
                          <ImageIcon className="h-3.5 w-3.5" weight="regular" />
                          <span>View screenshot</span>
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </section>
            ) : (
              <div className="rounded-3xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-surface)]/75 p-8 text-center">
                <p className="text-sm font-semibold text-[var(--tc-ink)]">
                  {bookings.length === 0
                    ? 'No bookings yet.'
                    : `No ${tab} sessions.`}
                </p>
                <p className="mt-1 text-xs text-[var(--tc-muted)]">
                  Browse verified peer tutors to book an Instant or scheduled
                  session.
                </p>
                <div className="mt-4">
                  <Link
                    to="/tutors"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    <span>Find a Tutor</span>
                    <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
                  </Link>
                </div>
              </div>
            )}

            <section className="space-y-3 pt-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
                  Notifications
                </h2>
                <span className="tc-meta-mono text-xs text-[var(--tc-faint)]">
                  {notices.filter((n) => !n.readAt).length} unread
                </span>
              </div>

              {notices.length > 0 ? (
                <div className="grid gap-3">
                  {notices.map((n) => (
                    <article
                      key={n.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-[var(--tc-surface)] p-4 shadow-[var(--tc-shadow)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--tc-subtle)] text-[var(--tc-muted)]">
                          <BellIcon className="h-4 w-4" weight="regular" />
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--tc-ink)]">
                            {!n.readAt && (
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                            )}
                            <span className="truncate">{n.title}</span>
                          </p>
                          <p className="text-xs text-[var(--tc-muted)]">
                            {n.message}
                          </p>
                        </div>
                      </div>
                      {!n.readAt && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void run(async () =>
                              read(
                                await api.api.marketplace.notifications[
                                  ':id'
                                ].read.$put({
                                  param: { id: n.id },
                                }),
                              ),
                            )
                          }
                        >
                          Mark read
                        </Button>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-3xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-surface)]/75 p-5 text-xs text-[var(--tc-muted)]">
                  No notifications right now.
                </div>
              )}
            </section>
          </>
        )}

        {message && (
          <p
            role="status"
            className="text-xs font-medium text-[var(--tc-muted)]"
          >
            {message}
          </p>
        )}
      </main>
    </div>
  );
}
