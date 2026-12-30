import { IdentityError } from './identity';

export type BookingMode = 'scheduled' | 'instant';
export type BookingStatus =
  | 'requested'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'dropped';
export type BookingAction =
  'confirm' | 'start' | 'complete' | 'cancel' | 'no_show' | 'drop';
export type BookingData = {
  id: string;
  tutorId: string;
  learnerId: string;
  subjectId: string;
  topicTitle: string;
  problemDescription: string;
  mode: BookingMode;
  startsAt: Date;
  endsAt: Date;
  honorAcceptedAt: Date;
  status: BookingStatus;
};

export class Booking {
  private constructor(public readonly data: BookingData) {}
  static create(input: Omit<BookingData, 'status'>, now: Date) {
    const duration =
      (input.endsAt.getTime() - input.startsAt.getTime()) / 60000;
    if (
      !input.id ||
      !input.tutorId ||
      !input.learnerId ||
      !input.subjectId ||
      input.tutorId === input.learnerId ||
      !input.topicTitle.trim() ||
      input.topicTitle.length > 120 ||
      !input.problemDescription.trim() ||
      input.problemDescription.length > 4000 ||
      !Number.isFinite(duration) ||
      duration < 15 ||
      duration > 180 ||
      input.startsAt.getTime() < now.getTime() ||
      !Number.isFinite(input.honorAcceptedAt.getTime()) ||
      !['scheduled', 'instant'].includes(input.mode)
    )
      throw new IdentityError('invalid', 'Invalid booking');
    return new Booking({
      ...input,
      status: input.mode === 'instant' ? 'confirmed' : 'requested',
    });
  }
  static restore(data: BookingData) {
    return new Booking({ ...data });
  }
  transition(action: BookingAction, userId: string, now: Date) {
    const b = this.data;
    if (userId !== b.tutorId && userId !== b.learnerId)
      throw new IdentityError('forbidden', 'Access denied');
    if (
      ['confirm', 'start', 'complete', 'no_show'].includes(action) &&
      userId !== b.tutorId
    )
      throw new IdentityError('forbidden', 'Access denied');
    let status: BookingStatus;
    switch (action) {
      case 'confirm':
        if (b.status !== 'requested' || now >= b.startsAt)
          throw new IdentityError('conflict', 'Cannot confirm');
        status = 'confirmed';
        break;
      case 'start':
        if (
          b.status !== 'confirmed' ||
          now.getTime() < b.startsAt.getTime() - 600000 ||
          now >= b.endsAt
        )
          throw new IdentityError('conflict', 'Cannot start');
        status = 'in_progress';
        break;
      case 'complete':
        if (b.status !== 'in_progress')
          throw new IdentityError('conflict', 'Cannot complete');
        status = 'completed';
        break;
      case 'cancel':
        if (!['requested', 'confirmed'].includes(b.status))
          throw new IdentityError('conflict', 'Cannot cancel');
        status = 'cancelled';
        break;
      case 'no_show':
        if (
          b.status !== 'confirmed' ||
          now.getTime() < b.startsAt.getTime() + 600000
        )
          throw new IdentityError('conflict', 'Cannot mark no-show');
        status = 'no_show';
        break;
      case 'drop':
        if (b.status !== 'in_progress')
          throw new IdentityError('conflict', 'Cannot drop');
        status = 'dropped';
        break;
      default:
        throw new IdentityError('invalid', 'Invalid action');
    }
    return new Booking({ ...b, status });
  }
}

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
const manila = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
export function manilaParts(date: Date) {
  const parts = Object.fromEntries(
    manila.formatToParts(date).map((p) => [p.type, p.value]),
  );
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    date: day,
    dayOfWeek: new Date(day + 'T00:00:00Z').getUTCDay(),
    minutes:
      Number(parts.hour) * 60 +
      Number(parts.minute) +
      Number(parts.second) / 60 +
      date.getUTCMilliseconds() / 60000,
  };
}
export function timeMinutes(value: string | null) {
  if (!value || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}
export function validWindow(
  active: boolean,
  start: string | null,
  end: string | null,
) {
  if (!active) return start === null && end === null;
  const a = timeMinutes(start),
    b = timeMinutes(end);
  return a >= 0 && b <= 23 * 60 + 59 && b > a;
}
export function isAvailableFor(
  start: Date,
  end: Date,
  weekly: readonly WeeklyWindow[],
  overrides: readonly DateOverride[],
) {
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    end <= start
  )
    return false;
  const a = manilaParts(start),
    b = manilaParts(end);
  if (a.date !== b.date) return false;
  const window =
    overrides.find((o) => o.date === a.date) ??
    (weekly.length
      ? weekly.find((w) => w.dayOfWeek === a.dayOfWeek)
      : { active: true, startTime: '07:00', endTime: '22:00' });
  return (
    !!window &&
    validWindow(window.active, window.startTime, window.endTime) &&
    window.active &&
    a.minutes >= timeMinutes(window.startTime) &&
    b.minutes <= timeMinutes(window.endTime)
  );
}
