import { expect, type Page, test } from '@playwright/test';

const subject = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Programming',
  slug: 'programming',
};
const cards = Array.from({ length: 10 }, (_, i) => ({
  userId: 'tutor-' + i,
  displayName: 'Tutor ' + i,
  headline: 'Programming help',
  subjects: [{ id: subject.id, name: subject.name }],
  accepting: true,
  onlineForInstant: true,
  favorite: false,
}));
async function mockApi(page: Page, tutor = false) {
  let favorite = false;
  let blocked = false;
  let booking: unknown;
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    let data: unknown = {};
    if (path === '/api/auth/get-session')
      data = {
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
      };
    else if (path === '/api/identity/me')
      data = {
        userId: 'viewer',
        roles: tutor ? ['learner', 'tutor'] : ['learner'],
        profile: null,
      };
    else if (path === '/api/identity/policy')
      data = {
        version: 'v1',
        privacyUrl: 'https://example.test/privacy',
        termsUrl: 'https://example.test/terms',
      };
    else if (path === '/api/marketplace/subjects') data = [subject];
    else if (path === '/api/marketplace/tutors') {
      const second = url.searchParams.get('page') === '2';
      data = {
        items: (blocked ? [] : second ? cards.slice(9) : cards.slice(0, 9)).map(
          (c) => ({
            ...c,
            favorite,
          }),
        ),
        page: second ? 2 : 1,
        hasMore: !blocked && !second,
      };
    } else if (path.startsWith('/api/marketplace/favorites/')) {
      favorite = true;
      data = { ok: true };
    } else if (
      path === '/api/marketplace/bookings' &&
      request.method() === 'POST'
    ) {
      booking = request.postDataJSON();
      data = { id: 'booking' };
    } else if (
      path === '/api/marketplace/bookings' ||
      path === '/api/marketplace/notifications'
    )
      data = [];
    else if (
      path.startsWith('/api/marketplace/availability/') &&
      request.method() === 'GET'
    )
      data = { weekly: [], overrides: [] };
    else if (
      path === '/api/marketplace/tutor-profile' &&
      request.method() === 'GET'
    )
      data = null;
    else if (path.startsWith('/api/marketplace/')) data = { ok: true };
    await route.fulfill({ json: data });
  });
  return {
    getBooking: () => booking,
    block: () => {
      blocked = true;
    },
  };
}
test('topic-first discovery, private favorites, pagination and booking', async ({
  page,
}) => {
  const mock = await mockApi(page);
  await page.goto('/tutors');
  await expect(
    page.getByRole('heading', { name: 'Find Tutors' }),
  ).toBeVisible();
  await expect(page.locator('article')).toHaveCount(9);
  await expect(page.getByLabel('Subject')).toHaveValue(subject.id);
  await page.getByRole('button', { name: 'Save favorite' }).first().click();
  await expect(page.getByRole('status')).toContainText('private favorites');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Book tutor' }).click();
  await page.getByLabel('Topic', { exact: true }).fill('Loops');
  await page.getByLabel('Problem', { exact: true }).fill('Help with loops');
  await page
    .getByLabel('Start (Asia/Manila, scheduled only)')
    .fill('2027-01-10T09:00');
  await page.getByLabel('I confirm the honor code.').check();
  await page.getByRole('button', { name: 'Submit booking' }).click();
  await expect(page.getByRole('status')).toContainText('Booking submitted');
  expect(mock.getBooking()).toMatchObject({
    topicTitle: 'Loops',
    honorConfirmed: true,
    mode: 'scheduled',
    startsAt: '2027-01-10T01:00:00.000Z',
  });
});
test('clears stale cards and booking details when blocked results are refreshed', async ({
  page,
}) => {
  const mock = await mockApi(page);
  await page.goto('/tutors');
  await expect(page.locator('article')).toHaveCount(9);
  await page.getByRole('button', { name: 'Book tutor' }).first().click();
  await expect(
    page.getByRole('heading', { name: 'Book Tutor 0' }),
  ).toBeVisible();
  mock.block();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('article')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Book Tutor 0' })).toHaveCount(
    0,
  );
  await expect(page.getByText('No tutors found.')).toBeVisible();
});
test('real API and PostgreSQL support discovery and booking', async ({
  page,
}) => {
  await page.goto('/tutors');
  await expect(page.getByRole('heading', { name: 'Ada Tutor' })).toBeVisible();
  const removeFavorite = page.getByRole('button', { name: 'Remove favorite' });
  if (await removeFavorite.isVisible()) {
    await removeFavorite.click();
    await expect(
      page.getByRole('button', { name: 'Save favorite' }),
    ).toBeVisible();
  }
  await page.getByRole('button', { name: 'Save favorite' }).click();
  await expect(removeFavorite).toBeVisible();
  await removeFavorite.click();
  await expect(
    page.getByRole('button', { name: 'Save favorite' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Book tutor' }).click();
  await page.getByLabel('Topic', { exact: true }).fill('Database joins');
  await page.getByLabel('Problem', { exact: true }).fill('Help with joins');
  const dayOffset = (page.viewportSize()?.width ?? 1280) < 1024 ? 4 : 3;
  const date = new Date(Date.now() + dayOffset * 86400000 + 8 * 3600000)
    .toISOString()
    .slice(0, 10);
  await page
    .getByLabel('Start (Asia/Manila, scheduled only)')
    .fill(date + 'T10:00');
  await page.getByLabel('I confirm the honor code.').check();
  await page.getByRole('button', { name: 'Submit booking' }).click();
  await expect(page.getByRole('status')).toContainText('Booking submitted');
  await page.getByRole('link', { name: 'My bookings' }).click();
  await expect(
    page.getByRole('heading', { name: 'Database joins' }).first(),
  ).toBeVisible();
  await expect(page.getByText(/scheduled · requested/).first()).toBeVisible();
});
test('tutor can edit Manila availability', async ({ page }) => {
  await mockApi(page, true);
  await page.goto('/availability');
  await expect(
    page.getByRole('heading', { name: 'Weekly availability' }),
  ).toBeVisible();
  await expect(page.getByLabel('Sunday start')).toHaveValue('07:00');
  await page.getByLabel('Sunday start').fill('08:00');
  await page.getByRole('button', { name: 'Save weekly hours' }).click();
  await expect(page.getByRole('status')).toContainText('Saved');
});
