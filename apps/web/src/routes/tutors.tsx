import { CaretDownIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  Availability,
  IdentityMe,
  Subject,
  TutorCard as TutorCardModel,
  TutorPage,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { AppHeader } from '../components/app-header';
import {
  type DirectoryTutor,
  TutorCard,
} from '../components/tutors/tutor-card';
import { Button } from '../components/ui/button';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { defaultWeekly, read } from '../lib/marketplace-ui';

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

function FindTutors() {
  const { subjectId: initialSubjectParam, q: initialQParam } =
    Route.useSearch();
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState(initialSubjectParam ?? '');
  const [q, setQ] = useState(initialQParam ?? '');
  const [query, setQuery] = useState(initialQParam ?? '');
  const [favorites, setFavorites] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<TutorPage | null>(null);
  const [selected, setSelected] = useState<TutorCardModel | null>(null);
  const [notice, setNotice] = useState('');
  const [availability, setAvailability] = useState<Availability | null>(null);
  const selectedId = selected?.userId;
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<IdentityMe | null>(null);

  const searchKey = ready
    ? JSON.stringify([subjectId, query, favorites, page, revision])
    : null;

  useEffect(() => {
    setResult(null);
    setSelected(null);
    setReady(false);
    setMe(null);
    if (!userId) {
      setResult(null);
      setReady(false);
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
          setSubjectId(
            initialSubjectParam &&
              list.some((s) => s.id === initialSubjectParam)
              ? initialSubjectParam
              : (list[0]?.id ?? ''),
          );
          setMe(person);
          setReady(true);
        }
      })
      .catch(() => {
        if (active) setNotice('Could not load tutor discovery.');
      });
    return () => {
      active = false;
    };
  }, [userId, initialSubjectParam]);

  useEffect(() => {
    if (initialQParam !== undefined) {
      setQ(initialQParam);
      setQuery(initialQParam);
      setPage(1);
    }
  }, [initialQParam]);

  useEffect(() => {
    if (!userId) return;
    const refreshVisibility = () => {
      setResult(null);
      setSelected(null);
      setRevision((n) => n + 1);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshVisibility();
      else {
        setResult(null);
        setSelected(null);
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
    setSelected(null);
    if (!searchKey) return;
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
        if (active) setResult(data);
      })
      .catch(() => {
        if (active) setNotice('Search unavailable.');
      });
    return () => {
      active = false;
    };
  }, [searchKey, subjectId, query, favorites, page]);

  useEffect(() => {
    setAvailability(null);
    if (!selectedId) return;
    let active = true;
    api.api.marketplace.availability[':tutorId']
      .$get({ param: { tutorId: selectedId } })
      .then((r) => read<Availability>(r))
      .then((data) => {
        if (active) setAvailability(data);
      })
      .catch(() => {
        if (active) {
          setSelected(null);
          setNotice('Availability could not be loaded.');
        }
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  async function favorite(tutor: TutorCardModel) {
    try {
      await read(
        await api.api.marketplace.favorites[':tutorId'].$put({
          param: { tutorId: tutor.userId },
          json: { enabled: !tutor.favorite },
        }),
      );
      setRevision((n) => n + 1);
      setNotice(
        tutor.favorite
          ? 'Removed from your private favorites.'
          : 'Saved to your private favorites.',
      );
    } catch {
      setNotice('Could not update favorite.');
    }
  }

  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    const mode = form.get('mode') as 'scheduled' | 'instant';
    const local = String(form.get('start') ?? '');
    const start = local ? new Date(`${local}+08:00`) : null;
    if (mode === 'scheduled' && (!start || !Number.isFinite(start.getTime()))) {
      setNotice('Enter a Manila date and time.');
      return;
    }
    if (form.get('honor') !== 'on') {
      setNotice('Confirm the honor code.');
      return;
    }
    const intent = {
      tutorId: selected.userId,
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
      setSelected(null);
      setNotice('Booking submitted. View it in My bookings.');
    } catch {
      setNotice(
        'Booking could not be created. Check availability and details.',
      );
    }
  }

  const cards = (result?.items ?? []) as DirectoryTutor[];

  return (
    <div className="min-h-screen">
      <AppHeader isTutor={me?.roles.includes('tutor')} />

      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 pb-24 pt-5 sm:px-6 md:py-8">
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
                to="/identity"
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
              className="grid gap-3 rounded-3xl bg-[var(--tc-surface)] p-4 shadow-[var(--tc-shadow)] md:grid-cols-[minmax(0,220px)_minmax(0,1fr)_auto_auto] md:items-center"
              onSubmit={(e) => {
                e.preventDefault();
                setQuery(q);
                setPage(1);
              }}
            >
              <label className="block min-w-0">
                <span className="sr-only">Subject</span>
                <div className="relative">
                  <select
                    className="h-10 w-full min-w-0 appearance-none rounded-full pl-4 pr-9 text-sm font-normal"
                    value={subjectId}
                    onChange={(e) => {
                      setSubjectId(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All subjects</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <CaretDownIcon className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--tc-faint)]" />
                </div>
              </label>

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

              <Button type="submit" className="h-10 px-6">
                Search
              </Button>
            </form>

            <section
              aria-label="Tutor results"
              className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
            >
              {cards.map((t) => (
                <TutorCard
                  key={t.userId}
                  tutor={t}
                  selected={selected?.userId === t.userId}
                  onBook={(item) => setSelected(item)}
                  onToggleFavorite={(item) => void favorite(item)}
                />
              ))}
            </section>

            {result?.items.length === 0 && (
              <div className="rounded-3xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-surface)]/70 p-8 text-center">
                <p className="text-sm font-semibold text-[var(--tc-ink)]">
                  No tutors found.
                </p>
                <p className="mt-1 text-xs text-[var(--tc-muted)]">
                  Try another subject or clear your topic search.
                </p>
              </div>
            )}

            <div className="mx-auto flex w-fit items-center gap-4 rounded-full bg-[var(--tc-surface)] px-2.5 py-2 shadow-[var(--tc-shadow)]">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page <= 1}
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
                disabled={!result?.hasMore}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </>
        )}

        {userId && selected && (
          <section className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)] ring-2 ring-[var(--accent)]/35">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--tc-cobalt-ink)]">
                  Request a 1-on-1 session
                </p>
                <h2 className="text-xl font-bold text-[var(--tc-ink)]">
                  Book {selected.displayName}
                </h2>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSelected(null)}
              >
                Close
              </Button>
            </div>

            {availability && (
              <details className="rounded-2xl bg-[var(--tc-subtle)] p-3.5 text-xs">
                <summary className="cursor-pointer font-semibold text-[var(--tc-ink)]">
                  Availability · Asia/Manila
                </summary>
                <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                  {(availability.weekly.length
                    ? availability.weekly
                    : defaultWeekly()
                  ).map((w) => (
                    <li
                      key={w.dayOfWeek}
                      className="flex justify-between rounded-xl bg-[var(--tc-surface)] px-3 py-2 text-[var(--tc-muted)]"
                    >
                      <span className="font-semibold text-[var(--tc-ink)]">
                        {
                          [
                            'Sunday',
                            'Monday',
                            'Tuesday',
                            'Wednesday',
                            'Thursday',
                            'Friday',
                            'Saturday',
                          ][w.dayOfWeek]
                        }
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
                    {o.active ? `${o.startTime}–${o.endTime}` : 'Unavailable'}
                  </p>
                ))}
              </details>
            )}

            <form onSubmit={book} className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  Subject
                  <select
                    name="subject"
                    className="h-10 w-full rounded-xl px-3.5 text-sm"
                    defaultValue={subjectId || selected.subjects[0]?.id}
                  >
                    {selected.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  Session type
                  <select
                    name="mode"
                    className="h-10 w-full rounded-xl px-3.5 text-sm"
                  >
                    <option value="scheduled">Scheduled</option>
                    {selected.onlineForInstant && (
                      <option value="instant">Instant Session</option>
                    )}
                  </select>
                </label>
              </div>

              <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                Topic
                <input
                  name="topic"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="e.g., Recursive backtracking or SQL joins"
                  className="h-10 w-full rounded-xl px-3.5 text-sm"
                />
              </label>

              <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                Problem
                <textarea
                  name="problem"
                  required
                  minLength={2}
                  maxLength={4000}
                  rows={3}
                  placeholder="Describe what you have tried and where you are stuck."
                  className="w-full rounded-2xl p-3.5 text-sm"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  Start (Asia/Manila, scheduled only)
                  <input
                    type="datetime-local"
                    name="start"
                    className="h-10 w-full rounded-xl px-3.5 text-sm"
                  />
                </label>

                <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  Duration in minutes
                  <input
                    type="number"
                    name="duration"
                    min={15}
                    max={180}
                    defaultValue={60}
                    required
                    className="tabular-nums h-10 w-full rounded-xl px-3.5 text-sm"
                  />
                </label>
              </div>

              <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                Optional screenshot (JPEG or PNG)
                <input
                  type="file"
                  name="screenshot"
                  accept="image/jpeg,image/png"
                />
              </label>

              <label className="flex items-center gap-2.5 rounded-2xl bg-[var(--tc-subtle)] px-4 py-3 text-sm text-[var(--tc-ink)]">
                <input
                  type="checkbox"
                  name="honor"
                  required
                  className="accent-[#2563EB]"
                />{' '}
                I confirm the honor code.
              </label>

              <div className="flex flex-wrap gap-2">
                <Button type="submit">Submit booking</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelected(null)}
                >
                  Close
                </Button>
              </div>
            </form>
          </section>
        )}

        {notice ? (
          <p
            role="status"
            className="rounded-full bg-[var(--tc-surface)] px-4 py-2.5 text-sm font-medium text-[var(--tc-ink)] shadow-[var(--tc-shadow)]"
          >
            {notice}
          </p>
        ) : (
          <p role="status" className="sr-only" />
        )}
      </main>
    </div>
  );
}
