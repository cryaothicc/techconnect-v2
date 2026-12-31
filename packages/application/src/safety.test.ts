import { describe, expect, test } from 'bun:test';
import { SafetyService } from './safety';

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
const now = new Date('2026-12-29T14:00:00Z');

function setup(options?: { blocked?: boolean }) {
  const methods = new Map<string, any>();
  const tips = new Map<string, any>();
  const certificates = new Map<string, any>();
  const reports = new Map<string, any>();
  const strikes: any[] = [];
  const calls: string[] = [];

  const repo = {
    transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(repo),
    lockPair: async () => {},
    hasBlock: async () => options?.blocked ?? false,
    isVerifiedTutor: async (id: string) => id === 'tutor-1',
    insertTipMethod: async (m: any) => {
      methods.set(m.id, m);
    },
    getTipMethod: async (id: string) => methods.get(id) ?? null,
    listTipMethods: async (tutorId: string) =>
      [...methods.values()].filter((m) => m.tutorId === tutorId && m.isActive),
    clearPrimaryTipMethods: async () => {},
    deactivateTipMethod: async (id: string, tutorId: string) => {
      const m = methods.get(id);
      if (!m || m.tutorId !== tutorId) return false;
      methods.set(id, { ...m, isActive: false });
      return true;
    },
    insertTip: async (t: any) => {
      tips.set(t.id, t);
    },
    getTip: async (id: string) => tips.get(id) ?? null,
    updateTipStatus: async (id: string, status: string) => {
      const t = tips.get(id);
      tips.set(id, { ...t, status });
    },
    listTipsForTutor: async (tutorId: string) =>
      [...tips.values()]
        .filter((t) => t.tutorId === tutorId)
        .map((t) => ({ ...t, donorDisplayName: 'Learner One' })),
    listTipsForDonor: async (donorId: string) =>
      [...tips.values()]
        .filter((t) => t.donorId === donorId)
        .map((t) => ({ ...t, tutorDisplayName: 'Tutor One' })),
    getSessionParticipant: async () => ({
      tutorId: 'tutor-1',
      learnerId: 'learner-1',
    }),
    computeTutorCompletedStats: async () => ({
      displayName: 'Tutor One',
      totalCompletedSessions: 3,
      totalCompletedMinutes: 180,
    }),
    insertCertificate: async (c: any) => {
      certificates.set(c.id, c);
    },
    getCertificate: async (id: string) => certificates.get(id) ?? null,
    getCertificateByCode: async (code: string) =>
      [...certificates.values()].find((c) => c.certificateCode === code) ??
      null,
    listCertificatesForTutor: async (tutorId: string) =>
      [...certificates.values()].filter((c) => c.tutorId === tutorId),
    revokeCertificate: async (id: string, revokedAt: Date) => {
      const c = certificates.get(id);
      certificates.set(id, { ...c, revokedAt });
    },
    captureReportEvidence: async (targetType: string, targetId: string) => ({
      targetOwnerId: 'tutor-1',
      snapshot: {
        targetType,
        targetId,
        body: 'Original content https://evil.example.org/x',
      },
      offPlatformWarnings: ['evil.example.org'],
    }),
    insertReport: async (r: any) => {
      reports.set(r.id, r);
    },
    getReport: async (id: string) => reports.get(id) ?? null,
    listReports: async () => [...reports.values()],
    updateReport: async (
      id: string,
      patch: {
        status: string;
        reviewedBy: string;
        reviewedAt: Date;
        resolutionNote: string | null;
      },
    ) => {
      const r = reports.get(id);
      reports.set(id, { ...r, ...patch });
    },
    insertStrike: async (s: any) => {
      strikes.push(s);
    },
    listStrikesForUser: async (userId: string) =>
      strikes.filter((s) => s.userId === userId),
    getAdminAnalytics: async () => ({
      verifiedMembers: 10,
      activeTutors: 3,
      completedSessions: 12,
      approvedResources: 5,
      activeAnnouncements: 2,
      openReports: reports.size,
      activeStrikes: strikes.length,
      recordedTips: tips.size,
    }),
    listSessionHistory: async () => [],
    notify: async (n: unknown) => {
      calls.push(`notify:${JSON.stringify(n)}`);
    },
    audit: async (_actorId: string, action: string) => {
      calls.push(`audit:${action}`);
    },
  };

  const protector = {
    protect: async (val: string) => ({
      encryptedId: `enc:${val}`,
      idHash: `hash:${val}`,
    }),
  };

  const qrStorage = {
    store: async () => '11111111-1111-4111-8111-111111111111.png',
    remove: async () => {},
    sign: async (key: string, name: string) =>
      `https://signed.example.test/qr/${key}?download=${name}`,
  };

  const certStorage = {
    store: async () => '22222222-2222-4222-8222-222222222222.pdf',
    remove: async () => {},
    sign: async (key: string, name: string) =>
      `https://signed.example.test/cert/${key}?download=${name}`,
  };

  let seq = 0;
  return {
    service: new SafetyService(
      repo as never,
      protector,
      qrStorage,
      certStorage,
      {
        kofiUrl: 'https://ko-fi.com/techconnect',
        githubSponsorsUrl: 'https://github.com/sponsors/techconnect',
        platformQrEnabled: true,
        platformQrObjectKey: '33333333-3333-4333-8333-333333333333.png',
      },
      { now: () => now, id: () => `id-${++seq}` },
    ),
    reports,
    strikes,
    calls,
  };
}

