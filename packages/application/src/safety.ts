import {
  type Actor,
  authorize,
  ContentReport,
  IdentityError,
  ModerationStrike,
  type ReportCategory,
  type ReportTargetType,
  type StrikeLevel,
  Tip,
  TipMethod,
  type TipProvider,
  TutorCertificate,
  validateSponsorshipUrls,
} from '@techconnect/domain';
import type { StudentIdProtector } from './identity-ports';
import type {
  PublicTipMethod,
  SafetyRepository,
  SafetyStorageGateway,
  TipViewForTutor,
} from './safety-ports';

export type SponsorshipConfig = {
  kofiUrl?: string | null;
  githubSponsorsUrl?: string | null;
  platformQrEnabled?: boolean;
  platformQrObjectKey?: string | null;
};

function sanitizeMethod(m: TipMethod['data']): PublicTipMethod {
  return {
    id: m.id,
    tutorId: m.tutorId,
    provider: m.provider,
    displayLabel: m.displayLabel,
    isPrimary: m.isPrimary,
    isActive: m.isActive,
    hasQr: Boolean(m.qrObjectKey),
  };
}

function buildCertificatePdf(input: {
  certificateCode: string;
  tutorName: string;
  periodStart: string;
  periodEnd: string;
  sessions: number;
  minutes: number;
  issuedAt: Date;
}): Uint8Array {
  const esc = (s: string) =>
    s
      .replace(/[^\x20-\x7e]/g, '?')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');
  const lines = [
    'SLSU CIT TechConnect - Certificate of Tutoring Service',
    `Certificate Code: ${input.certificateCode}`,
    `Tutor: ${input.tutorName}`,
    `Period: ${input.periodStart} to ${input.periodEnd}`,
    `Completed Sessions: ${input.sessions}`,
    `Completed Tutoring Minutes: ${input.minutes}`,
    `Issued At (UTC): ${input.issuedAt.toISOString()}`,
  ];
  const stream = [
    'BT',
    '/F1 14 Tf',
    '50 740 Td',
    '22 TL',
    ...lines.map((line, index) =>
      index === 0 ? `(${esc(line)}) Tj` : `T* (${esc(line)}) Tj`,
    ),
    'ET',
  ].join('\n');
  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

export class SafetyService {
  private readonly sponsorship;

  constructor(
    private readonly repo: SafetyRepository,
    private readonly protector: Pick<StudentIdProtector, 'protect'>,
    private readonly qrStorage: SafetyStorageGateway,
    private readonly certStorage: SafetyStorageGateway,
    sponsorship: SponsorshipConfig,
    private readonly clock: { now(): Date; id(): string },
  ) {
    this.sponsorship = validateSponsorshipUrls(sponsorship);
  }

  private async ensureUnblocked(
    tx: SafetyRepository,
    userA: string,
    userB: string,
  ) {
    if (userA === userB) return;
    await tx.lockPair(userA, userB);
    if (await tx.hasBlock(userA, userB))
      throw new IdentityError('forbidden', 'Access denied');
  }

  getSponsorship(actor: Actor | null) {
    authorize(actor);
    return {
      kofiUrl: this.sponsorship.kofiUrl,
      githubSponsorsUrl: this.sponsorship.githubSponsorsUrl,
      platformQrEnabled: this.sponsorship.platformQrEnabled,
    };
  }

  async signPlatformQr(actor: Actor | null) {
    authorize(actor);
    if (
      !this.sponsorship.platformQrEnabled ||
      !this.sponsorship.platformQrObjectKey
    ) {
      throw new IdentityError('not_found', 'Platform QR is not configured');
    }
    const url = await this.qrStorage.sign(
      this.sponsorship.platformQrObjectKey,
      'techconnect-platform-qr',
    );
    return { url };
  }

  async listTipMethods(
    actor: Actor | null,
    tutorId: string,
  ): Promise<PublicTipMethod[]> {
    const current = authorize(actor);
    await this.ensureUnblocked(this.repo, current.userId, tutorId);
    const methods = await this.repo.listTipMethods(tutorId);
    return methods.map(sanitizeMethod);
  }

  async addTipMethod(
    actor: Actor | null,
    input: {
      provider: TipProvider;
      displayLabel: string;
      accountIdentifier?: string | null;
      isPrimary: boolean;
      qrBytes: Uint8Array | null;
    },
    correlationId: string,
  ): Promise<PublicTipMethod> {
    const current = authorize(actor, { roles: ['tutor'] });
    const identifier = input.accountIdentifier?.trim() || null;
    const encrypted = identifier
      ? (await this.protector.protect(identifier)).encryptedId
      : null;
    const qrObjectKey = input.qrBytes
      ? await this.qrStorage.store(input.qrBytes)
      : null;
    const method = TipMethod.create({
      id: this.clock.id(),
      tutorId: current.userId,
      provider: input.provider,
      displayLabel: input.displayLabel,
      accountIdentifierEncrypted: encrypted,
      qrObjectKey,
      isPrimary: input.isPrimary,
    });
    try {
      await this.repo.transaction(async (tx) => {
        if (method.data.isPrimary)
          await tx.clearPrimaryTipMethods(current.userId);
        await tx.insertTipMethod(method.data);
        await tx.audit(
          current.userId,
          'tip_method.created',
          'tutor_tip_method',
          method.data.id,
          correlationId,
        );
      });
    } catch (error) {
      if (qrObjectKey) await this.qrStorage.remove(qrObjectKey);
      throw error;
    }
    return sanitizeMethod(method.data);
  }

  async removeTipMethod(
    actor: Actor | null,
    methodId: string,
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['tutor'] });
    await this.repo.transaction(async (tx) => {
      if (!(await tx.deactivateTipMethod(methodId, current.userId)))
        throw new IdentityError('not_found', 'Tip method not found');
      await tx.audit(
        current.userId,
        'tip_method.deactivated',
        'tutor_tip_method',
        methodId,
        correlationId,
      );
    });
  }

  async signTipQr(actor: Actor | null, tutorId: string, methodId: string) {
    const current = authorize(actor);
    await this.ensureUnblocked(this.repo, current.userId, tutorId);
    const method = await this.repo.getTipMethod(methodId);
    if (
      !method ||
      method.tutorId !== tutorId ||
      !method.isActive ||
      !method.qrObjectKey
    ) {
      throw new IdentityError('not_found', 'QR code not found');
    }
    const url = await this.qrStorage.sign(
      method.qrObjectKey,
      `tip-qr-${method.provider}`,
    );
    return { url };
  }

  async recordTip(
    actor: Actor | null,
    input: {
      tutorId: string;
      sessionId: string | null;
      tipMethodId: string | null;
      isAnonymous: boolean;
      amount: number;
      referenceCode: string | null;
      proofBytes: Uint8Array | null;
    },
    correlationId: string,
  ) {
    const current = authorize(actor);
    if (current.roles.includes('admin') || input.tutorId === current.userId) {
      throw new IdentityError('forbidden', 'Access denied');
    }
    if (!(await this.repo.isVerifiedTutor(input.tutorId)))
      throw new IdentityError('not_found', 'Tutor not found');
    await this.ensureUnblocked(this.repo, current.userId, input.tutorId);
    if (input.sessionId) {
      const session = await this.repo.getSessionParticipant(input.sessionId);
      if (
        !session ||
        session.tutorId !== input.tutorId ||
        session.learnerId !== current.userId
      ) {
        throw new IdentityError('forbidden', 'Access denied');
      }
    }
    if (input.tipMethodId) {
      const method = await this.repo.getTipMethod(input.tipMethodId);
      if (!method || method.tutorId !== input.tutorId || !method.isActive)
        throw new IdentityError('invalid', 'Invalid tip method');
    }
    const proofObjectKey = input.proofBytes
      ? await this.qrStorage.store(input.proofBytes)
      : null;
    const tip = Tip.create({
      id: this.clock.id(),
      sessionId: input.sessionId,
      tutorId: input.tutorId,
      tipMethodId: input.tipMethodId,
      donorId: current.userId,
      isAnonymous: input.isAnonymous,
      amount: input.amount,
      referenceCode: input.referenceCode,
      proofObjectKey,
    });
    try {
      await this.repo.transaction(async (tx) => {
        await tx.insertTip(tip.data);
        await tx.notify({
          recipientId: input.tutorId,
          type: 'tip_recorded',
          title: 'New tip recorded',
          message: `A PHP ${tip.data.amount.toFixed(2)} tip was recorded.`,
          relatedEntityType: 'tutor_tip',
          relatedEntityId: tip.data.id,
        });
        await tx.audit(
          current.userId,
          'tip.recorded',
          'tutor_tip',
          tip.data.id,
          correlationId,
        );
      });
    } catch (error) {
      if (proofObjectKey) await this.qrStorage.remove(proofObjectKey);
      throw error;
    }
    return {
      id: tip.data.id,
      status: tip.data.status,
      amount: tip.data.amount,
      currency: tip.data.currency,
      isAnonymous: tip.data.isAnonymous,
    };
  }

  async listReceivedTips(actor: Actor | null): Promise<TipViewForTutor[]> {
    const current = authorize(actor, { roles: ['tutor'] });
    const rows = await this.repo.listTipsForTutor(current.userId);
    const visible: TipViewForTutor[] = [];
    for (const row of rows) {
      if (await this.repo.hasBlock(current.userId, row.donorId)) continue;
      const masked = Tip.restore(row).maskForTutor(row.donorDisplayName);
      visible.push({
        id: row.id,
        sessionId: row.sessionId,
        tutorId: row.tutorId,
        tipMethodId: row.tipMethodId,
        donorId: masked.donorId,
        donorDisplayName: masked.donorDisplayName,
        isAnonymous: row.isAnonymous,
        amount: row.amount,
        currency: row.currency,
        referenceCode: row.referenceCode,
        hasProof: Boolean(row.proofObjectKey),
        status: row.status,
        createdAt: row.createdAt,
      });
    }
    return visible;
  }

  async listSentTips(actor: Actor | null) {
    const current = authorize(actor);
    const rows = await this.repo.listTipsForDonor(current.userId);
    const visible = [];
    for (const row of rows) {
      if (await this.repo.hasBlock(current.userId, row.tutorId)) continue;
      visible.push({
        id: row.id,
        sessionId: row.sessionId,
        tutorId: row.tutorId,
        tutorDisplayName: row.tutorDisplayName,
        tipMethodId: row.tipMethodId,
        isAnonymous: row.isAnonymous,
        amount: row.amount,
        currency: row.currency,
        referenceCode: row.referenceCode,
        status: row.status,
        createdAt: row.createdAt,
      });
    }
    return visible;
  }

  async decideTip(
    actor: Actor | null,
    tipId: string,
    decision: 'acknowledged' | 'disputed',
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['tutor'] });
    return this.repo.transaction(async (tx) => {
      const existing = await tx.getTip(tipId);
      if (!existing) throw new IdentityError('not_found', 'Tip not found');
      await this.ensureUnblocked(tx, current.userId, existing.donorId);
      const updated = Tip.restore(existing).decide(current.userId, decision);
      await tx.updateTipStatus(tipId, updated.data.status);
      await tx.audit(
        current.userId,
        `tip.${decision}`,
        'tutor_tip',
        tipId,
        correlationId,
      );
      return { id: tipId, status: updated.data.status };
    });
  }

  async signTipProof(actor: Actor | null, tipId: string) {
    const current = authorize(actor);
    const tip = await this.repo.getTip(tipId);
    if (!tip || !tip.proofObjectKey)
      throw new IdentityError('not_found', 'Tip proof not found');
    if (tip.tutorId !== current.userId && tip.donorId !== current.userId)
      throw new IdentityError('forbidden', 'Access denied');
    await this.ensureUnblocked(this.repo, tip.tutorId, tip.donorId);
    return {
      url: await this.qrStorage.sign(tip.proofObjectKey, `tip-proof-${tip.id}`),
    };
  }

  async issueCertificate(
    actor: Actor | null,
    input: { periodStart: string; periodEnd: string },
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['tutor'] });
    const stats = await this.repo.computeTutorCompletedStats(
      current.userId,
      input.periodStart,
      input.periodEnd,
    );
    const now = this.clock.now();
    const id = this.clock.id();
    const certificateCode = `TC-${now.getUTCFullYear()}-${id.slice(0, 8).toUpperCase()}`;
    const pdfBytes = buildCertificatePdf({
      certificateCode,
      tutorName: stats.displayName,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      sessions: stats.totalCompletedSessions,
      minutes: stats.totalCompletedMinutes,
      issuedAt: now,
    });
    const pdfObjectKey = await this.certStorage.store(pdfBytes);
    const cert = TutorCertificate.issue(
      {
        id,
        certificateCode,
        tutorId: current.userId,
        totalCompletedSessions: stats.totalCompletedSessions,
        totalCompletedMinutes: stats.totalCompletedMinutes,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        pdfObjectKey,
      },
      now,
    );
    try {
      await this.repo.transaction(async (tx) => {
        await tx.insertCertificate(cert.data);
        await tx.notify({
          recipientId: current.userId,
          type: 'certificate_issued',
          title: 'Tutoring certificate issued',
          message: `Certificate ${cert.data.certificateCode} is ready for download.`,
          relatedEntityType: 'tutor_certificate',
          relatedEntityId: cert.data.id,
        });
        await tx.audit(
          current.userId,
          'certificate.issued',
          'tutor_certificate',
          cert.data.id,
          correlationId,
        );
      });
    } catch (error) {
      await this.certStorage.remove(pdfObjectKey);
      throw error;
    }
    const { pdfObjectKey: _, ...summary } = cert.data;
    return summary;
  }

  async listCertificates(actor: Actor | null) {
    const current = authorize(actor, { roles: ['tutor'] });
    const rows = await this.repo.listCertificatesForTutor(current.userId);
    return rows.map(({ pdfObjectKey: _, ...summary }) => summary);
  }

  async downloadCertificate(actor: Actor | null, certId: string) {
    const current = authorize(actor);
    const cert = await this.repo.getCertificate(certId);
    if (!cert) throw new IdentityError('not_found', 'Certificate not found');
    if (cert.tutorId !== current.userId && !current.roles.includes('admin'))
      throw new IdentityError('forbidden', 'Access denied');
    const url = await this.certStorage.sign(
      cert.pdfObjectKey,
      `${cert.certificateCode}.pdf`,
    );
    return { url };
  }

  async verifyCertificate(code: string) {
    const normalized = code.trim().toUpperCase();
    if (!normalized || normalized.length > 64)
      throw new IdentityError('invalid', 'Invalid certificate code');
    const cert = await this.repo.getCertificateByCode(normalized);
    if (!cert) return { status: 'not_found' as const };
    return {
      status: cert.revokedAt ? ('revoked' as const) : ('valid' as const),
      certificateCode: cert.certificateCode,
      tutorDisplayName: cert.tutorDisplayName,
      totalCompletedSessions: cert.totalCompletedSessions,
      totalCompletedMinutes: cert.totalCompletedMinutes,
      periodStart: cert.periodStart,
      periodEnd: cert.periodEnd,
      issuedAt: cert.issuedAt,
      revokedAt: cert.revokedAt,
    };
  }

  async revokeCertificate(
    actor: Actor | null,
    certId: string,
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['admin'] });
    await this.repo.transaction(async (tx) => {
      const existing = await tx.getCertificate(certId);
      if (!existing)
        throw new IdentityError('not_found', 'Certificate not found');
      const now = this.clock.now();
      TutorCertificate.restore(existing).revoke(now);
      await tx.revokeCertificate(certId, now);
      await tx.audit(
        current.userId,
        'certificate.revoked',
        'tutor_certificate',
        certId,
        correlationId,
      );
    });
  }

  async createReport(
    actor: Actor | null,
    input: {
      targetType: ReportTargetType;
      targetId: string;
      category: ReportCategory;
      details: string | null;
    },
    correlationId: string,
  ) {
    const current = authorize(actor);
    const evidence = await this.repo.captureReportEvidence(
      input.targetType,
      input.targetId,
    );
    if (!evidence)
      throw new IdentityError('not_found', 'Reported target not found');
    if (evidence.targetOwnerId === current.userId)
      throw new IdentityError('conflict', 'Cannot report your own content');
    const report = ContentReport.open({
      id: this.clock.id(),
      reporterId: current.userId,
      targetType: input.targetType,
      targetId: input.targetId,
      category: input.category,
      details: input.details,
      evidenceSnapshot: {
        ...evidence.snapshot,
        offPlatformWarnings: evidence.offPlatformWarnings,
      },
    });
    await this.repo.transaction(async (tx) => {
      await tx.insertReport(report.data);
      await tx.audit(
        current.userId,
        'report.opened',
        'content_report',
        report.data.id,
        correlationId,
      );
    });
    return report.data;
  }

  async listReports(actor: Actor | null) {
    authorize(actor, { roles: ['admin'] });
    return this.repo.listReports();
  }

  async resolveReport(
    actor: Actor | null,
    reportId: string,
    input: {
      status: 'reviewing' | 'actioned' | 'dismissed';
      resolutionNote: string | null;
      strike?: {
        userId: string;
        level: StrikeLevel;
        reason: string;
        expiresAt: string | null;
      };
    },
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['admin'] });
    return this.repo.transaction(async (tx) => {
      const existing = await tx.getReport(reportId);
      if (!existing) throw new IdentityError('not_found', 'Report not found');
      const now = this.clock.now();
      const updated = ContentReport.restore(existing).resolve(
        current.userId,
        input.status,
        input.resolutionNote,
        now,
      );
      await tx.updateReport(reportId, {
        status: updated.data.status,
        reviewedBy: current.userId,
        reviewedAt: now,
        resolutionNote: updated.data.resolutionNote,
      });
      if (input.strike) {
        const strike = ModerationStrike.issue(
          {
            id: this.clock.id(),
            userId: input.strike.userId,
            reportId,
            level: input.strike.level,
            reason: input.strike.reason,
            expiresAt: input.strike.expiresAt
              ? new Date(input.strike.expiresAt)
              : null,
            issuedBy: current.userId,
          },
          now,
        );
        await tx.insertStrike(strike.data);
        await tx.notify({
          recipientId: strike.data.userId,
          type: 'moderation_notice',
          title: `Moderation notice: ${strike.data.level}`,
          message: strike.data.reason,
          relatedEntityType: 'moderation_strike',
          relatedEntityId: strike.data.id,
        });
      }
      await tx.audit(
        current.userId,
        `report.${updated.data.status}`,
        'content_report',
        reportId,
        correlationId,
      );
      return updated.data;
    });
  }

  async ownStrikes(actor: Actor | null) {
    const current = authorize(actor);
    return this.repo.listStrikesForUser(current.userId);
  }

  async analytics(actor: Actor | null) {
    authorize(actor, { roles: ['admin'] });
    return this.repo.getAdminAnalytics();
  }

  async listSessionHistory(actor: Actor | null) {
    authorize(actor, { roles: ['admin'] });
    return this.repo.listSessionHistory();
  }
}
