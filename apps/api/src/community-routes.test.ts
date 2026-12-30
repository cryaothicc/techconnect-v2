import { expect, test } from 'bun:test';
import { IdentityError } from '@techconnect/domain';
import type { IdentityHttpRuntime } from './identity-routes';
import { createApp } from './index';

const origin = 'https://web.example.test';
const subjectId = '11111111-1111-4111-8111-111111111111';
const itemId = '22222222-2222-4222-8222-222222222222';
const replyId = '33333333-3333-4333-8333-333333333333';

function setup(options?: { forbidden?: boolean }) {
  const calls: string[] = [];
  const runtime = {
    allowedOrigins: [origin],
    sessionActor: async (headers: Headers) =>
      headers.get('x-user')
        ? {
            userId: headers.get('x-user'),
            roles: headers.get('x-user') === 'admin' ? ['admin'] : ['learner'],
            emailVerified: true,
          }
        : null,
    community: {
      listResources: async () => [],
      uploadResource: async (_a: unknown, input: { filename: string }) => {
        calls.push(`upload:${input.filename}`);
        return { id: itemId, moderationStatus: 'pending', downloadCount: 0 };
      },
      downloadResource: async () => {
        if (options?.forbidden)
          throw new IdentityError('forbidden', 'Access denied');
        return {
          url: 'https://signed.example.test/file.pdf?download=file.pdf',
          downloadCount: 1,
        };
      },
      reviewResource: async (actor: { roles: string[] }) => {
        if (!actor.roles.includes('admin'))
          throw new IdentityError('forbidden', 'Access denied');
        return { id: itemId, moderationStatus: 'approved' };
      },
      listAnnouncements: async () => [],
      createPost: async () => ({
        id: itemId,
        moderationStatus: 'approved',
        offPlatformWarnings: [],
      }),
      acceptReply: async () => ({
        acceptedReplyId: replyId,
        responderId: 'tutor-1',
        responderDisplayName: 'Ada Tutor',
        showTutorInvitePrompt: true,
      }),
    },
  } as unknown as IdentityHttpRuntime;
  return { app: createApp(() => runtime), calls };
}

const headers = {
  Origin: origin,
  'Content-Type': 'application/json',
  'x-user': 'learner',
};

test('enforces auth, origin checks, and strict upload/post validation on community routes', async () => {
  const { app } = setup();
  expect((await app.request('/api/community/resources')).status).toBe(401);
  expect(
    (
      await app.request('/api/community/commons/posts', {
        method: 'POST',
        headers: { ...headers, Origin: 'https://evil.example.test' },
        body: JSON.stringify({
          subjectId,
          postType: 'question',
          title: 'Loops',
          body: 'Help with loops',
          honorConfirmed: true,
        }),
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await app.request('/api/community/commons/posts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          subjectId,
          postType: 'question',
          title: 'Loops',
          body: 'Help with loops',
          honorConfirmed: false,
        }),
      })
    ).status,
  ).toBe(400);
});

test('preserves 403 block/role errors and serves signed resource downloads and accepted answers', async () => {
  const forbidden = setup({ forbidden: true });
  expect(
    (
      await forbidden.app.request(
        `/api/community/resources/${itemId}/download`,
        {
          method: 'POST',
          headers,
        },
      )
    ).status,
  ).toBe(403);

  const { app, calls } = setup();
  expect(
    (
      await app.request(`/api/community/admin/resources/${itemId}/review`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ decision: 'approved' }),
      })
    ).status,
  ).toBe(403);

  const form = new FormData();
  form.set('subjectId', subjectId);
  form.set('title', 'Pointers PDF');
  form.set(
    'file',
    new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], 'pointers.pdf', {
      type: 'application/pdf',
    }),
  );
  expect(
    (
      await app.request('/api/community/resources', {
        method: 'POST',
        headers: { Origin: origin, 'x-user': 'learner' },
        body: form,
      })
    ).status,
  ).toBe(201);
  expect(calls).toEqual(['upload:pointers.pdf']);

  const acceptRes = await app.request(
    `/api/community/commons/posts/${itemId}/accept/${replyId}`,
    { method: 'POST', headers },
  );
  expect(acceptRes.status).toBe(200);
  expect(await acceptRes.json()).toMatchObject({
    acceptedReplyId: replyId,
    showTutorInvitePrompt: true,
  });
});