describe('SafetyService phase 6 workflows', () => {
  test('requires auth, ownership, and blocks on tip methods, QR signing, and anonymous masking', async () => {
    const ok = setup();
    await expect(
      ok.service.listTipMethods(null, 'tutor-1'),
    ).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    await expect(
      ok.service.addTipMethod(
        learner,
        {
          provider: 'qr_ph',
          displayLabel: 'Learner QR',
          accountIdentifier: '09171234567',
          isPrimary: true,
          qrBytes: null,
        },
        'c1',
      ),
    ).rejects.toMatchObject({ code: 'forbidden' });

    const method = await ok.service.addTipMethod(
      tutor,
      {
        provider: 'qr_ph',
        displayLabel: 'Primary QR Ph',
        accountIdentifier: '09171234567',
        isPrimary: true,
        qrBytes: new Uint8Array([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        ]),
      },
      'c2',
    );
    expect(
      (method as Record<string, unknown>).accountIdentifierEncrypted,
    ).toBeUndefined();

    const qr = await ok.service.signTipQr(learner, 'tutor-1', method.id);
    expect(qr.url).toContain('signed.example.test/qr/');

    await ok.service.recordTip(
      learner,
      {
        tutorId: 'tutor-1',
        sessionId: null,
        tipMethodId: method.id,
        isAnonymous: true,
        amount: 200,
        referenceCode: 'QR-123',
        proofBytes: null,
      },
      'c3',
    );
    const tutorTips = await ok.service.listReceivedTips(tutor);
    expect(tutorTips[0]?.donorId).toBeNull();
    expect(tutorTips[0]?.donorDisplayName).toBe('Anonymous');

    const blocked = setup({ blocked: true });
    await expect(
      blocked.service.listTipMethods(learner, 'tutor-1'),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });

  test('computes tutor certificate stats server-side, signs PDF, and verifies codes', async () => {
    const { service } = setup();
    await expect(
      service.issueCertificate(
        learner,
        { periodStart: '2026-12-01', periodEnd: '2026-12-29' },
        'c1',
      ),
    ).rejects.toMatchObject({ code: 'forbidden' });

    const cert = await service.issueCertificate(
      tutor,
      { periodStart: '2026-12-01', periodEnd: '2026-12-29' },
      'c2',
    );
    expect(cert.totalCompletedSessions).toBe(3);
    expect(cert.totalCompletedMinutes).toBe(180);

    const dl = await service.downloadCertificate(tutor, cert.id);
    expect(dl.url).toContain('.pdf');

    const verified = await service.verifyCertificate(cert.certificateCode);
    expect(verified.status).toBe('valid');
    expect(verified.totalCompletedSessions).toBe(3);

    await service.revokeCertificate(admin, cert.id, 'c3');
    const afterRevoke = await service.verifyCertificate(cert.certificateCode);
    expect(afterRevoke.status).toBe('revoked');
  });

  test('freezes evidence_snapshot at report time, issues admin strikes, and serves analytics', async () => {
    const { service, reports } = setup();
    const report = await service.createReport(
      learner,
      {
        targetType: 'study_post',
        targetId: 'post-1',
        category: 'off_platform_solicitation',
        details: 'Moved off platform',
      },
      'c1',
    );
    expect(report.evidenceSnapshot).toMatchObject({
      targetType: 'study_post',
      offPlatformWarnings: ['evil.example.org'],
    });

    await expect(service.listReports(learner)).rejects.toMatchObject({
      code: 'forbidden',
    });
    await service.resolveReport(
      admin,
      report.id,
      {
        status: 'actioned',
        resolutionNote: 'Issued warning strike',
        strike: {
          userId: 'tutor-1',
          level: 'warning',
          reason: 'Off-platform solicitation',
          expiresAt: null,
        },
      },
      'c2',
    );
    expect(reports.get(report.id).status).toBe('actioned');
    expect(reports.get(report.id).evidenceSnapshot).toMatchObject({
      targetType: 'study_post',
    });

    const analytics = await service.analytics(admin);
    expect(analytics.activeStrikes).toBe(1);
    expect(analytics.verifiedMembers).toBe(10);
  });
});
