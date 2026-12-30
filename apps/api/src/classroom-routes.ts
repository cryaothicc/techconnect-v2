import {
  boardInput,
  type ClassroomService,
  logInput,
  messageInput,
  observerDecisionInput,
  observerSettingsInput,
  reviewInputClassroom,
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
function userIdParam(value: string) {
  const parsed = z.string().trim().min(1).max(128).safeParse(value);
  if (!parsed.success) throw new IdentityError('invalid', 'Invalid user');
  return parsed.data;
}
function service(runtime: IdentityHttpRuntime): ClassroomService {
  if (!runtime.classroom)
    throw new IdentityError('unavailable', 'Classroom unavailable');
  return runtime.classroom;
}
export function classroomRoutes(getRuntime: () => IdentityHttpRuntime | null) {
  return new Hono<{ Variables: Variables }>()
    .use('*', async (c, next) => {
      c.header('Cache-Control', 'no-store');
      const runtime = getRuntime();
      if (!runtime)
        throw new IdentityError('unavailable', 'Classroom unavailable');
      if (
        !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) &&
        !runtime.allowedOrigins.includes(c.req.header('Origin') ?? '')
      )
        throw new IdentityError('forbidden', 'Access denied');
      c.set('runtime', runtime);
      c.set('actor', authorize(await runtime.sessionActor(c.req.raw.headers)));
      c.set('correlationId', crypto.randomUUID());
      await next();
    })
    .get('/:id', async (c) =>
      c.json(
        await service(c.get('runtime')).info(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .post('/:id/join', async (c) =>
      c.json(
        await service(c.get('runtime')).join(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .post('/:id/observers/request', async (c) => {
      await service(c.get('runtime')).requestObserver(
        c.get('actor'),
        id(c.req.param('id')),
        c.get('correlationId'),
      );
      return c.json({ ok: true });
    })
    .get('/:id/observers', async (c) =>
      c.json(
        await service(c.get('runtime')).observers(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .put(
      '/:id/observers/settings',
      validator('json', (v, c) => {
        const p = observerSettingsInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) => {
        await service(c.get('runtime')).setObservers(
          c.get('actor'),
          id(c.req.param('id')),
          c.req.valid('json').allow,
          c.get('correlationId'),
        );
        return c.json({ ok: true });
      },
    )
    .post(
      '/:id/observers/:userId',
      validator('json', (v, c) => {
        const p = observerDecisionInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).decideObserver(
            c.get('actor'),
            id(c.req.param('id')),
            userIdParam(c.req.param('userId')),
            c.req.valid('json').decision,
            c.get('correlationId'),
          ),
        ),
    )
    .get('/:id/messages', async (c) =>
      c.json(
        await service(c.get('runtime')).messages(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .post(
      '/:id/messages',
      validator('json', (v, c) => {
        const p = messageInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).sendMessage(
            c.get('actor'),
            id(c.req.param('id')),
            c.req.valid('json').body,
          ),
          201,
        ),
    )
    .get('/:id/whiteboard', async (c) =>
      c.json(
        await service(c.get('runtime')).whiteboard(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .put(
      '/:id/whiteboard',
      bodyLimit({ maxSize: 1100000 }),
      validator('json', (v, c) => {
        const p = boardInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) => {
        const { elements, grid, version } = c.req.valid('json');
        return c.json(
          await service(c.get('runtime')).saveWhiteboard(
            c.get('actor'),
            id(c.req.param('id')),
            { elements, grid },
            version,
          ),
        );
      },
    )
    .get('/:id/assets', async (c) =>
      c.json(
        await service(c.get('runtime')).listAssets(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .post(
      '/:id/assets',
      bodyLimit({ maxSize: 6 * 1024 * 1024 }),
      validator('form', (v, c) => {
        const p = z
          .strictObject({
            file: z
              .instanceof(File)
              .refine((f) => f.size > 0 && f.size <= 5 * 1024 * 1024),
          })
          .safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) => {
        const file = c.req.valid('form').file;
        return c.json(
          await service(c.get('runtime')).uploadAsset(
            c.get('actor'),
            id(c.req.param('id')),
            file.name,
            new Uint8Array(await file.arrayBuffer()),
          ),
          201,
        );
      },
    )
    .get('/:id/assets/:assetId', async (c) =>
      c.json(
        await service(c.get('runtime')).downloadAsset(
          c.get('actor'),
          id(c.req.param('id')),
          id(c.req.param('assetId')),
        ),
      ),
    )
    .get('/:id/logs', async (c) =>
      c.json(
        await service(c.get('runtime')).logs(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .put(
      '/:id/logs',
      validator('json', (v, c) => {
        const p = logInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) => {
        await service(c.get('runtime')).saveLog(
          c.get('actor'),
          id(c.req.param('id')),
          c.req.valid('json'),
        );
        return c.json({ ok: true });
      },
    )
    .get('/:id/reviews', async (c) =>
      c.json(
        await service(c.get('runtime')).reviews(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .post(
      '/:id/reviews',
      validator('json', (v, c) => {
        const p = reviewInputClassroom.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) => {
        await service(c.get('runtime')).review(
          c.get('actor'),
          id(c.req.param('id')),
          c.req.valid('json'),
        );
        return c.json({ ok: true }, 201);
      },
    );
}
