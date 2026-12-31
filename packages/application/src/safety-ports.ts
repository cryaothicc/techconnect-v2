import type {
  CertificateData,
  ContentReportData,
  ModerationStrikeData,
  ReportStatus,
  ReportTargetType,
  TipData,
  TipMethodData,
  TipStatus,
} from '@techconnect/domain';

export type PublicTipMethod = Omit<
  TipMethodData,
  'accountIdentifierEncrypted' | 'qrObjectKey'
> & { hasQr: boolean };

export type TipViewForTutor = {
  id: string;
  sessionId: string | null;
  tutorId: string;
  tipMethodId: string | null;
  donorId: string | null;
  donorDisplayName: string;
  isAnonymous: boolean;
  amount: number;
  currency: string;
  referenceCode: string | null;
  hasProof: boolean;
  status: TipStatus;
  createdAt: Date;
};

export type TipViewForDonor = {
  id: string;
  sessionId: string | null;
  tutorId: string;
  tutorDisplayName: string;
  tipMethodId: string | null;
  isAnonymous: boolean;
  amount: number;
  currency: string;
  referenceCode: string | null;
  status: TipStatus;
  createdAt: Date;
};

export type CertificateSummary = Omit<CertificateData, 'pdfObjectKey'>;

export type AdminAnalytics = {
  verifiedMembers: number;
  activeTutors: number;
  completedSessions: number;
  approvedResources: number;
  activeAnnouncements: number;
  openReports: number;
  activeStrikes: number;
  recordedTips: number;
};

export type AdminSessionHistoryRow = {
  id: string;
  topicTitle: string;
  subjectName: string;
  tutorId: string;
  tutorDisplayName: string;
  learnerId: string;
  learnerDisplayName: string;
  mode: 'scheduled' | 'instant';
  status: string;
  startsAt: Date;
  endsAt: Date;
  reportCount: number;
};

export type SafetyNotice = {
  recipientId: string;
  type: 'tip_recorded' | 'certificate_issued' | 'moderation_notice';
  title: string;
  message: string;
  relatedEntityType: 'tutor_tip' | 'tutor_certificate' | 'moderation_strike';
  relatedEntityId: string;
};

export interface SafetyStorageGateway {
  store(bytes: Uint8Array): Promise<string>;
  remove(key: string): Promise<void>;
  sign(key: string, filename: string): Promise<string>;
}

export interface SafetyRepository {
  transaction<T>(fn: (tx: SafetyRepository) => Promise<T>): Promise<T>;
  lockPair(a: string, b: string): Promise<void>;
  hasBlock(a: string, b: string): Promise<boolean>;
  isVerifiedTutor(tutorId: string): Promise<boolean>;

  insertTipMethod(method: TipMethodData): Promise<void>;
  getTipMethod(id: string): Promise<TipMethodData | null>;
  listTipMethods(tutorId: string): Promise<TipMethodData[]>;
  clearPrimaryTipMethods(tutorId: string): Promise<void>;
  deactivateTipMethod(id: string, tutorId: string): Promise<boolean>;

  insertTip(tip: TipData): Promise<void>;
  getTip(id: string): Promise<TipData | null>;
  updateTipStatus(id: string, status: TipStatus): Promise<void>;
  listTipsForTutor(
    tutorId: string,
  ): Promise<
    (TipData & { donorDisplayName: string | null; createdAt: Date })[]
  >;
  listTipsForDonor(
    donorId: string,
  ): Promise<(TipData & { tutorDisplayName: string; createdAt: Date })[]>;
  getSessionParticipant(
    sessionId: string,
  ): Promise<{ tutorId: string; learnerId: string } | null>;

  computeTutorCompletedStats(
    tutorId: string,
    periodStart: string,
    periodEnd: string,
  ): Promise<{
    displayName: string;
    totalCompletedSessions: number;
    totalCompletedMinutes: number;
  }>;
  insertCertificate(cert: CertificateData): Promise<void>;
  getCertificate(id: string): Promise<CertificateData | null>;
  getCertificateByCode(
    code: string,
  ): Promise<(CertificateData & { tutorDisplayName: string }) | null>;
  listCertificatesForTutor(tutorId: string): Promise<CertificateData[]>;
  revokeCertificate(id: string, revokedAt: Date): Promise<void>;

  captureReportEvidence(
    targetType: ReportTargetType,
    targetId: string,
  ): Promise<{
    targetOwnerId: string | null;
    snapshot: Record<string, unknown>;
    offPlatformWarnings: string[];
  } | null>;
  insertReport(report: ContentReportData): Promise<void>;
  getReport(id: string): Promise<ContentReportData | null>;
  listReports(): Promise<(ContentReportData & { createdAt: Date })[]>;
  updateReport(
    id: string,
    patch: {
      status: ReportStatus;
      reviewedBy: string;
      reviewedAt: Date;
      resolutionNote: string | null;
    },
  ): Promise<void>;
  insertStrike(strike: ModerationStrikeData): Promise<void>;
  listStrikesForUser(
    userId: string,
  ): Promise<(ModerationStrikeData & { createdAt: Date })[]>;
  getAdminAnalytics(): Promise<AdminAnalytics>;
  listSessionHistory(): Promise<AdminSessionHistoryRow[]>;

  notify(notice: SafetyNotice): Promise<void>;
  audit(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    correlationId: string,
  ): Promise<void>;
}
