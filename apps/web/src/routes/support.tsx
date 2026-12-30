import {
  ArrowUpRightIcon,
  CaretDownIcon,
  CertificateIcon,
  CheckCircleIcon,
  DownloadSimpleIcon,
  HandHeartIcon,
  QrCodeIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  Booking,
  CertificateItem,
  CertificateVerification,
  IdentityMe,
  SentTipItem,
  SponsorshipInfo,
  TipMethodItem,
  TutorCard,
  TutorPage,
  TutorTipItem,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { AppHeader } from '../components/app-header';
import { Button } from '../components/ui/button';
import { SegmentedTabs } from '../components/ui/segmented-tabs';
import { TactileIcon } from '../components/ui/tactile-icon';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { formatManila, read } from '../lib/marketplace-ui';

export const Route = createFileRoute('/support')({
  validateSearch: (search: Record<string, unknown>): { tutorId?: string } =>
    typeof search.tutorId === 'string' && search.tutorId
      ? { tutorId: search.tutorId }
      : {},
  component: SupportPage,
});

type SupportTab = 'tip' | 'verify' | 'app';

function SupportPage() {
  const { tutorId: initialTutorId } = Route.useSearch();
  const session = authClient.useSession();
  const userId = session.data?.user.id;

  const [me, setMe] = useState<IdentityMe | null>(null);
  const [sponsorship, setSponsorship] = useState<SponsorshipInfo | null>(null);
  const [platformQrUrl, setPlatformQrUrl] = useState<string | null>(null);

  const [tab, setTab] = useState<SupportTab>('tip');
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
  const [receivedTips, setReceivedTips] = useState<TutorTipItem[]>([]);

  const [certificates, setCertificates] = useState<CertificateItem[]>([]);
  const [verifyCode, setVerifyCode] = useState('');
  const [verification, setVerification] =
    useState<CertificateVerification | null>(null);

  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');

  const loadKey = userId ? `${userId}:${revision}` : null;

  useEffect(() => {
    if (!loadKey) {
      setMe(null);
      setSponsorship(null);
      setSentTips([]);
      setReceivedTips([]);
      setCertificates([]);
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
        const isTutor = person.roles.includes('tutor');
        const [received, certs] = isTutor
          ? await Promise.all([
              api.api.safety.tips.received
                .$get()
                .then((r) => read<TutorTipItem[]>(r)),
              api.api.safety.certificates
                .$get()
                .then((r) => read<CertificateItem[]>(r)),
            ])
          : [[], []];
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
        setSentTips(sent);
        setReceivedTips(received);
        setCertificates(certs);
      } catch {
        if (active) setNotice('Could not load support and certificates.');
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

  async function loadTutorMethods(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = tutorLookup.trim();
    if (!id) {
      setManualTutorId(true);
      setNotice('Select a tutor or enter a tutor ID.');
      return;
    }
    try {
      const list = await read<TipMethodItem[]>(
        await api.api.safety.tips.methods[':tutorId'].$get({
          param: { tutorId: id },
        }),
      );
      setMethods(list);
      setNotice(
        list.length ? 'Tip methods loaded.' : 'No active tip methods found.',
      );
    } catch {
      setMethods([]);
      setNotice('Tip methods unavailable.');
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
      setNotice('QR code unavailable.');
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
      sessionId: null,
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
      setNotice('Certificate download unavailable.');
    }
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
      setNotice('Could not verify certificate.');
    }
  }

  async function openPlatformQr() {
    try {
      const res = await read<{ url: string }>(
        await api.api.safety.sponsorship.qr.$get(),
      );
      setPlatformQrUrl(res.url);
    } catch {
      setNotice('Platform QR is not available.');
    }
  }

  const isTutor = Boolean(me?.roles.includes('tutor'));

  return (
    <div className="min-h-screen">
      <AppHeader isTutor={isTutor} />

      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 pb-28 pt-5 sm:px-6 md:py-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
            Tips &amp; Support
          </h1>
          <p className="mt-1 text-sm text-[var(--tc-muted)]">
            Send direct QR Ph tips, verify certificates, or support TechConnect.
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
              to send tips, export certificates, or verify certificate codes.
            </p>
          </div>
        )}

        {userId && (
          <div className="space-y-5">
            <SegmentedTabs
              label="Support sections"
              items={[
                { id: 'tip', label: 'Tip a tutor' },
                { id: 'verify', label: 'Verify certificate' },
                { id: 'app', label: 'Support app' },
              ]}
              value={tab}
              onChange={setTab}
            />

            {tab === 'tip' && (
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
                    <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Tutor
                      <div className="relative">
                        <select
                          aria-label="Choose tutor"
                          value={
                            tutorOptions.some((o) => o.userId === tutorLookup)
                              ? tutorLookup
                              : ''
                          }
                          onChange={(e) => {
                            if (e.target.value) setTutorLookup(e.target.value);
                          }}
                          className="h-10 w-full min-w-0 appearance-none rounded-xl pl-3.5 pr-9 text-sm"
                        >
                          <option value="">Choose a tutor…</option>
                          {tutorOptions.map((o) => (
                            <option key={o.userId} value={o.userId}>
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

                    {manualTutorId ? (
                      <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                        Tutor ID
                        <input
                          value={tutorLookup}
                          onChange={(e) => setTutorLookup(e.target.value)}
                          placeholder="Enter tutor ID"
                          className="h-10 rounded-xl px-3.5 text-sm"
                        />
                      </label>
                    ) : null}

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

                  {isTutor && (
                    <details className="rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-subtle)]/60 p-4">
                      <summary className="cursor-pointer text-xs font-semibold text-[var(--tc-ink)]">
                        Tutor tip settings &amp; received tips
                      </summary>
                      <div className="mt-4 space-y-4">
                        <form onSubmit={addTipMethod} className="grid gap-3">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                              Provider
                              <div className="relative">
                                <select
                                  name="provider"
                                  defaultValue="qr_ph"
                                  className="h-10 w-full appearance-none rounded-xl bg-[var(--tc-surface)] pl-3.5 pr-9 text-sm"
                                >
                                  <option value="qr_ph">
                                    QR Ph (Universal)
                                  </option>
                                  <option value="gcash">GCash</option>
                                  <option value="maya">Maya</option>
                                  <option value="gotyme">GoTyme</option>
                                  <option value="seabank">SeaBank</option>
                                  <option value="bank_transfer">
                                    Bank transfer
                                  </option>
                                  <option value="other">Other</option>
                                </select>
                                <CaretDownIcon
                                  className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tc-faint)]"
                                  weight="bold"
                                />
                              </div>
                            </label>
                            <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                              Display label
                              <input
                                name="displayLabel"
                                required
                                minLength={2}
                                maxLength={80}
                                className="h-10 rounded-xl bg-[var(--tc-surface)] px-3.5 text-sm"
                              />
                            </label>
                          </div>
                          <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                            Account / wallet identifier (encrypted at rest)
                            <input
                              name="accountIdentifier"
                              maxLength={128}
                              className="h-10 rounded-xl bg-[var(--tc-surface)] px-3.5 text-sm"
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
                          <div>
                            <Button type="submit" size="sm">
                              Add tip method
                            </Button>
                          </div>
                        </form>

                        <div className="space-y-2 border-t border-[var(--tc-border)] pt-3">
                          <h3 className="text-xs font-semibold text-[var(--tc-muted)]">
                            Received tips
                          </h3>
                          {receivedTips.map((t) => (
                            <article
                              key={t.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--tc-surface)] p-3.5"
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
                          ))}
                          {receivedTips.length === 0 && (
                            <p className="text-xs text-[var(--tc-muted)]">
                              No received tips recorded yet.
                            </p>
                          )}
                        </div>
                      </div>
                    </details>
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
                    <div className="rounded-2xl border border-dashed border-[var(--tc-dashed)] bg-[var(--tc-subtle)]/50 p-4 text-xs leading-relaxed text-[var(--tc-muted)]">
                      No recorded tips yet. Direct QR Ph tips settle straight
                      with the tutor with no platform escrow.
                    </div>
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
                        Check the authenticity of a peer tutoring hours record.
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

                <aside className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-5 shadow-[var(--tc-shadow)]">
                  <h2 className="text-sm font-semibold text-[var(--tc-ink)]">
                    {isTutor
                      ? 'Tutoring hours certificates (PDF)'
                      : 'Certificate verification'}
                  </h2>
                  {isTutor ? (
                    <div className="space-y-3">
                      <form onSubmit={issueCertificate} className="grid gap-3">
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
                        <Button type="submit" size="sm">
                          Issue PDF certificate
                        </Button>
                      </form>
                      {certificates.map((c) => (
                        <article
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--tc-subtle)] p-3.5"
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
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs leading-relaxed text-[var(--tc-muted)]">
                      Every TechConnect certificate includes completed session
                      counts and verified tutoring minutes calculated on the
                      server for the requested period.
                    </p>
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
