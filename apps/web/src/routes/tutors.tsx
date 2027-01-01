import {
  CaretRightIcon,
  MagnifyingGlassIcon,
  StarIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  Availability,
  IdentityMe,
  Subject,
  TutorCard as TutorCardModel,
  TutorPage,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/app-shell';
import {
  type DirectoryTutor,
  TutorCard,
} from '../components/tutors/tutor-card';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { Modal } from '../components/ui/modal';
import { SelectMenu } from '../components/ui/select-menu';
import { Skeleton, SkeletonCard } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { defaultWeekly, initials, read } from '../lib/marketplace-ui';

export const Route = createFileRoute('/tutors')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { subjectId?: string; q?: string } => ({
    ...(typeof search.subjectId === 'string' && search.subjectId
      ? { subjectId: search.subjectId }
      : {}),
    ...(typeof search.q === 'string' && search.q ? { q: search.q } : {}),
  }),
  component: FindTutors,
});

const dayNames = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function FindTutors() {
  const { subjectId: initialSubjectParam, q: initialQParam } =
    Route.useSearch();
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState(initialSubjectParam ?? '');
  const [q, setQ] = useState(initialQParam ?? '');
  const [query, setQuery] = useState(initialQParam ?? '');
  const [favorites, setFavorites] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<TutorPage | null>(null);
  const [bookingTutor, setBookingTutor] = useState<DirectoryTutor | null>(null);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [detailTutor, setDetailTutor] = useState<DirectoryTutor | null>(null);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const activeModalTutor = bookingTutor ?? detailTutor;
  const activeModalTutorId = activeModalTutor?.userId;
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [me, setMe] = useState<IdentityMe | null>(null);

  const searchKey = ready
    ? JSON.stringify([subjectId, query, favorites, page, revision])
    : null;

  useEffect(() => {
    setResult(null);
    setBookingTutor(null);
    setDetailTutor(null);
    setReady(false);
    setFetching(true);
    setMe(null);
    if (!userId) {
      setResult(null);
      setReady(false);
      setFetching(false);
      setMe(null);
      return;
    }
    let active = true;
    Promise.all([
      api.api.marketplace.subjects.$get().then((r) => read<Subject[]>(r)),
      api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
    ])
      .then(([list, person]) => {
        if (active) {
          setSubjects(list);
          if (initialSubjectParam && !list.some((s) => s.id === initialSubjectParam)) {
            setSubjectId('');
          }
          setMe(person);
          setReady(true);
        }
      })
      .catch(() => {
        if (active) {
          setFetching(false);
          toastRef.current.error('Could not load tutor discovery.');
        }
      });
    return () => {
      active = false;
    };
  }, [userId, initialSubjectParam]);

  useEffect(() => {
    if (initialSubjectParam !== undefined) {
      setSubjectId(initialSubjectParam);
      setPage(1);
    }
  }, [initialSubjectParam]);

  useEffect(() => {
    if (initialQParam !== undefined) {
      setQ(initialQParam);
      setQuery(initialQParam);
      setPage(1);
    }
  }, [initialQParam]);

  // Debounced instant filtering while preserving explicit Search submit
  useEffect(() => {
    if (q === query) return;
    const handle = setTimeout(() => {
      setQuery(q);
      setPage(1);
    }, 220);
    return () => clearTimeout(handle);
  }, [q, query]);

  useEffect(() => {
    if (!userId) return;
    const refreshVisibility = () => {
      setResult(null);
      setBookingTutor(null);
      setDetailTutor(null);
      setRevision((n) => n + 1);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshVisibility();
      else {
        setResult(null);
        setBookingTutor(null);
        setDetailTutor(null);
      }
    };
    window.addEventListener('focus', refreshVisibility);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', refreshVisibility);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [userId]);

  useEffect(() => {
    setResult(null);
    setBookingTutor(null);
    setDetailTutor(null);
    if (!searchKey) return;
    setFetching(true);
    let active = true;
    api.api.marketplace.tutors
      .$get({
        query: {
          ...(subjectId ? { subjectId } : {}),
          ...(query ? { q: query } : {}),
          page: String(page),
          favoritesOnly: String(favorites),
        },
      })
      .then((r) => read<TutorPage>(r))
      .then((data) => {
        if (active) {
          setResult(data);
          setFetching(false);
        }
      })
      .catch(() => {
        if (active) {
          setFetching(false);
          toastRef.current.error('Search unavailable.');
        }
      });
    return () => {
      active = false;
    };
  }, [searchKey, subjectId, query, favorites, page]);

  useEffect(() => {
    setAvailability(null);
    if (!activeModalTutorId) return;
    let active = true;
    api.api.marketplace.availability[':tutorId']
      .$get({ param: { tutorId: activeModalTutorId } })
      .then((r) => read<Availability>(r))
      .then((data) => {
        if (active) setAvailability(data);
      })
      .catch(() => {
        if (active) {
          setBookingTutor(null);
          setDetailTutor(null);
          toastRef.current.warning('Availability could not be loaded.');
        }
      });
    return () => {
      active = false;
    };
  }, [activeModalTutorId]);

  async function favorite(tutor: TutorCardModel) {
    try {
      await read(
        await api.api.marketplace.favorites[':tutorId'].$put({
          param: { tutorId: tutor.userId },
          json: { enabled: !tutor.favorite },
        }),
      );
      setRevision((n) => n + 1);
      toast.success(
        tutor.favorite
          ? 'Removed from your private favorites.'
          : 'Saved to your private favorites.',
      );
    } catch {
      toast.error('Could not update favorite.');
    }
  }

  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bookingTutor) return;
    const form = new FormData(event.currentTarget);
    const mode = form.get('mode') as 'scheduled' | 'instant';
    const local = String(form.get('start') ?? '');
    const start = local ? new Date(`${local}+08:00`) : null;
    if (mode === 'scheduled' && (!start || !Number.isFinite(start.getTime()))) {
      toast.warning('Enter a Manila date and time.');
      return;
    }
    if (form.get('honor') !== 'on') {
      toast.warning('Confirm the honor code.');
      return;
    }
    const intent = {
      tutorId: bookingTutor.userId,
      subjectId: String(form.get('subject')),
      topicTitle: String(form.get('topic')),
      problemDescription: String(form.get('problem')),
      honorConfirmed: true as const,
      mode,
      durationMinutes: Number(form.get('duration')),
      ...(mode === 'scheduled' && start
        ? { startsAt: start.toISOString() }
        : {}),
    };
    const screenshot = form.get('screenshot');
    try {
      if (screenshot instanceof File && screenshot.size) {
        await read(
          await api.api.marketplace.bookings['with-screenshot'].$post({
            form: { intent: JSON.stringify(intent), screenshot },
          }),
        );
      } else {
        await read(await api.api.marketplace.bookings.$post({ json: intent }));
      }
      setBookingTutor(null);
      toast.success('Booking submitted. View it in My bookings.');
    } catch {
      toast.error(
        'Booking could not be created. Check availability and details.',
      );
    }
  }

  const isAdmin = Boolean(me?.roles.includes('admin'));
  const cards = (result?.items ?? []) as DirectoryTutor[];

  const subjectFilterOptions = [
    { value: '', label: 'All subjects' },
    ...subjects.map((s) => ({ value: s.id, label: s.name })),
  ];

  const weeklyRows = (
    availability?.weekly.length ? availability.weekly : defaultWeekly()
  ).slice();

  return (
    <AppShell roles={me?.roles}>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
          Find Tutors
        </h1>
        <p className="mt-1 text-sm text-[var(--tc-muted)]">
          Match by subject or problem topic with verified peer tutors.
        </p>
      </div>

      {!userId && (
        <section className="rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
          <p className="text-sm text-[var(--tc-muted)]">
            Sign in to discover tutors.{' '}
            <Link
              to="/login"
              className="font-semibold text-[var(--tc-cobalt-ink)] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </section>
      )}

      {userId && (
        <>
          <form
            className={
              isAdmin
                ? 'grid gap-3 rounded-3xl bg-[var(--tc-surface)] p-4 shadow-[var(--tc-shadow)] md:grid-cols-[minmax(0,220px)_minmax(0,1fr)_auto] md:items-center'
                : 'grid gap-3 rounded-3xl bg-[var(--tc-surface)] p-4 shadow-[var(--tc-shadow)] md:grid-cols-[minmax(0,220px)_minmax(0,1fr)_auto_auto] md:items-center'
            }
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(q);
              setPage(1);
            }}
          >
            <SelectMenu
              ariaLabel="Subject"
              srOnlyLabel
              placeholder={subjectId && !ready ? 'Loading track…' : 'All subjects'}
              value={subjectId}
              onValueChange={(next) => {
                setSubjectId(next);
                setPage(1);
              }}
              options={subjectFilterOptions}
              triggerClassName="rounded-full"
            />

            <label className="block min-w-0">
              <span className="sr-only">Topic or tutor</span>
              <div className="relative flex items-center">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--tc-faint)]" />
                <input
                  className="h-10 w-full min-w-0 rounded-full pl-10 pr-4 text-sm font-normal"
                  placeholder="Search topic, lab, or name…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  maxLength={100}
                />
              </div>
            </label>

            {!isAdmin && (
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[var(--tc-subtle)] px-4 text-sm font-medium text-[var(--tc-ink)]">
                <input
                  type="checkbox"
                  checked={favorites}
                  onChange={(e) => {
                    setFavorites(e.target.checked);
                    setPage(1);
                  }}
                  className="accent-[var(--accent)]"
                />
                <span>My favorites</span>
              </label>
            )}

            <Button type="submit" className="h-10 px-6">
              Search
            </Button>
          </form>

          <div className="min-h-[280px]">
            {!ready || fetching || result === null ? (
              <section
                aria-label="Loading tutors"
                className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
              >
                {[0, 1, 2, 3, 4, 5].map((item) => (
                  <SkeletonCard
                    key={item}
                    className="flex h-[248px] flex-col justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <Skeleton className="h-12 w-12 shrink-0 rounded-[14px]" />
                      <div className="min-w-0 flex-1 space-y-2 pt-0.5">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-20" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-4/5" />
                    </div>
                    <div className="flex gap-2">
                      <Skeleton className="h-6 w-20" />
                      <Skeleton className="h-6 w-24" />
                    </div>
                    <div className="flex gap-2 pt-1">
                      <Skeleton className="h-9 flex-1" />
                      <Skeleton className="h-9 w-24" />
                    </div>
                  </SkeletonCard>
                ))}
              </section>
            ) : cards.length > 0 ? (
              <section
                aria-label="Tutor results"
                className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
              >
                {cards.map((t) => (
                  <TutorCard
                    key={t.userId}
                    tutor={t}
                    canBook={!isAdmin}
                    selected={
                      bookingTutor?.userId === t.userId ||
                      detailTutor?.userId === t.userId
                    }
                    onInspect={(item) => {
                      setBookingTutor(null);
                      setDetailTutor(item);
                    }}
                    onBook={(item) => {
                      if (isAdmin) return;
                      setDetailTutor(null);
                      setBookingTutor(item);
                    }}
                    onToggleFavorite={(item) => {
                      if (!isAdmin) void favorite(item);
                    }}
                  />
                ))}
              </section>
            ) : (
              <EmptyState
                icon={UsersIcon}
                title="No tutors found."
                description="Try another CIT track, clear your topic filter, or toggle favorites off."
                action={
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setSubjectId('');
                      setQ('');
                      setQuery('');
                      setFavorites(false);
                      setPage(1);
                    }}
                  >
                    Show all tracks
                  </Button>
                }
              />
            )}
          </div>

          {(cards.length > 0 || page > 1) && (
            <div className="mx-auto flex w-fit items-center gap-4 rounded-full bg-[var(--tc-surface)] px-2.5 py-2 shadow-[var(--tc-shadow)]">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={fetching || page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="tabular-nums px-1 text-xs font-medium text-[var(--tc-muted)]">
                Page {page}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={fetching || !result?.hasMore}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}

      <Modal
        open={Boolean(userId && detailTutor)}
        onClose={() => setDetailTutor(null)}
        title={detailTutor?.displayName ?? 'Tutor details'}
        eyebrow="Verified peer tutor"
        maxWidthClass="max-w-lg"
      >
        {detailTutor && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div
                aria-hidden="true"
                className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] border border-[var(--tc-border)] bg-[var(--accent-soft)] text-sm font-bold text-[var(--tc-ink)]"
              >
                {initials(detailTutor.displayName)}
              </div>
              <div className="min-w-0 text-xs text-[var(--tc-muted)]">
                <p className="font-semibold text-[var(--tc-ink)]">
                  {detailTutor.accepting
                    ? detailTutor.onlineForInstant
                      ? 'Available for Instant & Scheduled sessions'
                      : 'Available for Scheduled sessions'
                    : 'Currently paused'}
                </p>
                {typeof detailTutor.rating === 'number' &&
                  typeof detailTutor.completedHours === 'number' && (
                    <p className="mt-0.5 inline-flex items-center gap-1">
                      <StarIcon
                        className="h-3.5 w-3.5 text-[var(--accent)]"
                        weight="fill"
                      />
                      <span className="tc-meta-mono font-semibold text-[var(--tc-ink)]">
                        {detailTutor.rating.toFixed(1)}
                      </span>
                      <span className="tc-meta-mono">
                        · {detailTutor.completedHours} completed hrs
                      </span>
                    </p>
                  )}
              </div>
            </div>

            <p className="rounded-2xl bg-[var(--tc-subtle)] p-4 text-sm leading-relaxed text-[var(--tc-ink)]">
              {detailTutor.headline}
            </p>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--tc-muted)]">
                CIT Tracks
              </p>
              <div className="flex flex-wrap gap-1.5">
                {detailTutor.subjects.map((s) => (
                  <span
                    key={s.id}
                    className="rounded-full bg-[var(--tc-subtle)] px-3 py-1 text-xs font-medium text-[var(--tc-ink)]"
                  >
                    {s.name}
                  </span>
                ))}
              </div>
            </div>

            {availability && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--tc-muted)]">
                  Weekly availability · Asia/Manila
                </p>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {weeklyRows.map((w) => (
                    <li
                      key={w.dayOfWeek}
                      className="flex justify-between rounded-xl bg-[var(--tc-subtle)] px-3 py-2 text-xs text-[var(--tc-muted)]"
                    >
                      <span className="font-semibold text-[var(--tc-ink)]">
                        {dayNames[w.dayOfWeek]}
                      </span>
                      <span className="tabular-nums">
                        {w.active
                          ? `${w.startTime}–${w.endTime}`
                          : 'Unavailable'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDetailTutor(null)}
              >
                Close
              </Button>
              {!isAdmin && (
                <Button
                  type="button"
                  disabled={!detailTutor.accepting}
                  onClick={() => {
                    const target = detailTutor;
                    setDetailTutor(null);
                    setBookingTutor(target);
                  }}
                >
                  Book session
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(userId && !isAdmin && bookingTutor)}
        onClose={() => {
          setBookingTutor(null);
          setAvailabilityOpen(false);
        }}
        title={bookingTutor ? `Book ${bookingTutor.displayName}` : 'Book tutor'}
        eyebrow="Request a 1-on-1 session"
        maxWidthClass="max-w-xl"
        footer={
          bookingTutor ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--tc-ink)] sm:text-sm">
                <input
                  type="checkbox"
                  name="honor"
                  form="book-tutor-form"
                  required
                  className="accent-[var(--accent)]"
                />
                <span>I confirm the honor code.</span>
              </label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setBookingTutor(null);
                    setAvailabilityOpen(false);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" form="book-tutor-form">
                  Send request
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {bookingTutor && (
          <div className="space-y-3.5">
            {availability && (
              <div className="rounded-2xl bg-[var(--tc-subtle)] p-3 text-xs">
                <button
                  type="button"
                  aria-expanded={availabilityOpen}
                  onClick={() => setAvailabilityOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 text-left font-semibold text-[var(--tc-ink)] focus-visible:outline-none"
                >
                  <span>Availability · Asia/Manila</span>
                  <CaretRightIcon
                    className={`h-3.5 w-3.5 shrink-0 text-[var(--tc-muted)] transition-transform duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      availabilityOpen ? 'rotate-90' : 'rotate-0'
                    }`}
                    weight="bold"
                  />
                </button>
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    availabilityOpen
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="pt-2.5">
                      <ul className="grid gap-1.5 sm:grid-cols-2">
                        {weeklyRows.map((w) => (
                          <li
                            key={w.dayOfWeek}
                            className="flex justify-between rounded-xl bg-[var(--tc-surface)] px-3 py-2 text-[var(--tc-muted)]"
                          >
                            <span className="font-semibold text-[var(--tc-ink)]">
                              {dayNames[w.dayOfWeek]}
                            </span>
                            <span className="tabular-nums">
                              {w.active
                                ? `${w.startTime}–${w.endTime}`
                                : 'Unavailable'}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {availability.overrides.map((o) => (
                        <p
                          key={o.date}
                          className="mt-2 tabular-nums text-[var(--tc-muted)]"
                        >
                          {o.date} ·{' '}
                          {o.active
                            ? `${o.startTime}–${o.endTime}`
                            : 'Unavailable'}
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <form id="book-tutor-form" onSubmit={book} className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectMenu
                  label="Subject"
                  name="subject"
                  defaultValue={
                    subjectId &&
                    bookingTutor.subjects.some((s) => s.id === subjectId)
                      ? subjectId
                      : bookingTutor.subjects[0]?.id
                  }
                  options={bookingTutor.subjects.map((s) => ({
                    value: s.id,
                    label: s.name,
                  }))}
                />

                <SelectMenu
                  label="Session type"
                  name="mode"
                  defaultValue="scheduled"
                  options={[
                    { value: 'scheduled', label: 'Scheduled' },
                    ...(bookingTutor.onlineForInstant
                      ? [{ value: 'instant', label: 'Instant Session' }]
                      : []),
                  ]}
                />
              </div>

              <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
                Topic
                <input
                  name="topic"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="e.g., Recursive backtracking or SQL joins"
                  className="h-9 w-full rounded-xl px-3.5 text-sm"
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
                Problem
                <textarea
                  name="problem"
                  required
                  minLength={2}
                  maxLength={4000}
                  rows={2}
                  placeholder="Describe what you have tried and where you are stuck."
                  className="w-full rounded-2xl p-3 text-sm"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
                  Start (Asia/Manila, scheduled only)
                  <input
                    type="datetime-local"
                    name="start"
                    className="h-9 w-full rounded-xl px-3 text-sm"
                  />
                </label>

                <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
                  Duration in minutes
                  <input
                    type="number"
                    name="duration"
                    min={15}
                    max={180}
                    defaultValue={60}
                    required
                    className="tabular-nums h-9 w-full rounded-xl px-3.5 text-sm"
                  />
                </label>
              </div>

              <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
                Optional screenshot (JPEG or PNG)
                <input
                  type="file"
                  name="screenshot"
                  accept="image/jpeg,image/png"
                />
              </label>
            </form>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
