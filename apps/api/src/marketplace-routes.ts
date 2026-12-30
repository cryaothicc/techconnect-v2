import {
  actionInput,
  bookingInput,
  favoriteInput,
  type MarketplaceService,
  overrideInput,
  searchInput,
  tutorInput,
  weeklyInput,
} from '@techconnect/application';
import { authorize, IdentityError } from '@techconnect/domain';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { validator } from 'hono/validator';
import { z } from 'zod';
import type { IdentityHttpRuntime } from './identity-routes';

type Variables = {
  runtime: IdentityHttpRuntime;
  actor: NonNullable<Awaited<ReturnType<IdentityHttpRuntime['sessionActor']>>>;
  correlationId: string;
};
const invalid = {
  type: 'about:blank',
  title: 'Invalid request',
  status: 400,
} as const;
function id(value: string) {
  if (!z.uuid().safeParse(value).success)
    throw new IdentityError('invalid', 'Invalid identifier');
  return value;
}
function service(runtime: IdentityHttpRuntime): MarketplaceService {
  if (!runtime.marketplace)
    throw new IdentityError('unavailable', 'Marketplace unavailable');
  return runtime.marketplace;
}
export function marketplaceRoutes(
  getRuntime: () => IdentityHttpRuntime | null,
) {
  return new Hono<{ Variables: Variables }>()
    .use('*', async (c, next) => {
      c.header('Cache-Control', 'no-store');
      const runtime = getRuntime();
      if (!runtime)
        throw new IdentityError('unavailable', 'Marketplace unavailable');
      if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
        const origin = c.req.header('Origin');
        if (!origin || !runtime.allowedOrigins.includes(origin))
          throw new IdentityError('forbidden', 'Access denied');
      }
      c.set('actor', authorize(await runtime.sessionActor(c.req.raw.headers)));
      c.set('runtime', runtime);
      c.set('correlationId', crypto.randomUUID());
      await next();
    })
    .get('/subjects', async (c) =>
      c.json(await service(c.get('runtime')).subjects(c.get('actor'))),
    )
    .get(
      '/tutors',
      validator('query', (value, c) => {
        const result = searchInput.safeParse(value);
        return result.success ? result.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).search(
            c.get('actor'),
            c.req.valid('query'),
          ),
        ),
    )
    .get('/availability/:tutorId', async (c) =>
      c.json(
        await service(c.get('runtime')).availability(
          c.get('actor'),
          c.req.param('tutorId'),
        ),
      ),
    )
    .put(
      '/availability/weekly',
      validator('json', (value, c) => {
        const result = weeklyInput.safeParse(value);
        return result.success ? result.data : c.json(invalid, 400);
      }),
      async (c) => {
        await service(c.get('runtime')).saveWeekly(
          c.get('actor'),
          c.req.valid('json').weekly,
          c.get('correlationId'),
        );
        return c.json({ ok: true });
      },
    )
    .put(
      '/availability/overrides',
      validator('json', (value, c) => {
        const result = overrideInput.safeParse(value);
        return result.success ? result.data : c.json(invalid, 400);
      }),
      async (c) => {
        await service(c.get('runtime')).saveOverride(
          c.get('actor'),
          c.req.valid('json'),
          c.get('correlationId'),
        );
        return c.json({ ok: true });
      },
    )
    .delete('/availability/overrides/:date', async (c) => {
      const date = z.iso.date().safeParse(c.req.param('date'));
      if (!date.success) return c.json(invalid, 400);
      await service(c.get('runtime')).deleteOverride(
        c.get('actor'),
        date.data,
        c.get('correlationId'),
      );
      return c.json({ ok: true });
    })
    .get('/tutor-profile', async (c) =>
      c.json(await service(c.get('runtime')).tutorSettings(c.get('actor'))),
    )
    .put(
      '/tutor-profile',
      validator('json', (value, c) => {
        const result = tutorInput.safeParse(value);
        return result.success ? result.data : c.json(invalid, 400);
      }),
      async (c) => {
        await service(c.get('runtime')).configureTutor(
          c.get('actor'),
          c.req.valid('json'),
          c.get('correlationId'),
        );
        return c.json({ ok: true });
      },
    )
    .put(
      '/favorites/:tutorId',
      validator('json', (value, c) => {
        const result = favoriteInput.safeParse(value);
        return result.success ? result.data : c.json(invalid, 400);
      }),
      async (c) => {
        await service(c.get('runtime')).favorite(
          c.get('actor'),
          c.req.param('tutorId'),
          c.req.valid('json').enabled,
          c.get('correlationId'),
        );
        return c.json({ ok: true });
      },
    )
    .get('/bookings', async (c) =>
      c.json(await service(c.get('runtime')).bookings(c.get('actor'))),
    )
    .post(
      '/bookings',
      validator('json', (value, c) => {
        const result = bookingInput.safeParse(value);
        return result.success ? result.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).book(
            c.get('actor'),
            c.req.valid('json'),
            c.get('correlationId'),
          ),
          201,
        ),
    )
    .post(
      '/bookings/with-screenshot',
      bodyLimit({ maxSize: 6 * 1024 * 1024 }),
      validator('form', (value, c) => {
        const form = z
          .strictObject({
            intent: z.string().max(10000),
            screenshot: z
              .instanceof(File)
              .refine((f) => f.size > 0 && f.size <= 5 * 1024 * 1024),
          })
          .safeParse(value);
        if (!form.success) return c.json(invalid, 400);
        let parsed: unknown;
        try {
          parsed = JSON.parse(form.data.intent);
        } catch {
          return c.json(invalid, 400);
        }
        const intent = bookingInput.safeParse(parsed);
        if (!intent.success) return c.json(invalid, 400);
        return { intent: intent.data, screenshot: form.data.screenshot };
      }),
      async (c) => {
        const { intent, screenshot } = c.req.valid('form');
        return c.json(
          await service(c.get('runtime')).book(
            c.get('actor'),
            {
              ...intent,
              screenshot: new Uint8Array(await screenshot.arrayBuffer()),
            },
            c.get('correlationId'),
          ),
          201,
        );
      },
    )
    .post(
      '/bookings/:id/actions',
      validator('json', (value, c) => {
        const result = actionInput.safeParse(value);
        return result.success ? result.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).act(
            c.get('actor'),
            id(c.req.param('id')),
            c.req.valid('json').action,
            c.get('correlationId'),
          ),
        ),
    )
    .get('/bookings/:id/screenshot', async (c) =>
      c.json(
        await service(c.get('runtime')).attachment(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .get('/notifications', async (c) =>
      c.json(await service(c.get('runtime')).notifications(c.get('actor'))),
    )
    .put('/notifications/:id/read', async (c) => {
      await service(c.get('runtime')).readNotification(
        c.get('actor'),
        id(c.req.param('id')),
      );
      return c.json({ ok: true });
    });
}
