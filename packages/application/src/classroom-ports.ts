import type { ClassroomSession, ObserverData } from '@techconnect/domain';

export type ObserverRecord = ObserverData & { removalPending?: boolean };
export type Message = {
  id: string;
  senderId: string;
  body: string;
  createdAt: Date;
};
export type Board = {
  version: number;
  elements: Record<string, unknown>[];
  grid: boolean;
};
export type Asset = {
  id: string;
  uploadedBy: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
};
export type SessionLog = {
  authorId: string;
  topicsCovered: string;
  accomplishments: string | null;
  homework: string | null;
  nextSteps: string | null;
};
export type Review = {
  id: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment: string | null;
  tags: string[];
};
export interface IVideoRoomGateway {
  issue(input: {
    room: string;
    identity: string;
    observer: boolean;
    ttlSeconds: number;
  }): Promise<{ token: string; url: string }>;
  remove(room: string, identity: string): Promise<void>;
  close(room: string): Promise<void>;
}
export interface ClassroomRepository {
  transaction<T>(fn: (tx: ClassroomRepository) => Promise<T>): Promise<T>;
  lockSession(id: string): Promise<void>;
  lockPair(a: string, b: string): Promise<void>;
  getSession(id: string): Promise<ClassroomSession | null>;
  hasBlock(a: string, b: string): Promise<boolean>;
  getObserver(
    sessionId: string,
    userId: string,
  ): Promise<ObserverRecord | null>;
  saveObserver(
    sessionId: string,
    value: ObserverRecord,
    revokedBy?: string,
  ): Promise<void>;
  listObservers(sessionId: string): Promise<ObserverRecord[]>;
  setAllowObservers(sessionId: string, allow: boolean): Promise<void>;
  pendingRemovals(): Promise<{ sessionId: string; userId: string }[]>;
  markRemoved(sessionId: string, userId: string): Promise<void>;
  listMessages(sessionId: string): Promise<Message[]>;
  addMessage(sessionId: string, message: Message): Promise<void>;
  getBoard(sessionId: string): Promise<Board | null>;
  saveBoard(
    sessionId: string,
    board: Board,
    expected: number,
    userId: string,
  ): Promise<boolean>;
  listAssets(sessionId: string): Promise<Omit<Asset, 'storageKey'>[]>;
  getAsset(sessionId: string, id: string): Promise<Asset | null>;
  addAsset(sessionId: string, asset: Asset): Promise<void>;
  listLogs(sessionId: string): Promise<SessionLog[]>;
  saveLog(
    sessionId: string,
    log: SessionLog,
    role: 'learner' | 'tutor',
  ): Promise<void>;
  saveReview(sessionId: string, review: Review): Promise<void>;
  listReviews(sessionId: string, reviewerId: string): Promise<Review[]>;
  audit(
    actorId: string,
    action: string,
    sessionId: string,
    correlationId: string,
  ): Promise<void>;
}
export interface SessionAssetGateway {
  store(bytes: Uint8Array): Promise<string>;
  remove(key: string): Promise<void>;
  sign(key: string, filename?: string): Promise<string>;
}
