import { expect, test } from 'bun:test';
import { IdentityError } from '@techconnect/domain';
import type { IdentityHttpRuntime } from './identity-routes';
import { createApp } from './index';

const origin = 'https://web.example.test';
const sessionId = '11111111-1111-4111-8111-111111111111';
const assetId = '22222222-2222-4222-8222-222222222222';

function setup(options?: { forbidden?: boolean; conflict?: boolean }) {
  const calls: string[] = [];
  const runtime = {
    allowedOrigins: [origin],
    sessionActor: async (headers: Headers) =>
      headers.get('x-user')
        ? {
            userId: headers.get('x-user'),
            roles: ['learner', 'tutor'],
            emailVerified: true,
          }
        : null,
    classroom: {
      info: async (actor: { userId: string }, id: string) => {
        if (options?.forbidden)
          throw new IdentityError('forbidden', 'Access denied');
        calls.push(`info:${actor.userId}:${id}`);
        return { id, role: 'learner' };
      },
      join: async () => ({
        token: 'jwt',
        url: 'wss://livekit.example.test',
      }),
      saveWhiteboard: async () => {
        if (options?.conflict)
          throw new IdentityError('conflict', 'Whiteboard changed');
        return { version: 2 };
      },
      uploadAsset: async (_actor: unknown, _id: string, name: string) => {
        calls.push(`upload:${name}`);
        return {
          id: assetId,
          uploadedBy: 'learner',
          originalName: name,
          mimeType: 'image/png',
          sizeBytes: 8,
        };
      },
      downloadAsset: async () => ({ url: 'https://signed.example.test/asset' }),
      saveLog: async (_actor: unknown, _id: string, input: unknown) => {
        calls.push(`log:${JSON.stringify(input)}`);
      },
      review: async (_actor: unknown, _id: string, input: unknown) => {
        calls.push(`review:${JSON.stringify(input)}`);
      },
    },
  } as unknown as IdentityHttpRuntime;
  return { app: createApp(() => runtime), calls };
}

const headers = {
  Origin: origin,
  'Content-Type': 'application/json',
  'x-user': 'learner',
};

test('enforces authentication, origin checks, and uuid params on classroom routes', async () => {
  const { app } = setup();
  expect((await app.request(`/api/classroom/${sessionId}`)).status).toBe(401);
  expect(
    (
      await app.request('/api/classroom/not-a-uuid', {
        headers: { 'x-user': 'learner' },
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await app.request(`/api/classroom/${sessionId}/join`, {
        method: 'POST',
        headers: { ...headers, Origin: 'https://evil.example.test' },
      })
    ).status,
  ).toBe(403);
});

test('preserves 403 block/outsider errors and 409 whiteboard conflicts', async () => {
  const forbidden = setup({ forbidden: true });
  expect(
    (
      await forbidden.app.request(`/api/classroom/${sessionId}`, {
        headers: { 'x-user': 'stranger' },
      })
    ).status,
  ).toBe(403);

  const conflict = setup({ conflict: true });
  expect(
    (
      await conflict.app.request(`/api/classroom/${sessionId}/whiteboard`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          elements: [{ id: '1', type: 'text' }],
          grid: true,
          version: 1,
        }),
      })
    ).status,
  ).toBe(409);
});

test('rejects whiteboard elements with external links and validates asset/log/review payloads', async () => {
  const { app, calls } = setup();
  expect(
    (
      await app.request(`/api/classroom/${sessionId}/whiteboard`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          elements: [{ id: '1', type: 'text', link: 'https://evil.example' }],
          grid: false,
          version: 0,
        }),
      })
    ).status,
  ).toBe(400);

  const form = new FormData();
  form.set(
    'file',
    new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'board.png', {
      type: 'image/png',
    }),
  );
  expect(
    (
      await app.request(`/api/classroom/${sessionId}/assets`, {
        method: 'POST',
        headers: { Origin: origin, 'x-user': 'learner' },
        body: form,
      })
    ).status,
  ).toBe(201);

  expect(
    (
      await app.request(`/api/classroom/${sessionId}/logs`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          topicsCovered: 'Sorting',
          accomplishments: null,
          homework: null,
          nextSteps: null,
        }),
      })
    ).status,
  ).toBe(200);

  expect(
    (
      await app.request(`/api/classroom/${sessionId}/reviews`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          rating: 5,
          comment: 'Helpful',
          tags: ['prepared'],
        }),
      })
    ).status,
  ).toBe(201);
  expect(calls.length).toBe(3);
});
