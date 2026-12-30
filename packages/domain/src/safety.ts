import { IdentityError } from './identity';

export type TipProvider =
  'qr_ph' | 'gcash' | 'maya' | 'gotyme' | 'seabank' | 'bank_transfer' | 'other';

export type TipStatus = 'pending' | 'acknowledged' | 'disputed' | 'expired';

export type TipMethodData = {
  id: string;
  tutorId: string;
  provider: TipProvider;
  displayLabel: string;
  accountIdentifierEncrypted: string | null;
  qrObjectKey: string | null;
  isPrimary: boolean;
  isActive: boolean;
};

const tipProviders: readonly TipProvider[] = [
  'qr_ph',
  'gcash',
  'maya',
  'gotyme',
  'seabank',
  'bank_transfer',
  'other',
];

export class TipMethod {
  private constructor(public readonly data: TipMethodData) {}

  static create(input: Omit<TipMethodData, 'isActive'>): TipMethod {
    const displayLabel = input.displayLabel.trim();
    if (
      !input.id ||
      !input.tutorId ||
      !tipProviders.includes(input.provider) ||
      displayLabel.length < 2 ||
      displayLabel.length > 80 ||
      (!input.accountIdentifierEncrypted && !input.qrObjectKey)
    ) {
      throw new IdentityError('invalid', 'Invalid tip method');
    }
    return new TipMethod({
      ...input,
      displayLabel,
      isActive: true,
    });
  }
}

export type TipData = {
  id: string;
  sessionId: string | null;
  tutorId: string;
  tipMethodId: string | null;
  donorId: string;
  isAnonymous: boolean;
  amount: number;
  currency: string;
  referenceCode: string | null;
  proofObjectKey: string | null;
  status: TipStatus;
};

export class Tip {
  private constructor(public readonly data: TipData) {}

  static create(input: Omit<TipData, 'status' | 'currency'>): Tip {
    const referenceCode = input.referenceCode?.trim() || null;
    if (
      !input.id ||
      !input.tutorId ||
      !input.donorId ||
      input.donorId === input.tutorId ||
      !Number.isFinite(input.amount) ||
      input.amount <= 0 ||
      input.amount > 100000 ||
      (referenceCode?.length ?? 0) > 80
    ) {
      throw new IdentityError('invalid', 'Invalid tip');
    }
    return new Tip({
      ...input,
      currency: 'PHP',
      referenceCode,
      status: 'pending',
    });
  }

  static restore(data: TipData): Tip {
    return new Tip({ ...data });
  }

  decide(tutorId: string, decision: 'acknowledged' | 'disputed'): Tip {
    if (tutorId !== this.data.tutorId)
      throw new IdentityError('forbidden', 'Access denied');
    if (this.data.status !== 'pending')
      throw new IdentityError('conflict', 'Tip already decided');
    return new Tip({ ...this.data, status: decision });
  }

  maskForTutor(donorDisplayName: string | null) {
    if (this.data.isAnonymous) {
      return { donorId: null, donorDisplayName: 'Anonymous' };
    }
    return {
      donorId: this.data.donorId,
      donorDisplayName: donorDisplayName ?? 'Member',
    };
  }
}

function safeHttpsHostUrl(
  raw: string | undefined | null,
  allowedHosts: readonly string[],
) {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      !allowedHosts.includes(url.hostname.toLowerCase())
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function validateSponsorshipUrls(input: {
  kofiUrl?: string | null;
  githubSponsorsUrl?: string | null;
  platformQrEnabled?: boolean;
  platformQrObjectKey?: string | null;
}) {
  const kofiUrl = safeHttpsHostUrl(input.kofiUrl, [
    'ko-fi.com',
    'www.ko-fi.com',
  ]);
  const githubSponsorsUrl = safeHttpsHostUrl(input.githubSponsorsUrl, [
    'github.com',
  ]);
  const platformQrObjectKey = input.platformQrObjectKey?.trim() || null;
  const platformQrEnabled = Boolean(
    input.platformQrEnabled && platformQrObjectKey,
  );
  return {
    kofiUrl,
    githubSponsorsUrl:
      githubSponsorsUrl &&
      new URL(githubSponsorsUrl).pathname.startsWith('/sponsors/')
        ? githubSponsorsUrl
        : null,
    platformQrEnabled,
    platformQrObjectKey: platformQrEnabled ? platformQrObjectKey : null,
  };
}

export type CertificateData = {
  id: string;
  certificateCode: string;
  tutorId: string;
  totalCompletedSessions: number;
  totalCompletedMinutes: number;
  periodStart: string;
  periodEnd: string;
  pdfObjectKey: string;
  issuedAt: Date;
  revokedAt: Date | null;
};

export class TutorCertificate {
  private constructor(public readonly data: CertificateData) {}

  static issue(
    input: Omit<CertificateData, 'issuedAt' | 'revokedAt'>,
    now: Date,
  ): TutorCertificate {
    if (
      !input.id ||
      !input.certificateCode ||
      !input.tutorId ||
      !Number.isInteger(input.totalCompletedSessions) ||
      input.totalCompletedSessions < 0 ||
      !Number.isInteger(input.totalCompletedMinutes) ||
      input.totalCompletedMinutes < 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.periodStart) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.periodEnd) ||
      input.periodEnd < input.periodStart ||
      !input.pdfObjectKey
    ) {
      throw new IdentityError('invalid', 'Invalid certificate');
    }
    return new TutorCertificate({
      ...input,
      issuedAt: now,
      revokedAt: null,
    });
  }

  static restore(data: CertificateData): TutorCertificate {
    return new TutorCertificate({ ...data });
  }

  revoke(now: Date): TutorCertificate {
    if (this.data.revokedAt)
      throw new IdentityError('conflict', 'Certificate already revoked');
    return new TutorCertificate({ ...this.data, revokedAt: now });
  }
}

