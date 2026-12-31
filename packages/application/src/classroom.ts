import {
  type Actor,
  authorize,
  type ClassroomRole,
  type ClassroomSession,
  classroomAccess,
  IdentityError,
  messageWritable,
  ObserverConsent,
  videoJoinable,
} from '@techconnect/domain';
import type {
  Board,
  ClassroomRepository,
  IVideoRoomGateway,
  ObserverRecord,
  SessionAssetGateway,
} from './classroom-ports';

export const reviewTags = [
  'clear_explanations',
  'prepared',
  'helpful_feedback',
  'respectful',
  'on_time',
] as const;

export class ClassroomService {
  constructor(
    private readonly repo: ClassroomRepository,
    private readonly video: IVideoRoomGateway,
    private readonly clock: { now(): Date; id(): string },
    private readonly assets?: SessionAssetGateway,
  ) {}
  private room(id: string) {
    return `techconnect-${id}`;
  }
  private async session(tx: ClassroomRepository, id: string) {
    const s = await tx.getSession(id);
    if (!s) throw new IdentityError('not_found', 'Session not found');
    return s;
  }
  private async clearBlocks(
    tx: ClassroomRepository,
    s: ClassroomSession,
    user: string,
  ) {
    const pairs = [
      [s.learnerId, s.tutorId],
      [user, s.learnerId],
      [user, s.tutorId],
    ]
      .filter(([a, b]) => a !== b)
      .map((pair) => pair.sort())
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    for (const [a, b] of pairs) await tx.lockPair(a, b);
    if (
      (await tx.hasBlock(s.learnerId, s.tutorId)) ||
      (user !== s.learnerId && (await tx.hasBlock(user, s.learnerId))) ||
      (user !== s.tutorId && (await tx.hasBlock(user, s.tutorId)))
    )
      throw new IdentityError('forbidden', 'Access denied');
  }
  private async access(
    tx: ClassroomRepository,
    actor: Actor | null,
    id: string,
  ) {
    const current = authorize(actor);
    await tx.lockSession(id);
    const s = await this.session(tx, id);
    await this.clearBlocks(tx, s, current.userId);
    const consent =
      current.userId === s.learnerId || current.userId === s.tutorId
        ? null
        : await tx.getObserver(id, current.userId);
    const role =
      current.userId !== s.learnerId &&
      current.userId !== s.tutorId &&
      !consent &&
      current.roles.includes('admin')
        ? 'observer'
        : classroomAccess(s, current.userId, consent, this.clock.now());
    if (role === 'tutor') authorize(current, { roles: ['tutor'] });
    return { current, s, role };
  }
  private ensureNotAdmin(current: Actor) {
    if (current.roles.includes('admin'))
      throw new IdentityError('forbidden', 'Access denied');
  }
  private participant(
    role: ClassroomRole,
  ): asserts role is 'learner' | 'tutor' {
    if (role === 'observer')
      throw new IdentityError('forbidden', 'Access denied');
  }
  async info(actor: Actor | null, id: string) {
    return this.repo.transaction(async (tx) => {
      const { s, role } = await this.access(tx, actor, id);
      const now = this.clock.now();
      return {
        ...s,
        role,
        serverNow: now,
        canWriteMessages: role !== 'observer' && messageWritable(s, now),
        canWriteWhiteboard: role !== 'observer' && videoJoinable(s, now),
        canJoinVideo: videoJoinable(s, now),
      };
    });
  }
  async join(actor: Actor | null, id: string) {
    return this.repo.transaction(async (tx) => {
      const { current, s, role } = await this.access(tx, actor, id);
      this.ensureNotAdmin(current);
      if (!videoJoinable(s, this.clock.now()))
        throw new IdentityError('conflict', 'Session is not live');
      return this.video.issue({
        room: this.room(id),
        identity: current.userId,
        observer: role === 'observer',
        ttlSeconds: 120,
      });
    });
  }
  async requestObserver(
    actor: Actor | null,
    id: string,
    correlationId: string,
  ) {
    const current = authorize(actor);
    this.ensureNotAdmin(current);
    return this.repo.transaction(async (tx) => {
      await tx.lockSession(id);
      const s = await this.session(tx, id);
      if (
        !s.allowObservers ||
        !['confirmed', 'in_progress'].includes(s.status) ||
        [s.learnerId, s.tutorId].includes(current.userId)
      )
        throw new IdentityError('forbidden', 'Access denied');
      await this.clearBlocks(tx, s, current.userId);
      if (await tx.getObserver(id, current.userId))
        throw new IdentityError('conflict', 'Request already exists');
      await tx.saveObserver(id, {
        userId: current.userId,
        status: 'pending',
        learnerApprovedAt: null,
        tutorApprovedAt: null,
      });
      await tx.audit(current.userId, 'observer.requested', id, correlationId);
    });
  }
  async observers(actor: Actor | null, id: string) {
    return this.repo.transaction(async (tx) => {
      const { s, role } = await this.access(tx, actor, id);
      this.participant(role);
      const visible: ObserverRecord[] = [];
      for (const o of await tx.listObservers(id)) {
        if (
          !(await tx.hasBlock(o.userId, s.learnerId)) &&
          !(await tx.hasBlock(o.userId, s.tutorId))
        )
          visible.push(o);
      }
      return visible;
    });
  }
  async decideObserver(
    actor: Actor | null,
    id: string,
    userId: string,
    decision: 'approve' | 'revoke',
    correlationId = '',
  ) {
    const result = await this.repo.transaction(async (tx) => {
      const { current, s, role } = await this.access(tx, actor, id);
      this.participant(role);
      if (current.roles.includes('admin'))
        throw new IdentityError('forbidden', 'Access denied');
      if (decision === 'approve') {
        if (
          !s.allowObservers ||
          !['confirmed', 'in_progress'].includes(s.status)
        )
          throw new IdentityError('forbidden', 'Access denied');
        await this.clearBlocks(tx, s, userId);
      }
      const old = await tx.getObserver(id, userId);
      if (!old)
        throw new IdentityError('not_found', 'Observer request not found');
      const consent = ObserverConsent.restore(old);
      const updated =
        decision === 'approve'
          ? consent.approve(role, this.clock.now()).data
          : consent.revoke().data;
      await tx.saveObserver(
        id,
        { ...updated, removalPending: decision === 'revoke' },
        decision === 'revoke' ? current.userId : undefined,
      );
      await tx.audit(current.userId, `observer.${decision}`, id, correlationId);
      return updated;
    });
    if (decision === 'revoke') await this.removeObserver(id, userId);
    return result;
  }
  private async removeObserver(id: string, userId: string) {
    try {
      await this.video.remove(this.room(id), userId);
      await this.repo.markRemoved(id, userId);
    } catch {
      // Revocation is already committed. The retry worker will remove the participant.
      throw new IdentityError(
        'unavailable',
        'Observer revoked; video removal pending',
      );
    }
  }
  async retryRemovals() {
    for (const item of await this.repo.pendingRemovals()) {
      try {
        await this.removeObserver(item.sessionId, item.userId);
      } catch {
        // Retry on the next interval tick.
      }
    }
  }
  async setObservers(
    actor: Actor | null,
    id: string,
    allow: boolean,
    correlationId = '',
  ) {
    const revoked = await this.repo.transaction(async (tx) => {
      const { current, s, role } = await this.access(tx, actor, id);
      this.participant(role);
      if (current.roles.includes('admin'))
        throw new IdentityError('forbidden', 'Access denied');
      if (!['confirmed', 'in_progress'].includes(s.status))
        throw new IdentityError('conflict', 'Session is closed');
      await tx.setAllowObservers(id, allow);
      const removed: string[] = [];
      if (!allow)
        for (const o of await tx.listObservers(id)) {
          if (o.status === 'pending' || o.status === 'approved') {
            await tx.saveObserver(
              id,
              {
                ...ObserverConsent.restore(o).revoke().data,
                removalPending: true,
              },
              current.userId,
            );
            removed.push(o.userId);
          }
        }
      await tx.audit(current.userId, 'observer.settings', id, correlationId);
      return removed;
    });
    for (const user of revoked) await this.removeObserver(id, user);
  }
  async messages(actor: Actor | null, id: string) {
    return this.repo.transaction(async (tx) => {
      await this.access(tx, actor, id);
      return tx.listMessages(id);
    });
  }
  async sendMessage(actor: Actor | null, id: string, body: string) {
    return this.repo.transaction(async (tx) => {
      const { current, s, role } = await this.access(tx, actor, id);
      this.ensureNotAdmin(current);
      this.participant(role);
      if (!messageWritable(s, this.clock.now()))
        throw new IdentityError('forbidden', 'Messages are read-only');
      const text = body.trim();
      if (!text || text.length > 2000)
        throw new IdentityError('invalid', 'Invalid message');
      const message = {
        id: this.clock.id(),
        senderId: current.userId,
        body: text,
        createdAt: this.clock.now(),
      };
      await tx.addMessage(id, message);
      return message;
    });
  }
  async whiteboard(actor: Actor | null, id: string) {
    return this.repo.transaction(async (tx) => {
      await this.access(tx, actor, id);
      return tx.getBoard(id);
    });
  }
  async saveWhiteboard(
    actor: Actor | null,
    id: string,
    board: Omit<Board, 'version'>,
    expected: number,
  ) {
    return this.repo.transaction(async (tx) => {
      const { current, s, role } = await this.access(tx, actor, id);
      this.ensureNotAdmin(current);
      this.participant(role);
      if (!videoJoinable(s, this.clock.now()))
        throw new IdentityError('forbidden', 'Whiteboard is read-only');
      if (
        board.elements.length > 5000 ||
        new TextEncoder().encode(JSON.stringify(board)).length > 1000000
      )
        throw new IdentityError('invalid', 'Whiteboard is too large');
      if (
        !(await tx.saveBoard(
          id,
          { ...board, version: expected + 1 },
          expected,
          current.userId,
        ))
      )
        throw new IdentityError('conflict', 'Whiteboard changed');
      return { version: expected + 1 };
    });
  }
  async listAssets(actor: Actor | null, id: string) {
    return this.repo.transaction(async (tx) => {
      const { current, role } = await this.access(tx, actor, id);
      if (!current.roles.includes('admin')) this.participant(role);
      return tx.listAssets(id);
    });
  }
  async uploadAsset(
    actor: Actor | null,
    id: string,
    name: string,
    bytes: Uint8Array,
  ) {
    if (!this.assets)
      throw new IdentityError('unavailable', 'Storage unavailable');
    await this.repo.transaction(async (tx) => {
      const { current, s, role } = await this.access(tx, actor, id);
      this.ensureNotAdmin(current);
      this.participant(role);
      if (!messageWritable(s, this.clock.now()))
        throw new IdentityError('forbidden', 'Uploads closed');
    });
    const storageKey = await this.assets.store(bytes);
    try {
      return await this.repo.transaction(async (tx) => {
        const { current, s, role } = await this.access(tx, actor, id);
        this.participant(role);
        if (!messageWritable(s, this.clock.now()))
          throw new IdentityError('forbidden', 'Uploads closed');
        const asset = {
          id: this.clock.id(),
          uploadedBy: current.userId,
          originalName:
            name.replace(/[^\p{L}\p{N} ._-]/gu, '_').slice(0, 100) ||
            'attachment',
          mimeType: storageKey.endsWith('.pdf')
            ? 'application/pdf'
            : storageKey.endsWith('.jpg')
              ? 'image/jpeg'
              : 'image/png',
          sizeBytes: bytes.length,
          storageKey,
        };
        await tx.addAsset(id, asset);
        const { storageKey: _, ...safe } = asset;
        return safe;
      });
    } catch (e) {
      await this.assets.remove(storageKey);
      throw e;
    }
  }
  async downloadAsset(actor: Actor | null, id: string, assetId: string) {
    if (!this.assets)
      throw new IdentityError('unavailable', 'Storage unavailable');
    return this.repo.transaction(async (tx) => {
      const { current, role } = await this.access(tx, actor, id);
      if (!current.roles.includes('admin')) this.participant(role);
      const asset = await tx.getAsset(id, assetId);
      if (!asset) throw new IdentityError('not_found', 'Asset not found');
      return {
        url: await this.assets!.sign(asset.storageKey, asset.originalName),
      };
    });
  }
  async logs(actor: Actor | null, id: string) {
    return this.repo.transaction(async (tx) => {
      const { current, role } = await this.access(tx, actor, id);
      if (!current.roles.includes('admin')) this.participant(role);
      return tx.listLogs(id);
    });
  }
  async saveLog(
    actor: Actor | null,
    id: string,
    input: {
      topicsCovered: string;
      accomplishments: string | null;
      homework: string | null;
      nextSteps: string | null;
    },
  ) {
    return this.repo.transaction(async (tx) => {
      const { current, s, role } = await this.access(tx, actor, id);
      this.participant(role);
      if (current.roles.includes('admin'))
        throw new IdentityError('forbidden', 'Access denied');
      if (s.status !== 'completed')
        throw new IdentityError('conflict', 'Session must be completed');
      const topicsCovered = input.topicsCovered.trim();
      if (!topicsCovered || topicsCovered.length > 2000)
        throw new IdentityError('invalid', 'Invalid session log');
      await tx.saveLog(
        id,
        {
          topicsCovered,
          accomplishments: input.accomplishments?.trim() || null,
          homework: input.homework?.trim() || null,
          nextSteps: input.nextSteps?.trim() || null,
          authorId: current.userId,
        },
        role,
      );
    });
  }
  async reviews(actor: Actor | null, id: string) {
    return this.repo.transaction(async (tx) => {
      const { current, role } = await this.access(tx, actor, id);
      if (!current.roles.includes('admin')) this.participant(role);
      return tx.listReviews(id, current.userId);
    });
  }
  async review(
    actor: Actor | null,
    id: string,
    input: { rating: number; comment: string | null; tags: string[] },
  ) {
    return this.repo.transaction(async (tx) => {
      const { current, s, role } = await this.access(tx, actor, id);
      this.participant(role);
      if (current.roles.includes('admin'))
        throw new IdentityError('forbidden', 'Access denied');
      if (s.status !== 'completed')
        throw new IdentityError('conflict', 'Session must be completed');
      if (
        !Number.isInteger(input.rating) ||
        input.rating < 1 ||
        input.rating > 5 ||
        input.tags.some(
          (t) => !(reviewTags as readonly string[]).includes(t),
        ) ||
        new Set(input.tags).size !== input.tags.length ||
        (input.comment?.length ?? 0) > 2000
      )
        throw new IdentityError('invalid', 'Invalid review');
      await tx.saveReview(id, {
        ...input,
        id: this.clock.id(),
        reviewerId: current.userId,
        revieweeId: role === 'learner' ? s.tutorId : s.learnerId,
      });
    });
  }
}
