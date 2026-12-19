import { z } from 'zod';
import { pageQuery } from './common.model.js';

export const notificationListQuery = pageQuery(50, 100).extend({
  unread: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
