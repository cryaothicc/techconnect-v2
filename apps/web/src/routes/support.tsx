import {
  ArrowUpRightIcon,
  CertificateIcon,
  CheckCircleIcon,
  HandHeartIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  CertificateVerification,
  IdentityMe,
  SponsorshipInfo,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { Button } from '../components/ui/button';
import { SegmentedTabs } from '../components/ui/segmented-tabs';
import { TactileIcon } from '../components/ui/tactile-icon';
import { useToast } from '../components/ui/toast';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { read } from '../lib/marketplace-ui';

type SupportTab = 'verify' | 'app';

export const Route = createFileRoute('/support')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: SupportTab } => ({
    ...(search.tab === 'verify' || search.tab === 'app'
      ? { tab: search.tab }
      : {}),
  }),
  component: SupportPage,
});

function SupportPage() {
  const { tab: initialTab } = Route.useSearch();
  const session = authClient.useSession();
  const userId = session.data?.user.id;

  const [me, setMe] = useState<IdentityMe | null>(null);
  const [sponsorship, setSponsorship] = useState<SponsorshipInfo | null>(null);
  const [platformQrUrl, setPlatformQrUrl] = useState<string | null>(null);

  const [tab, setTab] = useState<SupportTab>(initialTab ?? 'verify');
  const [verifyCode, setVerifyCode] = useState('');
  const [verification, setVerification] =
    useState<CertificateVerification | null>(null);

  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!userId) {
      setMe(null);
      setSponsorship(null);
      return;
    }
    let active = true;
    async function load() {
      try {
        const [person, sponsor] = await Promise.all([
          api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
          api.api.safety.sponsorship
            .$get()
            .then((r) => read<SponsorshipInfo>(r)),
        ]);
        if (!active) return;
        setMe(person);
        setSponsorship(sponsor);
      } catch {
        if (active) {
          toastRef.current.error(
            'Could not load support details. Refresh to retry.',
          );
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [userId]);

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

  return (
    <AppShell roles={me?.roles}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
            Support &amp; Certificates
          </h1>
          <p className="mt-1 text-sm text-[var(--tc-muted)]">
            Verify tutoring certificate codes or support TechConnect&apos;s
            campus infrastructure.
          </p>
        </div>
        {isTutor && !me?.roles.includes('admin') && (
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
            to verify certificate codes or view platform sponsorship.
          </p>
        </div>
      )}

      {userId && (
        <div className="space-y-5">
          <SegmentedTabs
            label="Support sections"
            items={[
              { id: 'verify', label: 'Verify certificate' },
              { id: 'app', label: 'Support app' },
            ]}
            value={tab}
            onChange={setTab}
          />

          <div key={tab} className="tc-panel-enter">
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
