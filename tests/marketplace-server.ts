// Isolated test server. No environment database or external services are used.

import type { IdentityHttpRuntime } from '../apps/api/src/identity-routes';
import { createApp } from '../apps/api/src/index';
import { createFixtureMarketplace } from '../packages/infrastructure/src/testing/fixture-db';

const webPort = Number(process.env.PLAYWRIGHT_WEB_PORT ?? 4173);
const apiPort = Number(process.env.PLAYWRIGHT_API_PORT ?? 4174);
const previewFixtures = process.env.TECHCONNECT_PREVIEW_FIXTURE === '1';

const { marketplace, classroom, community, safety } =
  await createFixtureMarketplace();

const previewTutorSeed = [
  {
    userId: 'tutor',
    displayName: 'Ada Tutor',
    headline:
      'Data structures, C pointers, recursion, and clean debugging walkthroughs.',
    slugs: ['programming', 'software-development'],
    accepting: true,
    onlineForInstant: true,
    favorite: true,
    rating: 4.9,
    completedHours: 64,
  },
  {
    userId: 'preview-carlo',
    displayName: 'Carlo Mendoza',
    headline:
      'Full-stack TypeScript, SQL joins, and REST API design for capstone teams.',
    slugs: ['programming', 'software-development', 'industrial-design'],
    accepting: true,
    onlineForInstant: true,
    favorite: false,
    rating: 4.8,
    completedHours: 48,
  },
  {
    userId: 'preview-bianca',
    displayName: 'Bianca Santos',
    headline:
      'Digital logic, KiCad schematics, and microcontroller breadboard troubleshooting.',
    slugs: ['programming', 'electronics', 'circuit-design'],
    accepting: true,
    onlineForInstant: false,
    favorite: false,
    rating: 5.0,
    completedHours: 52,
  },
  {
    userId: 'preview-rafael',
    displayName: 'Rafael Cruz',
    headline:
      'Object-oriented Python/Java labs, unit testing, and algorithm tracing.',
    slugs: ['programming', 'software-development', 'automotive'],
    accepting: true,
    onlineForInstant: true,
    favorite: false,
    rating: 4.7,
    completedHours: 39,
  },
  {
    userId: 'preview-mika',
    displayName: 'Mika Reyes',
    headline:
      'Embedded C/Arduino firmware, sensor calibration, and PCB layout reviews.',
    slugs: ['programming', 'electronics', 'circuit-design'],
    accepting: true,
    onlineForInstant: false,
    favorite: true,
    rating: 4.9,
    completedHours: 41,
  },
  {
    userId: 'preview-paolo',
    displayName: 'Paolo Villanueva',
    headline:
      'Shop floor CAD/CAM fundamentals, process planning, and quality control SPC.',
    slugs: [
      'programming',
      'mechanical-systems',
      'manufacturing',
      'quality-control',
    ],
    accepting: true,
    onlineForInstant: false,
    favorite: false,
    rating: 4.6,
    completedHours: 27,
  },
  {
    userId: 'preview-trisha',
    displayName: 'Trisha Lim',
    headline:
      'Git workflows, agile sprint planning, and thesis documentation formatting.',
    slugs: [
      'programming',
      'project-management',
      'software-development',
      'fashion-design',
    ],
    accepting: true,
    onlineForInstant: true,
    favorite: false,
    rating: 4.8,
    completedHours: 35,
  },
  {
    userId: 'preview-kenji',
    displayName: 'Kenji Tan',
    headline:
      'Database normalization, PostgreSQL indexing, and backend query optimization.',
    slugs: ['programming', 'software-development'],
    accepting: false,
    onlineForInstant: false,
    favorite: false,
    rating: 4.9,
    completedHours: 58,
  },
  {
    userId: 'preview-hannah',
    displayName: 'Hannah Bautista',
    headline:
      'First-year programming fundamentals, flowcharts, arrays, and exam review.',
    slugs: ['programming', 'garments'],
    accepting: true,
    onlineForInstant: true,
    favorite: false,
    rating: 4.9,
    completedHours: 44,
  },
  {
    userId: 'preview-marco',
    displayName: 'Marco De Leon',
    headline:
      'Systems integration, shell scripting, and Linux tooling for CIT labs.',
    slugs: ['programming', 'software-development', 'mechanical-systems'],
    accepting: true,
    onlineForInstant: false,
    favorite: false,
    rating: 4.7,
    completedHours: 23,
  },
] as const;

type PreviewRole = 'learner' | 'tutor' | 'admin';

const previewAccounts: Record<
  PreviewRole,
  {
    userId: string;
    roles: PreviewRole[];
    email: string;
    displayName: string;
    program: string;
    yearLevel: '1' | '2' | '3' | '4' | 'alumni';
    bio: string;
  }
