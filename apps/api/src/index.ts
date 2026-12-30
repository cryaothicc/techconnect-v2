import { type IdentityCode, IdentityError } from '@techconnect/domain';
import { createIdentityRuntime } from '@techconnect/infrastructure';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { classroomRoutes } from './classroom-routes';
import { communityRoutes } from './community-routes';
import { type IdentityHttpRuntime, identityRoutes } from './identity-routes';
import { marketplaceRoutes } from './marketplace-routes';
import { safetyRoutes } from './safety-routes';

const statusFor = {
  unauthenticated: 401,
  forbidden: 403,
  invalid: 400,
  not_found: 404,
  conflict: 409,
  unavailable: 503,
} as const satisfies Record<IdentityCode, number>;
const titleFor = {
  unauthenticated: 'Authentication required',
  forbidden: 'Access denied',
  invalid: 'Invalid request',
  not_found: 'Not found',
  conflict: 'Conflict',
  unavailable: 'Service unavailable',
} as const;

export function createApp(getRuntime: () => IdentityHttpRuntime | null) {
  return new Hono()
    .use('*', secureHeaders())
    .use(
      '/api/*',
      cors({
        origin: (origin) => {
          try {
            return getRuntime()?.allowedOrigins.includes(origin)
              ? origin
              : null;
          } catch {
            return null;
          }
        },
        credentials: true,
        allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowHeaders: ['Content-Type', 'Authorization'],
      }),
    )
    .use('/api/auth/*', async (c, next) => {
      c.header('Cache-Control', 'no-store');
      await next();
    })
    .get('/health', (c) => c.json({ status: 'ok' }))
    .on(['GET', 'POST'], '/api/auth/*', async (c) => {
      const runtime = getRuntime();
      if (!runtime)
        throw new IdentityError('unavailable', 'Identity service unavailable');
      return runtime.authHandler(c.req.raw);
    })
    .route('/api/identity', identityRoutes(getRuntime))
    .route('/api/marketplace', marketplaceRoutes(getRuntime))
    .route('/api/classroom', classroomRoutes(getRuntime))
    .route('/api/community', communityRoutes(getRuntime))
    .route('/api/safety', safetyRoutes(getRuntime))
    .onError((error, c) => {
      const code = error instanceof IdentityError ? error.code : null;
      const status = code
        ? statusFor[code]
        : error instanceof HTTPException && error.status < 500
          ? error.status
          : 500;
      const title = code
        ? titleFor[code]
        : status === 413
          ? 'Request too large'
          : status < 500
            ? 'Invalid request'
            : 'Internal server error';
      return c.json({ type: 'about:blank', title, status }, status, {
        'Content-Type': 'application/problem+json',
        'Cache-Control': 'no-store',
      });
    });
}

let runtime: IdentityHttpRuntime | null | undefined;
function getRuntime() {
  if (runtime !== undefined) return runtime;
  if (!process.env.DATABASE_URL) return null;
  try {
    runtime = createIdentityRuntime();
  } catch {
    throw new IdentityError('unavailable', 'Identity service unavailable');
  }
  return runtime;
}

export const app = createApp(getRuntime);
export type AppType = typeof app;
export default { port: Number(process.env.API_PORT ?? 3001), fetch: app.fetch };
