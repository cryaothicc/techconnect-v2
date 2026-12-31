export type SponsorshipInfo = {
  kofiUrl: string | null;
  githubSponsorsUrl: string | null;
  platformQrEnabled: boolean;
};

export type TipMethodItem = {
  id: string;
  tutorId: string;
  provider:
    | 'qr_ph'
    | 'gcash'
    | 'maya'
    | 'gotyme'
    | 'seabank'
    | 'bank_transfer'
    | 'other';
  displayLabel: string;
  isPrimary: boolean;
  isActive: boolean;
  hasQr: boolean;
};

export type TutorTipItem = {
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
  status: 'pending' | 'acknowledged' | 'disputed' | 'expired';
  createdAt: string;
};

export type SentTipItem = {
  id: string;
  sessionId: string | null;
  tutorId: string;
  tutorDisplayName: string;
  tipMethodId: string | null;
  isAnonymous: boolean;
  amount: number;
  currency: string;
  referenceCode: string | null;
  status: 'pending' | 'acknowledged' | 'disputed' | 'expired';
  createdAt: string;
};

export type CertificateItem = {
  id: string;
  certificateCode: string;
  tutorId: string;
  totalCompletedSessions: number;
  totalCompletedMinutes: number;
  periodStart: string;
  periodEnd: string;
  issuedAt: string;
  revokedAt: string | null;
};

export type CertificateVerification =
  | { status: 'not_found' }
  | {
      status: 'valid' | 'revoked';
      certificateCode: string;
      tutorDisplayName: string;
      totalCompletedSessions: number;
      totalCompletedMinutes: number;
      periodStart: string;
      periodEnd: string;
      issuedAt: string;
      revokedAt: string | null;
    };

export type ContentReportItem = {
  id: string;
  reporterId: string | null;
  targetType: string;
  targetId: string;
  category: string;
  details: string | null;
  evidenceSnapshot: Record<string, unknown>;
  status: 'open' | 'reviewing' | 'actioned' | 'dismissed';
  reviewedBy: string | null;
  reviewedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
};

export type StrikeItem = {
  id: string;
  userId: string;
  reportId: string | null;
  level: 'warning' | 'mute_48h' | 'booking_pause_7d' | 'suspension';
  reason: string;
  expiresAt: string | null;
  createdAt: string;
};

export type AdminAnalyticsSummary = {
  verifiedMembers: number;
  activeTutors: number;
  completedSessions: number;
  approvedResources: number;
  activeAnnouncements: number;
  openReports: number;
  activeStrikes: number;
  recordedTips: number;
};

export type AdminSessionHistoryItem = {
  id: string;
  topicTitle: string;
  subjectName: string;
  tutorId: string;
  tutorDisplayName: string;
  learnerId: string;
  learnerDisplayName: string;
  mode: 'scheduled' | 'instant';
  status: string;
  startsAt: string;
  endsAt: string;
  reportCount: number;
};
