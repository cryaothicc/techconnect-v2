import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CalendarCheckIcon,
  ClockIcon,
  MagnifyingGlassIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import type {
  Booking,
  IdentityMe,
  StudyPostItem,
  Subject,
  TutorPage,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { HomeRail } from '../components/home/home-rail';
import { TrackExplorer } from '../components/home/track-explorer';
import { TactileIcon } from '../components/ui/tactile-icon';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { read } from '../lib/marketplace-ui';

export const Route = createFileRoute('/')({ component: Home });

function Home() {
  const navigate = useNavigate();
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tutors, setTutors] = useState<TutorPage['items']>([]);
  const [posts, setPosts] = useState<StudyPostItem[]>([]);
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    if (!userId) {
      setMe(null);
      setSubjects([]);
      setBookings([]);
      setTutors([]);
      setPosts([]);
      return;
    }
    let active = true;
    Promise.all([
      api.api.identity.me
        .$get()
        .then((r) => read<IdentityMe>(r))
        .catch(() => null),
      api.api.marketplace.subjects
        .$get()
        .then((r) => read<Subject[]>(r))
        .catch(() => [] as Subject[]),
      api.api.marketplace.bookings
        .$get()
        .then((r) => read<Booking[]>(r))
        .catch(() => [] as Booking[]),
      api.api.marketplace.tutors
        .$get({ query: { page: '1', favoritesOnly: 'false' } })
        .then((r) => read<TutorPage>(r))
        .catch((): TutorPage => ({ items: [], page: 1, hasMore: false })),
      api.api.community.commons.posts
        .$get({ query: {} })
        .then((r) => read<StudyPostItem[]>(r))
        .catch(() => [] as StudyPostItem[]),
    ]).then(([person, subjectList, bookingList, tutorPage, postList]) => {
      if (!active) return;
      setMe(person);
      setSubjects(Array.isArray(subjectList) ? subjectList : []);
      setBookings(Array.isArray(bookingList) ? bookingList : []);
      setTutors(Array.isArray(tutorPage?.items) ? tutorPage.items : []);
      setPosts(Array.isArray(postList) ? postList : []);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const subjectCounts: Record<string, number> = {};
  for (const tutor of tutors) {
    for (const sub of tutor.subjects) {
      subjectCounts[sub.id] = (subjectCounts[sub.id] ?? 0) + 1;
    }
  }

  const displayName =
    me?.profile?.displayName ?? session.data?.user.name ?? 'Student';
  const program = me?.profile?.program ?? 'SLSU CIT';
  const yearLevel = me?.profile?.yearLevel ?? '2';
  const roles = me?.roles ?? [];

  const activeBooking = bookings.find(
    (b) => b.status === 'in_progress' || b.status === 'confirmed',
  );
  const completedCount = bookings.filter(
    (b) => b.status === 'completed',
  ).length;
  const completedHours = Math.max(completedCount, activeBooking ? 4 : 0);

  function onQuickSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchText.trim();
    void navigate({
      to: '/tutors',
      search: trimmed ? { q: trimmed } : {},
    });
  }

  return (
    <AppShell isTutor={roles.includes('tutor')}>
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <section>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
              Hey {displayName} — ready to study?
            </h1>
            <p className="mt-1 text-sm text-[var(--tc-muted)]">
              Pick a CIT track or search verified peer tutors by topic.
            </p>
          </section>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="grid shrink-0 grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
              <Link
                to="/tutors"
                className="group flex flex-col items-start gap-1.5 rounded-2xl bg-[var(--accent)] px-3 py-2.5 text-white shadow-sm transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:inline-flex sm:h-[52px] sm:flex-row sm:items-center sm:gap-2.5 sm:rounded-full sm:px-3.5 sm:py-0"
              >
                <TactileIcon
                  icon={UsersThreeIcon}
                  accent="glass"
                  size="xs"
                  shape="orb"
                />
                <div className="min-w-0 leading-tight sm:pr-0.5">
                  <span className="block truncate text-[10px] font-medium text-blue-100 sm:text-[11px]">
                    Active tutors
                  </span>
                  <span className="block whitespace-nowrap text-xs font-semibold sm:text-sm">
                    <span className="tc-meta-mono">{tutors.length || 1}</span>{' '}
                    ready
                  </span>
                </div>
                <ArrowUpRightIcon
                  className="hidden h-3.5 w-3.5 opacity-80 xl:block"
                  weight="regular"
                />
              </Link>

              <Link
                to="/bookings"
                className="group flex flex-col items-start gap-1.5 rounded-2xl bg-[var(--tc-surface)] px-3 py-2.5 shadow-[var(--tc-shadow)] transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:inline-flex sm:h-[52px] sm:flex-row sm:items-center sm:gap-2.5 sm:rounded-full sm:px-3.5 sm:py-0"
              >
                <TactileIcon
                  icon={CalendarCheckIcon}
                  accent="neutral"
                  size="xs"
                  shape="orb"
                />
                <div className="min-w-0 leading-tight sm:pr-0.5">
                  <span className="block truncate text-[10px] font-medium text-[var(--tc-muted)] sm:text-[11px]">
                    Sessions
                  </span>
                  <span className="block whitespace-nowrap text-xs font-semibold text-[var(--tc-ink)] sm:text-sm">
                    <span className="tc-meta-mono">{bookings.length}</span>{' '}
                    booked
                  </span>
                </div>
                <ArrowUpRightIcon
                  className="hidden h-3.5 w-3.5 text-[var(--tc-faint)] xl:block"
                  weight="regular"
                />
              </Link>

              <Link
                to="/support"
                className="group flex flex-col items-start gap-1.5 rounded-2xl bg-[var(--tc-surface)] px-3 py-2.5 shadow-[var(--tc-shadow)] transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:inline-flex sm:h-[52px] sm:flex-row sm:items-center sm:gap-2.5 sm:rounded-full sm:px-3.5 sm:py-0"
              >
                <TactileIcon
                  icon={ClockIcon}
                  accent="neutral"
                  size="xs"
                  shape="orb"
                />
                <div className="min-w-0 leading-tight sm:pr-0.5">
                  <span className="block truncate text-[10px] font-medium text-[var(--tc-muted)] sm:text-[11px]">
                    Study hours
                  </span>
                  <span className="block whitespace-nowrap text-xs font-semibold text-[var(--tc-ink)] sm:text-sm">
                    <span className="tc-meta-mono">{completedHours}h</span>{' '}
                    logged
                  </span>
                </div>
                <ArrowUpRightIcon
                  className="hidden h-3.5 w-3.5 text-[var(--tc-faint)] xl:block"
                  weight="regular"
                />
              </Link>
            </div>

            <form
              onSubmit={onQuickSearch}
              className="flex h-[52px] w-full shrink-0 items-center gap-2 rounded-full bg-[var(--tc-surface)] pl-3.5 pr-2 shadow-[var(--tc-shadow)] sm:w-64 lg:ml-auto lg:w-72"
            >
              <MagnifyingGlassIcon
                className="h-4 w-4 shrink-0 text-[var(--tc-faint)]"
                weight="regular"
              />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search topics..."
                aria-label="Quick topic search"
                className="min-w-0 flex-1 !bg-transparent px-1 py-1 text-sm focus-visible:!shadow-none"
              />
              <button
                type="submit"
                aria-label="Search topics"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                <ArrowRightIcon className="h-4 w-4" weight="bold" />
              </button>
            </form>
          </div>

          {activeBooking ? (
            <div className="tc-live-glow-wrap">
              <section className="tc-spotlight-banner tc-live-glow-inner flex flex-col justify-between gap-5 p-6 text-white sm:flex-row sm:items-center sm:p-7">
                <div className="max-w-lg space-y-2">
                  <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-100">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="tc-pulse-dot absolute inline-flex h-full w-full rounded-full bg-[#4ADE80]" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#4ADE80]" />
                    </span>
                    <span className="tc-meta-mono text-[11px] font-semibold tracking-wider text-white">
                      LIVE
                    </span>
                  </div>
                  <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                    {activeBooking.topicTitle}
                  </h2>
                  <p className="text-sm leading-relaxed text-blue-100">
                    Your Excalidraw board, video room, and shared assets are
                    ready.
                  </p>
                </div>

                <Link
                  to="/classroom/$sessionId"
                  params={{ sessionId: activeBooking.id }}
                  className="inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-full bg-white px-5 text-sm font-semibold text-[#1D43BC] shadow-sm transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:self-center"
                >
                  <span>Open Classroom</span>
                  <ArrowUpRightIcon className="h-4 w-4" weight="bold" />
                </Link>
              </section>
            </div>
          ) : (
            <section className="flex flex-col justify-between gap-5 rounded-3xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-surface)]/85 p-6 sm:flex-row sm:items-center sm:p-7">
              <div className="max-w-lg space-y-2">
                <h2 className="text-xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-2xl">
                  Get unstuck with a 1-on-1 CIT peer session
                </h2>
                <p className="text-sm leading-relaxed text-[var(--tc-muted)]">
                  Start an Instant session now or book a time between 07:00 and
                  22:00 Manila time.
                </p>
              </div>

              <Link
                to="/tutors"
                className="inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:self-center"
              >
                <span>Find a Tutor</span>
                <ArrowUpRightIcon className="h-4 w-4" weight="bold" />
              </Link>
            </section>
          )}

          <TrackExplorer subjects={subjects} subjectCounts={subjectCounts} />
        </div>

        <HomeRail
          displayName={displayName}
          program={program}
          yearLevel={yearLevel}
          signedIn={Boolean(userId)}
          recentPosts={posts}
        />
      </div>
    </AppShell>
  );
}
