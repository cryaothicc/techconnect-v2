import type {
  MarketplaceNotice,
  MarketplaceRepository,
  Search,
  TutorCard,
} from '@techconnect/application';
import {
  type BookingData,
  type BookingStatus,
  type DateOverride,
  IdentityError,
  type WeeklyWindow,
} from '@techconnect/domain';
import { and, asc, desc, eq, inArray, or, type SQL, sql } from 'drizzle-orm';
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
const roleExists = (id: SQL) =>
  sql`exists (select 1 from ${s.userRoles} where ${s.userRoles.userId} = ${id} and ${s.userRoles.role} = 'tutor')`;
const consentExists = (
  id: SQL,
  type: string,
  version: string,
) => sql`exists (select 1 from ${s.userConsents} where
  ${s.userConsents.userId} = ${id} and ${s.userConsents.consentType}::text = ${type}
  and ${s.userConsents.policyVersion} = ${version} and ${s.userConsents.revokedAt} is null)`;
const bookingColumns = {
  id: s.tutoringSessions.id,
  tutorId: s.tutoringSessions.tutorId,
  learnerId: s.tutoringSessions.learnerId,
  subjectId: s.tutoringSessions.subjectId,
  topicTitle: s.tutoringSessions.topicTitle,
  problemDescription: s.tutoringSessions.problemDescription,
  mode: s.tutoringSessions.mode,
  startsAt: s.tutoringSessions.scheduledStart,
  endsAt: s.tutoringSessions.scheduledEnd,
  honorAcceptedAt: s.tutoringSessions.honorCodeAcceptedAt,
  hasAttachment: sql<boolean>`${s.tutoringSessions.problemAttachmentKey} is not null`,
  status: s.tutoringSessions.status,
};
function errorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return;
  const e = error as { code?: string; cause?: unknown };
  return e.code ?? (e.cause !== error ? errorCode(e.cause) : undefined);
}
export class DrizzleMarketplaceRepository implements MarketplaceRepository {
  constructor(
    private readonly db: Db,
    private readonly policyVersion: string,
  ) {}
  transaction<T>(fn: (tx: MarketplaceRepository) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) =>
      fn(
        new DrizzleMarketplaceRepository(
          tx as unknown as Db,
          this.policyVersion,
        ),
      ),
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
  private listed(id: SQL) {
    return and(
      roleExists(id),
      consentExists(id, 'privacy_policy', this.policyVersion),
      consentExists(id, 'terms_and_honor_code', this.policyVersion),
      consentExists(id, 'public_tutor_listing', this.policyVersion),
    );
  }
  async getTutor(id: string) {
    const t = s.tutorProfiles,
      p = s.profiles;
    const row = (
      await this.db
        .select({
          userId: t.userId,
          verified: t.isVerifiedTutor,
          accepting: p.isActive,
          member: p.isVerifiedMember,
          acceptingBookings: t.isAcceptingBookings,
          onlineForInstant: t.isOnlineForInstant,
          listed: sql<boolean>`coalesce(${this.listed(sql`${t.userId}`)}, false)`,
        })
        .from(t)
        .innerJoin(p, eq(p.userId, t.userId))
        .where(and(eq(t.userId, id), roleExists(sql`${t.userId}`)))
        .limit(1)
    )[0];
    if (!row) return null;
    const subjects = await this.db
      .select({ id: s.tutorSubjects.subjectId })
      .from(s.tutorSubjects)
      .innerJoin(s.subjects, eq(s.subjects.id, s.tutorSubjects.subjectId))
      .where(
        and(eq(s.tutorSubjects.tutorId, id), eq(s.subjects.isActive, true)),
      );
    return {
      userId: id,
      verified: row.verified && row.member && row.accepting,
      accepting: row.acceptingBookings,
      onlineForInstant: row.onlineForInstant,
      listed: row.listed,
      subjectIds: subjects.map((x) => x.id),
    };
  }
  async getTutorSettings(id: string) {
    const t = s.tutorProfiles;
    const row = (
      await this.db
        .select({
          headline: t.headline,
          accepting: t.isAcceptingBookings,
          onlineForInstant: t.isOnlineForInstant,
        })
        .from(t)
        .where(eq(t.userId, id))
        .limit(1)
    )[0];
    if (!row) return null;
    const subjects = await this.db
      .select({ id: s.tutorSubjects.subjectId })
      .from(s.tutorSubjects)
      .where(eq(s.tutorSubjects.tutorId, id));
    return { ...row, subjectIds: subjects.map((x) => x.id) };
  }
  async listSubjects() {
    return this.db
      .select({
        id: s.subjects.id,
        name: s.subjects.name,
        slug: s.subjects.slug,
      })
      .from(s.subjects)
      .where(eq(s.subjects.isActive, true))
      .orderBy(asc(s.subjects.sortOrder), asc(s.subjects.name));
  }
  async searchTutors(
    viewer: string,
    search: Search,
    limit: number,
    offset: number,
  ): Promise<TutorCard[]> {
    const t = s.tutorProfiles,
      p = s.profiles,
      ts = s.tutorSubjects,
      sub = s.subjects,
      f = s.favoriteTutors;
    const term = search.q?.trim();
    const subjectMatch = (
      condition: SQL,
    ) => sql`exists (select 1 from ${ts} join ${sub} on ${sub.id} = ${ts.subjectId}
      where ${ts.tutorId} = ${t.userId} and ${sub.isActive} = true and (${condition}))`;
    const favorite = sql<boolean>`exists (select 1 from ${f} where ${f.learnerId} = ${viewer} and ${f.tutorId} = ${t.userId})`;
    const pattern = term ? '%' + term.replace(/[\\%_]/g, '\\$&') + '%' : '';
    const matches = term
      ? or(
          sql`${p.displayName} ilike ${pattern}`,
          sql`${t.headline} ilike ${pattern}`,
          sql`${p.displayName} % ${term}`,
          sql`${t.headline} % ${term}`,
          subjectMatch(
            sql`${sub.name} ilike ${pattern} or ${sub.name} % ${term}`,
          ),
        )
      : undefined;
    const rank = term
      ? sql`greatest(similarity(${p.displayName}, ${term}), similarity(${t.headline}, ${term}),
      coalesce((select max(similarity(${sub.name}, ${term})) from ${ts} join ${sub} on ${sub.id} = ${ts.subjectId}
      where ${ts.tutorId} = ${t.userId} and ${sub.isActive} = true), 0))`
      : sql`0::real`;
    const rows = await this.db
      .select({
        userId: t.userId,
        displayName: p.displayName,
        headline: t.headline,
        accepting: t.isAcceptingBookings,
        onlineForInstant: t.isOnlineForInstant,
        favorite,
      })
      .from(t)
      .innerJoin(p, eq(p.userId, t.userId))
      .where(
        and(
          eq(t.isVerifiedTutor, true),
          eq(p.isActive, true),
          eq(p.isVerifiedMember, true),
          this.listed(sql`${t.userId}`),
          sql`${t.userId} <> ${viewer}`,
          sql`not ${blocked(sql`${viewer}::text`, sql`${t.userId}`)}`,
          search.subjectId
            ? subjectMatch(sql`${sub.id} = ${search.subjectId}`)
            : undefined,
          search.favoritesOnly ? favorite : undefined,
          matches,
        ),
      )
      .orderBy(desc(rank), asc(p.displayName), asc(t.userId))
      .limit(limit)
      .offset(offset);
    if (!rows.length) return [];
    const subjects = await this.db
      .select({ tutorId: ts.tutorId, id: sub.id, name: sub.name })
      .from(ts)
      .innerJoin(sub, eq(sub.id, ts.subjectId))
      .where(
        and(
          inArray(
            ts.tutorId,
            rows.map((r) => r.userId),
          ),
          eq(sub.isActive, true),
        ),
      )
      .orderBy(asc(sub.sortOrder), asc(sub.name));
    return rows.map((row) => ({
      ...row,
      subjects: subjects
        .filter((x) => x.tutorId === row.userId)
        .map(({ id, name }) => ({ id, name })),
    }));
  }
  async getAvailability(tutorId: string) {
    const w = s.tutorWeeklyAvailability,
      o = s.tutorAvailabilityOverrides;
    const weekly = await this.db
      .select()
      .from(w)
      .where(eq(w.tutorId, tutorId))
      .orderBy(asc(w.dayOfWeek));
    const overrides = await this.db
      .select()
      .from(o)
      .where(eq(o.tutorId, tutorId))
      .orderBy(asc(o.overrideDate));
    const hm = (v: string | null) => v?.slice(0, 5) ?? null;
    return {
      weekly: weekly.map((x) => ({
        dayOfWeek: x.dayOfWeek,
        active: x.isActive,
        startTime: x.isActive ? hm(x.startTime) : null,
        endTime: x.isActive ? hm(x.endTime) : null,
      })),
      overrides: overrides.map((x) => ({
        date: x.overrideDate,
        active: x.isAvailable,
        startTime: x.isAvailable ? hm(x.startTime) : null,
        endTime: x.isAvailable ? hm(x.endTime) : null,
      })),
    };
  }
  async saveWeekly(tutorId: string, weekly: WeeklyWindow[]) {
    const w = s.tutorWeeklyAvailability;
    await this.db.delete(w).where(eq(w.tutorId, tutorId));
    await this.db.insert(w).values(
      weekly.map((x) => ({
        tutorId,
        dayOfWeek: x.dayOfWeek,
        isActive: x.active,
        startTime: x.startTime ?? '07:00',
        endTime: x.endTime ?? '22:00',
      })),
    );
  }
  async saveOverride(tutorId: string, o: DateOverride) {
    const t = s.tutorAvailabilityOverrides;
    await this.db
      .insert(t)
      .values({
        tutorId,
        overrideDate: o.date,
        isAvailable: o.active,
        startTime: o.startTime,
        endTime: o.endTime,
      })
      .onConflictDoUpdate({
        target: [t.tutorId, t.overrideDate],
        set: {
          isAvailable: o.active,
          startTime: o.startTime,
          endTime: o.endTime,
        },
      });
  }
  async deleteOverride(tutorId: string, date: string) {
    const t = s.tutorAvailabilityOverrides;
    await this.db
      .delete(t)
      .where(and(eq(t.tutorId, tutorId), eq(t.overrideDate, date)));
  }
  async configureTutor(
    id: string,
    input: {
      headline: string;
      accepting: boolean;
      onlineForInstant: boolean;
      subjectIds: string[];
    },
  ) {
    const p = s.profiles,
      t = s.tutorProfiles,
      ts = s.tutorSubjects;
    const verified = (
      await this.db
        .select({ id: p.userId })
        .from(p)
        .where(
          and(
            eq(p.userId, id),
            eq(p.isActive, true),
            eq(p.isVerifiedMember, true),
            roleExists(sql`${p.userId}`),
          ),
        )
        .limit(1)
    )[0];
    if (!verified)
      throw new IdentityError('forbidden', 'Verified tutor required');
    const subjects = await this.db
      .select({ id: s.subjects.id })
      .from(s.subjects)
      .where(
        and(
          inArray(s.subjects.id, input.subjectIds),
          eq(s.subjects.isActive, true),
        ),
      );
    if (subjects.length !== input.subjectIds.length)
      throw new IdentityError('invalid', 'Invalid subjects');
    const values = {
      headline: input.headline,
      isVerifiedTutor: true,
      isAcceptingBookings: input.accepting,
      isOnlineForInstant: input.onlineForInstant,
    };
    await this.db
      .insert(t)
      .values({ userId: id, ...values })
      .onConflictDoUpdate({
        target: t.userId,
        set: { ...values, updatedAt: new Date() },
      });
    await this.db.delete(ts).where(eq(ts.tutorId, id));
    await this.db
      .insert(ts)
      .values(
        input.subjectIds.map((subjectId) => ({ tutorId: id, subjectId })),
      );
  }
  async setFavorite(learnerId: string, tutorId: string, enabled: boolean) {
    const f = s.favoriteTutors;
    if (enabled)
      await this.db
        .insert(f)
        .values({ learnerId, tutorId })
        .onConflictDoNothing();
    else
      await this.db
        .delete(f)
        .where(and(eq(f.learnerId, learnerId), eq(f.tutorId, tutorId)));
  }
  async insertBooking(b: BookingData, attachmentKey: string | null) {
    try {
      await this.db.insert(s.tutoringSessions).values({
        id: b.id,
        tutorId: b.tutorId,
        learnerId: b.learnerId,
        subjectId: b.subjectId,
        topicTitle: b.topicTitle,
        problemDescription: b.problemDescription,
        mode: b.mode,
        status: b.status,
        scheduledStart: b.startsAt,
        scheduledEnd: b.endsAt,
        honorCodeAcceptedAt: b.honorAcceptedAt,
        problemAttachmentKey: attachmentKey,
      });
    } catch (error) {
      if (errorCode(error) === '23P01')
        throw new IdentityError('conflict', 'Tutor is already booked');
      throw error;
    }
  }
  async getBooking(id: string) {
    return (
      (
        await this.db
          .select(bookingColumns)
          .from(s.tutoringSessions)
          .where(eq(s.tutoringSessions.id, id))
          .limit(1)
      )[0] ?? null
    );
  }
  async updateBooking(b: BookingData, previous: BookingStatus) {
    const t = s.tutoringSessions;
    const rows = await this.db
      .update(t)
      .set({
        status: b.status,
        version: sql`${t.version} + 1`,
        ...(b.status === 'in_progress' ? { startedAt: new Date() } : {}),
        ...(['completed', 'dropped', 'cancelled', 'no_show'].includes(b.status)
          ? { endedAt: new Date() }
          : {}),
      })
      .where(and(eq(t.id, b.id), eq(t.status, previous)))
      .returning({ id: t.id });
    if (!rows.length) throw new IdentityError('conflict', 'Booking changed');
  }
  async listBookings(userId: string) {
    const t = s.tutoringSessions;
    return this.db
      .select(bookingColumns)
      .from(t)
      .where(
        and(
          or(eq(t.tutorId, userId), eq(t.learnerId, userId)),
          sql`not ${blocked(sql`${t.tutorId}`, sql`${t.learnerId}`)}`,
        ),
      )
      .orderBy(desc(t.scheduledStart))
      .limit(100);
  }
  async getAttachmentKey(id: string) {
    return (
      (
        await this.db
          .select({ key: s.tutoringSessions.problemAttachmentKey })
          .from(s.tutoringSessions)
          .where(eq(s.tutoringSessions.id, id))
          .limit(1)
      )[0]?.key ?? null
    );
  }
  async notify(n: MarketplaceNotice) {
    const titles: Record<MarketplaceNotice['type'], string> = {
      session_requested: 'Session requested',
      session_confirmed: 'Session confirmed',
      session_cancelled: 'Session cancelled',
      session_started: 'Session started',
      session_completed: 'Session completed',
      session_no_show: 'Session marked no-show',
      session_dropped: 'Session dropped',
    };
    await this.db.insert(s.notifications).values({
      recipientId: n.recipientId,
      type: n.type,
      title: titles[n.type],
      message: titles[n.type] + '.',
      relatedEntityType: 'tutoring_session',
      relatedEntityId: n.sessionId,
    });
  }
  private visibleNotice(userId: string) {
    const n = s.notifications,
      t = s.tutoringSessions;
    return sql`(${n.relatedEntityType} is distinct from 'tutoring_session' or exists (
      select 1 from ${t} where ${t.id} = ${n.relatedEntityId}
      and (${t.tutorId} = ${userId} or ${t.learnerId} = ${userId})
      and not ${blocked(sql`${t.tutorId}`, sql`${t.learnerId}`)}))`;
  }
  async listNotifications(userId: string) {
    const n = s.notifications;
    return this.db
      .select({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        relatedEntityId: n.relatedEntityId,
        readAt: n.readAt,
        createdAt: n.createdAt,
      })
      .from(n)
      .where(and(eq(n.recipientId, userId), this.visibleNotice(userId)))
      .orderBy(desc(n.createdAt))
      .limit(100);
  }
  async markNotificationRead(userId: string, id: string) {
    const n = s.notifications;
    const rows = await this.db
      .update(n)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(n.id, id),
          eq(n.recipientId, userId),
          this.visibleNotice(userId),
        ),
      )
      .returning({ id: n.id });
    if (!rows.length)
      throw new IdentityError('not_found', 'Notification not found');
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
      entityType: 'marketplace',
      entityId,
      correlationId,
      metadata: {},
    });
  }
}
