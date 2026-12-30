import { expect, test } from 'bun:test';
import { readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { CommunityService } from '@techconnect/application';
import { drizzle } from 'drizzle-orm/pglite';
import { DrizzleCommunityRepository } from './community-repository';
import * as schema from './db/schema';

test('runs community migrations and enforces resource approvals, atomic downloads, announcements, and commons in Postgres', async () => {
  const pg = new PGlite({ extensions: { btree_gist, pg_trgm } });
  const directory = new URL('./db/migrations/', import.meta.url);
  for (const file of (await readdir(directory))
    .filter((f) => /^\d+.*\.sql$/.test(f))
    .sort())
    await pg.exec(await Bun.file(new URL(file, directory)).text());

  const subjectRes = await pg.query<{ id: string }>(
    `select id from subjects where slug = 'programming'`,
  );
  const subjectId = subjectRes.rows[0]?.id;
  if (!subjectId) throw new Error('Seeded subject missing');

  await pg.exec(`
    insert into "user" (id, name, email, email_verified, updated_at) values
      ('learner-1', 'Learner', 'learner@example.test', true, now()),
      ('tutor-1', 'Tutor', 'tutor@example.test', true, now()),
      ('admin-1', 'Admin', 'admin@example.test', true, now()),
      ('blocked-1', 'Blocked', 'blocked@example.test', true, now());
    insert into profiles (user_id, display_name, program, year_level, is_verified_member) values
      ('learner-1', 'Learner One', 'CIT', '2', true),
      ('tutor-1', 'Tutor One', 'CIT', '3', true),
      ('admin-1', 'Admin One', 'CIT', '4', true),
      ('blocked-1', 'Blocked One', 'CIT', '1', true);
    insert into user_roles (user_id, role) values
      ('learner-1', 'learner'), ('tutor-1', 'tutor'), ('admin-1', 'admin'), ('blocked-1', 'learner');
    insert into tutor_profiles (user_id, headline, is_verified_tutor, is_accepting_bookings)
      values ('tutor-1', 'Programming help', true, true);
    insert into user_blocks (blocker_id, blocked_id) values ('learner-1', 'blocked-1');
  `);

  const db = drizzle(pg, { schema });
  let clockNow = new Date('2026-12-29T12:00:00Z');
  const service = new CommunityService(
    new DrizzleCommunityRepository(db as never),
    {
      store: async () => '11111111-1111-4111-8111-111111111111.pdf',
      remove: async () => {},
      sign: async (_k, name) => `https://signed.example.test/${name}`,
    },
    { now: () => clockNow, id: () => crypto.randomUUID() },
  );

  const learner = {
    userId: 'learner-1',
    roles: ['learner'] as const,
    emailVerified: true,
  };
  const tutor = {
    userId: 'tutor-1',
    roles: ['tutor'] as const,
    emailVerified: true,
  };
  const admin = {
    userId: 'admin-1',
    roles: ['admin'] as const,
    emailVerified: true,
  };
  const blocked = {
    userId: 'blocked-1',
    roles: ['learner'] as const,
    emailVerified: true,
  };

  // Resources: pending until admin approval, atomic download count, blocked enforcement
  const uploaded = await service.uploadResource(
    learner,
    {
      subjectId,
      title: 'C Pointers Guide',
      description: 'Memory notes',
      filename: 'pointers.pdf',
      bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
    },
    'corr-1',
  );
  expect(uploaded.moderationStatus).toBe('pending');
  expect(await service.listResources(tutor, {})).toHaveLength(0);
  await service.reviewResource(admin, uploaded.id, 'approved', 'corr-2');
  expect(await service.listResources(tutor, { q: 'Pointers' })).toHaveLength(1);
  expect(await service.listResources(blocked, {})).toHaveLength(0);

  const dl1 = await service.downloadResource(tutor, uploaded.id);
  const dl2 = await service.downloadResource(tutor, uploaded.id);
  expect(dl1.downloadCount).toBe(1);
  expect(dl2.downloadCount).toBe(2);
  await expect(
    service.downloadResource(blocked, uploaded.id),
  ).rejects.toMatchObject({ code: 'forbidden' });

  // Announcements: pinned ordering and auto-expiry
  await service.createAnnouncement(
    admin,
    {
      title: 'General Info',
      content: 'Lab open',
      isPinned: false,
      expiresAt: new Date('2026-12-29T13:00:00Z'),
    },
    'corr-3',
  );
  await service.createAnnouncement(
    admin,
    {
      title: 'Pinned Policy',
      content: 'Honor code required',
      isPinned: true,
      expiresAt: null,
    },
    'corr-4',
  );
  const active = await service.listAnnouncements(learner);
  expect(active.map((a) => a.title)).toEqual(['Pinned Policy', 'General Info']);
  clockNow = new Date('2026-12-29T14:00:00Z');
  const afterExpiry = await service.listAnnouncements(learner);
  expect(afterExpiry.map((a) => a.title)).toEqual(['Pinned Policy']);

  // Commons: Flagged Taglish vs clean, votes, accept answer + tutor invite, blocks
  const post = await service.createPost(
    learner,
    {
      subjectId,
      postType: 'question',
      title: 'Pa-help po sa arrays',
      body: 'See https://github.com/slsu/arrays and https://untrusted.example.net/x',
      honorConfirmed: true,
    },
    'corr-5',
  );
  expect(post.moderationStatus).toBe('approved');
  expect(post.offPlatformWarnings).toEqual(['untrusted.example.net']);
  expect(await service.listPosts(blocked, {})).toHaveLength(0);

  const flagged = await service.createPost(
    blocked,
    {
      subjectId,
      postType: 'question',
      title: 'Answers',
      body: 'PM me on telegram @leak for paid exam answers',
      honorConfirmed: true,
    },
    'corr-6',
  );
  expect(flagged.moderationStatus).toBe('flagged');
  expect(await service.listFlaggedCommons(admin)).toHaveLength(1);

  const reply = await service.createReply(
    tutor,
    post.id,
    {
      body: 'Here is a clean walkthrough https://stackoverflow.com/questions/1',
    },
    'corr-7',
  );
  await service.votePost(tutor, post.id, true, 'corr-8');
  await service.votePost(tutor, post.id, true, 'corr-8b');
  await service.voteReply(learner, reply.id, true, 'corr-9');

  const thread = await service.getPostThread(learner, post.id);
  expect(thread.post.helpfulCount).toBe(1);
  expect(thread.replies[0]?.helpfulCount).toBe(1);

  const accepted = await service.acceptReply(
    learner,
    post.id,
    reply.id,
    'corr-10',
  );
  expect(accepted.showTutorInvitePrompt).toBe(true);

  expect(await service.listPosts(tutor, {})).toHaveLength(1);
  await expect(
    service.votePost(blocked, post.id, true, 'corr-11'),
  ).rejects.toMatchObject({ code: 'forbidden' });
  await expect(
    service.voteReply(blocked, reply.id, true, 'corr-12'),
  ).rejects.toMatchObject({ code: 'forbidden' });

  await pg.exec(
    `insert into user_blocks (blocker_id, blocked_id) values ('learner-1', 'tutor-1')`,
  );
  const postListAfterBlock = await service.listPosts(learner, {});
  expect(postListAfterBlock[0]?.acceptedReplyId).toBeNull();
  const threadAfterBlock = await service.getPostThread(learner, post.id);
  expect(threadAfterBlock.post.acceptedReplyId).toBeNull();
  expect(threadAfterBlock.replies).toHaveLength(0);

  await pg.close();
});
