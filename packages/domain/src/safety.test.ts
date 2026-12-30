import { describe, expect, test } from 'bun:test';
import {
  ContentReport,
  ModerationStrike,
  Tip,
  TipMethod,
  TutorCertificate,
  validateSponsorshipUrls,
} from './safety';

const now = new Date('2026-12-29T14:00:00Z');

describe('TipMethod and Tip domain', () => {
  test('creates universal QR Ph tip method without exposing raw identifier and enforces tutor tip ownership', () => {
    const method = TipMethod.create({
      id: 'tm-1',
      tutorId: 'tutor-1',
      provider: 'qr_ph',
      displayLabel: 'Main QR Ph',
      accountIdentifierEncrypted: 'v1.enc',
      qrObjectKey: '11111111-1111-4111-8111-111111111111.png',
      isPrimary: true,
    });
    expect(method.data.isActive).toBe(true);
    expect(method.data.provider).toBe('qr_ph');

    expect(() =>
      Tip.create({
        id: 'tip-1',
        tutorId: 'tutor-1',
        donorId: 'tutor-1',
        sessionId: null,
        tipMethodId: 'tm-1',
        isAnonymous: true,
        amount: 100,
        referenceCode: 'REF-1',
        proofObjectKey: null,
      }),
    ).toThrow();

    const tip = Tip.create({
      id: 'tip-1',
      tutorId: 'tutor-1',
      donorId: 'learner-1',
      sessionId: null,
      tipMethodId: 'tm-1',
      isAnonymous: true,
      amount: 150.5,
      referenceCode: 'REF-1',
      proofObjectKey: null,
    });
    expect(tip.data.status).toBe('pending');
    expect(() => tip.decide('stranger', 'acknowledged')).toThrow();
    const ack = tip.decide('tutor-1', 'acknowledged');
    expect(ack.data.status).toBe('acknowledged');
    expect(ack.maskForTutor('Donor Name')).toEqual({
      donorId: null,
      donorDisplayName: 'Anonymous',
    });
  });
});

describe('Sponsorship URLs and TutorCertificate', () => {
  test('only accepts HTTPS Ko-fi and GitHub Sponsors URLs', () => {
    const valid = validateSponsorshipUrls({
      kofiUrl: 'https://ko-fi.com/slsuchapter',
      githubSponsorsUrl: 'https://github.com/sponsors/slsu',
      platformQrEnabled: true,
      platformQrObjectKey: '11111111-1111-4111-8111-111111111111.png',
    });
    expect(valid.kofiUrl).toBe('https://ko-fi.com/slsuchapter');
    expect(valid.platformQrEnabled).toBe(true);

    const invalid = validateSponsorshipUrls({
      kofiUrl: 'javascript:alert(1)',
      githubSponsorsUrl: 'https://evil.example.org/sponsors',
      platformQrEnabled: true,
      platformQrObjectKey: null,
    });
    expect(invalid.kofiUrl).toBeNull();
    expect(invalid.githubSponsorsUrl).toBeNull();
    expect(invalid.platformQrEnabled).toBe(false);
  });

  test('validates certificate period, server-computed counts, and revocation', () => {
    expect(() =>
      TutorCertificate.issue(
        {
          id: 'cert-1',
          certificateCode: 'TC-2026-0001',
          tutorId: 'tutor-1',
          totalCompletedSessions: -1,
          totalCompletedMinutes: 60,
          periodStart: '2026-12-01',
          periodEnd: '2026-12-29',
          pdfObjectKey: '11111111-1111-4111-8111-111111111111.pdf',
        },
        now,
      ),
    ).toThrow();

    const cert = TutorCertificate.issue(
      {
        id: 'cert-1',
        certificateCode: 'TC-2026-0001',
        tutorId: 'tutor-1',
        totalCompletedSessions: 4,
        totalCompletedMinutes: 240,
        periodStart: '2026-12-01',
        periodEnd: '2026-12-29',
        pdfObjectKey: '11111111-1111-4111-8111-111111111111.pdf',
      },
      now,
    );
    expect(cert.data.revokedAt).toBeNull();
    const revoked = cert.revoke(now);
    expect(revoked.data.revokedAt).toEqual(now);
    expect(() => revoked.revoke(now)).toThrow();
  });
});

describe('ContentReport and ModerationStrike', () => {
  test('freezes evidence snapshot at creation and prevents self-strikes', () => {
    const report = ContentReport.open({
      id: 'rep-1',
      reporterId: 'learner-1',
      targetType: 'study_post',
      targetId: 'post-1',
      category: 'off_platform_solicitation',
      details: 'Asking to move to Telegram',
      evidenceSnapshot: {
        title: 'Help',
        body: 'DM me on https://t.me/spam',
        offPlatformWarnings: ['t.me'],
      },
    });
    expect(report.data.status).toBe('open');
    const actioned = report.resolve('admin-1', 'actioned', 'Warned user', now);
    expect(actioned.data.status).toBe('actioned');
    expect(actioned.data.evidenceSnapshot).toEqual({
      title: 'Help',
      body: 'DM me on https://t.me/spam',
      offPlatformWarnings: ['t.me'],
    });

    expect(() =>
      ModerationStrike.issue(
        {
          id: 'st-1',
          userId: 'admin-1',
          reportId: 'rep-1',
          level: 'warning',
          reason: 'Self strike',
          expiresAt: null,
          issuedBy: 'admin-1',
        },
        now,
      ),
    ).toThrow();
  });
});
