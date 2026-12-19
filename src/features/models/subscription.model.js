import { z } from 'zod';
import { SUBSCRIBABLE_TOPICS } from '../../core/fields.js';

// Empty list = whole team. Duplicates are dropped.
const fields = z
  .array(z.enum(SUBSCRIBABLE_TOPICS, { error: `Unknown topic. Allowed: ${SUBSCRIBABLE_TOPICS.join(', ')}` }))
  .max(SUBSCRIBABLE_TOPICS.length)
  .transform((list) => [...new Set(list)]);

export const subscriptionUpsertSchema = z.object({ teamId: z.uuid(), fields: fields.default([]) }).strict();
export const subscriptionUpdateSchema = z.object({ fields }).strict();
