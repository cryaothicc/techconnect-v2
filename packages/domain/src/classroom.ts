import type { BookingStatus } from './booking';
import { IdentityError } from './identity';

export type ClassroomSession = {
  id: string;
  learnerId: string;
  tutorId: string;
  status: BookingStatus;
  allowObservers: boolean;
  startsAt: Date;
  endsAt: Date;
  completedAt: Date | null;
};
export type ObserverData = {
  userId: string;
  status: 'pending' | 'approved' | 'revoked' | 'rejected';
  learnerApprovedAt: Date | null;
  tutorApprovedAt: Date | null;
};
export type ClassroomRole = 'learner' | 'tutor' | 'observer';
export class ObserverConsent {
  private constructor(public readonly data: ObserverData) {}
  static restore(data: ObserverData) {
    return new ObserverConsent({ ...data });
  }
  approve(side: 'learner' | 'tutor', now: Date) {
    if (this.data.status !== 'pending')
      throw new IdentityError('conflict', 'Consent is closed');
    const data = {
      ...this.data,
      [side === 'learner' ? 'learnerApprovedAt' : 'tutorApprovedAt']: now,
    };
    return new ObserverConsent({
      ...data,
      status:
        data.learnerApprovedAt && data.tutorApprovedAt ? 'approved' : 'pending',
    });
  }
  revoke() {
    return new ObserverConsent({ ...this.data, status: 'revoked' });
  }
}
export function classroomAccess(
  s: ClassroomSession,
  userId: string,
  consent: ObserverData | null,
  now: Date,
): ClassroomRole {
  if (userId === s.learnerId) return 'learner';
  if (userId === s.tutorId) return 'tutor';
  if (
    s.allowObservers &&
    s.status === 'in_progress' &&
    now < s.endsAt &&
    consent?.userId === userId &&
    consent.status === 'approved' &&
    consent.learnerApprovedAt &&
    consent.tutorApprovedAt
  )
    return 'observer';
  throw new IdentityError('forbidden', 'Access denied');
}
export function messageWritable(s: ClassroomSession, now: Date) {
  return (
    (s.status === 'in_progress' && now < s.endsAt) ||
    (s.status === 'completed' &&
      !!s.completedAt &&
      now.getTime() < s.completedAt.getTime() + 24 * 3600000)
  );
}
export function videoJoinable(s: ClassroomSession, now: Date) {
  return (
    s.status === 'in_progress' &&
    now.getTime() >= s.startsAt.getTime() - 600000 &&
    now < s.endsAt
  );
}
