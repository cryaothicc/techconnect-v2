import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';

export const Route = createFileRoute('/identity')({ component: IdentityRedirect });

function IdentityRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    void navigate({ to: '/profile', replace: true });
  }, [navigate]);

  return (
    <div
      aria-busy="true"
      aria-label="Redirecting to Edit Profile"
      className="min-h-screen bg-[var(--tc-bg)]"
    />
  );
}
