import { describe, expect, test } from 'bun:test';
import { IdentityError } from '@techconnect/domain';
import type { IdentityHttpRuntime } from './identity-routes';
import { createApp } from './index';

const origin = 'https://web.example.test';
const runtime = {
  allowedOrigins: [origin],
  policy: {
    version: 'v1',
    privacyUrl: origin + '/privacy',
    termsUrl: origin + '/terms',
  },
  sessionActor: async (headers: Headers) => {
    const id = headers.get('x-test-user');
    return id
      ? { userId: id, roles: ['learner'], emailVerified: id !== 'unverified' }
      : null;
  },
  authHandler: async () => new Response('auth'),
  service: {
    updateProfile: async (actor: { userId: string }, id: string) => {
      if (actor.userId !== id)
        throw new IdentityError('forbidden', 'Access denied');
      return { userId: id };
    },
    getPublicProfile: async () => {
      throw new IdentityError('forbidden', 'Access denied');
    },
  },
} as unknown as IdentityHttpRuntime;
const app = createApp(() => runtime);
const headers = {
  Origin: origin,
  'Content-Type': 'application/json',
  'x-test-user': 'u1',
};
const profile = {
  displayName: 'Ada',
  program: 'CIT',
  yearLevel: '2',
  bio: null,
};

describe('identity HTTP boundaries', () => {
  test('requires a verified session and returns safe problem details', async () => {
    const missing = await app.request('/api/identity/me');
    expect(missing.status).toBe(401);
    expect(await missing.json()).toMatchObject({
      title: 'Authentication required',
      status: 401,
    });
    expect(
      (
        await app.request('/api/identity/me', {
          headers: { 'x-test-user': 'unverified' },
        })
      ).status,
    ).toBe(403);
  });
  test('rejects cross-origin writes, role injection and another profile', async () => {
    const path = '/api/identity/profiles/u1';
    expect(
      (
        await app.request(path, {
          method: 'PUT',
          headers: { ...headers, Origin: 'https://evil.example' },
          body: JSON.stringify(profile),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(path, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ ...profile, role: 'admin' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await app.request('/api/identity/profiles/u2', {
          method: 'PUT',
          headers,
          body: JSON.stringify(profile),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(path, {
          method: 'PUT',
          headers,
          body: JSON.stringify(profile),
        })
      ).status,
    ).toBe(200);
  });
  test('does not expose blocked profiles', async () => {
    const response = await app.request('/api/identity/profiles/u2', {
      headers,
    });
    expect(response.status).toBe(403);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
});
