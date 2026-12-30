import { describe, expect, test } from 'bun:test';
import {
  classroomAccess,
  messageWritable,
  ObserverConsent,
  videoJoinable,
} from './classroom';

const now = new Date('2026-12-29T02:00:00Z');
const session = {
  id: 's',
  learnerId: 'l',
  tutorId: 't',
  status: 'in_progress' as const,
  allowObservers: true,
  startsAt: new Date('2026-12-29T01:00:00Z'),
  endsAt: new Date('2026-12-29T03:00:00Z'),
  completedAt: null,
};
const pending = {
  userId: 'o',
  status: 'pending' as const,
  learnerApprovedAt: null,
  tutorApprovedAt: null,
};
describe('observer consent', () => {
  test('requires both parties and either can revoke immediately', () => {
    const one = ObserverConsent.restore(pending).approve('learner', now);
    expect(one.data.status).toBe('pending');
    expect(() => classroomAccess(session, 'o', one.data, now)).toThrow();
    const both = one.approve('tutor', now);
    expect(both.data.status).toBe('approved');
    expect(classroomAccess(session, 'o', both.data, now)).toBe('observer');
    const revoked = both.revoke();
    expect(revoked.data.status).toBe('revoked');
    expect(() => classroomAccess(session, 'o', revoked.data, now)).toThrow();
    expect(() =>
      classroomAccess(
        { ...session, allowObservers: false },
        'o',
        both.data,
        now,
      ),
    ).toThrow();
    expect(() =>
      ObserverConsent.restore(revoked.data).approve('learner', now),
    ).toThrow();
  });
  test('participants own access and outsiders cannot read', () => {
    expect(classroomAccess(session, 'l', null, now)).toBe('learner');
    expect(classroomAccess(session, 't', null, now)).toBe('tutor');
    expect(() => classroomAccess(session, 'x', null, now)).toThrow();
  });
});
test('messages lock 24 hours after completion', () => {
  const completed = {
    ...session,
    status: 'completed' as const,
    completedAt: now,
  };
  expect(
    messageWritable(completed, new Date(now.getTime() + 23 * 3600000)),
  ).toBe(true);
  expect(
    messageWritable(completed, new Date(now.getTime() + 24 * 3600000)),
  ).toBe(false);
  expect(messageWritable({ ...session, status: 'cancelled' }, now)).toBe(false);
});
test('video is joinable when session is in_progress before endsAt including early start', () => {
  const early = new Date(session.startsAt.getTime() - 5 * 60000);
  expect(videoJoinable(session, early)).toBe(true);
  expect(videoJoinable(session, session.endsAt)).toBe(false);
  expect(videoJoinable({ ...session, status: 'confirmed' }, now)).toBe(false);
});
