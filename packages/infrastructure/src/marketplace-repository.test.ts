import { expect, test } from 'bun:test';
import { readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { MarketplaceService } from '@techconnect/application';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from './db/schema';
import { DrizzleMarketplaceRepository } from './marketplace-repository';

test('runs local migrations and enforces discovery privacy and booking overlap', async () => {
  const pg = new PGlite({ extensions: { btree_gist, pg_trgm } });
  try {
    // postgres-js uses the simple protocol for parameter-free migration scripts.
    const directory = new URL('./db/migrations/', import.meta.url);
    const files = (await readdir(directory))
      .filter((f) => /^\d+.*\.sql$/.test(f))
      .sort();
    for (const file of files)
      await pg.exec(await Bun.file(new URL(file, directory)).text());
    const db = drizzle(pg, { schema });
    await pg.exec(`
      insert into "user" (id, name, email, email_verified, updated_at) values
      ('learner', 'Learner', 'learner@example.test', true, now()),
      ('tutor', 'Tutor', 'tutor@example.test', true, now()),
      ('other', 'Other', 'other@example.test', true, now());
      insert into profiles (user_id, display_name, program, year_level, is_verified_member) values
      ('learner', 'Learner', 'CIT', '2', true), ('tutor', 'Tutor Name', 'CIT', '3', true);
      insert into user_roles (user_id, role) values ('learner', 'learner'), ('tutor', 'tutor');
      insert into user_consents (user_id, consent_type, policy_version) values
      ('tutor', 'privacy_policy', 'v1'), ('tutor', 'terms_and_honor_code', 'v1'), ('tutor', 'public_tutor_listing', 'v1');
      insert into tutor_profiles (user_id, headline, is_verified_tutor, is_online_for_instant) values
      ('tutor', 'Programming help', true, true);
      insert into tutor_subjects (tutor_id, subject_id) select 'tutor', id from subjects where slug = 'programming';
    `);
    const subject = (
      await pg.query<{ id: string }>(
        "select id from subjects where slug = 'programming'",
      )
    ).rows[0].id;
    const repo = new DrizzleMarketplaceRepository(db as never, 'v1');
    const service = new MarketplaceService(
      repo,
      {
        store: async () => 'unused',
        remove: async () => {},
        sign: async () => 'unused',
      },
      {
        now: () => new Date('2026-12-29T01:00:00Z'),
        id: () => crypto.randomUUID(),
      },
    );
    const learner = {
      userId: 'learner',
      roles: ['learner'] as const,
      emailVerified: true,
    };
    const other = {
      userId: 'other',
      roles: ['learner'] as const,
      emailVerified: true,
    };
    const tutor = {
      userId: 'tutor',
      roles: ['tutor'] as const,
      emailVerified: true,
    };
    expect(
      (await service.search(learner, { page: 1, q: 'Programing' })).items,
    ).toHaveLength(1);
    await service.favorite(learner, 'tutor', true, 'c');
    expect(
      (await service.search(learner, { page: 1, favoritesOnly: true })).items[0]
        .favorite,
    ).toBe(true);
    expect(
      (await service.search(tutor, { page: 1, favoritesOnly: true })).items,
    ).toHaveLength(0);
    expect((await service.search(other, { page: 1 })).items[0].favorite).toBe(
      false,
    );
    expect(
      (await service.search(other, { page: 1, favoritesOnly: true })).items,
    ).toHaveLength(0);
    await pg.exec(
      "update tutor_profiles set is_accepting_bookings = false where user_id = 'tutor'",
    );
    expect(
      (await service.search(learner, { page: 1, favoritesOnly: true })).items[0]
        .accepting,
    ).toBe(false);
    await pg.exec(
      "update tutor_profiles set is_accepting_bookings = true where user_id = 'tutor'",
    );
    const intent = {
      tutorId: 'tutor',
      subjectId: subject,
      topicTitle: 'Loops',
      problemDescription: 'Help',
      honorConfirmed: true,
      mode: 'scheduled' as const,
      startsAt: '2026-12-29T02:00:00Z',
      durationMinutes: 60,
    };
    const instant = await service.book(
      learner,
      { ...intent, mode: 'instant', startsAt: undefined, durationMinutes: 30 },
      'c',
    );
    expect(instant.status).toBe('confirmed');
    const booking = await service.book(learner, intent, 'c');
    await expect(service.book(learner, intent, 'c')).rejects.toMatchObject({
      code: 'conflict',
    });
    expect((await service.act(tutor, booking.id, 'confirm', 'c')).status).toBe(
      'confirmed',
    );
    expect(await service.notifications(learner)).toHaveLength(1);
    await pg.exec(
      "insert into user_blocks (blocker_id, blocked_id) values ('tutor', 'learner')",
    );
    expect((await service.search(learner, { page: 1 })).items).toHaveLength(0);
    expect(await service.bookings(learner)).toHaveLength(0);
    expect(await service.notifications(learner)).toHaveLength(0);
    await expect(service.availability(learner, 'tutor')).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(
      service.favorite(learner, 'tutor', true, 'c'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      service.act(tutor, booking.id, 'start', 'c'),
    ).rejects.toMatchObject({ code: 'forbidden' });
    const constraints = await pg.query<{ conname: string }>(
      "select conname from pg_constraint where conname = 'tutoring_sessions_no_tutor_overlap'",
    );
    expect(constraints.rows).toHaveLength(1);
  } finally {
    await pg.close();
  }
}, 60000);
