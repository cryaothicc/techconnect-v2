import {
  announcementInput,
  type CommunityService,
  commonsModerationInput,
  createPostInput,
  createReplyInput,
  postListQuery,
  resourceListQuery,
  resourceReviewInput,
  resourceUploadFields,
  voteInput,
} from '@techconnect/application';
import { type Actor, authorize, IdentityError } from '@techconnect/domain';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { validator } from 'hono/validator';
import { z } from 'zod';
import type { IdentityHttpRuntime } from './identity-routes';

type Variables = {
  runtime: IdentityHttpRuntime;
  actor: Actor;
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

function service(runtime: IdentityHttpRuntime): CommunityService {
  if (!runtime.community)
    throw new IdentityError('unavailable', 'Community service unavailable');
  return runtime.community;
}

export function communityRoutes(getRuntime: () => IdentityHttpRuntime | null) {
  return new Hono<{ Variables: Variables }>()
    .use('*', async (c, next) => {
      c.header('Cache-Control', 'no-store');
      const runtime = getRuntime();
      if (!runtime)
        throw new IdentityError('unavailable', 'Community service unavailable');
      if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
        const origin = c.req.header('Origin');
        if (!origin || !runtime.allowedOrigins.includes(origin))
          throw new IdentityError('forbidden', 'Access denied');
      }
      c.set('runtime', runtime);
      c.set('actor', authorize(await runtime.sessionActor(c.req.raw.headers)));
      c.set('correlationId', crypto.randomUUID());
      await next();
    })
    .get(
      '/resources',
      validator('query', (v, c) => {
        const p = resourceListQuery.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).listResources(
            c.get('actor'),
            c.req.valid('query'),
          ),
        ),
    )
    .post(
      '/resources',
      bodyLimit({ maxSize: 6 * 1024 * 1024 }),
      validator('form', (v, c) => {
        const form = z
          .strictObject({
            subjectId: z.string(),
            title: z.string(),
            description: z.string().optional(),
            file: z
              .instanceof(File)
              .refine((f) => f.size > 0 && f.size <= 5 * 1024 * 1024),
          })
          .safeParse(v);
        if (!form.success) return c.json(invalid, 400);
        const fields = resourceUploadFields.safeParse({
          subjectId: form.data.subjectId,
          title: form.data.title,
          ...(form.data.description !== undefined
            ? { description: form.data.description }
            : {}),
        });
        if (!fields.success) return c.json(invalid, 400);
        return { ...fields.data, file: form.data.file };
      }),
      async (c) => {
        const { subjectId, title, description, file } = c.req.valid('form');
        return c.json(
          await service(c.get('runtime')).uploadResource(
            c.get('actor'),
            {
              subjectId,
              title,
              description: description?.trim() || null,
              filename: file.name,
              bytes: new Uint8Array(await file.arrayBuffer()),
            },
            c.get('correlationId'),
          ),
          201,
        );
      },
    )
    .get('/resources/mine', async (c) =>
      c.json(
        await service(c.get('runtime')).listOwnPendingResources(c.get('actor')),
      ),
    )
    .post('/resources/:id/download', async (c) =>
      c.json(
        await service(c.get('runtime')).downloadResource(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .delete('/resources/:id', async (c) => {
      await service(c.get('runtime')).deleteResource(
        c.get('actor'),
        id(c.req.param('id')),
        c.get('correlationId'),
      );
      return c.json({ ok: true });
    })
    .get('/admin/resources', async (c) =>
      c.json(
        await service(c.get('runtime')).listPendingResources(c.get('actor')),
      ),
    )
    .get('/admin/resources/:id/inspect', async (c) =>
      c.json(
        await service(c.get('runtime')).inspectPendingResource(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .post(
      '/admin/resources/:id/review',
      validator('json', (v, c) => {
        const p = resourceReviewInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).reviewResource(
            c.get('actor'),
            id(c.req.param('id')),
            c.req.valid('json').decision,
            c.get('correlationId'),
          ),
        ),
    )
    .get('/announcements', async (c) =>
      c.json(await service(c.get('runtime')).listAnnouncements(c.get('actor'))),
    )
    .post(
      '/admin/announcements',
      validator('json', (v, c) => {
        const p = announcementInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) => {
        const data = c.req.valid('json');
        return c.json(
          await service(c.get('runtime')).createAnnouncement(
            c.get('actor'),
            {
              title: data.title,
              content: data.content,
              isPinned: data.isPinned,
              expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
            },
            c.get('correlationId'),
          ),
          201,
        );
      },
    )
    .delete('/admin/announcements/:id', async (c) => {
      await service(c.get('runtime')).deleteAnnouncement(
        c.get('actor'),
        id(c.req.param('id')),
        c.get('correlationId'),
      );
      return c.json({ ok: true });
    })
    .get(
      '/commons/posts',
      validator('query', (v, c) => {
        const p = postListQuery.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).listPosts(
            c.get('actor'),
            c.req.valid('query'),
          ),
        ),
    )
    .get('/commons/posts/:id', async (c) =>
      c.json(
        await service(c.get('runtime')).getPostThread(
          c.get('actor'),
          id(c.req.param('id')),
        ),
      ),
    )
    .post(
      '/commons/posts',
      validator('json', (v, c) => {
        const p = createPostInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).createPost(
            c.get('actor'),
            c.req.valid('json'),
            c.get('correlationId'),
          ),
          201,
        ),
    )
    .post(
      '/commons/posts/:id/replies',
      validator('json', (v, c) => {
        const p = createReplyInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) =>
        c.json(
          await service(c.get('runtime')).createReply(
            c.get('actor'),
            id(c.req.param('id')),
            c.req.valid('json'),
            c.get('correlationId'),
          ),
          201,
        ),
    )
    .post('/commons/posts/:id/accept/:replyId', async (c) =>
      c.json(
        await service(c.get('runtime')).acceptReply(
          c.get('actor'),
          id(c.req.param('id')),
          id(c.req.param('replyId')),
          c.get('correlationId'),
        ),
      ),
    )
    .put(
      '/commons/posts/:id/vote',
      validator('json', (v, c) => {
        const p = voteInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) => {
        await service(c.get('runtime')).votePost(
          c.get('actor'),
          id(c.req.param('id')),
          c.req.valid('json').helpful,
          c.get('correlationId'),
        );
        return c.json({ ok: true });
      },
    )
    .put(
      '/commons/replies/:id/vote',
      validator('json', (v, c) => {
        const p = voteInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) => {
        await service(c.get('runtime')).voteReply(
          c.get('actor'),
          id(c.req.param('id')),
          c.req.valid('json').helpful,
          c.get('correlationId'),
        );
        return c.json({ ok: true });
      },
    )
    .delete('/commons/posts/:id', async (c) => {
      await service(c.get('runtime')).deletePost(
        c.get('actor'),
        id(c.req.param('id')),
        c.get('correlationId'),
      );
      return c.json({ ok: true });
    })
    .delete('/commons/replies/:id', async (c) => {
      await service(c.get('runtime')).deleteReply(
        c.get('actor'),
        id(c.req.param('id')),
        c.get('correlationId'),
      );
      return c.json({ ok: true });
    })
    .get('/admin/commons/flagged', async (c) =>
      c.json(
        await service(c.get('runtime')).listFlaggedCommons(c.get('actor')),
      ),
    )
    .post(
      '/admin/commons/:id/review',
      validator('json', (v, c) => {
        const p = commonsModerationInput.safeParse(v);
        return p.success ? p.data : c.json(invalid, 400);
      }),
      async (c) => {
        const body = c.req.valid('json');
        await service(c.get('runtime')).reviewCommonsItem(
          c.get('actor'),
          body.targetType,
          id(c.req.param('id')),
          body.decision,
          c.get('correlationId'),
        );
        return c.json({ ok: true });
      },
    );
}
