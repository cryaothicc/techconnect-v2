import { z } from 'zod';

export const profileInput = z.strictObject({
  displayName: z.string().trim().min(2).max(80),
  program: z.string().trim().min(2).max(80),
  yearLevel: z.enum(['1', '2', '3', '4', 'alumni']),
  bio: z.string().trim().max(500).nullable(),
});
export const consentInput = z.strictObject({
  type: z.enum([
    'privacy_policy',
    'terms_and_honor_code',
    'public_tutor_listing',
    'session_recording',
  ]),
  version: z.string().min(1).max(100),
  accepted: z.boolean(),
});
export const reviewInput = z.strictObject({
  decision: z.enum(['approved', 'rejected']),
});
export const verificationInput = z.strictObject({
  studentId: z.string().trim().min(4).max(128),
  proof: z
    .instanceof(File)
    .refine((file) => file.size > 0 && file.size <= 5 * 1024 * 1024),
});
