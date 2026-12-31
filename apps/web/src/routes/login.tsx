import { KeyIcon } from '@phosphor-icons/react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { AuthShell } from '../components/auth-shell';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast';
import { authClient } from '../lib/auth';

export const Route = createFileRoute('/login')({ component: LoginPage });

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [fieldError, setFieldError] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!emailPattern.test(trimmed)) {
      setFieldError('Enter a valid campus or account email address.');
      return;
    }
    setFieldError('');
    setBusy(true);
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({
        email: trimmed,
        type: 'sign-in',
      });
      if (result.error) throw new Error('Sign-in failed');
      setEmail(trimmed);
      setStep('otp');
      toast.success('If the address is eligible, a 6-digit code was sent.');
    } catch {
      toast.error('Could not send a verification code right now.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = otp.trim();
    if (!/^\d{6}$/.test(code)) {
      setFieldError('Enter the 6-digit numeric code from your email.');
      return;
    }
    setFieldError('');
    setBusy(true);
    try {
      const result = await authClient.signIn.emailOtp({
        email,
        otp: code,
      });
      if (result.error) throw new Error('Invalid code');
      toast.success('Signed in.');
      void navigate({ to: '/' });
    } catch {
      toast.error('Code could not be verified. Check your code and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function signInGoogle() {
    setBusy(true);
    try {
      const result = await authClient.signIn.social({
        provider: 'google',
        callbackURL: '/',
      });
      if (result.error) throw new Error('Google sign-in failed');
      toast.info('Opening Google sign-in...');
    } catch {
      toast.error('Google sign-in is unavailable in this environment.');
    } finally {
      setBusy(false);
    }
  }

  async function signInPasskey() {
    setBusy(true);
    try {
      const result = await authClient.signIn.passkey();
      if (result.error) throw new Error('Passkey sign-in failed');
      toast.success('Signed in with passkey.');
      void navigate({ to: '/' });
    } catch {
      toast.error('Passkey sign-in could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Log in to TechConnect"
      subtitle="Use your email verification code, campus Google account, or saved passkey."
      footer={
        <>
          New to TechConnect?{' '}
          <Link
            to="/register"
            className="font-semibold text-[var(--accent-ink)] hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      {step === 'email' ? (
        <form onSubmit={sendOtp} noValidate className="grid gap-3.5">
          <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
            Campus or personal email
            <input
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldError) setFieldError('');
              }}
              placeholder="name@slsu.edu.ph"
              aria-invalid={Boolean(fieldError)}
              className="h-10 rounded-xl bg-[var(--tc-subtle)] px-3.5 text-sm text-[var(--tc-ink)]"
            />
          </label>
          {fieldError && (
            <p className="text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
              {fieldError}
            </p>
          )}
          <Button type="submit" disabled={busy} className="w-full">
            Send verification code
          </Button>
        </form>
      ) : (
        <form onSubmit={verifyOtp} noValidate className="grid gap-3.5">
          <div className="rounded-2xl bg-[var(--tc-subtle)] px-3.5 py-2.5 text-xs text-[var(--tc-muted)]">
            Code sent to{' '}
            <span className="font-semibold text-[var(--tc-ink)]">{email}</span>
          </div>
          <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
            6-digit code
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
              aria-invalid={Boolean(fieldError)}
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
              Verify &amp; Log in
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setStep('email');
                setOtp('');
                setFieldError('');
              }}
            >
              Change email
            </Button>
          </div>
        </form>
      )}

      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-[var(--tc-border)]/70" />
        </div>
        <div className="relative flex justify-center text-[11px] uppercase tracking-wider text-[var(--tc-faint)]">
          <span className="bg-[var(--tc-surface)] px-2.5">or continue</span>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void signInGoogle()}
        >
          Google
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void signInPasskey()}
        >
          <KeyIcon className="h-3.5 w-3.5" weight="regular" />
          <span>Passkey</span>
        </Button>
      </div>
    </AuthShell>
  );
}
