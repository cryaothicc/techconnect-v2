import type {
  Actor,
  ConsentType,
  ProfileData,
  Role,
  VerificationData,
} from '@techconnect/domain';

export type AuditEvent = {
  actorId: string;
  action: string;
  entityType: 'profile' | 'consent' | 'verification' | 'block' | 'role';
  entityId: string;
  correlationId: string;
};

export interface IdentityRepository {
  transaction<T>(fn: (tx: IdentityRepository) => Promise<T>): Promise<T>;
  ensureLearner(userId: string): Promise<void>;
  getRoles(userId: string): Promise<Role[]>;
  userExists(userId: string): Promise<boolean>;
  hasBlock(a: string, b: string): Promise<boolean>;
  getProfile(userId: string): Promise<ProfileData | null>;
  putProfile(profile: ProfileData): Promise<void>;
  setMemberVerified(userId: string, verified: boolean): Promise<void>;
  isMemberVerified(userId: string): Promise<boolean>;
  hasConsent(
    userId: string,
    type: ConsentType,
    version: string,
  ): Promise<boolean>;
  putConsent(userId: string, type: ConsentType, version: string): Promise<void>;
  revokeConsent(
    userId: string,
    type: ConsentType,
    version: string,
  ): Promise<void>;
  putVerification(record: VerificationData): Promise<void>;
  resubmitVerification(record: VerificationData): Promise<void>;
  getVerification(id: string): Promise<VerificationData | null>;
  latestVerification(userId: string): Promise<VerificationData | null>;
  pendingVerifications(limit: number): Promise<VerificationData[]>;
  updateVerification(
    record: VerificationData,
    previous: VerificationData,
  ): Promise<void>;
  setBlock(blocker: string, blocked: string): Promise<void>;
  removeBlock(blocker: string, blocked: string): Promise<void>;
  grantTutor(userId: string, assignedBy: string): Promise<void>;
  appendAudit(event: AuditEvent): Promise<void>;
}

export interface StudentIdProtector {
  protect(id: string): Promise<{ encryptedId: string; idHash: string }>;
  reveal(encryptedId: string): Promise<string>;
}
export interface ProofGateway {
  store(bytes: Uint8Array): Promise<string>;
  remove(key: string): Promise<void>;
  sign(key: string): Promise<string>;
}
export interface IdentityClock {
  now(): Date;
  id(): string;
}
export type SessionIdentity = { userId: string; emailVerified: boolean };
export type { Actor };
