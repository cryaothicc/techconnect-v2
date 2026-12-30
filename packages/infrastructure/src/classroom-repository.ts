import type {
  Asset,
  Board,
  ClassroomRepository,
  Message,
  ObserverRecord,
  Review,
  SessionLog,
} from '@techconnect/application';
import { IdentityError } from '@techconnect/domain';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as s from './db/schema';
import { lockUserPair } from './pair-lock';

type Db = PostgresJsDatabase<typeof s>;
export class DrizzleClassroomRepository implements ClassroomRepository {
  constructor(private readonly db: Db) {}
  transaction<T>(fn: (tx: ClassroomRepository) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) =>
      fn(new DrizzleClassroomRepository(tx as unknown as Db)),
    );
  }
  async lockSession(id: string) {
    const key = `classroom:${id}`;
    await this.db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`,
    );
  }
  lockPair(a: string, b: string) {
    return lockUserPair(this.db, a, b);
  }
  async getSession(id: string) {
    const t = s.tutoringSessions;
    return (
      (
        await this.db
          .select({
            id: t.id,
            learnerId: t.learnerId,
            tutorId: t.tutorId,
            status: t.status,
            allowObservers: t.allowObservers,
            startsAt: t.scheduledStart,
            endsAt: t.scheduledEnd,
            completedAt: t.endedAt,
          })
          .from(t)
          .where(eq(t.id, id))
          .limit(1)
      )[0] ?? null
    );
  }
  async hasBlock(a: string, b: string) {
    const t = s.userBlocks;
    return !!(
      await this.db
        .select({ id: t.blockerId })
        .from(t)
        .where(sql`(${t.blockerId} = ${a} and ${t.blockedId} = ${b}) or
      (${t.blockerId} = ${b} and ${t.blockedId} = ${a})`)
        .limit(1)
    )[0];
  }
  private observer(
    row: typeof s.sessionParticipants.$inferSelect,
  ): ObserverRecord {
    return {
      userId: row.userId,
      status: row.status,
      learnerApprovedAt: row.learnerApprovedAt,
      tutorApprovedAt: row.tutorApprovedAt,
      removalPending: row.removalPending,
    };
  }
  async getObserver(id: string, userId: string) {
    const t = s.sessionParticipants;
    const row = (
      await this.db
        .select()
        .from(t)
        .where(and(eq(t.sessionId, id), eq(t.userId, userId)))
        .limit(1)
    )[0];
    return row ? this.observer(row) : null;
  }
  async saveObserver(id: string, o: ObserverRecord, revokedBy?: string) {
    const t = s.sessionParticipants;
    const values = {
      status: o.status,
      learnerApprovedAt: o.learnerApprovedAt,
      tutorApprovedAt: o.tutorApprovedAt,
      removalPending: o.removalPending ?? false,
      revokedBy: revokedBy ?? null,
      revokedAt: o.status === 'revoked' ? new Date() : null,
    };
    await this.db
      .insert(t)
      .values({ sessionId: id, userId: o.userId, ...values })
      .onConflictDoUpdate({ target: [t.sessionId, t.userId], set: values });
  }
  async listObservers(id: string) {
    return (
      await this.db
        .select()
        .from(s.sessionParticipants)
        .where(eq(s.sessionParticipants.sessionId, id))
    ).map((r) => this.observer(r));
  }
  async setAllowObservers(id: string, allow: boolean) {
    await this.db
      .update(s.tutoringSessions)
      .set({ allowObservers: allow })
      .where(eq(s.tutoringSessions.id, id));
  }
  async pendingRemovals() {
    return this.db
      .select({
        sessionId: s.sessionParticipants.sessionId,
        userId: s.sessionParticipants.userId,
      })
      .from(s.sessionParticipants)
      .where(eq(s.sessionParticipants.removalPending, true))
      .limit(100);
  }
  async markRemoved(id: string, userId: string) {
    const t = s.sessionParticipants;
    await this.db
      .update(t)
      .set({ removalPending: false })
      .where(
        and(eq(t.sessionId, id), eq(t.userId, userId), eq(t.status, 'revoked')),
      );
  }
  async listMessages(id: string) {
    const t = s.sessionMessages;
    return this.db
      .select({
        id: t.id,
        senderId: t.senderId,
        body: t.body,
        createdAt: t.createdAt,
      })
      .from(t)
      .where(eq(t.sessionId, id))
      .orderBy(asc(t.createdAt), asc(t.id))
      .limit(500);
  }
  async addMessage(id: string, m: Message) {
    await this.db.insert(s.sessionMessages).values({ ...m, sessionId: id });
  }
  async getBoard(id: string): Promise<Board | null> {
    const row = (
      await this.db
        .select()
        .from(s.whiteboardStates)
        .where(eq(s.whiteboardStates.sessionId, id))
        .limit(1)
    )[0];
    if (!row) return null;
    const data = row.sceneData as {
      elements: Record<string, unknown>[];
      grid: boolean;
    };
    return { version: row.version, elements: data.elements, grid: data.grid };
  }
  async saveBoard(id: string, board: Board, expected: number, userId: string) {
    const t = s.whiteboardStates,
      sceneData = { elements: board.elements, grid: board.grid };
    if (expected === 0) {
      const rows = await this.db
        .insert(t)
        .values({ sessionId: id, sceneData, version: 1, updatedBy: userId })
        .onConflictDoNothing()
        .returning({ id: t.sessionId });
      return !!rows.length;
    }
    const rows = await this.db
      .update(t)
      .set({
        sceneData,
        version: expected + 1,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(t.sessionId, id), eq(t.version, expected)))
      .returning({ id: t.sessionId });
    return !!rows.length;
  }
  async listAssets(id: string) {
    const t = s.sessionAssets;
    return this.db
      .select({
        id: t.id,
        uploadedBy: t.uploadedBy,
        originalName: t.originalName,
        mimeType: t.mimeType,
        sizeBytes: t.sizeBytes,
      })
      .from(t)
      .where(and(eq(t.sessionId, id), eq(t.scanStatus, 'clean')));
  }
  async getAsset(id: string, assetId: string): Promise<Asset | null> {
    const t = s.sessionAssets;
    return (
      (
        await this.db
          .select({
            id: t.id,
            uploadedBy: t.uploadedBy,
            originalName: t.originalName,
            mimeType: t.mimeType,
            sizeBytes: t.sizeBytes,
            storageKey: t.storageObjectKey,
          })
          .from(t)
          .where(
            and(
              eq(t.sessionId, id),
              eq(t.id, assetId),
              eq(t.scanStatus, 'clean'),
            ),
          )
          .limit(1)
      )[0] ?? null
    );
  }
  async addAsset(id: string, a: Asset) {
    const { storageKey, ...rest } = a;
    await this.db.insert(s.sessionAssets).values({
      ...rest,
      sessionId: id,
      storageObjectKey: storageKey,
      scanStatus: 'clean',
    });
  }
  async listLogs(id: string) {
    const t = s.sessionLogs;
    return this.db
      .select({
        authorId: t.authorId,
        topicsCovered: t.topicsCovered,
        accomplishments: t.accomplishments,
        homework: t.homework,
        nextSteps: t.nextSteps,
      })
      .from(t)
      .where(eq(t.sessionId, id));
  }
  async saveLog(id: string, log: SessionLog, role: 'learner' | 'tutor') {
    const t = s.sessionLogs;
    await this.db
      .insert(t)
      .values({ ...log, sessionId: id, authorRole: role })
      .onConflictDoUpdate({
        target: [t.sessionId, t.authorId],
        set: {
          topicsCovered: log.topicsCovered,
          accomplishments: log.accomplishments,
          homework: log.homework,
          nextSteps: log.nextSteps,
        },
      });
  }
  async saveReview(id: string, r: Review) {
    const t = s.sessionReviews;
    const rows = await this.db
      .insert(t)
      .values({
        id: r.id,
        sessionId: id,
        reviewerId: r.reviewerId,
        revieweeId: r.revieweeId,
        rating: r.rating,
        comment: r.comment,
        moderationStatus: 'pending',
      })
      .onConflictDoNothing()
      .returning({ id: t.id });
    if (!rows.length)
      throw new IdentityError('conflict', 'Review already submitted');
    if (r.tags.length)
      await this.db
        .insert(s.reviewTags)
        .values(r.tags.map((tag) => ({ reviewId: r.id, tag })));
  }
  async listReviews(id: string, reviewerId: string) {
    const t = s.sessionReviews;
    const rows = await this.db
      .select({
        id: t.id,
        reviewerId: t.reviewerId,
        revieweeId: t.revieweeId,
        rating: t.rating,
        comment: t.comment,
      })
      .from(t)
      .where(and(eq(t.sessionId, id), eq(t.reviewerId, reviewerId)));
    return Promise.all(
      rows.map(async (r) => ({
        ...r,
        tags: (
          await this.db
            .select({ tag: s.reviewTags.tag })
            .from(s.reviewTags)
            .where(eq(s.reviewTags.reviewId, r.id))
        ).map((x) => x.tag),
      })),
    );
  }
  async audit(
    actorId: string,
    action: string,
    entityId: string,
    correlationId: string,
  ) {
    await this.db.insert(s.auditLogs).values({
      actorId,
      action,
      entityType: 'classroom',
      entityId,
      correlationId,
      metadata: {},
    });
  }
}
