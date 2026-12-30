import { expect, test } from 'bun:test';
import { IdentityError } from '@techconnect/domain';
import type { IdentityHttpRuntime } from './identity-routes';
import { createApp } from './index';

const origin = 'https://web.example.test';
const intent = {
  tutorId: 'tutor',
  subjectId: '11111111-1111-4111-8111-111111111111',
  topicTitle: 'Loops',
  problemDescription: 'Help',
  honorConfirmed: true,
  mode: 'instant',
  durationMinutes: 30,
};
function setup(blocked = false) {
  const calls: unknown[] = [];
  const runtime = {
    allowedOrigins: [origin],
    sessionActor: async (headers: Headers) =>
      headers.get('x-user')
        ? {
            userId: headers.get('x-user'),
            roles: ['learner'],
            emailVerified: true,
          }
        : null,
    marketplace: {
      book: async (actor: { userId: string }, input: unknown) => {
        if (blocked) throw new IdentityError('forbidden', 'Access denied');
        calls.push({ actor: actor.userId, input });
        return { id: 'booking' };
      },
      favorite: async (
        actor: { userId: string },
        target: string,
        enabled: boolean,
      ) => {
        calls.push({ actor: actor.userId, target, enabled });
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
test('enforces session and origin at the marketplace boundary', async () => {
  const { app, calls } = setup();
  expect((await app.request('/api/marketplace/bookings')).status).toBe(401);
  expect(
    (
      await app.request('/api/marketplace/bookings', {
        method: 'POST',
        headers: { ...headers, Origin: 'https://evil.example.test' },
        body: JSON.stringify(intent),
      })
    ).status,
  ).toBe(403);
  expect(calls).toHaveLength(0);
});
test('rejects client-supplied status and roles and preserves block errors', async () => {
  const { app, calls } = setup(true);
  const injected = await app.request('/api/marketplace/bookings', {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...intent, status: 'confirmed', role: 'admin' }),
  });
  expect(injected.status).toBe(400);
  expect(
    (
      await app.request('/api/marketplace/bookings', {
        method: 'POST',
        headers,
        body: JSON.stringify(intent),
      })
    ).status,
  ).toBe(403);
  expect(calls).toHaveLength(0);
});
test('favorites are scoped to the session and notifications cannot be created by clients', async () => {
  const { app, calls } = setup();
  const response = await app.request('/api/marketplace/favorites/tutor', {
    method: 'PUT',
    headers,
    body: JSON.stringify({ enabled: true }),
  });
  expect(response.status).toBe(200);
  expect(calls).toEqual([{ actor: 'learner', target: 'tutor', enabled: true }]);
  expect(
    (
      await app.request('/api/marketplace/notifications', {
        method: 'POST',
        headers,
        body: '{}',
      })
    ).status,
  ).toBe(404);
});
test('accepts a structured multipart booking screenshot', async () => {
  const { app, calls } = setup();
  const body = new FormData();
  body.set('intent', JSON.stringify(intent));
  body.set(
    'screenshot',
    new File([new Uint8Array([0xff, 0xd8, 0xff])], 'screen.jpg', {
      type: 'image/jpeg',
    }),
  );
  const response = await app.request(
    '/api/marketplace/bookings/with-screenshot',
    { method: 'POST', headers: { Origin: origin, 'x-user': 'learner' }, body },
  );
  expect(response.status).toBe(201);
  expect(calls).toHaveLength(1);
});
