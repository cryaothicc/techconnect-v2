import { expect, test } from 'bun:test';
import { readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { ClassroomService } from '@techconnect/application';
import { drizzle } from 'drizzle-orm/pglite';
import { DrizzleClassroomRepository } from './classroom-repository';
import * as schema from './db/schema';

test('runs classroom migrations, dual-consent, optimistic board concurrency, logs, and reviews in Postgres', async () => {
  const pg = new PGlite({ extensions: { btree_gist, pg_trgm } });
  const directory = new URL('./db/migrations/', import.meta.url);
  for (const file of (await readdir(directory))
    .filter((f) => /^\d+.*\.sql$/.test(f))
    .sort())
    await pg.exec(await Bun.file(new URL(file, directory)).text());

  const sessionId = '11111111-1111-4111-8111-111111111111';
  const subjectRes = await pg.query<{ id: string }>(
    `select id from subjects where slug = 'programming'`,
  );
  const subjectId = subjectRes.rows[0]?.id;
  if (!subjectId) throw new Error('Seeded subject missing');

  await pg.exec(`
    insert into "user" (id, name, email, email_verified, updated_at) values
      ('learner-1', 'Learner', 'learner@example.test', true, now()),
      ('tutor-1', 'Tutor', 'tutor@example.test', true, now()),
      ('observer-1', 'Observer', 'observer@example.test', true, now());
    insert into profiles (user_id, display_name, program, year_level, is_verified_member) values
      ('learner-1', 'Learner One', 'CIT', '2', true),
      ('tutor-1', 'Tutor One', 'CIT', '3', true),
      ('observer-1', 'Observer One', 'CIT', '1', true);
    insert into user_roles (user_id, role) values
      ('learner-1', 'learner'), ('tutor-1', 'tutor'), ('observer-1', 'learner');
    insert into tutoring_sessions (
      id, tutor_id, learner_id, subject_id, mode, status, topic_title, problem_description,
      scheduled_start, scheduled_end, honor_code_accepted_at
    ) values (
      '${sessionId}', 'tutor-1', 'learner-1', '${subjectId}', 'scheduled', 'in_progress',
      'Graphs', 'BFS help', now() - interval '10 minutes', now() + interval '50 minutes', now()
    );
  `);

  const allowRes = await pg.query<{ allow_observers: boolean }>(
    `select allow_observers from tutoring_sessions where id = '${sessionId}'`,
  );
  expect(allowRes.rows[0]?.allow_observers).toBe(false);

  const db = drizzle(pg, { schema });
  const repo = new DrizzleClassroomRepository(db as never);
  const removedCalls: string[] = [];
  const service = new ClassroomService(
    repo,
    {
      issue: async ({ observer }) => ({
        token: observer ? 'obs-jwt' : 'part-jwt',
        url: 'wss://livekit.example.test',
      }),
      remove: async (_room, userId) => {
        removedCalls.push(userId);
      },
      close: async () => {},
    },
    { now: () => new Date(), id: () => crypto.randomUUID() },
    {
      store: async () => '22222222-2222-4222-8222-222222222222.png',
      remove: async () => {},
      sign: async (_key, name) =>
        `https://signed.example.test/${name ?? 'asset'}`,
    },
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
  const observer = {
    userId: 'observer-1',
    roles: ['learner'] as const,
    emailVerified: true,
  };

  // Observers disabled by default
  await expect(
    service.requestObserver(observer, sessionId, 'corr-1'),
  ).rejects.toMatchObject({ code: 'forbidden' });

  // Enable observers and require dual consent
  await service.setObservers(learner, sessionId, true, 'corr-2');
  await service.requestObserver(observer, sessionId, 'corr-3');
  await service.decideObserver(
    learner,
    sessionId,
    'observer-1',
    'approve',
    'corr-4',
  );
  await expect(service.join(observer, sessionId)).rejects.toMatchObject({
    code: 'forbidden',
  });
  await service.decideObserver(
    tutor,
    sessionId,
    'observer-1',
    'approve',
    'corr-5',
  );
  expect((await service.join(observer, sessionId)).token).toBe('obs-jwt');

  // Whiteboard optimistic concurrency
  const v1 = await service.saveWhiteboard(
    tutor,
    sessionId,
    { elements: [{ id: 'a', type: 'text' }], grid: true },
    0,
  );
  expect(v1.version).toBe(1);
  await expect(
    service.saveWhiteboard(
      learner,
      sessionId,
      { elements: [], grid: false },
      0,
    ),
  ).rejects.toMatchObject({ code: 'conflict' });
  expect((await service.whiteboard(observer, sessionId))?.grid).toBe(true);

  // Messages and assets
  await service.sendMessage(learner, sessionId, 'Hello tutor');
  expect(await service.messages(observer, sessionId)).toHaveLength(1);
  const asset = await service.uploadAsset(
    tutor,
    sessionId,
    'notes.png',
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  );
  expect(
    (await service.downloadAsset(learner, sessionId, asset.id)).url,
  ).toContain('notes.png');

  // Instant revoke terminates reads and triggers removal
  await service.decideObserver(
    tutor,
    sessionId,
    'observer-1',
    'revoke',
    'corr-6',
  );
  expect(removedCalls).toEqual(['observer-1']);
  await expect(service.messages(observer, sessionId)).rejects.toMatchObject({
    code: 'forbidden',
  });
  await expect(service.whiteboard(observer, sessionId)).rejects.toMatchObject({
    code: 'forbidden',
  });

  // Complete session and record logs + review with tags
  await pg.exec(
    `update tutoring_sessions set status = 'completed', ended_at = now() where id = '${sessionId}'`,
  );
  await service.saveLog(tutor, sessionId, {
    topicsCovered: 'BFS traversal',
    accomplishments: 'Implemented queue',
    homework: null,
    nextSteps: 'DFS',
  });
  expect(await service.logs(learner, sessionId)).toHaveLength(1);
  await service.review(learner, sessionId, {
    rating: 5,
    comment: 'Very clear',
    tags: ['clear_explanations', 'on_time'],
  });
  expect(await service.reviews(learner, sessionId)).toHaveLength(1);

  await pg.close();
});
