export type IdentityCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'invalid'
  | 'not_found'
  | 'conflict'
  | 'unavailable';
export type Role = 'learner' | 'tutor' | 'admin';
export type YearLevel = '1' | '2' | '3' | '4' | 'alumni';
export type ConsentType =
  | 'privacy_policy'
  | 'terms_and_honor_code'
  | 'public_tutor_listing'
  | 'session_recording';
export type Actor = {
  userId: string;
  roles: readonly Role[];
  emailVerified: boolean;
};

export class IdentityError extends Error {
  constructor(
    public readonly code: IdentityCode,
    message: string,
  ) {
    super(message);
    this.name = 'IdentityError';
  }
}

export function authorize(
  actor: Actor | null,
  policy: { ownerId?: string; blocked?: boolean; roles?: readonly Role[] } = {},
): Actor {
  if (!actor?.userId)
    throw new IdentityError('unauthenticated', 'Authentication required');
  if (
    !actor.emailVerified ||
    policy.blocked ||
    (policy.ownerId !== undefined && policy.ownerId !== actor.userId) ||
    (policy.roles && !policy.roles.some((role) => actor.roles.includes(role)))
  ) {
    throw new IdentityError('forbidden', 'Access denied');
  }
  return actor;
}

export type ProfileInput = {
  displayName: string;
  program: string;
  yearLevel: YearLevel;
  bio: string | null;
};
export type ProfileData = ProfileInput & { userId: string };
const years: readonly string[] = ['1', '2', '3', '4', 'alumni'];

export class Profile {
  private constructor(public readonly data: ProfileData) {}

  static create(input: ProfileData): Profile {
    const displayName = input.displayName.trim();
    const program = input.program.trim();
    const bio = input.bio?.trim() || null;
    const publicLabel = /^[\p{L}\p{M}\p{N} .,'()+&-]+$/u;
    const identifier =
      /\d{4}|[\p{L}\p{N}]{24,}|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/iu;
    const contact =
      /[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[\d ()-]{7,}\d)|(?:^|\s)@[\w.]{3,}/i;
    if (
      !input.userId ||
      displayName.length < 2 ||
      displayName.length > 80 ||
      program.length < 2 ||
      program.length > 80 ||
      !years.includes(input.yearLevel) ||
      (bio?.length ?? 0) > 500 ||
      !publicLabel.test(displayName) ||
      !publicLabel.test(program) ||
      identifier.test(displayName) ||
      identifier.test(program) ||
      [displayName, program, bio ?? ''].some((v) => contact.test(v))
    ) {
      throw new IdentityError('invalid', 'Invalid profile');
    }
    return new Profile({
      userId: input.userId,
      displayName,
      program,
      yearLevel: input.yearLevel,
      bio,
    });
  }

  toPublic(): ProfileData {
    const { userId, displayName, program, yearLevel } = this.data;
    return { userId, displayName, program, yearLevel, bio: null };
  }
}

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | 'purged';
export type VerificationData = {
  id: string;
  userId: string;
  encryptedId: string;
  idHash: string;
  proofKey: string | null;
  status: VerificationStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
};

export class Verification {
  private constructor(public readonly data: VerificationData) {}

  static submit(
    input: Pick<
      VerificationData,
      'id' | 'userId' | 'encryptedId' | 'idHash' | 'proofKey'
    >,
  ): Verification {
    if (
      !input.id ||
      !input.userId ||
      !input.encryptedId ||
      !input.idHash ||
      !input.proofKey
    )
      throw new IdentityError('invalid', 'Invalid verification');
    return new Verification({
      ...input,
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
    });
  }

  static restore(data: VerificationData): Verification {
    return new Verification({ ...data });
  }

  review(
    reviewerId: string,
    decision: 'approved' | 'rejected',
    at: Date,
  ): Verification {
    if (!reviewerId || reviewerId === this.data.userId)
      throw new IdentityError('forbidden', 'Access denied');
    if (this.data.status !== 'pending')
      throw new IdentityError('conflict', 'Verification already reviewed');
    if (decision !== 'approved' && decision !== 'rejected')
      throw new IdentityError('invalid', 'Invalid decision');
    return new Verification({
      ...this.data,
      status: decision,
      reviewedBy: reviewerId,
      reviewedAt: at,
    });
  }

  purge(): Verification {
    if (
      this.data.status !== 'approved' &&
      this.data.status !== 'rejected' &&
      this.data.status !== 'purged'
    )
      throw new IdentityError('conflict', 'Review required before purge');
    return new Verification({ ...this.data, status: 'purged', proofKey: null });
  }
}
