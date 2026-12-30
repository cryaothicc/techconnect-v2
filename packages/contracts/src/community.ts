export type ResourceItem = {
  id: string;
  uploaderId: string;
  uploaderDisplayName: string;
  subjectId: string;
  subjectName: string;
  title: string;
  description: string | null;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  moderationStatus: string;
  downloadCount: number;
};

export type PendingResource = ResourceItem & {
  reviewedBy: string | null;
  reviewedAt: string | null;
};

export type AnnouncementItem = {
  id: string;
  title: string;
  content: string;
  publishedBy: string | null;
  isPinned: boolean;
  publishedAt: string;
  expiresAt: string | null;
};

export type StudyPostItem = {
  id: string;
  subjectId: string;
  subjectName: string;
  authorId: string;
  authorDisplayName: string;
  postType: 'question' | 'study_note' | 'resource_drop' | 'reviewer_pack';
  title: string;
  body: string;
  acceptedReplyId: string | null;
  honorCodeAcceptedAt: string;
  moderationStatus: string;
  helpfulCount: number;
  viewerVoted: boolean;
  createdAt: string;
  offPlatformWarnings: string[];
};

export type StudyReplyItem = {
  id: string;
  postId: string;
  authorId: string;
  authorDisplayName: string;
  body: string;
  moderationStatus: string;
  helpfulCount: number;
  viewerVoted: boolean;
  authorIsAcceptingTutor: boolean;
  createdAt: string;
  offPlatformWarnings: string[];
};

export type StudyPostThread = {
  post: StudyPostItem;
  replies: StudyReplyItem[];
};

export type FlaggedCommonsItem = {
  targetType: 'study_post' | 'study_reply';
  id: string;
  authorId: string;
  authorDisplayName: string;
  title: string | null;
  body: string;
  createdAt: string;
};
