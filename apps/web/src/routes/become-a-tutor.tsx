import {
  CheckCircleIcon,
  ClockIcon,
  LockSimpleIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import type {
  IdentityMe,
  Subject,
  VerificationSummary,
} from '@techconnect/contracts';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { Button } from '../components/ui/button';
import { Skeleton, SkeletonCard } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { read } from '../lib/marketplace-ui';

export const Route = createFileRoute('/become-a-tutor')({
  component: BecomeATutorPage,
});

const dayOptions = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const;

function BecomeATutorPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const session = authClient.useSession();
  const userId = session.data?.user.id;

  const [me, setMe] = useState<IdentityMe | null>(null);
  const [verification, setVerification] = useState<VerificationSummary | null>(
    null,
  );
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [pitch, setPitch] = useState('');
  const [selectedDays, setSelectedDays] = useState<string[]>(['Mon', 'Wed']);
  const [availabilityNote, setAvailabilityNote] = useState('');
  const [proofFileName, setProofFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  const loadKey = userId ? `${userId}:${revision}` : null;

  useEffect(() => {
    let active = true;
    if (!loadKey) {
      setMe(null);
      setVerification(null);
      setSubjects([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    async function load() {
      try {
        const [person, proof, subjectList] = await Promise.all([
          api.api.identity.me.$get().then((r) => read<IdentityMe>(r)),
          api.api.identity.verification
            .$get()
            .then((r) => read<VerificationSummary | null>(r)),
          api.api.marketplace.subjects
            .$get()
            .then((r) => read<Subject[]>(r))
            .catch(() => [] as Subject[]),
        ]);
        if (!active) return;
        setMe(person);
        setVerification(proof);
        setSubjects(Array.isArray(subjectList) ? subjectList : []);
      } catch {
        if (active) {
          toastRef.current.error(
            'Could not load your tutor application details. Please try again.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [loadKey]);

  const isNonLearner = Boolean(
    me && (me.roles.includes('tutor') || me.roles.includes('admin')),
  );

  useEffect(() => {
    if (!loading && isNonLearner) {
      void navigate({ to: '/', replace: true });
    }
  }, [loading, isNonLearner, navigate]);

  if (isNonLearner) {
    return null;
  }

  function toggleSubject(id: string) {
    setSelectedSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleDay(day: string) {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day],
    );
  }

  async function submitVerification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const proof = data.get('proof');
    if (!(proof instanceof File) || proof.size === 0) {
      toast.warning('Upload your COR or Student ID proof file first.');
      return;
    }
    setBusy(true);
    try {
      await read(
        await api.api.identity.verification.$post({
          form: { studentId: String(data.get('studentId') ?? ''), proof },
        }),
      );
      form.reset();
      setProofFileName(null);
      toast.success('Student verification submitted for review.');
      setRevision((n) => n + 1);
    } catch {
      toast.error(
        'Could not submit your verification. Check your Student ID and proof file.',
      );
    } finally {
      setBusy(false);
    }
  }

  function submitTutorApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isApproved) return;
    if (selectedSubjectIds.length === 0) {
      toast.warning('Select at least one CIT track or subject.');
      return;
    }
    if (pitch.trim().length < 20) {
      toast.warning('Write a short pitch (at least 20 characters).');
      return;
    }
    if (selectedDays.length === 0) {
      toast.warning('Select at least one preferred tutoring day.');
      return;
    }
    toast.info(
      'Tutor application submission is not yet wired to a backend endpoint.',
    );
  }

  const isPending =
    verification?.status === 'pending' && !verification.canResubmit;
  const isApproved = verification?.status === 'approved';
  const isRejected = verification?.status === 'rejected';

  const statusBadge = isApproved
    ? {
        label: 'Verified',
        cls: 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent-ink)]',
        Icon: CheckCircleIcon,
      }
    : isPending
      ? {
          label: 'Pending',
          cls: 'border-[var(--tc-border)] bg-[var(--tc-subtle)] text-[var(--tc-ink)]',
          Icon: ClockIcon,
        }
      : isRejected
        ? {
            label: 'Rejected',
            cls: 'border-[var(--tc-border)] bg-[var(--tc-subtle)] text-[var(--tc-ink)]',
            Icon: WarningCircleIcon,
          }
        : {
            label: 'Unverified',
            cls: 'border-[var(--tc-border)] bg-[var(--tc-subtle)] text-[var(--tc-muted)]',
            Icon: null,
          };

  return (
    <AppShell roles={me?.roles}>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
          Become a Tutor
        </h1>
        <p className="mt-1 text-sm text-[var(--tc-muted)]">
          Verify your SLSU CIT student identity first, then complete your
          tutoring focus and availability.
        </p>
      </div>

      {!session.isPending && !userId ? (
        <div className="rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)] dark:border-white/10">
          <p className="text-sm text-[var(--tc-muted)]">
            <Link
              to="/login"
              className="font-semibold text-[var(--accent-ink)] underline"
            >
              Sign in
            </Link>{' '}
            with your learner account to apply as a peer tutor.
          </p>
        </div>
      ) : loading || !me ? (
        <div className="grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <SkeletonCard className="space-y-5 p-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-5 w-44" />
                <Skeleton className="h-5 w-20" />
              </div>
              <Skeleton className="h-3.5 w-2/3" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
            <div className="flex justify-end pt-1">
              <Skeleton className="h-10 w-44" />
            </div>
          </SkeletonCard>

          <SkeletonCard className="space-y-5 p-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-5 w-52" />
                <Skeleton className="h-5 w-16" />
              </div>
              <Skeleton className="h-3.5 w-3/4" />
            </div>
            <Skeleton className="h-11 w-full rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-3 w-28" />
              <div className="flex flex-wrap gap-2">
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-7 w-28" />
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-7 w-28" />
              </div>
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-40" />
              <div className="flex flex-wrap gap-2">
                {[0, 1, 2, 3, 4, 5, 6].map((dayIdx) => (
                  <Skeleton key={dayIdx} className="h-6 w-11" />
                ))}
              </div>
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
            <div className="flex justify-end pt-1">
              <Skeleton className="h-10 w-40" />
            </div>
          </SkeletonCard>
        </div>
      ) : (
        <div className="grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <section className="space-y-5 rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)] dark:border-white/10 dark:bg-[#111318]">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                  1. Student Verification
                </h2>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusBadge.cls}`}
                >
                  {statusBadge.Icon && (
                    <statusBadge.Icon className="h-3.5 w-3.5" weight="bold" />
                  )}
                  <span>{statusBadge.label}</span>
                </span>
              </div>
              <p className="text-xs text-[var(--tc-muted)]">
                Private proof is reviewed by campus moderators and purged once
                verification completes.
              </p>
            </div>

            {isPending && (
              <div className="space-y-2 rounded-xl border border-[var(--tc-border)] bg-[var(--tc-subtle)]/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <p className="text-sm font-semibold text-[var(--tc-ink)]">
                  Verification submitted
                </p>
                <p className="text-xs leading-relaxed text-[var(--tc-muted)]">
                  Your SLSU CIT student ID proof is currently pending moderator
                  review. Once approved, the tutor application on the right will
                  unlock automatically.
                </p>
              </div>
            )}

            {isApproved && (
              <div className="space-y-2 rounded-xl border border-[var(--tc-border)] bg-[var(--tc-subtle)]/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <p className="text-sm font-semibold text-[var(--tc-ink)]">
                  Student identity verified
                </p>
                <p className="text-xs leading-relaxed text-[var(--tc-muted)]">
                  Your SLSU CIT enrollment is verified. You can now fill out and
                  submit your tutor application.
                </p>
              </div>
            )}

            {!isPending && !isApproved && (
              <form
                onSubmit={(e) => void submitVerification(e)}
                className="space-y-4"
              >
                {isRejected && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-[var(--tc-border)] bg-[var(--tc-subtle)]/70 p-3.5 text-xs text-[var(--tc-muted)] dark:border-white/10 dark:bg-white/[0.03]">
                    <WarningCircleIcon
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-ink)]"
                      weight="bold"
                    />
                    <div>
                      <p className="font-semibold text-[var(--tc-ink)]">
                        Previous submission was rejected
                      </p>
                      <p className="mt-0.5">
                        Check that your Student ID matches your COR or ID card
                        and upload a clear proof file to resubmit.
                      </p>
                    </div>
                  </div>
                )}

                <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  Student ID
                  <input
                    className="h-10 rounded-xl px-3.5 text-sm"
                    name="studentId"
                    autoComplete="off"
                    minLength={4}
                    maxLength={128}
                    placeholder="e.g. 2024-00123"
                    required
                  />
                </label>

                <div className="grid gap-1.5">
                  <span className="text-xs font-semibold text-[var(--tc-muted)]">
                    Private proof
                  </span>
                  <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-black/15 px-4 py-6 text-center transition-colors hover:border-black/30 dark:border-white/15 dark:hover:border-white/30">
                    <UploadSimpleIcon
                      className="h-5 w-5 text-[var(--tc-muted)]"
                      weight="regular"
                    />
                    <span className="text-xs font-semibold text-[var(--tc-ink)]">
                      Click to upload COR or Student ID
                    </span>
                    <span className="text-[11px] text-[var(--tc-muted)]">
                      {proofFileName ? (
                        <span className="font-semibold text-[var(--accent-ink)]">
                          Selected: {proofFileName}
                        </span>
                      ) : (
                        'PDF, PNG, or JPG'
                      )}
                    </span>
                    <input
                      name="proof"
                      type="file"
                      accept="application/pdf,image/png,image/jpeg"
                      onChange={(e) =>
                        setProofFileName(e.target.files?.[0]?.name ?? null)
                      }
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="flex justify-end pt-1">
                  <Button type="submit" disabled={busy}>
                    {busy ? 'Submitting…' : 'Submit for verification'}
                  </Button>
                </div>
              </form>
            )}
          </section>

          <section className="space-y-5 rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)] dark:border-white/10 dark:bg-[#111318]">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-[var(--tc-ink)] sm:text-lg">
                  2. Tutoring Focus &amp; Availability
                </h2>
                {!isApproved && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--tc-border)] bg-[var(--tc-subtle)] px-3 py-1 text-xs font-semibold text-[var(--tc-muted)]">
                    <LockSimpleIcon className="h-3.5 w-3.5" weight="bold" />
                    <span>Locked</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--tc-muted)]">
                Choose the CIT tracks you can mentor, write a short pitch, and
                set your weekly availability.
              </p>
            </div>

            {!isApproved && (
              <div className="flex items-center gap-2.5 rounded-xl border border-[var(--tc-border)] bg-[var(--tc-subtle)]/70 px-4 py-3 text-sm text-[var(--tc-ink)] dark:border-white/10 dark:bg-white/[0.03]">
                <LockSimpleIcon
                  className="h-4 w-4 shrink-0 text-[var(--accent-ink)]"
                  weight="bold"
                />
                <span>
                  {isPending
                    ? 'Waiting for student verification approval...'
                    : 'Verify your SLSU CIT student ID first to unlock the tutor application.'}
                </span>
              </div>
            )}

            <form
              onSubmit={submitTutorApplication}
              className="flex flex-1 flex-col"
            >
              <fieldset
                disabled={!isApproved}
                className={
                  isApproved
                    ? 'flex flex-1 flex-col gap-4 border-0 p-0'
                    : 'pointer-events-none flex flex-1 select-none flex-col gap-4 border-0 p-0 opacity-45'
                }
              >
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--tc-muted)]">
                    Tracks / Subjects
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {subjects.map((subject) => {
                      const selected = selectedSubjectIds.includes(subject.id);
                      return (
                        <button
                          key={subject.id}
                          type="button"
                          disabled={!isApproved}
                          onClick={() => toggleSubject(subject.id)}
                          className={
                            selected
                              ? 'rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors'
                              : 'rounded-full border border-[var(--tc-border)] bg-[var(--tc-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--tc-ink)] transition-colors hover:border-[var(--accent)]/40'
                          }
                        >
                          {subject.name}
                        </button>
                      );
                    })}
                    {subjects.length === 0 && (
                      <p className="text-xs text-[var(--tc-muted)]">
                        No subject tracks loaded.
                      </p>
                    )}
                  </div>
                </div>

                <label className="grid gap-1.5 text-xs font-semibold text-[var(--tc-muted)]">
                  Short pitch
                  <textarea
                    value={pitch}
                    onChange={(e) => setPitch(e.target.value)}
                    rows={3}
                    maxLength={600}
                    placeholder="Share topics you are strongest in and how you help classmates get unstuck..."
                    className="rounded-2xl px-3.5 py-2.5 text-sm"
                    required={isApproved}
                  />
                </label>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--tc-muted)]">
                    Preferred weekly availability (Asia/Manila)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {dayOptions.map((day) => {
                      const active = selectedDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          disabled={!isApproved}
                          onClick={() => toggleDay(day)}
                          className={
                            active
                              ? 'rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-ink)]'
                              : 'rounded-full border border-[var(--tc-border)] bg-[var(--tc-subtle)] px-3 py-1 text-xs font-medium text-[var(--tc-muted)] hover:text-[var(--tc-ink)]'
                          }
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={availabilityNote}
                    onChange={(e) => setAvailabilityNote(e.target.value)}
                    maxLength={120}
                    placeholder="Preferred hours, e.g. 6:00 PM - 9:00 PM"
                    className="h-10 w-full rounded-xl px-3.5 text-sm"
                  />
                </div>

                <div className="mt-auto flex justify-end pt-4">
                  <Button type="submit" disabled={!isApproved}>
                    Submit application
                  </Button>
                </div>
              </fieldset>
            </form>
          </section>
        </div>
      )}
    </AppShell>
  );
}
