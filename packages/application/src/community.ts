import {
  type Actor,
  authorize,
  IdentityError,
  inspectExternalLinks,
  moderateTaglishText,
  Resource,
  type ResourceMimeType,
  StudyPost,
  type StudyPostType,
  validateAnnouncementInput,
} from '@techconnect/domain';
import type {
  CommunityRepository,
  PostSearch,
  ResourceSearch,
  ResourceStorageGateway,
  StudyPostRecord,
  StudyReplyRecord,
} from './community-ports';

export class CommunityService {
  constructor(
    private readonly repo: CommunityRepository,
    private readonly storage: ResourceStorageGateway,
    private readonly clock: { now(): Date; id(): string },
  ) {}

  private async ensureUnblocked(
    tx: CommunityRepository,
    userA: string,
    userB: string,
  ) {
    if (userA === userB) return;
    await tx.lockPair(userA, userB);
    if (await tx.hasBlock(userA, userB))
      throw new IdentityError('forbidden', 'Access denied');
  }

  private enrichPost(post: StudyPostRecord) {
    const links = inspectExternalLinks(`${post.title}\n${post.body}`);
    return {
      ...post,
      offPlatformWarnings: links.unallowlistedHosts,
    };
  }

  private enrichReply(reply: StudyReplyRecord) {
    const links = inspectExternalLinks(reply.body);
    return {
      ...reply,
      offPlatformWarnings: links.unallowlistedHosts,
    };
  }

  async listResources(actor: Actor | null, search: ResourceSearch) {
    const current = authorize(actor);
    return this.repo.listResources(current.userId, search);
  }

  async listOwnPendingResources(actor: Actor | null) {
    const current = authorize(actor);
    if (current.roles.includes('admin')) return [];
    return this.repo.listOwnPendingResources(current.userId);
  }

  async listPendingResources(actor: Actor | null) {
    authorize(actor, { roles: ['admin'] });
    return this.repo.listPendingResources();
  }

  async uploadResource(
    actor: Actor | null,
    input: {
      subjectId: string;
      title: string;
      description: string | null;
      filename: string;
      bytes: Uint8Array;
    },
    correlationId: string,
  ) {
    const current = authorize(actor);
    if (current.roles.includes('admin'))
      throw new IdentityError('forbidden', 'Access denied');
    if (!(await this.repo.subjectExists(input.subjectId)))
      throw new IdentityError('invalid', 'Unknown subject');
    const storageKey = await this.storage.store(input.bytes);
    const mimeType: ResourceMimeType = storageKey.endsWith('.pdf')
      ? 'application/pdf'
      : storageKey.endsWith('.jpg')
        ? 'image/jpeg'
        : 'image/png';
    const resource = Resource.submit({
      id: this.clock.id(),
      uploaderId: current.userId,
      subjectId: input.subjectId,
      title: input.title,
      description: input.description,
      originalFilename: input.filename,
      storageObjectKey: storageKey,
      mimeType,
      sizeBytes: input.bytes.length,
    });
    try {
      await this.repo.transaction(async (tx) => {
        await tx.insertResource(resource.data);
        await tx.audit(
          current.userId,
          'resource.submitted',
          'resource',
          resource.data.id,
          correlationId,
        );
      });
    } catch (error) {
      await this.storage.remove(storageKey);
      throw error;
    }
    const { storageObjectKey: _, ...safe } = resource.data;
    return safe;
  }

