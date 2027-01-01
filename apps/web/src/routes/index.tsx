import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  CalendarCheckIcon,
  CertificateIcon,
  ChatCircleDotsIcon,
  ClockIcon,
  DownloadSimpleIcon,
  HourglassMediumIcon,
  MagnifyingGlassIcon,
  MegaphoneIcon,
  PushPinIcon,
  QrCodeIcon,
  ShieldWarningIcon,
  SlidersHorizontalIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import type {
  AdminAnalyticsSummary,
  AdminSessionHistoryItem,
  AnnouncementItem,
  Availability,
  Booking,
  IdentityMe,
  PendingResource,
  ResourceItem,
  StudyPostItem,
  Subject,
  TutorPage,
  TutorSettings,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { HomeRail } from '../components/home/home-rail';
import { TrackExplorer } from '../components/home/track-explorer';
import { PublicLanding } from '../components/public-landing';
import { resolvePrimaryRole } from '../components/ui/role-badge';
import { Skeleton, SkeletonCard } from '../components/ui/skeleton';
import { TactileIcon } from '../components/ui/tactile-icon';
import { useToast } from '../components/ui/toast';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { formatManila, read } from '../lib/marketplace-ui';
import {
  PROFILE_PREFS_EVENT,
  readProfilePrefs,
  resolveProfileIdentity,
} from '../lib/profile-prefs';

export const Route = createFileRoute('/')({ component: Home });

function Home() {
  const navigate = useNavigate();
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tutors, setTutors] = useState<TutorPage['items']>([]);
  const [posts, setPosts] = useState<StudyPostItem[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [tutorSettings, setTutorSettings] = useState<TutorSettings | null>(
    null,
  );
  const [tutorAvailability, setTutorAvailability] =
    useState<Availability | null>(null);
  const [adminAnalytics, setAdminAnalytics] =
    useState<AdminAnalyticsSummary | null>(null);
  const [adminPendingCount, setAdminPendingCount] = useState(0);
  const [adminSessionsToday, setAdminSessionsToday] = useState(0);
  const [searchText, setSearchText] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [rev, setRev] = useState(0);

  useEffect(() => {
    const onUpdated = () => setRev((n) => n + 1);
    window.addEventListener(PROFILE_PREFS_EVENT, onUpdated);
    return () => window.removeEventListener(PROFILE_PREFS_EVENT, onUpdated);
  }, []);

  const homeLoadKey = userId ? `${userId}:${rev}` : null;

  useEffect(() => {
    if (!homeLoadKey || !userId) {
      setMe(null);
      setSubjects([]);
      setBookings([]);
      setTutors([]);
      setPosts([]);
      setResources([]);
      setAnnouncements([]);
      setTutorSettings(null);
      setTutorAvailability(null);
      setAdminAnalytics(null);
      setAdminPendingCount(0);
      setAdminSessionsToday(0);
      return;
    }
    let active = true;
    let failed = 0;

    Promise.all([
      api.api.identity.me
        .$get()
        .then((r) => read<IdentityMe>(r))
        .catch(() => {
          failed += 1;
          return null;
        }),
      api.api.marketplace.subjects
        .$get()
        .then((r) => read<Subject[]>(r))
        .catch(() => {
          failed += 1;
          return [] as Subject[];
        }),
      api.api.marketplace.bookings
        .$get()
        .then((r) => read<Booking[]>(r))
        .catch(() => {
          failed += 1;
          return [] as Booking[];
        }),
      api.api.marketplace.tutors
        .$get({ query: { page: '1', favoritesOnly: 'false' } })
        .then((r) => read<TutorPage>(r))
        .catch((): TutorPage => {
          failed += 1;
          return { items: [], page: 1, hasMore: false };
        }),
      api.api.community.commons.posts
        .$get({ query: {} })
        .then((r) => read<StudyPostItem[]>(r))
        .catch(() => {
          failed += 1;
          return [] as StudyPostItem[];
        }),
      api.api.community.resources
        .$get({ query: {} })
        .then((r) => read<ResourceItem[]>(r))
        .catch(() => [] as ResourceItem[]),
      api.api.community.announcements
        .$get()
        .then((r) => read<AnnouncementItem[]>(r))
        .catch(() => [] as AnnouncementItem[]),
    ]).then(
      async ([
        person,
        subjectList,
        bookingList,
        tutorPage,
        postList,
        resourceList,
        announcementList,
      ]) => {
        if (!active) return;
        setMe(person);
        setSubjects(Array.isArray(subjectList) ? subjectList : []);
        setBookings(Array.isArray(bookingList) ? bookingList : []);
        setTutors(Array.isArray(tutorPage?.items) ? tutorPage.items : []);
        setPosts(Array.isArray(postList) ? postList : []);
        setResources(Array.isArray(resourceList) ? resourceList : []);
        setAnnouncements(
          Array.isArray(announcementList) ? announcementList : [],
        );

      if (person?.roles.includes('tutor')) {
        const [profile, avail] = await Promise.all([
          api.api.marketplace['tutor-profile']
            .$get()
            .then((r) => read<TutorSettings | null>(r))
            .catch(() => null),
          api.api.marketplace.availability[':tutorId']
            .$get({ param: { tutorId: userId } })
            .then((r) => read<Availability>(r))
            .catch(() => null),
        ]);
        if (active) {
          setTutorSettings(profile);
          setTutorAvailability(avail);
        }
      } else {
        setTutorSettings(null);
        setTutorAvailability(null);
      }

      if (person?.roles.includes('admin')) {
        const [stats, pendingRes, sessionRows] = await Promise.all([
          api.api.safety.admin.analytics
            .$get()
            .then((r) => read<AdminAnalyticsSummary>(r))
            .catch(() => null),
          api.api.community.admin.resources
            .$get()
            .then((r) => read<PendingResource[]>(r))
            .catch(() => [] as PendingResource[]),
          api.api.safety.admin.sessions
            .$get()
            .then((r) => read<AdminSessionHistoryItem[]>(r))
            .catch(() => [] as AdminSessionHistoryItem[]),
        ]);
        if (active) {
          setAdminAnalytics(stats);
          setAdminPendingCount(
            Array.isArray(pendingRes) ? pendingRes.length : 0,
          );
          const todayKey = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Manila',
          }).format(new Date());
          const todayCount = (
            Array.isArray(sessionRows) ? sessionRows : []
          ).filter((row) => {
            const rowDate = new Intl.DateTimeFormat('en-CA', {
              timeZone: 'Asia/Manila',
            }).format(new Date(row.startsAt));
            return rowDate === todayKey || row.status === 'in_progress';
          }).length;
          setAdminSessionsToday(todayCount);
        }
      } else {
        setAdminAnalytics(null);
        setAdminPendingCount(0);
        setAdminSessionsToday(0);
      }

      if (failed > 0) {
        toastRef.current.warning(
          'Some workspace data could not be loaded. Refresh to retry.',
        );
      }
    });

    return () => {
      active = false;
    };
  }, [homeLoadKey, userId]);

  const subjectCounts: Record<string, number> = {};
  for (const tutor of tutors) {
    for (const sub of tutor.subjects) {
      subjectCounts[sub.id] = (subjectCounts[sub.id] ?? 0) + 1;
    }
  }

  const prefs = readProfilePrefs(userId);
  const { displayName } = resolveProfileIdentity({
    profile: {
      displayName: me?.profile?.displayName,
      username: prefs.username,
      hideDisplayName: prefs.hideDisplayName,
    },
    session: {
      user: {
        name: session.data?.user.name,
        email: session.data?.user.email,
      },
    },
  });
  const program = me?.profile?.program?.trim() ?? '';
  const yearLevel = me?.profile?.yearLevel ?? '';
  const roles = me?.roles ?? [];
  const primaryRole = resolvePrimaryRole(roles);

  const activeBooking = bookings.find(
    (b) =>
      (b.status === 'in_progress' || b.status === 'confirmed') &&
      new Date(b.endsAt).getTime() > Date.now(),
  );
  const nextUpcomingBooking = bookings
    .filter(
      (b) =>
        (b.status === 'confirmed' || b.status === 'requested') &&
        new Date(b.startsAt).getTime() > Date.now() &&
        b.id !== activeBooking?.id,
    )
    .sort(
      (a, b) =>
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    )[0];
  const nextTrackName = nextUpcomingBooking
    ? (subjects.find((s) => s.id === nextUpcomingBooking.subjectId)?.name ??
      'CIT Track')
    : null;
  const completedHoursRaw = bookings
    .filter((b) => b.status === 'completed')
    .reduce((sum, b) => {
      const mins = Math.max(
        0,
        Math.round(
          (new Date(b.endsAt).getTime() - new Date(b.startsAt).getTime()) /
            60000,
        ),
      );
      return sum + mins / 60;
    }, 0);
  const completedHoursRounded = Math.round(completedHoursRaw * 10) / 10;
  const completedHours =
    completedHoursRounded === 0
      ? '0h'
      : completedHoursRounded % 1 === 0
        ? `${completedHoursRounded}h`
        : `${completedHoursRounded.toFixed(1)}h`;

  // Tutor metrics
  const tutorPendingRequests = bookings.filter(
    (b) => b.tutorId === userId && b.status === 'requested',
  ).length;
  const tutorUpcomingSessions = bookings.filter(
    (b) =>
      b.tutorId === userId &&
      ['confirmed', 'in_progress'].includes(b.status) &&
      new Date(b.endsAt).getTime() > Date.now(),
  ).length;
  const tutorHoursTaught = bookings
    .filter((b) => b.tutorId === userId && b.status === 'completed')
    .reduce((sum, b) => {
      const mins = Math.max(
        15,
        Math.round(
          (new Date(b.endsAt).getTime() - new Date(b.startsAt).getTime()) /
            60000,
        ),
      );
      return sum + mins / 60;
    }, 0);
  const activeDaysCount =
    tutorAvailability?.weekly.filter((w) => w.active).length ?? 0;

  async function downloadHomeResource(id: string) {
    try {
      const res = await read<{ url: string; downloadCount: number }>(
        await api.api.community.resources[':id'].download.$post({
          param: { id },
        }),
      );
      setResources((items) =>
        items.map((item) =>
          item.id === id ? { ...item, downloadCount: res.downloadCount } : item,
        ),
      );
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch {
      toast.warning('Resource download unavailable.');
    }
  }

  function onQuickSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchText.trim();
    if (!trimmed) {
      searchInputRef.current?.focus();
      return;
    }
    void navigate({
      to: '/tutors',
      search: { q: trimmed },
    });
  }

  if (session.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading workspace"
        className="min-h-screen bg-[var(--tc-bg)] text-[var(--tc-ink)]"
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 md:pt-4">
          <Skeleton className="h-8 w-32 bg-[var(--tc-surface)]" />
          <Skeleton className="hidden h-9 w-80 bg-[var(--tc-surface)] md:block" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-9 bg-[var(--tc-surface)]" />
            <Skeleton className="h-9 w-9 bg-[var(--tc-surface)]" />
          </div>
        </div>
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            <div className="space-y-2">
              <Skeleton className="h-8 w-56 bg-[var(--tc-surface)]" />
              <Skeleton className="h-4 w-72 bg-[var(--tc-surface)]" />
            </div>
            <SkeletonCard className="space-y-3 p-6">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <div className="flex gap-2 pt-1">
                <Skeleton className="h-9 w-32" />
                <Skeleton className="h-9 w-28" />
              </div>
            </SkeletonCard>
            <SkeletonCard className="grid gap-3 p-5 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 rounded-2xl bg-[var(--tc-subtle)]/60 p-3.5"
                >
                  <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              ))}
            </SkeletonCard>
          </div>
          <div className="space-y-6">
            <SkeletonCard className="flex min-h-[100px] items-center justify-between gap-3">
              <div className="flex flex-1 items-center gap-3.5">
                <Skeleton className="h-12 w-12 shrink-0 rounded-[14px]" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <Skeleton className="h-8 w-20 shrink-0" />
            </SkeletonCard>
            <SkeletonCard className="space-y-3">
              <Skeleton className="h-4 w-36" />
              <div className="grid grid-cols-7 gap-2 pt-2">
                {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                  <Skeleton key={d} className="h-20 w-full rounded-xl" />
                ))}
              </div>
            </SkeletonCard>
          </div>
        </div>
      </div>
    );
  }

  if (!userId) {
    return <PublicLanding signedIn={false} sessionPending={false} />;
  }

  return (
    <AppShell roles={roles} className="pb-24 md:py-6">
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          {primaryRole === 'admin' ? (
            <>
              <section>
                <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
                  Admin Overview
                </h1>
                <p className="mt-1 text-sm text-[var(--tc-muted)]">
                  Platform moderation, resource approvals, and campus tutoring
                  operations.
                </p>
              </section>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <Link
                  to="/safety"
                  className="group flex flex-col justify-between gap-2 rounded-2xl bg-[var(--accent)] px-4 py-3 text-white shadow-sm transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none"
                >
                  <div className="flex items-center justify-between gap-2">
                    <TactileIcon
                      icon={ShieldWarningIcon}
                      accent="glass"
                      size="xs"
                      shape="orb"
                    />
                    <ArrowUpRightIcon
                      className="h-3.5 w-3.5 opacity-85"
                      weight="regular"
                    />
                  </div>
                  <div className="leading-tight">
                    <span className="block text-[11px] font-medium text-blue-100">
                      Open reports
                    </span>
                    <span className="tc-meta-mono text-base font-bold">
                      {adminAnalytics?.openReports ?? 0}
                    </span>
                  </div>
                </Link>

                <Link
                  to="/resources"
                  className="group flex flex-col justify-between gap-2 rounded-2xl bg-[var(--tc-surface)] px-4 py-3 shadow-[var(--tc-shadow)] transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none"
                >
                  <div className="flex items-center justify-between gap-2">
                    <TactileIcon
                      icon={BookOpenIcon}
                      accent="neutral"
                      size="xs"
                      shape="orb"
                    />
                    <ArrowUpRightIcon
                      className="h-3.5 w-3.5 text-[var(--tc-faint)]"
                      weight="regular"
                    />
                  </div>
                  <div className="leading-tight">
                    <span className="block text-[11px] font-medium text-[var(--tc-muted)]">
                      Pending resources
                    </span>
                    <span className="tc-meta-mono text-base font-bold text-[var(--tc-ink)]">
                      {adminPendingCount}
                    </span>
                  </div>
                </Link>

                <Link
                  to="/tutors"
                  className="group flex flex-col justify-between gap-2 rounded-2xl bg-[var(--tc-surface)] px-4 py-3 shadow-[var(--tc-shadow)] transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none"
                >
                  <div className="flex items-center justify-between gap-2">
                    <TactileIcon
                      icon={UsersThreeIcon}
                      accent="neutral"
                      size="xs"
                      shape="orb"
                    />
                    <ArrowUpRightIcon
                      className="h-3.5 w-3.5 text-[var(--tc-faint)]"
                      weight="regular"
                    />
                  </div>
                  <div className="leading-tight">
                    <span className="block text-[11px] font-medium text-[var(--tc-muted)]">
                      Active tutors
                    </span>
                    <span className="tc-meta-mono text-base font-bold text-[var(--tc-ink)]">
                      {adminAnalytics?.activeTutors ?? tutors.length}
                    </span>
                  </div>
                </Link>

                <Link
                  to="/safety"
                  className="group flex flex-col justify-between gap-2 rounded-2xl bg-[var(--tc-surface)] px-4 py-3 shadow-[var(--tc-shadow)] transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none"
                >
                  <div className="flex items-center justify-between gap-2">
                    <TactileIcon
                      icon={CalendarCheckIcon}
                      accent="neutral"
                      size="xs"
                      shape="orb"
                    />
                    <ArrowUpRightIcon
                      className="h-3.5 w-3.5 text-[var(--tc-faint)]"
                      weight="regular"
                    />
                  </div>
                  <div className="leading-tight">
                    <span className="block text-[11px] font-medium text-[var(--tc-muted)]">
                      Sessions today
                    </span>
                    <span className="tc-meta-mono text-base font-bold text-[var(--tc-ink)]">
                      {adminSessionsToday}
                    </span>
                  </div>
                </Link>
              </div>

              <section className="space-y-4 rounded-3xl border border-[var(--accent)]/25 bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[var(--accent-ink)]">
                      Operations &amp; Safety
                    </p>
                    <h2 className="mt-0.5 text-xl font-bold tracking-tight text-[var(--tc-ink)]">
                      Quick Moderation
                    </h2>
                    <p className="mt-1 text-sm text-[var(--tc-muted)]">
                      Jump straight into open reports, pending study files, or
                      pinned campus announcements.
                    </p>
                  </div>
                  <Link
                    to="/safety"
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-hover)]"
                  >
                    <span>Open Safety Queue</span>
                    <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
                  </Link>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  <Link
                    to="/safety"
                    className="flex items-center justify-between rounded-2xl bg-[var(--tc-subtle)] px-4 py-3 text-xs font-semibold text-[var(--tc-ink)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                  >
                    <span className="flex items-center gap-2">
                      <ShieldWarningIcon
                        className="h-4 w-4 text-[var(--accent-ink)]"
                        weight="regular"
                      />
                      <span>Review reports</span>
                    </span>
                    <span className="tc-meta-mono">
                      {adminAnalytics?.openReports ?? 0}
                    </span>
                  </Link>

                  <Link
                    to="/resources"
                    className="flex items-center justify-between rounded-2xl bg-[var(--tc-subtle)] px-4 py-3 text-xs font-semibold text-[var(--tc-ink)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                  >
                    <span className="flex items-center gap-2">
                      <BookOpenIcon
                        className="h-4 w-4 text-[var(--accent-ink)]"
                        weight="regular"
                      />
                      <span>Approve resources</span>
                    </span>
                    <span className="tc-meta-mono">{adminPendingCount}</span>
                  </Link>

                  <Link
                    to="/commons"
                    search={{ compose: 'announcement' }}
                    className="flex items-center justify-between rounded-2xl bg-[var(--tc-subtle)] px-4 py-3 text-xs font-semibold text-[var(--tc-ink)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                  >
                    <span className="flex items-center gap-2">
                      <MegaphoneIcon
                        className="h-4 w-4 text-[var(--accent-ink)]"
                        weight="regular"
                      />
                      <span>Publish announcement</span>
                    </span>
                    <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
                  </Link>
                </div>
              </section>
            </>
          ) : primaryRole === 'tutor' ? (
            <>
              <section>
                <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
                  Tutor Studio
                </h1>
                <p className="mt-1 text-sm text-[var(--tc-muted)]">
                  Manage incoming booking requests, live sessions, and verified
                  tutoring hours.
                </p>
              </section>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="grid shrink-0 grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
                  <Link
                    to="/bookings"
                    className="group flex flex-col items-start gap-1.5 rounded-2xl bg-[var(--accent)] px-3 py-2.5 text-white shadow-sm transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none sm:inline-flex sm:h-[52px] sm:flex-row sm:items-center sm:gap-2.5 sm:rounded-full sm:px-3.5 sm:py-0"
                  >
                    <TactileIcon
                      icon={HourglassMediumIcon}
                      accent="glass"
                      size="xs"
                      shape="orb"
                    />
                    <div className="min-w-0 leading-tight sm:pr-0.5">
                      <span className="block truncate text-[10px] font-medium text-blue-100 sm:text-[11px]">
                        Pending requests
                      </span>
                      <span className="block whitespace-nowrap text-xs font-semibold sm:text-sm">
                        <span className="tc-meta-mono">
                          {tutorPendingRequests}
                        </span>{' '}
                        open
                      </span>
                    </div>
                  </Link>

                  <Link
                    to="/bookings"
                    className="group flex flex-col items-start gap-1.5 rounded-2xl bg-[var(--tc-surface)] px-3 py-2.5 shadow-[var(--tc-shadow)] transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none sm:inline-flex sm:h-[52px] sm:flex-row sm:items-center sm:gap-2.5 sm:rounded-full sm:px-3.5 sm:py-0"
                  >
                    <TactileIcon
                      icon={CalendarCheckIcon}
                      accent="neutral"
                      size="xs"
                      shape="orb"
                    />
                    <div className="min-w-0 leading-tight sm:pr-0.5">
                      <span className="block truncate text-[10px] font-medium text-[var(--tc-muted)] sm:text-[11px]">
                        Upcoming sessions
                      </span>
                      <span className="block whitespace-nowrap text-xs font-semibold text-[var(--tc-ink)] sm:text-sm">
                        <span className="tc-meta-mono">
                          {tutorUpcomingSessions}
                        </span>{' '}
                        active
                      </span>
                    </div>
                  </Link>

                  <Link
                    to="/availability"
                    search={{ tab: 'certificates' }}
                    className="group flex flex-col items-start gap-1.5 rounded-2xl bg-[var(--tc-surface)] px-3 py-2.5 shadow-[var(--tc-shadow)] transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none sm:inline-flex sm:h-[52px] sm:flex-row sm:items-center sm:gap-2.5 sm:rounded-full sm:px-3.5 sm:py-0"
                  >
                    <TactileIcon
                      icon={ClockIcon}
                      accent="neutral"
                      size="xs"
                      shape="orb"
                    />
                    <div className="min-w-0 leading-tight sm:pr-0.5">
                      <span className="block truncate text-[10px] font-medium text-[var(--tc-muted)] sm:text-[11px]">
                        Hours taught
                      </span>
                      <span className="block whitespace-nowrap text-xs font-semibold text-[var(--tc-ink)] sm:text-sm">
                        <span className="tc-meta-mono">
                          {Math.max(1, Math.round(tutorHoursTaught))}h
                        </span>{' '}
                        logged
                      </span>
                    </div>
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
                    ref={searchInputRef}
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search topics..."
                    aria-label="Quick topic search"
                    className="min-w-0 flex-1 !border-transparent !bg-transparent px-1 py-1 text-sm focus-visible:!border-transparent focus-visible:!shadow-none"
                  />
                  <button
                    type="submit"
                    aria-label="Search topics"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-white transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-hover)]"
                  >
                    <ArrowRightIcon className="h-4 w-4" weight="bold" />
                  </button>
                </form>
              </div>

              <section className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--tc-muted)]">
                      <span
                        className={
                          tutorSettings?.accepting !== false
                            ? tutorSettings?.onlineForInstant
                              ? 'h-2 w-2 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]'
                              : 'h-2 w-2 rounded-full bg-[var(--accent)]'
                            : 'h-2 w-2 rounded-full bg-[#D97706] dark:bg-[#FBBF24]'
                        }
                      />
                      <span>
                        {tutorSettings?.accepting !== false
                          ? tutorSettings?.onlineForInstant
                            ? 'Available for Instant & Scheduled bookings'
                            : 'Scheduled bookings open'
                          : 'Bookings paused'}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold tracking-tight text-[var(--tc-ink)]">
                      Availability status
                    </h2>
                    <p className="text-sm text-[var(--tc-muted)]">
                      {activeDaysCount} of 7 Manila days active ·{' '}
                      {tutorSettings?.headline ||
                        'Configure your weekly hours and listing headline.'}
                    </p>
                  </div>

                  {activeBooking ? (
                    <Link
                      to="/classroom/$sessionId"
                      params={{ sessionId: activeBooking.id }}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-hover)]"
                    >
                      <span>Open Live Classroom</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
                    </Link>
                  ) : (
                    <Link
                      to="/availability"
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-hover)]"
                    >
                      <span>Edit hours</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
                    </Link>
                  )}
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  <Link
                    to="/availability"
                    className="flex items-center justify-between rounded-2xl bg-[var(--tc-subtle)] px-4 py-3 text-xs font-semibold text-[var(--tc-ink)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                  >
                    <span className="flex items-center gap-2">
                      <SlidersHorizontalIcon
                        className="h-4 w-4 text-[var(--accent-ink)]"
                        weight="regular"
                      />
                      <span>Weekly schedule</span>
                    </span>
                    <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
                  </Link>

                  <Link
                    to="/availability"
                    search={{ tab: 'tips' }}
                    className="flex items-center justify-between rounded-2xl bg-[var(--tc-subtle)] px-4 py-3 text-xs font-semibold text-[var(--tc-ink)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                  >
                    <span className="flex items-center gap-2">
                      <QrCodeIcon
                        className="h-4 w-4 text-[var(--accent-ink)]"
                        weight="regular"
                      />
                      <span>Tips (QR Ph)</span>
                    </span>
                    <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
                  </Link>

                  <Link
                    to="/availability"
                    search={{ tab: 'certificates' }}
                    className="flex items-center justify-between rounded-2xl bg-[var(--tc-subtle)] px-4 py-3 text-xs font-semibold text-[var(--tc-ink)] transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                  >
                    <span className="flex items-center gap-2">
                      <CertificateIcon
                        className="h-4 w-4 text-[var(--accent-ink)]"
                        weight="regular"
                      />
                      <span>Certificates</span>
                    </span>
                    <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
                  </Link>
                </div>
              </section>
            </>
          ) : (
            <>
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
                    className="group flex flex-col items-start gap-1.5 rounded-2xl bg-[var(--accent)] px-3 py-2.5 text-white shadow-sm transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:inline-flex sm:h-[52px] sm:flex-row sm:items-center sm:gap-2.5 sm:rounded-full sm:px-3.5 sm:py-0"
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
                        <span className="tc-meta-mono">{tutors.length}</span>{' '}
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
                    className="group flex flex-col items-start gap-1.5 rounded-2xl bg-[var(--tc-surface)] px-3 py-2.5 shadow-[var(--tc-shadow)] transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:inline-flex sm:h-[52px] sm:flex-row sm:items-center sm:gap-2.5 sm:rounded-full sm:px-3.5 sm:py-0"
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
                    to="/bookings"
                    className="group flex flex-col items-start gap-1.5 rounded-2xl bg-[var(--tc-surface)] px-3 py-2.5 shadow-[var(--tc-shadow)] transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:inline-flex sm:h-[52px] sm:flex-row sm:items-center sm:gap-2.5 sm:rounded-full sm:px-3.5 sm:py-0"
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
                        <span className="tc-meta-mono">{completedHours}</span>{' '}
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
                    ref={searchInputRef}
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search topics..."
                    aria-label="Quick topic search"
                    className="min-w-0 flex-1 !border-transparent !bg-transparent px-1 py-1 text-sm focus-visible:!border-transparent focus-visible:!shadow-none"
                  />
                  <button
                    type="submit"
                    aria-label="Search topics"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-white transition-colors duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-hover)]"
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
                      className="inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-full bg-white px-5 text-sm font-semibold text-[#1D43BC] shadow-sm transition-transform duration-[220ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:self-center"
                    >
                      <span>Open Classroom</span>
                      <ArrowUpRightIcon className="h-4 w-4" weight="bold" />
                    </Link>
                  </section>
                </div>
              ) : nextUpcomingBooking ? (
                <section className="flex flex-col justify-between gap-5 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)] sm:flex-row sm:items-center sm:p-7">
                  <div className="min-w-0 max-w-xl space-y-1.5">
                    <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--tc-muted)]">
                      <span
                        className={
                          nextUpcomingBooking.status === 'confirmed'
                            ? 'h-1.5 w-1.5 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]'
                            : 'h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]'
                        }
                      />
                      <span className="tc-meta-mono text-[11px] font-semibold tracking-wider text-[var(--accent-ink)]">
                        NEXT UP · {nextTrackName}
                      </span>
                    </div>
                    <h2 className="truncate text-lg font-bold tracking-tight text-[var(--tc-ink)] sm:text-xl">
                      {nextUpcomingBooking.topicTitle}
                    </h2>
                    <p className="tc-meta-mono text-xs text-[var(--tc-muted)]">
                      {formatManila(nextUpcomingBooking.startsAt)} · Asia/Manila
                      ({nextUpcomingBooking.status})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <Link
                      to="/bookings"
                      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors duration-[var(--dur-fast)] hover:bg-[var(--accent-hover)]"
                    >
                      <span>View booking</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
                    </Link>
                    <Link
                      to="/commons"
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-4 text-xs font-medium text-[var(--tc-ink)] transition-colors duration-[var(--dur-fast)] hover:border-[var(--accent)]/40 hover:text-[var(--accent-ink)]"
                    >
                      <span>Ask Commons</span>
                    </Link>
                  </div>
                </section>
              ) : (
                <section className="space-y-3 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
                      Quick actions
                    </h2>
                    <span className="text-xs text-[var(--tc-muted)]">
                      Jump into a live peer session or coursework thread
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Link
                      to="/tutors"
                      className="group flex items-center justify-between gap-3 rounded-2xl bg-[var(--tc-subtle)] p-4 transition-colors duration-[var(--dur-fast)] hover:bg-[var(--accent-soft)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--accent)] text-white">
                          <ClockIcon className="h-4 w-4" weight="regular" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--tc-ink)]">
                            Instant session
                          </p>
                          <p className="truncate text-xs text-[var(--tc-muted)]">
                            Tutors online now
                          </p>
                        </div>
                      </div>
                      <ArrowRightIcon
                        className="h-4 w-4 shrink-0 text-[var(--tc-faint)] transition-transform duration-[var(--dur-fast)] group-hover:translate-x-0.5 group-hover:text-[var(--accent-ink)]"
                        weight="bold"
                      />
                    </Link>

                    <Link
                      to="/tutors"
                      className="group flex items-center justify-between gap-3 rounded-2xl bg-[var(--tc-subtle)] p-4 transition-colors duration-[var(--dur-fast)] hover:bg-[var(--accent-soft)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--tc-border)] bg-[var(--tc-surface)] text-[var(--accent-ink)]">
                          <CalendarCheckIcon
                            className="h-4 w-4"
                            weight="regular"
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--tc-ink)]">
                            Book a slot
                          </p>
                          <p className="truncate text-xs text-[var(--tc-muted)]">
                            07:00–22:00 Manila
                          </p>
                        </div>
                      </div>
                      <ArrowRightIcon
                        className="h-4 w-4 shrink-0 text-[var(--tc-faint)] transition-transform duration-[var(--dur-fast)] group-hover:translate-x-0.5 group-hover:text-[var(--accent-ink)]"
                        weight="bold"
                      />
                    </Link>

                    <Link
                      to="/commons"
                      className="group flex items-center justify-between gap-3 rounded-2xl bg-[var(--tc-subtle)] p-4 transition-colors duration-[var(--dur-fast)] hover:bg-[var(--accent-soft)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--tc-border)] bg-[var(--tc-surface)] text-[var(--accent-ink)]">
                          <ChatCircleDotsIcon
                            className="h-4 w-4"
                            weight="regular"
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--tc-ink)]">
                            Ask Commons
                          </p>
                          <p className="truncate text-xs text-[var(--tc-muted)]">
                            Coursework Q&amp;A
                          </p>
                        </div>
                      </div>
                      <ArrowRightIcon
                        className="h-4 w-4 shrink-0 text-[var(--tc-faint)] transition-transform duration-[var(--dur-fast)] group-hover:translate-x-0.5 group-hover:text-[var(--accent-ink)]"
                        weight="bold"
                      />
                    </Link>
                  </div>
                </section>
              )}
            </>
          )}

          <TrackExplorer subjects={subjects} subjectCounts={subjectCounts} />
        </div>

        <HomeRail
          me={me}
          loading={Boolean(userId && !me)}
          sessionName={session.data?.user.name}
          sessionEmail={session.data?.user.email}
          program={program}
          yearLevel={yearLevel}
          roles={roles}
          signedIn={Boolean(userId)}
          bookings={bookings}
          recentPosts={posts}
          onProfileSaved={() => setRev((n) => n + 1)}
        />
      </div>

      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section
          aria-label="Recent Resources"
          className="flex flex-col rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--tc-ink)]">
                Recent Resources
              </h2>
              <p className="mt-0.5 text-xs text-[var(--tc-muted)]">
                Approved reviewer packs and reference sheets from CIT peers.
              </p>
            </div>
            <Link
              to="/resources"
              className="shrink-0 whitespace-nowrap text-xs font-medium text-[var(--accent-ink)] hover:underline"
            >
              Browse hub →
            </Link>
          </div>

          {resources.length > 0 ? (
            <div className="mt-4 grid flex-1 gap-3 sm:grid-cols-3">
              {resources.slice(0, 3).map((r) => (
                <article
                  key={r.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl bg-[var(--tc-subtle)] p-3.5 transition-colors duration-[var(--dur-fast)] hover:bg-[var(--tc-hover)]"
                >
                  <div className="space-y-1.5">
                    <span className="inline-block max-w-full truncate rounded-full bg-[var(--tc-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-ink)]">
                      {r.subjectName}
                    </span>
                    <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--tc-ink)]">
                      {r.title}
                    </h3>
                    <p className="line-clamp-2 text-[11px] leading-relaxed text-[var(--tc-muted)]">
                      {r.description || r.originalFilename}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                    <span className="tc-meta-mono truncate text-[var(--tc-faint)]">
                      {r.downloadCount} downloads
                    </span>
                    <button
                      type="button"
                      onClick={() => void downloadHomeResource(r.id)}
                      aria-label={`Download ${r.title}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--tc-surface)] px-2.5 py-1 font-semibold text-[var(--tc-ink)] transition-colors duration-[var(--dur-fast)] hover:bg-[var(--accent)] hover:text-white"
                    >
                      <DownloadSimpleIcon className="h-3 w-3" weight="bold" />
                      <span>Get</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Link
              to="/resources"
              className="mt-4 flex flex-1 items-center gap-3 rounded-2xl bg-[var(--tc-subtle)] p-4 text-xs text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-hover)]"
            >
              <BookOpenIcon
                className="h-4 w-4 shrink-0 text-[var(--accent-ink)]"
                weight="regular"
              />
              <span>Open the Resource Hub to explore peer study guides →</span>
            </Link>
          )}
        </section>

        <section
          aria-label="Campus Announcements"
          className="flex flex-col rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
              Campus Announcements
            </h2>
            <Link
              to="/commons"
              className="shrink-0 whitespace-nowrap text-xs font-medium text-[var(--accent-ink)] hover:underline"
            >
              View all →
            </Link>
          </div>

          <div className="mt-3 flex flex-1 flex-col gap-3">
            {announcements.slice(0, 2).map((a) => (
              <Link
                key={a.id}
                to="/commons"
                className="flex flex-1 flex-col justify-center rounded-2xl bg-[var(--tc-subtle)] p-3.5 transition-colors duration-[var(--dur-fast)] hover:bg-[var(--tc-hover)]"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-ink)]">
                    {a.isPinned && (
                      <PushPinIcon className="h-3 w-3" weight="fill" />
                    )}
                    <span>{a.isPinned ? 'Pinned notice' : 'Campus notice'}</span>
                  </span>
                  <span className="tc-meta-mono shrink-0 text-[var(--tc-faint)]">
                    {formatManila(a.publishedAt)}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-1 text-xs font-semibold text-[var(--tc-ink)]">
                  {a.title}
                </p>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[var(--tc-muted)]">
                  {a.content}
                </p>
              </Link>
            ))}

            {announcements.length === 0 && (
              <Link
                to="/commons"
                className="flex flex-1 items-center gap-3 rounded-2xl bg-[var(--tc-subtle)] p-3.5 text-xs text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-hover)]"
              >
                <MegaphoneIcon
                  className="h-4 w-4 shrink-0 text-[var(--accent-ink)]"
                  weight="regular"
                />
                <span>Check Subject Commons for campus announcements →</span>
              </Link>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
