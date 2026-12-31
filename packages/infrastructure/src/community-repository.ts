import type {
  AnnouncementRecord,
  CommunityNotice,
  CommunityRepository,
  PendingResourceItem,
  PostSearch,
  ResourceListItem,
  ResourceSearch,
  StudyPostRecord,
  StudyReplyRecord,
} from '@techconnect/application';
import type {
  ModerationStatus,
  ResourceData,
  ResourceMimeType,
  StudyPostData,
} from '@techconnect/domain';
import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as s from './db/schema';
import { lockUserPair } from './pair-lock';

type Db = PostgresJsDatabase<typeof s>;

const blocked = (
  a: SQL,
  b: SQL,
) => sql`exists (select 1 from ${s.userBlocks} where
  (${s.userBlocks.blockerId} = ${a} and ${s.userBlocks.blockedId} = ${b}) or
  (${s.userBlocks.blockerId} = ${b} and ${s.userBlocks.blockedId} = ${a}))`;

export class DrizzleCommunityRepository implements CommunityRepository {
  constructor(private readonly db: Db) {}

  transaction<T>(fn: (tx: CommunityRepository) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) =>
      fn(new DrizzleCommunityRepository(tx as unknown as Db)),
    );
  }

  lockPair(a: string, b: string) {
    return lockUserPair(this.db, a, b);
  }

  async hasBlock(a: string, b: string) {
    const t = s.userBlocks;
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

  async subjectExists(subjectId: string) {
    const row = (
      await this.db
        .select({ id: s.subjects.id })
        .from(s.subjects)
        .where(and(eq(s.subjects.id, subjectId), eq(s.subjects.isActive, true)))
        .limit(1)
    )[0];
    return !!row;
  }

  async insertResource(r: ResourceData) {
    await this.db.insert(s.resources).values({
      id: r.id,
      uploaderId: r.uploaderId,
      subjectId: r.subjectId,
      title: r.title,
      description: r.description,
      originalFilename: r.originalFilename,
      storageObjectKey: r.storageObjectKey,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      scanStatus: 'clean',
      moderationStatus: r.moderationStatus,
      reviewedBy: r.reviewedBy,
      reviewedAt: r.reviewedAt,
      downloadCount: r.downloadCount,
    });
  }

  async getResource(id: string): Promise<ResourceData | null> {
    const t = s.resources;
    const row = (
      await this.db
        .select({
          id: t.id,
          uploaderId: t.uploaderId,
          subjectId: t.subjectId,
          title: t.title,
          description: t.description,
          originalFilename: t.originalFilename,
          storageObjectKey: t.storageObjectKey,
          mimeType: t.mimeType,
          sizeBytes: t.sizeBytes,
          moderationStatus: t.moderationStatus,
          reviewedBy: t.reviewedBy,
          reviewedAt: t.reviewedAt,
          downloadCount: t.downloadCount,
        })
        .from(t)
        .where(eq(t.id, id))
        .limit(1)
    )[0];
    if (!row) return null;
    return { ...row, mimeType: row.mimeType as ResourceMimeType };
  }

  async listResources(
    viewerId: string,
    search: ResourceSearch,
  ): Promise<ResourceListItem[]> {
    const t = s.resources,
      p = s.profiles,
      sub = s.subjects;
    const term = search.q?.trim();
    const pattern = term ? `%${term.replace(/[\\%_]/g, '\\$&')}%` : '';
    const rows = await this.db
      .select({
        id: t.id,
        uploaderId: t.uploaderId,
        uploaderDisplayName: p.displayName,
        subjectId: t.subjectId,
        subjectName: sub.name,
        title: t.title,
        description: t.description,
        originalFilename: t.originalFilename,
        mimeType: t.mimeType,
        sizeBytes: t.sizeBytes,
        moderationStatus: t.moderationStatus,
        downloadCount: t.downloadCount,
      })
      .from(t)
      .innerJoin(p, eq(p.userId, t.uploaderId))
      .innerJoin(sub, eq(sub.id, t.subjectId))
      .where(
        and(
          eq(t.moderationStatus, 'approved'),
          eq(t.scanStatus, 'clean'),
          sql`not ${blocked(sql`${viewerId}::text`, sql`${t.uploaderId}`)}`,
          search.subjectId ? eq(t.subjectId, search.subjectId) : undefined,
          term
            ? or(
                sql`${t.title} ilike ${pattern}`,
                sql`${t.title} % ${term}`,
                sql`coalesce(${t.description}, '') ilike ${pattern}`,
              )
            : undefined,
        ),
      )
      .orderBy(desc(t.createdAt), desc(t.downloadCount))
      .limit(100);
    return rows.map((r) => ({
      ...r,
      mimeType: r.mimeType as ResourceMimeType,
    }));
  }

  async listOwnPendingResources(
    uploaderId: string,
  ): Promise<ResourceListItem[]> {
    const t = s.resources,
      p = s.profiles,
      sub = s.subjects;
    const rows = await this.db
      .select({
        id: t.id,
        uploaderId: t.uploaderId,
        uploaderDisplayName: p.displayName,
        subjectId: t.subjectId,
        subjectName: sub.name,
        title: t.title,
        description: t.description,
        originalFilename: t.originalFilename,
        mimeType: t.mimeType,
        sizeBytes: t.sizeBytes,
        moderationStatus: t.moderationStatus,
        downloadCount: t.downloadCount,
      })
      .from(t)
      .innerJoin(p, eq(p.userId, t.uploaderId))
      .innerJoin(sub, eq(sub.id, t.subjectId))
      .where(
        and(
          eq(t.uploaderId, uploaderId),
          inArray(t.moderationStatus, ['pending', 'flagged']),
        ),
      )
      .orderBy(desc(t.createdAt))
      .limit(50);
    return rows.map((r) => ({
      ...r,
      mimeType: r.mimeType as ResourceMimeType,
    }));
  }

  async listPendingResources(): Promise<PendingResourceItem[]> {
    const t = s.resources,
      p = s.profiles,
      sub = s.subjects;
    const rows = await this.db
      .select({
        id: t.id,
        uploaderId: t.uploaderId,
        uploaderDisplayName: p.displayName,
        subjectId: t.subjectId,
        subjectName: sub.name,
        title: t.title,
        description: t.description,
        originalFilename: t.originalFilename,
        mimeType: t.mimeType,
        sizeBytes: t.sizeBytes,
        moderationStatus: t.moderationStatus,
        reviewedBy: t.reviewedBy,
        reviewedAt: t.reviewedAt,
        downloadCount: t.downloadCount,
      })
      .from(t)
      .innerJoin(p, eq(p.userId, t.uploaderId))
      .innerJoin(sub, eq(sub.id, t.subjectId))
      .where(inArray(t.moderationStatus, ['pending', 'flagged']))
      .orderBy(desc(t.createdAt))
      .limit(100);
    return rows.map((r) => ({
      ...r,
      mimeType: r.mimeType as ResourceMimeType,
    }));
  }

  async listOwnPendingResources(
    uploaderId: string,
  ): Promise<ResourceListItem[]> {
    const t = s.resources,
      p = s.profiles,
      sub = s.subjects;
    const rows = await this.db
      .select({
        id: t.id,
        uploaderId: t.uploaderId,
        uploaderDisplayName: p.displayName,
        subjectId: t.subjectId,
        subjectName: sub.name,
        title: t.title,
        description: t.description,
        originalFilename: t.originalFilename,
        mimeType: t.mimeType,
        sizeBytes: t.sizeBytes,
        moderationStatus: t.moderationStatus,
        downloadCount: t.downloadCount,
      })
      .from(t)
      .innerJoin(p, eq(p.userId, t.uploaderId))
      .innerJoin(sub, eq(sub.id, t.subjectId))
      .where(
        and(
          eq(t.uploaderId, uploaderId),
          inArray(t.moderationStatus, ['pending', 'flagged']),
        ),
      )
      .orderBy(desc(t.createdAt))
      .limit(50);
    return rows.map((r) => ({
      ...r,
      mimeType: r.mimeType as ResourceMimeType,
    }));
  }

  async updateResourceModeration(
    id: string,
    status: ModerationStatus,
    reviewedBy: string,
    reviewedAt: Date,
  ) {
    await this.db
      .update(s.resources)
      .set({
        moderationStatus: status,
        reviewedBy,
        reviewedAt,
        updatedAt: new Date(),
      })
      .where(eq(s.resources.id, id));
  }

  async deleteResource(id: string) {
    const rows = await this.db
      .delete(s.resources)
      .where(eq(s.resources.id, id))
      .returning({ id: s.resources.id });
    return rows.length > 0;
  }

  async incrementDownloadCount(id: string): Promise<ResourceData | null> {
    const t = s.resources;
    const row = (
      await this.db
        .update(t)
        .set({
          downloadCount: sql`${t.downloadCount} + 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(t.id, id), eq(t.moderationStatus, 'approved')))
        .returning({
          id: t.id,
          uploaderId: t.uploaderId,
          subjectId: t.subjectId,
          title: t.title,
          description: t.description,
          originalFilename: t.originalFilename,
          storageObjectKey: t.storageObjectKey,
          mimeType: t.mimeType,
          sizeBytes: t.sizeBytes,
          moderationStatus: t.moderationStatus,
          reviewedBy: t.reviewedBy,
          reviewedAt: t.reviewedAt,
          downloadCount: t.downloadCount,
        })
    )[0];
    if (!row) return null;
    return { ...row, mimeType: row.mimeType as ResourceMimeType };
  }

  async insertAnnouncement(a: AnnouncementRecord) {
    await this.db.insert(s.announcements).values(a);
  }

  async listActiveAnnouncements(now: Date): Promise<AnnouncementRecord[]> {
    const t = s.announcements;
    return this.db
      .select({
        id: t.id,
        title: t.title,
        content: t.content,
        publishedBy: t.publishedBy,
        isPinned: t.isPinned,
        publishedAt: t.publishedAt,
        expiresAt: t.expiresAt,
      })
      .from(t)
      .where(
        and(
          lte(t.publishedAt, now),
          or(isNull(t.expiresAt), gt(t.expiresAt, now)),
        ),
      )
      .orderBy(desc(t.isPinned), desc(t.publishedAt))
      .limit(50);
  }

  async deleteAnnouncement(id: string) {
    const rows = await this.db
      .delete(s.announcements)
      .where(eq(s.announcements.id, id))
      .returning({ id: s.announcements.id });
    return rows.length > 0;
  }

  async insertPost(post: StudyPostData) {
    await this.db.insert(s.studyPosts).values({
      id: post.id,
      subjectId: post.subjectId,
      authorId: post.authorId,
      postType: post.postType,
      title: post.title,
      body: post.body,
      acceptedReplyId: post.acceptedReplyId,
      honorCodeAcceptedAt: post.honorCodeAcceptedAt,
      moderationStatus: post.moderationStatus,
    });
  }

  async getPost(
    id: string,
    viewerId?: string,
  ): Promise<StudyPostRecord | null> {
    const t = s.studyPosts,
      p = s.profiles,
      sub = s.subjects,
      v = s.studyPostVotes;
    const voted = viewerId
      ? sql<boolean>`exists (select 1 from ${v} where ${v.postId} = ${t.id} and ${v.userId} = ${viewerId})`
      : sql<boolean>`false`;
    return (
      (
        await this.db
          .select({
            id: t.id,
            subjectId: t.subjectId,
            subjectName: sub.name,
            authorId: t.authorId,
            authorDisplayName: p.displayName,
            postType: t.postType,
            title: t.title,
            body: t.body,
            acceptedReplyId: t.acceptedReplyId,
            honorCodeAcceptedAt: t.honorCodeAcceptedAt,
            moderationStatus: t.moderationStatus,
            helpfulCount: t.helpfulCount,
            viewerVoted: voted,
            createdAt: t.createdAt,
          })
          .from(t)
          .innerJoin(p, eq(p.userId, t.authorId))
          .innerJoin(sub, eq(sub.id, t.subjectId))
          .where(eq(t.id, id))
          .limit(1)
      )[0] ?? null
    );
  }

  async listPosts(
    viewerId: string,
    search: PostSearch,
  ): Promise<StudyPostRecord[]> {
    const t = s.studyPosts,
      p = s.profiles,
      sub = s.subjects,
      v = s.studyPostVotes;
    const term = search.q?.trim();
    const pattern = term ? `%${term.replace(/[\\%_]/g, '\\$&')}%` : '';
    const voted = sql<boolean>`exists (select 1 from ${v} where ${v.postId} = ${t.id} and ${v.userId} = ${viewerId})`;
    const visibleAccepted = sql<
      string | null
    >`case when ${t.acceptedReplyId} is not null and exists (
      select 1 from ${s.studyReplies} ar where ar.id = ${t.acceptedReplyId}
        and ar.moderation_status = 'approved'
        and not ${blocked(sql`${viewerId}::text`, sql`ar.author_id`)}
    ) then ${t.acceptedReplyId} else null end`;
    return this.db
      .select({
        id: t.id,
        subjectId: t.subjectId,
        subjectName: sub.name,
        authorId: t.authorId,
        authorDisplayName: p.displayName,
        postType: t.postType,
        title: t.title,
        body: t.body,
        acceptedReplyId: visibleAccepted,
        honorCodeAcceptedAt: t.honorCodeAcceptedAt,
        moderationStatus: t.moderationStatus,
        helpfulCount: t.helpfulCount,
        viewerVoted: voted,
        createdAt: t.createdAt,
      })
      .from(t)
      .innerJoin(p, eq(p.userId, t.authorId))
      .innerJoin(sub, eq(sub.id, t.subjectId))
      .where(
        and(
          or(
            eq(t.moderationStatus, 'approved'),
            and(eq(t.moderationStatus, 'flagged'), eq(t.authorId, viewerId)),
          ),
          sql`not ${blocked(sql`${viewerId}::text`, sql`${t.authorId}`)}`,
          search.subjectId ? eq(t.subjectId, search.subjectId) : undefined,
          search.postType ? eq(t.postType, search.postType) : undefined,
          term
            ? or(
                sql`${t.title} ilike ${pattern}`,
                sql`${t.title} % ${term}`,
                sql`${t.body} ilike ${pattern}`,
              )
            : undefined,
        ),
      )
      .orderBy(desc(t.createdAt))
      .limit(100);
  }

  async listFlaggedCommons() {
    const sp = s.studyPosts,
      sr = s.studyReplies,
      p = s.profiles;
    const posts = await this.db
      .select({
        id: sp.id,
        authorId: sp.authorId,
        authorDisplayName: p.displayName,
        title: sp.title,
        body: sp.body,
        createdAt: sp.createdAt,
      })
      .from(sp)
      .innerJoin(p, eq(p.userId, sp.authorId))
      .where(eq(sp.moderationStatus, 'flagged'))
      .orderBy(desc(sp.createdAt))
      .limit(50);
    const replies = await this.db
      .select({
        id: sr.id,
        authorId: sr.authorId,
        authorDisplayName: p.displayName,
        body: sr.body,
        createdAt: sr.createdAt,
      })
      .from(sr)
      .innerJoin(p, eq(p.userId, sr.authorId))
      .where(eq(sr.moderationStatus, 'flagged'))
      .orderBy(desc(sr.createdAt))
      .limit(50);
    return [
      ...posts.map((x) => ({ ...x, targetType: 'study_post' as const })),
      ...replies.map((x) => ({
        ...x,
        title: null,
        targetType: 'study_reply' as const,
      })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async updatePostModeration(id: string, status: ModerationStatus) {
    await this.db
      .update(s.studyPosts)
      .set({ moderationStatus: status, updatedAt: new Date() })
      .where(eq(s.studyPosts.id, id));
  }

  async deletePost(id: string) {
    const rows = await this.db
      .delete(s.studyPosts)
      .where(eq(s.studyPosts.id, id))
      .returning({ id: s.studyPosts.id });
    return rows.length > 0;
  }

  async setAcceptedReply(postId: string, replyId: string) {
    await this.db
      .update(s.studyPosts)
      .set({ acceptedReplyId: replyId, updatedAt: new Date() })
      .where(eq(s.studyPosts.id, postId));
  }

  async insertReply(reply: {
    id: string;
    postId: string;
    authorId: string;
    body: string;
    moderationStatus: ModerationStatus;
    createdAt: Date;
  }) {
    await this.db.insert(s.studyReplies).values(reply);
  }

  async getReply(
    id: string,
    viewerId?: string,
  ): Promise<StudyReplyRecord | null> {
    const t = s.studyReplies,
      p = s.profiles,
      v = s.studyReplyVotes,
      tp = s.tutorProfiles;
    const voted = viewerId
      ? sql<boolean>`exists (select 1 from ${v} where ${v.replyId} = ${t.id} and ${v.userId} = ${viewerId})`
      : sql<boolean>`false`;
    const acceptingTutor = sql<boolean>`exists (
      select 1 from ${tp}
      join ${s.profiles} ap on ap.user_id = ${tp.userId}
      join ${s.userRoles} ur on ur.user_id = ${tp.userId}
      where ${tp.userId} = ${t.authorId} and ${tp.isVerifiedTutor} = true and ${tp.isAcceptingBookings} = true
        and ap.is_active = true and ap.is_verified_member = true and ur.role = 'tutor'
    )`;
    return (
      (
        await this.db
          .select({
            id: t.id,
            postId: t.postId,
            authorId: t.authorId,
            authorDisplayName: p.displayName,
            body: t.body,
            moderationStatus: t.moderationStatus,
            helpfulCount: t.helpfulCount,
            viewerVoted: voted,
            authorIsAcceptingTutor: acceptingTutor,
            createdAt: t.createdAt,
          })
          .from(t)
          .innerJoin(p, eq(p.userId, t.authorId))
          .where(eq(t.id, id))
          .limit(1)
      )[0] ?? null
    );
  }

  async listReplies(
    viewerId: string,
    postId: string,
  ): Promise<StudyReplyRecord[]> {
    const t = s.studyReplies,
      p = s.profiles,
      v = s.studyReplyVotes,
      tp = s.tutorProfiles;
    const voted = sql<boolean>`exists (select 1 from ${v} where ${v.replyId} = ${t.id} and ${v.userId} = ${viewerId})`;
    const acceptingTutor = sql<boolean>`exists (
      select 1 from ${tp}
      join ${s.profiles} ap on ap.user_id = ${tp.userId}
      join ${s.userRoles} ur on ur.user_id = ${tp.userId}
      where ${tp.userId} = ${t.authorId} and ${tp.isVerifiedTutor} = true and ${tp.isAcceptingBookings} = true
        and ap.is_active = true and ap.is_verified_member = true and ur.role = 'tutor'
    )`;
    return this.db
      .select({
        id: t.id,
        postId: t.postId,
        authorId: t.authorId,
        authorDisplayName: p.displayName,
        body: t.body,
        moderationStatus: t.moderationStatus,
        helpfulCount: t.helpfulCount,
        viewerVoted: voted,
        authorIsAcceptingTutor: acceptingTutor,
        createdAt: t.createdAt,
      })
      .from(t)
      .innerJoin(p, eq(p.userId, t.authorId))
      .where(
        and(
          eq(t.postId, postId),
          or(
            eq(t.moderationStatus, 'approved'),
            and(eq(t.moderationStatus, 'flagged'), eq(t.authorId, viewerId)),
          ),
          sql`not ${blocked(sql`${viewerId}::text`, sql`${t.authorId}`)}`,
        ),
      )
      .orderBy(desc(t.helpfulCount), t.createdAt)
      .limit(200);
  }

  async updateReplyModeration(id: string, status: ModerationStatus) {
    await this.db
      .update(s.studyReplies)
      .set({ moderationStatus: status, updatedAt: new Date() })
      .where(eq(s.studyReplies.id, id));
  }

  async deleteReply(id: string) {
    const rows = await this.db
      .delete(s.studyReplies)
      .where(eq(s.studyReplies.id, id))
      .returning({ id: s.studyReplies.id });
    return rows.length > 0;
  }

  async setPostVote(postId: string, userId: string, helpful: boolean) {
    const v = s.studyPostVotes,
      p = s.studyPosts;
    if (helpful) {
      const inserted = await this.db
        .insert(v)
        .values({ postId, userId })
        .onConflictDoNothing()
        .returning({ postId: v.postId });
      if (inserted.length > 0) {
        await this.db
          .update(p)
          .set({ helpfulCount: sql`${p.helpfulCount} + 1` })
          .where(eq(p.id, postId));
      }
    } else {
      const deleted = await this.db
        .delete(v)
        .where(and(eq(v.postId, postId), eq(v.userId, userId)))
        .returning({ postId: v.postId });
      if (deleted.length > 0) {
        await this.db
          .update(p)
          .set({ helpfulCount: sql`greatest(${p.helpfulCount} - 1, 0)` })
          .where(eq(p.id, postId));
      }
    }
  }

  async setReplyVote(replyId: string, userId: string, helpful: boolean) {
    const v = s.studyReplyVotes,
      r = s.studyReplies;
    if (helpful) {
      const inserted = await this.db
        .insert(v)
        .values({ replyId, userId })
        .onConflictDoNothing()
        .returning({ replyId: v.replyId });
      if (inserted.length > 0) {
        await this.db
          .update(r)
          .set({ helpfulCount: sql`${r.helpfulCount} + 1` })
          .where(eq(r.id, replyId));
      }
    } else {
      const deleted = await this.db
        .delete(v)
        .where(and(eq(v.replyId, replyId), eq(v.userId, userId)))
        .returning({ replyId: v.replyId });
      if (deleted.length > 0) {
        await this.db
          .update(r)
          .set({ helpfulCount: sql`greatest(${r.helpfulCount} - 1, 0)` })
          .where(eq(r.id, replyId));
      }
    }
  }

  async isAcceptingTutor(userId: string) {
    const tp = s.tutorProfiles,
      p = s.profiles,
      ur = s.userRoles;
    const row = (
      await this.db
        .select({ userId: tp.userId })
        .from(tp)
        .innerJoin(p, eq(p.userId, tp.userId))
        .innerJoin(ur, eq(ur.userId, tp.userId))
        .where(
          and(
            eq(tp.userId, userId),
            eq(tp.isVerifiedTutor, true),
            eq(tp.isAcceptingBookings, true),
            eq(p.isActive, true),
            eq(p.isVerifiedMember, true),
            eq(ur.role, 'tutor'),
          ),
        )
        .limit(1)
    )[0];
    return !!row;
  }

  async notify(notice: CommunityNotice) {
    await this.db.insert(s.notifications).values({
      recipientId: notice.recipientId,
      type: notice.type,
      title: notice.title,
      message: notice.message,
      relatedEntityType: notice.relatedEntityType,
      relatedEntityId: notice.relatedEntityId,
    });
  }

  async audit(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    correlationId: string,
  ) {
    await this.db.insert(s.auditLogs).values({
      actorId,
      action,
      entityType,
      entityId,
      correlationId,
      metadata: {},
    });
  }
}
