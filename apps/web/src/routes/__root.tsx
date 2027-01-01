import { QueryClientProvider } from '@tanstack/react-query';
import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useRouterState,
} from '@tanstack/react-router';
import { AppHeader } from '../components/app-header';
import { ToastProvider } from '../components/ui/toast';
import { authClient } from '../lib/auth';
import { queryClient } from '../lib/query-client';
import { ThemeProvider, themeInitScript } from '../lib/theme';
import stylesheet from '../styles.css?url';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'TechConnect' },
    ],
    links: [
      { rel: 'icon', href: '/favicon.ico', sizes: 'any' },
      {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/apple-touch-icon.png',
      },
      { rel: 'stylesheet', href: stylesheet },
    ],
  }),
  component: Root,
});

function PersistentRootLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const session = authClient.useSession();
  const isClassroom = pathname.startsWith('/classroom/');
  const isStandalone =
    pathname === '/welcome' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/' && !session.data?.user.id ||
    !session.isPending && !session.data?.user.id;

  return (
    <div className="min-h-screen">
      {!isClassroom && !isStandalone && <AppHeader />}
      <Outlet />
    </div>
  );
}

function Root() {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script>{themeInitScript}</script>
      </head>
      <body className="min-h-screen antialiased">
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <ToastProvider>
              <PersistentRootLayout />
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
}
