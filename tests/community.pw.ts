import { expect, type Page, test } from '@playwright/test';

const subject = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Programming',
  slug: 'programming',
};
const resourceId = '22222222-2222-4222-8222-222222222222';
const postId = '33333333-3333-4333-8333-333333333333';
const replyId = '44444444-4444-4444-8444-444444444444';

async function mockCommunityApi(page: Page) {
  let downloadCount = 3;
  let acceptedReplyId: string | null = null;
  let postVotes = 0;
  let postVoted = false;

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
        json: { userId: 'viewer', roles: ['learner'], profile: null },
      });
      return;
    }

    if (path === '/api/marketplace/subjects') {
      await route.fulfill({ json: [subject] });
      return;
    }

    if (path === '/api/community/announcements') {
      await route.fulfill({
        json: [
          {
            id: 'ann-1',
            title: 'Exam Schedule',
            content: 'Finals start Monday',
            publishedBy: 'admin-1',
            isPinned: true,
            publishedAt: '2026-12-29T01:00:00.000Z',
            expiresAt: '2026-12-31T01:00:00.000Z',
          },
        ],
      });
      return;
    }

    if (path === '/api/community/resources' && request.method() === 'GET') {
      await route.fulfill({
        json: [
          {
            id: resourceId,
            uploaderId: 'tutor-1',
            uploaderDisplayName: 'Ada Tutor',
            subjectId: subject.id,
            subjectName: subject.name,
            title: 'Pointers Reviewer PDF',
            description: 'CIT C pointers notes',
            originalFilename: 'pointers.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 2048,
            moderationStatus: 'approved',
            downloadCount,
          },
        ],
      });
      return;
    }

    if (path === `/api/community/resources/${resourceId}/download`) {
      downloadCount += 1;
      await route.fulfill({
        json: {
          url: 'https://signed.example.test/pointers.pdf?download=pointers.pdf',
          downloadCount,
        },
      });
      return;
    }

    if (path === '/api/community/commons/posts' && request.method() === 'GET') {
      await route.fulfill({
        json: [
          {
            id: postId,
            subjectId: subject.id,
            subjectName: subject.name,
            authorId: 'viewer',
            authorDisplayName: 'Viewer',
            postType: 'question',
            title: 'Pa-help po sa recursion',
            body: 'Check https://github.com/slsu/rec and https://chat.example.org/join',
            acceptedReplyId,
            honorCodeAcceptedAt: '2026-12-29T01:00:00.000Z',
            moderationStatus: 'approved',
            helpfulCount: postVotes,
            viewerVoted: postVoted,
            createdAt: '2026-12-29T01:00:00.000Z',
            offPlatformWarnings: ['chat.example.org'],
          },
        ],
      });
      return;
    }

    if (
      path === `/api/community/commons/posts/${postId}` &&
      request.method() === 'GET'
    ) {
      await route.fulfill({
        json: {
          post: {
            id: postId,
            subjectId: subject.id,
            subjectName: subject.name,
            authorId: 'viewer',
            authorDisplayName: 'Viewer',
            postType: 'question',
            title: 'Pa-help po sa recursion',
            body: 'Check https://github.com/slsu/rec and https://chat.example.org/join',
            acceptedReplyId,
            honorCodeAcceptedAt: '2026-12-29T01:00:00.000Z',
            moderationStatus: 'approved',
            helpfulCount: postVotes,
            viewerVoted: postVoted,
            createdAt: '2026-12-29T01:00:00.000Z',
            offPlatformWarnings: ['chat.example.org'],
          },
          replies: [
            {
              id: replyId,
              postId,
              authorId: 'tutor-1',
              authorDisplayName: 'Ada Tutor',
              body: 'Start with the base case https://docs.google.com/document/d/1',
              moderationStatus: 'approved',
              helpfulCount: 1,
              viewerVoted: false,
              authorIsAcceptingTutor: true,
              createdAt: '2026-12-29T01:05:00.000Z',
              offPlatformWarnings: [],
            },
          ],
        },
      });
      return;
    }

    if (path === `/api/community/commons/posts/${postId}/vote`) {
      postVoted = Boolean(request.postDataJSON().helpful);
      postVotes = postVoted ? 1 : 0;
      await route.fulfill({ json: { ok: true } });
      return;
    }

    if (path === `/api/community/commons/posts/${postId}/accept/${replyId}`) {
      acceptedReplyId = replyId;
      await route.fulfill({
        json: {
          acceptedReplyId,
          responderId: 'tutor-1',
          responderDisplayName: 'Ada Tutor',
          showTutorInvitePrompt: true,
        },
      });
      return;
    }

    await route.fulfill({ json: {} });
  });
}

test('resource hub shows approved resources and increments download count', async ({
  page,
}) => {
  await mockCommunityApi(page);
  await page.evaluate(() => {});
  await page.goto('/resources');

  await expect(page.getByText('Pointers Reviewer PDF')).toBeVisible();
  await page.evaluate(() => {
    window.open = () => null;
  });
  await page.getByRole('button', { name: 'Download (3)' }).click();
  await expect(
    page.getByRole('button', { name: 'Download (4)' }),
  ).toBeVisible();
});

test('subject commons shows pinned announcements, warns on off-platform links, and shows tutor invite on accepted answer', async ({
  page,
}) => {
  await mockCommunityApi(page);
  await page.goto('/commons');

  await expect(page.getByText('[Pinned] Exam Schedule')).toBeVisible();
  await expect(page.getByText('Pa-help po sa recursion')).toBeVisible();
  await expect(
    page.getByText(
      /Off-platform link warning: unallowlisted domain\(s\) chat\.example\.org/,
    ),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Open thread' }).click();
  await expect(page.getByText('Ada Tutor')).toBeVisible();
  await page.getByRole('button', { name: 'Accept answer' }).click();
  await expect(
    page.getByText(/Ada Tutor is a verified tutor accepting bookings/),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Book a 1-on-1 session' }),
  ).toBeVisible();
});

test('real API and PostgreSQL persist pinned announcements and commons posts', async ({
  page,
}) => {
  await page.goto('/commons');
  await expect(page.getByText('[Pinned] CIT Orientation')).toBeVisible();

  await page.getByRole('button', { name: 'New post' }).click();
  await page.getByLabel('Post title').fill('SQL indexing question');
  await page
    .getByLabel('Post details')
    .fill('Pa-help po sa GIN index: https://github.com/slsu/sql-notes');
  await page
    .getByLabel('I confirm this follows the CIT Academic Honor Code.')
    .check();
  await page.getByRole('button', { name: 'Publish post' }).click();

  await expect(
    page.getByRole('heading', { name: 'SQL indexing question' }).first(),
  ).toBeVisible();
});
