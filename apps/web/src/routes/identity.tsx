import { createFileRoute, Link } from '@tanstack/react-router';
import type {
  IdentityMe,
  IdentityPolicy,
  ProfileUpdate,
  ReviewDetail,
  ReviewSummary,
  VerificationSummary,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { BrandMark } from '../components/ui/brand-mark';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';

export const Route = createFileRoute('/identity')({ component: IdentityPage });

async function read<T>(response: {
  ok: boolean;
  json(): Promise<unknown>;
}): Promise<T> {
  if (!response.ok) throw new Error('Request failed');
  return (await response.json()) as T;
}
function formData(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}

function IdentityPage() {
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const session = authClient.useSession();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [policy, setPolicy] = useState<IdentityPolicy | null>(null);
  const [verification, setVerification] = useState<VerificationSummary | null>(
    null,
  );
  const [pending, setPending] = useState<ReviewSummary[]>([]);
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const userId = session.data?.user.id;
  const loadKey = userId ? `${userId}:${revision}` : null;

  useEffect(() => {
    let active = true;
    if (!loadKey) {
      setMe(null);
      setPolicy(null);
      setVerification(null);
      setPending([]);
      setDetail(null);
      return;
    }
    async function load() {
      try {
        const [person, rules, proof] = await Promise.all([
          api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
          api.api.identity.policy.$get().then((r) => read<IdentityPolicy>(r)),
          api.api.identity.verification
            .$get()
            .then((r) => read<VerificationSummary | null>(r)),
        ]);
        const queue = person.roles.includes('admin')
          ? await read<ReviewSummary[]>(
              await api.api.identity.admin.verifications.$get(),
            )
          : [];
        if (active) {
          setMe(person);
          setPolicy(rules);
          setVerification(proof);
          setPending(queue);
        }
      } catch {
        if (active)
          toastRef.current.error(
            'Identity information is unavailable. Please try again.',
          );
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [loadKey]);

  async function run(action: () => Promise<void>, message = 'Saved.') {
    setBusy(true);
    try {
      await action();
      toast.success(message);
      refresh((n) => n + 1);
    } catch {
      toast.error(
        'The request could not be completed. Check your details and try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function consent(
    type: 'privacy_policy' | 'terms_and_honor_code',
    accepted: boolean,
  ) {
    if (!policy) throw new Error('Policy unavailable');
    await read(
      await api.api.identity.consents.$post({
        json: { type, version: policy.version, accepted },
      }),
    );
  }
  function sendOtp(event: FormEvent<HTMLFormElement>) {
    const data = formData(event);
    const address = String(data.get('email') ?? '').trim();
    void run(async () => {
      const result = await authClient.emailOtp.sendVerificationOtp({
        email: address,
        type: 'sign-in',
      });
      if (result.error) throw new Error('Sign-in failed');
      setEmail(address);
      setSent(true);
    }, 'If the address is eligible, a code has been sent.');
  }
  function signInOtp(event: FormEvent<HTMLFormElement>) {
    const data = formData(event);
    void run(async () => {
      const result = await authClient.signIn.emailOtp({
        email,
        otp: String(data.get('otp') ?? ''),
      });
      if (result.error) throw new Error('Sign-in failed');
      setSent(false);
    }, 'Signed in.');
  }
  function saveProfile(event: FormEvent<HTMLFormElement>) {
    const data = formData(event);
    if (!me) return;
    const json: ProfileUpdate = {
      displayName: String(data.get('displayName') ?? ''),
      program: String(data.get('program') ?? ''),
      yearLevel: String(data.get('yearLevel')) as ProfileUpdate['yearLevel'],
      bio: String(data.get('bio') ?? '').trim() || null,
    };
    void run(async () => {
      await read(
        await api.api.identity.profiles[':id'].$put({
          param: { id: me.userId },
          json,
        }),
      );
    });
  }
  function submitProof(event: FormEvent<HTMLFormElement>) {
    const data = formData(event);
    const proof = data.get('proof');
    if (!(proof instanceof File)) return;
    const form = event.currentTarget;
    void run(async () => {
      await read(
        await api.api.identity.verification.$post({
          form: { studentId: String(data.get('studentId') ?? ''), proof },
        }),
      );
      form.reset();
    }, 'Verification submitted for review.');
  }
  function blockUser(event: FormEvent<HTMLFormElement>) {
    const data = formData(event);
    const id = String(data.get('userId') ?? '').trim();
    const unblock =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ===
      'unblock';
    void run(
      async () => {
        const route = api.api.identity.blocks[':id'];
        await read(
          unblock
            ? await route.$delete({ param: { id } })
            : await route.$put({ param: { id } }),
        );
      },
      unblock ? 'User unblocked.' : 'User blocked.',
    );
  }
  function viewReview(id: string) {
    void run(
      async () =>
        setDetail(
          await read<ReviewDetail>(
            await api.api.identity.admin.verifications[':id'].$get({
              param: { id },
            }),
          ),
        ),
      'Review loaded.',
    );
  }
  function review(decision: 'approved' | 'rejected') {
    if (!detail) return;
    void run(async () => {
      await read(
        await api.api.identity.admin.verifications[':id'].review.$post({
          param: { id: detail.id },
          json: { decision },
        }),
      );
      setDetail({ ...detail, status: decision });
    }, 'Review recorded.');
  }

  return (
    <AppShell roles={me?.roles}>
      <div className="w-full max-w-4xl space-y-6">
        <header className="flex items-center gap-3.5">
          <BrandMark className="h-9 w-9" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
              Identity and profile
            </h1>
            <p className="mt-0.5 text-sm text-[var(--tc-muted)]">
              Manage your TechConnect account, consent settings, and CIT student
              verification.
            </p>
          </div>
        </header>
        {session.isPending ? (
          <p className="text-sm text-[var(--tc-muted)]">Loading session...</p>
        ) : !userId ? (
          <section className="space-y-4 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
            <div className="flex items-center gap-3">
              <BrandMark className="h-8 w-8" />
              <h2 className="text-xl font-semibold text-[var(--tc-ink)]">
                Sign in
              </h2>
            </div>
            {!sent ? (
              <form
                onSubmit={sendOtp}
                className="flex flex-wrap items-end gap-3"
              >
                <label className="grid min-w-[220px] flex-1 gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  Email
                  <input
                    name="email"
                    type="email"
                    required
                    className="h-10 rounded-xl px-3.5 text-sm"
                  />
                </label>
                <Button disabled={busy}>Send code</Button>
              </form>
            ) : (
              <form
                onSubmit={signInOtp}
                className="flex flex-wrap items-end gap-3"
              >
                <label className="grid min-w-[200px] flex-1 gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  Code for {email}
                  <input
                    name="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    minLength={6}
                    maxLength={6}
                    required
                    className="h-10 rounded-xl px-3.5 text-sm"
                  />
                </label>
                <Button disabled={busy}>Sign in</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSent(false)}
                >
                  Change email
                </Button>
              </form>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                to="/login"
                className="inline-flex h-10 items-center rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                Open clean Log in page
              </Link>
              <Link
                to="/register"
                className="inline-flex h-10 items-center rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-4 text-xs font-semibold text-[var(--tc-ink)] transition-colors hover:bg-[var(--tc-subtle)]"
              >
                Register new account
              </Link>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const result = await authClient.signIn.social({
                      provider: 'google',
                      callbackURL: '/identity',
                    });
                    if (result.error) throw new Error('Sign-in failed');
                  }, 'Opening Google sign-in.')
                }
              >
                Continue with Google
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const result = await authClient.signIn.passkey();
                    if (result.error) throw new Error('Sign-in failed');
                  }, 'Signed in.')
                }
              >
                Sign in with passkey
              </Button>
            </div>
          </section>
        ) : (
          <section className="space-y-6">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const result = await authClient.passkey.addPasskey();
                    if (result.error)
                      throw new Error('Passkey registration failed');
                  }, 'Passkey registered.')
                }
              >
                Add passkey
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const result = await authClient.signOut();
                    if (result.error) throw new Error('Sign-out failed');
                  }, 'Signed out.')
                }
              >
                Sign out
              </Button>
            </div>
            {policy && (
              <section className="space-y-3 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
                <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
                  Consent
                </h2>
                <p className="text-sm text-[var(--tc-muted)]">
                  Read the{' '}
                  <a
                    className="font-medium text-[var(--accent-ink)] underline"
                    href={policy.privacyUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    privacy policy
                  </a>{' '}
                  and{' '}
                  <a
                    className="font-medium text-[var(--accent-ink)] underline"
                    href={policy.termsUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    terms and honor code
                  </a>
                  .
                </p>
                <form
                  onSubmit={(event) => {
                    const data = formData(event);
                    if (data.get('accept'))
                      void run(async () => {
                        await consent('privacy_policy', true);
                        await consent('terms_and_honor_code', true);
                      }, 'Consent recorded.');
                  }}
                  className="flex flex-wrap items-center gap-3"
                >
                  <label className="flex items-center gap-2 text-xs text-[var(--tc-ink)]">
                    <input
                      type="checkbox"
                      name="accept"
                      required
                      className="accent-[var(--accent)]"
                    />{' '}
                    I agree to both documents
                  </label>
                  <Button size="sm" disabled={busy}>
                    Record consent
                  </Button>
                </form>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => consent('privacy_policy', false),
                      'Privacy consent withdrawn.',
                    )
                  }
                >
                  Withdraw privacy consent
                </Button>
              </section>
            )}
            {me && (
              <section className="space-y-3 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
                <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
                  Profile
                </h2>
                <p className="text-xs text-[var(--tc-muted)]">
                  Your bio is private. Other members can see your display name,
                  program and year.
                </p>
                <form
                  key={me.userId + JSON.stringify(me.profile)}
                  onSubmit={saveProfile}
                  className="grid gap-3"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Display name
                      <input
                        className="h-10 rounded-xl px-3.5 text-sm"
                        name="displayName"
                        defaultValue={me.profile?.displayName ?? ''}
                        minLength={2}
                        maxLength={80}
                        required
                      />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Program
                      <input
                        className="h-10 rounded-xl px-3.5 text-sm"
                        name="program"
                        defaultValue={me.profile?.program ?? ''}
                        minLength={2}
                        maxLength={80}
                        required
                      />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                      Year
                      <select
                        className="h-10 rounded-xl px-3.5 text-sm"
                        name="yearLevel"
                        defaultValue={me.profile?.yearLevel ?? '1'}
                      >
                        {['1', '2', '3', '4', 'alumni'].map((year) => (
                          <option key={year} value={year}>
                            {year}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                    Bio
                    <textarea
                      className="rounded-2xl px-3.5 py-2.5 text-sm"
                      name="bio"
                      rows={3}
                      defaultValue={me.profile?.bio ?? ''}
                      maxLength={500}
                    />
                  </label>
                  <div>
                    <Button disabled={busy}>Save profile</Button>
                  </div>
                </form>
              </section>
            )}
            <section className="space-y-3 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
              <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
                Student verification
              </h2>
              {verification && !verification.canResubmit ? (
                <p className="text-sm text-[var(--tc-muted)]">
                  Status: {verification.status}
                </p>
              ) : (
                <form onSubmit={submitProof} className="grid gap-3">
                  <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                    Student ID
                    <input
                      className="h-10 rounded-xl px-3.5 text-sm"
                      name="studentId"
                      autoComplete="off"
                      minLength={4}
                      maxLength={128}
                      required
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                    Private proof
                    <input
                      name="proof"
                      type="file"
                      accept="application/pdf,image/png,image/jpeg"
                      required
                    />
                  </label>
                  <div>
                    <Button disabled={busy}>Submit for review</Button>
                  </div>
                </form>
              )}
            </section>
            <section className="space-y-3 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
              <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
                User blocks
              </h2>
              <form
                onSubmit={blockUser}
                className="flex flex-wrap items-end gap-3"
              >
                <label className="grid min-w-[220px] flex-1 gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  User ID
                  <input
                    name="userId"
                    className="h-10 rounded-xl px-3.5 text-sm"
                    required
                  />
                </label>
                <Button disabled={busy} value="block">
                  Block
                </Button>
                <Button disabled={busy} value="unblock" variant="outline">
                  Unblock
                </Button>
              </form>
            </section>
            {me?.roles.includes('admin') && (
              <section className="space-y-3 rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
                <h2 className="text-lg font-semibold text-[var(--tc-ink)]">
                  Verification review
                </h2>
                <div className="flex flex-wrap gap-2">
                  {pending.map((item) => (
                    <Button
                      key={item.id}
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => viewReview(item.id)}
                    >
                      {item.userId}
                    </Button>
                  ))}
                </div>
                {detail && (
                  <div className="space-y-2 rounded-2xl bg-[var(--tc-subtle)] p-4">
                    <p className="text-sm text-[var(--tc-ink)]">
                      Student ID: {detail.studentId}
                    </p>
                    {detail.proofUrl && (
                      <a
                        className="text-xs font-medium text-[var(--accent-ink)] underline"
                        href={detail.proofUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open private proof
                      </a>
                    )}
                    {detail.status === 'pending' ? (
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => review('approved')}
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => review('rejected')}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await read(
                              await api.api.identity.admin.verifications[
                                ':id'
                              ].purge.$post({ param: { id: detail.id } }),
                            );
                            setDetail(null);
                          }, 'Proof purged.')
                        }
                      >
                        Purge proof
                      </Button>
                    )}
                  </div>
                )}
              </section>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
