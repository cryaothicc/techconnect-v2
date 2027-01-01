import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { PublicLanding } from '../components/public-landing';
import { authClient } from '../lib/auth';

export const Route = createFileRoute('/welcome')({ component: WelcomePage });

function WelcomePage() {
  const navigate = useNavigate();
  const session = authClient.useSession();
  const userId = session.data?.user.id;

  useEffect(() => {
    if (!session.isPending && userId) {
      void navigate({ to: '/', replace: true });
    }
  }, [session.isPending, userId, navigate]);

  if (session.isPending || userId) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading"
        className="min-h-screen bg-[var(--tc-bg)]"
      />
    );
  }

  return <PublicLanding signedIn={false} sessionPending={false} />;
}