> = {
  learner: {
    userId: 'viewer',
    roles: ['learner'],
    email: 'learner@techconnect.test',
    displayName: 'Viewer',
    program: 'SLSU CIT',
    yearLevel: '2',
    bio: 'Computer Engineering sophomore reviewing C pointers and embedded labs.',
  },
  tutor: {
    userId: 'tutor',
    roles: ['learner', 'tutor'],
    email: 'tutor@techconnect.test',
    displayName: 'Ada Tutor',
    program: 'SLSU CIT',
    yearLevel: '3',
    bio: 'Verified peer tutor for Programming, Software Development, and Circuit Design.',
  },
  admin: {
    userId: 'admin',
    roles: ['learner', 'admin'],
    email: 'admin@techconnect.test',
    displayName: 'Campus Admin',
    program: 'SLSU CIT',
    yearLevel: '4',
    bio: 'Safety coordinator and academic commons moderator.',
  },
};

const completedPreviewId = '33333333-3333-4333-8333-333333333333';

function parsePreviewRole(headers: Headers): PreviewRole {
  const cookie = headers.get('cookie') ?? '';
  const match = /(?:^|;\s*)tc_preview_role=(learner|tutor|admin)\b/.exec(
    cookie,
  );
  return (match?.[1] as PreviewRole | undefined) ?? 'learner';
}

function getActiveAccount(headers: Headers) {
  return previewAccounts[parsePreviewRole(headers)];
}

const previewProfileOverrides = new Map<
  string,
  {
    displayName: string;
    program: string;
    yearLevel: '1' | '2' | '3' | '4' | 'alumni';
    bio: string | null;
  }
>();

const previewNotifications = [
  {
    id: '44444444-4444-4444-8444-444444444001',
    type: 'booking_request',
    title: 'Upcoming session starts soon',
    message:
      'Embedded Systems Lab Review classroom is live with Excalidraw & audio.',
    relatedEntityId: '11111111-1111-4111-8111-111111111111',
    readAt: null as string | null,
    createdAt: '2026-12-31T02:15:00.000Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444002',
    type: 'commons_reply',
    title: 'Ada Tutor replied to your thread',
    message:
      'Accepted answer on Pointer arithmetic vs array indexing in C lab 3?',
    relatedEntityId: 'preview-post-1',
    readAt: null as string | null,
    createdAt: '2026-12-30T11:30:00.000Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444003',
    type: 'session_reminder',
    title: 'Session summary ready',
    message:
      'C Pointers & Dynamic Memory Tracing finished — rate or tip your tutor.',
    relatedEntityId: completedPreviewId,
    readAt: '2026-12-29T09:00:00.000Z' as string | null,
    createdAt: '2026-12-29T08:00:00.000Z',
  },
];

const previewAdminReports = [
  {
    id: '99999999-9999-4999-8999-999999999001',
    reporterId: 'preview-carlo',
    targetType: 'study_post',
    targetId: 'preview-post-flagged-1',
    category: 'off_platform_solicitation',
    details: 'Post includes an unallowlisted external chat invite link.',
    evidenceSnapshot: {
      targetType: 'study_post',
      body: 'Message me on t.me/fast_homework for answers',
      offPlatformWarnings: ['t.me'],
    },
    status: 'open' as 'open' | 'reviewing' | 'actioned' | 'dismissed',
    reviewedBy: null as string | null,
    reviewedAt: null as string | null,
    resolutionNote: null as string | null,
    createdAt: '2026-12-30T14:00:00.000Z',
  },
];

const previewPendingResources = [
  {
    id: '77777777-7777-4777-8777-777777777001',
    subjectId: '',
    subjectName: 'Circuit Design',
    uploaderId: 'preview-bianca',
    uploaderDisplayName: 'Bianca Santos',
    title: 'KiCad 8 Footprint Verification Checklist',
    description: 'Pre-fabrication DRC and silkscreen clearance checklist.',
    originalFilename: 'kicad-footprint-checklist.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 142000,
    moderationStatus: 'pending' as string,
  },
];

const previewFlaggedCommons = [
  {
    id: '88888888-8888-4888-8888-888888888001',
    targetType: 'post' as const,
    authorDisplayName: 'Anonymous Peer',
    title: 'Need urgent help with thesis group',
    body: 'DM me via chat.example.org/group for paid assistance.',
    moderationStatus: 'flagged',
  },
];
const previewDeletedReplyIds = new Set<string>();

const previewSessionLogs = new Map<
  string,
  {
    authorId: string;
    topicsCovered: string;
    accomplishments: string | null;
    homework: string | null;
    nextSteps: string | null;
  }[]
>();
const previewSessionReviews = new Map<
  string,
  {
    id: string;
    reviewerId: string;
    revieweeId: string;
    rating: number;
    comment: string | null;
    tags: string[];
  }[]
>([[completedPreviewId, []]]);

