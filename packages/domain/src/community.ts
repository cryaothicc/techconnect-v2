import { IdentityError } from './identity';

export type ModerationStatus =
  'pending' | 'approved' | 'flagged' | 'rejected' | 'hidden';

export type ResourceMimeType = 'application/pdf' | 'image/jpeg' | 'image/png';

export type ResourceData = {
  id: string;
  uploaderId: string;
  subjectId: string;
  title: string;
  description: string | null;
  originalFilename: string;
  storageObjectKey: string;
  mimeType: ResourceMimeType;
  sizeBytes: number;
  moderationStatus: ModerationStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  downloadCount: number;
};

const allowedMimes: readonly ResourceMimeType[] = [
  'application/pdf',
  'image/jpeg',
  'image/png',
];

export class Resource {
  private constructor(public readonly data: ResourceData) {}

  static submit(
    input: Omit<
      ResourceData,
      'moderationStatus' | 'reviewedBy' | 'reviewedAt' | 'downloadCount'
    >,
  ): Resource {
    const title = input.title.trim();
    const description = input.description?.trim() || null;
    const originalFilename =
      input.originalFilename
        .replace(/[^\p{L}\p{N} ._-]/gu, '_')
        .slice(0, 120) || 'resource';
    if (
      !input.id ||
      !input.uploaderId ||
      !input.subjectId ||
      title.length < 2 ||
      title.length > 120 ||
      (description?.length ?? 0) > 2000 ||
      !input.storageObjectKey ||
      !allowedMimes.includes(input.mimeType) ||
      !Number.isInteger(input.sizeBytes) ||
      input.sizeBytes <= 0 ||
      input.sizeBytes > 5 * 1024 * 1024
    ) {
      throw new IdentityError('invalid', 'Invalid resource submission');
    }
    return new Resource({
      ...input,
      title,
      description,
      originalFilename,
      moderationStatus: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      downloadCount: 0,
    });
  }

  static restore(data: ResourceData): Resource {
    return new Resource({ ...data });
  }

  review(
    adminId: string,
    decision: 'approved' | 'rejected' | 'hidden',
    at: Date,
  ): Resource {
    if (!adminId || adminId === this.data.uploaderId)
      throw new IdentityError('forbidden', 'Access denied');
    if (decision === 'hidden') {
      if (this.data.moderationStatus !== 'approved')
        throw new IdentityError(
          'conflict',
          'Only approved resources may be hidden',
        );
    } else if (!['pending', 'flagged'].includes(this.data.moderationStatus)) {
      throw new IdentityError('conflict', 'Resource already reviewed');
    }
    return new Resource({
      ...this.data,
      moderationStatus: decision,
      reviewedBy: adminId,
      reviewedAt: at,
    });
  }
}

export function isAnnouncementActive(
  announcement: { publishedAt: Date; expiresAt: Date | null },
  now: Date,
) {
  return (
    announcement.publishedAt.getTime() <= now.getTime() &&
    (!announcement.expiresAt ||
      announcement.expiresAt.getTime() > now.getTime())
  );
}

export function validateAnnouncementInput(
  input: { title: string; content: string; expiresAt: Date | null },
  now: Date,
) {
  const title = input.title.trim();
  const content = input.content.trim();
  if (
    title.length < 2 ||
    title.length > 160 ||
    content.length < 2 ||
    content.length > 4000 ||
    (input.expiresAt &&
      (!Number.isFinite(input.expiresAt.getTime()) ||
        input.expiresAt.getTime() <= now.getTime()))
  ) {
    throw new IdentityError('invalid', 'Invalid announcement');
  }
  return { title, content, expiresAt: input.expiresAt };
}

export const allowedOffPlatformHosts = new Set([
  'github.com',
  'gist.github.com',
  'raw.githubusercontent.com',
  'figma.com',
  'www.figma.com',
  'drive.google.com',
  'docs.google.com',
  'stackoverflow.com',
  'www.stackoverflow.com',
  'youtube.com',
  'www.youtube.com',
  'youtu.be',
  'canva.com',
  'www.canva.com',
]);

