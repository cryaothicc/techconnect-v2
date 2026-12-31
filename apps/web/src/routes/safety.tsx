import {
  CalendarCheckIcon,
  ChartBarIcon,
  ClipboardTextIcon,
  ShieldWarningIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  AdminAnalyticsSummary,
  AdminSessionHistoryItem,
  Booking,
  ContentReportItem,
  IdentityMe,
  ResourceItem,
  StrikeItem,
  StudyPostItem,
  TutorPage,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { SegmentedTabs } from '../components/ui/segmented-tabs';
import { SelectMenu } from '../components/ui/select-menu';
import { TactileIcon } from '../components/ui/tactile-icon';
import { useToast } from '../components/ui/toast';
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

export const Route = createFileRoute('/safety')({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    tab?: SafetyTab;
    targetType?: ReportTargetType;
    targetId?: string;
  } => ({
    ...(search.tab === 'report' ||
    search.tab === 'notices' ||
    search.tab === 'admin'
      ? { tab: search.tab }
      : {}),
    ...(typeof search.targetType === 'string' &&
    [
      'tutor_profile',
      'tutoring_session',
      'session_message',
      'whiteboard',
      'study_post',
      'study_reply',
      'resource',
    ].includes(search.targetType)
      ? { targetType: search.targetType as ReportTargetType }
      : {}),
    ...(typeof search.targetId === 'string' && search.targetId
      ? { targetId: search.targetId }
      : {}),
  }),
  component: SafetyPage,
});

function reportStatusDot(status: ContentReportItem['status']) {
  if (status === 'actioned') return 'bg-[#16A34A] dark:bg-[#4ADE80]';
  if (status === 'reviewing') return 'bg-[var(--accent)]';
  if (status === 'dismissed') return 'bg-[var(--tc-faint)]';
  return 'bg-[#D97706] dark:bg-[#FBBF24]';
}