let pendingOtpRole: PreviewRole = 'learner';
const actor = { userId: 'viewer', roles: ['learner'], emailVerified: true };
const runtime = {
  marketplace,
  classroom,
  community,
  safety,
  allowedOrigins: [`http://127.0.0.1:${webPort}`],
  policy: {
    version: 'v1',
    privacyUrl: 'https://example.test/privacy',
    termsUrl: 'https://example.test/terms',
  },
  sessionActor: async (headers: Headers) => {
    const acct = getActiveAccount(headers);
    return {
      userId: acct.userId,
      roles: acct.roles,
      emailVerified: true,
    };
  },
  service: {
    ownProfile: async (current: { userId: string }) => {
      const override = previewProfileOverrides.get(current.userId);
      if (override) return { userId: current.userId, ...override };
      const acct = Object.values(previewAccounts).find(
        (a) => a.userId === current.userId,
      );
      return acct
        ? {
            userId: acct.userId,
            displayName: acct.displayName,
            program: acct.program,
            yearLevel: acct.yearLevel,
            bio: acct.bio,
          }
        : null;
    },
    updateProfile: async (
      current: { userId: string },
      targetId: string,
      input: {
        displayName: string;
        program: string;
        yearLevel: '1' | '2' | '3' | '4' | 'alumni';
        bio: string | null;
      },
    ) => {
      if (current.userId !== targetId) throw new Error('Forbidden');
      const next = { userId: targetId, ...input };
      previewProfileOverrides.set(targetId, input);
      return next;
    },
  },
  authHandler: async (request: Request) => {
    const reqUrl = new URL(request.url);
    if (
      request.method === 'POST' &&
      reqUrl.pathname.endsWith('/email-otp/send-verification-otp')
    ) {
      const body = (await request.json().catch(() => ({}))) as {
        email?: string;
      };
      const email = (body.email ?? '').trim().toLowerCase();
      if (email === 'tutor@techconnect.test') pendingOtpRole = 'tutor';
      else if (email === 'admin@techconnect.test') pendingOtpRole = 'admin';
      else pendingOtpRole = 'learner';
      return Response.json({ status: true });
    }
    if (
      request.method === 'POST' &&
      reqUrl.pathname.endsWith('/sign-in/email-otp')
    ) {
      const body = (await request.json().catch(() => ({}))) as {
        email?: string;
      };
      const email = (body.email ?? '').trim().toLowerCase();
      const role: PreviewRole =
        email === 'tutor@techconnect.test'
          ? 'tutor'
          : email === 'admin@techconnect.test'
            ? 'admin'
            : email === 'learner@techconnect.test'
              ? 'learner'
              : pendingOtpRole;
      const acct = previewAccounts[role];
      return new Response(
        JSON.stringify({
          session: {
            id: `test-session-${role}`,
            userId: acct.userId,
            expiresAt: '2099-01-01T00:00:00Z',
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
            token: `test-${role}`,
          },
          user: {
            id: acct.userId,
            name: acct.displayName,
            email: acct.email,
            emailVerified: true,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
          },
        }),
        {
          headers: {
            'Content-Type': 'application/json',
            'Set-Cookie': `tc_preview_role=${role}; Path=/; SameSite=Lax`,
          },
        },
      );
    }
    if (request.method === 'POST' && reqUrl.pathname.endsWith('/sign-out')) {
      return new Response(JSON.stringify({ success: true }), {
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': 'tc_preview_role=learner; Path=/; SameSite=Lax',
        },
      });
    }
    const acct = getActiveAccount(request.headers);
    const profileOverride = previewProfileOverrides.get(acct.userId);
    const displayName = profileOverride?.displayName ?? acct.displayName;
    return Response.json({
      session: {
        id: `test-session-${acct.userId}`,
        userId: acct.userId,
        expiresAt: '2099-01-01T00:00:00Z',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        token: `test-${acct.userId}`,
      },
      user: {
        id: acct.userId,
        name: displayName,
        email: acct.email,
        emailVerified: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    });
  },
} as unknown as IdentityHttpRuntime;

const app = createApp(() => runtime);

const previewCommonsSeed = [
  {
    id: 'preview-post-1',
    slug: 'programming',
    authorId: 'preview-carlo',
    authorDisplayName: 'Carlo Mendoza',
    postType: 'question' as const,
    title: 'Pointer arithmetic vs array indexing in C lab 3?',
    body: 'Trying to trace why ptr++ advances by 4 bytes on int arrays while *(ptr + 1) reads the next element cleanly.\n\nint arr[4] = {10, 20, 30, 40};\nint *ptr = arr;',
    acceptedReplyId: 'preview-reply-1',
    honorCodeAcceptedAt: '2026-12-29T08:00:00.000Z',
    moderationStatus: 'approved',
    helpfulCount: 6,
    viewerVoted: false,
    createdAt: '2026-12-29T08:00:00.000Z',
    offPlatformWarnings: [],
  },
  {
    id: 'preview-post-2',
    slug: 'circuit-design',
    authorId: 'preview-bianca',
    authorDisplayName: 'Bianca Santos',
    postType: 'study_note' as const,
    title: 'Quick checklist for pull-up resistors on I2C buses',
    body: 'Keep 4.7k ohm pull-ups near the MCU pins for clean 3.3V edges. Check bus capacitance if running longer jumper wires on breadboards.',
    acceptedReplyId: null,
    honorCodeAcceptedAt: '2026-12-29T10:00:00.000Z',
    moderationStatus: 'approved',
    helpfulCount: 4,
    viewerVoted: false,
    createdAt: '2026-12-29T10:00:00.000Z',
    offPlatformWarnings: [],
  },
  {
    id: 'preview-post-3',
    slug: 'software-development',
    authorId: 'preview-kenji',
    authorDisplayName: 'Kenji Tan',
    postType: 'reviewer_pack' as const,
    title: 'PostgreSQL EXPLAIN ANALYZE quick notes for capstone teams',
    body: 'Compare sequential scans vs B-tree index scans before submitting your schema migration.',
    acceptedReplyId: null,
    honorCodeAcceptedAt: '2026-12-29T11:30:00.000Z',
    moderationStatus: 'approved',
    helpfulCount: 9,
    viewerVoted: true,
    createdAt: '2026-12-29T11:30:00.000Z',
    offPlatformWarnings: [],
  },
];

