import { z } from 'zod';

const text = z.string().trim().max(2000);
export const messageInput = z.strictObject({ body: text.min(1) });
export const observerDecisionInput = z.strictObject({
  decision: z.enum(['approve', 'revoke']),
});
export const observerSettingsInput = z.strictObject({ allow: z.boolean() });
const element = z
  .record(z.string(), z.unknown())
  .refine(
    (e) =>
      typeof e.id === 'string' &&
      typeof e.type === 'string' &&
      [
        'rectangle',
        'ellipse',
        'diamond',
        'arrow',
        'line',
        'freedraw',
        'text',
        'frame',
        'selection',
      ].includes(e.type) &&
      (e.link === null || e.link === undefined || e.link === ''),
  );
export const boardInput = z.strictObject({
  elements: z.array(element).max(5000),
  grid: z.boolean(),
  version: z.number().int().min(0),
});
const optionalText = text.nullable();
export const logInput = z.strictObject({
  topicsCovered: text.min(1),
  accomplishments: optionalText,
  homework: optionalText,
  nextSteps: optionalText,
});
export const reviewInputClassroom = z.strictObject({
  rating: z.number().int().min(1).max(5),
  comment: text.nullable(),
  tags: z.array(z.string().max(40)).max(5),
});
