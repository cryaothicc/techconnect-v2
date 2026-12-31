import { createFileRoute } from '@tanstack/react-router';
import { PublicLanding } from '../components/public-landing';
import { authClient } from '../lib/auth';

export const Route = createFileRoute('/welcome')({ component: WelcomePage });

function WelcomePage() {
  const session = authClient.useSession();
  return (
    <PublicLanding
      signedIn={Boolean(session.data?.user.id)}
      sessionPending={session.isPending}
    />
  );
}
