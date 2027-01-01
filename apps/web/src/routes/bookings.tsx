import {
  ArrowUpRightIcon,
  CalendarBlankIcon,
  ClipboardTextIcon,
  ImageIcon,
  QrCodeIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  Booking,
  IdentityMe,
  SentTipItem,
  Subject,
} from '@techconnect/contracts';
import { useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { Modal } from '../components/ui/modal';
import { Skeleton, SkeletonCard } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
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

function isPastOrEnded(booking: Booking) {
  if (booking.status === 'completed') return true;
  if (['cancelled', 'no_show', 'dropped'].includes(booking.status)) return true;
  return new Date(booking.endsAt).getTime() <= Date.now();
}

function bookingTabForStatus(booking: Booking): BookingTab {
  if (
    booking.status === 'cancelled' ||
    booking.status === 'no_show' ||
    booking.status === 'dropped'
  ) {
    return 'cancelled';
  }
  if (booking.status === 'completed' || isPastOrEnded(booking)) return 'past';
  return 'upcoming';
}

function statusIndicator(booking: Booking) {
  if (booking.status === 'in_progress' && !isPastOrEnded(booking)) {
    return {
      label: 'Live',
      dot: 'bg-[#16A34A] dark:bg-[#4ADE80]',
      pulse: true,
    };
  }
  if (booking.status === 'confirmed' && !isPastOrEnded(booking)) {
    return {
      label: 'Confirmed',
      dot: 'bg-[#16A34A] dark:bg-[#4ADE80]',
      pulse: false,
    };
  }
  if (booking.status === 'requested' && !isPastOrEnded(booking)) {
    return {
      label: 'Scheduled',
      dot: 'bg-[var(--accent)]',
      pulse: false,
    };
  }
  if (booking.status === 'completed' || isPastOrEnded(booking)) {
    return {
      label: booking.status === 'completed' ? 'Completed' : 'Ended',
      dot: 'bg-[var(--accent)]',
      pulse: false,
    };
  }
  return {
    label: booking.status === 'no_show' ? 'No show' : 'Cancelled',
    dot: 'bg-[#D97706] dark:bg-[#FBBF24]',
    pulse: false,
  };
}

function actionLabel(action: string) {
  if (action === 'drop') return 'End session';
  return action.replace('_', ' ');
}

function BookingsPage() {
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [sentTips, setSentTips] = useState<SentTipItem[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<BookingTab>('upcoming');
  const [confirmEndBooking, setConfirmEndBooking] = useState<Booking | null>(
    null,
  );
  const [revision, setRevision] = useState(0);
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const loadKey = userId ? `${userId}:${revision}` : null;

  useEffect(() => {
    if (!loadKey) {
      setBookings([]);
      setSentTips([]);
      setSubjects([]);
      setMe(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    Promise.all([
      api.api.marketplace.bookings.$get().then((r) => read<Booking[]>(r)),
      api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
      api.api.marketplace.subjects
        .$get()
        .then((r) => read<Subject[]>(r))
        .catch(() => [] as Subject[]),
      api.api.safety.tips.sent
        .$get()
        .then((r) => read<SentTipItem[]>(r))
        .catch(() => [] as SentTipItem[]),
    ])
      .then(([b, p, s, tips]) => {
        if (active) {
          setBookings(b);
          setMe(p);
          setSubjects(Array.isArray(s) ? s : []);
          setSentTips(Array.isArray(tips) ? tips : []);
        }
      })
      .catch(() => {
        if (active) {
          toastRef.current.error(
            'Could not load bookings. Refresh the page or check your connection.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadKey]);

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn();
      setRevision((n) => n + 1);
      toast.success('Updated.');
    } catch {
      toast.error('Request could not be completed.');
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
      else toast.info('No attachment found.');
    } catch {
      toast.warning('Attachment unavailable.');
    }
  }

  const isAdmin = Boolean(me?.roles.includes('admin'));
  const subjectById = new Map(subjects.map((s) => [s.id, s.name]));
  const tippedSessionIds = new Set(
    sentTips.map((t) => t.sessionId).filter((id): id is string => Boolean(id)),
  );
  const counts = {
    upcoming: bookings.filter((b) => bookingTabForStatus(b) === 'upcoming')
      .length,
    past: bookings.filter((b) => bookingTabForStatus(b) === 'past').length,
    cancelled: bookings.filter((b) => bookingTabForStatus(b) === 'cancelled')
      .length,
  };
  const visibleBookings = bookings.filter(
    (b) => bookingTabForStatus(b) === tab,
  );

  const tabs: { id: BookingTab; label: string; count: number }[] = [
    { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
    { id: 'past', label: 'Past', count: counts.past },
    { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
  ];

  return (
    <AppShell roles={me?.roles}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
            {isAdmin ? 'Sessions & Oversight' : 'My bookings'}
          </h1>
          <p className="mt-1 text-sm text-[var(--tc-muted)]">
            {isAdmin
              ? 'Admins review platform sessions through Admin Session History.'
              : 'Join live classrooms for active sessions or review read-only summaries once a session ends.'}
          </p>
        </div>
        {!isAdmin && (
          <Link
            to="/tutors"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--tc-surface)] px-4 text-sm font-medium text-[var(--tc-ink)] shadow-[var(--tc-shadow)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
          >
            <span>Find a Tutor</span>
            <ArrowUpRightIcon className="h-4 w-4" weight="regular" />
          </Link>
        )}
      </div>

      {!userId && (
        <div className="rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
          <p className="text-sm text-[var(--tc-muted)]">
            <Link
              to="/login"
              className="font-semibold text-[var(--accent-ink)] underline"
            >
              Sign in
            </Link>{' '}
            to view and manage your peer tutoring bookings.
          </p>
        </div>
      )}

      {userId && loading && !me && (
        <div className="space-y-5">
          <div className="inline-flex gap-1 rounded-full bg-[var(--tc-surface)] p-1 shadow-[var(--tc-shadow)]">
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-7 w-24" />
          </div>
          <section
            aria-label="Loading bookings"
            className="grid gap-5 md:grid-cols-2"
          >
            {[0, 1, 2, 3].map((item) => (
              <SkeletonCard
                key={item}
                className="flex min-h-[196px] flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-11 w-11 shrink-0 rounded-[14px]" />
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-28" />
                    </div>
                  </div>
                  <Skeleton className="h-5 w-20" />
                </div>
                <div className="space-y-2 pt-2">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
                <div className="flex gap-2 pt-3">
                  <Skeleton className="h-9 w-32" />
                  <Skeleton className="h-9 w-24" />
                </div>
              </SkeletonCard>
            ))}
          </section>
        </div>
      )}

      {userId && !(loading && !me) && isAdmin && (
        <EmptyState
          icon={ClipboardTextIcon}
          title="Admin Session Oversight"
          description="Admins do not hold personal bookings. Review scheduled and completed tutoring sessions, participants, and report flags in Admin Session History."
          action={
            <Link
              to="/safety"
              search={{ tab: 'admin' }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              <span>Open Admin Session History</span>
              <ArrowUpRightIcon className="h-3.5 w-3.5" weight="regular" />
            </Link>
          }
        />
      )}

      {userId && !(loading && !me) && !isAdmin && (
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
                        ? 'inline-flex items-center justify-center gap-1.5 rounded-full bg-[#18181B] px-4 py-1.5 text-xs font-semibold text-white transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] dark:bg-[#F4F4F5] dark:text-[#18181B]'
                        : 'inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium text-[var(--tc-muted)] transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:bg-[var(--tc-subtle)] hover:text-[var(--tc-ink)]'
                    }
                  >
                    <span className="leading-none">{item.label}</span>
                    <span
                      className={
                        active
                          ? 'tc-meta-mono inline-flex items-center text-[11px] leading-none tabular-nums opacity-80'
                          : 'tc-meta-mono inline-flex items-center text-[11px] leading-none tabular-nums text-[var(--tc-faint)]'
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
              key={tab}
              aria-label="Bookings list"
              className="tc-panel-enter grid gap-5 md:grid-cols-2"
            >
              {visibleBookings.map((b) => {
                const trackName = subjectById.get(b.subjectId) ?? 'CIT Track';
                const status = statusIndicator(b);
                const ended = isPastOrEnded(b);
                const isLiveClassroom =
                  (b.status === 'confirmed' || b.status === 'in_progress') &&
                  !ended;
                const canOpenSummary = b.status === 'completed' || ended;
                const canPromptTip =
                  !isAdmin &&
                  b.status === 'completed' &&
                  b.learnerId === userId &&
                  b.tutorId !== userId &&
                  !tippedSessionIds.has(b.id);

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
                      {isLiveClassroom && (
                        <Link
                          to="/classroom/$sessionId"
                          params={{ sessionId: b.id }}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                        >
                          <span>Open classroom</span>
                          <ArrowUpRightIcon
                            className="h-3.5 w-3.5"
                            weight="regular"
                          />
                        </Link>
                      )}

                      {!isLiveClassroom &&
                        canOpenSummary &&
                        !['cancelled', 'no_show', 'dropped'].includes(
                          b.status,
                        ) && (
                          <Link
                            to="/classroom/$sessionId"
                            params={{ sessionId: b.id }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-4 text-xs font-medium text-[var(--tc-ink)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                          >
                            <ClipboardTextIcon
                              className="h-3.5 w-3.5"
                              weight="regular"
                            />
                            <span>Session summary</span>
                          </Link>
                        )}

                      {bookingActions(b, userId).map((action) => (
                        <Button
                          key={action}
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (action === 'drop') {
                              setConfirmEndBooking(b);
                              return;
                            }
                            void run(async () =>
                              read(
                                await api.api.marketplace.bookings[
                                  ':id'
                                ].actions.$post({
                                  param: { id: b.id },
                                  json: { action },
                                }),
                              ),
                            );
                          }}
                        >
                          {actionLabel(action)}
                        </Button>
                      ))}

                      {canPromptTip && (
                        <Link
                          to="/classroom/$sessionId"
                          params={{ sessionId: b.id }}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-3.5 text-xs font-medium text-[var(--tc-ink)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                        >
                          <QrCodeIcon
                            className="h-3.5 w-3.5"
                            weight="regular"
                          />
                          <span>Tip tutor</span>
                        </Link>
                      )}

                      {b.hasAttachment && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void screenshot(b.id)}
                        >
                          <ImageIcon className="h-3.5 w-3.5" weight="regular" />
                          <span>View attachment</span>
                        </Button>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          ) : (
            <EmptyState
              icon={CalendarBlankIcon}
              title={
                bookings.length === 0 ? 'No bookings yet' : `No ${tab} sessions`
              }
              description={
                tab === 'upcoming'
                  ? 'Pick a CIT track and schedule a 1-on-1 peer session when you are ready.'
                  : tab === 'past'
                    ? 'Completed sessions and their read-only logs, shared files, and ratings appear here.'
                    : 'Cancelled or missed bookings appear here for reference.'
              }
              action={
                <Link
                  to="/tutors"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  <span>Find a Tutor</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
                </Link>
              }
            />
          )}
        </>
      )}

      <Modal
        open={Boolean(confirmEndBooking)}
        onClose={() => setConfirmEndBooking(null)}
        title="End active session?"
        subtitle={confirmEndBooking?.topicTitle}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setConfirmEndBooking(null)}
            >
              Keep session
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                const target = confirmEndBooking;
                setConfirmEndBooking(null);
                if (!target) return;
                void run(async () =>
                  read(
                    await api.api.marketplace.bookings[':id'].actions.$post({
                      param: { id: target.id },
                      json: { action: 'drop' },
                    }),
                  ),
                );
              }}
            >
              End session
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[var(--tc-muted)]">
          Ending this active session closes live video and whiteboard access
          for both participants and moves the booking out of Upcoming.
        </p>
      </Modal>
    </AppShell>
  );
}
