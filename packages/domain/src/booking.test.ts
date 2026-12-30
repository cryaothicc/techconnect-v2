import { describe, expect, test } from 'bun:test';
import { Booking, isAvailableFor } from './booking';

const now = new Date('2026-12-29T01:00:00Z');
const input = {
  id: 'booking',
  tutorId: 'tutor',
  learnerId: 'learner',
  subjectId: 'subject',
  topicTitle: 'Loops',
  problemDescription: 'Help with loops',
  mode: 'scheduled' as const,
  startsAt: new Date('2026-12-29T02:00:00Z'),
  endsAt: new Date('2026-12-29T03:00:00Z'),
  honorAcceptedAt: now,
};
describe('booking state machine', () => {
  test('requires participants and valid transitions', () => {
    const booking = Booking.create(input, now);
    expect(booking.data.status).toBe('requested');
    expect(() => booking.transition('confirm', 'stranger', now)).toThrow();
    expect(() => booking.transition('confirm', 'learner', now)).toThrow();
    const confirmed = booking.transition('confirm', 'tutor', now);
    expect(confirmed.data.status).toBe('confirmed');
    expect(() => confirmed.transition('start', 'tutor', now)).toThrow();
    const started = confirmed.transition('start', 'tutor', input.startsAt);
    expect(
      started.transition('complete', 'tutor', input.endsAt).data.status,
    ).toBe('completed');
    expect(() =>
      started.transition('complete', 'learner', input.endsAt),
    ).toThrow();
  });
  test('instant bookings are confirmed and cannot book oneself or the past', () => {
    expect(
      Booking.create({ ...input, mode: 'instant', startsAt: now }, now).data
        .status,
    ).toBe('confirmed');
    expect(() =>
      Booking.create({ ...input, tutorId: 'learner' }, now),
    ).toThrow();
    expect(() =>
      Booking.create(
        { ...input, startsAt: new Date('2026-12-28T00:00:00Z') },
        now,
      ),
    ).toThrow();
  });
});
describe('Manila availability', () => {
  test('defaults to 07:00–22:00 and respects overrides', () => {
    const start = new Date('2026-12-29T01:00:00Z');
    const end = new Date('2026-12-29T02:00:00Z');
    expect(isAvailableFor(start, end, [], [])).toBe(true);
    expect(
      isAvailableFor(
        start,
        end,
        [],
        [{ date: '2026-12-29', active: false, startTime: null, endTime: null }],
      ),
    ).toBe(false);
    expect(
      isAvailableFor(
        new Date('2026-12-29T14:00:00Z'),
        new Date('2026-12-29T15:00:00Z'),
        [],
        [],
      ),
    ).toBe(false);
  });
  test('custom hours can extend beyond the default window', () => {
    const weekly = [
      { dayOfWeek: 2, active: true, startTime: '05:00', endTime: '06:00' },
    ];
    expect(
      isAvailableFor(
        new Date('2026-12-28T21:00:00Z'),
        new Date('2026-12-28T22:00:00Z'),
        weekly,
        [],
      ),
    ).toBe(true);
  });
  test('weekly and override windows use Manila dates and half-open boundaries', () => {
    const weekly = [
      { dayOfWeek: 2, active: true, startTime: '09:00', endTime: '10:00' },
    ];
    expect(
      isAvailableFor(
        new Date('2026-12-29T01:00:00Z'),
        new Date('2026-12-29T02:00:00Z'),
        weekly,
        [],
      ),
    ).toBe(true);
    expect(
      isAvailableFor(
        new Date('2026-12-29T02:00:00Z'),
        new Date('2026-12-29T02:30:00Z'),
        weekly,
        [],
      ),
    ).toBe(false);
  });
});
