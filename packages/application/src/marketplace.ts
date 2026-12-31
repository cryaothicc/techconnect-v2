import {
  type Actor,
  authorize,
  Booking,
  type BookingAction,
  type DateOverride,
  IdentityError,
  isAvailableFor,
  validWindow,
  type WeeklyWindow,
} from '@techconnect/domain';
import type {
  AttachmentGateway,
  MarketplaceRepository,
  Search,
} from './marketplace-ports';

type Intent = {
  tutorId: string;
  subjectId: string;
  topicTitle: string;
  problemDescription: string;
  honorConfirmed: boolean;
  mode: 'scheduled' | 'instant';
  startsAt?: string;
  durationMinutes: number;
  screenshot?: Uint8Array;
};
export class MarketplaceService {
  constructor(
    private readonly repo: MarketplaceRepository,
    private readonly attachments: AttachmentGateway,
    private readonly clock: { now(): Date; id(): string },
  ) {}
  private async pair(
    repo: MarketplaceRepository,
    actor: Actor,
    target: string,
  ) {
    if (actor.userId === target)
      throw new IdentityError('forbidden', 'Access denied');
    await repo.lockPair(actor.userId, target);
    if (await repo.hasBlock(actor.userId, target))
      throw new IdentityError('forbidden', 'Access denied');
  }
  private async tutor(
    repo: MarketplaceRepository,
    id: string,
    requireListing = true,
  ) {
    const tutor = await repo.getTutor(id);
    if (!tutor?.verified || (requireListing && !tutor.listed))
      throw new IdentityError('not_found', 'Tutor not found');
    return tutor;
  }
  async subjects(actor: Actor | null) {
    authorize(actor);
    return this.repo.listSubjects();
  }
  async search(actor: Actor | null, query: Search) {
    const current = authorize(actor);
    const cards = await this.repo.searchTutors(
      current.userId,
      query,
      10,
      (query.page - 1) * 9,
    );
    return {
      items: cards.slice(0, 9),
      page: query.page,
      hasMore: cards.length > 9,
    };
  }
  async availability(actor: Actor | null, tutorId: string) {
    const current = authorize(actor);
    if (current.userId !== tutorId) {
      await this.pair(this.repo, current, tutorId);
      await this.tutor(this.repo, tutorId);
    }
    return this.repo.getAvailability(tutorId);
  }
  async saveWeekly(
    actor: Actor | null,
    weekly: WeeklyWindow[],
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['tutor'] });
    await this.tutor(this.repo, current.userId, false);
    if (
      weekly.length !== 7 ||
      new Set(weekly.map((w) => w.dayOfWeek)).size !== 7 ||
      weekly.some(
        (w) =>
          !Number.isInteger(w.dayOfWeek) ||
          w.dayOfWeek < 0 ||
          w.dayOfWeek > 6 ||
          !validWindow(w.active, w.startTime, w.endTime),
      )
    )
      throw new IdentityError('invalid', 'Invalid weekly availability');
    await this.repo.transaction(async (tx) => {
      await tx.saveWeekly(current.userId, weekly);
      await tx.audit(
        current.userId,
        'availability.weekly_updated',
        current.userId,
        correlationId,
      );
    });
  }
  async saveOverride(
    actor: Actor | null,
    override: DateOverride,
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['tutor'] });
    await this.tutor(this.repo, current.userId, false);
    const date = new Date(override.date + 'T00:00:00Z');
    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== override.date ||
      !validWindow(override.active, override.startTime, override.endTime)
    )
      throw new IdentityError('invalid', 'Invalid override');
    await this.repo.transaction(async (tx) => {
      await tx.saveOverride(current.userId, override);
      await tx.audit(
        current.userId,
        'availability.override_updated',
        current.userId,
        correlationId,
      );
    });
  }
  async deleteOverride(
    actor: Actor | null,
    date: string,
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['tutor'] });
    await this.tutor(this.repo, current.userId, false);
    await this.repo.transaction(async (tx) => {
      await tx.deleteOverride(current.userId, date);
      await tx.audit(
        current.userId,
        'availability.override_deleted',
        current.userId,
        correlationId,
      );
    });
  }
  async tutorSettings(actor: Actor | null) {
    const current = authorize(actor, { roles: ['tutor'] });
    return this.repo.getTutorSettings(current.userId);
  }
  async configureTutor(
    actor: Actor | null,
    input: {
      headline: string;
      accepting: boolean;
      onlineForInstant: boolean;
      subjectIds: string[];
    },
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['tutor'] });
    if (
      !input.headline.trim() ||
      input.headline.length > 120 ||
      !input.subjectIds.length ||
      new Set(input.subjectIds).size !== input.subjectIds.length
    )
      throw new IdentityError('invalid', 'Invalid tutor profile');
    await this.repo.transaction(async (tx) => {
      await tx.configureTutor(current.userId, input);
      await tx.audit(
        current.userId,
        'tutor.configured',
        current.userId,
        correlationId,
      );
    });
  }
  async favorite(
    actor: Actor | null,
    tutorId: string,
    enabled: boolean,
    _correlationId: string,
  ) {
    const current = authorize(actor);
    if (current.roles.includes('admin'))
      throw new IdentityError('forbidden', 'Access denied');
    await this.repo.transaction(async (tx) => {
      await this.pair(tx, current, tutorId);
      await this.tutor(tx, tutorId, enabled);
      await tx.setFavorite(current.userId, tutorId, enabled);
    });
  }
  async book(actor: Actor | null, input: Intent, correlationId: string) {
    const current = authorize(actor);
    if (current.roles.includes('admin'))
      throw new IdentityError('forbidden', 'Access denied');
    if (current.userId === input.tutorId)
      throw new IdentityError('forbidden', 'Access denied');
    if (
      input.honorConfirmed !== true ||
      (input.mode === 'instant' && input.startsAt) ||
      (input.mode === 'scheduled' && !input.startsAt)
    )
      throw new IdentityError(
        'invalid',
        'Honor confirmation and a valid time are required',
      );
    const now = this.clock.now();
    const start =
      input.mode === 'instant' ? now : new Date(input.startsAt ?? '');
    const end = new Date(start.getTime() + input.durationMinutes * 60000);
    const booking = Booking.create(
      {
        id: this.clock.id(),
        tutorId: input.tutorId,
        learnerId: current.userId,
        subjectId: input.subjectId,
        topicTitle: input.topicTitle,
        problemDescription: input.problemDescription,
        mode: input.mode,
        startsAt: start,
        endsAt: end,
        honorAcceptedAt: now,
      },
      now,
    ).data;
    // Check access before sending any attachment to storage, and recheck under the transaction lock.
    await this.pair(this.repo, current, input.tutorId);
    let key: string | null = null;
    if (input.screenshot) key = await this.attachments.store(input.screenshot);
    try {
      await this.repo.transaction(async (tx) => {
        await this.pair(tx, current, input.tutorId);
        const tutor = await this.tutor(tx, input.tutorId);
        if (
          !tutor.accepting ||
          !tutor.subjectIds.includes(input.subjectId) ||
          (input.mode === 'instant' && !tutor.onlineForInstant)
        )
          throw new IdentityError('forbidden', 'Tutor unavailable');
        const availability = await tx.getAvailability(input.tutorId);
        if (
          !isAvailableFor(
            start,
            end,
            availability.weekly,
            availability.overrides,
          )
        )
          throw new IdentityError('conflict', 'Outside tutor availability');
        await tx.insertBooking(booking, key);
        await tx.notify({
          recipientId: input.tutorId,
          type:
            input.mode === 'instant'
              ? 'session_confirmed'
              : 'session_requested',
          sessionId: booking.id,
        });
        await tx.audit(
          current.userId,
          'booking.created',
          booking.id,
          correlationId,
        );
      });
    } catch (error) {
      if (key) await this.attachments.remove(key);
      throw error;
    }
    return booking;
  }
  async act(
    actor: Actor | null,
    id: string,
    action: BookingAction,
    correlationId: string,
  ) {
    const current = authorize(actor);
    if (current.roles.includes('admin'))
      throw new IdentityError('forbidden', 'Access denied');
    return this.repo.transaction(async (tx) => {
      const booking = await tx.getBooking(id);
      if (!booking) throw new IdentityError('not_found', 'Booking not found');
      if (![booking.tutorId, booking.learnerId].includes(current.userId))
        throw new IdentityError('forbidden', 'Access denied');
      if (current.userId === booking.tutorId)
        authorize(current, { roles: ['tutor'] });
      await this.pair(
        tx,
        current,
        current.userId === booking.tutorId
          ? booking.learnerId
          : booking.tutorId,
      );
      const updated = Booking.restore(booking).transition(
        action,
        current.userId,
        this.clock.now(),
      ).data;
      await tx.updateBooking(updated, booking.status);
      const types = {
        confirmed: 'session_confirmed',
        cancelled: 'session_cancelled',
        in_progress: 'session_started',
        completed: 'session_completed',
        no_show: 'session_no_show',
        dropped: 'session_dropped',
        requested: 'session_requested',
      } as const;
      await tx.notify({
        recipientId:
          current.userId === booking.tutorId
            ? booking.learnerId
            : booking.tutorId,
        type: types[updated.status],
        sessionId: id,
      });
      await tx.audit(current.userId, 'booking.' + action, id, correlationId);
      return updated;
    });
  }
  async bookings(actor: Actor | null) {
    const current = authorize(actor);
    if (current.roles.includes('admin')) return [];
    return this.repo.listBookings(current.userId);
  }
  async attachment(actor: Actor | null, id: string) {
    const current = authorize(actor);
    const booking = await this.repo.getBooking(id);
    if (
      !booking ||
      ![booking.tutorId, booking.learnerId].includes(current.userId)
    )
      throw new IdentityError('forbidden', 'Access denied');
    await this.pair(
      this.repo,
      current,
      current.userId === booking.tutorId ? booking.learnerId : booking.tutorId,
    );
    const key = await this.repo.getAttachmentKey(id);
    return { url: key ? await this.attachments.sign(key) : null };
  }
  async notifications(actor: Actor | null) {
    return this.repo.listNotifications(authorize(actor).userId);
  }
  async readNotification(actor: Actor | null, id: string) {
    await this.repo.markNotificationRead(authorize(actor).userId, id);
  }
}
