import { and, asc, desc, eq, lt, max, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import { matches, news, players, teams, videos } from '../../db/schema.js';
import { SUBSCRIBABLE_TOPICS } from '../../core/fields.js';
import { notFound } from '../../utils/httpError.js';

const ROLE_GROUPS = ['batter', 'all_rounder', 'wicket_keeper', 'bowler'];

const assertTeam = async (teamId) => {
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  if (!team) throw notFound('Team not found');
  return team;
};

const latestSeason = async (teamId) => {
  const [row] = await db.select({ season: max(players.season) }).from(players).where(eq(players.teamId, teamId));
  return row?.season ?? null;
};

// Card fields for news lists: everything except the body.
const newsCard = {
  id: news.id,
  teamId: news.teamId,
  category: news.category,
  title: news.title,
  summary: news.summary,
  coverUrl: news.coverUrl,
  publishedAt: news.publishedAt,
};

const publishedNews = (teamId, before) =>
  and(eq(news.teamId, teamId), eq(news.status, 'published'), before ? lt(news.publishedAt, new Date(before)) : undefined);

const publishedVideos = (teamId, before) =>
  and(
    eq(videos.teamId, teamId),
    eq(videos.status, 'published'),
    before ? lt(videos.publishedAt, new Date(before)) : undefined,
  );

export const listTeams = async () => {
  const rows = await db.select().from(teams).orderBy(asc(teams.name));
  return { teams: rows, subscribableTopics: SUBSCRIBABLE_TOPICS };
};

/** Overview tab: team row + latest 4 squad cards, videos and news. */
export const getTeamOverview = async (teamId) => {
  const team = await assertTeam(teamId);
  const season = await latestSeason(teamId);
  const [squad, latestVideos, latestNews] = await Promise.all([
    season === null
      ? []
      : db
          .select()
          .from(players)
          .where(and(eq(players.teamId, teamId), eq(players.season, season)))
          .orderBy(desc(players.createdAt))
          .limit(4),
    db.select().from(videos).where(publishedVideos(teamId)).orderBy(desc(videos.publishedAt)).limit(4),
    db.select(newsCard).from(news).where(publishedNews(teamId)).orderBy(desc(news.publishedAt)).limit(4),
  ]);
  return { team, players: squad, videos: latestVideos, news: latestNews };
};

/** Squad tab: players of one season grouped by role, plus the seasons available for the picker. */
export const listPlayers = async (teamId, { season }) => {
  await assertTeam(teamId);
  const seasonRows = await db
    .selectDistinct({ season: players.season })
    .from(players)
    .where(eq(players.teamId, teamId))
    .orderBy(desc(players.season));
  const seasons = seasonRows.map((r) => r.season);
  const selected = season ?? seasons[0] ?? null;

  const groups = Object.fromEntries(ROLE_GROUPS.map((role) => [role, []]));
  if (selected !== null) {
    const rows = await db
      .select()
      .from(players)
      .where(and(eq(players.teamId, teamId), eq(players.season, selected)))
      .orderBy(asc(players.jerseyNumber), asc(players.name));
    for (const p of rows) groups[p.role].push(p);
  }
  return { season: selected, seasons, groups };
};

/** Matches tab: fixtures and results where the team is home or away. */
export const listMatches = async (teamId, { season }) => {
  await assertTeam(teamId);
  const home = alias(teams, 'home');
  const away = alias(teams, 'away');
  const rows = await db
    .select({
      match: matches,
      homeTeam: { id: home.id, name: home.name, shortName: home.shortName, logoUrl: home.logoUrl },
      awayTeam: { id: away.id, name: away.name, shortName: away.shortName, logoUrl: away.logoUrl },
    })
    .from(matches)
    .innerJoin(home, eq(matches.homeTeamId, home.id))
    .innerJoin(away, eq(matches.awayTeamId, away.id))
    .where(
      and(
        or(eq(matches.homeTeamId, teamId), eq(matches.awayTeamId, teamId)),
        season ? eq(matches.season, season) : undefined,
      ),
    )
    .orderBy(sql`${matches.startsAt} asc nulls last`);
  return { matches: rows.map(({ match, homeTeam, awayTeam }) => ({ ...match, homeTeam, awayTeam })) };
};

export const listNews = async (teamId, { limit, before }) => {
  await assertTeam(teamId);
  const items = await db
    .select(newsCard)
    .from(news)
    .where(publishedNews(teamId, before))
    .orderBy(desc(news.publishedAt))
    .limit(limit);
  return { news: items, nextBefore: items.length === limit ? items.at(-1).publishedAt : null };
};

/** One story with its body. Drafts are visible to admins only. */
export const getNews = async (id, user) => {
  const [story] = await db.select().from(news).where(eq(news.id, id));
  if (!story || (story.status !== 'published' && user.role !== 'admin')) throw notFound('Story not found');
  return story;
};

export const listVideos = async (teamId, { limit, before }) => {
  await assertTeam(teamId);
  const items = await db
    .select()
    .from(videos)
    .where(publishedVideos(teamId, before))
    .orderBy(desc(videos.publishedAt))
    .limit(limit);
  return { videos: items, nextBefore: items.length === limit ? items.at(-1).publishedAt : null };
};
