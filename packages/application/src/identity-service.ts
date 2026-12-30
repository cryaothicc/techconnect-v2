import {
  type Actor,
  authorize,
  type ConsentType,
  IdentityError,
  Profile,
  type ProfileInput,
  Verification,
} from '@techconnect/domain';
import type {
  AuditEvent,
  IdentityClock,
  IdentityRepository,
  ProofGateway,
  SessionIdentity,
  StudentIdProtector,
} from './identity-ports';

const consentTypes: readonly ConsentType[] = [
  'privacy_policy',
  'terms_and_honor_code',
  'public_tutor_listing',
  'session_recording',
];

export class IdentityService {
  constructor(
    private readonly repo: IdentityRepository,
    private readonly protector: StudentIdProtector,
    private readonly proofs: ProofGateway,
    public readonly policyVersion: string,
    private readonly clock: IdentityClock,
  ) {}

  async actorFor(session: SessionIdentity | null): Promise<Actor | null> {
    if (!session) return null;
    if (!session.emailVerified) return { ...session, roles: [] };
    await this.repo.ensureLearner(session.userId);
    return { ...session, roles: await this.repo.getRoles(session.userId) };
  }

  private async access(
    actor: Actor | null,
    target: string,
    roles?: readonly ('learner' | 'tutor' | 'admin')[],
  ) {
    const current = authorize(actor, { roles });
    const blocked =
      current.userId !== target &&
      (await this.repo.hasBlock(current.userId, target));
    return authorize(current, { blocked });
  }

  private audit(
    tx: IdentityRepository,
    actor: Actor,
    action: string,
    entityType: AuditEvent['entityType'],
    entityId: string,
    correlationId: string,
  ) {
    return tx.appendAudit({
      actorId: actor.userId,
      action,
      entityType,
      entityId,
      correlationId,
    });
  }

  private async hasRequiredConsent(repo: IdentityRepository, userId: string) {
    return (
      (await repo.hasConsent(userId, 'privacy_policy', this.policyVersion)) &&
      (await repo.hasConsent(
        userId,
        'terms_and_honor_code',
        this.policyVersion,
      ))
    );
  }

  async ownProfile(actor: Actor | null) {
    const current = authorize(actor);
    const profile = await this.repo.getProfile(current.userId);
    return profile ? Profile.create(profile).data : null;
  }

  async getPublicProfile(actor: Actor | null, target: string) {
    await this.access(actor, target);
    const profile = await this.repo.getProfile(target);
    if (!profile || !(await this.hasRequiredConsent(this.repo, target)))
      throw new IdentityError('not_found', 'Profile not found');
    return Profile.create(profile).toPublic();
  }

  async updateProfile(
    actor: Actor | null,
    target: string,
    input: ProfileInput,
    correlationId: string,
  ) {
    const current = authorize(actor, { ownerId: target });
    const profile = Profile.create({ ...input, userId: target }).data;
    await this.repo.transaction(async (tx) => {
      if (!(await this.hasRequiredConsent(tx, target)))
        throw new IdentityError('forbidden', 'Current consent required');
      await tx.putProfile(profile);
      await this.audit(
        tx,
        current,
        'profile.updated',
        'profile',
        target,
        correlationId,
      );
    });
    return profile;
  }

  async consent(
    actor: Actor | null,
    input: { type: ConsentType; version: string; accepted: boolean },
    correlationId: string,
  ) {
    const current = authorize(actor);
    if (
      !consentTypes.includes(input.type) ||
      input.version !== this.policyVersion ||
      typeof input.accepted !== 'boolean'
    )
      throw new IdentityError('invalid', 'Invalid consent');
    await this.repo.transaction(async (tx) => {
      if (input.accepted)
        await tx.putConsent(current.userId, input.type, input.version);
      else await tx.revokeConsent(current.userId, input.type, input.version);
      await this.audit(
        tx,
        current,
        input.accepted ? 'consent.granted' : 'consent.revoked',
        'consent',
        current.userId,
        correlationId,
      );
    });
  }

  async submitVerification(
    actor: Actor | null,
    input: { studentId: string; proof: Uint8Array },
    correlationId: string,
  ) {
    const current = authorize(actor);
    const id = input.studentId.trim().toUpperCase();
    if (
      id.length < 4 ||
      id.length > 128 ||
      Array.from(id).some((char) => {
        const code = char.charCodeAt(0);
        return code < 32 || code === 127;
      }) ||
      input.proof.length === 0 ||
      input.proof.length > 5 * 1024 * 1024
    )
      throw new IdentityError('invalid', 'Invalid verification');
    if (
      !(await this.repo.getProfile(current.userId)) ||
      !(await this.hasRequiredConsent(this.repo, current.userId))
    )
      throw new IdentityError(
        'forbidden',
        'Profile and current consent required',
      );
    const existing = await this.repo.latestVerification(current.userId);
    if (
      existing &&
      (existing.status !== 'purged' ||
        (await this.repo.isMemberVerified(current.userId)))
    )
      throw new IdentityError('conflict', 'Verification already submitted');
    const protectedId = await this.protector.protect(id);
    const key = await this.proofs.store(input.proof);
    const record = Verification.submit({
      id: existing?.id ?? this.clock.id(),
      userId: current.userId,
      ...protectedId,
      proofKey: key,
    }).data;
    try {
      await this.repo.transaction(async (tx) => {
        if (existing) await tx.resubmitVerification(record);
        else await tx.putVerification(record);
        await this.audit(
          tx,
          current,
          'verification.submitted',
          'verification',
          record.id,
          correlationId,
        );
      });
    } catch (error) {
      await this.proofs.remove(key);
      throw error;
    }
    return { id: record.id, status: record.status };
  }

