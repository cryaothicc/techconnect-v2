import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import type { IdentityPolicy, ProfileUpdate } from '@techconnect/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { AuthShell } from '../components/auth-shell';
import { Button } from '../components/ui/button';
import { SelectMenu } from '../components/ui/select-menu';
import { useToast } from '../components/ui/toast';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { read } from '../lib/marketplace-ui';
import { saveProfilePrefs } from '../lib/profile-prefs';

export const Route = createFileRoute('/register')({ component: RegisterPage });

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const trackPrograms = [
  { value: 'SLSU CIT · Computer Technology', label: 'Computer Technology' },
  {
    value: 'SLSU CIT · Software Development',
    label: 'Software Development',
  },
  { value: 'SLSU CIT · Electronics Technology', label: 'Electronics' },
  { value: 'SLSU CIT · Automotive Technology', label: 'Automotive' },
  { value: 'SLSU CIT · Mechanical Technology', label: 'Mechanical Systems' },
  { value: 'SLSU CIT · Industrial Design', label: 'Industrial Design' },
  { value: 'SLSU CIT · Garments & Fashion', label: 'Garments & Fashion' },
  { value: 'SLSU CIT', label: 'Other SLSU CIT Track' },
] as const;

function RegisterPage() {
  const navigate = useNavigate();
  const toast = useToast();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [program, setProgram] = useState<string>(trackPrograms[0].value);
  const [yearLevel, setYearLevel] = useState<ProfileUpdate['yearLevel']>('2');
  const [roleIntent, setRoleIntent] = useState<'learner' | 'tutor'>('learner');
  const [otp, setOtp] = useState('');
  const [agreedConsent, setAgreedConsent] = useState(false);
  const [policy, setPolicy] = useState<IdentityPolicy | null>(null);
  const [step, setStep] = useState<'details' | 'verify'>('details');
  const [fieldError, setFieldError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api.api.identity.policy
      .$get()
      .then((r) => read<IdentityPolicy>(r))
      .then((rules) => {
        if (active) setPolicy(rules);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = fullName.trim();
    const cleanHandle = username
      .trim()
      .replace(/^@+/, '')
      .replace(/[^a-zA-Z0-9._-]/g, '');
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setFieldError('Enter your full name (at least 2 characters).');
      return;
    }
    if (cleanHandle.length < 2) {
      setFieldError('Choose a @username handle (at least 2 characters).');
      return;
    }
    if (!emailPattern.test(cleanEmail)) {
      setFieldError('Enter a valid SLSU email address.');
      return;
    }
    if (!agreedConsent) {
      setFieldError(
        'Agree to the privacy policy and terms and honor code to continue.',
      );
      return;
    }

    setFieldError('');
    setBusy(true);
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({
        email: cleanEmail,
        type: 'sign-in',
      });
      if (result.error) throw new Error('Could not send verification code');
      setUsername(cleanHandle);
      setEmail(cleanEmail);
      setStep('verify');
      toast.success(
        'Verification code sent. Enter the 6-digit code to finish.',
      );
    } catch {
      toast.error(
        'Could not start registration. Check your email and try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function completeRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = otp.trim();
    if (!/^\d{6}$/.test(code)) {
      setFieldError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    setFieldError('');
    setBusy(true);
    try {
      const signed = await authClient.signIn.emailOtp({
        email,
        otp: code,
      });
      if (signed.error) throw new Error('Verification failed');

      const session = await authClient.getSession();
      const userId = session.data?.user.id;
      if (userId) {
        saveProfilePrefs(userId, {
          username: username.trim().replace(/^@+/, ''),
          avatarDataUrl: null,
        });
        try {
          const activePolicy =
            policy ??
            (await read<IdentityPolicy>(await api.api.identity.policy.$get()));
          await read(
            await api.api.identity.consents.$post({
              json: {
                type: 'privacy_policy',
                version: activePolicy.version,
                accepted: true,
              },
            }),
          );
          await read(
            await api.api.identity.consents.$post({
              json: {
                type: 'terms_and_honor_code',
                version: activePolicy.version,
                accepted: true,
              },
            }),
          );
          await read(
            await api.api.identity.profiles[':id'].$put({
              param: { id: userId },
              json: {
                displayName: fullName.trim(),
                program,
                yearLevel,
                bio: null,
              },
            }),
          );
        } catch {
          // Non-fatal: user can finish verification/profile inside /identity.
        }
      }

      if (roleIntent === 'tutor') {
        toast.success(
          'Account ready. Complete your student verification on Become a Tutor to apply.',
        );
        void navigate({ to: '/become-a-tutor' });
      } else {
        toast.success('Welcome to TechConnect!');
        void navigate({ to: '/' });
      }
    } catch {
      toast.error('Invalid or expired code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Create your TechConnect account"
      subtitle="Join verified SLSU CIT learners and peer tutors."
      maxWidthClass="max-w-lg"
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-[var(--accent-ink)] hover:underline"
          >
            Log in
          </Link>
        </>
      }
    >
      {step === 'details' ? (
        <form onSubmit={requestCode} noValidate className="grid gap-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
              Full name
              <input
                name="fullName"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (fieldError) setFieldError('');
                }}
                placeholder="Juan Dela Cruz"
                className="h-10 rounded-xl bg-[var(--tc-subtle)] px-3.5 text-sm text-[var(--tc-ink)]"
              />
            </label>

            <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
              @username
              <input
                name="username"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (fieldError) setFieldError('');
                }}
                placeholder="juan.cit"
                className="h-10 rounded-xl bg-[var(--tc-subtle)] px-3.5 text-sm text-[var(--tc-ink)]"
              />
            </label>
          </div>

          <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
            SLSU email
            <input
              name="email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldError) setFieldError('');
              }}
              placeholder="name@slsu.edu.ph"
              className="h-10 rounded-xl bg-[var(--tc-subtle)] px-3.5 text-sm text-[var(--tc-ink)]"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <SelectMenu
              label="Program / Track"
              value={program}
              onValueChange={setProgram}
              options={trackPrograms}
            />
            <SelectMenu
              label="Year level"
              value={yearLevel}
              onValueChange={(next) =>
                setYearLevel(next as ProfileUpdate['yearLevel'])
              }
              options={[
                { value: '1', label: 'Year 1' },
                { value: '2', label: 'Year 2' },
                { value: '3', label: 'Year 3' },
                { value: '4', label: 'Year 4' },
                { value: 'alumni', label: 'Alumni' },
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--tc-muted)]">
              Account intent
            </span>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--tc-subtle)] p-1">
              {(
                [
                  { id: 'learner', label: 'Learner' },
                  { id: 'tutor', label: 'Apply as Tutor' },
                ] as const
              ).map((option) => {
                const active = roleIntent === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setRoleIntent(option.id)}
                    className={
                      active
                        ? 'h-9 rounded-xl bg-[var(--tc-surface)] text-xs font-semibold text-[var(--tc-ink)] shadow-sm transition-all duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)]'
                        : 'h-9 rounded-xl text-xs font-medium text-[var(--tc-muted)] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:text-[var(--tc-ink)]'
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-start gap-2.5 pt-1 text-xs text-[var(--tc-muted)]">
            <input
              type="checkbox"
              checked={agreedConsent}
              onChange={(e) => {
                setAgreedConsent(e.target.checked);
                if (fieldError) setFieldError('');
              }}
              required
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--tc-border)] accent-[var(--accent)]"
            />
            <span className="leading-relaxed">
              I agree to the{' '}
              <a
                href={policy?.privacyUrl ?? '/privacy'}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[var(--accent-ink)] underline"
              >
                privacy policy
              </a>{' '}
              and{' '}
              <a
                href={policy?.termsUrl ?? '/terms'}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[var(--accent-ink)] underline"
              >
                terms and honor code
              </a>
              .
            </span>
          </label>

          {fieldError && (
            <p className="text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
              {fieldError}
            </p>
          )}

          <Button
            type="submit"
            disabled={busy || !agreedConsent}
            className="w-full"
          >
            Continue with email verification
          </Button>
        </form>
      ) : (
        <form
          onSubmit={completeRegistration}
          noValidate
          className="grid gap-3.5"
        >
          <div className="rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5 text-xs text-[var(--tc-muted)]">
            Verify{' '}
            <span className="font-semibold text-[var(--tc-ink)]">{email}</span>{' '}
            to finish creating{' '}
            <span className="font-semibold text-[var(--tc-ink)]">
              @{username}
            </span>
            .
          </div>

          <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
            6-digit verification code
            <input
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value);
                if (fieldError) setFieldError('');
              }}
              placeholder="000000"
              className="tc-meta-mono h-10 rounded-xl bg-[var(--tc-subtle)] px-3.5 text-sm tracking-widest text-[var(--tc-ink)]"
            />
          </label>

          {fieldError && (
            <p className="text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
              {fieldError}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy} className="flex-1">
              Create account
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setStep('details');
                setOtp('');
                setFieldError('');
              }}
            >
              Edit details
            </Button>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
