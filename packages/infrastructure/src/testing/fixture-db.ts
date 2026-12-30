import { readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import {
  ClassroomService,
  CommunityService,
  MarketplaceService,
  SafetyService,
} from '@techconnect/application';
import { drizzle } from 'drizzle-orm/pglite';
import { DrizzleClassroomRepository } from '../classroom-repository';
import { DrizzleCommunityRepository } from '../community-repository';
import * as schema from '../db/schema';
import { DrizzleMarketplaceRepository } from '../marketplace-repository';
import { DrizzleSafetyRepository } from '../safety-repository';
import { StudentIdCrypto } from '../student-id-crypto';

export const fixtureClassroomSessionId = '11111111-1111-4111-8111-111111111111';

export async function createFixtureMarketplace() {
  const pg = new PGlite({ extensions: { btree_gist, pg_trgm } });
  const directory = new URL('../db/migrations/', import.meta.url);
  for (const file of (await readdir(directory))
    .filter((f) => /^\d+.*\.sql$/.test(f))
    .sort())
    await pg.exec(await Bun.file(new URL(file, directory)).text());
  await pg.exec(`
    insert into "user" (id, name, email, email_verified, updated_at) values
      ('viewer', 'Viewer', 'viewer@example.test', true, now()), ('tutor', 'Tutor', 'tutor@example.test', true, now());
    insert into profiles (user_id, display_name, program, year_level, is_verified_member) values
      ('viewer', 'Viewer', 'CIT', '2', true), ('tutor', 'Ada Tutor', 'CIT', '3', true);
    insert into user_roles (user_id, role) values ('viewer', 'learner'), ('tutor', 'tutor');
    insert into user_consents (user_id, consent_type, policy_version) values
      ('tutor', 'privacy_policy', 'v1'), ('tutor', 'terms_and_honor_code', 'v1'), ('tutor', 'public_tutor_listing', 'v1');
    insert into tutor_profiles (user_id, headline, is_verified_tutor, is_online_for_instant) values ('tutor', 'Programming help', true, true);
    insert into tutor_subjects (tutor_id, subject_id) select 'tutor', id from subjects where slug = 'programming';
    insert into tutor_weekly_availability (tutor_id, day_of_week, start_time, end_time)
      select 'tutor', n, '00:00', '23:59' from generate_series(0, 6) n;
    insert into tutoring_sessions (
      id, tutor_id, learner_id, subject_id, mode, status, topic_title, problem_description,
      scheduled_start, scheduled_end, honor_code_accepted_at
    )
    select '${fixtureClassroomSessionId}', 'tutor', 'viewer', id, 'scheduled', 'in_progress',
      'Live Classroom Fixture', 'Fixture session', now() - interval '10 minutes', now() + interval '50 minutes', now()
    from subjects where slug = 'programming';
  `);
  const db = drizzle(pg, { schema });
  const marketplace = new MarketplaceService(
    new DrizzleMarketplaceRepository(db as never, 'v1'),
    {
      store: async () => {
        throw new Error('No test uploads');
      },
      remove: async () => {},
      sign: async () => '',
    },
    { now: () => new Date(), id: () => crypto.randomUUID() },
  );
  const classroom = new ClassroomService(
    new DrizzleClassroomRepository(db as never),
    {
      issue: async () => ({
        token: 'fixture-livekit-jwt',
        url: 'wss://livekit.example.test',
      }),
      remove: async () => {},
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
  const community = new CommunityService(
    new DrizzleCommunityRepository(db as never),
    {
      store: async () => '33333333-3333-4333-8333-333333333333.pdf',
      remove: async () => {},
      sign: async (_key, name) =>
        `https://signed.example.test/${name}?download=${encodeURIComponent(name)}`,
    },
    { now: () => new Date(), id: () => crypto.randomUUID() },
  );
  const safety = new SafetyService(
    new DrizzleSafetyRepository(db as never),
    new StudentIdCrypto(new Uint8Array(32).fill(1), new Uint8Array(32).fill(2)),
    {
      store: async () => '55555555-5555-4555-8555-555555555555.png',
      remove: async () => {},
      sign: async (key, name) =>
        `https://signed.example.test/${key}?download=${encodeURIComponent(name)}`,
    },
    {
      store: async () => '66666666-6666-4666-8666-666666666666.pdf',
      remove: async () => {},
      sign: async (key, name) =>
        `https://signed.example.test/${key}?download=${encodeURIComponent(name)}`,
    },
    {
      kofiUrl: 'https://ko-fi.com/techconnect',
      githubSponsorsUrl: 'https://github.com/sponsors/techconnect',
      platformQrEnabled: true,
      platformQrObjectKey: '77777777-7777-4777-8777-777777777777.png',
    },
    { now: () => new Date(), id: () => crypto.randomUUID() },
  );
  await pg.exec(`
    insert into announcements (id, title, content, published_by, is_pinned, published_at, expires_at)
    values ('44444444-4444-4444-8444-444444444444', 'CIT Orientation', 'Welcome to TechConnect!', 'tutor', true, now() - interval '1 hour', now() + interval '1 day');
    insert into tutor_tip_methods (id, tutor_id, provider, display_label, qr_object_key, is_primary, is_active)
    values ('88888888-8888-4888-8888-888888888888', 'tutor', 'qr_ph', 'Ada QR Ph', '99999999-9999-4999-8999-999999999999.png', true, true);
  `);
  return { marketplace, classroom, community, safety, close: () => pg.close() };
}
