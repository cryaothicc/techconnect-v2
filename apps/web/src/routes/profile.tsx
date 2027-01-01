import { createFileRoute } from '@tanstack/react-router';
import type { IdentityMe } from '@techconnect/contracts';
import { useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/app-shell';
import { EditProfileForm } from '../components/edit-profile-form';
import { Skeleton, SkeletonCard } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
import { api } from '../lib/api';
import { authClient } from '../lib/auth';
import { read } from '../lib/marketplace-ui';

export const Route = createFileRoute('/profile')({ component: ProfilePage });

function ProfilePage() {
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const session = authClient.useSession();
  const userId = session.data?.user.id;
  const [me, setMe] = useState<IdentityMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [rev, setRev] = useState(0);

  useEffect(() => {
    if (!userId) {
      setMe(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    api.api.identity.me
      .$get()
      .then((r) => read<IdentityMe>(r))
      .then((person) => {
        if (active) setMe(person);
      })
      .catch(() => {
        if (active) {
          toastRef.current.error('Could not load your profile.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, rev]);

  return (
    <AppShell roles={me?.roles}>
      <div className="w-full max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tc-ink)] sm:text-3xl">
            Edit Profile
          </h1>
          <p className="mt-1 text-sm text-[var(--tc-muted)]">
            Update your campus avatar, optional display name, handle, and bio.
          </p>
        </div>

        {loading && !me ? (
          <SkeletonCard className="space-y-4 p-6">
            <div className="flex items-center gap-4 rounded-2xl bg-[var(--tc-subtle)]/60 p-4">
              <Skeleton className="h-14 w-14 shrink-0 rounded-2xl" />
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-8 w-28" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
            <Skeleton className="h-24 w-full rounded-2xl" />
            <div className="flex justify-end pt-1">
              <Skeleton className="h-10 w-32" />
            </div>
          </SkeletonCard>
        ) : (
          <section className="rounded-3xl bg-[var(--tc-surface)] p-6 shadow-[var(--tc-shadow)]">
            <EditProfileForm
              me={me}
              fallbackName={session.data?.user.name ?? undefined}
              formId="profile-page-form"
              showSubmitButton
              onSaved={() => setRev((n) => n + 1)}
            />
          </section>
        )}
      </div>
    </AppShell>
  );
}
