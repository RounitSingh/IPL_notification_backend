import { eq, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { matches, news, players, teams, videos } from '../../db/schema.js';
import { badRequest, notFound } from '../../utils/httpError.js';

// Every write below goes through the log_change() trigger, so subscribers are notified
// the same way as for writes made from scripts or psql.

const one = (rows, message) => {
  if (!rows[0]) throw notFound(message);
  return rows[0];
};

const assertTeam = async (teamId) => {
  const rows = await db.select({ id: teams.id }).from(teams).where(eq(teams.id, teamId));
  one(rows, 'Team not found');
};

// ---------------------------------------------------------------------------
// Teams
// ---------------------------------------------------------------------------
export const createTeam = async (data) => (await db.insert(teams).values(data).returning())[0];

export const updateTeam = async (id, { stats, socials, ...rest }) => {
  const set = { ...rest };
  // Partial JSONB merge in one statement: { stats: { points: 14 } } keeps the other stats keys.
  if (stats) set.stats = sql`${teams.stats} || ${JSON.stringify(stats)}::jsonb`;
  if (socials) set.socials = sql`${teams.socials} || ${JSON.stringify(socials)}::jsonb`;
  return one(await db.update(teams).set(set).where(eq(teams.id, id)).returning(), 'Team not found');
};

export const deleteTeam = async (id) => {
  one(await db.delete(teams).where(eq(teams.id, id)).returning({ id: teams.id }), 'Team not found');
};

// ---------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------
export const createPlayer = async (teamId, data) => {
  await assertTeam(teamId);
  return (await db.insert(players).values({ ...data, teamId }).returning())[0];
};

export const updatePlayer = async (id, data) =>
  one(await db.update(players).set(data).where(eq(players.id, id)).returning(), 'Player not found');

export const deletePlayer = async (id) => {
  one(await db.delete(players).where(eq(players.id, id)).returning({ id: players.id }), 'Player not found');
};

// ---------------------------------------------------------------------------
// News and videos share draft/publish handling
// ---------------------------------------------------------------------------

/** published_at is set when a row becomes published and cleared when it is unpublished. */
const publishFields = (status, current) => {
  if (status === 'published' && current?.status !== 'published') return { publishedAt: new Date() };
  if (status === 'draft') return { publishedAt: null };
  return {};
};

const updateContent = async (table, id, data, label) => {
  const current = one(
    await db.select({ status: table.status }).from(table).where(eq(table.id, id)),
    `${label} not found`,
  );
  const set = { ...data, ...publishFields(data.status, current) };
  return (await db.update(table).set(set).where(eq(table.id, id)).returning())[0];
};

export const createNews = async (teamId, authorId, data) => {
  await assertTeam(teamId);
  const values = { ...data, teamId, authorId, ...publishFields(data.status) };
  return (await db.insert(news).values(values).returning())[0];
};

export const updateNews = (id, data) => updateContent(news, id, data, 'Story');

export const deleteNews = async (id) => {
  one(await db.delete(news).where(eq(news.id, id)).returning({ id: news.id }), 'Story not found');
};

export const createVideo = async (teamId, uploadedBy, data) => {
  await assertTeam(teamId);
  const values = { ...data, teamId, uploadedBy, ...publishFields(data.status) };
  return (await db.insert(videos).values(values).returning())[0];
};

export const updateVideo = (id, data) => updateContent(videos, id, data, 'Video');

export const deleteVideo = async (id) => {
  one(await db.delete(videos).where(eq(videos.id, id)).returning({ id: videos.id }), 'Video not found');
};

// ---------------------------------------------------------------------------
// Matches
// ---------------------------------------------------------------------------
const toMatchValues = ({ startsAt, ...rest }) => ({
  ...rest,
  ...(startsAt !== undefined && { startsAt: startsAt ? new Date(startsAt) : null }),
});

export const createMatch = async (data) => {
  await Promise.all([assertTeam(data.homeTeamId), assertTeam(data.awayTeamId)]);
  return (await db.insert(matches).values(toMatchValues(data)).returning())[0];
};

export const updateMatch = async (id, data) => {
  const current = one(await db.select().from(matches).where(eq(matches.id, id)), 'Match not found');
  const home = data.homeTeamId ?? current.homeTeamId;
  const away = data.awayTeamId ?? current.awayTeamId;
  if (home === away) {
    throw badRequest('Home and away teams must differ');
  }
  return (await db.update(matches).set(toMatchValues(data)).where(eq(matches.id, id)).returning())[0];
};

export const deleteMatch = async (id) => {
  one(await db.delete(matches).where(eq(matches.id, id)).returning({ id: matches.id }), 'Match not found');
};
