import { z } from 'zod';

const uuid = z.uuid();
const time = z
  .string()
  .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  .nullable();
const date = z.iso.date();
export const weeklyInput = z.strictObject({
  weekly: z
    .array(
      z.strictObject({
        dayOfWeek: z.number().int().min(0).max(6),
        active: z.boolean(),
        startTime: time,
        endTime: time,
      }),
    )
    .length(7),
});
export const overrideInput = z.strictObject({
  date,
  active: z.boolean(),
  startTime: time,
  endTime: time,
});
export const tutorInput = z.strictObject({
  headline: z.string().trim().min(2).max(120),
  accepting: z.boolean(),
  onlineForInstant: z.boolean(),
  subjectIds: z.array(uuid).min(1).max(12),
});
export const bookingInput = z.strictObject({
  tutorId: z.string().min(1).max(128),
  subjectId: uuid,
  topicTitle: z.string().trim().min(2).max(120),
  problemDescription: z.string().trim().min(2).max(4000),
  honorConfirmed: z.literal(true),
  mode: z.enum(['scheduled', 'instant']),
  startsAt: z.iso.datetime({ offset: true }).optional(),
  durationMinutes: z.number().int().min(15).max(180),
});
export const searchInput = z.strictObject({
  subjectId: uuid.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  favoritesOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});
export const actionInput = z.strictObject({
  action: z.enum(['confirm', 'start', 'complete', 'cancel', 'no_show', 'drop']),
});
export const favoriteInput = z.strictObject({ enabled: z.boolean() });
