import { and, count, desc, eq, lt } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { notifications } from '../../db/schema.js';
import { notFound } from '../../utils/httpError.js';

export const unreadCount = async (userId) => {
  const [row] = await db
    .select({ count: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.read, false)));
  return row.count;
};

/** Inbox, newest first, keyset-paginated on created_at, plus the unread count. */
export const listNotifications = async (userId, { unread, limit, before }) => {
  const items = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        unread ? eq(notifications.read, false) : undefined,
        before ? lt(notifications.createdAt, new Date(before)) : undefined,
      ),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
  return {
    notifications: items,
    unreadCount: await unreadCount(userId),
    nextBefore: items.length === limit ? items.at(-1).createdAt : null,
  };
};

export const markRead = async (userId, id) => {
  const [row] = await db
    .update(notifications)
    .set({ read: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
    .returning();
  if (!row) throw notFound('Notification not found');
  return { notification: row, unreadCount: await unreadCount(userId) };
};

export const markAllRead = async (userId) => {
  const rows = await db
    .update(notifications)
    .set({ read: true })
    .where(and(eq(notifications.userId, userId), eq(notifications.read, false)))
    .returning({ id: notifications.id });
  return { updated: rows.length, unreadCount: 0 };
};
