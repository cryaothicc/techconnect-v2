import { expect, test } from 'bun:test';
import { IdentityError } from '@techconnect/domain';
import type { IdentityHttpRuntime } from './identity-routes';
import { createApp } from './index';

const origin = 'https://web.example.test';
const methodId = '11111111-1111-4111-8111-111111111111';
const reportId = '22222222-2222-4222-8222-222222222222';

function setup(options?: { forbidden?: boolean }) {
  const runtime = {
    allowedOrigins: [origin],
    sessionActor: async (headers: Headers) =>
      headers.get('x-user')
        ? {
            userId: headers.get('x-user'),
            roles:
              headers.get('x-user') === 'admin'
                ? ['admin']
                : headers.get('x-user') === 'tutor'
                  ? ['tutor']
                  : ['learner'],
            emailVerified: true,
          }
        : null,
    safety: {
      getSponsorship: () => ({
        kofiUrl: 'https://ko-fi.com/techconnect',
        githubSponsorsUrl: null,
        platformQrEnabled: true,
      }),
      listTipMethods: async () => {
        if (options?.forbidden)
          throw new IdentityError('forbidden', 'Access denied');
        return [];
      },
      signTipQr: async () => ({
        url: 'https://signed.example.test/qr.png',
      }),
      recordTip: async () => ({
        id: methodId,
        status: 'pending',
        amount: 100,
        currency: 'PHP',
        isAnonymous: true,
      }),
      verifyCertificate: async (code: string) => ({
        status: 'valid',
        certificateCode: code,
        tutorDisplayName: 'Ada Tutor',
        totalCompletedSessions: 5,
        totalCompletedMinutes: 300,
        periodStart: '2026-12-01',
        periodEnd: '2026-12-29',
        issuedAt: '2026-12-29T14:00:00.000Z',
        revokedAt: null,
      }),
      analytics: async (actor: { roles: string[] }) => {
        if (!actor.roles.includes('admin'))
          throw new IdentityError('forbidden', 'Access denied');
        return {
          verifiedMembers: 10,
          activeTutors: 2,
          completedSessions: 8,
          approvedResources: 4,
          activeAnnouncements: 1,
          openReports: 1,
          activeStrikes: 0,
          recordedTips: 2,
        };
      },
      listSessionHistory: async (actor: { roles: string[] }) => {
        if (!actor.roles.includes('admin'))
          throw new IdentityError('forbidden', 'Access denied');
        return [];
      },
      createReport: async () => ({
        id: reportId,
        status: 'open',
        evidenceSnapshot: { targetType: 'study_post' },
      }),
    },
  } as unknown as IdentityHttpRuntime;
  return { app: createApp(() => runtime) };
}

const headers = {
  Origin: origin,
  'Content-Type': 'application/json',
  'x-user': 'learner',
};

test('enforces auth, origin checks, and admin RBAC on safety routes', async () => {
  const { app } = setup();
  expect((await app.request('/api/safety/sponsorship')).status).toBe(401);
  expect(
    (
      await app.request('/api/safety/reports', {
        method: 'POST',
        headers: { ...headers, Origin: 'https://evil.example.test' },
        body: JSON.stringify({
          targetType: 'study_post',
          targetId: methodId,
          category: 'spam',
          details: null,
        }),
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await app.request('/api/safety/admin/analytics', {
        headers: { 'x-user': 'learner' },
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await app.request('/api/safety/admin/analytics', {
        headers: { 'x-user': 'admin' },
      })
    ).status,
  ).toBe(200);
});

test('preserves block errors and validates QR tip recording and certificate verification', async () => {
  const blocked = setup({ forbidden: true });
  expect(
    (
      await blocked.app.request('/api/safety/tips/methods/tutor-1', {
        headers: { 'x-user': 'learner' },
      })
    ).status,
  ).toBe(403);

  const { app } = setup();
  const form = new FormData();
  form.set(
    'payload',
    JSON.stringify({
      tutorId: 'tutor-1',
      sessionId: null,
      tipMethodId: methodId,
      isAnonymous: true,
      amount: 100,
      referenceCode: 'QR1',
    }),
  );
  const tipRes = await app.request('/api/safety/tips', {
    method: 'POST',
    headers: { Origin: origin, 'x-user': 'learner' },
    body: form,
  });
  expect(tipRes.status).toBe(201);

  const verifyRes = await app.request(
    '/api/safety/certificates/verify/TC-2026-0001',
    { headers: { 'x-user': 'learner' } },
  );
  expect(verifyRes.status).toBe(200);
  expect(await verifyRes.json()).toMatchObject({
    status: 'valid',
    certificateCode: 'TC-2026-0001',
  });
});
