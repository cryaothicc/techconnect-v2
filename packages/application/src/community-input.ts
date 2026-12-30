import { z } from 'zod';

const cleanText = z.string().trim();

export const resourceListQuery = z.strictObject({
  subjectId: z.uuid().optional(),
  q: cleanText.max(100).optional(),
});

export const resourceUploadFields = z.strictObject({
  subjectId: z.uuid(),
  title: cleanText.min(2).max(120),
  description: cleanText.max(2000).optional(),
});

export const resourceReviewInput = z.strictObject({
  decision: z.enum(['approved', 'rejected', 'hidden']),
});

export const announcementInput = z.strictObject({
  title: cleanText.min(2).max(160),
  content: cleanText.min(2).max(4000),
  isPinned: z.boolean().default(false),
  expiresAt: z.iso.datetime().nullable().default(null),
});

export const postListQuery = z.strictObject({
  subjectId: z.uuid().optional(),
  postType: z
    .enum(['question', 'study_note', 'resource_drop', 'reviewer_pack'])
    .optional(),
  q: cleanText.max(100).optional(),
});

export const createPostInput = z.strictObject({
  subjectId: z.uuid(),
  postType: z.enum([
    'question',
    'study_note',
    'resource_drop',
    'reviewer_pack',
  ]),
  title: cleanText.min(3).max(160),
  body: cleanText.min(3).max(6000),
  honorConfirmed: z.literal(true),
});

export const createReplyInput = z.strictObject({
  body: cleanText.min(2).max(4000),
});

export const voteInput = z.strictObject({
  helpful: z.boolean(),
});

export const commonsModerationInput = z.strictObject({
  targetType: z.enum(['study_post', 'study_reply']),
  decision: z.enum(['approved', 'hidden', 'rejected']),
});
