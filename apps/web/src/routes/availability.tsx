import {
  ArrowUpRightIcon,
  CalendarCheckIcon,
  CertificateIcon,
  ClockIcon,
  DownloadSimpleIcon,
  QrCodeIcon,
  SlidersHorizontalIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  Availability,
  CertificateItem,
  IdentityMe,
  IdentityPolicy,
  Subject,
  TipMethodItem,
  TutorSettings,
  TutorTipItem,
  WeeklyWindow,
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
import { defaultWeekly, formatManila, read } from '../lib/marketplace-ui';

type AvailabilityTab =
  'hours' | 'overrides' | 'listing' | 'tips' | 'certificates';

export const Route = createFileRoute('/availability')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: AvailabilityTab } => ({
    ...(search.tab === 'hours' ||
    search.tab === 'overrides' ||
    search.tab === 'listing' ||
    search.tab === 'tips' ||
    search.tab === 'certificates'
      ? { tab: search.tab }
      : {}),
  }),
  component: AvailabilityPage,
});

const days = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const shortDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const displayDayOrder = [1, 2, 3, 4, 5, 6, 0] as const;

function AvailabilityPage() {
  const { tab: initialTab } = Route.useSearch();
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [policy, setPolicy] = useState<IdentityPolicy | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [weekly, setWeekly] = useState<WeeklyWindow[]>(defaultWeekly);
  const [overrides, setOverrides] = useState<Availability['overrides']>([]);
  const [certificates, setCertificates] = useState<CertificateItem[]>([]);
  const [receivedTips, setReceivedTips] = useState<TutorTipItem[]>([]);
  const [tipMethods, setTipMethods] = useState<TipMethodItem[]>([]);
  const [settings, setSettings] = useState<TutorSettings>({
    headline: '',
    accepting: true,
    onlineForInstant: false,
    subjectIds: [],
  });
  const [tab, setTab] = useState<AvailabilityTab>(initialTab ?? 'hours');
  const [revision, setRevision] = useState(0);
  const loadKey = userId ? `${userId}:${revision}` : null;

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!userId || !loadKey) return;
    let active = true;
    Promise.all([
      api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
      api.api.identity.policy.$get().then((r) => read<IdentityPolicy>(r)),
      api.api.marketplace.subjects.$get().then((r) => read<Subject[]>(r)),
    ])
      .then(async ([person, rules, list]) => {
        if (!person.roles.includes('tutor')) {
          if (active) setMe(person);
          return;
        }
        const [availability, profile, certs, received, methods] =
          await Promise.all([
            api.api.marketplace.availability[':tutorId']
              .$get({ param: { tutorId: userId } })
              .then((r) => read<Availability>(r)),
            api.api.marketplace['tutor-profile']
              .$get()
              .then((r) => read<TutorSettings | null>(r)),
            api.api.safety.certificates
              .$get()
              .then((r) => read<CertificateItem[]>(r))
              .catch(() => [] as CertificateItem[]),
            api.api.safety.tips.received
              .$get()
              .then((r) => read<TutorTipItem[]>(r))
              .catch(() => [] as TutorTipItem[]),
            api.api.safety.tips.methods[':tutorId']
              .$get({ param: { tutorId: userId } })
              .then((r) => read<TipMethodItem[]>(r))
              .catch(() => [] as TipMethodItem[]),
          ]);
        if (active) {
          setMe(person);
          setPolicy(rules);
          setSubjects(list);
          setWeekly(
            availability.weekly.length ? availability.weekly : defaultWeekly(),
          );
          setOverrides(availability.overrides);
          setCertificates(Array.isArray(certs) ? certs : []);
          setReceivedTips(Array.isArray(received) ? received : []);
          setTipMethods(Array.isArray(methods) ? methods : []);
          if (profile) setSettings(profile);
        }
      })
      .catch(() => {
        if (active) {
          toastRef.current.error(
            'Could not load tutor settings or availability. Refresh to retry.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [userId, loadKey]);

  async function run(fn: () => Promise<unknown>, okText = 'Saved.') {
    try {
      await fn();
      toast.success(okText);
      setRevision((n) => n + 1);
    } catch {
      toast.error(
        'Could not save. Check your settings and tutor verification.',
      );
    }
  }

  function updateDay(day: number, patch: Partial<WeeklyWindow>) {
    setWeekly((old) =>
      old.map((w) => (w.dayOfWeek === day ? { ...w, ...patch } : w)),
    );
  }

  function toggleSubject(subjectId: string) {
    const selected = settings.subjectIds.includes(subjectId);
    setSettings({
      ...settings,
      subjectIds: selected
        ? settings.subjectIds.filter((id) => id !== subjectId)
        : [...settings.subjectIds, subjectId],
    });
  }

  async function saveOverride(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const active = f.get('active') === 'on';
    await run(async () =>
      read(
        await api.api.marketplace.availability.overrides.$put({
          json: {
            date: String(f.get('date')),
            active,
            startTime: active ? String(f.get('start')) : null,
            endTime: active ? String(f.get('end')) : null,
          },
        }),
      ),
    );
  }

  async function listing(accepted: boolean) {
    if (!policy) return;
    await run(async () =>
      read(
        await api.api.identity.consents.$post({
          json: {
            type: 'public_tutor_listing',
            version: policy.version,
            accepted,
          },
        }),
      ),
    );
  }

  async function addTipMethod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const qr = data.get('qr');
    await run(async () => {
      await read(
        await api.api.safety.tips.methods.$post({
          form: {
            provider: String(
              data.get('provider') ?? 'qr_ph',
            ) as TipMethodItem['provider'],
            displayLabel: String(data.get('displayLabel') ?? ''),
            accountIdentifier: String(data.get('accountIdentifier') ?? ''),
            isPrimary: data.get('isPrimary') === 'on' ? 'true' : 'false',
            ...(qr instanceof File && qr.size > 0 ? { qr } : {}),
          },
        }),
      );
      form.reset();
    }, 'Tip method added.');
  }

  async function issueCertificate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await run(async () => {
      await read(
        await api.api.safety.certificates.$post({
          json: {
            periodStart: String(data.get('periodStart') ?? ''),
            periodEnd: String(data.get('periodEnd') ?? ''),
          },
        }),
      );
    }, 'Tutoring certificate issued.');
  }

  async function downloadCertificate(id: string) {
    try {
      const res = await read<{ url: string }>(
        await api.api.safety.certificates[':id'].download.$get({
          param: { id },
        }),
      );
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch {
      toast.warning('Certificate download unavailable.');
    }
  }

  const orderedWeekly = displayDayOrder
    .map((day) => weekly.find((w) => w.dayOfWeek === day))
    .filter((w): w is WeeklyWindow => Boolean(w));

  const activeDaysCount = weekly.filter((w) => w.active).length;

  return (
    <AppShell roles={me?.roles}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
            Tutor settings
          </h1>
          <p className="mt-1 text-sm text-[var(--tc-muted)]">
            Manage your weekly hours, date overrides, QR Ph tip methods, and
            tutoring certificates.
          </p>
        </div>
        <Link
          to="/tutors"
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--tc-surface)] px-4 text-sm font-medium text-[var(--tc-ink)] shadow-[var(--tc-shadow)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
        >
          <span>Directory preview</span>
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
            to manage availability.
          </p>
        </div>
      )}

      {me && !me.roles.includes('tutor') && (
        <EmptyState
          icon={SlidersHorizontalIcon}
          title="Verified tutor access is required"
          description="Complete student verification on your account page before configuring tutor hours, tip methods, or certificates."
          action={
            <Link
              to="/identity"
              className="inline-flex h-9 items-center rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Open Account &amp; Verification
            </Link>
          }
        />
      )}

      {me?.roles.includes('tutor') && (
        <div className="space-y-5">
          <SegmentedTabs
            label="Tutor settings sections"
            items={[
              { id: 'hours', label: 'Hours' },
              {
                id: 'overrides',
                label: 'Overrides',
                count: overrides.length,
              },
              { id: 'listing', label: 'Listing' },
              { id: 'tips', label: 'Tips (QR Ph)', count: tipMethods.length },
              {
                id: 'certificates',
                label: 'Certificates',
                count: certificates.length,
              },
            ]}
            value={tab}
            onChange={setTab}
          />

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
            <div key={tab} className="tc-panel-enter min-w-0">
              {tab === 'hours' && (
                <section className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-4 shadow-[var(--tc-shadow)] sm:p-6">
                  <div className="flex items-center gap-3">
                    <TactileIcon
                      icon={ClockIcon}
                      accent="neutral"
                      size="md"
                      className="text-[var(--accent-ink)]"
                    />
                    <div>
                      <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                        Weekly availability
                      </h2>
                      <p className="text-xs text-[var(--tc-muted)]">
                        Asia/Manila · Default 07:00–22:00
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 sm:space-y-2">
                    {orderedWeekly.map((w) => (
                      <div
                        key={w.dayOfWeek}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--tc-border)]/80 bg-[var(--tc-subtle)]/75 px-3 py-2 sm:px-4 sm:py-2.5"
                      >
                        <label className="flex min-w-0 items-center gap-2 text-xs font-medium text-[var(--tc-ink)] sm:text-sm">
                          <input
                            type="checkbox"
                            checked={w.active}
                            onChange={(e) =>
                              updateDay(w.dayOfWeek, {
                                active: e.target.checked,
                                startTime: e.target.checked ? '07:00' : null,
                                endTime: e.target.checked ? '22:00' : null,
                              })
                            }
                            className="shrink-0 accent-[var(--accent)]"
                          />
                          <span
                            className={
                              w.active
                                ? 'h-1.5 w-1.5 shrink-0 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]'
                                : 'h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--tc-faint)]'
                            }
                          />
                          <span className="sm:hidden">
                            {shortDays[w.dayOfWeek]}
                          </span>
                          <span className="hidden sm:inline">
                            {days[w.dayOfWeek]}
                          </span>
                        </label>

                        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                          <input
                            aria-label={`${days[w.dayOfWeek]} start`}
                            type="time"
                            disabled={!w.active}
                            value={w.startTime ?? ''}
                            onChange={(e) =>
                              updateDay(w.dayOfWeek, {
                                startTime: e.target.value,
                              })
                            }
                            className="tc-meta-mono h-8 w-[92px] rounded-xl px-2 text-xs disabled:opacity-50 sm:h-9 sm:w-auto sm:px-3 sm:text-sm"
                          />
                          <span className="text-xs text-[var(--tc-faint)]">
                            –
                          </span>
                          <input
                            aria-label={`${days[w.dayOfWeek]} end`}
                            type="time"
                            disabled={!w.active}
                            value={w.endTime ?? ''}
                            onChange={(e) =>
                              updateDay(w.dayOfWeek, {
                                endTime: e.target.value,
                              })
                            }
                            className="tc-meta-mono h-8 w-[92px] rounded-xl px-2 text-xs disabled:opacity-50 sm:h-9 sm:w-auto sm:px-3 sm:text-sm"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end pt-1">
                    <Button
                      type="button"
                      onClick={() =>
                        void run(async () =>
                          read(
                            await api.api.marketplace.availability.weekly.$put({
                              json: { weekly },
                            }),
                          ),
                        )
                      }
                    >
                      Save weekly hours
                    </Button>
                  </div>
                </section>
              )}

              {tab === 'overrides' && (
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
                        Date overrides
                      </h2>
                      <p className="text-xs text-[var(--tc-muted)]">
                        Override specific dates for exam weeks, holidays, or
                        extra review slots.
                      </p>
                    </div>
                  </div>

                  <form
                    className="grid gap-3 sm:grid-cols-3 sm:items-end"
                    onSubmit={saveOverride}
                  >
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Date
                      <input
                        type="date"
                        name="date"
                        required
                        className="tc-meta-mono h-10 rounded-xl px-3 text-sm"
                      />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Start
                      <input
                        type="time"
                        name="start"
                        defaultValue="07:00"
                        required
                        className="tc-meta-mono h-10 rounded-xl px-3 text-sm"
                      />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      End
                      <input
                        type="time"
                        name="end"
                        defaultValue="22:00"
                        required
                        className="tc-meta-mono h-10 rounded-xl px-3 text-sm"
                      />
                    </label>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 sm:col-span-3">
                      <label className="flex items-center gap-2 text-xs font-medium text-[var(--tc-ink)]">
                        <input
                          type="checkbox"
                          name="active"
                          className="accent-[var(--accent)]"
                        />
                        <span>Available on this date</span>
                      </label>
                      <Button type="submit">Save override</Button>
                    </div>
                  </form>

                  {overrides.length > 0 ? (
                    <div className="space-y-2 border-t border-[var(--tc-border)] pt-4">
                      {overrides.map((o) => (
                        <div
                          key={o.date}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--tc-subtle)] px-4 py-3 text-xs"
                        >
                          <span className="tc-meta-mono font-medium text-[var(--tc-ink)]">
                            {o.date} ·{' '}
                            {o.active
                              ? `${o.startTime}–${o.endTime}`
                              : 'Unavailable'}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void run(async () =>
                                read(
                                  await api.api.marketplace.availability.overrides[
                                    ':date'
                                  ].$delete({
                                    param: { date: o.date },
                                  }),
                                ),
                              )
                            }
                          >
                            <TrashIcon
                              className="h-3.5 w-3.5"
                              weight="regular"
                            />
                            <span>Remove</span>
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-subtle)]/50 p-4 text-xs text-[var(--tc-muted)]">
                      No date overrides saved. Your weekly hours apply to every
                      upcoming day.
                    </div>
                  )}
                </section>
              )}

              {tab === 'listing' && (
                <section className="space-y-5 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                      Tutor listing
                    </h2>
                    <p className="text-xs text-[var(--tc-muted)]">
                      Set your headline, active CIT tracks, and booking status.
                    </p>
                  </div>

                  <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run(async () =>
                        read(
                          await api.api.marketplace['tutor-profile'].$put({
                            json: settings,
                          }),
                        ),
                      );
                    }}
                  >
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Headline
                      <input
                        required
                        minLength={2}
                        maxLength={120}
                        className="h-10 w-full rounded-xl px-3.5 text-sm"
                        value={settings.headline}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            headline: e.target.value,
                          })
                        }
                      />
                    </label>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="flex items-center gap-2.5 rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--tc-ink)]">
                        <input
                          type="checkbox"
                          checked={settings.accepting}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              accepting: e.target.checked,
                            })
                          }
                          className="accent-[var(--accent)]"
                        />
                        <span>Accept bookings</span>
                      </label>

                      <label className="flex items-center gap-2.5 rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--tc-ink)]">
                        <input
                          type="checkbox"
                          checked={settings.onlineForInstant}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              onlineForInstant: e.target.checked,
                            })
                          }
                          className="accent-[var(--accent)]"
                        />
                        <span>Available for Instant Session</span>
                      </label>
                    </div>

                    <fieldset className="space-y-2">
                      <legend className="text-xs font-semibold text-[var(--tc-muted)]">
                        Subjects
                      </legend>
                      <div className="flex flex-wrap gap-2">
                        {subjects.map((s) => {
                          const selected = settings.subjectIds.includes(s.id);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => toggleSubject(s.id)}
                              className={
                                selected
                                  ? 'rounded-full border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] transition-colors'
                                  : 'rounded-full border border-[var(--tc-border)] bg-[var(--tc-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--tc-muted)] transition-colors hover:border-[var(--accent)]/40 hover:text-[var(--tc-ink)]'
                              }
                            >
                              {s.name}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>

                    <div className="flex justify-end">
                      <Button type="submit">Save tutor profile</Button>
                    </div>
                  </form>

                  <div className="space-y-2.5 border-t border-[var(--tc-border)] pt-4">
                    <p className="text-xs leading-relaxed text-[var(--tc-muted)]">
                      Choose whether to share your tutor listing with signed-in
                      members.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void listing(true)}
                      >
                        Allow listing
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void listing(false)}
                      >
                        Withdraw listing
                      </Button>
                    </div>
                  </div>
                </section>
              )}

              {tab === 'tips' && (
                <section className="space-y-5 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
                  <div className="flex items-center gap-3">
                    <TactileIcon
                      icon={QrCodeIcon}
                      accent="neutral"
                      size="md"
                      className="text-[var(--accent-ink)]"
                    />
                    <div>
                      <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                        QR Ph tip setup &amp; received tips
                      </h2>
                      <p className="text-xs text-[var(--tc-muted)]">
                        Direct peer tips go straight to your wallet with zero
                        platform escrow.
                      </p>
                    </div>
                  </div>

                  {tipMethods.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-[var(--tc-muted)]">
                        Configured tip methods
                      </h3>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {tipMethods.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] px-4 py-3 text-xs"
                          >
                            <span className="font-semibold text-[var(--tc-ink)]">
                              {m.displayLabel} ({m.provider})
                            </span>
                            {m.isPrimary && (
                              <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-ink)]">
                                Primary
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <form onSubmit={addTipMethod} className="grid gap-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <SelectMenu
                        label="Provider"
                        name="provider"
                        defaultValue="qr_ph"
                        options={[
                          { value: 'qr_ph', label: 'QR Ph (Universal)' },
                          { value: 'gcash', label: 'GCash' },
                          { value: 'maya', label: 'Maya' },
                          { value: 'gotyme', label: 'GoTyme' },
                          { value: 'seabank', label: 'SeaBank' },
                          { value: 'bank_transfer', label: 'Bank transfer' },
                          { value: 'other', label: 'Other' },
                        ]}
                      />
                      <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                        Display label
                        <input
                          name="displayLabel"
                          required
                          minLength={2}
                          maxLength={80}
                          placeholder="e.g. Ada QR Ph"
                          className="h-10 rounded-xl px-3.5 text-sm"
                        />
                      </label>
                    </div>
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Account / wallet identifier (encrypted at rest)
                      <input
                        name="accountIdentifier"
                        maxLength={128}
                        className="h-10 rounded-xl px-3.5 text-sm"
                      />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      QR Ph image (PNG/JPEG)
                      <input
                        type="file"
                        name="qr"
                        accept="image/png,image/jpeg"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--tc-ink)]">
                      <input
                        type="checkbox"
                        name="isPrimary"
                        className="accent-[var(--accent)]"
                      />
                      <span>Primary tip method</span>
                    </label>
                    <div className="flex justify-end">
                      <Button type="submit" size="sm">
                        Add tip method
                      </Button>
                    </div>
                  </form>

                  <div className="space-y-2.5 border-t border-[var(--tc-border)] pt-4">
                    <h3 className="text-xs font-semibold text-[var(--tc-muted)]">
                      Received tips ({receivedTips.length})
                    </h3>
                    {receivedTips.length > 0 ? (
                      receivedTips.map((t) => (
                        <article
                          key={t.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] p-3.5"
                        >
                          <div>
                            <p className="text-xs font-semibold text-[var(--tc-ink)]">
                              From {t.donorDisplayName} ·{' '}
                              <span className="tc-meta-mono">
                                PHP {t.amount.toFixed(2)}
                              </span>{' '}
                              · {t.status}
                            </p>
                            <p className="tc-meta-mono text-[11px] text-[var(--tc-muted)]">
                              {formatManila(t.createdAt)}
                              {t.referenceCode
                                ? ` · Ref ${t.referenceCode}`
                                : ''}
                            </p>
                          </div>
                          {t.status === 'pending' && (
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  void run(async () => {
                                    await read(
                                      await api.api.safety.tips[
                                        ':id'
                                      ].decision.$post({
                                        param: { id: t.id },
                                        json: { decision: 'acknowledged' },
                                      }),
                                    );
                                  }, 'Tip acknowledged.')
                                }
                              >
                                Acknowledge
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void run(async () => {
                                    await read(
                                      await api.api.safety.tips[
                                        ':id'
                                      ].decision.$post({
                                        param: { id: t.id },
                                        json: { decision: 'disputed' },
                                      }),
                                    );
                                  }, 'Tip marked disputed.')
                                }
                              >
                                Dispute
                              </Button>
                            </div>
                          )}
                        </article>
                      ))
                    ) : (
                      <EmptyState
                        icon={QrCodeIcon}
                        title="No received tips yet"
                        description="Once learners record direct QR Ph tips after completed sessions, they appear here for acknowledgment."
                        className="py-5"
                      />
                    )}
                  </div>
                </section>
              )}

              {tab === 'certificates' && (
                <section className="space-y-5 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6">
                  <div className="flex items-center gap-3">
                    <TactileIcon
                      icon={CertificateIcon}
                      accent="neutral"
                      size="md"
                      className="text-[var(--accent-ink)]"
                    />
                    <div>
                      <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                        Tutoring Hours Certificates
                      </h2>
                      <p className="text-xs text-[var(--tc-muted)]">
                        Generate verifiable PDF certificates backed by
                        server-computed completed session hours.
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={issueCertificate}
                    className="grid gap-3 sm:grid-cols-2 sm:items-end"
                  >
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Period start
                      <input
                        type="date"
                        name="periodStart"
                        required
                        className="tc-meta-mono h-10 rounded-xl px-3 text-sm"
                      />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Period end
                      <input
                        type="date"
                        name="periodEnd"
                        required
                        className="tc-meta-mono h-10 rounded-xl px-3 text-sm"
                      />
                    </label>
                    <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                      <Link
                        to="/support"
                        search={{ tab: 'verify' }}
                        className="text-xs font-medium text-[var(--accent-ink)] hover:underline"
                      >
                        Public certificate lookup →
                      </Link>
                      <Button type="submit" size="sm">
                        Issue PDF certificate
                      </Button>
                    </div>
                  </form>

                  <div className="space-y-2.5 border-t border-[var(--tc-border)] pt-4">
                    {certificates.length > 0 ? (
                      certificates.map((c) => (
                        <article
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] p-4"
                        >
                          <div>
                            <p className="text-xs font-semibold text-[var(--tc-ink)]">
                              <span className="tc-meta-mono">
                                {c.certificateCode}
                              </span>{' '}
                              · {c.totalCompletedSessions} sessions (
                              {c.totalCompletedMinutes} mins)
                            </p>
                            <p className="tc-meta-mono text-[11px] text-[var(--tc-muted)]">
                              {c.periodStart} to {c.periodEnd}
                              {c.revokedAt ? ' · REVOKED' : ''}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void downloadCertificate(c.id)}
                          >
                            <DownloadSimpleIcon
                              className="h-3.5 w-3.5"
                              weight="regular"
                            />
                            <span>Download PDF</span>
                          </Button>
                        </article>
                      ))
                    ) : (
                      <EmptyState
                        icon={CertificateIcon}
                        title="No certificates issued yet"
                        description="Select a date range above to generate a signed PDF certificate of your completed tutoring hours."
                        className="py-5"
                      />
                    )}
                  </div>
                </section>
              )}
            </div>

            <aside className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]">
              <div className="flex items-center gap-3">
                <TactileIcon
                  icon={SlidersHorizontalIcon}
                  accent="neutral"
                  size="md"
                  className="text-[var(--accent-ink)]"
                />
                <div>
                  <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
                    Schedule summary
                  </h2>
                  <p className="text-xs text-[var(--tc-muted)]">
                    Current availability &amp; visibility
                  </p>
                </div>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5">
                  <dt className="text-[var(--tc-muted)]">Timezone</dt>
                  <dd className="tc-meta-mono font-semibold text-[var(--tc-ink)]">
                    Asia/Manila
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5">
                  <dt className="text-[var(--tc-muted)]">Active days</dt>
                  <dd className="tc-meta-mono font-semibold text-[var(--tc-ink)]">
                    {activeDaysCount} / 7
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5">
                  <dt className="text-[var(--tc-muted)]">Date overrides</dt>
                  <dd className="tc-meta-mono font-semibold text-[var(--tc-ink)]">
                    {overrides.length} saved
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5">
                  <dt className="text-[var(--tc-muted)]">Active tracks</dt>
                  <dd className="tc-meta-mono font-semibold text-[var(--tc-ink)]">
                    {settings.subjectIds.length}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5">
                  <dt className="text-[var(--tc-muted)]">Listing status</dt>
                  <dd className="inline-flex items-center gap-1.5 font-semibold text-[var(--tc-ink)]">
                    <span
                      className={
                        settings.accepting
                          ? settings.onlineForInstant
                            ? 'h-1.5 w-1.5 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]'
                            : 'h-1.5 w-1.5 rounded-full bg-[var(--accent)]'
                          : 'h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]'
                      }
                    />
                    <span>
                      {settings.accepting
                        ? settings.onlineForInstant
                          ? 'Instant ready'
                          : 'Scheduled only'
                        : 'Paused'}
                    </span>
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
        </div>
      )}
    </AppShell>
  );
}
