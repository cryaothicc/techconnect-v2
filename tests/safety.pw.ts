import { expect, type Page, test } from '@playwright/test';

const methodId = '88888888-8888-4888-8888-888888888888';
const reportId = '99999999-9999-4999-8999-999999999999';

async function mockSafetyApi(page: Page, admin = false) {
  let reportStatus: 'open' | 'actioned' = 'open';
  const sentTips: unknown[] = [];

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path === '/api/auth/get-session') {
      await route.fulfill({
        json: {
          session: {
            id: 'session',
            userId: 'viewer',
            expiresAt: '2099-01-01T00:00:00Z',
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
            token: 'test',
          },
          user: {
            id: 'viewer',
            name: 'Viewer',
            email: 'viewer@example.test',
            emailVerified: true,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
          },
        },
      });
      return;
    }

    if (path === '/api/identity/me') {
      await route.fulfill({
        json: {
          userId: 'viewer',
          roles: admin ? ['learner', 'admin'] : ['learner'],
          profile: null,
        },
      });
      return;
    }

    if (path === '/api/safety/sponsorship') {
      await route.fulfill({
        json: {
          kofiUrl: 'https://ko-fi.com/techconnect',
          githubSponsorsUrl: 'https://github.com/sponsors/techconnect',
          platformQrEnabled: true,
        },
      });
      return;
    }

    if (path === '/api/safety/sponsorship/qr') {
      await route.fulfill({
        json: { url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' },
      });
      return;
    }

    if (path === '/api/safety/tips/methods/tutor') {
      await route.fulfill({
        json: [
          {
            id: methodId,
            tutorId: 'tutor',
            provider: 'qr_ph',
            displayLabel: 'Ada QR Ph',
            isPrimary: true,
            isActive: true,
            hasQr: true,
          },
        ],
      });
      return;
    }

    if (path === `/api/safety/tips/methods/tutor/${methodId}/qr`) {
      await route.fulfill({
        json: { url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' },
      });
      return;
    }

    if (path === '/api/safety/tips/sent') {
      await route.fulfill({ json: sentTips });
      return;
    }

    if (path === '/api/safety/tips' && request.method() === 'POST') {
      sentTips.push({
        id: 'tip-1',
        sessionId: null,
        tutorId: 'tutor',
        tutorDisplayName: 'Ada Tutor',
        tipMethodId: methodId,
        isAnonymous: true,
        amount: 250,
        currency: 'PHP',
        referenceCode: 'QR-77',
        status: 'pending',
        createdAt: '2026-12-29T14:00:00.000Z',
      });
      await route.fulfill({
        status: 201,
        json: {
          id: 'tip-1',
          status: 'pending',
          amount: 250,
          currency: 'PHP',
          isAnonymous: true,
        },
      });
      return;
    }

    if (path === '/api/safety/certificates/verify/TC-2026-1234') {
      await route.fulfill({
        json: {
          status: 'valid',
          certificateCode: 'TC-2026-1234',
          tutorDisplayName: 'Ada Tutor',
          totalCompletedSessions: 8,
          totalCompletedMinutes: 480,
          periodStart: '2026-12-01',
          periodEnd: '2026-12-29',
          issuedAt: '2026-12-29T14:00:00.000Z',
          revokedAt: null,
        },
      });
      return;
    }

    if (path === '/api/safety/strikes/me') {
      await route.fulfill({ json: [] });
      return;
    }

    if (path === '/api/safety/admin/analytics') {
      await route.fulfill({
        json: {
          verifiedMembers: 24,
          activeTutors: 6,
          completedSessions: 18,
          approvedResources: 9,
          activeAnnouncements: 2,
          openReports: reportStatus === 'open' ? 1 : 0,
          activeStrikes: reportStatus === 'actioned' ? 1 : 0,
          recordedTips: 4,
        },
      });
      return;
    }

    if (path === '/api/safety/admin/reports') {
      await route.fulfill({
        json: [
          {
            id: reportId,
            reporterId: 'learner-2',
            targetType: 'study_post',
            targetId: 'post-1',
            category: 'off_platform_solicitation',
            details: 'Moved to telegram',
            evidenceSnapshot: {
              targetType: 'study_post',
              body: 'PM me on https://t.me/spam',
              offPlatformWarnings: ['t.me'],
            },
            status: reportStatus,
            reviewedBy: reportStatus === 'actioned' ? 'viewer' : null,
            reviewedAt:
              reportStatus === 'actioned' ? '2026-12-29T14:05:00.000Z' : null,
            resolutionNote:
              reportStatus === 'actioned' ? 'Issued warning' : null,
            createdAt: '2026-12-29T14:00:00.000Z',
          },
        ],
      });
      return;
    }

    if (path === `/api/safety/admin/reports/${reportId}/resolve`) {
      reportStatus = 'actioned';
      await route.fulfill({ json: { id: reportId, status: 'actioned' } });
      return;
    }

    await route.fulfill({ json: {} });
  });
}

