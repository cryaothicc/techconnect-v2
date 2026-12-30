import {
  type ClassroomService,
  type CommunityService,
  consentInput,
  type IdentityService,
  type MarketplaceService,
  profileInput,
  reviewInput,
  type SafetyService,
  verificationInput,
} from '@techconnect/application';
import { type Actor, authorize, IdentityError } from '@techconnect/domain';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { validator } from 'hono/validator';
import { z } from 'zod';

export type IdentityHttpRuntime = {
  service: IdentityService;
  marketplace?: MarketplaceService;
  classroom?: ClassroomService;
  community?: CommunityService;
  safety?: SafetyService;
  policy: { version: string; privacyUrl: string; termsUrl: string };
  allowedOrigins: string[];
  sessionActor(headers: Headers): Promise<Actor | null>;
  authHandler(request: Request): Promise<Response>;
};
type Variables = {
  actor: Actor;
  runtime: IdentityHttpRuntime;
  correlationId: string;
};
const invalid = {
  type: 'about:blank',
  title: 'Invalid request',
  status: 400,
} as const;
function verificationId(id: string) {
  if (!z.uuid().safeParse(id).success)
    throw new IdentityError('invalid', 'Invalid identifier');
  return id;
}

export function identityRoutes(getRuntime: () => IdentityHttpRuntime | null) {
  return new Hono<{ Variables: Variables }>()
    .use('*', async (c, next) => {
      c.header('Cache-Control', 'no-store');
      const correlationId = crypto.randomUUID();
      c.header('X-Request-ID', correlationId);
      const runtime = getRuntime();
      if (!runtime)
        throw new IdentityError('unavailable', 'Identity service unavailable');
      if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
        const origin = c.req.header('Origin');
        if (!origin || !runtime.allowedOrigins.includes(origin))
          throw new IdentityError('forbidden', 'Access denied');
      }
      const actor = authorize(await runtime.sessionActor(c.req.raw.headers));
      c.set('runtime', runtime);
      c.set('actor', actor);
      c.set('correlationId', correlationId);
      await next();
    })
    .get('/me', async (c) => {
      const actor = c.get('actor');
      const profile = await c.get('runtime').service.ownProfile(actor);
      return c.json({ userId: actor.userId, roles: actor.roles, profile });
    })
    .get('/policy', (c) => c.json(c.get('runtime').policy))
    .get('/profiles/:id', async (c) =>
      c.json(
        await c
          .get('runtime')
          .service.getPublicProfile(c.get('actor'), c.req.param('id')),
      ),
    )
    .put(
      '/profiles/:id',
      validator('json', (value: z.infer<typeof profileInput>, c) => {
        const parsed = profileInput.safeParse(value);
        if (!parsed.success) return c.json(invalid, 400);
        return parsed.data;
      }),
      async (c) =>
        c.json(
          await c
            .get('runtime')
            .service.updateProfile(
              c.get('actor'),
              c.req.param('id'),
              c.req.valid('json'),
              c.get('correlationId'),
            ),
        ),
    )
    .post(
      '/consents',
      validator('json', (value: z.infer<typeof consentInput>, c) => {
        const parsed = consentInput.safeParse(value);
        if (!parsed.success) return c.json(invalid, 400);
        return parsed.data;
      }),
      async (c) => {
        await c
          .get('runtime')
          .service.consent(
            c.get('actor'),
            c.req.valid('json'),
            c.get('correlationId'),
          );
        return c.json({ ok: true });
      },
    )
    .get('/verification', async (c) =>
      c.json(await c.get('runtime').service.ownVerification(c.get('actor'))),
    )
    .post(
      '/verification',
      bodyLimit({ maxSize: 6 * 1024 * 1024 }),
      validator('form', (value, c) => {
        const parsed = verificationInput.safeParse(value);
        if (!parsed.success) return c.json(invalid, 400);
        return parsed.data;
      }),
      async (c) => {
        const { studentId, proof } = c.req.valid('form');
        return c.json(
          await c
            .get('runtime')
            .service.submitVerification(
              c.get('actor'),
              { studentId, proof: new Uint8Array(await proof.arrayBuffer()) },
              c.get('correlationId'),
            ),
          201,
        );
      },
    )
    .put('/blocks/:id', async (c) => {
      await c
        .get('runtime')
        .service.block(
          c.get('actor'),
          c.req.param('id'),
          c.get('correlationId'),
        );
      return c.json({ ok: true });
    })
    .delete('/blocks/:id', async (c) => {
      await c
        .get('runtime')
        .service.unblock(
          c.get('actor'),
          c.req.param('id'),
          c.get('correlationId'),
        );
      return c.json({ ok: true });
    })
    .get('/admin/verifications', async (c) =>
      c.json(await c.get('runtime').service.listPending(c.get('actor'))),
    )
    .get('/admin/verifications/:id', async (c) =>
      c.json(
        await c
          .get('runtime')
          .service.reviewDetail(
            c.get('actor'),
            verificationId(c.req.param('id')),
            c.get('correlationId'),
          ),
      ),
    )
    .post(
      '/admin/verifications/:id/review',
      validator('json', (value: z.infer<typeof reviewInput>, c) => {
        const parsed = reviewInput.safeParse(value);
        if (!parsed.success) return c.json(invalid, 400);
        return parsed.data;
      }),
      async (c) =>
        c.json(
          await c
            .get('runtime')
            .service.reviewVerification(
              c.get('actor'),
              verificationId(c.req.param('id')),
              c.req.valid('json').decision,
              c.get('correlationId'),
            ),
        ),
    )
    .post('/admin/verifications/:id/purge', async (c) =>
      c.json(
        await c
          .get('runtime')
          .service.purgeProof(
            c.get('actor'),
            verificationId(c.req.param('id')),
            c.get('correlationId'),
          ),
      ),
    )
    .post('/admin/tutors/:id', async (c) => {
      await c
        .get('runtime')
        .service.grantTutor(
          c.get('actor'),
          c.req.param('id'),
          c.get('correlationId'),
        );
      return c.json({ ok: true });
    });
}
