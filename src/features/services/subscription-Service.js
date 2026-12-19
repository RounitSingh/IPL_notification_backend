import { and, asc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { subscriptions, teams } from '../../db/schema.js';
import { notFound } from '../../utils/httpError.js';

const withTeam = {
  id: subscriptions.id,
  teamId: subscriptions.teamId,
  fields: subscriptions.fields,
  createdAt: subscriptions.createdAt,
  updatedAt: subscriptions.updatedAt,
  team: { id: teams.id, name: teams.name, shortName: teams.shortName, logoUrl: teams.logoUrl },
};

export const listSubscriptions = async (userId) => {
  const rows = await db
    .select(withTeam)
    .from(subscriptions)
    .innerJoin(teams, eq(subscriptions.teamId, teams.id))
    .where(eq(subscriptions.userId, userId))
    .orderBy(asc(teams.name));
  return { subscriptions: rows };
};

/** Subscribe, or replace the topic list of an existing subscription to the same team. */
export const upsertSubscription = async (userId, { teamId, fields }) => {
  const [team] = await db.select({ id: teams.id }).from(teams).where(eq(teams.id, teamId));
  if (!team) throw notFound('Team not found');
  const [row] = await db
    .insert(subscriptions)
    .values({ userId, teamId, fields })
    .onConflictDoUpdate({
      target: [subscriptions.userId, subscriptions.teamId],
      set: { fields, updatedAt: new Date() },
    })
    .returning();
  return row;
};

export const updateSubscription = async (userId, id, { fields }) => {
  const [row] = await db
    .update(subscriptions)
    .set({ fields })
    .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)))
    .returning();
  if (!row) throw notFound('Subscription not found');
  return row;
};

export const deleteSubscription = async (userId, id) => {
  const [row] = await db
    .delete(subscriptions)
    .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)))
    .returning({ id: subscriptions.id });
  if (!row) throw notFound('Subscription not found');
};