const previewResourceSeed = [
  {
    id: 'preview-res-1',
    slug: 'programming',
    uploaderId: 'tutor',
    uploaderDisplayName: 'Ada Tutor',
    title: 'C Pointers & Dynamic Memory Reviewer',
    description:
      'Step-by-step diagrams covering stack frames, malloc/free, and pointer arithmetic.',
    originalFilename: 'c-pointers-reviewer.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 245760,
    moderationStatus: 'approved',
    downloadCount: 42,
  },
  {
    id: 'preview-res-2',
    slug: 'circuit-design',
    uploaderId: 'preview-bianca',
    uploaderDisplayName: 'Bianca Santos',
    title: 'ESP32 I2C Pull-Up Reference Schematic',
    description:
      'KiCad annotated schematic showing 3.3V pull-up sizing and decoupling layout.',
    originalFilename: 'esp32-i2c-schematic.png',
    mimeType: 'image/png',
    sizeBytes: 184320,
    moderationStatus: 'approved',
    downloadCount: 28,
  },
  {
    id: 'preview-res-3',
    slug: 'software-development',
    uploaderId: 'preview-carlo',
    uploaderDisplayName: 'Carlo Mendoza',
    title: 'SQL Joins & Indexing Cheatsheet',
    description:
      'Concise SQL reference for inner/left joins, composite indexes, and query plans.',
    originalFilename: 'sql-joins-code-cheatsheet.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 152400,
    moderationStatus: 'approved',
    downloadCount: 37,
  },
  {
    id: 'preview-res-4',
    slug: 'electronics',
    uploaderId: 'preview-mika',
    uploaderDisplayName: 'Mika Reyes',
    title: 'Op-Amp Lab Calibration Worksheet',
    description:
      'Pre-lab calculation steps and oscilloscope probe checklist for Electronics 2.',
    originalFilename: 'opamp-calibration-lab.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 198400,
    moderationStatus: 'approved',
    downloadCount: 19,
  },
  {
    id: 'preview-res-5',
    slug: 'mechanical-systems',
    uploaderId: 'preview-paolo',
    uploaderDisplayName: 'Paolo Villanueva',
    title: 'GD&T Tolerance Callout Quick Guide',
    description:
      'Visual reference sheet for datum targets, flatness, and concentricity symbols.',
    originalFilename: 'gdt-tolerance-guide.png',
    mimeType: 'image/png',
    sizeBytes: 210400,
    moderationStatus: 'approved',
    downloadCount: 14,
  },
  {
    id: 'preview-res-6',
    slug: 'project-management',
    uploaderId: 'preview-trisha',
    uploaderDisplayName: 'Trisha Lim',
    title: 'CIT Capstone Sprint & Test Matrix Template',
    description:
      'Lightweight milestone checklist for weekly capstone reviews and QA sign-offs.',
    originalFilename: 'capstone-sprint-matrix.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 128000,
    moderationStatus: 'approved',
    downloadCount: 31,
  },
];

