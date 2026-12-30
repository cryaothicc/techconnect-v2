import { expect, type Page, test } from '@playwright/test';

const sessionId = '11111111-1111-4111-8111-111111111111';

async function mockClassroomApi(
  page: Page,
  options?: { status?: 'in_progress' | 'completed'; expiringSoon?: boolean },
) {
  let allowObservers = false;
  let observerStatus: 'pending' | 'approved' | 'revoked' = 'pending';
  let learnerApprovedAt: string | null = null;
  const tutorApprovedAt: string | null = '2026-12-29T01:55:00.000Z';
  let board = { version: 0, elements: [] as unknown[], grid: false };
  const messages: {
    id: string;
    senderId: string;
    body: string;
    createdAt: string;
  }[] = [];
  const logs: unknown[] = [];
  const reviews: unknown[] = [];

  const serverNow = new Date('2026-12-29T02:00:00.000Z');
  const endsAt = options?.expiringSoon
    ? new Date(serverNow.getTime() + 4 * 60000).toISOString()
    : new Date(serverNow.getTime() + 50 * 60000).toISOString();
  const status = options?.status ?? 'in_progress';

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

    if (path === `/api/classroom/${sessionId}`) {
      await route.fulfill({
        json: {
          id: sessionId,
          learnerId: 'viewer',
          tutorId: 'tutor',
          status,
          allowObservers,
          startsAt: '2026-12-29T01:00:00.000Z',
          endsAt,
          completedAt:
            status === 'completed' ? '2026-12-29T01:30:00.000Z' : null,
          serverNow: serverNow.toISOString(),
          role: 'learner',
          canWriteMessages: status === 'in_progress',
          canWriteWhiteboard: status === 'in_progress',
          canJoinVideo: status === 'in_progress',
        },
      });
      return;
    }

    if (path === `/api/classroom/${sessionId}/observers/settings`) {
      allowObservers = Boolean(request.postDataJSON().allow);
      await route.fulfill({ json: { ok: true } });
      return;
    }

    if (path === `/api/classroom/${sessionId}/observers`) {
      await route.fulfill({
        json: allowObservers
          ? [
              {
                userId: 'observer-1',
                status: observerStatus,
                learnerApprovedAt,
                tutorApprovedAt,
              },
            ]
          : [],
      });
      return;
    }

    if (path === `/api/classroom/${sessionId}/observers/observer-1`) {
      const decision = request.postDataJSON().decision;
      if (decision === 'approve') {
        learnerApprovedAt = serverNow.toISOString();
        observerStatus = 'approved';
      } else {
        observerStatus = 'revoked';
      }
      await route.fulfill({
        json: {
          userId: 'observer-1',
          status: observerStatus,
          learnerApprovedAt,
          tutorApprovedAt,
        },
      });
      return;
    }

    if (path === `/api/classroom/${sessionId}/whiteboard`) {
      if (request.method() === 'PUT') {
        const body = request.postDataJSON() as {
          elements: unknown[];
          grid: boolean;
          version: number;
        };
        board = {
          elements: body.elements,
          grid: body.grid,
          version: body.version + 1,
        };
        await route.fulfill({ json: { version: board.version } });
        return;
      }
      await route.fulfill({ json: board });
      return;
    }

    if (path === `/api/classroom/${sessionId}/messages`) {
      if (request.method() === 'POST') {
        const msg = {
          id: `msg-${messages.length + 1}`,
          senderId: 'viewer',
          body: String(request.postDataJSON().body),
          createdAt: serverNow.toISOString(),
        };
        messages.push(msg);
        await route.fulfill({ status: 201, json: msg });
        return;
      }
      await route.fulfill({ json: messages });
      return;
    }

    if (path === `/api/classroom/${sessionId}/assets`) {
      await route.fulfill({ json: [] });
      return;
    }

    if (path === `/api/classroom/${sessionId}/logs`) {
      if (request.method() === 'PUT') {
        logs.push({ authorId: 'viewer', ...request.postDataJSON() });
        await route.fulfill({ json: { ok: true } });
        return;
      }
      await route.fulfill({ json: logs });
      return;
    }

    if (path === `/api/classroom/${sessionId}/reviews`) {
      if (request.method() === 'POST') {
        reviews.push({
          id: 'rev-1',
          reviewerId: 'viewer',
          revieweeId: 'tutor',
          ...request.postDataJSON(),
        });
        await route.fulfill({ status: 201, json: { ok: true } });
        return;
      }
      await route.fulfill({ json: reviews });
      return;
    }

    await route.fulfill({ json: {} });
  });

  return { getBoard: () => board };
}

