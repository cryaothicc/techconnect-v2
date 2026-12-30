export type ClassroomInfo = {
  id: string;
  learnerId: string;
  tutorId: string;
  status: string;
  allowObservers: boolean;
  startsAt: string;
  endsAt: string;
  completedAt: string | null;
  serverNow: string;
  role: 'learner' | 'tutor' | 'observer';
  canWriteMessages: boolean;
  canWriteWhiteboard: boolean;
  canJoinVideo: boolean;
};
export type ClassroomObserver = {
  userId: string;
  status: string;
  learnerApprovedAt: string | null;
  tutorApprovedAt: string | null;
};
export type ClassroomMessage = {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
};
export type ClassroomBoard = {
  version: number;
  elements: Record<string, unknown>[];
  grid: boolean;
};
export type ClassroomAsset = {
  id: string;
  uploadedBy: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
};
export type ClassroomLog = {
  authorId: string;
  topicsCovered: string;
  accomplishments: string | null;
  homework: string | null;
  nextSteps: string | null;
};
export type ClassroomReview = {
  id: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment: string | null;
  tags: string[];
};
export type ClassroomVideoToken = {
  token: string;
  url: string;
};