  async ownVerification(actor: Actor | null) {
    const current = authorize(actor);
    const record = await this.repo.latestVerification(current.userId);
    return record
      ? {
          id: record.id,
          status: record.status,
          canResubmit:
            record.status === 'purged' &&
            !(await this.repo.isMemberVerified(current.userId)),
        }
      : null;
  }

  private async reviewable(actor: Actor | null, id: string) {
    const current = authorize(actor, { roles: ['admin'] });
    const record = await this.repo.getVerification(id);
    if (!record) throw new IdentityError('not_found', 'Verification not found');
    await this.access(current, record.userId, ['admin']);
    if (current.userId === record.userId)
      throw new IdentityError('forbidden', 'Access denied');
    return { current, record };
  }

  async listPending(actor: Actor | null) {
    const current = authorize(actor, { roles: ['admin'] });
    const records = await this.repo.pendingVerifications(50);
    const visible = [];
    for (const record of records) {
      if (
        record.userId !== current.userId &&
        !(await this.repo.hasBlock(current.userId, record.userId))
      )
        visible.push({
          id: record.id,
          userId: record.userId,
          status: record.status,
        });
    }
    return visible;
  }

  async reviewDetail(actor: Actor | null, id: string, correlationId: string) {
    const { current, record } = await this.reviewable(actor, id);
    if (record.status === 'purged')
      throw new IdentityError('conflict', 'Verification proof was purged');
    const studentId = await this.protector.reveal(record.encryptedId);
    const proofUrl = record.proofKey
      ? await this.proofs.sign(record.proofKey)
      : null;
    await this.audit(
      this.repo,
      current,
      'verification.viewed',
      'verification',
      id,
      correlationId,
    );
    return {
      id,
      userId: record.userId,
      status: record.status,
      studentId,
      proofUrl,
    };
  }

  async reviewVerification(
    actor: Actor | null,
    id: string,
    decision: 'approved' | 'rejected',
    correlationId: string,
  ) {
    const { current, record } = await this.reviewable(actor, id);
    const updated = Verification.restore(record).review(
      current.userId,
      decision,
      this.clock.now(),
    ).data;
    await this.repo.transaction(async (tx) => {
      await tx.updateVerification(updated, record);
      if (decision === 'approved')
        await tx.setMemberVerified(record.userId, true);
      await this.audit(
        tx,
        current,
        'verification.' + decision,
        'verification',
        id,
        correlationId,
      );
    });
    return { id, status: updated.status };
  }

  async purgeProof(actor: Actor | null, id: string, correlationId: string) {
    const { current, record } = await this.reviewable(actor, id);
    const updated = Verification.restore(record).purge().data;
    if (record.proofKey) await this.proofs.remove(record.proofKey);
    await this.repo.transaction(async (tx) => {
      await tx.updateVerification(updated, record);
      await this.audit(
        tx,
        current,
        'verification.purged',
        'verification',
        id,
        correlationId,
      );
    });
    return { id, status: updated.status };
  }

  async block(actor: Actor | null, target: string, correlationId: string) {
    const current = authorize(actor);
    if (current.userId === target)
      throw new IdentityError('forbidden', 'Access denied');
    if (!(await this.repo.userExists(target)))
      throw new IdentityError('not_found', 'User not found');
    await this.repo.transaction(async (tx) => {
      await tx.setBlock(current.userId, target);
      await this.audit(
        tx,
        current,
        'user.blocked',
        'block',
        target,
        correlationId,
      );
    });
  }

  async unblock(actor: Actor | null, target: string, correlationId: string) {
    const current = authorize(actor);
    await this.repo.transaction(async (tx) => {
      await tx.removeBlock(current.userId, target);
      await this.audit(
        tx,
        current,
        'user.unblocked',
        'block',
        target,
        correlationId,
      );
    });
  }

  async grantTutor(actor: Actor | null, target: string, correlationId: string) {
    const current = await this.access(actor, target, ['admin']);
    if (
      current.userId === target ||
      !(await this.repo.isMemberVerified(target))
    )
      throw new IdentityError('forbidden', 'Access denied');
    await this.repo.transaction(async (tx) => {
      await tx.grantTutor(target, current.userId);
      await this.audit(
        tx,
        current,
        'role.tutor_granted',
        'role',
        target,
        correlationId,
      );
    });
  }
}
