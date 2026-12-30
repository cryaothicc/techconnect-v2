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
  sessionActor: async () => actor,
  service: { ownProfile: async () => null },
  authHandler: async () =>
    Response.json({
      session: {
        id: 'test-session',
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
    }),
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
    if (
      previewFixtures &&
      request.method === 'GET' &&
      url.pathname === '/api/marketplace/bookings'
    ) {
      const [real, subjects] = await Promise.all([
        marketplace.bookings(actor),
        marketplace.subjects(actor),
      ]);
      const bySlug = new Map(subjects.map((s) => [s.slug, s]));
      const mapped = real.map((b) =>
        b.topicTitle === 'Live Classroom Fixture'
          ? {
              ...b,
              topicTitle: 'Embedded Systems Lab Review',
              problemDescription:
                'I2C pull-up resistor sizing and logic analyzer timing walkthrough',
            }
          : b,
      );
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
        },
        {
          id: 'preview-booking-3',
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
        },
      ]);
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
          ],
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
