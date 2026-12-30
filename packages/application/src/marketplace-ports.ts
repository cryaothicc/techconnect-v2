import type {
  BookingData,
  BookingStatus,
  DateOverride,
  WeeklyWindow,
} from '@techconnect/domain';

export type Tutor = {
  userId: string;
  verified: boolean;
  listed: boolean;
  accepting: boolean;
  onlineForInstant: boolean;
  subjectIds: string[];
};
export type TutorCard = {
  userId: string;
  displayName: string;
  headline: string;
  subjects: { id: string; name: string }[];
  accepting: boolean;
  onlineForInstant: boolean;
  favorite: boolean;
};
export type Search = {
  subjectId?: string;
  q?: string;
  page: number;
  favoritesOnly?: boolean;
};
export type Availability = {
  weekly: WeeklyWindow[];
  overrides: DateOverride[];
};
export type Notice = {
  id: string;
  type: string;
  title: string;
  message: string;
  relatedEntityId: string | null;
  readAt: Date | null;
  createdAt: Date;
};
export type MarketplaceNotice = {
  recipientId: string;
  type:
    | 'session_requested'
    | 'session_confirmed'
    | 'session_cancelled'
    | 'session_started'
    | 'session_completed'
    | 'session_no_show'
    | 'session_dropped';
  sessionId: string;
};
export interface MarketplaceRepository {
  transaction<T>(fn: (tx: MarketplaceRepository) => Promise<T>): Promise<T>;
  lockPair(a: string, b: string): Promise<void>;
  hasBlock(a: string, b: string): Promise<boolean>;
  getTutor(id: string): Promise<Tutor | null>;
  getTutorSettings(id: string): Promise<{
    headline: string;
    accepting: boolean;
    onlineForInstant: boolean;
    subjectIds: string[];
  } | null>;
  listSubjects(): Promise<{ id: string; name: string; slug: string }[]>;
  searchTutors(
    viewer: string,
    search: Search,
    limit: number,
    offset: number,
  ): Promise<TutorCard[]>;
  getAvailability(tutorId: string): Promise<Availability>;
  saveWeekly(tutorId: string, weekly: WeeklyWindow[]): Promise<void>;
  saveOverride(tutorId: string, override: DateOverride): Promise<void>;
  deleteOverride(tutorId: string, date: string): Promise<void>;
  configureTutor(
    tutorId: string,
    input: {
      headline: string;
      accepting: boolean;
      onlineForInstant: boolean;
      subjectIds: string[];
    },
  ): Promise<void>;
  setFavorite(
    learnerId: string,
    tutorId: string,
    enabled: boolean,
  ): Promise<void>;
  insertBooking(
    booking: BookingData,
    attachmentKey: string | null,
  ): Promise<void>;
  getBooking(id: string): Promise<BookingData | null>;
  updateBooking(booking: BookingData, previous: BookingStatus): Promise<void>;
  listBookings(userId: string): Promise<BookingData[]>;
  getAttachmentKey(id: string): Promise<string | null>;
  notify(notice: MarketplaceNotice): Promise<void>;
  listNotifications(userId: string): Promise<Notice[]>;
  markNotificationRead(userId: string, id: string): Promise<void>;
  audit(
    actorId: string,
    action: string,
    entityId: string,
    correlationId: string,
  ): Promise<void>;
}
export interface AttachmentGateway {
  store(bytes: Uint8Array): Promise<string>;
  remove(key: string): Promise<void>;
  sign(key: string): Promise<string>;
}
