import type { AuditEvent, IdentityRepository } from '@techconnect/application';
import {
  type ConsentType,
  IdentityError,
  type ProfileData,
  type VerificationData,
} from '@techconnect/domain';
import { and, desc, eq, isNull, or } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from './db/schema';
import { lockUserPair } from './pair-lock';

type Db = PostgresJsDatabase<typeof schema>;
type VerificationRow = typeof schema.userVerifications.$inferSelect;
function verification(row: VerificationRow): VerificationData {
  return {
    id: row.id,
    userId: row.userId,
    encryptedId: row.studentIdEncrypted,
    idHash: row.studentIdHash,
    proofKey: row.proofObjectKey,
    status: row.status,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
  };
}
function uniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: string; cause?: unknown };
  return e.code === '23505' || (e.cause !== error && uniqueViolation(e.cause));
}
export class DrizzleIdentityRepository implements IdentityRepository {
  constructor(private readonly db: Db) {}
  transaction<T>(fn: (tx: IdentityRepository) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) =>
      fn(new DrizzleIdentityRepository(tx as unknown as Db)),
    );
  }
  async ensureLearner(userId: string) {
    await this.db
      .insert(schema.userRoles)
      .values({ userId, role: 'learner' })
      .onConflictDoNothing();
  }
  async getRoles(userId: string) {
    return (
      await this.db
        .select({ role: schema.userRoles.role })
        .from(schema.userRoles)
        .where(eq(schema.userRoles.userId, userId))
    ).map((r) => r.role);
  }
  async userExists(userId: string) {
    return !!(
      await this.db
        .select({ id: schema.user.id })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .limit(1)
    )[0];
  }
  async hasBlock(a: string, b: string) {
    const t = schema.userBlocks;
    return !!(
      await this.db
        .select({ id: t.blockerId })
        .from(t)
        .where(
          or(
            and(eq(t.blockerId, a), eq(t.blockedId, b)),
            and(eq(t.blockerId, b), eq(t.blockedId, a)),
          ),
        )
        .limit(1)
    )[0];
  }
  async getProfile(userId: string): Promise<ProfileData | null> {
    const p = schema.profiles;
    return (
      (
        await this.db
          .select({
            userId: p.userId,
            displayName: p.displayName,
            program: p.program,
            yearLevel: p.yearLevel,
            bio: p.bio,
          })
          .from(p)
          .where(and(eq(p.userId, userId), eq(p.isActive, true)))
          .limit(1)
      )[0] ?? null
    );
  }
  async putProfile(p: ProfileData) {
    const rows = await this.db
      .insert(schema.profiles)
      .values(p)
      .onConflictDoUpdate({
        target: schema.profiles.userId,
        set: {
          displayName: p.displayName,
          program: p.program,
          yearLevel: p.yearLevel,
          bio: p.bio,
          updatedAt: new Date(),
        },
        setWhere: eq(schema.profiles.isActive, true),
      })
      .returning({ id: schema.profiles.userId });
    if (!rows.length) throw new IdentityError('forbidden', 'Access denied');
  }
  async setMemberVerified(userId: string, verified: boolean) {
    const rows = await this.db
      .update(schema.profiles)
      .set({ isVerifiedMember: verified, updatedAt: new Date() })
      .where(
        and(
          eq(schema.profiles.userId, userId),
          eq(schema.profiles.isActive, true),
        ),
      )
      .returning({ id: schema.profiles.userId });
    if (!rows.length)
      throw new IdentityError('conflict', 'Active profile required');
  }
  async isMemberVerified(userId: string) {
    const p = schema.profiles;
    return !!(
      await this.db
        .select({ id: p.userId })
        .from(p)
        .where(
          and(
            eq(p.userId, userId),
            eq(p.isActive, true),
            eq(p.isVerifiedMember, true),
          ),
        )
        .limit(1)
    )[0];
  }
  async hasConsent(userId: string, type: ConsentType, version: string) {
    const c = schema.userConsents;
    return !!(
      await this.db
        .select({ id: c.id })
        .from(c)
        .where(
          and(
            eq(c.userId, userId),
            eq(c.consentType, type),
            eq(c.policyVersion, version),
            isNull(c.revokedAt),
          ),
        )
        .limit(1)
    )[0];
  }
  async putConsent(userId: string, type: ConsentType, version: string) {
    await this.db
      .insert(schema.userConsents)
      .values({ userId, consentType: type, policyVersion: version })
      .onConflictDoNothing();
  }
  async revokeConsent(userId: string, type: ConsentType, version: string) {
    const c = schema.userConsents;
    await this.db
      .update(c)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(c.userId, userId),
          eq(c.consentType, type),
          eq(c.policyVersion, version),
          isNull(c.revokedAt),
        ),
      );
  }
  async putVerification(v: VerificationData) {
    try {
      await this.db.insert(schema.userVerifications).values({
        id: v.id,
        userId: v.userId,
        studentIdEncrypted: v.encryptedId,
        studentIdHash: v.idHash,
        proofObjectKey: v.proofKey,
        scanStatus: 'clean',
        status: v.status,
      });
    } catch (error) {
      if (uniqueViolation(error))
        throw new IdentityError('conflict', 'Verification already submitted');
      throw error;
    }
  }
  async resubmitVerification(v: VerificationData) {
    const t = schema.userVerifications;
    try {
      const rows = await this.db
        .update(t)
        .set({
          studentIdEncrypted: v.encryptedId,
          studentIdHash: v.idHash,
          proofObjectKey: v.proofKey,
          scanStatus: 'clean',
          status: 'pending',
          reviewedBy: null,
          reviewedAt: null,
          rejectionReason: null,
          updatedAt: new Date(),
        })
        .where(
          and(eq(t.id, v.id), eq(t.userId, v.userId), eq(t.status, 'purged')),
        )
        .returning({ id: t.id });
      if (!rows.length)
        throw new IdentityError('conflict', 'Verification changed');
    } catch (error) {
      if (uniqueViolation(error))
        throw new IdentityError('conflict', 'Verification already submitted');
      throw error;
    }
  }
  async getVerification(id: string) {
    const row = (
      await this.db
        .select()
        .from(schema.userVerifications)
        .where(eq(schema.userVerifications.id, id))
        .limit(1)
    )[0];
    return row ? verification(row) : null;
  }
  async latestVerification(userId: string) {
    const row = (
      await this.db
        .select()
        .from(schema.userVerifications)
        .where(eq(schema.userVerifications.userId, userId))
        .orderBy(desc(schema.userVerifications.createdAt))
        .limit(1)
    )[0];
    return row ? verification(row) : null;
  }
  async pendingVerifications(limit: number) {
    return (
      await this.db
        .select()
        .from(schema.userVerifications)
        .where(eq(schema.userVerifications.status, 'pending'))
        .orderBy(schema.userVerifications.createdAt)
        .limit(Math.min(limit, 50))
    ).map(verification);
  }
  async updateVerification(v: VerificationData, previous: VerificationData) {
    const t = schema.userVerifications;
    const sameProof =
      previous.proofKey === null
        ? isNull(t.proofObjectKey)
        : eq(t.proofObjectKey, previous.proofKey);
    const rows = await this.db
      .update(t)
      .set({
        status: v.status,
        proofObjectKey: v.proofKey,
        reviewedBy: v.reviewedBy,
        reviewedAt: v.reviewedAt,
        updatedAt: new Date(),
      })
      .where(and(eq(t.id, v.id), eq(t.status, previous.status), sameProof))
      .returning({ id: t.id });
    if (!rows.length)
      throw new IdentityError('conflict', 'Verification changed');
  }
  async setBlock(blockerId: string, blockedId: string) {
    await lockUserPair(this.db, blockerId, blockedId);
    await this.db
      .insert(schema.userBlocks)
      .values({ blockerId, blockedId })
      .onConflictDoNothing();
  }
  async removeBlock(blockerId: string, blockedId: string) {
    await lockUserPair(this.db, blockerId, blockedId);
    await this.db
      .delete(schema.userBlocks)
      .where(
        and(
          eq(schema.userBlocks.blockerId, blockerId),
          eq(schema.userBlocks.blockedId, blockedId),
        ),
      );
  }
  async grantTutor(userId: string, assignedBy: string) {
    await this.db
      .insert(schema.userRoles)
      .values({ userId, role: 'tutor', assignedBy })
      .onConflictDoNothing();
  }
  async appendAudit(event: AuditEvent) {
    await this.db.insert(schema.auditLogs).values({ ...event, metadata: {} });
  }
}