  async reviewResource(
    actor: Actor | null,
    resourceId: string,
    decision: 'approved' | 'rejected' | 'hidden',
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['admin'] });
    return this.repo.transaction(async (tx) => {
      const existing = await tx.getResource(resourceId);
      if (!existing) throw new IdentityError('not_found', 'Resource not found');
      const updated = Resource.restore(existing).review(
        current.userId,
        decision,
        this.clock.now(),
      );
      await tx.updateResourceModeration(
        resourceId,
        updated.data.moderationStatus,
        current.userId,
        updated.data.reviewedAt ?? this.clock.now(),
      );
      await tx.notify({
        recipientId: existing.uploaderId,
        type: 'resource_reviewed',
        title: `Resource ${decision}`,
        message: `Your uploaded resource "${existing.title}" was ${decision}.`,
        relatedEntityType: 'resource',
        relatedEntityId: resourceId,
      });
      await tx.audit(
        current.userId,
        `resource.${decision}`,
        'resource',
        resourceId,
        correlationId,
      );
      const { storageObjectKey: _, ...safe } = updated.data;
      return safe;
    });
  }

  async inspectPendingResource(actor: Actor | null, resourceId: string) {
    authorize(actor, { roles: ['admin'] });
    const resource = await this.repo.getResource(resourceId);
    if (!resource) throw new IdentityError('not_found', 'Resource not found');
    const url = await this.storage.sign(
      resource.storageObjectKey,
      resource.originalFilename,
    );
    return { url };
  }

  async deleteResource(
    actor: Actor | null,
    resourceId: string,
    correlationId: string,
  ) {
    const current = authorize(actor);
    const isAdmin = current.roles.includes('admin');
    let storageKey: string | null = null;
    await this.repo.transaction(async (tx) => {
      const existing = await tx.getResource(resourceId);
      if (!existing) throw new IdentityError('not_found', 'Resource not found');
      if (
        !isAdmin &&
        !(
          existing.uploaderId === current.userId &&
          existing.moderationStatus === 'pending'
        )
      ) {
        throw new IdentityError('forbidden', 'Access denied');
      }
      if (!(await tx.deleteResource(resourceId)))
        throw new IdentityError('not_found', 'Resource not found');
      storageKey = existing.storageObjectKey;
      await tx.audit(
        current.userId,
        'resource.deleted',
        'resource',
        resourceId,
        correlationId,
      );
    });
    if (storageKey) await this.storage.remove(storageKey).catch(() => {});
  }

  async downloadResource(actor: Actor | null, resourceId: string) {
    const current = authorize(actor);
    return this.repo.transaction(async (tx) => {
      const existing = await tx.getResource(resourceId);
      if (!existing || existing.moderationStatus !== 'approved')
        throw new IdentityError('not_found', 'Resource not found');
      await this.ensureUnblocked(tx, current.userId, existing.uploaderId);
      const updated = await tx.incrementDownloadCount(resourceId);
      if (!updated) throw new IdentityError('not_found', 'Resource not found');
      const url = await this.storage.sign(
        updated.storageObjectKey,
        updated.originalFilename,
      );
      return { url, downloadCount: updated.downloadCount };
    });
  }

  async listAnnouncements(actor: Actor | null) {
    authorize(actor);
    return this.repo.listActiveAnnouncements(this.clock.now());
  }

  async createAnnouncement(
    actor: Actor | null,
    input: {
      title: string;
      content: string;
      isPinned: boolean;
      expiresAt: Date | null;
    },
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['admin'] });
    const now = this.clock.now();
    const valid = validateAnnouncementInput(input, now);
    const announcement = {
      id: this.clock.id(),
      title: valid.title,
      content: valid.content,
      publishedBy: current.userId,
      isPinned: input.isPinned,
      publishedAt: now,
      expiresAt: valid.expiresAt,
    };
    await this.repo.transaction(async (tx) => {
      await tx.insertAnnouncement(announcement);
      await tx.audit(
        current.userId,
        'announcement.created',
        'announcement',
        announcement.id,
        correlationId,
      );
    });
    return announcement;
  }

  async deleteAnnouncement(
    actor: Actor | null,
    id: string,
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['admin'] });
    await this.repo.transaction(async (tx) => {
      if (!(await tx.deleteAnnouncement(id)))
        throw new IdentityError('not_found', 'Announcement not found');
      await tx.audit(
        current.userId,
        'announcement.deleted',
        'announcement',
        id,
        correlationId,
      );
    });
  }

  async listPosts(actor: Actor | null, search: PostSearch) {
    const current = authorize(actor);
    const rows = await this.repo.listPosts(current.userId, search);
    return rows.map((p) => this.enrichPost(p));
  }

  async getPostThread(actor: Actor | null, postId: string) {
    const current = authorize(actor);
    const post = await this.repo.getPost(postId, current.userId);
    if (!post) throw new IdentityError('not_found', 'Post not found');
    await this.ensureUnblocked(this.repo, current.userId, post.authorId);
    if (
      post.moderationStatus !== 'approved' &&
      post.authorId !== current.userId &&
      !current.roles.includes('admin')
    ) {
      throw new IdentityError('not_found', 'Post not found');
    }
    const replies = await this.repo.listReplies(current.userId, postId);
    const visibleAcceptedReplyId =
      post.acceptedReplyId && replies.some((r) => r.id === post.acceptedReplyId)
        ? post.acceptedReplyId
        : null;
    return {
      post: this.enrichPost({
        ...post,
        acceptedReplyId: visibleAcceptedReplyId,
      }),
      replies: replies.map((r) => this.enrichReply(r)),
    };
  }

  async createPost(
    actor: Actor | null,
    input: {
      subjectId: string;
      postType: StudyPostType;
      title: string;
      body: string;
      honorConfirmed: boolean;
    },
    correlationId: string,
  ) {
    const current = authorize(actor);
    if (current.roles.includes('admin'))
      throw new IdentityError('forbidden', 'Access denied');
    if (!(await this.repo.subjectExists(input.subjectId)))
      throw new IdentityError('invalid', 'Unknown subject');
    const post = StudyPost.create(
      {
        id: this.clock.id(),
        subjectId: input.subjectId,
        authorId: current.userId,
        postType: input.postType,
        title: input.title,
        body: input.body,
        honorConfirmed: input.honorConfirmed,
      },
      this.clock.now(),
    );
    await this.repo.transaction(async (tx) => {
      await tx.insertPost(post.data);
      await tx.audit(
        current.userId,
        post.data.moderationStatus === 'flagged'
          ? 'commons.post_flagged'
          : 'commons.post_created',
        'study_post',
        post.data.id,
        correlationId,
      );
    });
    const links = inspectExternalLinks(`${post.data.title}\n${post.data.body}`);
    return {
      ...post.data,
      offPlatformWarnings: links.unallowlistedHosts,
    };
  }

  async createReply(
    actor: Actor | null,
    postId: string,
    input: { body: string },
    correlationId: string,
  ) {
    const current = authorize(actor);
    if (current.roles.includes('admin'))
      throw new IdentityError('forbidden', 'Access denied');
    const body = input.body.trim();
    if (body.length < 2 || body.length > 4000)
      throw new IdentityError('invalid', 'Invalid reply');
    const status = moderateTaglishText(body);
    const reply = {
      id: this.clock.id(),
      postId,
      authorId: current.userId,
      body,
      moderationStatus: status,
      createdAt: this.clock.now(),
    };
    await this.repo.transaction(async (tx) => {
      const post = await tx.getPost(postId, current.userId);
      if (!post || post.moderationStatus !== 'approved')
        throw new IdentityError('not_found', 'Post not found');
      await this.ensureUnblocked(tx, current.userId, post.authorId);
      await tx.insertReply(reply);
      if (status === 'approved' && post.authorId !== current.userId) {
        await tx.notify({
          recipientId: post.authorId,
          type: 'commons_reply',
          title: 'New reply on your study post',
          message: `Someone replied to "${post.title}".`,
          relatedEntityType: 'study_post',
          relatedEntityId: postId,
        });
      }
      await tx.audit(
        current.userId,
        status === 'flagged'
          ? 'commons.reply_flagged'
          : 'commons.reply_created',
        'study_reply',
        reply.id,
        correlationId,
      );
    });
    const links = inspectExternalLinks(reply.body);
    return {
      ...reply,
      offPlatformWarnings: links.unallowlistedHosts,
    };
  }

  async acceptReply(
    actor: Actor | null,
    postId: string,
    replyId: string,
    correlationId: string,
  ) {
    const current = authorize(actor);
    return this.repo.transaction(async (tx) => {
      const post = await tx.getPost(postId, current.userId);
      if (!post) throw new IdentityError('not_found', 'Post not found');
      const reply = await tx.getReply(replyId, current.userId);
      if (
        !reply ||
        reply.postId !== postId ||
        reply.moderationStatus !== 'approved'
      ) {
        throw new IdentityError('not_found', 'Reply not found');
      }
      await this.ensureUnblocked(tx, current.userId, reply.authorId);
      const updated = StudyPost.restore(post).acceptReply(
        current.userId,
        replyId,
        reply.authorId,
      );
      await tx.setAcceptedReply(postId, replyId);
      await tx.notify({
        recipientId: reply.authorId,
        type: 'commons_answer_accepted',
        title: 'Your answer was accepted',
        message: `Your reply on "${post.title}" was marked as accepted.`,
        relatedEntityType: 'study_post',
        relatedEntityId: postId,
      });
      await tx.audit(
        current.userId,
        'commons.answer_accepted',
        'study_post',
        postId,
        correlationId,
      );
      const responderIsAcceptingTutor = await tx.isAcceptingTutor(
        reply.authorId,
      );
      return {
        acceptedReplyId: updated.data.acceptedReplyId,
        responderId: reply.authorId,
        responderDisplayName: reply.authorDisplayName,
        showTutorInvitePrompt: responderIsAcceptingTutor,
      };
    });
  }

  async votePost(
    actor: Actor | null,
    postId: string,
    helpful: boolean,
    correlationId: string,
  ) {
    const current = authorize(actor);
    if (current.roles.includes('admin'))
      throw new IdentityError('forbidden', 'Access denied');
    await this.repo.transaction(async (tx) => {
      const post = await tx.getPost(postId, current.userId);
      if (!post || post.moderationStatus !== 'approved')
        throw new IdentityError('not_found', 'Post not found');
      await this.ensureUnblocked(tx, current.userId, post.authorId);
      await tx.setPostVote(postId, current.userId, helpful);
      await tx.audit(
        current.userId,
        helpful ? 'commons.post_upvoted' : 'commons.post_unvoted',
        'study_post',
        postId,
        correlationId,
      );
    });
  }

  async voteReply(
    actor: Actor | null,
    replyId: string,
    helpful: boolean,
    correlationId: string,
  ) {
    const current = authorize(actor);
    if (current.roles.includes('admin'))
      throw new IdentityError('forbidden', 'Access denied');
    await this.repo.transaction(async (tx) => {
      const reply = await tx.getReply(replyId, current.userId);
      if (!reply || reply.moderationStatus !== 'approved')
        throw new IdentityError('not_found', 'Reply not found');
      await this.ensureUnblocked(tx, current.userId, reply.authorId);
      const post = await tx.getPost(reply.postId, current.userId);
      if (!post || post.moderationStatus !== 'approved')
        throw new IdentityError('not_found', 'Post not found');
      await this.ensureUnblocked(tx, current.userId, post.authorId);
      await tx.setReplyVote(replyId, current.userId, helpful);
      await tx.audit(
        current.userId,
        helpful ? 'commons.reply_upvoted' : 'commons.reply_unvoted',
        'study_reply',
        replyId,
        correlationId,
      );
    });
  }

  async deletePost(
    actor: Actor | null,
    postId: string,
    correlationId: string,
  ) {
    const current = authorize(actor);
    const isAdmin = current.roles.includes('admin');
    await this.repo.transaction(async (tx) => {
      const post = await tx.getPost(postId, current.userId);
      if (!post) throw new IdentityError('not_found', 'Post not found');
      if (!isAdmin && post.authorId !== current.userId)
        throw new IdentityError('forbidden', 'Access denied');
      if (!(await tx.deletePost(postId)))
        throw new IdentityError('not_found', 'Post not found');
      await tx.audit(
        current.userId,
        'commons.post_deleted',
        'study_post',
        postId,
        correlationId,
      );
    });
  }

  async deleteReply(
    actor: Actor | null,
    replyId: string,
    correlationId: string,
  ) {
    const current = authorize(actor);
    const isAdmin = current.roles.includes('admin');
    await this.repo.transaction(async (tx) => {
      const reply = await tx.getReply(replyId, current.userId);
      if (!reply) throw new IdentityError('not_found', 'Reply not found');
      if (!isAdmin && reply.authorId !== current.userId)
        throw new IdentityError('forbidden', 'Access denied');
      if (!(await tx.deleteReply(replyId)))
        throw new IdentityError('not_found', 'Reply not found');
      await tx.audit(
        current.userId,
        'commons.reply_deleted',
        'study_reply',
        replyId,
        correlationId,
      );
    });
  }

  async listFlaggedCommons(actor: Actor | null) {
    authorize(actor, { roles: ['admin'] });
    return this.repo.listFlaggedCommons();
  }

  async reviewCommonsItem(
    actor: Actor | null,
    targetType: 'study_post' | 'study_reply',
    id: string,
    decision: 'approved' | 'hidden' | 'rejected',
    correlationId: string,
  ) {
    const current = authorize(actor, { roles: ['admin'] });
    await this.repo.transaction(async (tx) => {
      if (targetType === 'study_post') {
        const post = await tx.getPost(id);
        if (!post) throw new IdentityError('not_found', 'Post not found');
        await tx.updatePostModeration(id, decision);
        await tx.notify({
          recipientId: post.authorId,
          type: 'moderation_notice',
          title: `Study post ${decision}`,
          message: `Your study post "${post.title}" was marked ${decision} after review.`,
          relatedEntityType: 'study_post',
          relatedEntityId: id,
        });
      } else {
        const reply = await tx.getReply(id);
        if (!reply) throw new IdentityError('not_found', 'Reply not found');
        await tx.updateReplyModeration(id, decision);
        await tx.notify({
          recipientId: reply.authorId,
          type: 'moderation_notice',
          title: `Study reply ${decision}`,
          message: `Your reply was marked ${decision} after review.`,
          relatedEntityType: 'study_reply',
          relatedEntityId: id,
        });
      }
      await tx.audit(
        current.userId,
        `commons.moderation_${decision}`,
        targetType,
        id,
        correlationId,
      );
    });
  }
}
