import { expect, test } from 'bun:test';
import { readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { SafetyService } from '@techconnect/application';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from './db/schema';
import { DrizzleSafetyRepository } from './safety-repository';
import { StudentIdCrypto } from './student-id-crypto';

test('runs safety migrations, QR Ph tips with anonymous masking, PDF certificates, frozen report snapshots, strikes, analytics, and RLS verification in Postgres', async () => {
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

  const postId = '55555555-5555-4555-8555-555555555555';
  await pg.exec(`
    insert into "user" (id, name, email, email_verified, updated_at) values
      ('learner-1', 'Learner', 'learner@example.test', true, now()),
      ('tutor-1', 'Tutor', 'tutor@example.test', true, now()),
      ('admin-1', 'Admin', 'admin@example.test', true, now()),
      ('blocked-1', 'Blocked', 'blocked@example.test', true, now());
    insert into profiles (user_id, display_name, program, year_level, is_verified_member) values
      ('learner-1', 'Learner One', 'CIT', '2', true),
      ('tutor-1', 'Ada Tutor', 'CIT', '3', true),
      ('admin-1', 'Admin One', 'CIT', '4', true),
      ('blocked-1', 'Blocked One', 'CIT', '1', true);
    insert into user_roles (user_id, role) values
      ('learner-1', 'learner'), ('tutor-1', 'tutor'), ('admin-1', 'admin'), ('blocked-1', 'learner');
    insert into tutor_profiles (user_id, headline, is_verified_tutor, is_accepting_bookings)
      values ('tutor-1', 'Programming help', true, true);
    insert into user_blocks (blocker_id, blocked_id) values ('learner-1', 'blocked-1');
    insert into tutoring_sessions (
      id, tutor_id, learner_id, subject_id, mode, status, topic_title, problem_description,
      scheduled_start, scheduled_end, started_at, ended_at, honor_code_accepted_at
    ) values (
      '44444444-4444-4444-8444-444444444444', 'tutor-1', 'learner-1', '${subjectId}', 'scheduled', 'completed',
      'Loops', 'Help', '2026-12-10T01:00:00Z', '2026-12-10T02:00:00Z', '2026-12-10T01:00:00Z', '2026-12-10T02:00:00Z', now()
    );
    insert into study_posts (id, subject_id, author_id, post_type, title, body, honor_code_accepted_at)
      values ('${postId}', '${subjectId}', 'tutor-1', 'question', 'Original Title', 'Original body https://evil.example.org/x', now());
  `);

  // Verify RLS is enabled on Phase 6 tables and anon/authenticated roles cannot read them directly
  await pg.exec(`
    do $$
    begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then
        create role anon nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then
        create role authenticated nologin;
      end if;
    end $$;
    grant usage on schema public to anon, authenticated;
  `);
  // Re-run 0008 privilege revocation now that anon/authenticated roles exist in PGlite
  await pg.exec(
    await Bun.file(
      new URL(
        './db/migrations/0008_safety_tips_certificates_rls.sql',
        import.meta.url,
      ),
    ).text(),
  );
  const rlsStatus = await pg.query<{
    relname: string;
    relrowsecurity: boolean;
  }>(
    `select relname, relrowsecurity from pg_class where relname in ('tutor_tip_methods','tutor_tips','tutor_certificates','content_reports','moderation_strikes')`,
  );
  expect(rlsStatus.rows.every((r) => r.relrowsecurity)).toBe(true);
  await expect(
    pg.exec(`set local role anon; select * from tutor_tips;`),
  ).rejects.toThrow();

  const db = drizzle(pg, { schema });
  const encKey = new Uint8Array(32).fill(1);
  const hmacKey = new Uint8Array(32).fill(2);
  let storedPdfBytes: Uint8Array | null = null;

  const service = new SafetyService(
    new DrizzleSafetyRepository(db as never),
    new StudentIdCrypto(encKey, hmacKey),
    {
      store: async () => '11111111-1111-4111-8111-111111111111.png',
      remove: async () => {},
      sign: async (key, name) =>
        `https://signed.example.test/${key}?download=${name}`,
    },
    {
      store: async (bytes) => {
        storedPdfBytes = bytes;
        return '22222222-2222-4222-8222-222222222222.pdf';
      },
      remove: async () => {},
      sign: async (key, name) =>
        `https://signed.example.test/${key}?download=${name}`,
    },
    {
      kofiUrl: 'https://ko-fi.com/techconnect',
      githubSponsorsUrl: 'https://github.com/sponsors/techconnect',
      platformQrEnabled: true,
      platformQrObjectKey: '33333333-3333-4333-8333-333333333333.png',
    },
    {
      now: () => new Date('2026-12-29T14:00:00Z'),
      id: () => crypto.randomUUID(),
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
  const admin = {
    userId: 'admin-1',
    roles: ['admin'] as const,
    emailVerified: true,
  };

  // Universal QR Ph tip method + encrypted identifier + anonymous tip masking
  const method = await service.addTipMethod(
    tutor,
    {
      provider: 'qr_ph',
      displayLabel: 'Ada QR Ph',
      accountIdentifier: '09171234567',
      isPrimary: true,
      qrBytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    },
    'c1',
  );
  expect(
    (await service.signTipQr(learner, 'tutor-1', method.id)).url,
  ).toContain('tip-qr-qr_ph');
  await service.recordTip(
    learner,
    {
      tutorId: 'tutor-1',
      sessionId: null,
      tipMethodId: method.id,
      isAnonymous: true,
      amount: 150,
      referenceCode: 'QR-99',
      proofBytes: null,
    },
    'c2',
  );
  const received = await service.listReceivedTips(tutor);
  expect(received).toHaveLength(1);
  expect(received[0]?.donorId).toBeNull();
  expect(received[0]?.donorDisplayName).toBe('Anonymous');
  await service.decideTip(tutor, received[0]!.id, 'acknowledged', 'c3');

  // Certificate PDF generation + server stats + verification
  const cert = await service.issueCertificate(
    tutor,
    { periodStart: '2026-12-01', periodEnd: '2026-12-29' },
    'c4',
  );
  expect(cert.totalCompletedSessions).toBe(1);
  expect(cert.totalCompletedMinutes).toBe(60);
  expect(new TextDecoder().decode(storedPdfBytes!).startsWith('%PDF-1.4')).toBe(
    true,
  );
  const verified = await service.verifyCertificate(cert.certificateCode);
  expect(verified.status).toBe('valid');

  // Frozen evidence snapshot remains intact after original post changes
  const report = await service.createReport(
    learner,
    {
      targetType: 'study_post',
      targetId: postId,
      category: 'off_platform_solicitation',
      details: 'Off-platform link',
    },
    'c5',
  );
  await pg.exec(
    `update study_posts set body = 'Edited clean body' where id = '${postId}'`,
  );
  const reports = await service.listReports(admin);
  expect(reports[0]?.evidenceSnapshot).toMatchObject({
    body: 'Original body https://evil.example.org/x',
    offPlatformWarnings: ['evil.example.org'],
  });
  await service.resolveReport(
    admin,
    report.id,
    {
      status: 'actioned',
      resolutionNote: 'Warning issued',
      strike: {
        userId: 'tutor-1',
        level: 'warning',
        reason: 'Off-platform link',
        expiresAt: null,
      },
    },
    'c6',
  );
  expect(await service.ownStrikes(tutor)).toHaveLength(1);

  const analytics = await service.analytics(admin);
  expect(analytics.completedSessions).toBe(1);
  expect(analytics.recordedTips).toBe(1);
  expect(analytics.activeStrikes).toBe(1);

  await pg.close();
});