export function inspectExternalLinks(text: string) {
  const rawMatches = text.match(/https?:\/\/[^\s<>"')]+/gi) ?? [];
  const urls: string[] = [];
  const unallowlistedHosts: string[] = [];
  for (const raw of rawMatches) {
    const cleaned = raw.replace(/[.,;:!?)]+$/, '');
    urls.push(cleaned);
    try {
      const parsed = new URL(cleaned);
      const host = parsed.hostname.toLowerCase();
      if (parsed.protocol !== 'https:' || !allowedOffPlatformHosts.has(host)) {
        if (!unallowlistedHosts.includes(host)) unallowlistedHosts.push(host);
      }
    } catch {
      if (!unallowlistedHosts.includes('invalid-url'))
        unallowlistedHosts.push('invalid-url');
    }
  }
  return {
    urls,
    unallowlistedHosts,
    hasOffPlatformWarning: unallowlistedHosts.length > 0,
  };
}

const moderationPatterns: readonly RegExp[] = [
  /(?:pm|dm|message|chat|text|contact)\s+me\s+(?:on|at)\s+(?:telegram|tg|whatsapp|viber|messenger|discord|ig|instagram|fb)/i,
  /(?:telegram|tg|whatsapp|viber)\s+[^\n]{0,20}@[\w.]{3,}/i,
  /(?:t\.me|wa\.me|discord\.gg)\//i,
  /(?:paid\s+(?:exam|quiz|assignment|thesis|homework)\s+(?:answers?|help|service)|bayad\s+(?:para\s+sa|sa)\s+(?:exam|quiz|sagot)|benta\s+ng\s+sagot|exam\s+leak)/i,
  /(?:single\s+(?:ka|ba)|date\s+tayo|hanap\s+(?:jowa|ka-date)|sugar\s+(?:daddy|mommy))/i,
];

export function moderateTaglishText(text: string): 'approved' | 'flagged' {
  return moderationPatterns.some((pattern) => pattern.test(text))
    ? 'flagged'
    : 'approved';
}

export type StudyPostType =
  'question' | 'study_note' | 'resource_drop' | 'reviewer_pack';

export type StudyPostData = {
  id: string;
  subjectId: string;
  authorId: string;
  postType: StudyPostType;
  title: string;
  body: string;
  acceptedReplyId: string | null;
  honorCodeAcceptedAt: Date;
  moderationStatus: ModerationStatus;
};

const postTypes: readonly StudyPostType[] = [
  'question',
  'study_note',
  'resource_drop',
  'reviewer_pack',
];

export class StudyPost {
  private constructor(public readonly data: StudyPostData) {}

  static create(
    input: {
      id: string;
      subjectId: string;
      authorId: string;
      postType: StudyPostType;
      title: string;
      body: string;
      honorConfirmed: boolean;
    },
    now: Date,
  ): StudyPost {
    const title = input.title.trim();
    const body = input.body.trim();
    if (
      !input.id ||
      !input.subjectId ||
      !input.authorId ||
      !postTypes.includes(input.postType) ||
      title.length < 3 ||
      title.length > 160 ||
      body.length < 3 ||
      body.length > 6000 ||
      !input.honorConfirmed
    ) {
      throw new IdentityError('invalid', 'Invalid study post');
    }
    const moderationStatus = moderateTaglishText(`${title}\n${body}`);
    return new StudyPost({
      id: input.id,
      subjectId: input.subjectId,
      authorId: input.authorId,
      postType: input.postType,
      title,
      body,
      acceptedReplyId: null,
      honorCodeAcceptedAt: now,
      moderationStatus,
    });
  }

  static restore(data: StudyPostData): StudyPost {
    return new StudyPost({ ...data });
  }

  acceptReply(
    actorId: string,
    replyId: string,
    replyAuthorId: string,
  ): StudyPost {
    if (actorId !== this.data.authorId)
      throw new IdentityError('forbidden', 'Access denied');
    if (this.data.moderationStatus !== 'approved')
      throw new IdentityError('conflict', 'Post must be approved first');
    if (!replyId || replyAuthorId === this.data.authorId)
      throw new IdentityError('conflict', 'Cannot accept own reply');
    return new StudyPost({ ...this.data, acceptedReplyId: replyId });
  }
}
