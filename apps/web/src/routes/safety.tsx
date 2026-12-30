import {
  CaretDownIcon,
  ChartBarIcon,
  ClipboardTextIcon,
  ShieldWarningIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  AdminAnalyticsSummary,
  Booking,
  ContentReportItem,
  IdentityMe,
  ResourceItem,
  StrikeItem,
  StudyPostItem,
  TutorPage,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { AppHeader } from '../components/app-header';
import { Button } from '../components/ui/button';
import { SegmentedTabs } from '../components/ui/segmented-tabs';
import { TactileIcon } from '../components/ui/tactile-icon';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { formatManila, read } from '../lib/marketplace-ui';

type ReportTargetType =
  | 'tutor_profile'
  | 'tutoring_session'
  | 'session_message'
  | 'whiteboard'
  | 'study_post'
  | 'study_reply'
  | 'resource';

type TargetOption = {
  key: string;
  targetType: ReportTargetType;
  targetId: string;
  label: string;
};

type SafetyTab = 'report' | 'notices' | 'admin';

export const Route = createFileRoute('/safety')({ component: SafetyPage });

function reportStatusDot(status: ContentReportItem['status']) {
  if (status === 'actioned') return 'bg-[#16A34A] dark:bg-[#4ADE80]';
  if (status === 'reviewing') return 'bg-[var(--accent)]';
  if (status === 'dismissed') return 'bg-[var(--tc-faint)]';
  return 'bg-[#D97706] dark:bg-[#FBBF24]';
}

function SafetyPage() {
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [strikes, setStrikes] = useState<StrikeItem[]>([]);
  const [reports, setReports] = useState<ContentReportItem[]>([]);
  const [analytics, setAnalytics] = useState<AdminAnalyticsSummary | null>(
    null,
  );
  const [targetOptions, setTargetOptions] = useState<TargetOption[]>([]);
  const [tab, setTab] = useState<SafetyTab>('report');
  const [showTargetFields, setShowTargetFields] = useState(false);
  const [targetType, setTargetType] = useState<ReportTargetType>('study_post');
  const [targetId, setTargetId] = useState('');
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');

  const loadKey = userId ? `${userId}:${revision}` : null;

  useEffect(() => {
    if (!loadKey) {
      setMe(null);
      setStrikes([]);
      setReports([]);
      setAnalytics(null);
      setTargetOptions([]);
      return;
    }
    let active = true;
    async function load() {
      try {
        const [
          person,
          ownStrikes,
          bookingList,
          postList,
          resourceList,
          tutorPage,
        ] = await Promise.all([
          api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
          api.api.safety.strikes.me.$get().then((r) => read<StrikeItem[]>(r)),
          api.api.marketplace.bookings
            .$get()
            .then((r) => read<Booking[]>(r))
            .catch((): Booking[] => []),
          api.api.community.commons.posts
            .$get({ query: {} })
            .then((r) => read<StudyPostItem[]>(r))
            .catch((): StudyPostItem[] => []),
          api.api.community.resources
            .$get({ query: {} })
            .then((r) => read<ResourceItem[]>(r))
            .catch((): ResourceItem[] => []),
          api.api.marketplace.tutors
            .$get({ query: { page: '1', favoritesOnly: 'false' } })
            .then((r) => read<TutorPage>(r))
            .catch((): TutorPage => ({ items: [], page: 1, hasMore: false })),
        ]);
        const isAdmin = person.roles.includes('admin');
        const [reportList, stats] = isAdmin
          ? await Promise.all([
              api.api.safety.admin.reports
                .$get()
                .then((r) => read<ContentReportItem[]>(r)),
              api.api.safety.admin.analytics
                .$get()
                .then((r) => read<AdminAnalyticsSummary>(r)),
            ])
          : [[], null];
        if (!active) return;
        const picked: TargetOption[] = [
          ...(Array.isArray(bookingList) ? bookingList : []).map((b) => ({
            key: `tutoring_session:${b.id}`,
            targetType: 'tutoring_session' as const,
            targetId: b.id,
            label: `Session · ${b.topicTitle}`,
          })),
          ...(Array.isArray(postList) ? postList : []).map((p) => ({
            key: `study_post:${p.id}`,
            targetType: 'study_post' as const,
            targetId: p.id,
            label: `Study post · ${p.title}`,
          })),
          ...(Array.isArray(resourceList) ? resourceList : []).map((r) => ({
            key: `resource:${r.id}`,
            targetType: 'resource' as const,
            targetId: r.id,
            label: `Resource · ${r.title}`,
          })),
          ...(Array.isArray(tutorPage?.items) ? tutorPage.items : []).map(
            (t) => ({
              key: `tutor_profile:${t.userId}`,
              targetType: 'tutor_profile' as const,
              targetId: t.userId,
              label: `Tutor · ${t.displayName}`,
            }),
          ),
        ];
        setTargetOptions(picked);
        setMe(person);
        setStrikes(ownStrikes);
        setReports(reportList);
        setAnalytics(stats);
      } catch {
        if (active) setNotice('Could not load safety information.');
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [loadKey]);

  async function run(fn: () => Promise<void>, okMessage = 'Updated.') {
    try {
      await fn();
      setNotice(okMessage);
      setRevision((n) => n + 1);
    } catch {
      setNotice('Request could not be completed.');
    }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTargetId = targetId.trim();
    if (!trimmedTargetId) {
      setShowTargetFields(true);
      setNotice('Select a recent item or enter a Target ID before submitting.');
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    await run(async () => {
      await read(
        await api.api.safety.reports.$post({
          json: {
            targetType: String(data.get('targetType') ?? targetType) as
              | 'tutor_profile'
              | 'tutoring_session'
              | 'session_message'
              | 'whiteboard'
              | 'study_post'
              | 'study_reply'
              | 'resource',
            targetId: trimmedTargetId,
            category: String(
              data.get('category') ?? 'off_platform_solicitation',
            ) as
              | 'flirting_harassment'
              | 'off_topic_dating'
              | 'off_platform_solicitation'
              | 'inappropriate_media'
              | 'academic_dishonesty'
              | 'spam',
            details: String(data.get('details') ?? '').trim() || null,
          },
        }),
      );
      form.reset();
      setTargetId('');
    }, 'Report submitted with frozen evidence snapshot.');
  }

  async function resolveReport(
    reportId: string,
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const strikeUser = String(data.get('strikeUserId') ?? '').trim();
    const strikeReason = String(data.get('strikeReason') ?? '').trim();
    await run(async () => {
      await read(
        await api.api.safety.admin.reports[':id'].resolve.$post({
          param: { id: reportId },
          json: {
            status: String(data.get('status') ?? 'actioned') as
              | 'reviewing'
              | 'actioned'
              | 'dismissed',
            resolutionNote:
              String(data.get('resolutionNote') ?? '').trim() || null,
            ...(strikeUser && strikeReason
              ? {
                  strike: {
                    userId: strikeUser,
                    level: String(data.get('strikeLevel') ?? 'warning') as
                      | 'warning'
                      | 'mute_48h'
                      | 'booking_pause_7d'
                      | 'suspension',
                    reason: strikeReason,
                    expiresAt: null,
                  },
                }
              : {}),
          },
        }),
      );
    }, 'Report updated.');
  }

  const isAdmin = Boolean(me?.roles.includes('admin'));

  const metricTiles = analytics
    ? [
        { label: 'Verified members', value: analytics.verifiedMembers },
        { label: 'Active tutors', value: analytics.activeTutors },
        { label: 'Completed sessions', value: analytics.completedSessions },
        { label: 'Approved resources', value: analytics.approvedResources },
        { label: 'Active announcements', value: analytics.activeAnnouncements },
        { label: 'Open reports', value: analytics.openReports },
        { label: 'Active strikes', value: analytics.activeStrikes },
        { label: 'Recorded tips', value: analytics.recordedTips },
      ]
    : [];

  const tabItems = [
    { id: 'report' as const, label: 'Report' },
    { id: 'notices' as const, label: 'My notices', count: strikes.length },
    ...(isAdmin
      ? [{ id: 'admin' as const, label: 'Admin', count: reports.length }]
      : []),
  ];

  return (
    <div className="min-h-screen">
      <AppHeader isTutor={me?.roles.includes('tutor')} />

      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 pb-28 pt-5 sm:px-6 md:py-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
            Safety &amp; Moderation
          </h1>
          <p className="mt-1 text-sm text-[var(--tc-muted)]">
            Report unsafe behavior or review your moderation notices.
          </p>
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
              to submit a report or view moderation notices.
            </p>
          </div>
        )}

        {userId && (
          <div className="space-y-5">
            <SegmentedTabs
              label="Safety sections"
              items={tabItems}
              value={tab}
              onChange={setTab}
            />

            {tab === 'report' && (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
                <section className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
                  <div className="flex items-center gap-3">
                    <TactileIcon
                      icon={ShieldWarningIcon}
                      accent="neutral"
                      size="md"
                      className="text-[var(--accent-ink)]"
                    />
                    <div>
                      <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                        Report unsafe behavior
                      </h2>
                      <p className="text-xs text-[var(--tc-muted)]">
                        Captures a frozen evidence snapshot at report time only.
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={submitReport}
                    className="grid min-w-0 gap-3.5"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                        Target type
                        <div className="relative">
                          <select
                            name="targetType"
                            value={targetType}
                            onChange={(e) =>
                              setTargetType(e.target.value as ReportTargetType)
                            }
                            className="h-10 w-full min-w-0 appearance-none rounded-xl pl-3.5 pr-9 text-sm"
                          >
                            <option value="study_post">Study post</option>
                            <option value="study_reply">Study reply</option>
                            <option value="resource">Resource</option>
                            <option value="tutor_profile">Tutor profile</option>
                            <option value="tutoring_session">
                              Tutoring session
                            </option>
                            <option value="session_message">
                              Session message
                            </option>
                            <option value="whiteboard">Whiteboard</option>
                          </select>
                          <CaretDownIcon
                            className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tc-faint)]"
                            weight="bold"
                          />
                        </div>
                      </label>

                      <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                        Category
                        <div className="relative">
                          <select
                            name="category"
                            defaultValue="off_platform_solicitation"
                            className="h-10 w-full min-w-0 appearance-none rounded-xl pl-3.5 pr-9 text-sm"
                          >
                            <option value="off_platform_solicitation">
                              Off-platform solicitation
                            </option>
                            <option value="flirting_harassment">
                              Flirting / harassment
                            </option>
                            <option value="off_topic_dating">
                              Off-topic dating
                            </option>
                            <option value="inappropriate_media">
                              Inappropriate media
                            </option>
                            <option value="academic_dishonesty">
                              Academic dishonesty
                            </option>
                            <option value="spam">Spam</option>
                          </select>
                          <CaretDownIcon
                            className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tc-faint)]"
                            weight="bold"
                          />
                        </div>
                      </label>
                    </div>

                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Details
                      <textarea
                        name="details"
                        rows={4}
                        maxLength={2000}
                        placeholder="Describe what happened..."
                        className="rounded-2xl px-3.5 py-2.5 text-sm"
                      />
                    </label>

                    {showTargetFields && (
                      <div className="grid gap-3 rounded-2xl bg-[var(--tc-subtle)]/75 p-3.5 sm:grid-cols-2">
                        {targetOptions.length > 0 && (
                          <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                            Quick-fill recent item
                            <div className="relative">
                              <select
                                aria-label="Quick-fill recent item"
                                value={
                                  targetOptions.find(
                                    (o) =>
                                      o.targetType === targetType &&
                                      o.targetId === targetId,
                                  )?.key ?? ''
                                }
                                onChange={(e) => {
                                  const picked = targetOptions.find(
                                    (o) => o.key === e.target.value,
                                  );
                                  if (!picked) return;
                                  setTargetType(picked.targetType);
                                  setTargetId(picked.targetId);
                                }}
                                className="h-10 w-full min-w-0 appearance-none rounded-xl bg-[var(--tc-surface)] pl-3.5 pr-9 text-sm"
                              >
                                <option value="">
                                  Select recent item (optional)…
                                </option>
                                {targetOptions.map((o) => (
                                  <option key={o.key} value={o.key}>
                                    {o.label}
                                  </option>
                                ))}
                              </select>
                              <CaretDownIcon
                                className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tc-faint)]"
                                weight="bold"
                              />
                            </div>
                          </label>
                        )}

                        <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                          Target ID
                          <input
                            name="targetId"
                            value={targetId}
                            onChange={(e) => setTargetId(e.target.value)}
                            placeholder="Enter or pick target ID"
                            className="h-10 rounded-xl bg-[var(--tc-surface)] px-3.5 text-sm"
                          />
                        </label>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowTargetFields((v) => !v)}
                        className="text-xs font-medium text-[var(--accent-ink)] underline-offset-4 hover:underline"
                      >
                        {showTargetFields
                          ? 'Hide target ID options'
                          : 'Link recent item or target ID (optional)'}
                      </button>
                      <Button type="submit">Submit report</Button>
                    </div>
                  </form>
                </section>

                <aside className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]">
                  <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
                    Report review &amp; privacy
                  </h2>
                  <div className="space-y-2.5 text-xs leading-relaxed text-[var(--tc-muted)]">
                    <p className="rounded-2xl bg-[var(--tc-subtle)] p-3.5">
                      Reports capture an immutable evidence snapshot at the time
                      you submit so moderators review accurate context.
                    </p>
                    <p className="rounded-2xl bg-[var(--tc-subtle)] p-3.5">
                      Personal notices and account blocks stay private. Check
                      the{' '}
                      <strong className="text-[var(--tc-ink)]">
                        My notices
                      </strong>{' '}
                      tab for any strikes on your account.
                    </p>
                  </div>
                </aside>
              </div>
            )}

            {tab === 'notices' && (
              <section className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
                <div className="flex items-center gap-3">
                  <TactileIcon
                    icon={ClipboardTextIcon}
                    accent="neutral"
                    size="md"
                    className="text-[var(--accent-ink)]"
                  />
                  <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                    Your moderation notices
                  </h2>
                </div>
                {strikes.length > 0 ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    {strikes.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-2xl bg-[var(--tc-subtle)] p-4 text-xs"
                      >
                        <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--tc-ink)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
                          <span>{s.level}</span>
                        </p>
                        <p className="mt-1 text-[var(--tc-muted)]">
                          {s.reason}
                        </p>
                        <p className="tc-meta-mono mt-1 text-[11px] text-[var(--tc-faint)]">
                          {formatManila(s.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-subtle)]/50 p-5 text-xs text-[var(--tc-muted)]">
                    No moderation strikes on your account.
                  </div>
                )}
              </section>
            )}

            {tab === 'admin' && isAdmin && (
              <div className="space-y-5">
                {analytics && (
                  <section
                    className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6"
                    aria-label="Admin analytics"
                  >
                    <div className="flex items-center gap-3">
                      <TactileIcon
                        icon={ChartBarIcon}
                        accent="neutral"
                        size="md"
                        className="text-[var(--accent-ink)]"
                      />
                      <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                        Admin Analytics Dashboard
                      </h2>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {metricTiles.map((tile) => (
                        <div
                          key={tile.label}
                          className="rounded-2xl bg-[var(--tc-subtle)] p-4"
                        >
                          <p className="text-xs font-medium text-[var(--tc-muted)]">
                            {tile.label}
                          </p>
                          <p className="tc-meta-mono mt-1 text-2xl font-bold text-[var(--tc-ink)]">
                            {tile.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
                  <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                    Content Reports Queue
                  </h2>
                  {reports.map((r) => (
                    <article
                      key={r.id}
                      className="space-y-3 rounded-2xl bg-[var(--tc-subtle)] p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--tc-ink)]">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${reportStatusDot(r.status)}`}
                          />
                          <span>
                            {r.targetType} ({r.category}) · {r.status}
                          </span>
                        </p>
                      </div>
                      {r.details && (
                        <p className="text-sm text-[var(--tc-muted)]">
                          {r.details}
                        </p>
                      )}
                      <details className="rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)] px-3.5 py-2.5">
                        <summary className="cursor-pointer text-xs font-medium text-[var(--tc-muted)]">
                          View raw evidence
                        </summary>
                        <pre className="tc-meta-mono mt-2 overflow-x-auto text-xs text-[var(--tc-ink)]">
                          {JSON.stringify(r.evidenceSnapshot, null, 2)}
                        </pre>
                      </details>
                      {(r.status === 'open' || r.status === 'reviewing') && (
                        <form
                          onSubmit={(e) => void resolveReport(r.id, e)}
                          className="grid gap-3 pt-1"
                        >
                          <div className="flex flex-wrap gap-2">
                            <select
                              name="status"
                              defaultValue="actioned"
                              className="h-10 rounded-xl bg-[var(--tc-surface)] px-3.5 text-sm"
                            >
                              <option value="reviewing">Reviewing</option>
                              <option value="actioned">Actioned</option>
                              <option value="dismissed">Dismissed</option>
                            </select>
                            <input
                              name="resolutionNote"
                              placeholder="Resolution note"
                              className="h-10 min-w-[200px] flex-1 rounded-xl bg-[var(--tc-surface)] px-3.5 text-sm"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <input
                              name="strikeUserId"
                              placeholder="Optional strike user ID"
                              className="h-10 min-w-[180px] rounded-xl bg-[var(--tc-surface)] px-3.5 text-sm"
                            />
                            <select
                              name="strikeLevel"
                              defaultValue="warning"
                              className="h-10 rounded-xl bg-[var(--tc-surface)] px-3.5 text-sm"
                            >
                              <option value="warning">Warning</option>
                              <option value="mute_48h">Mute 48h</option>
                              <option value="booking_pause_7d">
                                Booking pause 7d
                              </option>
                              <option value="suspension">Suspension</option>
                            </select>
                            <input
                              name="strikeReason"
                              placeholder="Strike reason"
                              className="h-10 min-w-[200px] flex-1 rounded-xl bg-[var(--tc-surface)] px-3.5 text-sm"
                            />
                          </div>
                          <div className="flex justify-end">
                            <Button type="submit" size="sm">
                              Update report
                            </Button>
                          </div>
                        </form>
                      )}
                    </article>
                  ))}
                  {reports.length === 0 && (
                    <p className="text-xs text-[var(--tc-muted)]">
                      No content reports.
                    </p>
                  )}
                </section>
              </div>
            )}
          </div>
        )}

        {notice && (
          <p
            role="status"
            className="text-xs font-medium text-[var(--tc-muted)]"
          >
            {notice}
          </p>
        )}
      </main>
    </div>
  );
}