test('classroom shows 5-minute timeout modal, dual-consent observer controls, whiteboard grid/undo, and chat', async ({
  page,
}) => {
  const state = await mockClassroomApi(page, { expiringSoon: true });
  await page.goto(`/classroom/${sessionId}`);

  await expect(
    page.getByRole('dialog', { name: '5-minute session timeout warning' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Acknowledge' }).click();
  await expect(
    page.getByRole('dialog', { name: '5-minute session timeout warning' }),
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'Observer mode' }).click();
  await expect(
    page.getByText('Observers are disabled (default).'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Allow observers' }).click();
  await expect(page.getByText('observer-1 · pending')).toBeVisible();
  await page.getByRole('button', { name: 'Approve observer' }).click();
  await expect(page.getByText('observer-1 · approved')).toBeVisible();
  await page.getByRole('button', { name: 'Revoke observer' }).click();
  await expect(page.getByText('observer-1 · revoked')).toBeVisible();
  await page.getByRole('button', { name: 'Observer mode' }).click();

  await page.getByRole('button', { name: 'Toggle grid' }).click();
  await expect.poll(() => state.getBoard().grid, { timeout: 5000 }).toBe(true);
  await page.getByRole('button', { name: 'Undo' }).first().click();
  await expect.poll(() => state.getBoard().grid, { timeout: 5000 }).toBe(false);

  if ((page.viewportSize()?.width ?? 1280) < 1024) {
    await page.getByRole('button', { name: 'Chat' }).click();
  }
  await page.getByLabel('Chat message').fill('Can we review pointers?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Can we review pointers?')).toBeVisible();
});

test('completed classroom locks chat/whiteboard and saves session log and review with tags', async ({
  page,
}) => {
  await mockClassroomApi(page, { status: 'completed' });
  await page.goto(`/classroom/${sessionId}`);

  await expect(page.getByRole('button', { name: 'Clear' })).toHaveCount(0);

  const isMobile = (page.viewportSize()?.width ?? 1280) < 1024;
  if (isMobile) {
    await page.getByRole('button', { name: 'Chat' }).click();
  }
  await expect(
    page.getByText(
      'Session chat is read-only (24h post-session lock active or observer mode).',
    ),
  ).toBeVisible();

  await page
    .getByRole('button', { name: isMobile ? 'Assets' : 'Session' })
    .click();

  await page.getByLabel('Topics covered').fill('Linked lists');
  await page.getByRole('button', { name: 'Save session log' }).click();
  await expect(page.getByText('Linked lists')).toBeVisible();

  await page.getByLabel('Clear explanations').check();
  await page.getByLabel('On time').check();
  await page.getByLabel('Comment').fill('Great walkthrough');
  await page.getByRole('button', { name: 'Submit review' }).click();
  await expect(page.getByText('Rating: 5/5')).toBeVisible();
  await expect(
    page.getByText('Tags: clear_explanations, on_time'),
  ).toBeVisible();
});

test('real API and PostgreSQL persist classroom chat and whiteboard state', async ({
  page,
}) => {
  await page.goto(`/classroom/${sessionId}`);
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Toggle grid' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  if ((page.viewportSize()?.width ?? 1280) < 1024) {
    await page.getByRole('button', { name: 'Chat' }).click();
  }
  await page.getByLabel('Chat message').fill('Persisted in Postgres');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Persisted in Postgres')).toBeVisible();
});

test('mobile classroom PiP preview collapses, expands, and opens Video tab', async ({
  page,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 1280) >= 1024,
    'Mobile PiP overlay only renders below lg breakpoint',
  );
  await mockClassroomApi(page);
  await page.goto(`/classroom/${sessionId}`);

  await expect(
    page.getByRole('button', { name: 'Open full video view' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Collapse video preview' }).click();
  await expect(
    page.getByRole('button', { name: 'Show video preview' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Show video preview' }).click();
  await page.getByRole('button', { name: 'Open full video view' }).click();
  await expect(
    page.getByRole('button', { name: 'Join video room' }),
  ).toBeVisible();
});