test('tip modal reveals signed QR Ph image, supports sponsorship links/QR, and verifies certificates', async ({
  page,
}) => {
  await mockSafetyApi(page);
  await page.goto('/support');

  await page.getByRole('tab', { name: 'Support app' }).click();
  await expect(
    page.getByRole('link', { name: 'Support on Ko-fi' }),
  ).toHaveAttribute('href', 'https://ko-fi.com/techconnect');
  await expect(
    page.getByRole('link', { name: 'GitHub Sponsors' }),
  ).toHaveAttribute('href', 'https://github.com/sponsors/techconnect');

  await page.getByRole('button', { name: 'Show Platform QR Ph' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Platform QR Ph modal' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close Platform QR' }).click();

  await page.getByRole('tab', { name: 'Tip a tutor' }).click();
  await page.getByRole('button', { name: 'Enter tutor ID manually' }).click();
  await page.getByLabel('Tutor ID').fill('tutor');
  await page.getByRole('button', { name: 'Load tip methods' }).click();
  await expect(page.getByText('Ada QR Ph (qr_ph) · Primary')).toBeVisible();

  await page.getByRole('button', { name: 'Open tip QR modal' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Tutor tip modal' }),
  ).toBeVisible();
  await page.getByLabel('Amount (PHP)').fill('250');
  await page.getByLabel('Reference code (optional)').fill('QR-77');
  await page
    .getByLabel('Send anonymously (hides your identity from the tutor)')
    .check();
  await page.getByRole('button', { name: 'Record tip' }).click();
  await expect(page.getByText(/Ada Tutor · PHP 250\.00/)).toBeVisible();

  await page.getByRole('tab', { name: 'Verify certificate' }).click();
  await page.getByLabel('Certificate code').fill('TC-2026-1234');
  await page.getByRole('button', { name: 'Verify code' }).click();
  await expect(
    page.getByText(/Status: VALID · Ada Tutor · 8 sessions \(480 mins\)/),
  ).toBeVisible();
});

test('admin safety dashboard displays analytics, frozen report snapshots, and resolves strikes', async ({
  page,
}) => {
  await mockSafetyApi(page, true);
  await page.goto('/safety');

  await page.getByRole('tab', { name: /Admin/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Admin Analytics Dashboard' }),
  ).toBeVisible();
  await expect(page.getByText('24')).toBeVisible();
  await page.getByText('View raw evidence').click();
  await expect(page.getByText(/offPlatformWarnings/)).toBeVisible();

  await page.getByPlaceholder('Resolution note').fill('Issued warning');
  await page.getByPlaceholder('Optional strike user ID').fill('bad-user');
  await page
    .getByPlaceholder('Strike reason')
    .fill('Off-platform solicitation');
  await page.getByRole('button', { name: 'Update report' }).click();
  await expect(
    page.getByText('study_post (off_platform_solicitation) · actioned'),
  ).toBeVisible();
});

test('real API and PostgreSQL persist QR Ph tip flow and sponsorship config', async ({
  page,
}) => {
  await page.goto('/support');
  await page.getByRole('tab', { name: 'Support app' }).click();
  await expect(
    page.getByRole('link', { name: 'Support on Ko-fi' }),
  ).toBeVisible();

  await page.getByRole('tab', { name: 'Tip a tutor' }).click();
  await page.getByRole('button', { name: 'Enter tutor ID manually' }).click();
  await page.getByLabel('Tutor ID').fill('tutor');
  await page.getByRole('button', { name: 'Load tip methods' }).click();
  await expect(page.getByText('Ada QR Ph (qr_ph) · Primary')).toBeVisible();

  await page.getByRole('button', { name: 'Open tip QR modal' }).click();
  await page.getByLabel('Amount (PHP)').fill('100');
  await page
    .getByLabel('Send anonymously (hides your identity from the tutor)')
    .check();
  await page.getByRole('button', { name: 'Record tip' }).click();
  await expect(page.getByText(/Ada Tutor · PHP 100\.00/)).toBeVisible();
});
