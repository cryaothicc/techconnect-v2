import {
  ArrowUpRightIcon,
  CertificateIcon,
  CheckCircleIcon,
  HandHeartIcon,
  QrCodeIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  Booking,
  CertificateVerification,
  IdentityMe,
  SentTipItem,
  SponsorshipInfo,
  TipMethodItem,
  TutorCard,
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
import { read } from '../lib/marketplace-ui';

type SupportTab = 'tip' | 'verify' | 'app';

export const Route = createFileRoute('/support')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { tutorId?: string; sessionId?: string; tab?: SupportTab } => ({
    ...(typeof search.tutorId === 'string' && search.tutorId
      ? { tutorId: search.tutorId }
      : {}),
    ...(typeof search.sessionId === 'string' && search.sessionId
      ? { sessionId: search.sessionId }
      : {}),
    ...(search.tab === 'tip' || search.tab === 'verify' || search.tab === 'app'
      ? { tab: search.tab }
      : {}),
  }),
  component: SupportPage,
});

function SupportPage() {
  const {
    tutorId: initialTutorId,
    sessionId: initialSessionId,
    tab: initialTab,
  } = Route.useSearch();
  const session = authClient.useSession();
  const userId = session.data?.user.id;

  const [me, setMe] = useState<IdentityMe | null>(null);
  const [sponsorship, setSponsorship] = useState<SponsorshipInfo | null>(null);
  const [platformQrUrl, setPlatformQrUrl] = useState<string | null>(null);

  const [tab, setTab] = useState<SupportTab>(initialTab ?? 'tip');
  const [manualTutorId, setManualTutorId] = useState(Boolean(initialTutorId));
  const [tutorOptions, setTutorOptions] = useState<
    { userId: string; label: string }[]
  >([]);
  const [tutorLookup, setTutorLookup] = useState(initialTutorId ?? '');
  const [methods, setMethods] = useState<TipMethodItem[]>([]);
  const [tipModalMethod, setTipModalMethod] = useState<TipMethodItem | null>(
    null,
  );
  const [tipQrUrl, setTipQrUrl] = useState<string | null>(null);
  const [sentTips, setSentTips] = useState<SentTipItem[]>([]);

  const [verifyCode, setVerifyCode] = useState('');
  const [verification, setVerification] =
    useState<CertificateVerification | null>(null);

  const [revision, setRevision] = useState(0);
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const loadKey = userId ? `${userId}:${revision}` : null;

  useEffect(() => {
    if (!loadKey) {
      setMe(null);
      setSponsorship(null);
      setSentTips([]);
      setTutorOptions([]);
      return;
    }
    let active = true;
    async function load() {
      try {
        const [person, sponsor, sent, tutorPage, bookingList] =
          await Promise.all([
            api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
            api.api.safety.sponsorship
              .$get()
              .then((r) => read<SponsorshipInfo>(r)),
            api.api.safety.tips.sent.$get().then((r) => read<SentTipItem[]>(r)),
            api.api.marketplace.tutors
              .$get({ query: { page: '1', favoritesOnly: 'false' } })
              .then((r) => read<TutorPage>(r))
              .catch((): TutorPage => ({ items: [], page: 1, hasMore: false })),
            api.api.marketplace.bookings
              .$get()
              .then((r) => read<Booking[]>(r))
              .catch((): Booking[] => []),
          ]);
        if (!active) return;
        const optionsMap = new Map<string, string>();
        for (const t of (Array.isArray(tutorPage?.items)
          ? tutorPage.items
          : []) as TutorCard[]) {
          const subjectsText = Array.isArray(t.subjects)
            ? t.subjects.map((s) => s.name).join(', ')
            : '';
          optionsMap.set(
            t.userId,
            subjectsText ? `${t.displayName} (${subjectsText})` : t.displayName,
          );
        }
        for (const b of Array.isArray(bookingList) ? bookingList : []) {
          if (b.tutorId !== person.userId && !optionsMap.has(b.tutorId)) {
            optionsMap.set(b.tutorId, `Session tutor — ${b.topicTitle}`);
          }
        }
        setTutorOptions(
          Array.from(optionsMap.entries()).map(([id, label]) => ({
            userId: id,
            label,
          })),
        );
        setMe(person);
        setSponsorship(sponsor);
        setSentTips(Array.isArray(sent) ? sent : []);
      } catch {
        if (active) {
          toastRef.current.error(
            'Could not load tips and sponsorship settings. Refresh to retry.',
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

  async function loadTutorMethods(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = tutorLookup.trim();
    if (!id) {
      setManualTutorId(true);
      toast.warning('Select a tutor or enter a tutor ID.');
      return;
    }
    try {
      const list = await read<TipMethodItem[]>(
        await api.api.safety.tips.methods[':tutorId'].$get({
          param: { tutorId: id },
        }),
      );
      setMethods(list);
      if (list.length) toast.info('Tip methods loaded.');
      else toast.warning('No active tip methods found for this tutor.');
    } catch {
      setMethods([]);
      toast.error('Tip methods unavailable.');
    }
  }

  async function openTipModal(method: TipMethodItem) {
    setTipModalMethod(method);
    setTipQrUrl(null);
    if (!method.hasQr) return;
    try {
      const res = await read<{ url: string }>(
        await api.api.safety.tips.methods[':tutorId'][':methodId'].qr.$post({
          param: { tutorId: method.tutorId, methodId: method.id },
        }),
      );
      setTipQrUrl(res.url);
    } catch {
      toast.warning('QR code unavailable.');
    }
  }

  async function sendTip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tipModalMethod) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const proof = data.get('proof');
    const payload = {
      tutorId: tipModalMethod.tutorId,
      sessionId: initialSessionId ?? null,
      tipMethodId: tipModalMethod.id,
      isAnonymous: data.get('anonymous') === 'on',
      amount: Number(data.get('amount')),
      referenceCode: String(data.get('referenceCode') ?? '').trim() || null,
    };
    await run(async () => {
      await read(
        await api.api.safety.tips.$post({
          form: {
            payload: JSON.stringify(payload),
            ...(proof instanceof File && proof.size > 0 ? { proof } : {}),
          },
        }),
      );
      form.reset();
      setTipModalMethod(null);
      setTipQrUrl(null);
    }, 'Tip recorded directly for the tutor (no platform escrow).');
  }

  async function verifyCertificate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = verifyCode.trim();
    if (!code) return;
    try {
      const res = await read<CertificateVerification>(
        await api.api.safety.certificates.verify[':code'].$get({
          param: { code },
        }),
      );
      setVerification(res);
    } catch {
      toast.error('Could not verify certificate.');
    }
  }

  async function openPlatformQr() {
    try {
      const res = await read<{ url: string }>(
        await api.api.safety.sponsorship.qr.$get(),
      );
      setPlatformQrUrl(res.url);
    } catch {
      toast.warning('Platform QR is not available.');
    }
  }

  const isTutor = Boolean(me?.roles.includes('tutor'));

  const isAdmin = Boolean(me?.roles.includes('admin'));
  const activeTab: SupportTab = isAdmin && tab === 'tip' ? 'app' : tab;

  return (
    <AppShell roles={me?.roles}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
            Tips &amp; Support
          </h1>
          <p className="mt-1 text-sm text-[var(--tc-muted)]">
            Send direct QR Ph tips after completed sessions, look up public
            certificates, or support TechConnect.
          </p>
        </div>
        {isTutor && (
          <Link
            to="/availability"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--tc-surface)] px-4 text-xs font-semibold text-[var(--accent-ink)] shadow-[var(--tc-shadow)] transition-colors hover:bg-[var(--accent-soft)]"
          >
            <span>Manage tutor QR Ph &amp; certificates</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5" weight="bold" />
          </Link>
        )}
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
            to send tips or verify certificate codes.
          </p>
        </div>
      )}

      {userId && (
        <div className="space-y-5">
          <SegmentedTabs
            label="Support sections"
            items={[
              ...(!isAdmin ? [{ id: 'tip' as const, label: 'Tip a tutor' }] : []),
              { id: 'verify', label: 'Verify certificate' },
              { id: 'app', label: 'Support app' },
            ]}
            value={activeTab}
            onChange={setTab}
          />

          <div key={activeTab} className="tc-panel-enter">
            {activeTab === 'tip' && !isAdmin && (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
                <section
                  className="space-y-5 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6"
                  aria-label="Tip a tutor"
                >
                  <div className="flex items-center gap-3">
                    <TactileIcon
                      icon={QrCodeIcon}
                      accent="neutral"
                      size="md"
                      className="text-[var(--accent-ink)]"
                    />
                    <div>
                      <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                        Tip a tutor
                      </h2>
                      <p className="text-xs text-[var(--tc-muted)]">
                        Direct Universal QR Ph tips go straight to your tutor.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={loadTutorMethods} className="grid gap-3.5">
                    <SelectMenu
                      label="Tutor"
                      ariaLabel="Choose tutor"
                      placeholder="Choose a tutor…"
                      value={
                        tutorOptions.some((o) => o.userId === tutorLookup)
                          ? tutorLookup
                          : ''
                      }
                      onValueChange={(next) => {
                        if (next) setTutorLookup(next);
                      }}
                      options={[
                        { value: '', label: 'Choose a tutor…' },
                        ...tutorOptions.map((o) => ({
                          value: o.userId,
                          label: o.label,
                        })),
                      ]}
                    />

                    <div
                      className="tc-collapse"
                      data-open={manualTutorId ? 'true' : 'false'}
                    >
                      <div className="tc-collapse-inner">
                        <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                          Tutor ID
                          <input
                            value={tutorLookup}
                            onChange={(e) => setTutorLookup(e.target.value)}
                            placeholder="Enter tutor ID"
                            className="h-10 rounded-xl px-3.5 text-sm"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setManualTutorId((v) => !v)}
                        className="text-xs font-medium text-[var(--accent-ink)] underline-offset-4 hover:underline"
                      >
                        {manualTutorId
                          ? 'Hide manual tutor ID'
                          : 'Enter tutor ID manually'}
                      </button>
                      <Button type="submit">Load tip methods</Button>
                    </div>
                  </form>

                  {methods.length > 0 && (
                    <div className="space-y-2.5 border-t border-[var(--tc-border)] pt-4">
                      {methods.map((m) => (
                        <article
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--tc-subtle)] p-4"
                        >
                          <p className="text-sm font-semibold text-[var(--tc-ink)]">
                            {m.displayLabel} ({m.provider})
                            {m.isPrimary ? ' · Primary' : ''}
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void openTipModal(m)}
                          >
                            Open tip QR modal
                          </Button>
                        </article>
                      ))}
                    </div>
                  )}

                  {tipModalMethod && (
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label="Tutor tip modal"
                      className="space-y-4 rounded-2xl border border-[var(--accent)]/30 bg-[var(--tc-subtle)] p-5"
                    >
                      <h3 className="text-base font-semibold text-[var(--tc-ink)]">
                        Tip via {tipModalMethod.displayLabel} (
                        {tipModalMethod.provider})
                      </h3>
                      {tipQrUrl && (
                        <img
                          src={tipQrUrl}
                          alt="Tutor QR Ph"
                          className="max-h-56 rounded-2xl border border-[var(--tc-border)] bg-white p-2"
                        />
                      )}
                      <form onSubmit={sendTip} className="grid gap-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                            Amount (PHP)
                            <input
                              name="amount"
                              type="number"
                              step="0.01"
                              min="1"
                              max="100000"
                              required
                              className="tc-meta-mono h-10 rounded-xl bg-[var(--tc-surface)] px-3.5 text-sm"
                            />
                          </label>
                          <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                            Reference code (optional)
                            <input
                              name="referenceCode"
                              maxLength={80}
                              className="h-10 rounded-xl bg-[var(--tc-surface)] px-3.5 text-sm"
                            />
                          </label>
                        </div>
                        <label className="flex items-center gap-2 text-xs font-medium text-[var(--tc-ink)]">
                          <input
                            type="checkbox"
                            name="anonymous"
                            className="accent-[var(--accent)]"
                          />
                          <span>
                            Send anonymously (hides your identity from the
                            tutor)
                          </span>
                        </label>
                        <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                          Optional receipt (PNG/JPEG/PDF)
                          <input
                            type="file"
                            name="proof"
                            accept="application/pdf,image/png,image/jpeg"
                          />
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" size="sm">
                            Record tip
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setTipModalMethod(null);
                              setTipQrUrl(null);
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    </div>
                  )}
                </section>

                <aside className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]">
                  <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
                    Your recorded tips
                  </h2>
                  {sentTips.length > 0 ? (
                    <div className="space-y-2">
                      {sentTips.map((t) => (
                        <p
                          key={t.id}
                          className="rounded-2xl bg-[var(--tc-subtle)] px-4 py-2.5 text-xs text-[var(--tc-ink)]"
                        >
                          {t.tutorDisplayName} ·{' '}
                          <span className="tc-meta-mono font-semibold">
                            PHP {t.amount.toFixed(2)}
                          </span>{' '}
                          · {t.status}
                          {t.isAnonymous ? ' (Anonymous)' : ''}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={QrCodeIcon}
                      title="No recorded tips yet"
                      description="Direct QR Ph tips settle straight with the tutor with zero platform escrow."
                      action={
                        <Link
                          to="/bookings"
                          className="inline-flex h-8 items-center rounded-full bg-[var(--accent)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                        >
                          View completed sessions
                        </Link>
                      }
                      className="py-5"
                    />
                  )}
                </aside>
              </div>
            )}

            {tab === 'verify' && (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
                <section
                  className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6"
                  aria-label="Verify certificate"
                >
                  <div className="flex items-center gap-3">
                    <TactileIcon
                      icon={CertificateIcon}
                      accent="neutral"
                      size="md"
                      className="text-[var(--accent-ink)]"
                    />
                    <div>
                      <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                        Verify Tutoring Certificate
                      </h2>
                      <p className="text-xs text-[var(--tc-muted)]">
                        Public certificate lookup for verified peer tutoring
                        hours.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={verifyCertificate} className="grid gap-3">
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Certificate code
                      <input
                        value={verifyCode}
                        onChange={(e) => setVerifyCode(e.target.value)}
                        placeholder="TC-2026-XXXXXXXX"
                        required
                        className="tc-meta-mono h-10 rounded-xl px-3.5 text-sm"
                      />
                    </label>
                    <div className="flex justify-end">
                      <Button type="submit">Verify code</Button>
                    </div>
                  </form>

                  {verification && (
                    <div className="rounded-2xl bg-[var(--tc-subtle)] p-4 text-xs leading-relaxed text-[var(--tc-ink)]">
                      {verification.status === 'not_found' ? (
                        <p>Certificate not found.</p>
                      ) : (
                        <p className="flex items-start gap-2">
                          <CheckCircleIcon
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A] dark:text-[#4ADE80]"
                            weight="fill"
                          />
                          <span>
                            Status:{' '}
                            <strong>{verification.status.toUpperCase()}</strong>{' '}
                            · {verification.tutorDisplayName} ·{' '}
                            {verification.totalCompletedSessions} sessions (
                            {verification.totalCompletedMinutes} mins) ·{' '}
                            {verification.periodStart} to{' '}
                            {verification.periodEnd}
                          </span>
                        </p>
                      )}
                    </div>
                  )}
                </section>

                <aside className="space-y-3 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]">
                  <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
                    Tutor certificate issuance
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--tc-muted)]">
                    Every TechConnect certificate includes completed session
                    counts and server-calculated minutes. Tutors can issue and
                    download PDFs inside Tutor settings.
                  </p>
                  {isTutor && (
                    <Link
                      to="/availability"
                      className="inline-flex h-9 items-center rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                    >
                      Open Tutor settings
                    </Link>
                  )}
                </aside>
              </div>
            )}

            {tab === 'app' && (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
                <section
                  className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)] sm:p-6"
                  aria-label="Platform sponsorship"
                >
                  <div className="flex items-center gap-3">
                    <TactileIcon
                      icon={HandHeartIcon}
                      accent="neutral"
                      size="md"
                      className="text-[var(--accent-ink)]"
                    />
                    <div>
                      <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                        Support TechConnect
                      </h2>
                      <p className="text-xs text-[var(--tc-muted)]">
                        Optional developer sponsorship via external links.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {sponsorship?.kofiUrl && (
                      <a
                        href={sponsorship.kofiUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 items-center justify-between rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-4 text-xs font-semibold text-[var(--tc-ink)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                      >
                        <span>Support on Ko-fi</span>
                        <ArrowUpRightIcon
                          className="h-3.5 w-3.5"
                          weight="bold"
                        />
                      </a>
                    )}
                    {sponsorship?.githubSponsorsUrl && (
                      <a
                        href={sponsorship.githubSponsorsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 items-center justify-between rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-4 text-xs font-semibold text-[var(--tc-ink)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                      >
                        <span>GitHub Sponsors</span>
                        <ArrowUpRightIcon
                          className="h-3.5 w-3.5"
                          weight="bold"
                        />
                      </a>
                    )}
                    {sponsorship?.platformQrEnabled && (
                      <Button
                        type="button"
                        variant="outline"
                        className="sm:col-span-2"
                        onClick={() => void openPlatformQr()}
                      >
                        Show Platform QR Ph
                      </Button>
                    )}
                  </div>

                  {platformQrUrl && (
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label="Platform QR Ph modal"
                      className="space-y-3 rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-subtle)] p-4"
                    >
                      <p className="text-xs font-semibold text-[var(--tc-ink)]">
                        Platform QR Ph (direct support)
                      </p>
                      <img
                        src={platformQrUrl}
                        alt="Platform QR Ph"
                        className="max-h-56 rounded-2xl border border-[var(--tc-border)] bg-white p-2"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setPlatformQrUrl(null)}
                      >
                        Close Platform QR
                      </Button>
                    </div>
                  )}
                </section>

                <aside className="space-y-3 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]">
                  <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
                    Direct &amp; transparent
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--tc-muted)]">
                    Peer tutoring on TechConnect stays free for CIT learners.
                    Voluntary sponsorship helps cover infrastructure without
                    adding commissions or escrow fees to tutor tips.
                  </p>
                </aside>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
