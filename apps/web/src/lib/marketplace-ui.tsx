import type { Booking, WeeklyWindow } from '@techconnect/contracts';

export async function read<T>(response: {
  ok: boolean;
  json(): Promise<unknown>;
}): Promise<T> {
  if (!response.ok) throw new Error('Request failed');
  return (await response.json()) as T;
}
export function defaultWeekly(): WeeklyWindow[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    active: true,
    startTime: '07:00',
    endTime: '22:00',
  }));
}
export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0]?.toUpperCase() ?? '')
    .join('');
}
export function formatManila(value: string) {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
export function bookingActions(booking: Booking, userId: string) {
  const tutor = booking.tutorId === userId;
  if (booking.status === 'requested')
    return tutor ? (['confirm', 'cancel'] as const) : (['cancel'] as const);
  if (booking.status === 'confirmed')
    return tutor
      ? (['start', 'no_show', 'cancel'] as const)
      : (['cancel'] as const);
  if (booking.status === 'in_progress')
    return tutor ? (['complete', 'drop'] as const) : (['drop'] as const);
  return [];
}
