export type Subject = { id: string; name: string; slug: string };
export type TutorCard = {
  userId: string;
  displayName: string;
  headline: string;
  subjects: { id: string; name: string }[];
  accepting: boolean;
  onlineForInstant: boolean;
  favorite: boolean;
};
export type TutorPage = { items: TutorCard[]; page: number; hasMore: boolean };
export type WeeklyWindow = {
  dayOfWeek: number;
  active: boolean;
  startTime: string | null;
  endTime: string | null;
};
export type DateOverride = {
  date: string;
  active: boolean;
  startTime: string | null;
  endTime: string | null;
};
export type Availability = {
  weekly: WeeklyWindow[];
  overrides: DateOverride[];
};
export type TutorSettings = {
  headline: string;
  accepting: boolean;
  onlineForInstant: boolean;
  subjectIds: string[];
};
export type Booking = {
  id: string;
  tutorId: string;
  learnerId: string;
  subjectId: string;
  topicTitle: string;
  problemDescription: string;
  mode: 'scheduled' | 'instant';
  startsAt: string;
  endsAt: string;
  honorAcceptedAt: string;
  hasAttachment?: boolean;
  status:
    | 'requested'
    | 'confirmed'
    | 'in_progress'
    | 'completed'
    | 'cancelled'
    | 'no_show'
    | 'dropped';
};
export type Notice = {
  id: string;
  type: string;
  title: string;
  message: string;
  relatedEntityId: string | null;
  readAt: string | null;
  createdAt: string;
};