export type ReportTargetType =
  | 'tutor_profile'
  | 'tutoring_session'
  | 'session_message'
  | 'whiteboard'
  | 'study_post'
  | 'study_reply'
  | 'resource';

export type ReportCategory =
  | 'flirting_harassment'
  | 'off_topic_dating'
  | 'off_platform_solicitation'
  | 'inappropriate_media'
  | 'academic_dishonesty'
  | 'spam';

export type ReportStatus = 'open' | 'reviewing' | 'actioned' | 'dismissed';

export type StrikeLevel =
  'warning' | 'mute_48h' | 'booking_pause_7d' | 'suspension';

export type ContentReportData = {
  id: string;
  reporterId: string | null;
  targetType: ReportTargetType;
  targetId: string;
  category: ReportCategory;
  details: string | null;
  evidenceSnapshot: Record<string, unknown>;
  status: ReportStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  resolutionNote: string | null;
};

export class ContentReport {
  private constructor(public readonly data: ContentReportData) {}

  static open(input: {
    id: string;
    reporterId: string;
    targetType: ReportTargetType;
    targetId: string;
    category: ReportCategory;
    details: string | null;
    evidenceSnapshot: Record<string, unknown>;
  }): ContentReport {
    const details = input.details?.trim() || null;
    if (
      !input.id ||
      !input.reporterId ||
      !input.targetId ||
      (details?.length ?? 0) > 2000
    ) {
      throw new IdentityError('invalid', 'Invalid report');
    }
    return new ContentReport({
      id: input.id,
      reporterId: input.reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      category: input.category,
      details,
      evidenceSnapshot: structuredClone(input.evidenceSnapshot),
      status: 'open',
      reviewedBy: null,
      reviewedAt: null,
      resolutionNote: null,
    });
  }

  static restore(data: ContentReportData): ContentReport {
    return new ContentReport({ ...data });
  }

  resolve(
    adminId: string,
    status: 'reviewing' | 'actioned' | 'dismissed',
    resolutionNote: string | null,
    now: Date,
  ): ContentReport {
    if (!adminId) throw new IdentityError('forbidden', 'Access denied');
    if (this.data.status === 'actioned' || this.data.status === 'dismissed')
      throw new IdentityError('conflict', 'Report already closed');
    return new ContentReport({
      ...this.data,
      status,
      reviewedBy: adminId,
      reviewedAt: now,
      resolutionNote: resolutionNote?.trim() || null,
    });
  }
}

export type ModerationStrikeData = {
  id: string;
  userId: string;
  reportId: string | null;
  level: StrikeLevel;
  reason: string;
  expiresAt: Date | null;
  issuedBy: string;
};

export class ModerationStrike {
  private constructor(public readonly data: ModerationStrikeData) {}

  static issue(input: ModerationStrikeData, now: Date): ModerationStrike {
    const reason = input.reason.trim();
    if (
      !input.id ||
      !input.userId ||
      !input.issuedBy ||
      input.userId === input.issuedBy ||
      reason.length < 3 ||
      reason.length > 1000 ||
      (input.expiresAt &&
        (!Number.isFinite(input.expiresAt.getTime()) ||
          input.expiresAt.getTime() <= now.getTime()))
    ) {
      throw new IdentityError('invalid', 'Invalid moderation strike');
    }
    return new ModerationStrike({ ...input, reason });
  }
}
