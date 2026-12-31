import type {
  AdminAnalytics,
  AdminSessionHistoryRow,
  SafetyNotice,
  SafetyRepository,
} from '@techconnect/application';
import {
  type CertificateData,
  type ContentReportData,
  inspectExternalLinks,
  type ModerationStrikeData,
  type ReportStatus,
  type ReportTargetType,
  type TipData,
  type TipMethodData,
  type TipStatus,
} from '@techconnect/domain';
import { and, desc, eq, gt, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as s from './db/schema';
import { lockUserPair } from './pair-lock';

type Db = PostgresJsDatabase<typeof s>;

export class DrizzleSafetyRepository implements SafetyRepository {
  constructor(private readonly db: Db) {}

  transaction<T>(fn: (tx: SafetyRepository) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) =>
      fn(new DrizzleSafetyRepository(tx as unknown as Db)),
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

  async isVerifiedTutor(tutorId: string) {
    const tp = s.tutorProfiles,
      p = s.profiles,
      ur = s.userRoles;
    return !!(
      await this.db
        .select({ userId: tp.userId })
        .from(tp)
        .innerJoin(p, eq(p.userId, tp.userId))
        .innerJoin(ur, eq(ur.userId, tp.userId))
        .where(
          and(
            eq(tp.userId, tutorId),
            eq(tp.isVerifiedTutor, true),
            eq(p.isActive, true),
            eq(p.isVerifiedMember, true),
            eq(ur.role, 'tutor'),
          ),
        )
        .limit(1)
    )[0];
  }

  async insertTipMethod(m: TipMethodData) {
    await this.db.insert(s.tutorTipMethods).values({
      id: m.id,
      tutorId: m.tutorId,
      provider: m.provider,
      displayLabel: m.displayLabel,
      accountIdentifierEncrypted: m.accountIdentifierEncrypted,
      qrObjectKey: m.qrObjectKey,
      isPrimary: m.isPrimary,
      isActive: m.isActive,
    });
  }

  async getTipMethod(id: string): Promise<TipMethodData | null> {
    const t = s.tutorTipMethods;
    return (
      (
        await this.db
          .select({
            id: t.id,
            tutorId: t.tutorId,
            provider: t.provider,
            displayLabel: t.displayLabel,
            accountIdentifierEncrypted: t.accountIdentifierEncrypted,
            qrObjectKey: t.qrObjectKey,
            isPrimary: t.isPrimary,
            isActive: t.isActive,
          })
          .from(t)
          .where(eq(t.id, id))
          .limit(1)
      )[0] ?? null
    );
  }

  async listTipMethods(tutorId: string): Promise<TipMethodData[]> {
    const t = s.tutorTipMethods;
    return this.db
      .select({
        id: t.id,
        tutorId: t.tutorId,
        provider: t.provider,
        displayLabel: t.displayLabel,
        accountIdentifierEncrypted: t.accountIdentifierEncrypted,
        qrObjectKey: t.qrObjectKey,
        isPrimary: t.isPrimary,
        isActive: t.isActive,
      })
      .from(t)
      .where(and(eq(t.tutorId, tutorId), eq(t.isActive, true)))
      .orderBy(desc(t.isPrimary), desc(t.createdAt));
  }

  async clearPrimaryTipMethods(tutorId: string) {
    await this.db
      .update(s.tutorTipMethods)
      .set({ isPrimary: false })
      .where(eq(s.tutorTipMethods.tutorId, tutorId));
  }

  async deactivateTipMethod(id: string, tutorId: string) {
    const rows = await this.db
      .update(s.tutorTipMethods)
      .set({ isActive: false, isPrimary: false })
      .where(
        and(
          eq(s.tutorTipMethods.id, id),
          eq(s.tutorTipMethods.tutorId, tutorId),
        ),
      )
      .returning({ id: s.tutorTipMethods.id });
    return rows.length > 0;
  }

  async insertTip(tip: TipData) {
    await this.db.insert(s.tutorTips).values({
      id: tip.id,
      sessionId: tip.sessionId,
      tutorId: tip.tutorId,
      tipMethodId: tip.tipMethodId,
      donorId: tip.donorId,
      isAnonymous: tip.isAnonymous,
      amount: tip.amount.toFixed(2),
      currency: tip.currency,
      referenceCode: tip.referenceCode,
      proofObjectKey: tip.proofObjectKey,
      status: tip.status,
    });
  }

  async getTip(id: string): Promise<TipData | null> {
    const t = s.tutorTips;
    const row = (
      await this.db.select().from(t).where(eq(t.id, id)).limit(1)
    )[0];
    if (!row || !row.donorId) return null;
    return {
      id: row.id,
      sessionId: row.sessionId,
      tutorId: row.tutorId,
      tipMethodId: row.tipMethodId,
      donorId: row.donorId,
      isAnonymous: row.isAnonymous,
      amount: Number(row.amount),
      currency: row.currency,
      referenceCode: row.referenceCode,
      proofObjectKey: row.proofObjectKey,
      status: row.status,
    };
  }

  async updateTipStatus(id: string, status: TipStatus) {
    await this.db
      .update(s.tutorTips)
      .set({ status })
      .where(eq(s.tutorTips.id, id));
  }

  async listTipsForTutor(tutorId: string) {
    const t = s.tutorTips,
      p = s.profiles;
    const rows = await this.db
      .select({
        id: t.id,
        sessionId: t.sessionId,
        tutorId: t.tutorId,
        tipMethodId: t.tipMethodId,
        donorId: t.donorId,
        donorDisplayName: p.displayName,
        isAnonymous: t.isAnonymous,
        amount: t.amount,
        currency: t.currency,
        referenceCode: t.referenceCode,
        proofObjectKey: t.proofObjectKey,
        status: t.status,
        createdAt: t.createdAt,
      })
      .from(t)
      .leftJoin(p, eq(p.userId, t.donorId))
      .where(eq(t.tutorId, tutorId))
      .orderBy(desc(t.createdAt))
      .limit(100);
    return rows
      .filter((r) => Boolean(r.donorId))
      .map((r) => ({
        ...r,
        donorId: r.donorId as string,
        amount: Number(r.amount),
      }));
  }

  async listTipsForDonor(donorId: string) {
    const t = s.tutorTips,
      p = s.profiles;
    const rows = await this.db
      .select({
        id: t.id,
        sessionId: t.sessionId,
        tutorId: t.tutorId,
        tutorDisplayName: p.displayName,
        tipMethodId: t.tipMethodId,
        donorId: t.donorId,
        isAnonymous: t.isAnonymous,
        amount: t.amount,
        currency: t.currency,
        referenceCode: t.referenceCode,
        proofObjectKey: t.proofObjectKey,
        status: t.status,
        createdAt: t.createdAt,
      })
      .from(t)
      .innerJoin(p, eq(p.userId, t.tutorId))
      .where(eq(t.donorId, donorId))
      .orderBy(desc(t.createdAt))
      .limit(100);
    return rows.map((r) => ({
      ...r,
      donorId: r.donorId as string,
      amount: Number(r.amount),
    }));
  }

  async getSessionParticipant(sessionId: string) {
    const t = s.tutoringSessions;
    return (
      (
        await this.db
          .select({ tutorId: t.tutorId, learnerId: t.learnerId })
          .from(t)
          .where(eq(t.id, sessionId))
          .limit(1)
      )[0] ?? null
    );
  }

  async computeTutorCompletedStats(
    tutorId: string,
    periodStart: string,
    periodEnd: string,
  ) {
    const ts = s.tutoringSessions,
      p = s.profiles;
    const startUtc = new Date(`${periodStart}T00:00:00+08:00`);
    const endExclusiveUtc = new Date(
      new Date(`${periodEnd}T00:00:00+08:00`).getTime() + 86400000,
    );
    const profile = (
      await this.db
        .select({ displayName: p.displayName })
        .from(p)
        .where(eq(p.userId, tutorId))
        .limit(1)
    )[0];
    const agg = (
      await this.db
        .select({
          sessions: sql<number>`count(*)::int`,
          minutes: sql<number>`coalesce(sum(greatest(1, round(extract(epoch from (coalesce(${ts.endedAt}, ${ts.scheduledEnd}) - coalesce(${ts.startedAt}, ${ts.scheduledStart}))) / 60))), 0)::int`,
        })
        .from(ts)
        .where(
          and(
            eq(ts.tutorId, tutorId),
            eq(ts.status, 'completed'),
            sql`coalesce(${ts.endedAt}, ${ts.scheduledEnd}) >= ${startUtc}`,
            sql`coalesce(${ts.endedAt}, ${ts.scheduledEnd}) < ${endExclusiveUtc}`,
          ),
        )
    )[0];
    return {
      displayName: profile?.displayName ?? 'Tutor',
      totalCompletedSessions: agg?.sessions ?? 0,
      totalCompletedMinutes: agg?.minutes ?? 0,
    };
  }

  async insertCertificate(c: CertificateData) {
    await this.db.insert(s.tutorCertificates).values(c);
  }

  async getCertificate(id: string): Promise<CertificateData | null> {
    const t = s.tutorCertificates;
    return (
      (
        await this.db
          .select({
            id: t.id,
            certificateCode: t.certificateCode,
            tutorId: t.tutorId,
            totalCompletedSessions: t.totalCompletedSessions,
            totalCompletedMinutes: t.totalCompletedMinutes,
            periodStart: t.periodStart,
            periodEnd: t.periodEnd,
            pdfObjectKey: t.pdfObjectKey,
            issuedAt: t.issuedAt,
            revokedAt: t.revokedAt,
          })
          .from(t)
          .where(eq(t.id, id))
          .limit(1)
      )[0] ?? null
    );
  }

  async getCertificateByCode(code: string) {
    const t = s.tutorCertificates,
      p = s.profiles;
    return (
      (
        await this.db
          .select({
            id: t.id,
            certificateCode: t.certificateCode,
            tutorId: t.tutorId,
            tutorDisplayName: p.displayName,
            totalCompletedSessions: t.totalCompletedSessions,
            totalCompletedMinutes: t.totalCompletedMinutes,
            periodStart: t.periodStart,
            periodEnd: t.periodEnd,
            pdfObjectKey: t.pdfObjectKey,
            issuedAt: t.issuedAt,
            revokedAt: t.revokedAt,
          })
          .from(t)
          .innerJoin(p, eq(p.userId, t.tutorId))
          .where(eq(t.certificateCode, code))
          .limit(1)
      )[0] ?? null
    );
  }

  async listCertificatesForTutor(tutorId: string): Promise<CertificateData[]> {
    const t = s.tutorCertificates;
    return this.db
      .select({
        id: t.id,
        certificateCode: t.certificateCode,
        tutorId: t.tutorId,
        totalCompletedSessions: t.totalCompletedSessions,
        totalCompletedMinutes: t.totalCompletedMinutes,
        periodStart: t.periodStart,
        periodEnd: t.periodEnd,
        pdfObjectKey: t.pdfObjectKey,
        issuedAt: t.issuedAt,
        revokedAt: t.revokedAt,
      })
      .from(t)
      .where(eq(t.tutorId, tutorId))
      .orderBy(desc(t.issuedAt))
      .limit(50);
  }

  async revokeCertificate(id: string, revokedAt: Date) {
    await this.db
      .update(s.tutorCertificates)
      .set({ revokedAt })
      .where(eq(s.tutorCertificates.id, id));
  }

  async captureReportEvidence(
    targetType: ReportTargetType,
    targetId: string,
  ): Promise<{
    targetOwnerId: string | null;
    snapshot: Record<string, unknown>;
    offPlatformWarnings: string[];
  } | null> {
    if (targetType === 'tutor_profile') {
      const row = (
        await this.db
          .select({
            userId: s.tutorProfiles.userId,
            headline: s.tutorProfiles.headline,
          })
          .from(s.tutorProfiles)
          .where(eq(s.tutorProfiles.userId, targetId))
          .limit(1)
      )[0];
      if (!row) return null;
      const links = inspectExternalLinks(row.headline);
      return {
        targetOwnerId: row.userId,
        snapshot: { targetType, targetId, headline: row.headline },
        offPlatformWarnings: links.unallowlistedHosts,
      };
    }
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(targetId)) return null;

    if (targetType === 'study_post') {
      const row = (
        await this.db
          .select({
            id: s.studyPosts.id,
            authorId: s.studyPosts.authorId,
            title: s.studyPosts.title,
            body: s.studyPosts.body,
          })
          .from(s.studyPosts)
          .where(eq(s.studyPosts.id, targetId))
          .limit(1)
      )[0];
      if (!row) return null;
      const links = inspectExternalLinks(`${row.title}\n${row.body}`);
      return {
        targetOwnerId: row.authorId,
        snapshot: {
          targetType,
          targetId,
          authorId: row.authorId,
          title: row.title,
          body: row.body,
        },
        offPlatformWarnings: links.unallowlistedHosts,
      };
    }
    if (targetType === 'study_reply') {
      const row = (
        await this.db
          .select({
            id: s.studyReplies.id,
            authorId: s.studyReplies.authorId,
            body: s.studyReplies.body,
          })
          .from(s.studyReplies)
          .where(eq(s.studyReplies.id, targetId))
          .limit(1)
      )[0];
      if (!row) return null;
      const links = inspectExternalLinks(row.body);
      return {
        targetOwnerId: row.authorId,
        snapshot: {
          targetType,
          targetId,
          authorId: row.authorId,
          body: row.body,
        },
        offPlatformWarnings: links.unallowlistedHosts,
      };
    }
    if (targetType === 'resource') {
      const row = (
        await this.db
          .select({
            id: s.resources.id,
            uploaderId: s.resources.uploaderId,
            title: s.resources.title,
            description: s.resources.description,
          })
          .from(s.resources)
          .where(eq(s.resources.id, targetId))
          .limit(1)
      )[0];
      if (!row) return null;
      const links = inspectExternalLinks(
        `${row.title}\n${row.description ?? ''}`,
      );
      return {
        targetOwnerId: row.uploaderId,
        snapshot: {
          targetType,
          targetId,
          uploaderId: row.uploaderId,
          title: row.title,
          description: row.description,
        },
        offPlatformWarnings: links.unallowlistedHosts,
      };
    }
    if (targetType === 'session_message') {
      const row = (
        await this.db
          .select({
            id: s.sessionMessages.id,
            sessionId: s.sessionMessages.sessionId,
            senderId: s.sessionMessages.senderId,
            body: s.sessionMessages.body,
          })
          .from(s.sessionMessages)
          .where(eq(s.sessionMessages.id, targetId))
          .limit(1)
      )[0];
      if (!row) return null;
      const links = inspectExternalLinks(row.body);
      return {
        targetOwnerId: row.senderId,
        snapshot: {
          targetType,
          targetId,
          sessionId: row.sessionId,
          senderId: row.senderId,
          body: row.body,
        },
        offPlatformWarnings: links.unallowlistedHosts,
      };
    }
    if (targetType === 'tutoring_session') {
      const row = (
        await this.db
          .select({
            id: s.tutoringSessions.id,
            tutorId: s.tutoringSessions.tutorId,
            learnerId: s.tutoringSessions.learnerId,
            topicTitle: s.tutoringSessions.topicTitle,
            problemDescription: s.tutoringSessions.problemDescription,
          })
          .from(s.tutoringSessions)
          .where(eq(s.tutoringSessions.id, targetId))
          .limit(1)
      )[0];
      if (!row) return null;
      const links = inspectExternalLinks(
        `${row.topicTitle}\n${row.problemDescription}`,
      );
      return {
        targetOwnerId: null,
        snapshot: {
          targetType,
          targetId,
          tutorId: row.tutorId,
          learnerId: row.learnerId,
          topicTitle: row.topicTitle,
          problemDescription: row.problemDescription,
        },
        offPlatformWarnings: links.unallowlistedHosts,
      };
    }
    if (targetType === 'whiteboard') {
      const row = (
        await this.db
          .select({
            sessionId: s.whiteboardStates.sessionId,
            updatedBy: s.whiteboardStates.updatedBy,
            version: s.whiteboardStates.version,
          })
          .from(s.whiteboardStates)
          .where(eq(s.whiteboardStates.sessionId, targetId))
          .limit(1)
      )[0];
      if (!row) return null;
      return {
        targetOwnerId: row.updatedBy,
        snapshot: {
          targetType,
          targetId,
          updatedBy: row.updatedBy,
          version: row.version,
        },
        offPlatformWarnings: [],
      };
    }
    return null;
  }

  async insertReport(r: ContentReportData) {
    await this.db.insert(s.contentReports).values({
      id: r.id,
      reporterId: r.reporterId,
      targetType: r.targetType,
      targetId: r.targetId,
      category: r.category,
      details: r.details,
      evidenceSnapshot: r.evidenceSnapshot,
      status: r.status,
      reviewedBy: r.reviewedBy,
      reviewedAt: r.reviewedAt,
      resolutionNote: r.resolutionNote,
    });
  }

  async getReport(id: string): Promise<ContentReportData | null> {
    const t = s.contentReports;
    const row = (
      await this.db.select().from(t).where(eq(t.id, id)).limit(1)
    )[0];
    if (!row) return null;
    return {
      ...row,
      evidenceSnapshot: (row.evidenceSnapshot ?? {}) as Record<string, unknown>,
    };
  }

  async listReports() {
    const t = s.contentReports;
    const rows = await this.db
      .select()
      .from(t)
      .orderBy(desc(t.createdAt))
      .limit(100);
    return rows.map((row) => ({
      ...row,
      evidenceSnapshot: (row.evidenceSnapshot ?? {}) as Record<string, unknown>,
    }));
  }

  async updateReport(
    id: string,
    patch: {
      status: ReportStatus;
      reviewedBy: string;
      reviewedAt: Date;
      resolutionNote: string | null;
    },
  ) {
    await this.db
      .update(s.contentReports)
      .set(patch)
      .where(eq(s.contentReports.id, id));
  }

  async insertStrike(st: ModerationStrikeData) {
    await this.db.insert(s.moderationStrikes).values(st);
  }

  async listStrikesForUser(userId: string) {
    const t = s.moderationStrikes;
    return this.db
      .select({
        id: t.id,
        userId: t.userId,
        reportId: t.reportId,
        level: t.level,
        reason: t.reason,
        expiresAt: t.expiresAt,
        issuedBy: t.issuedBy,
        createdAt: t.createdAt,
      })
      .from(t)
      .where(eq(t.userId, userId))
      .orderBy(desc(t.createdAt))
      .limit(50)
      .then((rows) =>
        rows.map((r) => ({ ...r, issuedBy: r.issuedBy ?? 'admin' })),
      );
  }

  async getAdminAnalytics(): Promise<AdminAnalytics> {
    const now = new Date();
    const [
      verifiedMembers,
      activeTutors,
      completedSessions,
      approvedResources,
      activeAnnouncements,
      openReports,
      activeStrikes,
      recordedTips,
    ] = await Promise.all([
      this.db
        .select({ c: sql<number>`count(*)::int` })
        .from(s.profiles)
        .where(
          and(
            eq(s.profiles.isVerifiedMember, true),
            eq(s.profiles.isActive, true),
          ),
        ),
      this.db
        .select({ c: sql<number>`count(*)::int` })
        .from(s.tutorProfiles)
        .where(eq(s.tutorProfiles.isVerifiedTutor, true)),
      this.db
        .select({ c: sql<number>`count(*)::int` })
        .from(s.tutoringSessions)
        .where(eq(s.tutoringSessions.status, 'completed')),
      this.db
        .select({ c: sql<number>`count(*)::int` })
        .from(s.resources)
        .where(eq(s.resources.moderationStatus, 'approved')),
      this.db
        .select({ c: sql<number>`count(*)::int` })
        .from(s.announcements)
        .where(
          and(
            lte(s.announcements.publishedAt, now),
            or(
              isNull(s.announcements.expiresAt),
              gt(s.announcements.expiresAt, now),
            ),
          ),
        ),
      this.db
        .select({ c: sql<number>`count(*)::int` })
        .from(s.contentReports)
        .where(
          or(
            eq(s.contentReports.status, 'open'),
            eq(s.contentReports.status, 'reviewing'),
          ),
        ),
      this.db
        .select({ c: sql<number>`count(*)::int` })
        .from(s.moderationStrikes)
        .where(
          or(
            isNull(s.moderationStrikes.expiresAt),
            gt(s.moderationStrikes.expiresAt, now),
          ),
        ),
      this.db.select({ c: sql<number>`count(*)::int` }).from(s.tutorTips),
    ]);
    return {
      verifiedMembers: verifiedMembers[0]?.c ?? 0,
      activeTutors: activeTutors[0]?.c ?? 0,
      completedSessions: completedSessions[0]?.c ?? 0,
      approvedResources: approvedResources[0]?.c ?? 0,
      activeAnnouncements: activeAnnouncements[0]?.c ?? 0,
      openReports: openReports[0]?.c ?? 0,
      activeStrikes: activeStrikes[0]?.c ?? 0,
      recordedTips: recordedTips[0]?.c ?? 0,
    };
  }

  async listSessionHistory(): Promise<AdminSessionHistoryRow[]> {
    const rows = await this.db
      .select({
        id: s.tutoringSessions.id,
        topicTitle: s.tutoringSessions.topicTitle,
        subjectName: s.subjects.name,
        tutorId: s.tutoringSessions.tutorId,
        learnerId: s.tutoringSessions.learnerId,
        mode: s.tutoringSessions.mode,
        status: s.tutoringSessions.status,
        startsAt: s.tutoringSessions.scheduledStart,
        endsAt: s.tutoringSessions.scheduledEnd,
      })
      .from(s.tutoringSessions)
      .innerJoin(s.subjects, eq(s.subjects.id, s.tutoringSessions.subjectId))
      .orderBy(desc(s.tutoringSessions.scheduledStart))
      .limit(50);

    if (rows.length === 0) return [];

    const userIds = Array.from(
      new Set(rows.flatMap((r) => [r.tutorId, r.learnerId])),
    );
    const sessionIds = rows.map((r) => r.id);

    const [profileRows, reportRows] = await Promise.all([
      this.db
        .select({
          userId: s.profiles.userId,
          displayName: s.profiles.displayName,
        })
        .from(s.profiles)
        .where(inArray(s.profiles.userId, userIds)),
      this.db
        .select({
          targetId: s.contentReports.targetId,
          count: sql<number>`count(*)::int`,
        })
        .from(s.contentReports)
        .where(
          and(
            eq(s.contentReports.targetType, 'tutoring_session'),
            inArray(s.contentReports.targetId, sessionIds),
          ),
        )
        .groupBy(s.contentReports.targetId),
    ]);

    const nameByUser = new Map(
      profileRows.map((p) => [p.userId, p.displayName]),
    );
    const reportsBySession = new Map(
      reportRows.map((r) => [r.targetId, r.count]),
    );

    return rows.map((r) => ({
      id: r.id,
      topicTitle: r.topicTitle,
      subjectName: r.subjectName,
      tutorId: r.tutorId,
      tutorDisplayName: nameByUser.get(r.tutorId) ?? r.tutorId,
      learnerId: r.learnerId,
      learnerDisplayName: nameByUser.get(r.learnerId) ?? r.learnerId,
      mode: r.mode,
      status: r.status,
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      reportCount: reportsBySession.get(r.id) ?? 0,
    }));
  }

  async notify(notice: SafetyNotice) {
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
