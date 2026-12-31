import type {
  ModerationStatus,
  ResourceData,
  StudyPostData,
  StudyPostType,
} from '@techconnect/domain';

export type ResourceListItem = Omit<
  ResourceData,
  'storageObjectKey' | 'reviewedBy' | 'reviewedAt'
> & {
  uploaderDisplayName: string;
  subjectName: string;
};

export type PendingResourceItem = Omit<ResourceData, 'storageObjectKey'> & {
  uploaderDisplayName: string;
  subjectName: string;
};

export type AnnouncementRecord = {
  id: string;
  title: string;
  content: string;
  publishedBy: string | null;
  isPinned: boolean;
  publishedAt: Date;
  expiresAt: Date | null;
};

export type StudyPostRecord = StudyPostData & {
  authorDisplayName: string;
  subjectName: string;
  helpfulCount: number;
  viewerVoted: boolean;
  createdAt: Date;
};

export type StudyReplyRecord = {
  id: string;
  postId: string;
  authorId: string;
  authorDisplayName: string;
  body: string;
  moderationStatus: ModerationStatus;
  helpfulCount: number;
  viewerVoted: boolean;
  authorIsAcceptingTutor: boolean;
  createdAt: Date;
};

export type ResourceSearch = {
  subjectId?: string;
  q?: string;
};

export type PostSearch = {
  subjectId?: string;
  postType?: StudyPostType;
  q?: string;
};

export type CommunityNotice = {
  recipientId: string;
  type:
    | 'resource_reviewed'
    | 'commons_reply'
    | 'commons_answer_accepted'
    | 'moderation_notice';
  title: string;
  message: string;
  relatedEntityType: 'resource' | 'study_post' | 'study_reply';
  relatedEntityId: string;
};

export interface ResourceStorageGateway {
  store(bytes: Uint8Array): Promise<string>;
  remove(key: string): Promise<void>;
  sign(key: string, filename: string): Promise<string>;
}

export interface CommunityRepository {
  transaction<T>(fn: (tx: CommunityRepository) => Promise<T>): Promise<T>;
  lockPair(a: string, b: string): Promise<void>;
  hasBlock(a: string, b: string): Promise<boolean>;
  subjectExists(subjectId: string): Promise<boolean>;

  insertResource(resource: ResourceData): Promise<void>;
  getResource(id: string): Promise<ResourceData | null>;
  listResources(
    viewerId: string,
    search: ResourceSearch,
  ): Promise<ResourceListItem[]>;
  listOwnPendingResources(uploaderId: string): Promise<ResourceListItem[]>;
  listPendingResources(): Promise<PendingResourceItem[]>;
  updateResourceModeration(
    id: string,
    status: ModerationStatus,
    reviewedBy: string,
    reviewedAt: Date,
  ): Promise<void>;
  deleteResource(id: string): Promise<boolean>;
  incrementDownloadCount(id: string): Promise<ResourceData | null>;

  insertAnnouncement(announcement: AnnouncementRecord): Promise<void>;
  listActiveAnnouncements(now: Date): Promise<AnnouncementRecord[]>;
  deleteAnnouncement(id: string): Promise<boolean>;

  insertPost(post: StudyPostData): Promise<void>;
  getPost(id: string, viewerId?: string): Promise<StudyPostRecord | null>;
  listPosts(viewerId: string, search: PostSearch): Promise<StudyPostRecord[]>;
  listFlaggedCommons(): Promise<
    {
      targetType: 'study_post' | 'study_reply';
      id: string;
      authorId: string;
      authorDisplayName: string;
      title: string | null;
      body: string;
      createdAt: Date;
    }[]
  >;
  updatePostModeration(id: string, status: ModerationStatus): Promise<void>;
  deletePost(id: string): Promise<boolean>;
  setAcceptedReply(postId: string, replyId: string): Promise<void>;

  insertReply(reply: {
    id: string;
    postId: string;
    authorId: string;
    body: string;
    moderationStatus: ModerationStatus;
    createdAt: Date;
  }): Promise<void>;
  getReply(id: string, viewerId?: string): Promise<StudyReplyRecord | null>;
  listReplies(viewerId: string, postId: string): Promise<StudyReplyRecord[]>;
  updateReplyModeration(id: string, status: ModerationStatus): Promise<void>;
  deleteReply(id: string): Promise<boolean>;

  setPostVote(postId: string, userId: string, helpful: boolean): Promise<void>;
  setReplyVote(
    replyId: string,
    userId: string,
    helpful: boolean,
  ): Promise<void>;
  isAcceptingTutor(userId: string): Promise<boolean>;

  notify(notice: CommunityNotice): Promise<void>;
  audit(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    correlationId: string,
  ): Promise<void>;
}