Bun.serve({
  hostname: '127.0.0.1',
  port: apiPort,
  fetch: async (request) => {
    const url = new URL(request.url);
    const activeRole = parsePreviewRole(request.headers);
    const activeAccount = getActiveAccount(request.headers);

    if (previewFixtures && url.pathname === '/api/preview/role') {
      if (request.method === 'GET') {
        return Response.json({
          available: true,
          role: activeRole,
          accounts: Object.entries(previewAccounts).map(([role, acct]) => ({
            role,
            email: acct.email,
            displayName: acct.displayName,
            roles: acct.roles,
          })),
        });
      }
      if (request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as {
          role?: string;
        };
        const nextRole: PreviewRole =
          body.role === 'tutor' || body.role === 'admin'
            ? body.role
            : 'learner';
        return new Response(
          JSON.stringify({ available: true, role: nextRole }),
          {
            headers: {
              'Content-Type': 'application/json',
              'Set-Cookie': `tc_preview_role=${nextRole}; Path=/; SameSite=Lax`,
            },
          },
        );
      }
    }

    if (
      previewFixtures &&
      request.method === 'GET' &&
      url.pathname === '/api/marketplace/notifications'
    ) {
      return Response.json(previewNotifications);
    }

    if (
      previewFixtures &&
      request.method === 'PUT' &&
      url.pathname.startsWith('/api/marketplace/notifications/') &&
      url.pathname.endsWith('/read')
    ) {
      const id = url.pathname.split('/')[4];
      const match = previewNotifications.find((n) => n.id === id);
      if (match) match.readAt = new Date().toISOString();
      return Response.json({ ok: true });
    }

    if (
      previewFixtures &&
      url.pathname.startsWith(`/api/classroom/${completedPreviewId}`)
    ) {
      const subPath = url.pathname.slice(
        `/api/classroom/${completedPreviewId}`.length,
      );
      if (subPath === '' && request.method === 'GET') {
        return Response.json({
          id: completedPreviewId,
          learnerId: 'viewer',
          tutorId: 'tutor',
          status: 'completed',
          allowObservers: false,
          startsAt: '2026-12-20T06:00:00.000Z',
          endsAt: '2026-12-20T07:00:00.000Z',
          completedAt: '2026-12-20T07:00:00.000Z',
          serverNow: new Date().toISOString(),
          role:
            activeRole === 'tutor'
              ? 'tutor'
              : activeRole === 'admin'
                ? 'observer'
                : 'learner',
          canWriteMessages: false,
          canWriteWhiteboard: false,
          canJoinVideo: false,
        });
      }
      if (subPath === '/messages' && request.method === 'GET') {
        return Response.json([
          {
            id: 'msg-completed-1',
            senderId: 'viewer',
            body: 'Thanks for walking through valgrind memory leak checks!',
            createdAt: '2026-12-20T06:45:00.000Z',
          },
          {
            id: 'msg-completed-2',
            senderId: 'tutor',
            body: 'Anytime! Remember to match every malloc with free before returning.',
            createdAt: '2026-12-20T06:52:00.000Z',
          },
        ]);
      }
      if (subPath === '/whiteboard' && request.method === 'GET') {
        return Response.json({ version: 2, elements: [], grid: false });
      }
      if (subPath === '/observers' && request.method === 'GET') {
        return Response.json([]);
      }
      if (subPath === '/assets' && request.method === 'GET') {
        return Response.json([
          {
            id: '33333333-3333-4333-8333-333333333101',
            uploadedBy: 'tutor',
            originalName: 'pointer-heap-diagram.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 184320,
          },
        ]);
      }
      if (subPath === '/logs') {
        if (request.method === 'GET') {
          return Response.json(
            previewSessionLogs.get(completedPreviewId) ?? [],
          );
        }
        if (request.method === 'PUT') {
          if (activeRole === 'admin') {
            return Response.json(
              { title: 'Access denied', status: 403 },
              { status: 403 },
            );
          }
          const body = (await request.json()) as {
            topicsCovered: string;
            accomplishments: string | null;
            homework: string | null;
            nextSteps: string | null;
          };
          const list = previewSessionLogs.get(completedPreviewId) ?? [];
          const next = [
            ...list.filter((l) => l.authorId !== activeAccount.userId),
            { authorId: activeAccount.userId, ...body },
          ];
          previewSessionLogs.set(completedPreviewId, next);
          return Response.json({ ok: true });
        }
      }
      if (subPath === '/reviews') {
        if (request.method === 'GET') {
          return Response.json(
            previewSessionReviews.get(completedPreviewId) ?? [],
          );
        }
        if (request.method === 'POST') {
          if (activeRole === 'admin') {
            return Response.json(
              { title: 'Access denied', status: 403 },
              { status: 403 },
            );
          }
          const body = (await request.json()) as {
            rating: number;
            comment: string | null;
            tags: string[];
          };
          const list = previewSessionReviews.get(completedPreviewId) ?? [];
          list.push({
            id: crypto.randomUUID(),
            reviewerId: activeAccount.userId,
            revieweeId: activeAccount.userId === 'tutor' ? 'viewer' : 'tutor',
            rating: body.rating,
            comment: body.comment,
            tags: body.tags,
          });
          previewSessionReviews.set(completedPreviewId, list);
          return Response.json({ ok: true }, { status: 201 });
        }
      }
    }

    if (previewFixtures && activeRole === 'admin') {
      if (
        request.method === 'GET' &&
        url.pathname === '/api/safety/admin/analytics'
      ) {
        return Response.json({
          verifiedMembers: 28,
          activeTutors: 10,
          completedSessions: 24,
          approvedResources: 6,
          activeAnnouncements: 1,
          openReports: previewAdminReports.filter((r) => r.status === 'open')
            .length,
          activeStrikes: 1,
          recordedTips: 5,
        });
      }
      if (
        request.method === 'GET' &&
        url.pathname === '/api/safety/admin/reports'
      ) {
        return Response.json(previewAdminReports);
      }
      if (
        request.method === 'POST' &&
        url.pathname.startsWith('/api/safety/admin/reports/') &&
        url.pathname.endsWith('/resolve')
      ) {
        const id = url.pathname.split('/')[5];
        const body = (await request.json()) as {
          status: 'reviewing' | 'actioned' | 'dismissed';
          resolutionNote: string | null;
        };
        const target = previewAdminReports.find((r) => r.id === id);
        if (target) {
          target.status = body.status;
          target.resolutionNote = body.resolutionNote;
          target.reviewedBy = activeAccount.userId;
          target.reviewedAt = new Date().toISOString();
        }
        return Response.json({ id, status: body.status });
      }
      if (
        request.method === 'GET' &&
        url.pathname === '/api/safety/admin/sessions'
      ) {
        return Response.json([
          {
            id: '11111111-1111-4111-8111-111111111111',
            topicTitle: 'Embedded Systems Lab Review',
            subjectName: 'Programming',
            tutorId: 'tutor',
            tutorDisplayName: 'Ada Tutor',
            learnerId: 'viewer',
            learnerDisplayName: 'Viewer',
            mode: 'scheduled',
            status: 'in_progress',
            startsAt: '2026-12-31T03:00:00.000Z',
            endsAt: '2026-12-31T04:00:00.000Z',
            reportCount: 0,
          },
          {
            id: completedPreviewId,
            topicTitle: 'C Pointers & Dynamic Memory Tracing',
            subjectName: 'Programming',
            tutorId: 'tutor',
            tutorDisplayName: 'Ada Tutor',
            learnerId: 'viewer',
            learnerDisplayName: 'Viewer',
            mode: 'scheduled',
            status: 'completed',
            startsAt: '2026-12-20T06:00:00.000Z',
            endsAt: '2026-12-20T07:00:00.000Z',
            reportCount: 0,
          },
          {
            id: '33333333-3333-4333-8333-333333333334',
            topicTitle: 'KiCad Schematic DRC Walkthrough',
            subjectName: 'Circuit Design',
            tutorId: 'preview-bianca',
            tutorDisplayName: 'Bianca Santos',
            learnerId: 'preview-carlo',
            learnerDisplayName: 'Carlo Mendoza',
            mode: 'scheduled',
            status: 'cancelled',
            startsAt: '2026-12-22T02:00:00.000Z',
            endsAt: '2026-12-22T03:00:00.000Z',
            reportCount: 1,
          },
        ]);
      }
      if (
        request.method === 'GET' &&
        url.pathname === '/api/community/admin/resources'
      ) {
        return Response.json(
          previewPendingResources.filter(
            (r) => r.moderationStatus === 'pending',
          ),
        );
      }
      if (
        request.method === 'POST' &&
        url.pathname.startsWith('/api/community/admin/resources/') &&
        url.pathname.endsWith('/review')
      ) {
        const id = url.pathname.split('/')[5];
        const body = (await request.json()) as { decision: string };
        const item = previewPendingResources.find((r) => r.id === id);
        if (item) item.moderationStatus = body.decision;
        return Response.json({ id, status: body.decision });
      }
      if (
        request.method === 'GET' &&
        url.pathname === '/api/community/admin/commons/flagged'
      ) {
        return Response.json(
          previewFlaggedCommons.filter((c) => c.moderationStatus === 'flagged'),
        );
      }
      if (
        request.method === 'POST' &&
        url.pathname.startsWith('/api/community/admin/commons/') &&
        url.pathname.endsWith('/review')
      ) {
        const id = url.pathname.split('/')[5];
        const body = (await request.json()) as { decision: string };
        const item = previewFlaggedCommons.find((c) => c.id === id);
        if (item) item.moderationStatus = body.decision;
        return Response.json({ id, status: body.decision });
      }
      if (
        request.method === 'GET' &&
        url.pathname === '/api/identity/admin/verifications'
      ) {
        return Response.json([]);
      }
    }

    if (
      previewFixtures &&
      request.method === 'GET' &&
      url.pathname === '/api/marketplace/bookings'
    ) {
      if (activeRole === 'admin') {
        return Response.json([]);
      }
      const previewActor = {
        userId: activeAccount.userId,
        roles: activeAccount.roles,
        emailVerified: true,
      };
      const [real, subjects] = await Promise.all([
        marketplace.bookings(previewActor),
        marketplace.subjects(previewActor),
      ]);
      const bySlug = new Map(subjects.map((s) => [s.slug, s]));
      const mapped = real.map((b) =>
        b.topicTitle === 'Live Classroom Fixture'
          ? {
              ...b,
              topicTitle: 'Embedded Systems Lab Review',
              problemDescription:
                'I2C pull-up resistor sizing and logic analyzer timing walkthrough',
              hasAttachment: b.hasAttachment ?? false,
            }
          : { ...b, hasAttachment: b.hasAttachment ?? false },
      );
      if (activeRole === 'tutor') {
        return Response.json([
          ...mapped,
          {
            id: 'preview-tutor-req-1',
            tutorId: 'tutor',
            learnerId: 'viewer',
            subjectId:
              bySlug.get('programming')?.id ?? mapped[0]?.subjectId ?? '',
            topicTitle: 'STM32 DMA Ring Buffer & UART Interrupts',
            problemDescription:
              'Need help debugging RX overrun flags during continuous serial reads.',
            mode: 'scheduled',
            startsAt: '2027-01-12T06:00:00.000Z',
            endsAt: '2027-01-12T07:00:00.000Z',
            honorAcceptedAt: '2026-12-29T08:00:00.000Z',
            status: 'requested',
            hasAttachment: false,
          },
          {
            id: completedPreviewId,
            tutorId: 'tutor',
            learnerId: 'viewer',
            subjectId:
              bySlug.get('programming')?.id ?? mapped[0]?.subjectId ?? '',
            topicTitle: 'C Pointers & Dynamic Memory Tracing',
            problemDescription:
              'Walked through heap allocation diagrams and valgrind leak checks.',
            mode: 'scheduled',
            startsAt: '2026-12-20T06:00:00.000Z',
            endsAt: '2026-12-20T07:00:00.000Z',
            honorAcceptedAt: '2026-12-19T08:00:00.000Z',
            status: 'completed',
            hasAttachment: false,
          },
          {
            id: 'preview-tutor-done-2',
            tutorId: 'tutor',
            learnerId: 'preview-carlo',
            subjectId:
              bySlug.get('circuit-design')?.id ?? mapped[0]?.subjectId ?? '',
            topicTitle: 'KiCad 4-Layer Ground Plane & Decoupling Layout',
            problemDescription:
              'Reviewed return paths and thermal relief pads before Gerber export.',
            mode: 'scheduled',
            startsAt: '2026-12-18T02:00:00.000Z',
            endsAt: '2026-12-18T04:00:00.000Z',
            honorAcceptedAt: '2026-12-17T08:00:00.000Z',
            status: 'completed',
            hasAttachment: false,
          },
        ]);
      }
      return Response.json([
        ...mapped,
        {
          id: 'preview-booking-2',
          tutorId: 'preview-carlo',
          learnerId: 'viewer',
          subjectId:
            bySlug.get('software-development')?.id ??
            mapped[0]?.subjectId ??
            '',
          topicTitle: 'PostgreSQL Joins & Query Plan Review',
          problemDescription:
            'Optimizing multi-table joins and composite indexes for the CIT inventory capstone.',
          mode: 'scheduled',
          startsAt: '2027-01-12T06:00:00.000Z',
          endsAt: '2027-01-12T07:00:00.000Z',
          honorAcceptedAt: '2026-12-29T08:00:00.000Z',
          status: 'requested',
          hasAttachment: false,
        },
        {
          id: completedPreviewId,
          tutorId: 'tutor',
          learnerId: 'viewer',
          subjectId:
            bySlug.get('programming')?.id ?? mapped[0]?.subjectId ?? '',
          topicTitle: 'C Pointers & Dynamic Memory Tracing',
          problemDescription:
            'Walked through heap allocation diagrams and valgrind leak checks.',
          mode: 'scheduled',
          startsAt: '2026-12-20T06:00:00.000Z',
          endsAt: '2026-12-20T07:00:00.000Z',
          honorAcceptedAt: '2026-12-19T08:00:00.000Z',
          status: 'completed',
          hasAttachment: false,
        },
        {
          id: 'preview-booking-4',
          tutorId: 'preview-bianca',
          learnerId: 'viewer',
          subjectId:
            bySlug.get('circuit-design')?.id ?? mapped[0]?.subjectId ?? '',
          topicTitle: 'KiCad Schematic DRC Walkthrough',
          problemDescription: 'Rescheduled due to lab equipment maintenance.',
          mode: 'scheduled',
          startsAt: '2026-12-22T02:00:00.000Z',
          endsAt: '2026-12-22T03:00:00.000Z',
          honorAcceptedAt: '2026-12-21T08:00:00.000Z',
          status: 'cancelled',
          hasAttachment: false,
        },
      ]);
    }
    if (
      previewFixtures &&
      request.method === 'GET' &&
      url.pathname === '/api/community/resources/mine'
    ) {
      if (activeRole === 'admin') {
        return Response.json([]);
      }
      const realPending = await community.listOwnPendingResources({
        userId: activeAccount.userId,
        roles: activeAccount.roles,
        emailVerified: true,
      });
      const seededMine = previewPendingResources
        .filter(
          (r) =>
            r.uploaderId === activeAccount.userId &&
            r.moderationStatus === 'pending',
        )
        .map((r) => ({ ...r, downloadCount: 0 }));
      return Response.json([...realPending, ...seededMine]);
    }
    if (
      previewFixtures &&
      request.method === 'DELETE' &&
      url.pathname.startsWith('/api/community/resources/')
    ) {
      const resourceId = url.pathname.split('/').pop() ?? '';
      const approvedIdx = previewResourceSeed.findIndex(
        (r) => r.id === resourceId,
      );
      if (approvedIdx >= 0) {
        if (activeRole !== 'admin') {
          return Response.json(
            { title: 'Access denied', status: 403 },
            { status: 403 },
          );
        }
        previewResourceSeed.splice(approvedIdx, 1);
        return Response.json({ ok: true });
      }
      const pendingIdx = previewPendingResources.findIndex(
        (r) => r.id === resourceId,
      );
      if (pendingIdx >= 0) {
        const pendingItem = previewPendingResources[pendingIdx];
        if (
          activeRole !== 'admin' &&
          (pendingItem.uploaderId !== activeAccount.userId ||
            pendingItem.moderationStatus !== 'pending')
        ) {
          return Response.json(
            { title: 'Access denied', status: 403 },
            { status: 403 },
          );
        }
        previewPendingResources.splice(pendingIdx, 1);
        return Response.json({ ok: true });
      }
    }
    if (
      previewFixtures &&
      request.method === 'GET' &&
      url.pathname === '/api/community/resources'
    ) {
      const subjects = await marketplace.subjects(actor);
      const bySlug = new Map(subjects.map((s) => [s.slug, s]));
      const subjectId = url.searchParams.get('subjectId') ?? '';
      const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
      const items = previewResourceSeed
        .map((r) => {
          const subject = bySlug.get(r.slug);
          return {
            ...r,
            subjectId: subject?.id ?? '',
            subjectName: subject?.name ?? r.slug,
          };
        })
        .filter((r) => {
          if (subjectId && r.subjectId !== subjectId) return false;
          if (
            q &&
            !r.title.toLowerCase().includes(q) &&
            !r.description.toLowerCase().includes(q) &&
            !r.subjectName.toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        });
      return Response.json(items);
    }
    if (
      previewFixtures &&
      request.method === 'GET' &&
      url.pathname === '/api/community/commons/posts'
    ) {
      const subjects = await marketplace.subjects(actor);
      const bySlug = new Map(subjects.map((s) => [s.slug, s]));
      const subjectId = url.searchParams.get('subjectId') ?? '';
      const postType = url.searchParams.get('postType') ?? '';
      const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
      const items = previewCommonsSeed
        .map((p) => {
          const subject = bySlug.get(p.slug);
          return {
            ...p,
            subjectId: subject?.id ?? '',
            subjectName: subject?.name ?? p.slug,
          };
        })
        .filter((p) => {
          if (subjectId && p.subjectId !== subjectId) return false;
          if (postType && p.postType !== postType) return false;
          if (
            q &&
            !p.title.toLowerCase().includes(q) &&
            !p.body.toLowerCase().includes(q) &&
            !p.authorDisplayName.toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        });
      return Response.json(items);
    }
    if (
      previewFixtures &&
      request.method === 'DELETE' &&
      url.pathname.startsWith('/api/community/commons/posts/preview-post-')
    ) {
      const postId = url.pathname.split('/').pop() ?? '';
      const idx = previewCommonsSeed.findIndex((p) => p.id === postId);
      if (idx >= 0) {
        const post = previewCommonsSeed[idx];
        if (activeRole !== 'admin' && post.authorId !== activeAccount.userId) {
          return Response.json(
            { title: 'Access denied', status: 403 },
            { status: 403 },
          );
        }
        previewCommonsSeed.splice(idx, 1);
        return Response.json({ ok: true });
      }
    }
    if (
      previewFixtures &&
      request.method === 'DELETE' &&
      url.pathname === '/api/community/commons/replies/preview-reply-1'
    ) {
      if (activeRole !== 'admin' && activeAccount.userId !== 'tutor') {
        return Response.json(
          { title: 'Access denied', status: 403 },
          { status: 403 },
        );
      }
      previewDeletedReplyIds.add('preview-reply-1');
      return Response.json({ ok: true });
    }
    if (
      previewFixtures &&
      request.method === 'GET' &&
      url.pathname.startsWith('/api/community/commons/posts/preview-post-')
    ) {
      const id = url.pathname.split('/').pop() ?? '';
      const subjects = await marketplace.subjects(actor);
      const bySlug = new Map(subjects.map((s) => [s.slug, s]));
      const found = previewCommonsSeed.find((p) => p.id === id);
      if (found) {
        const subject = bySlug.get(found.slug);
        return Response.json({
          post: {
            ...found,
            subjectId: subject?.id ?? '',
            subjectName: subject?.name ?? found.slug,
          },
          replies: [
            {
              id: 'preview-reply-1',
              postId: found.id,
              authorId: 'tutor',
              authorDisplayName: 'Ada Tutor',
              body: 'Because ptr is typed as int *, incrementing it adds sizeof(int) (4 bytes on 32/64-bit targets). *(ptr + 1) dereferences the element at offset +4 bytes.',
              moderationStatus: 'approved',
              helpfulCount: 4,
              viewerVoted: true,
              authorIsAcceptingTutor: true,
              createdAt: '2026-12-29T08:15:00.000Z',
              offPlatformWarnings: [],
            },
          ].filter((r) => !previewDeletedReplyIds.has(r.id)),
        });
      }
    }
    if (
      previewFixtures &&
      request.method === 'GET' &&
      url.pathname === '/api/marketplace/tutors'
    ) {
      const subjects = await marketplace.subjects(actor);
      const bySlug = new Map(subjects.map((s) => [s.slug, s]));
      const subjectId = url.searchParams.get('subjectId') ?? '';
      const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
      const favOnly = url.searchParams.get('favoritesOnly') === 'true';
      const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'));

      const filtered = previewTutorSeed
        .map((t) => ({
          ...t,
          subjects: t.slugs
            .map((slug) => bySlug.get(slug))
            .filter((s): s is NonNullable<typeof s> => Boolean(s))
            .map((s) => ({ id: s.id, name: s.name })),
        }))
        .filter((t) => {
          if (subjectId && !t.subjects.some((s) => s.id === subjectId))
            return false;
          if (favOnly && !t.favorite) return false;
          if (
            q &&
            !t.displayName.toLowerCase().includes(q) &&
            !t.headline.toLowerCase().includes(q) &&
            !t.subjects.some((s) => s.name.toLowerCase().includes(q))
          ) {
            return false;
          }
          return true;
        });

      const start = (page - 1) * 9;
      return Response.json({
        items: filtered.slice(start, start + 9),
        page,
        hasMore: filtered.length > start + 9,
      });
    }
    return app.fetch(request);
  },
});