function SafetyPage() {
  const {
    tab: initialTab,
    targetType: initialTargetType,
    targetId: initialTargetId,
  } = Route.useSearch();
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [strikes, setStrikes] = useState<StrikeItem[]>([]);
  const [reports, setReports] = useState<ContentReportItem[]>([]);
  const [analytics, setAnalytics] = useState<AdminAnalyticsSummary | null>(
    null,
  );
  const [sessionHistory, setSessionHistory] = useState<
    AdminSessionHistoryItem[]
  >([]);
  const [targetOptions, setTargetOptions] = useState<TargetOption[]>([]);
  const [tab, setTab] = useState<SafetyTab>(initialTab ?? 'report');
  const [showTargetFields, setShowTargetFields] = useState(
    Boolean(initialTargetId),
  );
  const [targetType, setTargetType] = useState<ReportTargetType>(
    initialTargetType ?? 'study_post',
  );
  const [targetId, setTargetId] = useState(initialTargetId ?? '');
  const [revision, setRevision] = useState(0);
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useEffect(() => {
    if (initialTargetType) setTargetType(initialTargetType);
    if (initialTargetId) {
      setTargetId(initialTargetId);
      setShowTargetFields(true);
    }
    if (initialTab) setTab(initialTab);
  }, [initialTab, initialTargetType, initialTargetId]);

  const loadKey = userId ? `${userId}:${revision}` : null;

  useEffect(() => {
    if (!loadKey) {
      setMe(null);
      setStrikes([]);
      setReports([]);
      setAnalytics(null);
      setSessionHistory([]);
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
        const [reportList, stats, historyList] = isAdmin
          ? await Promise.all([
              api.api.safety.admin.reports
                .$get()
                .then((r) => read<ContentReportItem[]>(r)),
              api.api.safety.admin.analytics
                .$get()
                .then((r) => read<AdminAnalyticsSummary>(r)),
              api.api.safety.admin.sessions
                .$get()
                .then((r) => read<AdminSessionHistoryItem[]>(r))
                .catch(() => [] as AdminSessionHistoryItem[]),
            ])
          : [[], null, []];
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
        setSessionHistory(Array.isArray(historyList) ? historyList : []);
      } catch {
        if (active) {
          toastRef.current.error(
            'Could not load safety and moderation data. Refresh to retry.',
          );
        }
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
      toast.success(okMessage);
      setRevision((n) => n + 1);
    } catch {
      toast.error('Request could not be completed.');
    }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTargetId = targetId.trim();
    if (!trimmedTargetId) {
      setShowTargetFields(true);
      toast.warning(
        'Select a recent item or enter a Target ID before submitting.',
      );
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

  const activeTab: SafetyTab = isAdmin
    ? 'admin'
    : tab === 'admin'
      ? 'report'
      : tab;

  const tabItems = isAdmin
    ? [{ id: 'admin' as const, label: 'Admin', count: reports.length }]
    : [
        { id: 'report' as const, label: 'Report' },
        { id: 'notices' as const, label: 'My notices', count: strikes.length },
      ];

  return (
    <AppShell roles={me?.roles}>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
          Safety &amp; Moderation
        </h1>
        <p className="mt-1 text-sm text-[var(--tc-muted)]">
          {isAdmin
            ? 'Review platform safety analytics, session history, and moderation reports.'
            : 'Report unsafe behavior or review your moderation notices.'}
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
            value={activeTab}
            onChange={setTab}
          />

          <div key={activeTab} className="tc-panel-enter">
            {activeTab === 'report' && !isAdmin && (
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
                      <SelectMenu
                        label="Target type"
                        name="targetType"
                        value={targetType}
                        onValueChange={(next) =>
                          setTargetType(next as ReportTargetType)
                        }
                        options={[
                          { value: 'study_post', label: 'Study post' },
                          { value: 'study_reply', label: 'Study reply' },
                          { value: 'resource', label: 'Resource' },
                          { value: 'tutor_profile', label: 'Tutor profile' },
                          {
                            value: 'tutoring_session',
                            label: 'Tutoring session',
                          },
                          {
                            value: 'session_message',
                            label: 'Session message',
                          },
                          { value: 'whiteboard', label: 'Whiteboard' },
                        ]}
                      />

                      <SelectMenu
                        label="Category"
                        name="category"
                        defaultValue="off_platform_solicitation"
                        options={[
                          {
                            value: 'off_platform_solicitation',
                            label: 'Off-platform solicitation',
                          },
                          {
                            value: 'flirting_harassment',
                            label: 'Flirting / harassment',
                          },
                          {
                            value: 'off_topic_dating',
                            label: 'Off-topic dating',
                          },
                          {
                            value: 'inappropriate_media',
                            label: 'Inappropriate media',
                          },
                          {
                            value: 'academic_dishonesty',
                            label: 'Academic dishonesty',
                          },
                          { value: 'spam', label: 'Spam' },
                        ]}
                      />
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

                    <div
                      className="tc-collapse"
                      data-open={showTargetFields ? 'true' : 'false'}
                    >
                      <div className="tc-collapse-inner">
                        <div className="grid gap-3 rounded-2xl bg-[var(--tc-subtle)]/75 p-3.5 sm:grid-cols-2">
                          {targetOptions.length > 0 && (
                            <SelectMenu
                              label="Quick-fill recent item"
                              ariaLabel="Quick-fill recent item"
                              placeholder="Select recent item (optional)…"
                              triggerClassName="bg-[var(--tc-surface)]"
                              value={
                                targetOptions.find(
                                  (o) =>
                                    o.targetType === targetType &&
                                    o.targetId === targetId,
                                )?.key ?? ''
                              }
                              onValueChange={(next) => {
                                const picked = targetOptions.find(
                                  (o) => o.key === next,
                                );
                                if (!picked) return;
                                setTargetType(picked.targetType);
                                setTargetId(picked.targetId);
                              }}
                              options={[
                                {
                                  value: '',
                                  label: 'Select recent item (optional)…',
                                },
                                ...targetOptions.map((o) => ({
                                  value: o.key,
                                  label: o.label,
                                })),
                              ]}
                            />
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
                      </div>
                    </div>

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

            {activeTab === 'notices' && !isAdmin && (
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
                  <EmptyState
                    icon={ClipboardTextIcon}
                    title="No moderation notices on your account"
                    description="Your account is in good standing. Keep all tutoring chats and resources inside TechConnect."
                    action={
                      <Link
                        to="/tutors"
                        className="inline-flex h-9 items-center rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                      >
                        Find a Tutor
                      </Link>
                    }
                    className="py-6"
                  />
                )}
              </section>
            )}

            {activeTab === 'admin' && isAdmin && (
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
                  <div className="flex items-center gap-3">
                    <TactileIcon
                      icon={CalendarCheckIcon}
                      accent="neutral"
                      size="md"
                      className="text-[var(--accent-ink)]"
                    />
                    <div>
                      <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                        Session History (Metadata)
                      </h2>
                      <p className="text-xs text-[var(--tc-muted)]">
                        Participants, schedules, completion status, and report
                        counts across tutoring sessions.
                      </p>
                    </div>
                  </div>
                  {sessionHistory.length > 0 ? (
                    <div className="grid gap-3">
                      {sessionHistory.map((item) => (
                        <article
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--tc-subtle)] px-4 py-3 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="truncate font-semibold text-[var(--tc-ink)]">
                              {item.topicTitle}{' '}
                              <span className="font-normal text-[var(--tc-muted)]">
                                · {item.subjectName}
                              </span>
                            </p>
                            <p className="text-[var(--tc-muted)]">
                              {item.tutorDisplayName} (Tutor) ↔{' '}
                              {item.learnerDisplayName} (Learner)
                            </p>
                            <p className="tc-meta-mono text-[11px] text-[var(--tc-faint)]">
                              {formatManila(item.startsAt)} –{' '}
                              {formatManila(item.endsAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-full bg-[var(--tc-surface)] px-3 py-1 font-medium text-[var(--tc-ink)]">
                              {item.status}
                            </span>
                            <span
                              className={
                                item.reportCount > 0
                                  ? 'rounded-full bg-[#FEF7E6] px-2.5 py-1 font-semibold text-[#92400E] dark:bg-[#2A2212] dark:text-[#FDE68A]'
                                  : 'rounded-full bg-[var(--tc-surface)] px-2.5 py-1 text-[var(--tc-muted)]'
                              }
                            >
                              {item.reportCount} flag
                              {item.reportCount === 1 ? '' : 's'}
                            </span>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={CalendarCheckIcon}
                      title="No session history recorded"
                      description="Scheduled and completed peer sessions appear here with participant metadata and report counts."
                      className="py-5"
                    />
                  )}
                </section>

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
                            <SelectMenu
                              ariaLabel="Report status"
                              srOnlyLabel
                              name="status"
                              defaultValue="actioned"
                              className="w-36"
                              triggerClassName="bg-[var(--tc-surface)]"
                              options={[
                                { value: 'reviewing', label: 'Reviewing' },
                                { value: 'actioned', label: 'Actioned' },
                                { value: 'dismissed', label: 'Dismissed' },
                              ]}
                            />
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
                            <SelectMenu
                              ariaLabel="Strike level"
                              srOnlyLabel
                              name="strikeLevel"
                              defaultValue="warning"
                              className="w-44"
                              triggerClassName="bg-[var(--tc-surface)]"
                              options={[
                                { value: 'warning', label: 'Warning' },
                                { value: 'mute_48h', label: 'Mute 48h' },
                                {
                                  value: 'booking_pause_7d',
                                  label: 'Booking pause 7d',
                                },
                                { value: 'suspension', label: 'Suspension' },
                              ]}
                            />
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
                    <EmptyState
                      icon={ShieldWarningIcon}
                      title="No content reports in queue"
                      description="Submitted safety reports and frozen evidence snapshots appear here for moderator review."
                      className="py-5"
                    />
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
