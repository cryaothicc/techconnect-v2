import { z } from 'zod';

const cleanText = z.string().trim();

export const tipMethodFieldsInput = z.strictObject({
  provider: z.enum([
    'qr_ph',
    'gcash',
    'maya',
    'gotyme',
    'seabank',
    'bank_transfer',
    'other',
  ]),
  displayLabel: cleanText.min(2).max(80),
  accountIdentifier: cleanText.max(128).optional(),
  isPrimary: z.boolean().default(false),
});

export const tipRecordFieldsInput = z.strictObject({
  tutorId: cleanText.min(1).max(128),
  sessionId: z.uuid().nullable().default(null),
  tipMethodId: z.uuid().nullable().default(null),
  isAnonymous: z.boolean().default(false),
  amount: z.number().positive().max(100000),
  referenceCode: cleanText.max(80).nullable().default(null),
});

export const tipDecisionInput = z.strictObject({
  decision: z.enum(['acknowledged', 'disputed']),
});

export const certificateIssueInput = z.strictObject({
  periodStart: z.iso.date(),
  periodEnd: z.iso.date(),
});

export const reportCreateInput = z.strictObject({
  targetType: z.enum([
    'tutor_profile',
    'tutoring_session',
    'session_message',
    'whiteboard',
    'study_post',
    'study_reply',
    'resource',
  ]),
  targetId: cleanText.min(1).max(128),
  category: z.enum([
    'flirting_harassment',
    'off_topic_dating',
    'off_platform_solicitation',
    'inappropriate_media',
    'academic_dishonesty',
    'spam',
  ]),
  details: cleanText.max(2000).nullable().default(null),
});

export const reportResolveInput = z.strictObject({
  status: z.enum(['reviewing', 'actioned', 'dismissed']),
  resolutionNote: cleanText.max(2000).nullable().default(null),
  strike: z
    .strictObject({
      userId: cleanText.min(1).max(128),
      level: z.enum(['warning', 'mute_48h', 'booking_pause_7d', 'suspension']),
      reason: cleanText.min(3).max(1000),
      expiresAt: z.iso.datetime().nullable().default(null),
    })
    .optional(),
});
